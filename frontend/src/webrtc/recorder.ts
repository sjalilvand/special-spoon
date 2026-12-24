/**
 * فاز ۱۳۷ — بخش ۴-۲ سند: ضبط مرورگرِ جلسه با MediaRecorder.
 *
 * - صدا: ترکیب همهٔ جریان‌ها (محلی + دورها) با AudioContext → یک track صوتی.
 * - تصویر: بوم ترکیبی (محلی + دورها کنار هم، ۱۲fps) + صدای ترکیبی.
 * - chunks هر ۱۵ ثانیه به /recordings/{id}/chunk می‌رود (ترتیب‌دار، تلاش مجدد یک‌بار)
 *   تا قطع اینترنت فقط ته جریان را ببُرد — فایل ناقص با وضعیت interrupted ثبت می‌شود.
 * - stop(): آخرین chunk + نهایی‌سازی سمت سرور؛ abort(): برای لغو رضایت — ارسال متوقف.
 */
import { apiClient } from "../api/client";
import { stopRecording } from "../api/recordings";

const CHUNK_INTERVAL_MS = 15_000;

export interface RecorderStartParams {
  recordingId: string;
  media: "audio" | "video";
  localStream: MediaStream | null;
  remoteStreams: MediaStream[];
}

export class RecordingManager {
  private recorder: MediaRecorder | null = null;
  private recordingId: string | null = null;
  private uploadChain: Promise<void> = Promise.resolve();
  private audioCtx: AudioContext | null = null;
  private canvasTimer: ReturnType<typeof setInterval> | null = null;
  private hiddenVideos: HTMLVideoElement[] = [];
  private aborted = false;
  private _active = false;

  onNotice?: (text: string) => void;

  get active(): boolean {
    return this._active;
  }

  async start(params: RecorderStartParams): Promise<void> {
    const mixed = this.buildMixedStream(params);
    const mimeType = params.media === "video" ? "video/webm" : "audio/webm";
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      throw new Error("مرورگر از ضبط webm پشتیبانی نمی‌کند");
    }
    this.aborted = false;
    this._active = true;
    this.recordingId = params.recordingId;
    this.recorder = new MediaRecorder(mixed, { mimeType });
    this.recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        this.enqueueChunk(params.recordingId, ev.data);
      }
    };
    this.recorder.start(CHUNK_INTERVAL_MS);
  }

  /** توقف عادی: آخرین chunk + نهایی‌سازی سرور؛ پاسخ وضعیت نهایی را می‌دهد */
  async stop(): Promise<{ status: string; finalize_error?: string | null } | null> {
    const rec = this.recorder;
    const recId = this.recordingId;
    if (!rec || !this._active || !recId) return null;
    this.recorder = null;
    this._active = false;
    await new Promise<void>((resolve) => {
      // آخرین dataavailable پیش از رخداد stop صادر می‌شود و در صف آپلود می‌رود
      rec.onstop = () => resolve();
      try {
        if (rec.state !== "inactive") rec.stop();
      } catch {
        resolve();
      }
    });
    this.teardownAux();
    await this.uploadChain;
    try {
      const out = await stopRecording(recId);
      return { status: out.status, finalize_error: out.finalize_error ?? null };
    } catch {
      this.onNotice?.("نهایی‌سازی ضبط در سرور ناموفق بود — وضعیت interrupted ثبت می‌شود");
      return { status: "interrupted" };
    }
  }

  /** لغو از بیرون (رخداد WS revoke/stopped) — ارسال بلافاصله متوقف، چیزی finalize نمی‌شود */
  abort(): void {
    this.aborted = true;
    const rec = this.recorder;
    this.recorder = null;
    this._active = false;
    try {
      if (rec && rec.state !== "inactive") rec.stop();
    } catch {
      /* نادیده */
    }
    this.teardownAux();
  }

  private buildMixedStream(params: RecorderStartParams): MediaStream {
    const streams = [params.localStream, ...params.remoteStreams].filter(
      (s): s is MediaStream => !!s && s.getTracks().length > 0,
    );
    if (streams.length === 0) throw new Error("جریانی برای ضبط وجود ندارد");
    const AudioCtx: typeof AudioContext =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioCtx = new AudioCtx();
    const dest = this.audioCtx.createMediaStreamDestination();
    for (const s of streams) {
      try {
        this.audioCtx.createMediaStreamSource(s).connect(dest);
      } catch {
        /* جریان بدون صدا */
      }
    }
    if (params.media === "audio") {
      return dest.stream;
    }
    // تصویر: بوم ترکیبی + صدای ترکیبی
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 540;
    const ctx2d = canvas.getContext("2d");
    this.hiddenVideos = streams.map((s) => {
      const v = document.createElement("video");
      v.srcObject = s;
      v.muted = true;
      v.playsInline = true;
      void v.play().catch(() => undefined);
      return v;
    });
    this.canvasTimer = setInterval(() => {
      if (!ctx2d) return;
      const vids = this.hiddenVideos.filter((v) => v.readyState >= 2);
      ctx2d.fillStyle = "#0b1220";
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      const cols = vids.length <= 1 ? 1 : 2;
      const rows = Math.ceil(vids.length / cols);
      vids.forEach((v, i) => {
        const w = canvas.width / cols;
        const h = canvas.height / rows;
        const scale = Math.min(w / (v.videoWidth || w), h / (v.videoHeight || h));
        const dw = (v.videoWidth || w) * scale;
        const dh = (v.videoHeight || h) * scale;
        ctx2d.drawImage(v, (i % cols) * w + (w - dw) / 2, Math.floor(i / cols) * h + (h - dh) / 2, dw, dh);
      });
    }, 80);
    const canvasStream = canvas.captureStream(12);
    return new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ]);
  }

  private enqueueChunk(recordingId: string, blob: Blob): void {
    this.uploadChain = this.uploadChain.then(async () => {
      if (this.aborted) return; // پس از لغو رضایت چیزی ارسال نمی‌شود
      const form = new FormData();
      form.append("chunk", new Blob([blob], { type: "application/octet-stream" }), "c.webm");
      try {
        await apiClient.post(`/recordings/${recordingId}/chunk`, form, {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 30000,
        });
      } catch {
        // تلاش مجدد یک‌بار
        try {
          await apiClient.post(`/recordings/${recordingId}/chunk`, form, {
            headers: { "Content-Type": "multipart/form-data" },
            timeout: 30000,
          });
        } catch {
          this.onNotice?.("یک بخش ضبط ارسال نشد — در پایان‌بندی جبران می‌شود");
        }
      }
    });
  }

  private teardownAux(): void {
    if (this.canvasTimer) {
      clearInterval(this.canvasTimer);
      this.canvasTimer = null;
    }
    this.hiddenVideos.forEach((v) => {
      try {
        v.pause();
        v.srcObject = null;
      } catch {
        /* نادیده */
      }
    });
    this.hiddenVideos = [];
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
  }
}
