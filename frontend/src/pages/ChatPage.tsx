import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert,
  Badge,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  InputAdornment,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import AudioFileRoundedIcon from "@mui/icons-material/AudioFileRounded";
import CallEndRoundedIcon from "@mui/icons-material/CallEndRounded";
import FiberManualRecordRoundedIcon from "@mui/icons-material/FiberManualRecordRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import CampaignRoundedIcon from "@mui/icons-material/CampaignRounded";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import Avatar from "@mui/material/Avatar";
import AccountCircleRoundedIcon from "@mui/icons-material/AccountCircleRounded";
import DoneAllRoundedIcon from "@mui/icons-material/DoneAllRounded";
import DoneRoundedIcon from "@mui/icons-material/DoneRounded";
import PhotoCameraRoundedIcon from "@mui/icons-material/PhotoCameraRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ForwardRoundedIcon from "@mui/icons-material/ForwardRounded";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import MicIcon from "@mui/icons-material/Mic";
import MicOffRoundedIcon from "@mui/icons-material/MicOffRounded";
import MoreVertRoundedIcon from "@mui/icons-material/MoreVertRounded";
import PhoneRoundedIcon from "@mui/icons-material/PhoneRounded";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import PushPinRoundedIcon from "@mui/icons-material/PushPinRounded";
import ReplyRoundedIcon from "@mui/icons-material/ReplyRounded";
import SearchIcon from "@mui/icons-material/Search";
import SendIcon from "@mui/icons-material/Send";
import SettingsRoundedIcon from "@mui/icons-material/SettingsRounded";
import StopIcon from "@mui/icons-material/Stop";
import VideocamOffRoundedIcon from "@mui/icons-material/VideocamOffRounded";
import VideocamRoundedIcon from "@mui/icons-material/VideocamRounded";
import AttachFileRoundedIcon from "@mui/icons-material/AttachFileRounded";
import ChatIcon from "@mui/icons-material/Chat";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errDetail, ensureAccessToken } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { roleTitle } from "../api/auth";
import {
  type CallSessionDto,
  answerCall,
  cancelCall,
  declineCall,
  endCall,
  fetchActiveCall,
  startCall,
} from "../api/calls";
import {
  fetchFormTemplateForFill,
  submitFormResponse,
} from "../api/forms";
import FormRenderer, { validateFormValues, type FormValues } from "../components/FormRenderer";
import ChatSummaryCard from "../components/ChatSummaryCard";
import { formatJalaliDateTime } from "../utils/jalali";
import { fetchOnlineSessions, type OnlineSession } from "../api/chat";
import TimerRoundedIcon from "@mui/icons-material/TimerRounded";
import {
  type CallMedia,
  CallManager,
  type CallPeerInfo,
  type CallSignalMessage,
} from "../webrtc/calls";
import { RecordingManager } from "../webrtc/recorder";
import {
  fetchConsentStatus,
  fetchConsentText,
  startRecording,
  submitConsent,
  type ConsentText,
  type RecordingConsentStatus,
} from "../api/recordings";
import {
  type ChatMessage,
  type Conversation,
  type ConversationKind,
  type DirectoryUser,
  type MemberRole,
  addConversationMembers,
  chatWsUrl,
  createGroupOrChannel,
  deleteMessage,
  editMessage,
  fetchChatDirectory,
  fetchConversations,
  fetchMessages,
  forwardMessage,
  markRead,
  updateMyProfile,
  uploadMyAvatar,
  deleteMyAvatar,
  pinMessage,
  removeConversationMember,
  sendFileMessage,
  sendLinkMessage,
  sendTextMessage,
  sendVoiceMessage,
  setMemberRole,
  startConversation,
  unpinMessage,
  updateConversation,
  type MessageLink,
} from "../api/chat";
import { fetchMyChatSession } from "../api/me";
import { fetchPsychTests, type PsychTest } from "../api/psych";
import { fetchFormTemplates, type FormTemplate } from "../api/forms";

/**
 * فاز ۵۲ - چت آنلاین + فاز ۶۱ (پیام صوتی پایدار + تماس تلفنی + نظرسنجی پس از تماس)
 * فاز ۱۰۷ - ماژول پیام‌رسان رز (الگوی مخزن rosemassge):
 * - گروه و کانال + نقش‌ها (owner/admin/member) + مدیریت اعضا؛
 * - فایل ضمیمه (تصویر درون‌خطی، ویدئو، سند تا ۱۰۰MB) + پیام صوتی؛
 * - پاسخ، فوروارد، ویرایش، حذف، سنجاق، تیک خواندن، «در حال نوشتن…»؛
 * - حضور آنلاین اعضا و مخاطبین؛
 * - تماس صوتی/تصویری تک‌نفره و گروهی با WebRTC (سیگنالینگ روی WS چت)؛
 * - جست‌وجوی سراسری کاربر/گفتگو/پیام + شمارندهٔ نخوانده در عنوان برگه.
 */

const POLL_MS = 15000;

/** آیا مرورگر امکان ضبط صدا دارد؟ در HTTP غیر localhost رسانه‌ها بسته است */
export function canRecordAudio(): boolean {
  return typeof navigator !== "undefined"
    && !!navigator.mediaDevices
    && typeof navigator.mediaDevices.getUserMedia === "function"
    && typeof window.MediaRecorder !== "undefined";
}

/** آیا مرورگر امکان تماس تصویری (getUserMedia) دارد؟ */
export function canWebRtc(): boolean {
  return typeof navigator !== "undefined"
    && !!navigator.mediaDevices
    && typeof navigator.mediaDevices.getUserMedia === "function"
    && typeof window.RTCPeerConnection !== "undefined";
}

/** زنگ کوتاه تماس ورودی — بدون نیاز به فایل صوتی (Web Audio) */
function playIncomingBeep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const beep = (at: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.18, at + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.45);
      o.connect(g); g.connect(ctx.destination);
      o.start(at); o.stop(at + 0.5);
    };
    const t = ctx.currentTime;
    beep(t); beep(t + 0.6); beep(t + 1.2);
    setTimeout(() => ctx.close().catch(() => undefined), 2500);
  } catch {
    /* بی‌صدا نادیده گرفته می‌شود */
  }
}

function formatBytes(bytes: number): string {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(1)} مگابایت`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} کیلوبایت`;
  return `${bytes} بایت`;
}

const KIND_LABEL: Record<string, string> = {
  link: "لینک آزمون/فرم",
  image: "تصویر", video: "ویدئو", file: "فایل", voice: "پیام صوتی", text: "پیام",
};

const KIND_TITLE: Record<ConversationKind, string> = {
  dm: "گفتگوی خصوصی", group: "گروه", channel: "کانال",
};

const ROLE_TITLE: Record<MemberRole, string> = {
  owner: "سازنده", admin: "مدیر", member: "عضو",
};

function kindIcon(kind: ConversationKind): string {
  if (kind === "group") return "👥";
  if (kind === "channel") return "📣";
  return "👤";
}

/** دریافت رسانه با هدر احراز هویت → objectURL (الگوی VoicePlayer) */
const mediaUrlCache = new Map<string, string>();
function useAuthMediaUrl(url: string | null): { src: string | null; failed: boolean } {
  const [src, setSrc] = useState<string | null>(url ? mediaUrlCache.get(url) ?? null : null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!url || src) return;
    let alive = true;
    import("../api/client")
      .then((m) => m.apiClient)
      .then((client) => client.get(url, { responseType: "blob" }))
      .then((res) => {
        if (!alive) return;
        const objectUrl = URL.createObjectURL(res.data);
        mediaUrlCache.set(url, objectUrl);
        setSrc(objectUrl);
      })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [url, src]);
  return { src, failed };
}

/** تصویر درون‌خطی پیام با احراز هویت + بزرگ‌نمایی با کلیک */
function InlineImage({ url, name, onOpen }: { url: string; name: string | null; onOpen: (url: string) => void }) {
  const { src, failed } = useAuthMediaUrl(url);
  if (failed) return <Typography variant="caption">نمایش تصویر ممکن نشد</Typography>;
  if (!src) return <CircularProgress size={20} sx={{ display: "block", my: 1 }} />;
  return (
    <Box
      component="img"
      src={src}
      alt={name ?? "تصویر"}
      onClick={() => onOpen(src)}
      sx={{
        maxWidth: "100%", maxHeight: 320, borderRadius: 2, cursor: "zoom-in",
        display: "block", mt: 0.5,
      }}
    />
  );
}

/** ویدئو درون‌خطی پیام — فاز ۱۰۸: استریم با بلیت امضاشده (Range/seek) به‌جای
 *  دانلود کامل blob؛ برای ویدئوهای حجیم پخش فوری می‌شود. */
function InlineVideo({ url }: { url: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    setSrc(null);
    setFailed(false);
    import("../api/chat")
      .then((m) => m.chatFilePlayUrl(messageIdFromUrl(url)))
      .then((p) => alive && setSrc(p.url))
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [url]);
  if (failed) return <Typography variant="caption">پخش ویدئو ممکن نشد</Typography>;
  if (!src) return <CircularProgress size={20} sx={{ display: "block", my: 1 }} />;
  return (
    <Box
      component="video"
      controls
      preload="metadata"
      playsInline
      src={src}
      sx={{ maxWidth: "100%", maxHeight: 320, borderRadius: 2, display: "block", mt: 0.5 }}
    />
  );
}

/** استخراج شناسهٔ پیام از url رسانهٔ پیام — شکل آدرس: /api/v2/chat/files/{id} */
function messageIdFromUrl(url: string): string {
  return url.split("/").pop() ?? "";
}

/** دانلود فایل پیام با بلیت امضاشده (بدون دانلود کامل در حافظه — فاز ۱۰۸) */
async function downloadMessageFile(url: string, name: string): Promise<void> {
  const id = messageIdFromUrl(url);
  const p = await import("../api/chat").then((m) => m.chatFilePlayUrl(id));
  const a = document.createElement("a");
  a.href = `${p.url}&dl=1`;
  a.download = name || "فایل";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// ---------------------------------------------------------------------------
// حباب پیام — متن/رسانه + پاسخ/فوروارد/ویرایش/سنجاق + تیک خواندن + منوی اقدام‌ها
// ---------------------------------------------------------------------------
function MessageBubble({
  m,
  mine,
  conversation,
  meId,
  canManage,
  onReply,
  onForward,
  onEdit,
  onDelete,
  onPin,
  onUnpin,
  onImageOpen,
}: {
  m: ChatMessage;
  mine: boolean;
  conversation: Conversation;
  meId: string;
  canManage: boolean;
  onReply: (m: ChatMessage) => void;
  onForward: (m: ChatMessage) => void;
  onEdit: (m: ChatMessage) => void;
  onDelete: (m: ChatMessage) => void;
  onPin: (m: ChatMessage) => void;
  onUnpin: (m: ChatMessage) => void;
  onImageOpen: (url: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState<{ x: number; y: number } | null>(null);
  const isFileKind = m.kind === "image" || m.kind === "video" || m.kind === "file";
  // تیک خواندن: اگر هر عضو دیگر پس از این پیام را خوانده باشد ✓✓
  const readByOthers = conversation.members
    .filter((x) => x.user_id !== meId)
    .some((x) => x.last_read_at && x.last_read_at >= m.created_at);
  const canTouch = mine || (canManage && m.kind !== "system");

  if (m.kind === "system") {
    return (
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", textAlign: "center", my: 1 }}>
        {m.body}
      </Typography>
    );
  }

  return (
    <Box sx={{ display: "flex", justifyContent: mine ? "flex-start" : "flex-end", mb: 1, position: "relative" }}>
      <Box
        onContextMenu={(e) => {
          e.preventDefault();
          setMenuOpen({ x: e.clientX, y: e.clientY });
        }}
        sx={{
          maxWidth: { xs: "88%", md: "76%" },
          px: 1.5,
          py: 1,
          borderRadius: 2.5,
          bgcolor: mine ? (m.is_deleted ? "grey.300" : "primary.main") : (m.is_deleted ? "grey.200" : "grey.200"),
          color: mine && !m.is_deleted ? "primary.contrastText" : "text.primary",
          opacity: m.is_deleted ? 0.75 : 1,
          "&:hover .msg-actions": { opacity: 1, pointerEvents: "auto" },
          position: "relative",
        }}
      >
        {!mine && !m.is_deleted && (
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.5 }}>
            <AvatarImg
              url={conversation.members.find((mm) => mm.user_id === m.sender_id)?.avatar_url}
              name={m.sender_name}
              size={22}
            />
            <Typography variant="caption" sx={{ fontWeight: 700 }}>
              {m.sender_name}
            </Typography>
          </Box>
        )}
        {m.forwarded_from && !m.is_deleted && (
          <Typography variant="caption" sx={{ display: "block", opacity: 0.85, fontStyle: "italic", mb: 0.5 }}>
            ↪ فورواردشده از {m.forwarded_from}
          </Typography>
        )}
        {m.reply_to && !m.is_deleted && (
          <Box sx={{
            borderRight: 3, borderColor: mine ? "rgba(255,255,255,.6)" : "primary.main",
            px: 1, py: 0.5, mb: 1, borderRadius: 1, bgcolor: mine ? "rgba(255,255,255,.15)" : "rgba(0,0,0,.05)",
          }}>
            <Typography variant="caption" sx={{ display: "block", fontWeight: 700, fontSize: 11 }}>
              پاسخ به {m.reply_to.sender_name ?? "—"}
            </Typography>
            <Typography variant="caption" sx={{ display: "block", fontSize: 11, maxWidth: 260 }} noWrap>
              {m.reply_to.body ?? KIND_LABEL[m.reply_to.kind] ?? "پیام"}
            </Typography>
          </Box>
        )}
        {m.is_deleted ? (
          <Typography variant="body2" sx={{ fontStyle: "italic" }}>
            این پیام حذف شده است
          </Typography>
        ) : (
          <>
            {m.kind === "image" && m.file && <InlineImage url={m.file.url} name={m.file.name} onOpen={onImageOpen} />}
            {m.kind === "video" && m.file && <InlineVideo url={m.file.url} />}
            {m.kind === "voice" && m.media && <VoicePlayer media={m.media} mine={mine} />}
            {m.kind === "link" && m.link && <LinkCard link={m.link} mine={mine} />}
            {m.kind === "file" && m.file && (
              <Stack
                direction="row" alignItems="center" spacing={1}
                onClick={() => void downloadMessageFile(m.file!.url, m.file!.name ?? "فایل").catch(() => undefined)}
                sx={{
                  cursor: "pointer", bgcolor: mine ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.06)",
                  borderRadius: 1.5, px: 1, py: 0.75, mt: 0.5,
                }}
              >
                <Typography sx={{ fontSize: 22 }}>📎</Typography>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, maxWidth: 260 }} noWrap>
                    {m.file.name}
                  </Typography>
                  <Typography variant="caption" sx={{ opacity: 0.8 }}>
                    {formatBytes(m.file.bytes)}
                  </Typography>
                </Box>
              </Stack>
            )}
            {m.body && (m.kind === "text" || m.kind === "image" || m.kind === "video" || m.kind === "file" || m.kind === "link") && (
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", mt: m.body && !isFileKind ? 0 : 0.5 }}>
                {m.body}
              </Typography>
            )}
          </>
        )}
        <Stack direction="row" alignItems="center" spacing={0.5} sx={{ justifyContent: "flex-end", mt: 0.5 }}>
          {m.pinned && !m.is_deleted && <PushPinRoundedIcon sx={{ fontSize: 13, opacity: 0.8 }} />}
          {m.edited_at && !m.is_deleted && (
            <Typography variant="caption" sx={{ opacity: 0.7, fontSize: 10 }}>ویرایش‌شده</Typography>
          )}
          <Typography variant="caption" sx={{ opacity: 0.7, fontSize: 10 }}>
            {formatJalaliDateTime(m.created_at)}
          </Typography>
          {mine && !m.is_deleted && (readByOthers ? (
            <DoneAllRoundedIcon sx={{ fontSize: 14, color: "#4FC3F7" }} titleAccess="خوانده شد (✓✓ آبی)" />
          ) : (
            <DoneRoundedIcon sx={{ fontSize: 14, opacity: 0.75 }} titleAccess="ارسال شد" />
          ))}
        </Stack>

        {/* اقدام‌های پیام — نمایان با hover یا راست‌کلیک */}
        {!m.is_deleted && (
          <Box
            className="msg-actions"
            sx={{
              position: "absolute", top: -10, left: mine ? 6 : undefined, right: mine ? undefined : 6,
              opacity: 0, pointerEvents: "none", transition: "opacity .15s",
              "@media (hover: none)": { opacity: 1, pointerEvents: "auto" },
              bgcolor: "background.paper", borderRadius: 2, boxShadow: 2, display: "flex",
            }}
          >
            <Tooltip title="پاسخ"><IconButton size="small" onClick={() => onReply(m)}><ReplyRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>
            <Tooltip title="فوروارد"><IconButton size="small" onClick={() => onForward(m)}><ForwardRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>
            {m.kind === "text" && <Tooltip title="کپی"><IconButton size="small" onClick={() => { void navigator.clipboard?.writeText(m.body ?? ""); }}><ContentCopyRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>}
            {m.kind === "text" && mine && !m.edited_at && <Tooltip title="ویرایش"><IconButton size="small" onClick={() => onEdit(m)}><EditRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>}
            {m.pinned
              ? <Tooltip title="برداشتن سنجاق"><IconButton size="small" onClick={() => onUnpin(m)}><PushPinRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>
              : (canManage || conversation.kind === "dm") && <Tooltip title="سنجاق"><IconButton size="small" onClick={() => onPin(m)}><PushPinOutlinedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>}
            {canTouch && <Tooltip title="حذف"><IconButton size="small" onClick={() => onDelete(m)}><DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} /></IconButton></Tooltip>}
          </Box>
        )}
        <Menu open={!!menuOpen} onClose={() => setMenuOpen(null)} anchorReference="anchorPosition"
          anchorPosition={menuOpen ? { top: menuOpen.y, left: menuOpen.x } : undefined}>
          <MenuItem onClick={() => { setMenuOpen(null); onReply(m); }}>پاسخ</MenuItem>
          <MenuItem onClick={() => { setMenuOpen(null); onForward(m); }}>فوروارد</MenuItem>
          {m.kind === "text" && <MenuItem onClick={() => { setMenuOpen(null); void navigator.clipboard?.writeText(m.body ?? ""); }}>کپی متن</MenuItem>}
          {m.kind === "text" && mine && !m.edited_at && <MenuItem onClick={() => { setMenuOpen(null); onEdit(m); }}>ویرایش</MenuItem>}
          {m.pinned
            ? <MenuItem onClick={() => { setMenuOpen(null); onUnpin(m); }}>برداشتن سنجاق</MenuItem>
            : (canManage || conversation.kind === "dm") && <MenuItem onClick={() => { setMenuOpen(null); onPin(m); }}>سنجاق</MenuItem>}
          {canTouch && <MenuItem onClick={() => { setMenuOpen(null); onDelete(m); }}>حذف</MenuItem>}
        </Menu>
      </Box>
    </Box>
  );
}

