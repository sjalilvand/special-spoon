import { apiClient } from "./client";

/** فاز ۵۲ - چت آنلاین: گفتگوی دو نفره + اتاق مشاوره + پیام صوتی
 *  فاز ۱۰۷ - ماژول پیام‌رسان رز: گروه و کانال + نقش اعضا + فایل ضمیمه +
 *  پاسخ/فوروارد/ویرایش/حذف/سنجاق + جست‌وجو + حضور آنلاین + سیگنالینگ تماس */

export type ConversationKind = "dm" | "group" | "channel";
export type MemberRole = "owner" | "admin" | "member";

export interface ChatMember {
  user_id: string;
  username: string | null;
  display_name: string | null;
  roles: string[];
  role: MemberRole;
  online: boolean;
  last_seen_at: string | null;
  last_read_at: string | null;
  /** فاز ۱۱۰ — تصویر پروفایل (با نسخهٔ کش‌شکن) */
  avatar_url?: string | null;
}

export interface ChatLastMessage {
  id: string;
  kind: string;
  preview: string;
  sender_name: string | null;
  created_at: string;
}

export interface PinnedMessage {
  id: string;
  kind: string;
  body: string | null;
  sender_name: string | null;
  created_at: string;
}

export interface Conversation {
  id: string;
  kind: ConversationKind;
  title: string;
  description: string | null;
  members: ChatMember[];
  my_role: MemberRole;
  unread: number;
  last_message: ChatLastMessage | null;
  last_message_at: string | null;
  created_at: string;
  pinned_message: PinnedMessage | null;
  /** فاز ۱۲۴ — گفتگوی متصل به نوبت آنلاین: ارسال فقط در بازهٔ [start_at, end_at] مجاز است */
  chat_window?: {
    appointment_id: string;
    start_at: string;
    end_at: string;
    duration_minutes: number;
    appointment_status: string;
  } | null;
}

export interface MessageMedia {
  mime: string;
  bytes: number;
  duration_ms: number | null;
  url: string;
}

export interface MessageFile {
  name: string | null;
  mime: string | null;
  bytes: number;
  url: string;
}

export interface ReplyRef {
  id: string;
  kind: string;
  body: string | null;
  sender_name: string | null;
}

/** فاز ۱۱۳ — کارت لینک آزمون/پرسشنامه در گفتگو */
export interface MessageLink {
  kind: "test" | "form";
  ref: string;
  title: string | null;
  url: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  kind: "text" | "voice" | "system" | "image" | "video" | "file" | "link";
  body: string | null;
  sender_id: string | null;
  sender_name: string;
  created_at: string;
  edited_at: string | null;
  is_deleted: boolean;
  pinned: boolean;
  forwarded_from: string | null;
  media?: MessageMedia;
  file?: MessageFile;
  link?: MessageLink;
  reply_to?: ReplyRef;
}

export interface DirectoryUser {
  id: string;
  username: string;
  display_name: string;
  roles: string[];
  online: boolean;
  last_seen_at: string | null;
}

export interface ChatSearchResult {
  users: DirectoryUser[];
  conversations: { id: string; kind: ConversationKind; title: string }[];
  messages: {
    id: string;
    conversation_id: string;
    conversation_title: string;
    kind: string;
    body: string | null;
    file_name: string | null;
    sender_name: string | null;
    created_at: string;
  }[];
}

export async function fetchConversations(): Promise<Conversation[]> {
  const res = await apiClient.get<{ items: Conversation[] }>("/chat/conversations");
  return res.data.items;
}

/** فاز ۱۲۶ — داشبورد چت بر پایهٔ نقش (me/org/system) */
export interface ChatSummary {
  me: {
    conversations: number;
    messages_sent: number;
    unread_total: number;
    unread_conversations: number;
  };
  org: {
    organization_id: string;
    members_active: number;
    members_online: number;
    messages_24h: number;
    conversations_active_7d: number;
  } | null;
  system: {
    users_active: number;
    online_now: number;
    messages_24h: number;
    conversations_total: number;
  } | null;
  generated_at: string;
}

