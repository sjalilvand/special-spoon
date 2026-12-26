"""فاز ۵۲ - چت آنلاین داخلی + فاز ۱۰۷ - ماژول پیام‌رسان رز (الگوی rosemassge).

معماری:
- REST برای تاریخچه/ارسال/خوانده‌شدن/صوت/فایل — منبع حقیقت همیشه دیتابیس است
  (نگهداری دائمی پیام‌ها و رسانه‌ها مطابق نیازمندی)؛
- WebSocket (``/api/v2/chat/ws``) لایهٔ زنده‌رسانی: پیام تازه، «در حال نوشتن…»،
  رسید خواندن، به‌روزرسانی پیام (ویرایش/حذف/سنجاق) و سیگنالینگ تماس
  صوتی/تصویری WebRTC؛ قطع WS به عملکرد آسیب نمی‌زند (fail-open) — فرانت
  به‌صورت دوره‌ای sync می‌کند؛
- پیام صوتی: آپلود multipart (ogg/webm؛ سقف ۵ مگابایت) → ذخیرهٔ bytea در
  messages.media_data → پخش از ``GET /chat/media/{message_id}`` با احراز
  عضویت؛
- فایل ضمیمه (فاز ۱۰۷): تصویر/ویدئو/سند تا ۱۰۰ مگابایت → خط لولهٔ B39
  (حذف فرادادهٔ تصویر + اسکن AV؛ فایل مشکوک ارسال نمی‌شود) → ذخیره‌ساز
  پلاگین‌پذیر ADR-04 با ``file_key`` → دانلود از ``GET /chat/files/{id}``؛
- گروه و کانال (فاز ۱۰۷): نقش owner/admin/member؛ کانال فقط مدیران پیام
  می‌گذارند؛ تغییر نام/توضیحات و افزودن/حذف/ارتقای عضو با نقش مدیریت؛
- پاسخ، فوروارد، ویرایش، حذف نرم و سنجاق پیام (فاز ۱۰۷)؛
- حضور آنلاین: اتصال WS در ``ConnectionManager`` + ``users.last_seen_at``؛
- تماس صوتی/تصویری تک‌نفره و گروهی (mesh): رلهٔ سیگنال‌های SDP/ICE بین
  اعضای اتاق روی همان WS + پیام سیستمی تاریخچهٔ تماس در پایان.

نکتهٔ مسیر: کلاینت‌های v2 همین روت‌ها را زیر /api/v2 می‌بینند (سوارشدن
دوبارهٔ روترها در main.py)؛ WebSocket نیز زیر همان پیشوند سرو می‌شود.
"""
import asyncio
import json
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote as url_quote

from fastapi import (
    APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, WebSocket, WebSocketDisconnect,
)
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import and_, func, or_, select, true
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.security import decode_access_token
from app.db.session import SessionLocal, get_db
from app.models.chat import (
    FILE_MAX_BYTES,
    TEXT_MAX_LEN,
    VOICE_MAX_BYTES,
    Conversation,
    ConversationKind,
    ConversationMember,
    MemberRole,
    Message,
    MessageKind,
)
from app.models.user import Role, User, UserStatus, user_roles_table
from app.models.forms import FormTemplate  # فاز ۱۱۳ — لینک پرسشنامه در گفتگو
from app.models.psych_test import PsychTest  # فاز ۱۱۳ — لینک آزمون در گفتگو
from app.services import av_scan
from app.services import file_storage as fs
from app.services import object_storage as objstore
from app.services.audit import record_audit
from app.services.image_sanitizer import strip_image_metadata