// پخش‌کنندهٔ صوت — رسانه با هدر احراز هویت fetch و به objectURL تبدیل می‌شود
function VoicePlayer({ media, mine }: { media: { url: string; duration_ms: number | null; bytes: number }; mine: boolean }) {
  const { src, failed } = useAuthMediaUrl(media.url);
  if (failed) return <Typography variant="caption">پخش صوت ممکن نشد</Typography>;
  if (!src) return <CircularProgress size={18} />;
  return (
    <audio controls preload="metadata" src={src} style={{ maxWidth: 240, height: 36 }} data-mine={mine ? 1 : 0} />
  );
}

// ---------------------------------------------------------------------------
// فاز ۱۱۰ — تصویر پروفایل: بارگذاری با احراز هویت (کش سراسری objectURL) + جانشین حرف اول نام
// ---------------------------------------------------------------------------
function AvatarImg({ url, name, size = 32 }: { url?: string | null; name?: string | null; size?: number }) {
  const { src } = useAuthMediaUrl(url ?? null);
  if (!url || !src) {
    return (
      <Avatar sx={{ width: size, height: size, bgcolor: "#7C2257", fontSize: size * 0.45 }}>
        {(name ?? "").trim().charAt(0) || <AccountCircleRoundedIcon sx={{ fontSize: size * 0.8 }} />}
      </Avatar>
    );
  }
  return (
    <Avatar
      src={src}
      alt={name ?? "تصویر پروفایل"}
      sx={{ width: size, height: size, bgcolor: "#7C2257", fontSize: size * 0.45 }}
    >
      {(name ?? "").trim().charAt(0)}
    </Avatar>
  );
}