export async function fetchChatSummary(): Promise<ChatSummary> {
  const res = await apiClient.get<ChatSummary>("/chat/summary");
  return res.data;
}

export async function startConversation(peerId: string): Promise<Conversation> {
  const res = await apiClient.post<Conversation>("/chat/conversations", { peer_id: peerId });
  return res.data;
}

export async function createGroupOrChannel(
  kind: "group" | "channel",
  title: string,
  memberIds: string[],
  description?: string,
): Promise<Conversation> {
  const res = await apiClient.post<Conversation>("/chat/conversations/group", {
    kind,
    title,
    member_ids: memberIds,
    description: description || undefined,
  });
  return res.data;
}

export async function updateConversation(
  conversationId: string,
  patch: { title?: string; description?: string },
): Promise<Conversation> {
  const res = await apiClient.patch<Conversation>(`/chat/conversations/${conversationId}`, patch);
  return res.data;
}

export async function addConversationMembers(conversationId: string, userIds: string[]): Promise<void> {
  await apiClient.post(`/chat/conversations/${conversationId}/members`, { user_ids: userIds });
}

export async function removeConversationMember(conversationId: string, userId: string): Promise<void> {
  await apiClient.delete(`/chat/conversations/${conversationId}/members/${userId}`);
}

export async function setMemberRole(conversationId: string, userId: string, role: "admin" | "member"): Promise<void> {
  await apiClient.patch(`/chat/conversations/${conversationId}/members/${userId}`, { role });
}

export async function fetchMessages(
  conversationId: string,
  beforeId?: string,
  limit = 50,
): Promise<ChatMessage[]> {
  const res = await apiClient.get<{ items: ChatMessage[] }>(
    `/chat/conversations/${conversationId}/messages`,
    { params: { before_id: beforeId, limit } },
  );
  return res.data.items;
}

export async function sendTextMessage(
  conversationId: string,
  body: string,
  replyToId?: string,
): Promise<ChatMessage> {
  const res = await apiClient.post<ChatMessage>(`/chat/conversations/${conversationId}/messages`, {
    body,
    reply_to_id: replyToId || undefined,
  });
  return res.data;
}

/** فاز ۱۱۳ — ارسال کارت لینک آزمون/پرسشنامه در گفتگو (بند ۸ سند پذیرش سازمانی) */
export async function sendLinkMessage(
  conversationId: string,
  payload: { link_kind: "test" | "form"; link_ref: string; link_title?: string; body?: string },
): Promise<ChatMessage> {
  const res = await apiClient.post<ChatMessage>(`/chat/conversations/${conversationId}/link`, payload);
  return res.data;
}