router = APIRouter(prefix="/chat", tags=["chat"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)

# mime مجاز برای پیام صوتی (فاز ۶۱: بارگذاری فایل صوتی هم مسیر همین پایان‌گاه است)
VOICE_MIMES = ("audio/webm", "audio/ogg", "audio/mpeg", "audio/mp4", "audio/wav", "audio/x-wav", "audio/x-m4a", "audio/aac", "audio/3gpp")

# فاز ۱۰۷ — پیوست فهرست مجاز فایل پیام‌رسان: هر نوعی جز اجرایی‌های خطرناک
# خط لولهٔ اسکن (B39) تشخیص بدافزار می‌دهد؛ این پیوست فقط فرمت‌های رایج
# رسانه‌ای/اداری را «آگاهانه مجاز» ثبت می‌کند تا فیلتر پسوند بستر پایه
# قرنطینهٔ بی‌دلیل نداشته باشد.
CHAT_EXTRA_MIMES = (
    "video/mp4", "video/webm", "video/quicktime",
    "audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/aac",
    "image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml",
    "text/plain", "text/csv", "text/vtt",
    "application/pdf", "application/json", "application/zip",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/octet-stream",
)


# ---------------------------------------------------------------------------
# مدیر اتصال‌های زنده (در-فرایند؛ استقرار فعلی تک‌ورکر uvicorn است)
# ---------------------------------------------------------------------------
class ConnectionManager:
    def __init__(self) -> None:
        self._conns: dict[uuid.UUID, set[WebSocket]] = {}
        self._lock = asyncio.Lock()

    async def connect(self, user_id: uuid.UUID, ws: WebSocket) -> None:
        await ws.accept()
        async with self._lock:
            self._conns.setdefault(user_id, set()).add(ws)

    async def disconnect(self, user_id: uuid.UUID, ws: WebSocket) -> None:
        async with self._lock:
            conns = self._conns.get(user_id)
            if conns:
                conns.discard(ws)
                if not conns:
                    self._conns.pop(user_id, None)

    def online_ids(self) -> set[uuid.UUID]:
        return set(self._conns.keys())

    async def push_to_users(self, user_ids: set[uuid.UUID], payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False)
        async with self._lock:
            targets = [
                (ws, uid)
                for uid in user_ids
                for ws in list(self._conns.get(uid, ()))
            ]
        for ws, uid in targets:
            try:
                await ws.send_text(data)
            except Exception:
                await self.disconnect(uid, ws)


manager = ConnectionManager()


def _member_ids(db: Session, conversation_id: uuid.UUID) -> set[uuid.UUID]:
    return set(
        db.scalars(
            select(ConversationMember.user_id).where(
                ConversationMember.conversation_id == conversation_id
            )
        ).all()
    )


def _require_membership(db: Session, conversation_id: uuid.UUID, user: User) -> ConversationMember:
    m = db.get(ConversationMember, (conversation_id, user.id))
    if m is None:
        raise HTTPException(status_code=403, detail="به این گفتگو دسترسی ندارید")
    return m


def _require_manage(db: Session, conversation_id: uuid.UUID, user: User) -> ConversationMember:
    m = _require_membership(db, conversation_id, user)
    if m.role not in MemberRole.MANAGE:
        raise HTTPException(status_code=403, detail="فقط مدیران گروه/کانال این کار را می‌توانند انجام دهند")
    return m


def _require_can_post(db: Session, conversation_id: uuid.UUID, user: User, conv: Conversation) -> ConversationMember:
    """ارسال پیام: عضو معمولی در گروه بله، در کانال فقط مدیران (فاز ۱۰۷)."""
    m = _require_membership(db, conversation_id, user)
    if conv.kind == ConversationKind.CHANNEL and m.role not in MemberRole.MANAGE:
        raise HTTPException(status_code=403, detail="در کانال فقط مدیران می‌توانند پیام بگذارند")
    return m


def _member_or_404(db: Session, conversation_id: uuid.UUID, raw_user_id: str) -> User:
    try:
        uid = uuid.UUID(raw_user_id)
    except ValueError:
        raise HTTPException(status_code=422, detail="شناسهٔ کاربر نامعتبر است")
    target = db.get(User, uid)
    if target is None or target.status != UserStatus.ACTIVE:
        raise HTTPException(status_code=404, detail="کاربر یافت نشد یا فعال نیست")
    return target


def _conv_member_users(db: Session, convs: list[Conversation], me: User) -> dict:
    """شناسنامهٔ اعضا (batch) برای serialize لیست گفتگوها + نقش/خواندن/حضور."""
    user_ids: set[uuid.UUID] = set()
    for c in convs:
        for m in c.members:
            user_ids.add(m.user_id)
    users = db.scalars(select(User).where(User.id.in_(user_ids))).all() if user_ids else []
    uinfo = {u.id: u for u in users}

    online = manager.online_ids()

    # آخرین پیام هر گفتگو + شمارندهٔ نخوانده‌ها + زمان آخرین خواندن هر عضو
    last_msgs: dict[uuid.UUID, Message | None] = {}
    unread: dict[uuid.UUID, int] = {}
    last_read_at: dict[uuid.UUID, datetime | None] = {}
    for c in convs:
        my = next((m for m in c.members if m.user_id == me.id), None)
        q = select(Message).where(Message.conversation_id == c.id)
        last = db.scalars(q.order_by(Message.created_at.desc()).limit(1)).first()
        last_msgs[c.id] = last
        if my is not None and my.last_read_message_id is not None:
            last_read = db.get(Message, my.last_read_message_id)
            if last_read is not None:
                unread[c.id] = db.scalar(
                    select(func.count()).select_from(Message).where(
                        Message.conversation_id == c.id,
                        Message.created_at > last_read.created_at,
                        Message.sender_id != me.id,
                        Message.is_deleted.is_(False),
                    )
                ) or 0
            else:
                unread[c.id] = 0
        else:
            unread[c.id] = db.scalar(
                select(func.count()).select_from(Message).where(
                    Message.conversation_id == c.id,
                    Message.sender_id != me.id,
                    Message.is_deleted.is_(False),
                )
            ) or 0
        # زمان آخرین خواندن همهٔ اعضا (تیک خواندن پیام‌های من)
        for m in c.members:
            if m.last_read_message_id is not None:
                lr = db.get(Message, m.last_read_message_id)
                last_read_at[(c.id, m.user_id)] = lr.created_at if lr else None
            else:
                last_read_at[(c.id, m.user_id)] = None

    # فاز ۱۲۴ — پنجرهٔ زمانی گفتگوهای متصل به نوبت آنلاین (یک کوئری batch)
    # فاز ۱۲۴b — گفتگوهای متصل به «درخواست رزرو» (پیش از تبدیل پذیرش) هم پوشش داده می‌شوند
    from app.models.appointment import Appointment
    from app.models.consultation import ConsultationRequest
    from app.services.chat_session import serialize_chat_window, window_for_conversation
    chat_windows: dict[uuid.UUID, dict] = {}
    if convs:
        conv_ids = [c.id for c in convs]
        bound = db.scalars(
            select(Appointment).where(Appointment.chat_conversation_id.in_(conv_ids))
        ).all()
        chat_windows = {a.chat_conversation_id: serialize_chat_window(db, a) for a in bound}
        remaining = [cid for cid in conv_ids if cid not in chat_windows]
        if remaining:
            for cr_ in db.scalars(
                select(ConsultationRequest).where(ConsultationRequest.chat_conversation_id.in_(remaining))
            ).all():
                w = window_for_conversation(db, cr_.chat_conversation_id)
                if w is not None:
                    chat_windows[cr_.chat_conversation_id] = w

    return {"users": uinfo, "last": last_msgs, "unread": unread, "read_at": last_read_at, "online": online, "chat_windows": chat_windows}


def _serialize_member(m: ConversationMember, uinfo: dict, ctx: dict | None = None, conv_id: uuid.UUID | None = None) -> dict:
    u = uinfo.get(m.user_id)
    online = False
    last_read_at = None
    if ctx is not None and conv_id is not None:
        online = m.user_id in ctx["online"]
        last_read_at = ctx["read_at"].get((conv_id, m.user_id))
        if last_read_at is not None:
            last_read_at = last_read_at.isoformat()
    avatar_url = None
    if u is not None and u.avatar_key:
        # فاز ۱۱۰ — تصویر پروفایل با نسخه (شکستن کش)
        avatar_url = f"/api/v2/users/{u.id}/avatar?v={u.avatar_ver}"
    return {
        "user_id": str(m.user_id),
        "username": u.username if u else None,
        "display_name": u.display_name if u else None,
        "roles": sorted(r.code for r in u.roles) if u else [],
        "role": m.role,
        "online": online,
        "last_seen_at": u.last_seen_at.isoformat() if u and u.last_seen_at else None,
        "last_read_at": last_read_at,
        "avatar_url": avatar_url,
    }


def _pinned_message(db: Session, conversation_id: uuid.UUID) -> Message | None:
    return db.scalars(
        select(Message)
        .where(
            Message.conversation_id == conversation_id,
            Message.pinned_at.is_not(None),
            Message.is_deleted.is_(False),
        )
        .order_by(Message.pinned_at.desc())
        .limit(1)
    ).first()


def _serialize_conversation(db: Session, c: Conversation, me: User, ctx: dict) -> dict:
    uinfo = ctx["users"]
    last = ctx["last"].get(c.id)
    others = [m for m in c.members if m.user_id != me.id]
    title = c.title or (
        "، ".join(u.display_name for u in (uinfo.get(m.user_id) for m in others) if u)
        or "گفتگو"
    )
    last_out = None
    if last is not None:
        sender = uinfo.get(last.sender_id)
        last_out = {
            "id": str(last.id),
            "kind": last.kind,
            "preview": (
                (last.body[:80] if last.body else "پیام صوتی")
                if last.kind != MessageKind.SYSTEM else (last.body or "")
            ),
            "sender_name": sender.display_name if sender else None,
            "created_at": last.created_at.isoformat(),
        }
    my_member = next((m for m in c.members if m.user_id == me.id), None)
    pinned = _pinned_message(db, c.id)
    # فاز ۱۲۴ — پنجرهٔ زمانی گفتگوی متصل به نوبت آنلاین (پیش‌بارگذاری‌شده در ctx)
    chat_window = (ctx.get("chat_windows") or {}).get(c.id)
    pinned_out = None
    if pinned is not None:
        psender = uinfo.get(pinned.sender_id)
        pinned_out = {
            "id": str(pinned.id),
            "kind": pinned.kind,
            "body": pinned.body,
            "sender_name": psender.display_name if psender else None,
            "created_at": pinned.created_at.isoformat(),
        }
    return {
        "id": str(c.id),
        "kind": c.kind,
        "title": title,
        "description": c.description,
        "members": [_serialize_member(m, uinfo, ctx, c.id) for m in c.members],
        "my_role": my_member.role if my_member else MemberRole.MEMBER,
        "unread": ctx["unread"].get(c.id, 0),
        "last_message": last_out,
        "last_message_at": c.last_message_at.isoformat() if c.last_message_at else None,
        "created_at": c.created_at.isoformat(),
        "pinned_message": pinned_out,
        "chat_window": chat_window,
    }


def _serialize_message(m: Message, uinfo: dict) -> dict:
    sender = uinfo.get(m.sender_id)
    out = {
        "id": str(m.id),
        "conversation_id": str(m.conversation_id),
        "kind": m.kind,
        "body": None if m.is_deleted else m.body,
        "sender_id": str(m.sender_id) if m.sender_id else None,
        "sender_name": sender.display_name if sender else "سامانه",
        "created_at": m.created_at.isoformat(),
        "edited_at": m.edited_at.isoformat() if m.edited_at else None,
        "is_deleted": bool(m.is_deleted),
        "pinned": bool(m.pinned_at),
        "forwarded_from": m.forwarded_from,
    }
    if m.kind == MessageKind.VOICE:
        out["media"] = {
            "mime": m.media_mime,
            "bytes": m.media_bytes,
            "duration_ms": m.media_duration_ms,
            "url": f"/api/v2/chat/media/{m.id}",
        }
    if m.kind in (MessageKind.IMAGE, MessageKind.VIDEO, MessageKind.FILE):
        out["file"] = {
            "name": m.file_name,
            "mime": m.file_mime,
            "bytes": int(m.file_bytes or 0),
            "url": f"/api/v2/chat/files/{m.id}",
        }
    # فاز ۱۱۳ — کارت لینک آزمون/پرسشنامه (بند ۸ سند پذیرش سازمانی)
    if m.kind == MessageKind.LINK and not m.is_deleted:
        base = f"/psych-tests/{m.link_ref}/run" if m.link_kind == "test" else f"/forms/{m.link_ref}/fill"
        out["link"] = {
            "kind": m.link_kind,
            "ref": m.link_ref,
            "title": m.link_title,
            "url": base,
        }
    if m.reply_to_id is not None:
        r = m.reply_to
        rsender = uinfo.get(r.sender_id) if r is not None else None
        out["reply_to"] = (
            {
                "id": str(r.id),
                "kind": r.kind,
                "body": r.body if r.kind == MessageKind.TEXT else (r.file_name or "رسانه"),
                "sender_name": rsender.display_name if rsender else None,
            }
            if r is not None and not r.is_deleted
            else {"id": str(m.reply_to_id), "kind": "deleted", "body": None, "sender_name": None}
        )
    return out


def _load_uinfo(db: Session, ids: set) -> dict:
    if not ids:
        return {}
    return {u.id: u for u in db.scalars(select(User).where(User.id.in_(ids))).all()}


async def _broadcast_message(db: Session, msg: Message, conv: Conversation, exclude: set[uuid.UUID] | None = None) -> None:
    """ارسال پیام تازه به همهٔ اعضای متصل (زنده‌رسانی WS)."""
    targets = _member_ids(db, conv.id)
    if exclude:
        targets -= exclude
    uinfo = _load_uinfo(db, targets | {msg.sender_id})
    payload = {
        "type": "message",
        "conversation_id": str(conv.id),
        "message": _serialize_message(msg, uinfo),
    }
    await manager.push_to_users(targets, payload)


async def _broadcast_conv_event(db: Session, conv: Conversation, event_type: str, extra: dict | None = None) -> None:
    """زنده‌رسانی تغییر ساختار گفتگو (اعضا/عنوان/سنجاق/ویرایش پیام)."""
    payload = {"type": event_type, "conversation_id": str(conv.id)}
    if extra:
        payload.update(extra)
    await manager.push_to_users(_member_ids(db, conv.id), payload)


# ---------------------------------------------------------------------------
# مدل‌های درخواست
# ---------------------------------------------------------------------------
class StartConversationRequest(BaseModel):
    peer_id: str = Field(min_length=36, max_length=36)


class CreateGroupRequest(BaseModel):
    kind: str = Field(pattern="^(group|channel)$")
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)
    member_ids: list[str] = Field(default_factory=list, max_length=100)


class ConversationUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)


class TextMessageRequest(BaseModel):
    body: str = Field(min_length=1, max_length=TEXT_MAX_LEN)
    reply_to_id: str | None = Field(default=None, max_length=36)


class InviteRequest(BaseModel):
    user_ids: list[str] = Field(min_length=1, max_length=100)
    note: str | None = Field(default=None, max_length=500)


class ReadRequest(BaseModel):
    message_id: str


class AddMembersRequest(BaseModel):
    user_ids: list[str] = Field(min_length=1, max_length=100)


class MemberRoleUpdate(BaseModel):
    role: str = Field(pattern="^(admin|member)$")


class MessageEdit(BaseModel):
    body: str = Field(min_length=1, max_length=TEXT_MAX_LEN)