// ---------------------------------------------------------------------------
// فاز ۱۰۷ — لایهٔ تماس WebRTC: شبکهٔ ویدئوی شرکت‌کنندگان + کنترل میکروفون/دوربین
// ---------------------------------------------------------------------------
function CallOverlay({
  rtc,
  peers,
  localStream,
  state,
  media,
  title,
  callId,
  forcedStopSignal,
  onNotice,
  onHangup,
}: {
  rtc: CallManager;
  peers: CallPeerInfo[];
  localStream: MediaStream | null;
  state: "idle" | "ringing" | "active";
  media: CallMedia;
  title: string;
  callId: string | null;
  /** فاز ۱۳۷ — شمارندهٔ توقف ضبط از رخداد WS (لغو رضایت) */
  forcedStopSignal: number;
  onNotice?: (text: string) => void;
  onHangup: () => void;
}) {
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  // فاز ۱۳۷ — بخش ۴ سند: ضبط جلسه با دروازهٔ رضایت دوطرفه
  const recMgrRef = useRef<RecordingManager | null>(null);
  if (!recMgrRef.current) recMgrRef.current = new RecordingManager();
  const [recState, setRecState] = useState<"idle" | "recording" | "stopping">("idle");
  const [recBusy, setRecBusy] = useState(false);
  const [consentOpen, setConsentOpen] = useState(false);
  const [consentText, setConsentText] = useState<ConsentText | null>(null);
  const [consentStatus, setConsentStatus] = useState<RecordingConsentStatus | null>(null);

  useEffect(() => {
    if (localVideoRef.current && localStream) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (state !== "active") return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [state]);

  const toggleMic = async () => {
    const rtcOn = await rtc.toggleAudio();
    if (typeof rtcOn === "boolean") setMicOn(rtcOn);
  };
  const toggleCam = async () => {
    const rtcOn = await rtc.toggleVideo();
    if (typeof rtcOn === "boolean") setCamOn(rtcOn);
  };

  // فاز ۱۳۷ — وضعیت رضایت: هنگام فعال‌شدن تماس + بازه‌ای ۲۰ ثانیه‌ای
  useEffect(() => {
    if (state !== "active" || !callId) return;
    let alive = true;
    const load = () =>
      fetchConsentStatus(callId)
        .then((s) => {
          if (alive) setConsentStatus(s);
        })
        .catch(() => undefined);
    load();
    const t = setInterval(load, 20000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [state, callId, consentOpen]);

  // توقف ضبط از بیرون (لغو رضایت طرف مقابل / رخداد سرور)
  useEffect(() => {
    if (forcedStopSignal > 0 && recState === "recording") {
      recMgrRef.current?.abort();
      setRecState("idle");
      onNotice?.("ضبط متوقف شد — وضعیت interrupted ثبت شد");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forcedStopSignal]);

  const openConsent = async () => {
    try {
      setConsentText(await fetchConsentText(callId ?? undefined));
      if (callId) setConsentStatus(await fetchConsentStatus(callId));
      setConsentOpen(true);
    } catch (e) {
      onNotice?.(errDetail(e));
    }
  };
  const decideConsent = async (decision: "granted" | "refused") => {
    if (!callId) return;
    setRecBusy(true);
    try {
      setConsentStatus(await submitConsent(callId, decision));
      if (decision === "refused") onNotice?.("رد شما ثبت شد — شروع ضبط مسدود است");
    } catch (e) {
      onNotice?.(errDetail(e));
    }
    setRecBusy(false);
  };
  const beginRecording = async () => {
    if (!callId || !recMgrRef.current) return;
    setRecBusy(true);
    try {
      const rec = await startRecording(callId, media);
      await recMgrRef.current.start({
        recordingId: rec.id,
        media,
        localStream,
        remoteStreams: peers.map((p) => p.stream),
      });
      setRecState("recording");
      setConsentOpen(false);
      onNotice?.("ضبط آغاز شد — نشانگر برای همهٔ طرفین فعال است");
    } catch (e) {
      onNotice?.(errDetail(e));
    }
    setRecBusy(false);
  };
  const endRecording = async () => {
    setRecState("stopping");
    const res = await recMgrRef.current?.stop();
    setRecState("idle");
    if (res?.finalize_error) {
      onNotice?.("ضبط با وقفهٔ ارتباط ذخیره شد (فایل ناقص با وضعیت interrupted علامت خورد)");
    } else {
      onNotice?.("ضبط ذخیره شد — در صفحهٔ «جلسات و ضبط‌ها» قابل پخش است");
    }
  };

  return (
    <Paper sx={{
      position: "fixed", inset: 0, zIndex: 1400, bgcolor: "rgba(10,12,16,.96)",
      p: { xs: 1.5, md: 3 }, overflow: "auto",
    }}>
      <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 2 }}>
        <Typography variant="h6" fontWeight={800} color="#fff" flexGrow={1}>
          {media === "video" ? "🎥 " : "🎧 "}تماس {media === "video" ? "تصویری" : "صوتی"} — {title}
          {state === "active" && ` (${fmtDur(elapsed)})`}
        </Typography>
        <Chip size="small" label={state === "ringing" ? "در حال تماس…" : `${peers.length + 1} نفر`} sx={{ color: "#fff", borderColor: "rgba(255,255,255,.4)" }} variant="outlined" />
        <Button variant="contained" color="error" startIcon={<CallEndRoundedIcon />} onClick={onHangup}>
          پایان تماس
        </Button>
      </Stack>

      <Box sx={{
        display: "grid", gap: 1.5,
        gridTemplateColumns: { xs: "1fr", sm: peers.length > 1 ? "1fr 1fr" : "1fr" },
        maxHeight: "64vh",
      }}>
        {peers.map((p) => (
          <RemoteVideo key={p.id} peer={p} />
        ))}
        {peers.length === 0 && (
          <Paper sx={{ p: 6, textAlign: "center", bgcolor: "rgba(255,255,255,.06)", color: "#cbd5e1" }}>
            <CircularProgress size={28} sx={{ mb: 2, color: "#94a3b8" }} />
            <Typography>در انتظار پیوستن طرف مقابل…</Typography>
            <Typography variant="caption">تماس تا زمان پاسخ در همین حالت زنگ می‌خورد</Typography>
          </Paper>
        )}
      </Box>

      {/* تصویر خودم */}
      {media === "video" && localStream && (
        <Box
          component="video"
          ref={localVideoRef}
          autoPlay
          muted
          playsInline
          sx={{
            position: "fixed", bottom: 86, insetInlineEnd: 24, width: { xs: 120, md: 200 },
            borderRadius: 3, border: "2px solid rgba(255,255,255,.4)", bgcolor: "#000", zIndex: 1410,
          }}
        />
      )}

      <Stack direction="row" spacing={1.5} justifyContent="center" sx={{ position: "fixed", bottom: 20, insetInline: 0 }}>
        <Tooltip title={micOn ? "قطع میکروفون" : "وصل میکروفون"}>
          <IconButton onClick={() => void toggleMic()}
            sx={{ bgcolor: micOn ? "rgba(255,255,255,.14)" : "error.main", color: "#fff", "&:hover": { bgcolor: micOn ? "rgba(255,255,255,.2)" : "error.dark" } }}>
            {micOn ? <MicIcon /> : <MicOffRoundedIcon />}
          </IconButton>
        </Tooltip>
        {media === "video" && (
          <Tooltip title={camOn ? "قطع دوربین" : "وصل دوربین"}>
            <IconButton onClick={() => void toggleCam()}
              sx={{ bgcolor: camOn ? "rgba(255,255,255,.14)" : "error.main", color: "#fff", "&:hover": { bgcolor: camOn ? "rgba(255,255,255,.2)" : "error.dark" } }}>
              {camOn ? <VideocamRoundedIcon /> : <VideocamOffRoundedIcon />}
            </IconButton>
          </Tooltip>
        )}
        {/* فاز ۱۳۷ — ضبط جلسه: شروع فقط با رضایت دوطرفه؛ نشانگر هنگام ضبط */}
        {state === "active" && callId && recState === "recording" && (
          <>
            <Chip
              icon={<FiberManualRecordRoundedIcon />}
              label="در حال ضبط"
              color="error"
              sx={{ color: "#fff", "& .MuiChip-icon": { color: "#fff" } }}
            />
            <Tooltip title="توقف و ذخیرهٔ ضبط">
              <IconButton onClick={() => void endRecording()}
                sx={{ bgcolor: "warning.main", color: "#fff", "&:hover": { bgcolor: "warning.dark" } }}>
                <StopRoundedIcon />
              </IconButton>
            </Tooltip>
          </>
        )}
        {state === "active" && callId && recState !== "recording" && (
          <Tooltip title="شروع ضبط جلسه (با رضایت دو طرف)">
            <span>
              <IconButton onClick={() => void openConsent()} disabled={recState === "stopping"}
                sx={{ bgcolor: "rgba(255,255,255,.14)", color: "#fff", "&:hover": { bgcolor: "rgba(255,255,255,.2)" } }}>
                <FiberManualRecordRoundedIcon />
              </IconButton>
            </span>
          </Tooltip>
        )}
        <Tooltip title="پایان تماس">
          <IconButton onClick={onHangup}
            sx={{ bgcolor: "error.main", color: "#fff", "&:hover": { bgcolor: "error.dark" } }}>
            <CallEndRoundedIcon />
          </IconButton>
        </Tooltip>
      </Stack>

      {/* فاز ۱۳۷ — دیالوگ رضایت‌نامهٔ ضبط (نسخه‌دار) */}
      <Dialog open={consentOpen} onClose={() => setConsentOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>{consentText?.title ?? "رضایت‌نامهٔ ضبط جلسه"}</DialogTitle>
        <DialogContent dividers>
          <Typography sx={{ whiteSpace: "pre-line", fontSize: 14, lineHeight: 2 }}>
            {consentText?.body ?? "در حال دریافت متن رضایت‌نامه…"}
          </Typography>
          {consentStatus && (
            <Stack spacing={1} sx={{ mt: 2 }}>
              {consentStatus.parties.map((p) => (
                <Stack key={p.user_id} direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2">{p.party_role === "counselor" ? "مشاور" : "مراجعه‌کننده"}</Typography>
                  <Chip
                    size="small"
                    color={p.decision === "granted" ? "success" : p.decision === "pending" ? "default" : "error"}
                    label={p.decision === "granted" ? "موافقت" : p.decision === "pending" ? "بدون پاسخ" : "رد/لغو"}
                  />
                </Stack>
              ))}
              {!consentStatus.can_record && (
                <Alert severity="warning" sx={{ mt: 1 }}>
                  بدون رضایت معتبر همهٔ طرفین، شروع ضبط ممکن نیست.
                </Alert>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConsentOpen(false)}>بستن</Button>
          <Button color="error" disabled={recBusy} onClick={() => void decideConsent("refused")}>
            ضبط نمی‌خواهم
          </Button>
          <Button variant="contained" disabled={recBusy || !consentStatus?.can_record} onClick={() => void beginRecording()}>
            می‌پذیرم و ضبط شروع شود
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}

/** ویدئوی شرکت‌کنندهٔ دور — stream به srcObject وصل می‌شود */
function RemoteVideo({ peer }: { peer: CallPeerInfo }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const hasVideo = peer.stream.getVideoTracks().length > 0;
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== peer.stream) {
      el.srcObject = peer.stream;
      void el.play().then(() => setPlaying(true)).catch(() => undefined);
    }
  }, [peer.stream]);

  return (
    <Paper sx={{ position: "relative", bgcolor: "#0b1220", minHeight: 220, display: "grid", placeItems: "center", overflow: "hidden" }}>
      {hasVideo ? (
        <Box component="video" ref={ref} autoPlay playsInline
          sx={{ width: "100%", height: "100%", objectFit: "cover", display: playing ? "block" : "none" }} />
      ) : null}
      {!hasVideo || !playing ? (
        <Stack alignItems="center" spacing={1} sx={{ position: "absolute" }}>
          <Box sx={{
            width: 72, height: 72, borderRadius: "50%", display: "grid", placeItems: "center",
            bgcolor: "rgba(255,255,255,.1)", fontSize: 30, color: "#e2e8f0",
          }}>
            {peer.name?.[0] ?? "؟"}
          </Box>
          <Typography sx={{ color: "#e2e8f0" }}>{peer.name}</Typography>
        </Stack>
      ) : (
        <Typography variant="caption" sx={{ position: "absolute", bottom: 8, right: 10, color: "#e2e8f0", bgcolor: "rgba(0,0,0,.4)", px: 1, borderRadius: 1 }}>
          {peer.name}
        </Typography>
      )}
    </Paper>
  );
}

function fmtDur(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
export default function ChatPage() {
  const { user, refreshMe } = useAuth();
  const queryClient = useQueryClient();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);
  // فاز ۱۱۳ — گفتگوی مقصد ارسال لینک آزمون/پرسشنامه
  const [linkCid, setLinkCid] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [filter, setFilter] = useState<"all" | ConversationKind>("all");
  // فاز ۶۱: تماس تلفنی + نظرسنجی پس از تماس
  const [call, setCall] = useState<CallSessionDto | null>(null);
  const [surveyCtx, setSurveyCtx] = useState<{ templateId: string; callId: string | null } | null>(null);
  // فاز ۱۰۷: پیام‌رسان
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<{ conversationId: string; fromName: string; media: CallMedia } | null>(null);
  const [peers, setPeers] = useState<CallPeerInfo[]>([]);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [rtcState, setRtcState] = useState<"idle" | "ringing" | "active">("idle");
  // فاز ۱۳۷ — سیگنال توقف ضبط از رخدادهای WS (لغو رضایت طرف مقابل)
  const [recForcedStop, setRecForcedStop] = useState(0);
  const [rtcMedia, setRtcMedia] = useState<CallMedia>("audio");
  const [callNotice, setCallNotice] = useState<string | null>(null);
  const [rtcBlockedOpen, setRtcBlockedOpen] = useState(false);
  // فاز ۱۱۰ — پروفایل من
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profileBio, setProfileBio] = useState("");
  const [profileFile, setProfileFile] = useState<File | null>(null);
  const [profilePreview, setProfilePreview] = useState<string | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const profileInputRef = useRef<HTMLInputElement | null>(null);
  const meId = user?.id ?? "";
  const rtcRef = useRef<CallManager | null>(null);
  if (!rtcRef.current) rtcRef.current = new CallManager();

  // بازسازی تماس فعال پس از رفرش صفحه (فاز ۶۱)
  useEffect(() => {
    fetchActiveCall()
      .then((c) => setCall(c))
      .catch(() => undefined);
  }, []);

  // اتصال CallManager به WS + stateها (یک بار)
  useEffect(() => {
    const rtc = rtcRef.current!;
    rtc.setSender((msg) => {
      const ws = (window as unknown as { __roseChatWs?: WebSocket }).__roseChatWs;
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    });
    rtc.onPeersChanged = (list) => setPeers(list);
    rtc.onLocalStream = (s) => setLocalStream(s);
    rtc.onStateChange = (s) => setRtcState(s);
    rtc.onEnded = (reason) => {
      setCallNotice(reason);
      setTimeout(() => setCallNotice((cur) => (cur === reason ? null : cur)), 8000);
    };
    // فاز ۱۳۶ — بخش ۲-۳ سند: پیام وضعیت اتصال تماس (ناپایدار/در حال بازیابی/قطع) به کاربر
    rtc.onNotice = (text) => {
      setCallNotice(text);
      setTimeout(() => setCallNotice((cur) => (cur === text ? null : cur)), 8000);
    };
  }, []);

  const convs = useQuery({
    queryKey: ["chat-conversations"],
    queryFn: fetchConversations,
    refetchInterval: POLL_MS,
  });

  const conversations: Conversation[] = useMemo(() => convs.data ?? [], [convs.data]);
  const active = conversations.find((c) => c.id === activeId) ?? null;
  const canManageActive = active ? active.my_role === "owner" || active.my_role === "admin" : false;
  const canPostActive = active ? active.kind !== "channel" || canManageActive : false;

  // فاز ۱۲۴ — متقاضیِ تنها: «گفتگوی جدید» ندارد؛ گفتگوی نوبت آنلاین خودکار باز می‌شود
  const applicantOnly = !!user?.roles?.length && user.roles.every((r) => r === "APPLICANT");
  // فاز ۱۲۴b — نشست چت من: گفتگو از قبل دیده می‌شود (غیرفعال) و در زمان نوبت فعال می‌گردد
  const mySession = useQuery({
    queryKey: ["my-chat-session"],
    queryFn: fetchMyChatSession,
    enabled: applicantOnly,
    refetchInterval: 30_000,
  });
  const boundConv = conversations.find((c) => c.chat_window) ?? null;
  const sessionConvId = mySession.data?.conversation_id ?? null;
  useEffect(() => {
    if (!applicantOnly || activeId) return;
    if (sessionConvId && conversations.some((c) => c.id === sessionConvId)) {
      setActiveId(sessionConvId);
    } else if (boundConv) {
      setActiveId(boundConv.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicantOnly, sessionConvId, boundConv?.id, conversations.length]);

  // شمارندهٔ کل نخوانده‌ها در عنوان برگه
  const totalUnread = conversations.reduce((s, c) => s + (c.unread || 0), 0);
  useEffect(() => {
    document.title = totalUnread > 0 ? `(${totalUnread}) پیام‌رسان رز` : "پیام‌رسان رز";
  }, [totalUnread]);

  // --- WebSocket زنده‌رسانی (fail-open: قطع → همگام‌سازی دوره‌ای) ---
  const wsRef = useRef<WebSocket | null>(null);
  useEffect(() => {
    let closed = false;
    let retry = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const connect = async () => {
      const token = await ensureAccessToken();
      if (closed) return;
      if (!token) {
        timer = setTimeout(connect, 5000);
        return;
      }
      const ws = new WebSocket(chatWsUrl(token));
      wsRef.current = ws;
      (window as unknown as { __roseChatWs?: WebSocket }).__roseChatWs = ws;
      ws.onopen = () => {
        retry = 0;
        setLive(true);
      };
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(ev.data);
          if (data.type === "message") {
            queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
            if (data.conversation_id === activeId) {
              queryClient.invalidateQueries({
                queryKey: ["chat-messages", activeId],
              });
            }
          } else if (data.type === "conversation-updated") {
            queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
            if (data.conversation_id === activeId) {
              queryClient.invalidateQueries({ queryKey: ["chat-messages", activeId] });
            }
          } else if (data.type === "message-updated") {
            queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
            if (data.conversation_id === activeId) {
              queryClient.invalidateQueries({ queryKey: ["chat-messages", activeId] });
            }
          } else if (data.type === "call") {
            // فاز ۶۱: رخدادهای تماس — incoming/answered/declined/cancelled/ended/survey_pending
            const c = data.call as CallSessionDto | undefined;
            const event = String(data.event || "");
            const openSurvey = (tplId: unknown, callObj: CallSessionDto | undefined) => {
              if (callObj?.callee_id === meId && tplId) {
                setSurveyCtx({ templateId: String(tplId), callId: callObj?.id ?? null });
              }
            };
            if (event === "incoming") {
              setCall(c ?? null);
              playIncomingBeep();
            } else if (event === "survey_pending") {
              setCall(c ?? null);
              openSurvey(data.template_id, c);
            } else if (event === "ended") {
              setCall(c ?? null);
              openSurvey(data.survey_template_id, c);
              setTimeout(() => setCall((cur) => (cur && c && cur.id === c.id ? null : cur)), 6000);
            } else if (c) {
              setCall(c);
            }
          } else if (data.type === "call-signal") {
            // فاز ۱۰۷ — سیگنالینگ WebRTC
            const sig = data as CallSignalMessage;
            if (rtcRef.current?.active) {
              if (sig.event === "join" && sig.conversation_id !== rtcRef.current.conversationId) {
                // فاز ۱۰۹ — مشغول در تماس دیگر: رد خودکار تا زنگ آغازگر بی‌پایان نماند
                const busyWs = wsRef.current;
                if (busyWs && busyWs.readyState === WebSocket.OPEN) {
                  busyWs.send(JSON.stringify({
                    type: "call-signal", conversation_id: sig.conversation_id,
                    event: "decline", media: sig.media, to: sig.from_user_id,
                  }));
                }
              } else {
                void rtcRef.current.handleSignal(sig);
              }
            } else if (sig.event === "join") {
              setIncoming({ conversationId: sig.conversation_id, fromName: sig.from_name, media: (sig.media as CallMedia) || "audio" });
              playIncomingBeep();
            }
          } else if (data.type === "recording") {
            // فاز ۱۳۷ — رخدادهای ضبط: لغو رضایت/توقف از سمت دیگر یا سامانه
            const recEvent = String(data.event || "");
            if (recEvent === "revoked" || recEvent === "stopped") {
              setRecForcedStop((n) => n + 1);
              if (recEvent === "revoked") {
                setCallNotice("ضبط به دلیل لغو رضایت یکی از طرفین متوقف شد");
                setTimeout(() => setCallNotice((cur) => (cur === "ضبط به دلیل لغو رضایت یکی از طرفین متوقف شد" ? null : cur)), 8000);
              }
            }
          } else if (data.type === "read") {
            // فاز ۱۰۹ — تیک آبی هم‌زمان: آخرین خواندن عضو بلافاصله رفرش می‌شود
            queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
            window.dispatchEvent(new CustomEvent("rosepsy-chat-event", { detail: data }));
          } else if (data.type === "typing") {
            window.dispatchEvent(new CustomEvent("rosepsy-chat-event", { detail: data }));
          } else if (data.type === "presence") {
            // فاز ۱۱۰ — وضعیت آنلاین/آفلاین هم‌زمان (روی حافظهٔ فهرست گفتگوها)
            queryClient.setQueryData<Conversation[]>(["chat-conversations"], (cs) =>
              cs?.map((c) => ({
                ...c,
                members: c.members.map((mm) =>
                  mm.user_id === data.user_id
                    ? {
                        ...mm,
                        online: !!data.online,
                        last_seen_at: data.online ? mm.last_seen_at : new Date().toISOString(),
                      }
                    : mm,
                ),
              })),
            );
          }
        } catch {
          /* پیام غیر JSON نادیده گرفته می‌شود */
        }
      };
      ws.onclose = () => {
        setLive(false);
        wsRef.current = null;
        if (!closed) {
          retry = Math.min(retry + 1, 6);
          timer = setTimeout(connect, 1000 * Math.pow(2, retry));
        }
      };
      ws.onerror = () => ws.close();
    };
    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [queryClient, activeId, meId]);

  // ارسال typing از Composer (از طریق رویداد پنجره → WS فعال)
  useEffect(() => {
    const handler = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN && d?.conversation_id) {
        ws.send(JSON.stringify({ type: "typing", conversation_id: d.conversation_id }));
      }
    };
    window.addEventListener("rosepsy-chat-typing", handler);
    return () => window.removeEventListener("rosepsy-chat-typing", handler);
  }, []);

  const invalidateThread = useCallback(
    (cid: string) => {
      queryClient.invalidateQueries({ queryKey: ["chat-messages", cid] });
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
    },
    [queryClient],
  );

  const sendText = useMutation({
    mutationFn: (p: { cid: string; body: string; replyToId?: string }) =>
      sendTextMessage(p.cid, p.body, p.replyToId),
    onSuccess: (_m, p) => {
      setReplyTo(null);
      invalidateThread(p.cid);
    },
    onError: (e) => setError(errDetail(e)),
  });

  const sendVoice = useMutation({
    mutationFn: (p: { cid: string; blob: Blob; durationMs: number; mime: string }) =>
      sendVoiceMessage(p.cid, p.blob, p.durationMs, p.mime),
    onSuccess: (_m, p) => invalidateThread(p.cid),
    onError: (e) => setError(errDetail(e)),
  });

  const sendFile = useMutation({
    mutationFn: (p: { cid: string; file: File; caption?: string }) =>
      sendFileMessage(p.cid, p.file, p.caption),
    onSuccess: (_m, p) => invalidateThread(p.cid),
    onError: (e) => setError(errDetail(e)),
  });

  // فاز ۱۱۳ — ارسال کارت لینک آزمون/پرسشنامه در گفتگو (بند ۸ سند پذیرش سازمانی)
  const sendLink = useMutation({
    mutationFn: (p: { cid: string; payload: { link_kind: "test" | "form"; link_ref: string; link_title?: string; body?: string } }) =>
      sendLinkMessage(p.cid, p.payload),
    onSuccess: (_m, p) => invalidateThread(p.cid),
    onError: (e) => setError(errDetail(e)),
  });

  const editMut = useMutation({
    mutationFn: (p: { id: string; body: string; cid: string }) => editMessage(p.id, p.body),
    onSuccess: (_m, p) => {
      setEditing(null);
      invalidateThread(p.cid);
    },
    onError: (e) => setError(errDetail(e)),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => deleteMessage(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
      if (activeId) queryClient.invalidateQueries({ queryKey: ["chat-messages", activeId] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  const pinMut = useMutation({
    mutationFn: (m: ChatMessage) => (m.pinned ? unpinMessage(m.id) : pinMessage(m.id)),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
      if (activeId) queryClient.invalidateQueries({ queryKey: ["chat-messages", activeId] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  const leaveMut = useMutation({
    mutationFn: (p: { cid: string; uid: string }) => removeConversationMember(p.cid, p.uid),
    onSuccess: (_d, p) => {
      setManageOpen(false);
      if (p.uid === meId) setActiveId(null);
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  // فاز ۶۱: تماس تلفنی مدیریت‌شده (سرور-محور)
  const startCallMut = useMutation({
    mutationFn: (p: { cid: string }) => startCall(p.cid),
    onSuccess: (c) => setCall(c),
    onError: (e) => setError(errDetail(e)),
  });

  // فاز ۱۰۷: تماس صوتی/تصویری WebRTC
  const startRtc = async (media: CallMedia) => {
    if (!active) return;
    if (!canWebRtc()) {
      setRtcBlockedOpen(true);
      return;
    }
    try {
      await rtcRef.current!.start(
        active.id,
        media,
        meId,
        active.members
          .filter((m) => m.user_id !== meId)
          .map((m) => ({ user_id: m.user_id, display_name: m.display_name })),
      );
      setRtcMedia(media);
    } catch (e) {
      setError(e instanceof Error ? e.message : errDetail(e));
    }
  };

  const acceptIncoming = async () => {
    if (!incoming) return;
    const conv = conversations.find((c) => c.id === incoming.conversationId);
    if (!conv) {
      setIncoming(null);
      return;
    }
    try {
      await rtcRef.current!.start(
        conv.id,
        incoming.media,
        meId,
        conv.members.filter((m) => m.user_id !== meId).map((m) => ({ user_id: m.user_id, display_name: m.display_name })),
      );
      setRtcMedia(incoming.media);
      setActiveId(conv.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : errDetail(e));
    }
    setIncoming(null);
  };

  // فاز ۱۰۹ — زنگ بی‌پاسخ ورودی: پس از ۴۵ ثانیه رد خودکار (آغازگر «پاسخی داده نشد» می‌بیند)
  useEffect(() => {
    if (!incoming) return;
    const t = setTimeout(() => declineIncoming(), 45_000);
    return () => clearTimeout(t);
  }, [incoming]);

  const declineIncoming = () => {
    if (incoming) {
      // رد تماس — پیام به آغازگر می‌رسد تا حالت «رد شد» ببیند
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: "call-signal",
          conversation_id: incoming.conversationId,
          event: "decline",
          media: incoming.media,
        }));
      }
    }
    setIncoming(null);
  };

  // ---------- فاز ۱۱۰ — ذخیرهٔ پروفایل (آواتار + نام + معرفی) ----------
  const openProfile = () => {
    setProfileName(user?.display_name ?? "");
    setProfileBio(user?.bio ?? "");
    setProfileFile(null);
    setProfilePreview(null);
    setProfileOpen(true);
  };

  const pickAvatar = (f: File | null) => {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setCallNotice("فقط تصویر JPEG/PNG/WebP مجاز است");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setCallNotice("حجم تصویر باید کمتر از ۵ مگابایت باشد");
      return;
    }
    setProfileFile(f);
    setProfilePreview(URL.createObjectURL(f));
  };

  const saveProfile = async () => {
    setProfileSaving(true);
    try {
      if (profileFile) await uploadMyAvatar(profileFile);
      await updateMyProfile({
        display_name: profileName.trim() || undefined,
        bio: profileBio.trim(),
      });
      await refreshMe();
      queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
      setProfileOpen(false);
      setCallNotice("پروفایل ذخیره شد");
      setTimeout(() => setCallNotice((cur) => (cur === "پروفایل ذخیره شد" ? null : cur)), 4000);
    } catch (e) {
      setError(errDetail(e));
    } finally {
      setProfileSaving(false);
    }
  };

  const filtered = filter === "all" ? conversations : conversations.filter((c) => c.kind === filter);

  return (
    <Stack spacing={2} sx={{ height: { xs: "calc(100dvh - 132px)", md: "calc(100vh - 140px)" }, minHeight: 480 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Typography variant="h6" fontWeight={700}>
          پیام‌رسان رز — گفتگو، گروه و کانال
        </Typography>
        <Stack direction="row" spacing={1} alignItems="center">
          {/* فاز ۱۱۰ — پروفایل من: تصویر + مشخصات */}
          <Tooltip title="پروفایل من (تصویر و مشخصات)">
            <IconButton onClick={() => openProfile()} sx={{ p: 0.5 }}>
              <AvatarImg url={user?.avatar_url} name={user?.display_name} size={30} />
            </IconButton>
          </Tooltip>
          <Chip
            size="small"
            color={live ? "success" : "default"}
            label={live ? "متصل (زنده)" : "حالت همگام‌سازی دوره‌ای"}
            variant="outlined"
          />
          <Button size="small" startIcon={<SearchIcon />} onClick={() => setSearchOpen(true)}>
            جست‌وجو
          </Button>
          {!applicantOnly && (
            <Button variant="contained" startIcon={<ChatIcon />} onClick={() => setNewChatOpen(true)}>
              گفتگوی جدید
            </Button>
          )}
        </Stack>
      </Box>

      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

      {/* فاز ۱۲۶ — داشبورد چت بر پایهٔ نقش (شخصی/سازمان/سامانه) */}
      <ChatSummaryCard />

      {/* فاز ۶۱: نوار وضعیت تماس تلفنی */}
      <CallBanner
        call={call}
        meId={meId}
        onChanged={(c) => setCall(c)}
        onClosed={() => setCall(null)}
        onError={setError}
        onSurvey={(tplId, callId) => setSurveyCtx({ templateId: tplId, callId })}
      />

      {/* فیلتر گفتگوها */}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        {([
          ["all", `همه (${conversations.length})`],
          ["dm", "خصوصی"],
          ["group", "گروه‌ها"],
          ["channel", "کانال‌ها"],
        ] as const).map(([k, label]) => (
          <Chip key={k} size="small" label={label} variant={filter === k ? "filled" : "outlined"}
            color={filter === k ? "primary" : "default"} onClick={() => setFilter(k)} />
        ))}
      </Stack>

      <Stack direction="row" spacing={2} sx={{ flex: 1, minHeight: 0 }}>
        {/* لیست گفتگوها */}
        <Paper variant="outlined" sx={{ width: { xs: "100%", md: 340 }, flexShrink: 0, overflowY: "auto", display: { xs: active ? "none" : "block", md: "block" } }}>
          {/* فاز ۱۱۶ — جلسات گفتگوی آنلاین من (چت مشاورهٔ رزروشده) */}
          <OnlineSessionsBar meId={meId}
            onOpen={(cid) => { setActiveId(cid); setReplyTo(null); setEditing(null); }}
            activeId={activeId} />
          {/* فاز ۱۲۴b — کارت گفتگوی نوبت آنلاین من: غیرفعال تا زمان نوبت */}
          {applicantOnly && mySession.data?.window && !mySession.data.conversation_id && (
            <Alert severity="info" sx={{ m: 1.5, fontSize: 12.5 }}>
              رزرو چت آنلاین شما با{" "}
              <b>{mySession.data.counselor_name ?? "مشاور"}</b> برای{" "}
              <b>{formatJalaliDateTime(mySession.data.window.start_at)}</b> ثبت شده است؛
              گفتگو دقیقاً در زمان نوبت فعال می‌شود.
            </Alert>
          )}
          {convs.isLoading && <CircularProgress size={24} sx={{ mx: "auto", display: "block", mt: 4 }} />}
          {!convs.isLoading && filtered.length === 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ p: 3, textAlign: "center" }}>
              {applicantOnly
                ? "گفتگوی شما با مشاور، هم‌زمان با نوبت آنلاین رزروشده‌تان فعال می‌شود."
                : "هنوز گفتگویی ندارید. با «گفتگوی جدید» گفتگوی خصوصی، گروه یا کانال بسازید."}
            </Typography>
          )}
          {filtered.map((c) => {
            const peer = c.kind === "dm" ? c.members.find((m) => m.user_id !== meId) : null;
            return (
              <Box
                key={c.id}
                onClick={() => { setActiveId(c.id); setReplyTo(null); setEditing(null); }}
                sx={{
                  px: 1.5,
                  py: 1.2,
                  cursor: "pointer",
                  borderBottom: 1,
                  borderColor: "divider",
                  bgcolor: c.id === activeId ? "action.selected" : "transparent",
                  "&:hover": { bgcolor: "action.hover" },
                }}
              >
                <Box display="flex" justifyContent="space-between" alignItems="center">
                  <Typography variant="body2" fontWeight={700} noWrap sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                    {peer ? (
                      <AvatarImg url={peer.avatar_url} name={peer.display_name} size={26} />
                    ) : (
                      <span>{kindIcon(c.kind)}</span>
                    )}
                    {peer && peer.online && (
                      <Box component="span" sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "success.main", display: "inline-block" }} />
                    )}
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>{c.title}</Box>
                  </Typography>
                  {c.unread > 0 && <Badge color="error" badgeContent={c.unread} />}
                </Box>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
                  {c.last_message ? `${c.last_message.sender_name ? c.last_message.sender_name + ": " : ""}${c.last_message.preview}` : "—"}
                </Typography>
                {c.last_message_at && (
                  <Typography variant="caption" color="text.disabled" sx={{ fontSize: 10 }}>
                    {formatJalaliDateTime(c.last_message_at)}
                  </Typography>
                )}
              </Box>
            );
          })}
        </Paper>

        {/* ترد گفتگو */}
        {active ? (
          <Thread
            key={active.id}
            conversation={active}
            meId={meId}
            busy={sendText.isPending || sendVoice.isPending || sendFile.isPending}
            canManage={canManageActive}
            canPost={canPostActive}
            onBack={() => setActiveId(null)}
            onSendText={(body, replyToId) => sendText.mutate({ cid: active.id, body, replyToId })}
            onSendVoice={(blob, ms, mime) => sendVoice.mutate({ cid: active.id, blob, durationMs: ms, mime })}
            onSendFile={(file, caption) => sendFile.mutate({ cid: active.id, file, caption })}
            onEditSave={(id, body, cid) => editMut.mutate({ id, body, cid })}
            onDelete={(m) => deleteMut.mutate(m.id)}
            onPin={(m) => pinMut.mutate(m)}
            onManage={() => setManageOpen(true)}
            onForward={(m) => setForwardMsg(m)}
            onSendLink={() => setLinkCid(active.id)}
            onCallPhone={() => startCallMut.mutate({ cid: active.id })}
            callStarting={startCallMut.isPending}
            onRtcStart={(media) => void startRtc(media)}
            onLeaveSelf={() => leaveMut.mutate({ cid: active.id, uid: meId })}
            replyTo={replyTo}
            setReplyTo={setReplyTo}
            editing={editing}
            setEditing={setEditing}
            onImageOpen={(url) => setImagePreview(url)}
          />
        ) : (
          <Paper variant="outlined" sx={{ flex: 1, display: "grid", placeItems: "center" }}>
            <Typography variant="body2" color="text.secondary">
              یک گفتگو را از فهرست انتخاب کنید.
            </Typography>
          </Paper>
        )}
      </Stack>

      {/* فاز ۱۱۳ — دیالوگ ارسال لینک آزمون/پرسشنامه در گفتگو */}
      <SendLinkDialog
        open={!!linkCid}
        pending={sendLink.isPending}
        onClose={() => setLinkCid(null)}
        onSend={(payload) => linkCid && sendLink.mutate({ cid: linkCid, payload })}
        onSent={() => setLinkCid(null)}
      />

      {/* گفتگوی جدید: خصوصی/گروه/کانال */}
      <NewChatDialog
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        onStarted={(cid) => {
          setNewChatOpen(false);
          setActiveId(cid);
          queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
        }}
        onError={setError}      />

      {/* مدیریت گروه/کانال: نام، توضیحات، اعضا، نقش‌ها */}
      {active && (
        <ManageDialog
          open={manageOpen}
          conversation={active}
          meId={meId}
          onClose={() => setManageOpen(false)}
          onChanged={() => {
            queryClient.invalidateQueries({ queryKey: ["chat-conversations"] });
            queryClient.invalidateQueries({ queryKey: ["chat-messages", active.id] });
          }}
          onLeave={(uid) => leaveMut.mutate({ cid: active.id, uid })}
          onError={setError}
        />
      )}

      {/* فوروارد پیام */}
      <ForwardDialog
        message={forwardMsg}
        conversations={conversations}
        onClose={() => setForwardMsg(null)}
        onDone={(cid) => {
          setForwardMsg(null);
          invalidateThread(cid);
        }}
        onError={setError}
      />

      {/* جست‌وجوی سراسری */}
      <SearchDialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenConversation={(cid) => {
          setSearchOpen(false);
          setActiveId(cid);
          queryClient.invalidateQueries({ queryKey: ["chat-messages", cid] });
        }}
      />

      {/* تماس ورودی WebRTC */}
      <Dialog open={!!incoming} onClose={declineIncoming} maxWidth="xs" fullWidth>
        <DialogTitle>تماس ورودی 📞</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {incoming?.media === "video" ? "تماس تصویری" : "تماس صوتی"} از «{incoming?.fromName}» — {KIND_TITLE[(conversations.find((c) => c.id === incoming?.conversationId)?.kind) ?? "dm"]}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button color="error" onClick={declineIncoming}>رد</Button>
          <Button variant="contained" color="success" onClick={() => void acceptIncoming()}>
            پاسخ به تماس
          </Button>
        </DialogActions>
      </Dialog>

      {/* لایهٔ تماس فعال WebRTC */}
      {rtcState !== "idle" && rtcRef.current && (
        <CallOverlay
          rtc={rtcRef.current}
          peers={peers}
          localStream={localStream}
          state={rtcState}
          media={rtcMedia}
          title={active?.title ?? "گفتگو"}
          callId={call?.id ?? null}
          forcedStopSignal={recForcedStop}
          onNotice={setCallNotice}
          onHangup={() => void rtcRef.current!.hangup()}
        />
      )}

      {/* فاز ۱۰۹ — اعلان پایان تماس با دلیل (رد شد / پاسخی داده نشد / پایان از طرف مقابل) */}
      {callNotice && (
        <Alert severity="info" onClose={() => setCallNotice(null)} sx={{ position: "fixed", bottom: 16, insetInlineStart: 16, zIndex: 1500, maxWidth: 380 }}>
          {callNotice}
        </Alert>
      )}

      {/* فاز ۱۰۹ — مرورگر/نشانی بدون پشتیبانی رسانه: راهنمای واضح به‌جای سکوت */}
      <Dialog open={rtcBlockedOpen} onClose={() => setRtcBlockedOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>تماس وب در این نشانی ممکن نیست</DialogTitle>
        <DialogContent>
          <DialogContentText component="div">
            <Typography variant="body2" component="div" sx={{ mb: 1 }}>
              تماس صوتی/تصویری وب به‌دلیل سیاست امنیتی مرورگرها فقط روی <b>HTTPS</b> (یا localhost) کار می‌کند و رز دکتر فعلاً روی HTTP سرو می‌شود.
            </Typography>
            <Typography variant="body2" component="div" sx={{ mb: 1 }}>
              <b>راه‌حل:</b> روی سرور، پس از باز کردن TCP 443 در پنل هاستینگ، اسکریپت <code>deploy\windows\rosepsy-server-tls.ps1</code> را اجرا کنید و سپس پنل را با نشانی <code>https://rosedoctor.ir/panel/</code> باز کنید.
            </Typography>
            <Typography variant="body2" component="div">
              تا فعال‌شدن HTTPS می‌توانید از دکمهٔ <b>«تماس تلفنی مدیریت‌شده»</b> (آیکون صوتی در سربرگ) استفاده کنید؛ تماس وب را در محیط آزمایشی localhost هم می‌توانید بیازمایید.
            </Typography>
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRtcBlockedOpen(false)}>فهمیدم</Button>
        </DialogActions>
      </Dialog>

      {/* بزرگ‌نمایی تصویر پیام */}
      <Dialog open={!!imagePreview} onClose={() => setImagePreview(null)} maxWidth="lg" fullWidth>
        <DialogContent sx={{ p: 1, textAlign: "center", bgcolor: "#111" }}>
          {imagePreview && (
            <Box component="img" src={imagePreview} alt="تصویر پیام" sx={{ maxWidth: "100%", maxHeight: "80vh" }} />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImagePreview(null)}>بستن</Button>
        </DialogActions>
      </Dialog>

      {/* فاز ۱۱۰ — دیالوگ پروفایل من: تصویر پروفایل + مشخصات */}
      <Dialog open={profileOpen} onClose={() => setProfileOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>پروفایل من</DialogTitle>
        <DialogContent>
          <Stack alignItems="center" spacing={1} sx={{ mt: 1 }}>
            <Box sx={{ position: "relative" }}>
              <AvatarImg url={profilePreview ?? user?.avatar_url} name={profileName || user?.display_name} size={84} />
              <Tooltip title="انتخاب تصویر">
                <IconButton
                  size="small"
                  onClick={() => profileInputRef.current?.click()}
                  sx={{ position: "absolute", bottom: -4, insetInlineEnd: -4, bgcolor: "background.paper", boxShadow: 1 }}
                >
                  <PhotoCameraRoundedIcon sx={{ fontSize: 18 }} />
                </IconButton>
              </Tooltip>
            </Box>
            {profileFile && (
              <Button size="small" color="error" onClick={() => { setProfileFile(null); setProfilePreview(null); }}>
                حذف تصویر انتخاب‌شده
              </Button>
            )}
            {user?.avatar_url && !profileFile && (
              <Button size="small" color="error" onClick={() => { void deleteMyAvatar().then(() => refreshMe()); }}>
                حذف تصویر پروفایل فعلی
              </Button>
            )}
            <input
              ref={profileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => pickAvatar(e.target.files?.[0] ?? null)}
            />
          </Stack>
          <TextField
            label="نام نمایشی"
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
            fullWidth
            size="small"
            margin="normal"
            inputProps={{ maxLength: 120 }}
          />
          <TextField
            label="معرفی کوتاه (بیو)"
            value={profileBio}
            onChange={(e) => setProfileBio(e.target.value)}
            fullWidth
            size="small"
            margin="normal"
            multiline
            minRows={3}
            inputProps={{ maxLength: 600 }}
            helperText={`${profileBio.length}/600`}
          />
          <Typography variant="caption" color="text.secondary">
            نام کاربری: {user?.username}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setProfileOpen(false)}>انصراف</Button>
          <Button variant="contained" disabled={profileSaving} onClick={() => void saveProfile()}>
            {profileSaving ? "در حال ذخیره…" : "ذخیره"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* فاز ۶۱: نظرسنجی پس از پایان تماس تلفنی */}
      <PostCallSurveyDialog
        templateId={surveyCtx?.templateId ?? null}
        callId={surveyCtx?.callId ?? null}
        onClose={() => setSurveyCtx(null)}
      />
    </Stack>
  );
}

// ---------------------------------------------------------------------------
function Thread({
  conversation,
  meId,
  canManage,
  canPost,
  onBack,
  onSendText,
  onSendVoice,
  onSendFile,
  onEditSave,
  onDelete,
  onPin,
  onManage,
  onForward,
  onSendLink,
  onCallPhone,
  callStarting,
  onRtcStart,
  onLeaveSelf,
  replyTo,
  setReplyTo,
  editing,
  setEditing,
  onImageOpen,
  busy,
}: {
  conversation: Conversation;
  meId: string;
  canManage: boolean;
  canPost: boolean;
  onBack: () => void;  onSendText: (body: string, replyToId?: string) => void;
  onSendVoice: (blob: Blob, durationMs: number, mime: string) => void;
  onSendFile: (file: File, caption?: string) => void;
  onEditSave: (messageId: string, body: string, cid: string) => void;
  onDelete: (m: ChatMessage) => void;
  onPin: (m: ChatMessage) => void;
  onManage: () => void;
  onForward: (m: ChatMessage) => void;
  onSendLink: () => void;
  onCallPhone: () => void;
  callStarting: boolean;
  onRtcStart: (media: CallMedia) => void;
  onLeaveSelf: () => void;
  replyTo: ChatMessage | null;
  setReplyTo: (m: ChatMessage | null) => void;
  editing: ChatMessage | null;
  setEditing: (m: ChatMessage | null) => void;
  onImageOpen: (url: string) => void;
  busy: boolean;
}) {
  const [text, setText] = useState("");
  const [typingUsers, setTypingUsers] = useState<Record<string, number>>({});
  const [menuAnchor, setMenuAnchor] = useState<{ x: number; y: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastMsg = useRef<string | null>(null);

  const msgs = useQuery({
    queryKey: ["chat-messages", conversation.id],
    queryFn: () => fetchMessages(conversation.id),
    refetchInterval: POLL_MS,
  });

  const items: ChatMessage[] = useMemo(() => msgs.data ?? [], [msgs.data]);

  // فاز ۱۲۴ — گفتگوی متصل به نوبت آنلاین: ارسال فقط داخل بازهٔ [start_at, end_at].
  // پیش از شروع: بنر «فعال می‌شود»؛ داخل بازه: شمارش معکوس تا پایان؛ پس از آن: بسته.
  const cw = conversation.chat_window ?? null;
  const [nowTs, setNowTs] = useState(Date.now());
  useEffect(() => {
    if (!cw) return;
    setNowTs(Date.now());
    const t = setInterval(() => setNowTs(Date.now()), 30_000);
    return () => clearInterval(t);
  }, [cw?.start_at, cw?.end_at, cw]);
  const winState: "before" | "active" | "after" | null = !cw
    ? null
    : nowTs < new Date(cw.start_at).getTime()
      ? "before"
      : nowTs > new Date(cw.end_at).getTime()
        ? "after"
        : "active";
  const winOpen = !cw || winState === "active";
  const minutesLeft = cw && winState === "active"
    ? Math.max(0, Math.round((new Date(cw.end_at).getTime() - nowTs) / 60000))
    : 0;

  // اسکرول به پایین روی پیام تازه
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const last = items[items.length - 1];
    if (last && last.id !== lastMsg.current) {
      lastMsg.current = last.id;
      requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
    }
  }, [items]);

  // علامت‌گذاری خوانده‌شدن — فاز ۱۱۰: بدون شرط فرستنده (تا آخرین پیامِ هر کسی)
  // و با پاک شدن «فوری» نشان نخواندهٔ فهرست (باگ گزارش‌شده: نشان ۱۲ باقی می‌ماند)
  const qc = useQueryClient();
  useEffect(() => {
    const last = items[items.length - 1];
    if (!last) return;
    markRead(conversation.id, last.id)
      .then(() => {
        qc.setQueryData<Conversation[]>(["chat-conversations"], (cs) =>
          cs?.map((c) => (c.id === conversation.id ? { ...c, unread: 0 } : c)),
        );
      })
      .catch(() => undefined);
  }, [items, conversation.id, meId, qc]);

  // شنوندهٔ رویدادهای typing/read از WS (از طریق CustomEvent)
  useEffect(() => {
    const handler = (ev: Event) => {
      const d = (ev as CustomEvent).detail;
      if (d?.conversation_id !== conversation.id) return;
      if (d.type === "typing" && d.display_name) {
        setTypingUsers((prev) => ({ ...prev, [d.display_name]: Date.now() }));
        setTimeout(() => {
          setTypingUsers((prev) => {
            const next = { ...prev };
            Object.keys(next).forEach((k) => {
              if (Date.now() - next[k] > 3200) delete next[k];
            });
            return next;
          });
        }, 3300);
      }
    };
    window.addEventListener("rosepsy-chat-event", handler);
    return () => window.removeEventListener("rosepsy-chat-event", handler);
  }, [conversation.id]);

  const typingLabel = Object.keys(typingUsers).join("، ");

  const submit = () => {
    if (editing) {
      const body = text.trim();
      if (!body) return;
      onEditSave(editing.id, body, conversation.id);
      setText("");
      setEditing(null);
      return;
    }
    const body = text.trim();
    if (!body) return;
    setText("");
    onSendText(body, replyTo?.id);
    setReplyTo(null);
  };

  const otherMembers = conversation.members.filter((m) => m.user_id !== meId);
  const membersLabel = otherMembers.length <= 4
    ? otherMembers.map((m) => m.display_name ?? m.username).join("، ")
    : `${conversation.members.length} عضو`;

  return (
    <Paper variant="outlined" sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
      {/* سربرگ */}
      <Box sx={{ p: 1.5, borderBottom: 1, borderColor: "divider", display: "flex", alignItems: "center", gap: 1 }}>
        <IconButton sx={{ display: { md: "none" } }} onClick={onBack}>
          <ArrowBackIcon />
        </IconButton>
        {/* فاز ۱۱۰ — تصویر پروفایل گفتگوی دو نفره */}
        {conversation.kind === "dm" && (
          <AvatarImg
            url={otherMembers[0]?.avatar_url}
            name={otherMembers[0]?.display_name}
            size={38}
          />
        )}
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} noWrap sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <span>{kindIcon(conversation.kind)}</span>
            <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>{conversation.title}</Box>
            <Chip size="small" variant="outlined" label={KIND_TITLE[conversation.kind]} sx={{ fontSize: 10, height: 20 }} />
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
            {conversation.description || membersLabel}
          </Typography>
          {/* فاز ۱۱۰ — وضعیت آنلاین/غیرآنلاین */}
          {conversation.kind === "dm" && otherMembers[0] && (
            <Typography variant="caption" noWrap sx={{ display: "block", color: otherMembers[0].online ? "success.main" : "text.disabled", fontWeight: otherMembers[0].online ? 700 : 400 }}>
              {otherMembers[0].online
                ? "● آنلاین"
                : otherMembers[0].last_seen_at
                  ? `آخرین بازدید: ${formatJalaliDateTime(otherMembers[0].last_seen_at)}`
                  : "غیرآنلاین"}
            </Typography>
          )}
          {conversation.kind !== "dm" && otherMembers.some((m) => m.online) && (
            <Typography variant="caption" noWrap sx={{ display: "block", color: "success.main" }}>
              ● {otherMembers.filter((m) => m.online).length} نفر آنلاین
            </Typography>
          )}
        </Box>
        <Box sx={{ flex: 1 }} />
        {/* تماس صوتی/تصویری WebRTC — تک‌نفره و گروهی */}
        {conversation.kind !== "channel" && (
          <>
            <Tooltip title="تماس صوتی (وب)">
              <IconButton color="success" onClick={() => onRtcStart("audio")}>
                <PhoneRoundedIcon />
              </IconButton>
            </Tooltip>
            <Tooltip title="تماس تصویری (وب)">
              <IconButton color="success" onClick={() => onRtcStart("video")}>
                <VideocamRoundedIcon />
              </IconButton>
            </Tooltip>
          </>
        )}
        {/* فاز ۶۱: تماس تلفنی مدیریت‌شده — فقط گفتگوی دو نفره */}
        {conversation.kind === "dm" && (
          <Tooltip title="تماس تلفنی مدیریت‌شده (پس از پایان، نظرسنجی برای مراجع فعال می‌شود)">
            <span>
              <IconButton color="primary" onClick={onCallPhone} disabled={callStarting}>
                <AudioFileRoundedIcon />
              </IconButton>
            </span>
          </Tooltip>
        )}
        <Tooltip title="مدیریت و اقدام‌های دیگر">
          <IconButton onClick={(e) => setMenuAnchor({ x: e.clientX, y: e.clientY })}>
            <MoreVertRoundedIcon />
          </IconButton>
        </Tooltip>
        <Menu open={!!menuAnchor} onClose={() => setMenuAnchor(null)} anchorReference="anchorPosition"
          anchorPosition={menuAnchor ? { top: menuAnchor.y, left: menuAnchor.x } : undefined}>
          <MenuItem onClick={() => { setMenuAnchor(null); onManage(); }}>
            مدیریت گفتگو و اعضا
          </MenuItem>
          {/* فاز ۱۱۳ — ارسال لینک آزمون/پرسشنامه (بند ۸ سند پذیرش سازمانی) */}
          <MenuItem onClick={() => { setMenuAnchor(null); onSendLink(); }}>
            ارسال لینک آزمون / پرسشنامه
          </MenuItem>
          <MenuItem onClick={() => {
            setMenuAnchor(null);
            if (window.confirm(`از «${conversation.title}» خارج می‌شوید؟`)) {
              onLeaveSelf();
            }
          }}>
            خروج از گفتگو
          </MenuItem>
        </Menu>
      </Box>

      {/* پیام سنجاق‌شده */}
      {conversation.pinned_message && (
        <Box sx={{ px: 2, py: 1, bgcolor: "warning.lighter", borderBottom: 1, borderColor: "divider", display: "flex", gap: 1, alignItems: "center" }}>
          <PushPinRoundedIcon sx={{ fontSize: 16, color: "warning.main" }} />
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ display: "block", fontWeight: 700 }}>
              پیام سنجاق‌شده — {conversation.pinned_message.sender_name ?? "سامانه"}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
              {conversation.pinned_message.body ?? KIND_LABEL[conversation.pinned_message.kind] ?? "پیام"}
            </Typography>
          </Box>
        </Box>
      )}

      {/* پیام‌ها */}
      <Box ref={scrollRef} sx={{ flex: 1, overflowY: "auto", p: 2, bgcolor: "background.default" }}>
        {msgs.isLoading && <CircularProgress size={24} sx={{ mx: "auto", display: "block" }} />}
        {items.map((m) => {
          const mine = m.sender_id === meId;
          return (
            <MessageBubble
              key={m.id}
              m={m}
              mine={mine}
              conversation={conversation}
              meId={meId}
              canManage={canManage}
              onReply={(x) => setReplyTo(x)}
              onForward={onForward}
              onEdit={(x) => { setEditing(x); setText(x.body ?? ""); }}
              onDelete={onDelete}
              onPin={onPin}
              onUnpin={onPin}
              onImageOpen={onImageOpen}
            />
          );
        })}
      </Box>

      {/* نوار تایپ */}
      {typingLabel && (
        <Typography variant="caption" color="text.secondary" sx={{ px: 2, pb: 0.5 }}>
          {typingLabel} در حال نوشتن…
        </Typography>
      )}
      {/* فاز ۱۲۴ — وضعیت پنجرهٔ زمانی گفتگوی متصل به نوبت */}
      {cw && winState === "before" && (
        <Alert severity="info" sx={{ mx: 2, mb: 1, fontSize: 13 }}>
          این گفتگو متصل به نوبت آنلاین شماست و از{" "}
          <b>{formatJalaliDateTime(cw.start_at)}</b> فعال می‌شود. تا آن زمان ارسال پیام ممکن نیست.
        </Alert>
      )}
      {cw && winState === "active" && (
        <Alert severity="success" sx={{ mx: 2, mb: 1, fontSize: 13 }}>
          گفتگوی نوبت آنلاین فعال است — حدود <b>{minutesLeft.toLocaleString("fa-IR")} دقیقه</b> تا پایان این بازه.
        </Alert>
      )}
      {cw && winState === "after" && (
        <Alert severity="warning" sx={{ mx: 2, mb: 1, fontSize: 13 }}>
          زمان این گفتگو پایان یافته است. برای ادامهٔ مشاوره، نوبت جدید رزرو کنید.
        </Alert>
      )}
      <Composer
        disabled={busy || !winOpen}
        canPost={canPost && winOpen}
        text={text}
        setText={setText}
        replyTo={replyTo}
        onCancelReply={() => setReplyTo(null)}
        editing={editing}
        onCancelEdit={() => setEditing(null)}
        onSend={submit}
        onVoice={(blob, ms, mime) => onSendVoice(blob, ms, mime)}
        onSendFile={(file, caption) => onSendFile(file, caption)}
        onTyping={() => {
          wsSendTyping(conversation.id);
        }}
      />
    </Paper>
  );
}

// ارسال typing روی WS باز (fail-open)
function wsSendTyping(conversationId: string) {
  // رویداد از طریق ref سراسری نمی‌گذرد؛ ساده: استفاده از رویداد پنجره — WS در ChatPage
  window.dispatchEvent(new CustomEvent("rosepsy-chat-typing", { detail: { conversation_id: conversationId } }));
}

// ---------------------------------------------------------------------------
const Composer = ({
  text,
  setText,
  onSend,
  onVoice,
  onSendFile,
  onTyping,
  disabled,
  canPost,
  replyTo,
  onCancelReply,
  editing,
  onCancelEdit,
}: {
  text: string;
  setText: (t: string) => void;
  onSend: () => void;
  onVoice: (blob: Blob, durationMs: number, mime: string) => void;
  onSendFile: (file: File, caption?: string) => void;
  onTyping: () => void;
  disabled: boolean;
  canPost: boolean;
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  editing: ChatMessage | null;
  onCancelEdit: () => void;
}) => {
  // فاز ۶۱: ضبط با پیش‌نمایش (ارسال/حذف) + بارگذاری فایل صوتی + راهنمای میکروفون
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [previewBlob, setPreviewBlob] = useState<{ blob: Blob; ms: number; mime: string } | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAt = useRef(0);
  const lastTypingSent = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const canRecord = canRecordAudio();

  const startRec = async () => {
    if (!canRecord) {
      setHelpOpen(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeCandidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
      const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => e.data.size > 0 && chunksRef.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || "audio/webm" });
        const ms = Date.now() - startedAt.current;
        setRecording(false);
        // فاز ۶۱: پیش از ارسال، پیش‌نمایش و امکان حذف
        if (blob.size > 1024) setPreviewBlob({ blob, ms, mime: blob.type || "audio/webm" });
      };
      recorderRef.current = rec;
      startedAt.current = Date.now();
      setSeconds(0);
      setMicError(null);
      rec.start();
      setRecording(true);
    } catch (err) {
      // خطاها دیگر بی‌صدا نیستند — پیام روشن به کاربر
      const name = (err as { name?: string })?.name ?? "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setMicError("دسترسی به میکروفون داده نشد. از تنظیمات مرورگر اجازهٔ میکروفون را برای این سایت فعال کنید.");
      } else if (name === "NotFoundError") {
        setMicError("میکروفونی پیدا نشد. اتصال میکروفون را بررسی کنید.");
      } else {
        setMicError("ضبط صدا ممکن نشد. می‌توانید فایل صوتی ضبط‌شده را بارگذاری کنید.");
      }
      setRecording(false);
    }
  };

  const stopRec = () => {
    recorderRef.current?.stop();
    recorderRef.current = null;
  };

  const cancelRec = () => {
    const rec = recorderRef.current;
    if (rec && rec.state !== "inactive") {
      rec.onstop = null;
      rec.stop();
      rec.stream?.getTracks().forEach((t) => t.stop());
    }
    recorderRef.current = null;
    setRecording(false);
  };

  const sendPreview = () => {
    if (previewBlob) onVoice(previewBlob.blob, previewBlob.ms, previewBlob.mime);
    setPreviewBlob(null);
  };

  const onPickAudioFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("audio")) {
      setMicError("فقط فایل صوتی (mp3، wav، m4a، ogg، webm) قابل ارسال است.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMicError("حجم فایل صوتی بیش از ۵ مگابایت است.");
      return;
    }
    onVoice(file, 0, file.type || "audio/mpeg");
  };

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [recording]);

  if (!canPost) {
    return (
      <Box sx={{ p: 2, borderTop: 1, borderColor: "divider" }}>
        <Alert severity="info" icon={<CampaignRoundedIcon />}>
          این یک کانال اطلاع‌رسانی است؛ فقط مدیران می‌توانند پیام بگذارند.
        </Alert>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 1.5, borderTop: 1, borderColor: "divider" }}>
      {/* نوار پاسخ / ویرایش */}
      {replyTo && !editing && (
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1, p: 1, bgcolor: "action.hover", borderRadius: 1.5 }}>
          <ReplyRoundedIcon sx={{ fontSize: 18 }} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="caption" sx={{ display: "block", fontWeight: 700 }}>
              پاسخ به {replyTo.sender_name}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
              {replyTo.body ?? KIND_LABEL[replyTo.kind] ?? "پیام"}
            </Typography>
          </Box>
          <IconButton size="small" onClick={onCancelReply}><CloseIcon /></IconButton>
        </Stack>
      )}
      {editing && (
        <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1, p: 1, bgcolor: "info.lighter", borderRadius: 1.5 }}>
          <EditRoundedIcon sx={{ fontSize: 18 }} />
          <Typography variant="caption" sx={{ flex: 1 }}>
            در حال ویرایش پیام — متن تازه را بنویسید و ارسال بزنید
          </Typography>
          <IconButton size="small" onClick={() => { onCancelEdit(); setText(""); }}><CloseIcon /></IconButton>
        </Stack>
      )}

      {/* پیش‌نمایش فایل ضمیمه */}
      {pendingFile ? (
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1, p: 1, bgcolor: "action.hover", borderRadius: 1.5 }}>
          <Typography sx={{ fontSize: 20 }}>📎</Typography>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography variant="body2" noWrap>{pendingFile.name}</Typography>
            <Typography variant="caption" color="text.secondary">{formatBytes(pendingFile.size)}</Typography>
          </Box>
          <Button size="small" color="error" onClick={() => setPendingFile(null)}>حذف</Button>
          <Button size="small" variant="contained" startIcon={<SendIcon />}
            onClick={() => { if (pendingFile) onSendFile(pendingFile, text.trim() || undefined); setPendingFile(null); setText(""); }}>
            ارسال فایل
          </Button>
        </Stack>
      ) : null}

      {/* پیش‌نمایش پیام صوتی پیش از ارسال */}
      {previewBlob ? (
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1, p: 1, bgcolor: "#f6faf6", borderRadius: 1.5, border: "1px solid #dcedc8" }}>
          <Typography variant="caption" color="text.secondary">
            پیش‌نمایش پیام صوتی ({Math.max(1, Math.round(previewBlob.ms / 1000))} ثانیه)
          </Typography>
          <audio controls src={URL.createObjectURL(previewBlob.blob)} style={{ height: 34, flex: 1, maxWidth: 320 }} />
          <Button size="small" color="error" onClick={() => setPreviewBlob(null)}>حذف</Button>
          <Button size="small" variant="contained" startIcon={<SendIcon />} onClick={sendPreview}>
            ارسال
          </Button>
        </Stack>
      ) : null}

      {/* حالت ضبط زنده */}
      {recording ? (
        <Stack direction="row" alignItems="center" spacing={1.5} sx={{ mb: 1, p: 1, bgcolor: "#fff5f5", borderRadius: 1.5, border: "1px solid #f3c1c1" }}>
          <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: "error.main", animation: "pulse 1s infinite", "@keyframes pulse": { "50%": { opacity: 0.3 } } }} />
          <Typography variant="body2" color="error.main" fontWeight={700}>
            در حال ضبط… {seconds}s
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button size="small" onClick={cancelRec}>لغو</Button>
          <Button size="small" variant="contained" color="error" startIcon={<StopIcon />} onClick={stopRec}>
            پایان ضبط
          </Button>
        </Stack>
      ) : null}

      {micError ? (
        <Alert severity="warning" onClose={() => setMicError(null)} sx={{ mb: 1 }}>
          {micError}{" "}
          <Button size="small" onClick={() => setHelpOpen(true)}>راهنمای فعال‌سازی</Button>
        </Alert>
      ) : null}

      <TextField
        fullWidth
        multiline
        maxRows={4}
        size="small"
        placeholder={editing ? "متن ویرایش‌شده…" : "پیام خود را بنویسید…"}
        value={text}
        disabled={disabled}
        onChange={(e) => {
          setText(e.target.value);
          const now = Date.now();
          if (now - lastTypingSent.current > 2000) {
            lastTypingSent.current = now;
            onTyping();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (!disabled) onSend();
          }
        }}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <Tooltip title="ارسال فایل/تصویر/ویدئو (تا ۱۰۰ مگابایت)">
                <IconButton disabled={disabled} onClick={() => fileInputRef.current?.click()}>
                  <AttachFileRoundedIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title="بارگذاری فایل صوتی (همیشه کار می‌کند)">
                <IconButton
                  disabled={disabled}
                  onClick={() => audioInputRef.current?.click()}
                >
                  <AudioFileRoundedIcon />
                </IconButton>
              </Tooltip>
              <Tooltip title={recording ? "پایان ضبط" : "ضبط پیام صوتی"}>
                <IconButton
                  color={recording ? "error" : "default"}
                  onClick={() => (recording ? stopRec() : startRec())}
                  disabled={disabled}
                >
                  {recording ? <StopIcon /> : <MicIcon />}
                </IconButton>
              </Tooltip>
              <IconButton color="primary" onClick={onSend} disabled={disabled || !text.trim()}>
                <SendIcon />
              </IconButton>
            </InputAdornment>
          ),
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setPendingFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={audioInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm"
        hidden
        onChange={(e) => {
          onPickAudioFile(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <MicHelpDialog open={helpOpen} onClose={() => setHelpOpen(false)} />
    </Box>
  );
};

// ---------------------------------------------------------------------------
// فاز ۱۰۷ — گفتگوی جدید: گفتگوی خصوصی / گروه / کانال
// ---------------------------------------------------------------------------
function NewChatDialog({
  open,
  onClose,
  onStarted,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  onStarted: (conversationId: string) => void;
  onError: (msg: string) => void;
}) {
  const [tab, setTab] = useState(0);
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<DirectoryUser[]>([]);
  const directory = useQuery({
    queryKey: ["chat-directory", search],
    queryFn: () => fetchChatDirectory(search),
    enabled: open,
  });

  const start = useMutation({
    mutationFn: startConversation,
    onSuccess: (c) => onStarted(c.id),
    onError: (e) => onError(errDetail(e)),
  });

  const create = useMutation({
    mutationFn: () => createGroupOrChannel(tab === 1 ? "group" : "channel", title.trim(), selected.map((u) => u.id), description.trim() || undefined),
    onSuccess: (c) => onStarted(c.id),
    onError: (e) => onError(errDetail(e)),
  });

  const memberIds = new Set(selected.map((u) => u.id));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>گفتگوی جدید</DialogTitle>
      <DialogContent>
        <Tabs value={tab} onChange={(_e, v: number) => setTab(v)} sx={{ mb: 1.5 }}>
          <Tab label="گفتگوی خصوصی" />
          <Tab label="گروه" />
          <Tab label="کانال" />
        </Tabs>

        {tab === 0 ? (
          <>
            <TextField
              autoFocus
              fullWidth
              size="small"
              placeholder="جست‌وجوی نام یا نام کاربری…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
              sx={{ mt: 1 }}
            />
            <Box sx={{ maxHeight: 320, overflowY: "auto", mt: 1 }}>
              {(directory.data ?? []).map((u) => (
                <Box
                  key={u.id}
                  onClick={() => start.mutate(u.id)}
                  sx={{ px: 1.5, py: 1, borderRadius: 1, cursor: "pointer", display: "flex", alignItems: "center", gap: 1, "&:hover": { bgcolor: "action.hover" } }}
                >
                  <Box sx={{
                    width: 9, height: 9, borderRadius: "50%", flexShrink: 0,
                    bgcolor: u.online ? "success.main" : "grey.400",
                  }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="body2" fontWeight={600}>{u.display_name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {u.username} — {u.roles.map(roleTitle).join("، ") || "بدون نقش"}
                    </Typography>
                  </Box>
                </Box>
              ))}
              {directory.data?.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>
                  کاربری یافت نشد.
                </Typography>
              )}
            </Box>
          </>
        ) : (
          <>
            <Alert severity="info" sx={{ mt: 1, mb: 1.5 }}>
              {tab === 1
                ? "گروه گفتگوی چندنفره است؛ همهٔ اعضا پیام می‌گذارند و مدیران اعضا را مدیریت می‌کنند."
                : "کانال برای اطلاع‌رسانی است؛ فقط مدیران پیام می‌گذارند و همه پیام را می‌بینند."}
            </Alert>
            <TextField
              autoFocus
              fullWidth
              size="small"
              label={tab === 1 ? "نام گروه" : "نام کانال"}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              sx={{ mb: 1.5 }}
            />
            <TextField
              fullWidth
              size="small"
              label="توضیحات (اختیاری)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              sx={{ mb: 1.5 }}
            />
            <TextField
              fullWidth
              size="small"
              placeholder="جست‌وجوی اعضا…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" />
                  </InputAdornment>
                ),
              }}
            />
            {selected.length > 0 && (
              <Stack direction="row" spacing={0.5} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
                {selected.map((u) => (
                  <Chip
                    key={u.id}
                    size="small"
                    label={u.display_name}
                    onDelete={() => setSelected((prev) => prev.filter((x) => x.id !== u.id))}
                  />
                ))}
              </Stack>
            )}
            <Box sx={{ maxHeight: 220, overflowY: "auto", mt: 1 }}>
              {(directory.data ?? [])
                .filter((u) => !memberIds.has(u.id))
                .map((u) => (
                  <Box
                    key={u.id}
                    onClick={() => setSelected((prev) => [...prev, u])}
                    sx={{ px: 1.5, py: 1, borderRadius: 1, cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}
                  >
                    <Typography variant="body2" fontWeight={600}>{u.display_name}</Typography>
                    <Typography variant="caption" color="text.secondary">{u.username}</Typography>
                  </Box>
                ))}
            </Box>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
        {tab > 0 && (
          <Button
            variant="contained"
            disabled={!title.trim() || create.isPending}
            onClick={() => create.mutate()}
          >
            {create.isPending ? "در حال ساخت…" : tab === 1 ? "ساخت گروه" : "ساخت کانال"}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۱۰۷ — مدیریت گفتگو: نام/توضیحات + اعضا + نقش‌ها + خروج
// ---------------------------------------------------------------------------
function ManageDialog({
  open,
  conversation,
  meId,
  onClose,
  onChanged,
  onLeave,
  onError,
}: {
  open: boolean;
  conversation: Conversation;
  meId: string;
  onClose: () => void;
  onChanged: () => void;
  onLeave: (userId: string) => void;
  onError: (msg: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<DirectoryUser[]>([]);
  const [title, setTitle] = useState(conversation.title);
  const [description, setDescription] = useState(conversation.description ?? "");
  const [saved, setSaved] = useState(false);
  const isDm = conversation.kind === "dm";
  const canEditInfo = conversation.my_role === "owner" || conversation.my_role === "admin";

  const directory = useQuery({
    queryKey: ["chat-directory-manage", search],
    queryFn: () => fetchChatDirectory(search),
    enabled: open,
  });

  const saveInfo = useMutation({
    mutationFn: () => updateConversation(conversation.id, { title: title.trim(), description: description.trim() }),
    onSuccess: () => {
      setSaved(true);
      onChanged();
      setTimeout(() => setSaved(false), 2500);
    },
    onError: (e) => onError(errDetail(e)),
  });

  const addMut = useMutation({
    mutationFn: () => addConversationMembers(conversation.id, selected.map((u) => u.id)),
    onSuccess: () => { setSelected([]); onChanged(); },
    onError: (e) => onError(errDetail(e)),
  });

  const roleMut = useMutation({
    mutationFn: (p: { userId: string; role: "admin" | "member" }) => setMemberRole(conversation.id, p.userId, p.role),
    onSuccess: onChanged,
    onError: (e) => onError(errDetail(e)),
  });

  const memberIds = new Set(conversation.members.map((m) => m.user_id));

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        مدیریت {KIND_TITLE[conversation.kind]} — «{conversation.title}»
      </DialogTitle>
      <DialogContent>
        {!isDm && (
          <>
            <TextField
              fullWidth size="small" label="نام" value={title}
              onChange={(e) => setTitle(e.target.value)} sx={{ mb: 1.5, mt: 1 }}
              disabled={!canEditInfo}
            />
            <TextField
              fullWidth size="small" label="توضیحات" value={description}
              onChange={(e) => setDescription(e.target.value)} sx={{ mb: 1.5 }}
              disabled={!canEditInfo}
            />
            {canEditInfo && (
              <Button size="small" variant="outlined" disabled={saveInfo.isPending || !title.trim()} onClick={() => saveInfo.mutate()}>
                ذخیرهٔ مشخصات
              </Button>
            )}
            {saved && <Alert severity="success" sx={{ mt: 1 }}>مشخصات ذخیره شد</Alert>}
          </>
        )}
        {isDm && (
          <Alert severity="info" sx={{ mt: 1, mb: 1 }}>
            با افزودن نفر سوم، این گفتگو به یک «گروه مشاوره» تبدیل می‌شود.
          </Alert>
        )}

        {/* اعضا */}
        <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 2, mb: 1 }}>
          اعضا ({conversation.members.length})
        </Typography>
        <Box sx={{ maxHeight: 200, overflowY: "auto", border: 1, borderColor: "divider", borderRadius: 1 }}>
          {conversation.members.map((m) => (
            <Stack key={m.user_id} direction="row" alignItems="center" spacing={1} sx={{ px: 1.5, py: 0.75, borderBottom: 0.5, borderColor: "divider" }}>
              <Box sx={{
                width: 9, height: 9, borderRadius: "50%", flexShrink: 0,
                bgcolor: m.online ? "success.main" : "grey.400",
              }} />
              <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography variant="body2" fontWeight={600} noWrap>
                  {m.display_name} {m.user_id === meId && "(شما)"}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {ROLE_TITLE[m.role]} — {m.username}
                </Typography>
              </Box>
              {conversation.my_role === "owner" && m.role !== "owner" && (
                <Tooltip title={m.role === "admin" ? "تنزل به عضو" : "ارتقا به مدیر"}>
                  <IconButton size="small" onClick={() => roleMut.mutate({ userId: m.user_id, role: m.role === "admin" ? "member" : "admin" })}>
                    {m.role === "admin" ? <CloseIcon sx={{ fontSize: 16 }} /> : <SettingsRoundedIcon sx={{ fontSize: 16 }} />}
                  </IconButton>
                </Tooltip>
              )}
              {m.role !== "owner" && (m.user_id === meId || conversation.my_role === "owner" || (conversation.my_role === "admin" && m.role === "member")) && (
                <Tooltip title={m.user_id === meId ? "خروج از گفتگو" : "حذف عضو"}>
                  <IconButton size="small" color={m.user_id === meId ? "warning" : "error"}
                    onClick={() => {
                      const msg = m.user_id === meId ? "از این گفتگو خارج می‌شوید؟" : `${m.display_name} حذف شود؟`;
                      if (window.confirm(msg)) onLeave(m.user_id);
                    }}>
                    {m.user_id === meId ? <LogoutRoundedIcon sx={{ fontSize: 16 }} /> : <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />}
                  </IconButton>
                </Tooltip>
              )}
            </Stack>
          ))}
        </Box>

        {/* افزودن عضو */}
        <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 2, mb: 1 }}>
          افزودن عضو
        </Typography>
        <TextField
          fullWidth size="small" placeholder="جست‌وجوی کاربر…"
          value={search} onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
        {selected.length > 0 && (
          <Stack direction="row" spacing={0.5} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
            {selected.map((u) => (
              <Chip key={u.id} size="small" label={u.display_name}
                onDelete={() => setSelected((prev) => prev.filter((x) => x.id !== u.id))} />
            ))}
          </Stack>
        )}
        <Box sx={{ maxHeight: 160, overflowY: "auto", mt: 1 }}>
          {(directory.data ?? [])
            .filter((u) => !memberIds.has(u.id) && !selected.some((s) => s.id === u.id))
            .map((u) => (
              <Box
                key={u.id}
                onClick={() => setSelected((prev) => (prev.length >= 50 ? prev : [...prev, u]))}
                sx={{ px: 1.5, py: 0.75, borderRadius: 1, cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}
              >
                <Typography variant="body2">{u.display_name}</Typography>
                <Typography variant="caption" color="text.secondary">{u.username}</Typography>
              </Box>
            ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
        <Button
          variant="contained"
          startIcon={<GroupAddIcon />}
          disabled={selected.length === 0 || addMut.isPending}
          onClick={() => addMut.mutate()}
        >
          افزودن {selected.length > 0 ? `${selected.length} نفر` : ""}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۱۰۷ — فوروارد پیام به گفتگوهای دیگر
// ---------------------------------------------------------------------------
function ForwardDialog({
  message,
  conversations,
  onClose,
  onDone,
  onError,
}: {
  message: ChatMessage | null;
  conversations: Conversation[];
  onClose: () => void;
  onDone: (cid: string) => void;
  onError: (msg: string) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);

  const forward = useMutation({
    mutationFn: () => forwardMessage(message!.id, selected),
    onSuccess: () => onDone(selected[0]),
    onError: (e) => onError(errDetail(e)),
  });

  return (
    <Dialog open={!!message} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>فوروارد پیام</DialogTitle>
      <DialogContent>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
          {message?.body ? message.body.slice(0, 80) : message?.file?.name ?? "رسانه"}
        </Typography>
        <Box sx={{ maxHeight: 300, overflowY: "auto" }}>
          {conversations.map((c) => (
            <Box
              key={c.id}
              onClick={() => setSelected((prev) => (prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id]))}
              sx={{
                px: 1.5, py: 1, borderRadius: 1, cursor: "pointer",
                bgcolor: selected.includes(c.id) ? "action.selected" : "transparent",
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <Typography variant="body2" fontWeight={600}>
                {kindIcon(c.kind)} {c.title}
              </Typography>
            </Box>
          ))}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>انصراف</Button>
        <Button variant="contained" disabled={selected.length === 0 || forward.isPending} onClick={() => forward.mutate()}>
          فوروارد به {selected.length} گفتگو
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۱۰۷ — جست‌وجوی سراسری کاربر/گفتگو/پیام
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------- فاز ۱۱۶
/** نوار «جلسات گفتگوی آنلاین من»: نوبت‌های چت رزروشده؛ ورود فقط در پنجرهٔ فعال (رزرو تا ۲ ساعت) */
function OnlineSessionsBar({ meId, onOpen, activeId }: {
  meId: string;
  onOpen: (conversationId: string) => void;
  activeId: string | null;
}) {
  const sessionsQ = useQuery({
    queryKey: ["chat-online-sessions", meId],
    queryFn: fetchOnlineSessions,
    refetchInterval: 60_000,
  });
  const sessions: OnlineSession[] = sessionsQ.data?.items ?? [];
  if (sessionsQ.isLoading || sessions.length === 0) return null;
  return (
    <Box sx={{ px: 1.5, py: 1, borderBottom: 1, borderColor: "divider", bgcolor: "#fdf6f8" }}>
      <Typography variant="caption" fontWeight={800} sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.5 }}>
        <TimerRoundedIcon sx={{ fontSize: 15 }} />
        جلسات گفتگوی آنلاین ({sessions.length.toLocaleString("fa-IR")})
      </Typography>
      {sessions.slice(0, 5).map((t) => (
        <Box key={t.appointment_id}
          sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", py: 0.4 }}>
          <Chip size="small" variant="outlined"
            color={t.state === "active" ? "success" : t.state === "upcoming" ? "warning" : "default"}
            label={t.state === "active"
              ? `فعال تا ${formatJalaliDateTime(t.closes_at).split("،")[1] ?? ""}`
              : t.state === "upcoming" ? `شروع: ${formatJalaliDateTime(t.opens_at)}` : "پایان‌یافته"} />
          <Typography variant="caption" flexGrow={1} noWrap>
            {t.partner_name ?? "مراجع"} — پروندهٔ {t.case_number}
          </Typography>
          {t.state !== "ended" && t.conversation_id && (
            <Button size="small" variant={t.state === "active" ? "contained" : "outlined"}
              disabled={t.state !== "active"}
              onClick={() => { onOpen(t.conversation_id!); }}
              color={activeId === t.conversation_id ? "secondary" : "primary"}>
              {t.state === "active" ? "ورود به گفتگو" : "در انتظار شروع"}
            </Button>
          )}
          {t.state === "active" && !t.conversation_id && (
            <Typography variant="caption" color="text.secondary">
              حساب طرف مقابل فعال نیست
            </Typography>
          )}
        </Box>
      ))}
    </Box>
  );
}

function SearchDialog({
  open,
  onClose,
  onOpenConversation,
}: {
  open: boolean;
  onClose: () => void;
  onOpenConversation: (cid: string) => void;
}) {
  const [q, setQ] = useState("");
  const [result, setResult] = useState<Awaited<ReturnType<typeof import("../api/chat").searchChat>> | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setResult(null);
      return;
    }
    setBusy(true);
    const t = setTimeout(() => {
      import("../api/chat").then((m) => m.searchChat(q))
        .then((r) => setResult(r))
        .catch(() => setResult(null))
        .finally(() => setBusy(false));
    }, 400);
    return () => clearTimeout(t);
  }, [q, open]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>جست‌وجو در پیام‌رسان</DialogTitle>
      <DialogContent>
        <TextField
          autoFocus fullWidth size="small"
          placeholder="جست‌وجوی کاربر، گروه/کانال یا متن پیام… (حداقل ۲ نویسه)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          sx={{ mb: 1.5 }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                {busy ? <CircularProgress size={16} /> : <SearchIcon fontSize="small" />}
              </InputAdornment>
            ),
          }}
        />
        {result && (
          <Box sx={{ maxHeight: 380, overflowY: "auto" }}>
            {result.messages.length > 0 && (
              <>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mb: 0.5 }}>پیام‌ها</Typography>
                {result.messages.map((m) => (
                  <Box key={m.id} onClick={() => onOpenConversation(m.conversation_id)}
                    sx={{ px: 1.5, py: 1, borderRadius: 1, cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}>
                    <Typography variant="caption" color="text.secondary">
                      {m.conversation_title} — {m.sender_name} — {formatJalaliDateTime(m.created_at)}
                    </Typography>
                    <Typography variant="body2" noWrap>
                      {m.body ?? m.file_name}
                    </Typography>
                  </Box>
                ))}
              </>
            )}
            {result.conversations.length > 0 && (
              <>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 1.5, mb: 0.5 }}>گفتگوها</Typography>
                {result.conversations.map((c) => (
                  <Box key={c.id} onClick={() => onOpenConversation(c.id)}
                    sx={{ px: 1.5, py: 1, borderRadius: 1, cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}>
                    <Typography variant="body2" fontWeight={600}>{kindIcon(c.kind)} {c.title}</Typography>
                  </Box>
                ))}
              </>
            )}
            {result.users.length > 0 && (
              <>
                <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 1.5, mb: 0.5 }}>کاربران</Typography>
                {result.users.map((u) => (
                  <Box key={u.id} sx={{ px: 1.5, py: 1 }}>
                    <Typography variant="body2" fontWeight={600}>
                      {u.online && <Box component="span" sx={{ display: "inline-block", width: 8, height: 8, borderRadius: "50%", bgcolor: "success.main", ml: 1 }} />}
                      {u.display_name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">{u.username}</Typography>
                  </Box>
                ))}
              </>
            )}
            {result.messages.length === 0 && result.conversations.length === 0 && result.users.length === 0 && q.trim().length >= 2 && (
              <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>
                نتیجه‌ای یافت نشد.
              </Typography>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۶۱ - راهنمای فعال‌سازی میکروفون در سایت HTTP (زمینهٔ ناامن)
// مرورگرها getUserMedia را فقط در HTTPS/localhost می‌دهند؛ تا زمانی که ۴۴۳
// باز نشده، این راهنما + بارگذاری فایل صوتی جایگزین کاربردی است.
function MicHelpDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const addr = window.location.origin;
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>فعال‌سازی میکروفون برای ضبط پیام صوتی</DialogTitle>
      <DialogContent>
        <Stack spacing={1.5} sx={{ mt: 1 }}>
          <Alert severity="info">
            مرورگرها ضبط صدا و تماس صوتی/تصویری را فقط در نشانی امن (HTTPS یا localhost) مجاز می‌کنند.
            تا زمانی که گواهی HTTPS فعال نشده، از یکی از دو راه زیر استفاده کنید.
          </Alert>
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography fontWeight={700} variant="body2" sx={{ mb: 0.5 }}>
              راه ۱ — همیشه کار می‌کند: بارگذاری فایل صوتی
            </Typography>
            <Typography variant="body2" color="text.secondary">
              صدا را با «ضبط صوت ویندوز» یا گوشی ضبط کنید و با دکمهٔ کلیپ صوتی
              (کنار میکروفون در نوار نوشتن) فایل را ارسال کنید. mp3/wav/m4a/ogg تا ۵ مگابایت.
            </Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 1.5 }}>
            <Typography fontWeight={700} variant="body2" sx={{ mb: 0.5 }}>
              راه ۲ — فعال‌سازی میکروفون در کروم (یک بار برای همیشه)
            </Typography>
            <Typography variant="body2" color="text.secondary" component="div">
              ۱) در نوار آدرس کروم این را باز کنید: <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code><br />
              ۲) در کادر بازشده این نشانی را وارد کنید: <code>{addr}</code><br />
              ۳) گزینه را روی <b>Enabled</b> بگذارید و دکمهٔ <b>Relaunch</b> را بزنید.<br />
              ۴) پس از باز شدن دوبارهٔ مرورگر، دکمهٔ میکروفون کار خواهد کرد.
            </Typography>
          </Paper>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>متوجه شدم</Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۶۱ - نوار وضعیت تماس تلفنی (زنگ/گفتگو/پایان) — همیشه بالای چت نمایان است
function CallBanner({
  call,
  meId,
  onChanged,
  onClosed,
  onError,
  onSurvey,
}: {
  call: CallSessionDto | null;
  meId: string;
  onChanged: (c: CallSessionDto) => void;
  onClosed: () => void;
  onError: (msg: string) => void;
  onSurvey: (templateId: string, callId: string | null) => void;
}) {
  const [, forceTick] = useState(0);
  const isCallee = call?.callee_id === meId;

  // تیک‌تایمر برای نمایش مدت تماس جاری
  useEffect(() => {
    if (call?.status !== "ongoing") return;
    const t = setInterval(() => forceTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [call?.status]);

  const act = useMutation({
    mutationFn: async (p: { action: "answer" | "decline" | "cancel" | "end" }) => {
      if (!call) throw new Error("تماسی فعال نیست");
      if (p.action === "answer") return answerCall(call.id);
      if (p.action === "decline") return declineCall(call.id);
      if (p.action === "cancel") return cancelCall(call.id);
      return endCall(call.id);
    },
    onSuccess: (c) => {
      if (c.status === "ended") {
        onClosed();
        if (isCallee && c.survey_template_id) onSurvey(c.survey_template_id, c.id);
      } else {
        onChanged(c);
      }
    },
    onError: (e) => onError(errDetail(e)),
  });

  if (!call) return null;

  const other = call.caller_id === meId ? call.callee_name : call.caller_name;
  const elapsed = call.answered_at
    ? Math.max(0, Math.floor((Date.now() - new Date(call.answered_at).getTime()) / 1000))
    : 0;

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 1.5,
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        bgcolor: call.status === "ringing" ? "#fff8e6" : "#f2faf2",
        borderColor: call.status === "ringing" ? "#f0d090" : "#bfe3bf",
      }}
    >
      {call.status === "ringing" && !isCallee && (
        <>
          <Typography variant="body2" fontWeight={700}>
            📞 در حال زنگ زدن به {call.callee_name}…
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button size="small" color="error" variant="contained" startIcon={<CallEndRoundedIcon />} disabled={act.isPending} onClick={() => act.mutate({ action: "cancel" })}>
            لغو تماس
          </Button>
        </>
      )}
      {call.status === "ringing" && isCallee && (
        <>
          <Typography variant="body2" fontWeight={700}>
            📞 تماس ورودی از {call.caller_name}
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button
            size="small" color="success" variant="contained"
            disabled={act.isPending}
            onClick={() => act.mutate({ action: "answer" })}
          >
            پاسخ به تماس
          </Button>
          <Button size="small" color="error" variant="outlined" disabled={act.isPending} onClick={() => act.mutate({ action: "decline" })}>
            رد
          </Button>
        </>
      )}
      {call.status === "ongoing" && (
        <>
          <Typography variant="body2" fontWeight={700}>
            🎧 در حال تماس با {other} — مدت {fmtDur(elapsed)}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            (گفتگوی تلفنی از بستر تلفن انجام می‌شود؛ مدت و نظرسنجی اینجا ثبت می‌شود)
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button size="small" color="error" variant="contained" startIcon={<CallEndRoundedIcon />} disabled={act.isPending} onClick={() => act.mutate({ action: "end" })}>
            پایان تماس
          </Button>
        </>
      )}
      {call.status === "ended" && (
        <Typography variant="body2" color="text.secondary">
          تماس پایان یافت — مدت {fmtDur(call.duration_sec)}
        </Typography>
      )}
    </Paper>
  );
}