export async function sendVoiceMessage(
  conversationId: string,
  blob: Blob,
  durationMs: number,
  mime: string,
): Promise<ChatMessage> {
  const form = new FormData();
  const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
  form.append("file", blob, `voice.${ext}`);
  form.append("duration_ms", String(Math.max(0, Math.round(durationMs))));
  const res = await apiClient.post<ChatMessage>(
    `/chat/conversations/${conversationId}/voice`,
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return res.data;
}

export async function sendFileMessage(
  conversationId: string,
  file: File,
  caption?: string,
): Promise<ChatMessage> {
  const form = new FormData();
  form.append("file", file);
  if (caption) form.append("caption", caption);
  const res = await apiClient.post<ChatMessage>(
    `/chat/conversations/${conversationId}/files`,
    form,
    { headers: { "Content-Type": "multipart/form-data" } },
  );
  return res.data;
}

export async function editMessage(messageId: string, body: string): Promise<ChatMessage> {
  const res = await apiClient.patch<ChatMessage>(`/chat/messages/${messageId}`, { body });
  return res.data;
}

export async function deleteMessage(messageId: string): Promise<void> {
  await apiClient.delete(`/chat/messages/${messageId}`);
}

export async function pinMessage(messageId: string): Promise<void> {
  await apiClient.post(`/chat/messages/${messageId}/pin`);
}

export async function unpinMessage(messageId: string): Promise<void> {
  await apiClient.delete(`/chat/messages/${messageId}/pin`);
}

export async function forwardMessage(messageId: string, conversationIds: string[]): Promise<void> {
  await apiClient.post(`/chat/messages/${messageId}/forward`, { conversation_ids: conversationIds });
}

export async function markRead(conversationId: string, messageId: string): Promise<void> {
  await apiClient.post(`/chat/conversations/${conversationId}/read`, { message_id: messageId });
}

export async function inviteToConversation(
  conversationId: string,
  userIds: string[],
  note?: string,
): Promise<{ conversation: Conversation; added: { id: string; display_name: string }[]; was_dm: boolean }> {
  const res = await apiClient.post(`/chat/conversations/${conversationId}/invite`, {
    user_ids: userIds,
    note: note || undefined,
  });
  return res.data;
}

export async function fetchChatDirectory(search?: string): Promise<DirectoryUser[]> {
  const res = await apiClient.get<{ items: DirectoryUser[] }>("/chat/directory", {
    params: { search: search || "" },
  });
  return res.data.items;
}

export async function searchChat(q: string): Promise<ChatSearchResult> {
  const res = await apiClient.get<ChatSearchResult>("/chat/search", { params: { q } });
  return res.data;
}

export async function fetchPresence(): Promise<{ online: string[] }> {
  const res = await apiClient.get<{ online: string[] }>("/chat/presence");
  return res.data;
}

/** فاز ۱۰۸ — بلیت پخش کوتاه‌مدت فایل پیام: ویدئوی حجیم با Range/seek مستقیم
 *  استریم می‌شود (بدون دانلود کامل blob)؛ آدرس بدون هدر Authorization کار می‌کند. */
export async function chatFilePlayUrl(messageId: string): Promise<{ url: string; expires_at: string }> {
  const res = await apiClient.get<{ url: string; expires_at: string }>(`/chat/files/${messageId}/play`);
  return res.data;
}

/** آدرس WebSocket با توکن در query (توکن فقط در حافظه است — بند ۴.۲) */
export function chatWsUrl(token: string | null): string {
  const proto = window.location.protocol === "https:" ? "wss" : "ws";
  const base = import.meta.env.VITE_WS_BASE_URL ?? "";
  const host = base ? base.replace(/^https?:\/\//, "").replace(/\/$/, "") : window.location.host;
  return `${proto}://${host}/api/v2/chat/ws${token ? `?token=${encodeURIComponent(token)}` : ""}`;
}

// ---------------------------------------------------------------------------
// فاز ۱۱۰ — پروفایل پیام‌رسان: نام نمایشی، معرفی کوتاه و تصویر پروفایل
// ---------------------------------------------------------------------------

export interface MyChatProfile {
  id: string;
  username: string;
  display_name: string;
  bio: string | null;
  avatar_url: string | null;
  /** فاز ۱۲۰: تکمیل پروفایل — ایمیل از /users/me */
  email?: string | null;
}

export async function fetchMyChatProfile(): Promise<MyChatProfile> {
  const res = await apiClient.get<MyChatProfile>("/users/me");
  return res.data;
}

export async function updateMyProfile(payload: { display_name?: string; bio?: string; email?: string }): Promise<MyChatProfile> {
  const res = await apiClient.patch<MyChatProfile>("/users/me", payload);
  return res.data;
}

export async function uploadMyAvatar(file: File): Promise<MyChatProfile> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiClient.post<MyChatProfile>("/users/me/avatar", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}

export async function deleteMyAvatar(): Promise<void> {
  await apiClient.delete("/users/me/avatar");
}

// ---------------------------------------------------------------- فاز ۱۱۶
export interface OnlineSession {
  appointment_id: string;
  case_id: string;
  case_number: string;
  partner_name: string | null;
  partner_id: string | null;
  scheduled_at: string;
  opens_at: string;
  closes_at: string;
  state: "upcoming" | "active" | "ended";
  conversation_id: string | null;
}

/** جلسات چت آنلاین من — نوبت‌های چت رزروشده؛ فعال از زمان رزرو تا ۲ ساعت */
export async function fetchOnlineSessions(): Promise<{ items: OnlineSession[]; window_hours: number }> {
  const res = await apiClient.get<{ items: OnlineSession[]; window_hours: number }>("/chat/online-sessions");
  return res.data;
}
