/**
 * فاز ۱۰۷ — تماس صوتی/تصویری WebRTC (mesh) برای ماژول پیام‌رسان رز.
 *
 * - سیگنالینگ روی همان WebSocket چت (رخداد call-signal) می‌گذرد؛ سرور فقط
 *   رله می‌کند و اتصال رسانه مستقیم بین مرورگرها برقرار است.
 * - توپولوژی mesh: هر شرکت‌کننده با همهٔ حاضران در تماس یک RTCPeerConnection
 *   دارد؛ مناسب تماس تک‌نفره و گروه‌های کوچک.
 * - قاعدهٔ تعیین آفردهنده (جلوگیری از برخورد): کسی که «بعدتر» به تماس می‌پیوندد
 *   به حاضران قبلی offer می‌فرستد؛ اگر ظرف ۱٫۵ ثانیه offer نیامد، عضوی که
 *   شناسهٔ بزرگ‌تری دارد خودش آفر می‌دهد (رفع بن‌بست هم‌زمانی).
 * - فاز ۱۳۶ — بخش ۲-۳ سند اجرایی: بازیابی تماس پس از قطع موقت. حالت
 *   «disconnected» پنجرهٔ مهلت (۸ ثانیه) می‌گیرد؛ سپس ICE Restart با سقف
 *   ۲ تلاش (هر تلاش ۱۰ ثانیه). موفق → ادامهٔ همان جلسه بدون تماس تازه
 *   (بدون جلسهٔ تکراری)؛ ناکام → قطع شرکت‌کننده با پیام مناسب به کاربر و
 *   آزادسازی کامل منابع صوتی/تصویری.
 */

import { apiClient } from "../api/client";

export type CallEvent = "join" | "offer" | "answer" | "ice" | "leave" | "hangup" | "decline";
export type CallMedia = "audio" | "video";

export interface CallSignalMessage {
  conversation_id: string;
  event: CallEvent;
  media: CallMedia;
  from_user_id: string;
  from_name: string;
  payload: Record<string, unknown>;
}

export interface CallPeerInfo {
  id: string;
  name: string;
  stream: MediaStream;
}

export interface CallMemberRef {
  user_id: string;
  display_name: string | null;
}

const DEFAULT_ICE: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }, { urls: "stun:stun1.l.google.com:19302" }];

// فاز ۱۳۶ — تنظیمات بازیابی تماس (بخش ۲-۳ سند اجرایی)
const RECONNECT_GRACE_MS = 8_000;  // مهلت خودبازیابی ICE پس از disconnected
const RECONNECT_RETRY_MS = 10_000; // فاصلهٔ بین تلاش‌های ICE Restart
const MAX_RESTART_ATTEMPTS = 2;    // سقف تلاش برای بازیابی هر شرکت‌کننده

function iceServers(): RTCIceServer[] {
  const url = import.meta.env.VITE_TURN_URL as string | undefined;
  if (!url) return DEFAULT_ICE;
  const extra: RTCIceServer = {
    urls: url,
    username: import.meta.env.VITE_TURN_USERNAME as string | undefined,
    credential: import.meta.env.VITE_TURN_CREDENTIAL as string | undefined,
  };
  return [...DEFAULT_ICE, extra];
}
export class CallManager {
  conversationId: string | null = null;
  media: CallMedia = "audio";
  meId = "";
  startedAt = 0;

  // سند جامع — CALL-003: ICE از بک‌اند در زمان اجرا (TURN بدون بازسازی فرانت)؛
  // فالبک: متغیرهای بیلد VITE_TURN_* و در نهایت STUN عمومی
  private ice: RTCIceServer[] = iceServers();
  private iceLoaded: Promise<void> | null = null;

  loadIceConfig(): Promise<void> {
    if (!this.iceLoaded) {
      this.iceLoaded = apiClient.get("/calls/ice-config")
        .then((res) => {
          const servers = (res.data as { ice_servers?: RTCIceServer[] } | undefined)?.ice_servers;
          if (Array.isArray(servers) && servers.length > 0) this.ice = servers;
        })
        .catch(() => undefined);
    }
    return this.iceLoaded;
  }

  localStream: MediaStream | null = null;
  private peers = new Map<
    string,
    {
      pc: RTCPeerConnection;
      stream: MediaStream;
      name: string;
      restartAttempts: number;
      reconnectTimer: ReturnType<typeof setTimeout> | null;
    }
  >();
  private pendingIce = new Map<string, RTCIceCandidateInit[]>();
  private greeted = new Set<string>(); // اعضایی که به آن‌ها join (هدایت‌شده) فرستاده‌ام
  private ringTimer: ReturnType<typeof setTimeout> | null = null;
  private send: (msg: Record<string, unknown>) => void = () => undefined;