class ForwardRequest(BaseModel):
    conversation_ids: list[str] = Field(min_length=1, max_length=20)


class NoteRequest(BaseModel):
    note: str | None = Field(default=None, max_length=500)


# ---------------------------------------------------------------------------
# گفتگوها
# ---------------------------------------------------------------------------
@router.get("/conversations")
def list_conversations(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    convs = db.scalars(
        select(Conversation)
        .join(ConversationMember, ConversationMember.conversation_id == Conversation.id)
        .where(ConversationMember.user_id == actor.id)
        .order_by(Conversation.last_message_at.desc().nullslast(), Conversation.created_at.desc())
    ).all()
    ctx = _conv_member_users(db, convs, actor)
    return {"items": [_serialize_conversation(db, c, actor, ctx) for c in convs]}


@router.post("/conversations", status_code=201)
def start_conversation(
    payload: StartConversationRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """گفتگوی دو نفره (get-or-create) با یک کاربر دیگر."""
    # فاز ۱۲۴ — متقاضی (تنها نقش APPLICANT) گفتگوی جدید آزاد نمی‌سازد؛
    # گفتگوی او با مشاور، خودکار از نوبت آنلاینِ رزروشده ساخته می‌شود.
    actor_role_codes = {r.code for r in actor.roles}
    if actor_role_codes and actor_role_codes <= {"APPLICANT"}:
        raise HTTPException(
            status_code=403,
            detail="گفتگوی جدید برای متقاضیان باز نیست؛ گفتگوی شما با مشاور، هم‌زمان با نوبت آنلاین رزروشده فعال می‌شود",
        )
    try:
        peer_id = uuid.UUID(payload.peer_id)
    except ValueError:
        raise HTTPException(status_code=422, detail="شناسهٔ مخاطب نامعتبر است")
    if peer_id == actor.id:
        raise HTTPException(status_code=422, detail="گفتگو با خودتان ممکن نیست")
    peer = db.get(User, peer_id)
    if peer is None or peer.status != UserStatus.ACTIVE:
        raise HTTPException(status_code=404, detail="کاربر مخاطب یافت نشد یا فعال نیست")

    # get-or-create dm بر اساس اشتراک عضویت دو نفره
    convs = db.scalars(
        select(Conversation).where(
            Conversation.kind == ConversationKind.DM,
            Conversation.id.in_(
                select(ConversationMember.conversation_id).where(
                    ConversationMember.user_id == actor.id
                )
            ),
        )
    ).all()
    for c in convs:
        others = [m.user_id for m in c.members if m.user_id != actor.id]
        if others == [peer.id]:
            ctx = _conv_member_users(db, [c], actor)
            return _serialize_conversation(db, c, actor, ctx)

    conv = Conversation(kind=ConversationKind.DM, created_by_id=actor.id)
    db.add(conv)
    db.flush()
    db.add(ConversationMember(conversation_id=conv.id, user_id=actor.id))
    db.add(ConversationMember(conversation_id=conv.id, user_id=peer.id))
    sys_msg = Message(
        conversation_id=conv.id, kind=MessageKind.SYSTEM,
        body=f"گفتگو آغاز شد.",
    )
    db.add(sys_msg)
    db.commit()
    ctx = _conv_member_users(db, [conv], actor)
    return _serialize_conversation(db, conv, actor, ctx)


@router.post("/conversations/group", status_code=201)
def create_group_or_channel(
    payload: CreateGroupRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ساخت گروه یا کانال (فاز ۱۰۷) — سازنده owner؛ اعضای اولیه اختیاری."""
    conv = Conversation(
        kind=payload.kind,
        title=payload.title.strip(),
        description=(payload.description or "").strip() or None,
        created_by_id=actor.id,
    )
    db.add(conv)
    db.flush()
    db.add(ConversationMember(
        conversation_id=conv.id, user_id=actor.id,
        role=MemberRole.OWNER, last_read_message_id=None,
    ))
    added: list[User] = []
    for raw in payload.member_ids[:100]:
        try:
            uid = uuid.UUID(raw)
        except ValueError:
            continue
        if uid == actor.id:
            continue
        target = db.get(User, uid)
        if target is not None and target.status == UserStatus.ACTIVE and db.get(ConversationMember, (conv.id, uid)) is None:
            db.add(ConversationMember(conversation_id=conv.id, user_id=uid, invited_by_id=actor.id))
            added.append(target)
    body = "کانال ساخته شد" if payload.kind == ConversationKind.CHANNEL else "گروه ساخته شد"
    sys_msg = Message(
        conversation_id=conv.id, kind=MessageKind.SYSTEM,
        body=f"{actor.display_name} {body}: «{conv.title}»", created_at=_utcnow(),
    )
    conv.last_message_at = sys_msg.created_at
    db.add(sys_msg)
    db.commit()
    record_audit(
        db, action="chat.group_created", actor_user_id=actor.id,
        entity_type="conversation", entity_id=str(conv.id),
        detail={"kind": conv.kind, "title": conv.title, "members": len(added) + 1},
    )
    ctx = _conv_member_users(db, [conv], actor)
    return _serialize_conversation(db, conv, actor, ctx)


@router.get("/conversations/{conversation_id}")
def conversation_detail(
    conversation_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_membership(db, conversation_id, actor)
    conv = db.get(Conversation, conversation_id)
    ctx = _conv_member_users(db, [conv], actor)
    return _serialize_conversation(db, conv, actor, ctx)


@router.patch("/conversations/{conversation_id}")
async def update_conversation(
    conversation_id: uuid.UUID,
    payload: ConversationUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ویرایش نام/توضیحات گروه یا کانال (فقط مدیران)."""
    _require_manage(db, conversation_id, actor)
    conv = db.get(Conversation, conversation_id)
    if payload.title is not None:
        conv.title = payload.title.strip()
    if payload.description is not None:
        conv.description = payload.description.strip() or None
    sys_body = f"{actor.display_name} مشخصات «{conv.title}» را به‌روزرسانی کرد"
    sys_msg = Message(conversation_id=conv.id, kind=MessageKind.SYSTEM, body=sys_body, created_at=_utcnow())
    conv.last_message_at = sys_msg.created_at
    db.add(sys_msg)
    db.commit()
    await _broadcast_conv_event(db, conv, "conversation-updated")
    ctx = _conv_member_users(db, [conv], actor)
    return _serialize_conversation(db, conv, actor, ctx)


# ---------------------------------------------------------------------------
# عضویت
# ---------------------------------------------------------------------------
async def _add_members_and_notify(db: Session, conv: Conversation, targets: list[User], actor: User, note: str | None) -> list[User]:
    added: list[User] = []
    for target in targets:
        if db.get(ConversationMember, (conv.id, target.id)) is None:
            db.add(ConversationMember(
                conversation_id=conv.id, user_id=target.id, invited_by_id=actor.id,
            ))
            added.append(target)
    if not added:
        raise HTTPException(status_code=409, detail="این کاربران از قبل عضو گفتگو هستند")

    was_dm = conv.kind == ConversationKind.DM
    conv.kind = ConversationKind.GROUP if conv.kind == ConversationKind.DM else conv.kind
    names = "، ".join(u.display_name for u in added)
    sys_body = f"{actor.display_name} {names} را اضافه کرد"
    if note:
        sys_body += f" — {note}"
    sys_msg = Message(
        conversation_id=conv.id, kind=MessageKind.SYSTEM,
        body=sys_body, created_at=_utcnow(),
    )
    conv.last_message_at = sys_msg.created_at
    db.add(sys_msg)
    db.commit()

    old_members = _member_ids(db, conv.id) - {a.id for a in added}
    uinfo = _load_uinfo(db, old_members)
    await manager.push_to_users(old_members, {
        "type": "message",
        "conversation_id": str(conv.id),
        "message": _serialize_message(sys_msg, uinfo),
    })
    await manager.push_to_users({a.id for a in added} | {actor.id}, {
        "type": "conversation-updated",
        "conversation_id": str(conv.id),
    })
    record_audit(
        db, action="chat.member_added", actor_user_id=actor.id,
        entity_type="conversation", entity_id=str(conv.id),
        detail={"added": [str(a.id) for a in added], "kind": conv.kind},
    )
    return added


@router.post("/conversations/{conversation_id}/members", status_code=201)
async def add_members(
    conversation_id: uuid.UUID,
    payload: AddMembersRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """افزودن عضو به گروه/کانال (مدیران) یا به dm (هر عضو → تبدیل به گروه)."""
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    me = _require_membership(db, conversation_id, actor)
    if conv.kind != ConversationKind.DM and me.role not in MemberRole.MANAGE:
        raise HTTPException(status_code=403, detail="فقط مدیران گروه/کانال می‌توانند عضو اضافه کنند")
    targets: list[User] = []
    for raw in payload.user_ids[:100]:
        targets.append(_member_or_404(db, conversation_id, raw))
    added = await _add_members_and_notify(db, conv, targets, actor, None)
    ctx = _conv_member_users(db, [conv], actor)
    return {
        "conversation": _serialize_conversation(db, conv, actor, ctx),
        "added": [{"id": str(a.id), "display_name": a.display_name} for a in added],
    }


@router.post("/conversations/{conversation_id}/invite")
async def invite_to_conversation(
    conversation_id: uuid.UUID,
    payload: InviteRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """دعوت یک/چند نفر دیگر به گفتگو (سازگار با فاز ۵۲ — dm به گروه تبدیل می‌شود)."""
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    _require_membership(db, conversation_id, actor)
    targets: list[User] = []
    for raw in payload.user_ids[:100]:
        targets.append(_member_or_404(db, conversation_id, raw))
    added = await _add_members_and_notify(db, conv, targets, actor, payload.note)
    ctx = _conv_member_users(db, [conv], actor)
    return {
        "conversation": _serialize_conversation(db, conv, actor, ctx),
        "added": [{"id": str(a.id), "display_name": a.display_name} for a in added],
        "was_dm": True,
    }


@router.delete("/conversations/{conversation_id}/members/{user_id}", status_code=204)
async def remove_member(
    conversation_id: uuid.UUID,
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    """حذف عضو (مدیران) یا خروج خودِ عضو از گروه/کانال. سازنده نمی‌تواند خارج شود."""
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    me = _require_membership(db, conversation_id, actor)
    target_member = db.get(ConversationMember, (conversation_id, user_id))
    if target_member is None:
        raise HTTPException(status_code=404, detail="این کاربر عضو گفتگو نیست")
    is_self = user_id == actor.id
    if not is_self and me.role not in MemberRole.MANAGE:
        raise HTTPException(status_code=403, detail="فقط مدیران می‌توانند عضو حذف کنند")
    if target_member.role == MemberRole.OWNER:
        raise HTTPException(status_code=403, detail="سازندهٔ گروه/کانال قابل حذف یا خروج نیست؛ ابتدا نقش مدیر بدهید و سپس خارج شوید")
    target_user = db.get(User, user_id)
    db.delete(target_member)
    sys_msg = Message(
        conversation_id=conversation_id, kind=MessageKind.SYSTEM,
        created_at=_utcnow(),
        body=(
            f"{target_user.display_name} گروه/کانال را ترک کرد"
            if is_self else f"{actor.display_name} {target_user.display_name} را حذف کرد"
        ),
    )
    conv.last_message_at = sys_msg.created_at
    db.add(sys_msg)
    db.commit()
    await _broadcast_conv_event(db, conv, "conversation-updated")
    return Response(status_code=204)


@router.patch("/conversations/{conversation_id}/members/{user_id}")
async def change_member_role(
    conversation_id: uuid.UUID,
    user_id: uuid.UUID,
    payload: MemberRoleUpdate,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ارتقا/تنزل نقش عضو (فقط سازنده) — admin می‌تواند در کانال پیام بگذارد."""
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    me = _require_membership(db, conversation_id, actor)
    if me.role != MemberRole.OWNER:
        raise HTTPException(status_code=403, detail="فقط سازندهٔ گروه/کانال نقش‌ها را تغییر می‌دهد")
    target = db.get(ConversationMember, (conversation_id, user_id))
    if target is None:
        raise HTTPException(status_code=404, detail="این کاربر عضو گفتگو نیست")
    if target.role == MemberRole.OWNER:
        raise HTTPException(status_code=422, detail="نقش سازنده قابل تغییر نیست")
    target.role = payload.role
    target_user = db.get(User, user_id)
    db.add(Message(
        conversation_id=conversation_id, kind=MessageKind.SYSTEM, created_at=_utcnow(),
        body=f"{target_user.display_name} «{('مدیر' if payload.role == 'admin' else 'عضو')}» شد",
    ))
    db.commit()
    await _broadcast_conv_event(db, conv, "conversation-updated")
    return {"user_id": str(user_id), "role": target.role}


# ---------------------------------------------------------------------------
# پیام‌ها
# ---------------------------------------------------------------------------
def _resolve_reply(db: Session, conversation_id: uuid.UUID, reply_to_id: str | None) -> uuid.UUID | None:
    if not reply_to_id:
        return None
    try:
        rid = uuid.UUID(reply_to_id)
    except ValueError:
        raise HTTPException(status_code=422, detail="شناسهٔ پیام پاسخ نامعتبر است")
    target = db.get(Message, rid)
    if target is None or target.conversation_id != conversation_id:
        raise HTTPException(status_code=404, detail="پیام موردنظر برای پاسخ یافت نشد")
    return rid


@router.get("/conversations/{conversation_id}/messages")
def list_messages(
    conversation_id: uuid.UUID,
    before_id: str | None = None,
    limit: int = 50,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_membership(db, conversation_id, actor)
    limit = max(1, min(limit, 100))
    q = select(Message).where(Message.conversation_id == conversation_id)
    if before_id:
        try:
            before = db.get(Message, uuid.UUID(before_id))
        except ValueError:
            before = None
        if before is not None:
            q = q.where(Message.created_at < before.created_at)
    rows = db.scalars(q.order_by(Message.created_at.desc()).limit(limit)).all()
    rows = list(reversed(rows))
    sender_ids = {m.sender_id for m in rows if m.sender_id is not None}
    uinfo = _load_uinfo(db, sender_ids)
    return {"items": [_serialize_message(m, uinfo) for m in rows]}


@router.post("/conversations/{conversation_id}/messages")
async def send_text(
    conversation_id: uuid.UUID,
    payload: TextMessageRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    _require_can_post(db, conversation_id, actor, conv)
    # فاز ۱۲۴ — گفتگوی متصل به نوبت آنلاین فقط در بازهٔ زمانی نوبت فعال است
    from app.services.chat_session import enforce_chat_window
    enforce_chat_window(db, conversation_id)
    msg = Message(
        conversation_id=conversation_id,
        sender_id=actor.id,
        kind=MessageKind.TEXT,
        body=payload.body.strip(),
        reply_to_id=_resolve_reply(db, conversation_id, payload.reply_to_id),
        created_at=_utcnow(),
    )
    conv.last_message_at = msg.created_at
    db.add(msg)
    # ارسال‌کننده خودش را خوانده فرض می‌کنیم
    member = db.get(ConversationMember, (conversation_id, actor.id))
    if member:
        member.last_read_message_id = msg.id
    db.commit()
    await _broadcast_message(db, msg, conv)
    return _serialize_message(msg, {actor.id: actor})


class LinkMessageRequest(BaseModel):
    """فاز ۱۱۳ — ارسال لینک آزمون/پرسشنامه در گفتگو (بند ۸ سند پذیرش سازمانی)."""

    link_kind: str = Field(min_length=1, max_length=20)  # test | form
    link_ref: str = Field(min_length=1, max_length=200)  # slug آزمون یا شناسهٔ فرم
    link_title: str | None = Field(default=None, max_length=300)
    body: str | None = Field(default=None, max_length=1000)
    reply_to_id: str | None = Field(default=None, max_length=36)


@router.post("/conversations/{conversation_id}/link")
async def send_link(
    conversation_id: uuid.UUID,
    payload: LinkMessageRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    _require_can_post(db, conversation_id, actor, conv)
    # فاز ۱۲۴ — گارد بازهٔ زمانی گفتگوی متصل به نوبت
    from app.services.chat_session import enforce_chat_window
    enforce_chat_window(db, conversation_id)
    kind = payload.link_kind.strip().lower()
    ref = payload.link_ref.strip()
    if kind == "test":
        # آزمون با slug یا شناسه یافت می‌شود — خطای مشخص به‌جای لینک کور
        t = db.scalar(select(PsychTest).where(or_(PsychTest.slug == ref, PsychTest.id == ref)))
        if t is None:
            raise HTTPException(status_code=404, detail="آزمونی با این شناسه یافت نشد")
        ref = t.slug
        title = payload.link_title or t.title
    elif kind == "form":
        # فرم (پرسشنامهٔ فرم‌ساز) با شناسهٔ قالب
        f = db.get(FormTemplate, ref)
        if f is None:
            raise HTTPException(status_code=404, detail="قالب فرمی با این شناسه یافت نشد")
        title = payload.link_title or f.title
    else:
        raise HTTPException(status_code=422, detail="نوع لینک فقط test یا form می‌تواند باشد")

    msg = Message(
        conversation_id=conversation_id,
        sender_id=actor.id,
        kind=MessageKind.LINK,
        body=(payload.body or "").strip() or None,
        link_kind=kind,
        link_ref=ref,
        link_title=title[:300],
        reply_to_id=_resolve_reply(db, conversation_id, payload.reply_to_id),
        created_at=_utcnow(),
    )
    conv.last_message_at = msg.created_at
    db.add(msg)
    member = db.get(ConversationMember, (conversation_id, actor.id))
    if member:
        member.last_read_message_id = msg.id
    db.commit()
    await _broadcast_message(db, msg, conv)
    return _serialize_message(msg, {actor.id: actor})


@router.post("/conversations/{conversation_id}/voice")
async def send_voice(
    conversation_id: uuid.UUID,
    file: UploadFile = File(...),
    duration_ms: int = Form(default=0),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    _require_can_post(db, conversation_id, actor, conv)
    # فاز ۱۲۴ — گارد بازهٔ زمانی گفتگوی متصل به نوبت
    from app.services.chat_session import enforce_chat_window
    enforce_chat_window(db, conversation_id)

    mime = (file.content_type or "").split(";")[0].strip().lower()
    if mime not in VOICE_MIMES:
        raise HTTPException(status_code=415, detail=f"فرمت صوتی پشتیبانی نمی‌شود ({mime})")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="فایل صوتی خالی است")
    if len(data) > VOICE_MAX_BYTES:
        raise HTTPException(status_code=413, detail="حجم پیام صوتی بیش از ۵ مگابایت است")

    msg = Message(
        conversation_id=conversation_id,
        sender_id=actor.id,
        kind=MessageKind.VOICE,
        media_data=data,
        media_mime=mime,
        media_bytes=len(data),
        media_duration_ms=max(0, min(int(duration_ms or 0), 10 * 60 * 1000)),
        created_at=_utcnow(),
    )
    conv.last_message_at = msg.created_at
    db.add(msg)
    member = db.get(ConversationMember, (conversation_id, actor.id))
    if member:
        member.last_read_message_id = msg.id
    db.commit()
    await _broadcast_message(db, msg, conv)
    return _serialize_message(msg, {actor.id: actor})


def _guess_chat_kind(name: str, mime: str) -> str:
    ext = name.lower().rsplit(".", 1)[-1] if "." in name else ""
    if mime.startswith("image/") or ext in ("png", "jpg", "jpeg", "gif", "webp", "svg"):
        return MessageKind.IMAGE
    if mime.startswith("video/") or ext in ("mp4", "webm", "mov", "m4v", "mkv"):
        return MessageKind.VIDEO
    return MessageKind.FILE


@router.post("/conversations/{conversation_id}/files", status_code=201)
async def send_file_message(
    conversation_id: uuid.UUID,
    file: UploadFile = File(...),
    caption: str | None = Form(default=None),
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ارسال فایل ضمیمه (تصویر/ویدئو/سند) — خط لولهٔ B39: حذف فرادادهٔ تصویر +
    اسکن AV (مشکوک → ارسال نمی‌شود) + ذخیره‌ساز پلاگین‌پذیر ADR-04."""
    conv = db.get(Conversation, conversation_id)
    if conv is None:
        raise HTTPException(status_code=404, detail="گفتگو یافت نشد")
    _require_can_post(db, conversation_id, actor, conv)
    # فاز ۱۲۴ — گارد بازهٔ زمانی گفتگوی متصل به نوبت
    from app.services.chat_session import enforce_chat_window
    enforce_chat_window(db, conversation_id)

    mime = (file.content_type or "application/octet-stream").split(";")[0].strip().lower()
    name = (file.filename or "بدون‌نام")[:255]
    data = await file.read()
    if not data:
        raise HTTPException(status_code=422, detail="فایل خالی است")
    if len(data) > FILE_MAX_BYTES:
        raise HTTPException(status_code=413, detail="حجم فایل بیش از ۱۰۰ مگابایت است")

    data, _stripped = strip_image_metadata(data, mime)
    settings = get_settings()
    allowed = list(settings.allowed_mime_list) + list(CHAT_EXTRA_MIMES)
    scan = av_scan.scan_bytes(name, mime, data, allowed)
    if scan.status == "quarantined":
        raise HTTPException(status_code=422, detail="فایل مشکوک تشخیص داده شد و ارسال نشد (اسکن امنیتی)")

    provider, storage_key, sha, _fallback = objstore.store(data, settings)
    kind = _guess_chat_kind(name, mime)
    msg = Message(
        conversation_id=conversation_id,
        sender_id=actor.id,
        kind=kind,
        body=(caption or "").strip()[:TEXT_MAX_LEN] or None,
        file_key=storage_key,
        file_provider=provider,
        file_name=name,
        file_mime=mime,
        file_bytes=len(data),
        created_at=_utcnow(),
    )
    conv.last_message_at = msg.created_at
    db.add(msg)
    member = db.get(ConversationMember, (conversation_id, actor.id))
    if member:
        member.last_read_message_id = msg.id
    db.commit()
    record_audit(
        db, action="chat.file_sent", actor_user_id=actor.id,
        entity_type="message", entity_id=str(msg.id),
        detail={"name": name, "mime": mime, "size": len(data), "sha256": sha[:16],
                "storage": provider, "kind": kind},
    )
    await _broadcast_message(db, msg, conv)
    return _serialize_message(msg, {actor.id: actor})


@router.get("/media/{message_id}")
def get_media(
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    """پخش پیام صوتی — فقط اعضای گفتگو."""
    msg = db.get(Message, message_id)
    if msg is None or msg.kind != MessageKind.VOICE or msg.media_data is None:
        raise HTTPException(status_code=404, detail="رسانه یافت نشد")
    _require_membership(db, msg.conversation_id, actor)
    return Response(
        content=bytes(msg.media_data),
        media_type=msg.media_mime or "application/octet-stream",
        headers={"Cache-Control": "private, max-age=31536000, immutable"},
    )


@router.get("/files/{message_id}")
def get_message_file(
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    """دانلود/پخش فایل ضمیمهٔ پیام — فقط اعضای گفتگو؛ تصویر/ویدئو inline."""
    msg = db.get(Message, message_id)
    if msg is None or msg.kind not in (MessageKind.IMAGE, MessageKind.VIDEO, MessageKind.FILE) or not msg.file_key:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    _require_membership(db, msg.conversation_id, actor)
    settings = get_settings()
    inline = msg.kind in (MessageKind.IMAGE, MessageKind.VIDEO)
    try:
        if msg.file_provider == "s3":
            data = objstore.open_bytes(settings.upload_dir, "s3", msg.file_key, settings)
            headers = {"Cache-Control": "private, max-age=31536000, immutable"}
            if inline:
                headers["Content-Disposition"] = "inline"
            return Response(content=data, media_type=msg.file_mime or "application/octet-stream", headers=headers)
        path = fs.storage_path(settings.upload_dir, msg.file_key)
        return FileResponse(
            path,
            media_type=msg.file_mime or "application/octet-stream",
            filename=msg.file_name,
            headers={"Cache-Control": "private, max-age=31536000, immutable"} | ({"Content-Disposition": "inline"} if inline else {}),
        )
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="محتوای فایل در فضای ذخیره‌سازی یافت نشد")
    except Exception:
        raise HTTPException(status_code=502, detail="خواندن از سرویس ذخیره‌سازی ممکن نشد")


@router.get("/files/{message_id}/play")
def play_message_file_ticket(
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """فاز ۱۰۸ — بلیت پخش کوتاه‌مدت برای فایل ضمیمهٔ پیام (ویدئوی حجیم).

    به‌جای دانلود کامل blob در مرورگر، URL امضاشدهٔ کوتاه‌مدت می‌دهد تا
    ``<video>`` با درخواست‌های Range مستقیم استریم کند (پخش فوری + seek).
    """
    msg = db.get(Message, message_id)
    if msg is None or msg.kind not in (MessageKind.IMAGE, MessageKind.VIDEO, MessageKind.FILE) or not msg.file_key:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    _require_membership(db, msg.conversation_id, actor)
    settings = get_settings()
    token, expires = fs.make_download_ticket(
        settings.auth_secret_key, str(msg.id), str(actor.id), settings.download_ticket_seconds
    )
    return {
        "url": f"/api/v2/chat/files/{msg.id}/stream?ticket={url_quote(token)}",
        "expires_at": expires,
    }


@router.get("/files/{message_id}/stream")
def stream_message_file(
    message_id: uuid.UUID,
    ticket: str = Query(...),
    dl: int = Query(default=0),
    db: Session = Depends(get_db),
) -> Response:
    """فاز ۱۰۸ — استریم فایل پیام فقط با بلیت (بدون هدر Authorization).

    بستر local با FileResponse درخواست‌های Range را با 206 پاسخ می‌دهد؛
    ``?dl=1`` فایل را به‌جای پخش دانلود می‌کند (Content-Disposition: attachment).
    """
    settings = get_settings()
    verified = fs.verify_download_ticket(settings.auth_secret_key, ticket)
    if verified is None:
        raise HTTPException(status_code=401, detail="بلیت پخش نامعتبر یا منقضی است")
    tid, _uid = verified
    if str(message_id) != tid:
        raise HTTPException(status_code=401, detail="بلیت متعلق به این فایل نیست")
    msg = db.get(Message, message_id)
    if msg is None or msg.kind not in (MessageKind.IMAGE, MessageKind.VIDEO, MessageKind.FILE) or not msg.file_key:
        raise HTTPException(status_code=404, detail="فایل یافت نشد")
    disposition = "attachment" if dl else "inline"
    headers = {
        "Content-Disposition": f"{disposition}; filename*=UTF-8''{url_quote(msg.file_name or 'file')}",
        "Accept-Ranges": "bytes",
        "Cache-Control": "private, max-age=3600",
    }
    try:
        if msg.file_provider == "s3":
            data = objstore.open_bytes(settings.upload_dir, "s3", msg.file_key, settings)
            return Response(content=data, media_type=msg.file_mime or "application/octet-stream", headers=headers)
        path = fs.storage_path(settings.upload_dir, msg.file_key)
        return FileResponse(path, media_type=msg.file_mime or "application/octet-stream", headers=headers)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="محتوای فایل در فضای ذخیره‌سازی یافت نشد")
    except Exception:
        raise HTTPException(status_code=502, detail="خواندن از سرویس ذخیره‌سازی ممکن نشد")


def _can_touch_message(db: Session, msg: Message, actor: User) -> None:
    """ویرایش/حذف: فرستنده یا مدیر گروه/کانال."""
    if msg.sender_id == actor.id:
        return
    m = db.get(ConversationMember, (msg.conversation_id, actor.id))
    if m is None or m.role not in MemberRole.MANAGE:
        raise HTTPException(status_code=403, detail="فقط فرستنده یا مدیر می‌تواند این پیام را تغییر دهد")


@router.patch("/messages/{message_id}")
async def edit_message(
    message_id: uuid.UUID,
    payload: MessageEdit,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """ویرایش متن پیام — فقط فرستنده و فقط پیام متنی."""
    msg = db.get(Message, message_id)
    if msg is None or msg.is_deleted:
        raise HTTPException(status_code=404, detail="پیام یافت نشد")
    if msg.kind != MessageKind.TEXT:
        raise HTTPException(status_code=422, detail="فقط پیام متنی قابل ویرایش است")
    if msg.sender_id != actor.id:
        raise HTTPException(status_code=403, detail="فقط فرستنده می‌تواند پیام را ویرایش کند")
    msg.body = payload.body.strip()
    msg.edited_at = _utcnow()
    conv = db.get(Conversation, msg.conversation_id)
    db.commit()
    await _broadcast_conv_event(db, conv, "message-updated", {"message_id": str(msg.id)})
    return _serialize_message(msg, {actor.id: actor})


@router.delete("/messages/{message_id}", status_code=204)
async def delete_message(
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    """حذف نرم پیام — فرستنده یا مدیر گروه/کانال؛ ردیف برای تاریخچه می‌ماند."""
    msg = db.get(Message, message_id)
    if msg is None or msg.is_deleted:
        raise HTTPException(status_code=404, detail="پیام یافت نشد")
    if msg.kind == MessageKind.SYSTEM:
        raise HTTPException(status_code=422, detail="پیام سیستمی قابل حذف نیست")
    _can_touch_message(db, msg, actor)
    msg.is_deleted = True
    msg.pinned_at = None
    conv = db.get(Conversation, msg.conversation_id)
    db.commit()
    await _broadcast_conv_event(db, conv, "message-updated", {"message_id": str(msg.id)})
    return Response(status_code=204)


@router.post("/messages/{message_id}/pin")
async def pin_message(
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """سنجاق پیام — مدیر گروه/کانال؛ در dm هر عضو می‌تواند سنجاق کند."""
    msg = db.get(Message, message_id)
    if msg is None or msg.is_deleted:
        raise HTTPException(status_code=404, detail="پیام یافت نشد")
    conv = db.get(Conversation, msg.conversation_id)
    me = _require_membership(db, msg.conversation_id, actor)
    if conv.kind != ConversationKind.DM and me.role not in MemberRole.MANAGE:
        raise HTTPException(status_code=403, detail="فقط مدیران می‌توانند پیام را سنجاق کنند")
    msg.pinned_at = _utcnow()
    conv.last_message_at = msg.pinned_at
    db.add(Message(
        conversation_id=msg.conversation_id, kind=MessageKind.SYSTEM, created_at=_utcnow(),
        body=f"{actor.display_name} یک پیام را سنجاق کرد",
    ))
    db.commit()
    await _broadcast_conv_event(db, conv, "message-updated", {"message_id": str(msg.id)})
    return {"message_id": str(msg.id), "pinned": True}


@router.delete("/messages/{message_id}/pin", status_code=204)
async def unpin_message(
    message_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    msg = db.get(Message, message_id)
    if msg is None or msg.pinned_at is None:
        raise HTTPException(status_code=404, detail="پیام سنجاق‌شده یافت نشد")
    conv = db.get(Conversation, msg.conversation_id)
    me = _require_membership(db, msg.conversation_id, actor)
    if conv.kind != ConversationKind.DM and me.role not in MemberRole.MANAGE:
        raise HTTPException(status_code=403, detail="فقط مدیران می‌توانند سنجاق را بردارند")
    msg.pinned_at = None
    db.commit()
    await _broadcast_conv_event(db, conv, "message-updated", {"message_id": str(msg.id)})
    return Response(status_code=204)


@router.post("/messages/{message_id}/forward", status_code=201)
async def forward_message(
    message_id: uuid.UUID,
    payload: ForwardRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """فوروارد پیام به گفتگوهای دیگر — متن و فایل (ارجاع به همان storage_key)."""
    msg = db.get(Message, message_id)
    if msg is None or msg.is_deleted:
        raise HTTPException(status_code=404, detail="پیام یافت نشد")
    if msg.kind == MessageKind.SYSTEM:
        raise HTTPException(status_code=422, detail="پیام سیستمی قابل فوروارد نیست")
    _require_membership(db, msg.conversation_id, actor)  # باید به پیام دسترسی داشته باشد

    origin_conv = db.get(Conversation, msg.conversation_id)
    origin_sender = db.get(User, msg.sender_id) if msg.sender_id else None
    if origin_sender is not None:
        fwd_label = f"{origin_sender.display_name} — {origin_conv.title or 'گفتگو'}"
    else:
        fwd_label = origin_conv.title or "گفتگو"

    forwarded: list[dict] = []
    for raw in payload.conversation_ids[:20]:
        try:
            cid = uuid.UUID(raw)
        except ValueError:
            raise HTTPException(status_code=422, detail="شناسهٔ گفتگو نامعتبر است")
        conv = db.get(Conversation, cid)
        if conv is None:
            raise HTTPException(status_code=404, detail="گفتگوی مقصد یافت نشد")
        _require_can_post(db, cid, actor, conv)
        new = Message(
            conversation_id=cid,
            sender_id=actor.id,
            kind=msg.kind,
            body=msg.body,
            media_data=msg.media_data,
            media_mime=msg.media_mime,
            media_bytes=msg.media_bytes,
            media_duration_ms=msg.media_duration_ms,
            file_key=msg.file_key,
            file_provider=msg.file_provider,
            file_name=msg.file_name,
            file_mime=msg.file_mime,
            file_bytes=msg.file_bytes,
            forwarded_from=fwd_label,
            created_at=_utcnow(),
        )
        conv.last_message_at = new.created_at
        db.add(new)
        member = db.get(ConversationMember, (cid, actor.id))
        if member:
            member.last_read_message_id = new.id
        db.flush()
        forwarded.append({"message_id": str(new.id), "conversation_id": str(cid)})
        await _broadcast_message(db, new, conv)
    record_audit(
        db, action="chat.forwarded", actor_user_id=actor.id,
        entity_type="message", entity_id=str(msg.id),
        detail={"targets": [f["conversation_id"] for f in forwarded]},
    )
    db.commit()
    return {"forwarded": forwarded}


@router.post("/conversations/{conversation_id}/read")
async def mark_read(
    conversation_id: uuid.UUID,
    payload: ReadRequest,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    _require_membership(db, conversation_id, actor)
    try:
        mid = uuid.UUID(payload.message_id)
    except ValueError:
        raise HTTPException(status_code=422, detail="شناسهٔ پیام نامعتبر است")
    member = db.get(ConversationMember, (conversation_id, actor.id))
    if member is None:
        raise HTTPException(status_code=403, detail="به این گفتگو دسترسی ندارید")
    member.last_read_message_id = mid
    db.commit()
    await manager.push_to_users(
        _member_ids(db, conversation_id) - {actor.id},
        {"type": "read", "conversation_id": str(conversation_id), "user_id": str(actor.id), "message_id": payload.message_id},
    )
    return {"ok": True}


# ---------------------------------------------------------------------------
# فهرست مخاطبین، جست‌وجو، حضور
# ---------------------------------------------------------------------------
# فاز ۱۲۶ — ایزولاسیون نقش‌محور چت
# دایرهٔ دید کاربران در فهرست/جست‌وجوی چت بر پایهٔ نقش و سازمان بازیگر:
# - SYSTEM_ADMIN: همهٔ حساب‌های فعال؛
# - متقاضی: فقط حساب‌های ستادی (متقاضیان دیگر را نمی‌بیند)؛
# - ستاد سازمانی: هم‌سازمانی‌ها + حساب‌های مرکزیِ بدون سازمان؛
# - ستاد بدون سازمان: فقط حساب‌های مرکزیِ بدون سازمان.
STAFF_ROLE_CODES = frozenset({
    "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR",
    "DPO", "ORG_OFFICER", "FINANCE_OFFICER",
})


def _visible_users_condition(actor: User):
    """شرط SQL «کاربرانی که بازیگر مجاز به دیدنشان است» برای فهرست/جست‌وجو."""
    roles = {r.code for r in actor.roles}
    if "SYSTEM_ADMIN" in roles:
        return true()
    if roles == {"APPLICANT"}:
        staff_exists = (
            select(user_roles_table.c.user_id)
            .select_from(user_roles_table.join(Role, Role.code == user_roles_table.c.role_code))
            .where(user_roles_table.c.user_id == User.id, Role.code.in_(STAFF_ROLE_CODES))
            .exists()
        )
        return staff_exists
    if actor.organization_id is not None:
        return or_(User.organization_id == actor.organization_id, User.organization_id.is_(None))
    return User.organization_id.is_(None)


@router.get("/directory")
def chat_directory(
    search: str = "",
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """فهرست حساب‌های فعال برای شروع گفتگو/دعوت (بدون اطلاعات تماس خصوصی)."""
    q = select(User).where(User.status == UserStatus.ACTIVE, User.id != actor.id,
                           _visible_users_condition(actor))
    if search.strip():
        like = f"%{search.strip()}%"
        q = q.where(or_(User.username.ilike(like), User.display_name.ilike(like)))
    rows = db.scalars(q.order_by(User.display_name).limit(50)).all()
    online = manager.online_ids()
    return {
        "items": [
            {
                "id": str(u.id),
                "username": u.username,
                "display_name": u.display_name,
                "roles": sorted(r.code for r in u.roles),
                "online": u.id in online,
                "last_seen_at": u.last_seen_at.isoformat() if u.last_seen_at else None,
            }
            for u in rows
        ]
    }


@router.get("/search")
def search_chat(
    q: str = "",
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """جست‌وجوی هم‌زمان: کاربران، عنوان گفتگوها و متن پیام‌های گفتگوهای من."""
    term = (q or "").strip()
    if len(term) < 2:
        return {"users": [], "conversations": [], "messages": []}
    like = f"%{term}%"

    my_conv_ids = (
        select(ConversationMember.conversation_id).where(ConversationMember.user_id == actor.id)
    )
    users = db.scalars(
        select(User).where(
            User.status == UserStatus.ACTIVE,
            User.id != actor.id,
            _visible_users_condition(actor),
            or_(User.username.ilike(like), User.display_name.ilike(like)),
        ).limit(10)
    ).all()
    convs = db.scalars(
        select(Conversation).where(
            Conversation.id.in_(my_conv_ids),
            or_(Conversation.title.ilike(like), Conversation.description.ilike(like)),
        ).limit(10)
    ).all()
    msgs = db.scalars(
        select(Message).where(
            Message.conversation_id.in_(my_conv_ids),
            Message.is_deleted.is_(False),
            or_(Message.body.ilike(like), Message.file_name.ilike(like)),
        ).order_by(Message.created_at.desc()).limit(30)
    ).all()
    uinfo = _load_uinfo(db, {m.sender_id for m in msgs if m.sender_id})
    conv_titles = {c.id: c.title for c in db.scalars(select(Conversation).where(Conversation.id.in_(my_conv_ids))).all()}
    return {
        "users": [
            {"id": str(u.id), "username": u.username, "display_name": u.display_name,
             "roles": sorted(r.code for r in u.roles),
             "online": u.id in manager.online_ids()}
            for u in users
        ],
        "conversations": [
            {"id": str(c.id), "kind": c.kind, "title": c.title or "گفتگو"} for c in convs
        ],
        "messages": [
            {"id": str(m.id), "conversation_id": str(m.conversation_id),
             "conversation_title": conv_titles.get(m.conversation_id) or "گفتگو",
             "kind": m.kind, "body": m.body, "file_name": m.file_name,
             "sender_name": uinfo[m.sender_id].display_name if m.sender_id in uinfo else None,
             "created_at": m.created_at.isoformat()}
            for m in msgs
        ],
    }


@router.get("/summary")
def chat_summary(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """فاز ۱۲۶ — داشبورد چت بر پایهٔ نقش: هر کس فقط آمار دایرهٔ خودش را می‌بیند.

    - ``me`` برای همهٔ کاربران (گفتگوها و نخوانده‌های خود شخص)؛
    - ``org`` فقط ORG_MANAGER دارای سازمان: آمار تجمیعی اعضای سازمانش؛
    - ``system`` فقط SYSTEM_ADMIN: آمار کل سامانه؛
    - محتوای پیام‌ها در هیچ سطحی برگردانده نمی‌شود — فقط شمارش تجمیعی.
    """
    now = datetime.now(timezone.utc)
    roles = {r.code for r in actor.roles}

    # ── آمارهٔ شخصی ──
    my_rows = db.execute(
        select(ConversationMember.conversation_id, ConversationMember.last_read_message_id)
        .where(ConversationMember.user_id == actor.id)
    ).all()
    my_convs = [c for c, _lr in my_rows]
    my_last_read = dict(my_rows)
    messages_sent = db.scalar(
        select(func.count(Message.id)).where(
            Message.sender_id == actor.id, Message.is_deleted.is_(False))
    ) or 0
    unread_total = 0
    unread_convs = 0
    if my_convs:
        read_ids = [v for v in my_last_read.values() if v]
        read_at = dict(db.execute(
            select(Message.id, Message.created_at).where(Message.id.in_(read_ids))
        ).all()) if read_ids else {}
        seen: dict[uuid.UUID, bool] = {}
        for conv_id, last_read_id in my_rows:
            cut = read_at.get(last_read_id) if last_read_id else None
            q = select(func.count(Message.id)).where(
                Message.conversation_id == conv_id,
                Message.is_deleted.is_(False),
                or_(Message.sender_id.is_(None), Message.sender_id != actor.id),
            )
            if cut is not None:
                q = q.where(Message.created_at > cut)
            n = db.scalar(q) or 0
            if n:
                unread_total += n
                seen[conv_id] = True
        unread_convs = len(seen)
    me = {
        "conversations": len(my_convs),
        "messages_sent": messages_sent,
        "unread_total": unread_total,
        "unread_conversations": unread_convs,
    }

    # ── آمار سازمانی (فقط مدیر سازمانِ دارای سازمان) ──
    org = None
    if "ORG_MANAGER" in roles and actor.organization_id is not None:
        online = manager.online_ids()
        day_ago = now - timedelta(hours=24)
        week_ago = now - timedelta(days=7)
        org_ids = db.scalars(select(User.id).where(
            User.organization_id == actor.organization_id, User.status == UserStatus.ACTIVE
        )).all()
        msgs_24h = db.scalar(
            select(func.count(Message.id))
            .join(User, User.id == Message.sender_id)
            .where(User.organization_id == actor.organization_id,
                   Message.is_deleted.is_(False), Message.created_at >= day_ago)
        ) or 0
        active_convs = 0
        if org_ids:
            active_convs = db.scalar(
                select(func.count(func.distinct(ConversationMember.conversation_id)))
                .select_from(Conversation)
                .join(ConversationMember, ConversationMember.conversation_id == Conversation.id)
                .where(ConversationMember.user_id.in_(org_ids),
                       Conversation.last_message_at >= week_ago)
            ) or 0
        org = {
            "organization_id": str(actor.organization_id),
            "members_active": len(org_ids),
            "members_online": len([i for i in org_ids if i in online]),
            "messages_24h": msgs_24h,
            "conversations_active_7d": active_convs,
        }

    # ── آمار کل سامانه (فقط مدیر سامانه) ──
    system = None
    if "SYSTEM_ADMIN" in roles:
        online = manager.online_ids()
        day_ago = now - timedelta(hours=24)
        system = {
            "users_active": db.scalar(
                select(func.count(User.id)).where(User.status == UserStatus.ACTIVE)) or 0,
            "online_now": len(online),
            "messages_24h": db.scalar(select(func.count(Message.id)).where(
                Message.is_deleted.is_(False), Message.created_at >= day_ago)) or 0,
            "conversations_total": db.scalar(select(func.count(Conversation.id))) or 0,
        }

    return {"me": me, "org": org, "system": system, "generated_at": now.isoformat()}


@router.get("/presence")
def chat_presence(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """حضور آنلاین: شناسهٔ کاربران متصل (در-فرایند) + آخرین بازدید همهٔ فعال‌ها."""
    online = manager.online_ids()
    rows = db.scalars(select(User).where(User.status == UserStatus.ACTIVE)).all()
    return {
        "online": [str(u.id) for u in rows if u.id in online],
        "users": [
            {"id": str(u.id), "last_seen_at": u.last_seen_at.isoformat() if u.last_seen_at else None}
            for u in rows
        ],
    }


# ---------------------------------------------------------------------------
# WebSocket زنده‌رسانی — ws://…/api/v2/chat/ws?token=<access_token>
# پیام‌های کلاینت: {"type":"typing","conversation_id":…} |
#   {"type":"call-signal","conversation_id":…,"event":"offer|answer|ice|join|leave|hangup|decline",
#    "media":"audio|video","to":<اختیاری>,"payload":{…}}
# پیام‌های سرور:  message / read / typing / conversation-updated /
#   message-updated / call-signal / pong
# ---------------------------------------------------------------------------
def _ws_user(ws: WebSocket, db: Session) -> User | None:
    token = ws.query_params.get("token") or ""
    try:
        payload = decode_access_token(token)
    except Exception:
        return None
    try:
        user = db.get(User, uuid.UUID(payload["sub"]))
    except Exception:
        return None
    if user is None or user.status != UserStatus.ACTIVE:
        return None
    if payload.get("ver") != user.auth_version:
        return None
    return user


def _fmt_duration(sec: int) -> str:
    m, s = divmod(max(0, int(sec)), 60)
    return f"{m:02d}:{s:02d}"


@router.get("/users/{user_id}/avatar")
def get_user_avatar(
    user_id: uuid.UUID,
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> Response:
    """فاز ۱۱۰ — سرو تصویر پروفایل برای کاربران واردشده (بیرون از گیت منوی کاربران)."""
    user = db.get(User, user_id)
    if user is None or not user.avatar_key:
        raise HTTPException(status_code=404, detail="تصویر پروفایلی ثبت نشده است")
    settings = get_settings()
    try:
        if user.avatar_provider == "s3":
            data = objstore.open_bytes(settings.upload_dir, "s3", user.avatar_key, settings)
            return Response(
                content=data, media_type=user.avatar_mime or "image/jpeg",
                headers={"Cache-Control": "private, max-age=300"},
            )
        return FileResponse(
            fs.storage_path(settings.upload_dir, user.avatar_key),
            media_type=user.avatar_mime or "image/jpeg",
            headers={"Cache-Control": "private, max-age=300"},
        )
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="تصویر پروفایل یافت نشد")


def _presence_targets(db: Session, user_id: uuid.UUID) -> set[uuid.UUID]:
    """فاز ۱۱۰ — اعضای همهٔ گفتگوهای کاربر (اهداف رویداد حضور)."""
    cids = set(db.scalars(
        select(ConversationMember.conversation_id).where(
            ConversationMember.user_id == user_id
        )
    ).all())
    out: set[uuid.UUID] = set()
    for cid in cids:
        out |= _member_ids(db, cid)
    return out


@router.websocket("/ws")
async def chat_ws(ws: WebSocket) -> None:
    db = SessionLocal()
    user = None
    try:
        user = _ws_user(ws, db)
        if user is None:
            await ws.close(code=4401)
            return
        # فاز ۱۰۷ — حضور: ثبت زمان آخرین بازدید در اتصال
        user.last_seen_at = _utcnow()
        db.commit()
        # فقط اعضای گفتگوهای موجود را ثبت می‌کنیم؛ هر اتصال شنوندهٔ خودش است
        await manager.connect(user.id, ws)
        # فاز ۱۱۰ — اعلام آنلاین شدن به اعضای گفتگوهای من
        try:
            await manager.push_to_users(
                _presence_targets(db, user.id) - {user.id},
                {"type": "presence", "user_id": str(user.id), "online": True},
            )
        except Exception:
            pass
        try:
            while True:
                raw = await ws.receive_text()
                try:
                    data = json.loads(raw)
                except ValueError:
                    continue
                mtype = data.get("type")
                if mtype == "typing":
                    try:
                        cid = uuid.UUID(str(data.get("conversation_id")))
                    except ValueError:
                        continue
                    member = db.get(ConversationMember, (cid, user.id))
                    if member is None:
                        continue
                    await manager.push_to_users(
                        _member_ids(db, cid) - {user.id},
                        {"type": "typing", "conversation_id": str(cid),
                         "user_id": str(user.id), "display_name": user.display_name},
                    )
                elif mtype == "call-signal":
                    # فاز ۱۰۷ — سیگنالینگ WebRTC: رلهٔ offer/answer/ice/join/leave/hangup
                    try:
                        cid = uuid.UUID(str(data.get("conversation_id")))
                    except ValueError:
                        continue
                    member = db.get(ConversationMember, (cid, user.id))
                    if member is None:
                        continue
                    conv = db.get(Conversation, cid)
                    if conv is None:
                        continue
                    event = str(data.get("event") or "")
                    if event not in ("offer", "answer", "ice", "join", "leave", "hangup", "decline"):
                        continue
                    targets = _member_ids(db, cid) - {user.id}
                    to_raw = data.get("to")
                    if to_raw:
                        try:
                            targets &= {uuid.UUID(str(to_raw))}
                        except ValueError:
                            continue
                    await manager.push_to_users(targets, {
                        "type": "call-signal",
                        "conversation_id": str(cid),
                        "event": event,
                        "media": data.get("media") or "audio",
                        "from_user_id": str(user.id),
                        "from_name": user.display_name,
                        "payload": data.get("payload") or {},
                    })
                    if event == "hangup":
                        # پیام سیستمی تاریخچهٔ تماس (مدت از کلاینت آغازگر)
                        payload_data = data.get("payload") or {}
                        media_label = "تصویری" if (data.get("media") or "audio") == "video" else "صوتی"
                        dur = _fmt_duration(int(payload_data.get("duration_sec") or 0))
                        sys_msg = Message(
                            conversation_id=cid, kind=MessageKind.SYSTEM, created_at=_utcnow(),
                            body=f"تماس {media_label} پایان یافت — مدت {dur}",
                        )
                        conv.last_message_at = sys_msg.created_at
                        db.add(sys_msg)
                        db.commit()
                        uinfo = _load_uinfo(db, _member_ids(db, cid))
                        await manager.push_to_users(_member_ids(db, cid), {
                            "type": "message",
                            "conversation_id": str(cid),
                            "message": _serialize_message(sys_msg, uinfo),
                        })
                elif mtype == "ping":
                    await ws.send_text(json.dumps({"type": "pong"}))
        except WebSocketDisconnect:
            pass
        finally:
            await manager.disconnect(user.id, ws)
            # فاز ۱۱۰ — اعلام آفلاین شدن به اعضای گفتگوهای من
            user.last_seen_at = _utcnow()
            db.commit()
            try:
                await manager.push_to_users(
                    _presence_targets(db, user.id) - {user.id},
                    {"type": "presence", "user_id": str(user.id), "online": False},
                )
            except Exception:
                pass
    except Exception:
        try:
            await ws.close()
        except Exception:
            pass
    finally:
        if user is not None:
            try:
                user.last_seen_at = _utcnow()
                db.commit()
            except Exception:
                db.rollback()
        db.close()


# ---------------------------------------------------------------------------
# فاز ۱۱۶ — جلسات گفتگوی آنلاین زمان‌بندی‌شده (چت مشاوره)
# ---------------------------------------------------------------------------

CHAT_SESSION_WINDOW_HOURS = 2  # هر درخواست در زمان رزرو فعال و تا ۲ ساعت معتبر است


@router.get("/online-sessions")
def my_online_sessions(
    db: Session = Depends(get_db),
    actor: User = Depends(get_current_user),
) -> dict:
    """جلسات چت آنلاین من: نوبت‌های رزروشده با نوع «چت آنلاین» پرونده‌های من.

    مشاور: نوبت‌های چت پرونده‌های خودش؛ متقاضی: نوبت‌های چت پرونده‌های خودش.
    پنجرهٔ فعال‌سازی: از زمان رزرو (scheduled_at) تا ۲ ساعت بعد؛ خارج از پنجره
    گفتگو فقط به‌صورت «در انتظار»/«پایان‌یافته» نمایش داده می‌شود.
    """
    from app.models.appointment import Appointment
    from app.models.case import Case
    from app.models.people import Applicant, Counselor
    from datetime import timedelta

    roles = {rc.code for rc in actor.roles}
    now = datetime.now(timezone.utc)
    is_counselor = "COUNSELOR" in roles and not (roles & {"ORG_MANAGER", "SYSTEM_ADMIN", "RECEPTION"})
    my_counselor_id = None
    my_applicant_id = None
    if is_counselor:
        c = db.scalar(select(Counselor).where(Counselor.user_id == actor.id))
        if c is not None:
            my_counselor_id = c.id
    if "APPLICANT" in roles:
        a = db.scalar(select(Applicant).where(Applicant.user_id == actor.id))
        if a is not None:
            my_applicant_id = a.id

    rows = []
    if my_counselor_id is not None or my_applicant_id is not None:
        conds = []
        if my_counselor_id is not None:
            conds.append(Appointment.counselor_id == my_counselor_id)
        if my_applicant_id is not None:
            conds.append(Case.applicant_id == my_applicant_id)
        q = (
            select(Appointment, Case)
            .join(Case, Appointment.case_id == Case.id)
            .where(
                or_(*conds),
                # فاز ۱۳۸ اصلاح — «جلسهٔ چت آنلاین» یعنی نوبت با session_type='online'
                # (دامنهٔ session_type: in_person/phone/online). مقدار 'chat' هرگز ثبت
                # نمی‌شود و Case هم فیلد session_type ندارد → AttributeError و 500.
                Appointment.session_type == "online",
            )
            .order_by(Appointment.scheduled_at.desc())
            .limit(50)
        )
        rows = db.execute(q).all()

    items = []
    seen_convs = set()
    for ap, case in rows:
        # طرف مقابل گفتگو
        partner_user_id = None
        partner_name = None
        if my_counselor_id is not None:
            applicant = db.get(Applicant, case.applicant_id) if case.applicant_id else None
            partner_user_id = applicant.user_id if applicant else None
            partner_name = f"{applicant.first_name} {applicant.last_name}".strip() if applicant else "مراجع"
        else:
            ap_c = db.get(Counselor, ap.counselor_id) if ap.counselor_id else None
            partner_user_id = ap_c.user_id if ap_c else None
            # فاز ۱۳۸ اصلاح — مدل Counselor فیلد full_name ندارد (first/last_name)
            partner_name = f"{ap_c.first_name} {ap_c.last_name}".strip() if ap_c else "مشاور"

        scheduled_at = ap.scheduled_at
        if scheduled_at.tzinfo is None:
            scheduled_at = scheduled_at.replace(tzinfo=timezone.utc)
        opens_at = scheduled_at
        closes_at = scheduled_at + timedelta(hours=CHAT_SESSION_WINDOW_HOURS)
        state = "upcoming" if now < opens_at else ("ended" if now >= closes_at else "active")

        # get-or-create گفتگوی دو نفره با طرف مقابل (مشابه start_conversation)
        conversation_id = None
        if partner_user_id and partner_user_id != actor.id and state != "ended":
            peer = db.get(User, partner_user_id)
            if peer is not None:
                convs = db.scalars(
                    select(Conversation).where(
                        Conversation.kind == ConversationKind.DM,
                        Conversation.id.in_(
                            select(ConversationMember.conversation_id).where(
                                ConversationMember.user_id == actor.id
                            )
                        ),
                    )
                ).all()
                for cv in convs:
                    if cv.id in seen_convs:
                        continue
                    others = [m.user_id for m in cv.members if m.user_id != actor.id]
                    if others == [peer.id]:
                        conversation_id = str(cv.id)
                        seen_convs.add(cv.id)
                        break
                if conversation_id is None:
                    cv = Conversation(
                        kind=ConversationKind.DM, created_by_id=actor.id,
                        title=f"جلسهٔ گفتگوی آنلاین — پروندهٔ {case.case_number}",
                    )
                    db.add(cv)
                    db.flush()
                    db.add(ConversationMember(conversation_id=cv.id, user_id=actor.id))
                    db.add(ConversationMember(conversation_id=cv.id, user_id=peer.id))
                    db.add(Message(
                        conversation_id=cv.id, kind=MessageKind.SYSTEM,
                        body=(f"جلسهٔ گفتگوی آنلاین پروندهٔ {case.case_number} — "
                              f"زمان شروع: {scheduled_at.strftime('%Y-%m-%d %H:%M')} "
                              f"(اعتبار ۲ ساعت)"),
                    ))
                    conversation_id = str(cv.id)
                    seen_convs.add(cv.id)

        items.append({
            "appointment_id": str(ap.id),
            "case_id": str(case.id),
            "case_number": case.case_number,
            "partner_name": partner_name,
            "partner_id": str(partner_user_id) if partner_user_id else None,
            "scheduled_at": scheduled_at.isoformat(),
            "opens_at": opens_at.isoformat(),
            "closes_at": closes_at.isoformat(),
            "state": state,
            "conversation_id": conversation_id,
        })

    # اگر گفتگوی تازه‌ای ساخته شد کامیت لازم است
    db.commit()
    return {"items": items, "window_hours": CHAT_SESSION_WINDOW_HOURS, "now": now.isoformat()}
