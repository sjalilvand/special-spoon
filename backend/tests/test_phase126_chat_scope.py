"""فاز ۱۲۶ — ایزولاسیون نقش‌محور چت.

هر کس فقط گزارش/داشبورد/اطلاعات متناسب با دایرهٔ خودش را می‌بیند:
- متقاضی: فقط حساب‌های ستادی در دایرهٔ گفتگو (نه متقاضیان دیگر)؛
- ستاد سازمانی: هم‌سازمانی‌ها + حساب‌های مرکزی بدون سازمان؛
- SYSTEM_ADMIN: همه؛ داشبورد /chat/summary بر پایهٔ نقش (me/org/system).
"""
import uuid

import pytest

from conftest import PASSWORD, _mk_user, bearer, login
from test_phase125_behavior import API

from app.db.session import SessionLocal
from app.models.chat import Conversation, ConversationMember, Message
from app.models.org_contract import Organization
from app.models.user import User, UserStatus


@pytest.fixture(scope="module")
def chat_env(env):
    """env (سشن) کاربران پایه (t_admin/t_appa/…) را می‌سازد؛ سپس دادهٔ اختصاصی فاز ۱۲۶."""
    db = SessionLocal()
    suffix = uuid.uuid4().hex[:6]
    org_a = Organization(name=f"آزمون چت الف {suffix}", slug=f"chat-a-{suffix}")
    org_b = Organization(name=f"آزمون چت ب {suffix}", slug=f"chat-b-{suffix}")
    db.add_all([org_a, org_b])
    db.flush()
    mga = _mk_user(db, f"t126_mga_{suffix}", ["ORG_MANAGER"])
    ca = _mk_user(db, f"t126_ca_{suffix}", ["COUNSELOR"])
    cb = _mk_user(db, f"t126_cb_{suffix}", ["COUNSELOR"])
    mga.organization_id = org_a.id
    ca.organization_id = org_a.id
    cb.organization_id = org_b.id
    dpo = _mk_user(db, f"t126_dpo_{suffix}", ["DPO"])  # ستاد مرکزی بدون سازمان
    appb = _mk_user(db, f"t126_appb_{suffix}", ["APPLICANT"])
    # یک گفتگوی تازه میان مدیر و مشاورِ سازمان الف (مبنای آمار org)
    conv = Conversation(kind="dm", created_by_id=mga.id, last_message_at=__import__("datetime").datetime.utcnow())
    db.add(conv)
    db.flush()
    db.add_all([
        ConversationMember(conversation_id=conv.id, user_id=mga.id),
        ConversationMember(conversation_id=conv.id, user_id=ca.id),
        Message(conversation_id=conv.id, sender_id=ca.id, kind="text",
                body="پیام آزمون ایزولاسیون چت"),
    ])
    db.commit()
    data = {"org_a": org_a, "org_b": org_b, "mga": mga, "ca": ca, "cb": cb,
            "dpo": dpo, "appb": appb, "conv": conv, "suffix": suffix}
    yield data
    db.close()


def _hdr(client, username):
    return bearer(login(client, username))


def test_applicant_sees_only_staff(client, chat_env):
    """متقاضی در دایرهٔ چت فقط ستاد را می‌بیند؛ متقاضی دیگر پنهان است."""
    h = _hdr(client, "t_appa")
    items = client.get(f"{API}/chat/directory", headers=h).json()["items"]
    names = {u["username"] for u in items}
    assert f"t126_appb_{chat_env['suffix']}" not in names
    assert f"t126_ca_{chat_env['suffix']}" in names      # ستاد سازمانی دیده می‌شود
    assert "t_counsa" in names and "t_manager" in names  # ستاد مرکزی
    # جست‌وجو هم همان قاعده را دارد
    res = client.get(f"{API}/chat/search", params={"q": f"t126_appb_{chat_env['suffix'][:12]}"},
                     headers=h).json()
    assert all(f"t126_appb_" not in (u["username"] or "") for u in res["users"])


def test_org_staff_scope(client, chat_env):
    """مشاور سازمان الف: هم‌تیمی و ستاد مرکزی را می‌بیند، مشاور سازمان ب را نه."""
    h = _hdr(client, f"t126_ca_{chat_env['suffix']}")
    names = {u["username"] for u in
             client.get(f"{API}/chat/directory", headers=h).json()["items"]}
    assert f"t126_mga_{chat_env['suffix']}" in names   # هم‌سازمانی
    assert f"t126_dpo_{chat_env['suffix']}" in names   # ستاد مرکزی بدون سازمان
    assert f"t126_cb_{chat_env['suffix']}" not in names  # سازمان دیگر
    res = client.get(f"{API}/chat/search", params={"q": f"t126_cb_{chat_env['suffix'][:10]}"},
                     headers=h).json()
    assert res["users"] == []


def test_admin_sees_everyone(client, chat_env):
    h = _hdr(client, "t_admin")
    names = {u["username"] for u in
             client.get(f"{API}/chat/directory", headers=h).json()["items"]}
    assert {f"t126_mga_{chat_env['suffix']}", f"t126_cb_{chat_env['suffix']}",
            f"t126_appb_{chat_env['suffix']}"} <= names


def test_summary_role_scoped(client, chat_env):
    # ادمین: بلوک system + me
    d = client.get(f"{API}/chat/summary", headers=_hdr(client, "t_admin")).json()
    assert d["org"] is None and d["system"]["users_active"] >= 1
    assert {"conversations", "messages_sent", "unread_total", "unread_conversations"} <= set(d["me"])
    # مدیر سازمان الف: بلوک org مخصوص سازمان خودش
    d = client.get(f"{API}/chat/summary", headers=_hdr(client, f"t126_mga_{chat_env['suffix']}")).json()
    assert d["system"] is None
    assert d["org"]["organization_id"] == str(chat_env["org_a"].id)
    assert d["org"]["members_active"] >= 2
    assert d["org"]["messages_24h"] >= 1 and d["org"]["conversations_active_7d"] >= 1
    # مشاور عادی: فقط آمار شخصی
    d = client.get(f"{API}/chat/summary", headers=_hdr(client, f"t126_ca_{chat_env['suffix']}")).json()
    assert d["org"] is None and d["system"] is None
    assert d["me"]["conversations"] >= 1
    # متقاضی: فقط شخصی
    d = client.get(f"{API}/chat/summary", headers=_hdr(client, "t_appa")).json()
    assert d["org"] is None and d["system"] is None


def test_summary_has_no_message_content(client, chat_env):
    """داشبورد فقط شمارش است — هیچ متن/محتوای پیام برگردانده نمی‌شود."""
    raw = client.get(f"{API}/chat/summary", headers=_hdr(client, "t_admin")).text
    assert "پیام آزمون ایزولاسیون چت" not in raw
    assert "body" not in raw


def test_disabled_user_never_in_directory(client, chat_env):
    db = SessionLocal()
    dis = _mk_user(db, f"t126_off_{chat_env['suffix']}", ["COUNSELOR"])
    dis.status = UserStatus.DISABLED
    db.commit()
    h = _hdr(client, "t_admin")
    names = {u["username"] for u in
             client.get(f"{API}/chat/directory", headers=h).json()["items"]}
    assert dis.username not in names