  onLocalStream?: (stream: MediaStream | null) => void;
  onPeersChanged?: (peers: CallPeerInfo[]) => void;
  onStateChange?: (state: "idle" | "ringing" | "active") => void;
  /** فاز ۱۰۹ — پایان تماس با دلیل (زنگ بی‌پاسخ، رد شدن، پایان از طرف مقابل) */
  onEnded?: (reason: string) => void;
  /** فاز ۱۳۶ — پیام وضعیت اتصال برای نمایش به کاربر (ناپایدار/در حال بازیابی/قطع) */
  onNotice?: (text: string) => void;

  get active(): boolean {
    return this.conversationId !== null;
  }

  /** شناسه‌های شرکت‌کنندهٔ فعلی (بدون خودم) */
  peerIds(): string[] {
    return [...this.peers.keys()];
  }

  private emitPeers() {
    const list: CallPeerInfo[] = [...this.peers.entries()].map(([id, p]) => ({
      id,
      name: p.name,
      stream: p.stream,
    }));
    this.onPeersChanged?.(list);
    this.onStateChange?.(list.length > 0 ? "active" : "ringing");
    // فاز ۱۰۹ — اتصال نخستین شرکت‌کننده: زمان‌سنج زنگ بی‌پاسخ متوقف می‌شود
    if (list.length > 0 && this.ringTimer) {
      clearTimeout(this.ringTimer);
      this.ringTimer = null;
    }
  }

  private emitLocal() {
    this.onLocalStream?.(this.localStream);
  }

  setSender(send: (msg: Record<string, unknown>) => void) {
    this.send = send;
  }

  private signal(event: CallEvent, payload: Record<string, unknown> = {}, to?: string) {
    if (!this.conversationId) return;
    this.send({
      type: "call-signal",
      conversation_id: this.conversationId,
      event,
      media: this.media,
      payload,
      ...(to ? { to } : {}),
    });
  }