// ---------------------------------------------------------------------------
// فاز ۶۱ - نظرسنجی خودکار پس از پایان تماس (برای گیرندهٔ تماس)
function PostCallSurveyDialog({
  templateId,
  callId,
  onClose,
}: {
  templateId: string | null;
  callId: string | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [values, setValues] = useState<FormValues>({});
  const [error, setError] = useState<string | null>(null);

  const { data: template } = useQuery({
    queryKey: ["post-call-survey", templateId],
    queryFn: () => fetchFormTemplateForFill(templateId!),
    enabled: !!templateId,
  });

  const submit = useMutation({
    mutationFn: async () => {
      if (!template) throw new Error("فرم بارگذاری نشده است");
      const err = validateFormValues(template.fields ?? [], values);
      if (err) throw new Error(err);
      return submitFormResponse(template.id, values, callId ?? undefined);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-forms"] });
      onClose();
    },
    onError: (e) => setError(e instanceof Error ? e.message : errDetail(e)),
  });

  return (
    <Dialog open={!!templateId} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>نظرسنجی پس از تماس</DialogTitle>
      <DialogContent>
        {template ? (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              {template.description || "نظر شما به بهتر شدن خدمات مشاوره کمک می‌کند."}
            </Typography>
            <FormRenderer
              template={template}
              values={values}
              onChange={(id, v) => setValues((s) => ({ ...s, [id]: v }))}
            />
            {error ? <Alert severity="error">{error}</Alert> : null}
          </Stack>
        ) : (
          <Typography color="text.secondary" sx={{ py: 4, textAlign: "center" }}>در حال بارگذاری نظرسنجی…</Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بعداً</Button>
        <Button variant="contained" disabled={submit.isPending} onClick={() => submit.mutate()}>
          {submit.isPending ? "در حال ارسال…" : "ثبت نظر"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- فاز ۱۱۳ — کارت لینک آزمون/پرسشنامه */
function LinkCard({ link, mine }: { link: MessageLink; mine: boolean }) {
  const navigate = useNavigate();
  const isTest = link.kind === "test";
  return (
    <Stack
      sx={{
        bgcolor: mine ? "rgba(255,255,255,.14)" : "rgba(0,0,0,.06)",
        borderRadius: 1.5, px: 1, py: 1, mt: 0.5, minWidth: 220, maxWidth: 300,
      }}
    >
      <Typography variant="caption" sx={{ fontWeight: 700 }}>
        {isTest ? "🧪 آزمون روان‌شناسی" : "📝 پرسشنامه / فرم"}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
        {link.title ?? "—"}
      </Typography>
      <Button size="small" variant="contained" color="secondary" onClick={() => navigate(link.url)}>
        {isTest ? "شروع آزمون" : "تکمیل پرسشنامه"}
      </Button>
    </Stack>
  );
}

/** فاز ۱۱۳ — انتخاب آزمون/فرم و ارسال لینک آن در گفتگو (بند ۸ سند پذیرش سازمانی).
 * مشاور می‌تواند بر پایهٔ قرارداد سازمان آزمون/پرسشنامه را برای مراجع بفرستد؛
 * گیرنده با دکمهٔ کارت به صفحهٔ اجرای آزمون یا تکمیل فرم پنل می‌رود.
 */
function SendLinkDialog({
  open,
  pending,
  onClose,
  onSend,
  onSent,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSend: (payload: { link_kind: "test" | "form"; link_ref: string; link_title?: string; body?: string }) => void;
  onSent: () => void;
}) {
  const [tab, setTab] = useState(0);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<{ kind: "test" | "form"; ref: string; title: string } | null>(null);
  const [caption, setCaption] = useState("");
  const [lastSent, setLastSent] = useState<string | null>(null);

  const testsQ = useQuery({ queryKey: ["psych-tests"], queryFn: fetchPsychTests, enabled: open && tab === 0 });
  const formsQ = useQuery({ queryKey: ["form-templates"], queryFn: fetchFormTemplates, enabled: open && tab === 1 });

  useEffect(() => {
    if (!open) {
      setSelected(null);
      setCaption("");
      setQ("");
      setLastSent(null);
    }
  }, [open]);

  const tests = useMemo(() => {
    const all = (testsQ.data ?? []).filter((t: PsychTest) => t.status === "published");
    const s = q.trim();
    return s ? all.filter((t) => t.title.includes(s) || t.slug.includes(s)) : all.slice(0, 30);
  }, [testsQ.data, q]);

  const forms = useMemo(() => {
    const all = (formsQ.data ?? []).filter((f: FormTemplate) => f.is_active);
    const s = q.trim();
    return s ? all.filter((f) => f.title.includes(s)) : all.slice(0, 30);
  }, [formsQ.data, q]);

  const send = () => {
    if (!selected) return;
    onSend({
      link_kind: selected.kind,
      link_ref: selected.ref,
      link_title: selected.title,
      body: caption.trim() || undefined,
    });
    setLastSent(selected.title);
    setSelected(null);
    setCaption("");
    onSent();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>ارسال لینک آزمون / پرسشنامه در گفتگو</DialogTitle>
      <DialogContent>
        {lastSent && <Alert severity="success" sx={{ mb: 1 }}>«{lastSent}» در گفتگو ارسال شد.</Alert>}
        <Tabs value={tab} onChange={(_, v) => { setTab(v); setSelected(null); }} sx={{ mb: 1 }}>
          <Tab label="آزمون‌ها" />
          <Tab label="فرم‌ها و پرسشنامه‌ها" />
        </Tabs>
        <TextField
          size="small"
          fullWidth
          label="جست‌وجو"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          sx={{ mb: 1 }}
        />
        {tab === 0 && (
          testsQ.isLoading ? <CircularProgress size={24} /> : (
            <Stack sx={{ maxHeight: 280, overflowY: "auto" }}>
              {tests.length === 0 && <Typography variant="body2" color="text.secondary">آزمونی یافت نشد.</Typography>}
              {tests.map((t) => (
                <Paper
                  key={t.id}
                  variant="outlined"
                  onClick={() => setSelected({ kind: "test", ref: t.slug, title: t.title })}
                  sx={{ p: 1, mb: 0.5, cursor: "pointer", borderColor: selected?.ref === t.slug ? "primary.main" : undefined, borderWidth: selected?.ref === t.slug ? 2 : 1 }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{t.title}</Typography>
                  <Typography variant="caption" color="text.secondary" dir="ltr">{t.slug}</Typography>
                </Paper>
              ))}
            </Stack>
          )
        )}
        {tab === 1 && (
          formsQ.isLoading ? <CircularProgress size={24} /> : (
            <Stack sx={{ maxHeight: 280, overflowY: "auto" }}>
              {forms.length === 0 && <Typography variant="body2" color="text.secondary">قالب فعالی یافت نشد.</Typography>}
              {forms.map((f) => (
                <Paper
                  key={f.id}
                  variant="outlined"
                  onClick={() => setSelected({ kind: "form", ref: f.id, title: f.title })}
                  sx={{ p: 1, mb: 0.5, cursor: "pointer", borderColor: selected?.ref === f.id ? "primary.main" : undefined, borderWidth: selected?.ref === f.id ? 2 : 1 }}
                >
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>{f.title}</Typography>
                  <Typography variant="caption" color="text.secondary" dir="ltr">{f.code}</Typography>
                </Paper>
              ))}
            </Stack>
          )
        )}
        <TextField
          size="small"
          fullWidth
          multiline
          minRows={2}
          sx={{ mt: 1 }}
          label="پیام همراه (اختیاری)"
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
        />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
        <Button variant="contained" disabled={!selected || pending} onClick={send}>
          {pending ? "در حال ارسال…" : "ارسال در گفتگو"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