  /** شروع/پیوستن به تماس — members شامل همهٔ اعضای گفتگو است (بدون خودم) */
  async start(
    conversationId: string,
    media: CallMedia,
    meId: string,
    members: CallMemberRef[],
  ): Promise<void> {
    if (this.conversationId) {
      throw new Error("تماس فعلی را پایان دهید و سپس تماس تازه آغاز کنید");
    }
    this.conversationId = conversationId;
    this.media = media;
    this.meId = meId;
    this.startedAt = Date.now();

    // سند جامع — CALL-003: پیش از ساخت PeerConnection پیکربندی ICE لود شود
    await this.loadIceConfig();

    const constraints: MediaStreamConstraints =
      media === "video"
        ? { audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 } } }
        : { audio: true, video: false };
    this.localStream = await navigator.mediaDevices.getUserMedia(constraints);
    this.emitLocal();
    // اعلام پیوستن — حاضران منتظر offer من می‌مانند
    this.signal("join");
    // اگر کسی در تماس نبود (تماس تک‌نفره تازه) فقط حالت زنگ است؛ هنگام رسیدن
    // join طرف مقابل، offer می‌سازیم (قاعده: پیونددهندهٔ بعدی آفر می‌دهد).
    void members;
    // فاز ۱۰۹ — زنگ بی‌پاسخ: پس از ۴۵ ثانیه بدون هیچ پاسخی تماس قطع می‌شود
    if (this.ringTimer) clearTimeout(this.ringTimer);
    this.ringTimer = setTimeout(() => {
      if (this.peers.size === 0) {
        this.teardown();
        this.onEnded?.("پاسخی داده نشد — تماس از دست رفته ثبت شد");
      }
    }, 45_000);
  }

  private ensurePeer(peerId: string, peerName: string, initiator: boolean): RTCPeerConnection {
    const existing = this.peers.get(peerId);
    if (existing) return existing.pc;
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const remote = new MediaStream();
    this.peers.set(peerId, { pc, stream: remote, name: peerName, restartAttempts: 0, reconnectTimer: null });

    this.localStream?.getTracks().forEach((t) => pc.addTrack(t, this.localStream!));

    pc.ontrack = (ev) => {
      ev.streams[0]?.getTracks().forEach((t) => {
        if (!remote.getTracks().some((x) => x.id === t.id)) remote.addTrack(t);
      });
      this.emitPeers();
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) this.signal("ice", { candidate: ev.candidate.toJSON() }, peerId);
    };
    pc.onconnectionstatechange = () => {
      this.handleConnectionState(peerId, pc.connectionState);
    };

    if (initiator) {
      void (async () => {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        this.signal("offer", { sdp: pc.localDescription?.toJSON() }, peerId);
      })().catch(() => undefined);
    }
    // ICE ذخیره‌شده پیش از ساخت pc اعمال می‌شود
    const buffered = this.pendingIce.get(peerId);
    if (buffered) {
      for (const c of buffered) void pc.addIceCandidate(c).catch(() => undefined);
      this.pendingIce.delete(peerId);
    }
    return pc;
  }

  /** فاز ۱۳۶ — وضعیت اتصال هر همتا: بازیابی خودکار به‌جای قطع فوری (بخش ۲-۳ سند) */
  private handleConnectionState(peerId: string, state: RTCPeerConnectionState) {
    const p = this.peers.get(peerId);
    if (!p) return;
    if (state === "connected") {
      if (p.reconnectTimer) {
        clearTimeout(p.reconnectTimer);
        p.reconnectTimer = null;
      }
      p.restartAttempts = 0;
      return;
    }
    if (state === "disconnected") {
      // قطع موقت اغلب خودش جبران می‌شود؛ ابتدا پنجرهٔ مهلت، سپس تلاش ICE Restart
      if (p.reconnectTimer === null) {
        this.onNotice?.("اتصال ناپایدار شد — در حال بازیابی…");
        p.reconnectTimer = setTimeout(() => this.attemptIceRestart(peerId), RECONNECT_GRACE_MS);
      }
      return;
    }
    if (state === "failed") {
      this.attemptIceRestart(peerId);
      return;
    }
    if (state === "closed") {
      this.dropPeer(peerId);
    }
  }

  /** فاز ۱۳۶ — تلاش بازیابی: restartIce + مذاکرهٔ مجدد از سمت آفردهندهٔ اصلی.
   *  همان جلسه ادامه می‌یابد (بدون تماس تکراری)؛ پس از سقف تلاش، قطع نهایی و
   *  آزادسازی منابع با پیام مناسب. */
  private attemptIceRestart(peerId: string) {
    const p = this.peers.get(peerId);
    if (!p) return;
    if (p.reconnectTimer) {
      clearTimeout(p.reconnectTimer);
      p.reconnectTimer = null;
    }
    if (p.pc.connectionState === "connected") return;
    if (p.restartAttempts >= MAX_RESTART_ATTEMPTS) {
      this.onNotice?.("اتصال بازیابی نشد — تماس قطع شد");
      this.dropPeer(peerId);
      if (this.peers.size === 0) {
        this.teardown();
        this.onEnded?.("اتصال بازیابی نشد — تماس قطع شد");
      }
      return;
    }
    p.restartAttempts += 1;
    try {
      p.pc.restartIce();
    } catch {
      /* مرورگرهای بدون پشتیبانی — نادیده */
    }
    // برای اجتناب از برخورد آفر (glare) فقط قاعدهٔ آفردهندهٔ اصلی (شناسهٔ بزرگ‌تر) پیشنهاد می‌دهد
    if (this.meId > peerId && p.pc.signalingState === "stable") {
      void (async () => {
        const offer = await p.pc.createOffer();
        await p.pc.setLocalDescription(offer);
        this.signal("offer", { sdp: p.pc.localDescription?.toJSON(), ice_restart: true }, peerId);
      })().catch(() => undefined);
    }
    // اگر در پنجرهٔ بعدی هم وصل نشد، تلاش بعدی (یا قطع نهایی پس از سقف) برنامه‌ریزی می‌شود
    p.reconnectTimer = setTimeout(() => this.attemptIceRestart(peerId), RECONNECT_RETRY_MS);
  }

  private dropPeer(peerId: string) {
    const p = this.peers.get(peerId);
    if (!p) return;
    if (p.reconnectTimer) {
      clearTimeout(p.reconnectTimer);
      p.reconnectTimer = null;
    }
    try {
      p.pc.close();
    } catch {
      /* بسته‌شده نادیده گرفته می‌شود */
    }
    p.stream.getTracks().forEach((t) => t.stop());
    this.peers.delete(peerId);
    this.emitPeers();
  }

  private addIce(peerId: string, candidate: RTCIceCandidateInit, peerName: string) {
    const p = this.peers.get(peerId);
    if (!p) {
      const buf = this.pendingIce.get(peerId) ?? [];
      buf.push(candidate);
      this.pendingIce.set(peerId, buf);
      // هنوز pc ساخته نشده — با offer/answer ساخته خواهد شد
      void peerName;
      return;
    }
    void p.pc.addIceCandidate(candidate).catch(() => undefined);
  }

  /** پردازش سیگنال ورودی از WS — فقط سیگنال‌های همین تماس پذیرفته می‌شود.
   *  قاعدهٔ مش: هر جفت، طرف با شناسهٔ بزرگ‌تر offer می‌دهد؛ برای اینکه
   *  تازه‌وارد حاضران را بشناسد، حاضران join هدایت‌شدهٔ خود را به او می‌فرستند. */
  async handleSignal(sig: CallSignalMessage): Promise<void> {
    if (!this.conversationId || sig.conversation_id !== this.conversationId) return;
    if (sig.from_user_id === this.meId) return;
    switch (sig.event) {
      case "join": {
        // معرفی خودم به تازه‌وارد (یک بار برای هر عضو) + ساخت اتصال با قاعدهٔ آفر
        if (!this.greeted.has(sig.from_user_id)) {
          this.greeted.add(sig.from_user_id);
          this.signal("join", {}, sig.from_user_id);
        }
        this.ensurePeer(sig.from_user_id, sig.from_name, this.meId > sig.from_user_id);
        break;
      }
      case "offer": {
        const sdp = sig.payload.sdp as RTCSessionDescriptionInit | undefined;
        if (!sdp) return;
        const pc = this.ensurePeer(sig.from_user_id, sig.from_name, false);
        if (pc.signalingState !== "stable" && pc.signalingState !== "have-remote-offer") return;
        await pc.setRemoteDescription(sdp);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.signal("answer", { sdp: pc.localDescription?.toJSON() }, sig.from_user_id);
        break;
      }
      case "answer": {
        const sdp = sig.payload.sdp as RTCSessionDescriptionInit | undefined;
        const p = this.peers.get(sig.from_user_id);
        if (!sdp || !p || p.pc.signalingState === "stable") return;
        await p.pc.setRemoteDescription(sdp);
        break;
      }
      case "ice": {
        const candidate = sig.payload.candidate as RTCIceCandidateInit | undefined;
        if (candidate) this.addIce(sig.from_user_id, candidate, sig.from_name);
        break;
      }
      case "leave":
      case "decline":
        // فاز ۱۰۹ — رد شدن: اگر کسی دیگر باقی نماند تماس با پیام ردشدن بسته می‌شود
        this.dropPeer(sig.from_user_id);
        if (this.peers.size === 0) {
          this.teardown();
          this.onEnded?.(sig.event === "decline" ? "تماس رد شد" : "تماس پایان یافت");
        }
        break;
      case "hangup":
        this.dropPeer(sig.from_user_id);
        if (this.peers.size === 0) {
          this.teardown();
          this.onEnded?.("تماس از طرف مقابل پایان یافت");
        }
        break;
    }
  }

  async toggleAudio(): Promise<boolean> {
    const track = this.localStream?.getAudioTracks()[0];
    if (!track) return false;
    track.enabled = !track.enabled;
    return track.enabled;
  }

  async toggleVideo(): Promise<boolean> {
    const track = this.localStream?.getVideoTracks()[0];
    if (!track) return false;
    track.enabled = !track.enabled;
    return track.enabled;
  }

  /** پایان تماس — پیام سیستمی تاریخچه با مدت روی سرور ثبت می‌شود */
  async hangup(): Promise<void> {
    const durationSec = Math.max(0, Math.round((Date.now() - this.startedAt) / 1000));
    this.signal("hangup", { duration_sec: durationSec });
    this.teardown();
  }

  private teardown() {
    if (this.ringTimer) {
      clearTimeout(this.ringTimer);
      this.ringTimer = null;
    }
    this.peers.forEach((p, id) => {
      if (p.reconnectTimer) clearTimeout(p.reconnectTimer);
      try {
        p.pc.close();
      } catch {
        /* نادیده */
      }
      p.stream.getTracks().forEach((t) => t.stop());
      void id;
    });
    this.peers.clear();
    this.pendingIce.clear();
    this.greeted.clear();
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.conversationId = null;
    this.emitLocal();
    this.onPeersChanged?.([]);
    this.onStateChange?.("idle");
  }
}
