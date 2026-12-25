"""
Sevgi Shahri o'yin API'si (/api/game/...).

Kirish: o'yin Telegram Mini App sifatida ochiladi, imzolangan initData yuboradi, server uni
tekshirib o'yin tokeni (scope=game) beradi. Faqat botda ro'yxatdan o'tgan foydalanuvchilar.
O'yin tokeni messenjer API'siga kirita olmaydi (auth.verify_token uni rad etadi).
"""

import asyncio
import contextvars
import json
import os
import secrets
import time
from typing import Any, Callable, Dict, Optional

from fastapi import APIRouter, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

import game_parol
import game_lift
from auth import create_game_token, create_room_ticket, verify_game_token, verify_room_ticket, verify_telegram_init_data, verify_token
from config import config
from database import db, AvatarTaken
from game_avatar import AvatarError, avatar_signature, validate_avatar, with_defaults

router = APIRouter(prefix="/api/game", tags=["game"])


class SessionRequest(BaseModel):
    init_data: str


class AvatarRequest(BaseModel):
    avatar: Dict[str, Any]


# Xona paroli bilan olingan token qaysi xonaga tegishli (so'rov davomida). None — Telegram orqali kirgan
_token_room: contextvars.ContextVar[Optional[str]] = contextvars.ContextVar("token_room", default=None)


def room_alive(r) -> bool:
    if not r or r["status"] == "closed":
        return False
    qoldi = r["qoldi"]
    return qoldi is None or qoldi > 0


def check_token_room(room_id: Optional[str]):
    """Parol bilan olingan token boshqa xonada ishlamaydi"""
    tr = _token_room.get()
    if tr and room_id and room_id != tr:
        raise HTTPException(status_code=403, detail="Bu xonaga kira olmaysiz")


async def token_owner(token: str) -> Optional[dict]:
    """Token egasi yoki None. Xona seansi bo'lsa: bekor qilinmagan va xona hali ochiq bo'lishi shart"""
    p = verify_game_token(token)
    if not p:
        return None
    if p.get("sid"):
        s = await db.get_game_session(p["sid"])
        if not s or s["revoked"] or s["chat_id"] != p["chat_id"] or s["room_id"] != p.get("room"):
            return None
        if not room_alive(await db.get_room(s["room_id"])):
            return None
    return p


async def game_user(authorization: Optional[str] = Header(None)) -> int:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token yo'q")
    p = await token_owner(authorization[7:])
    if not p:
        raise HTTPException(status_code=401, detail="Token yaroqsiz yoki muddati o'tgan")
    _token_room.set(p.get("room"))
    return p["chat_id"]


CLOTH_FIELDS = ("top", "bottom", "bottomType", "shoes", "glasses", "watch", "bag", "doppi", "romol", "outer", "outerColor", "topStyle", "bottomStyle", "shoeStyle", "obraz")


def _avatar_out(row):
    if not row or row["avatar_json"] is None:
        return None
    a = row["avatar_json"]
    return with_defaults(json.loads(a) if isinstance(a, str) else a)


@router.post("/session")
async def session(data: SessionRequest):
    tg_user = verify_telegram_init_data(data.init_data, config.BOT_TOKEN)
    if not tg_user:
        raise HTTPException(status_code=401, detail="Telegram orqali tasdiqlab bo'lmadi. O'yinni bot ichidan oching")
    chat_id = tg_user["id"]
    user = await db.get_user(chat_id)
    if not user:
        raise HTTPException(status_code=403, detail="Avval botda ro'yxatdan o'ting (/start)")
    await db.ensure_player(chat_id)
    player = await db.get_player(chat_id)
    return {
        "token": create_game_token(chat_id),
        "chat_id": chat_id,
        "ism": user["ism"],
        "avatar": _avatar_out(player),
    }


@router.get("/me")
async def me(authorization: Optional[str] = Header(None)):
    chat_id = await game_user(authorization)
    user = await db.get_user(chat_id)
    player = await db.get_player(chat_id)
    if not user or not player:
        raise HTTPException(status_code=404, detail="O'yinchi topilmadi")
    return {"chat_id": chat_id, "ism": user["ism"], "avatar": _avatar_out(player), "money": player["money"]}


@router.put("/avatar")
async def put_avatar(data: AvatarRequest, authorization: Optional[str] = Header(None)):
    chat_id = await game_user(authorization)
    try:
        avatar = validate_avatar(data.avatar)
    except AvatarError as e:
        raise HTTPException(status_code=400, detail=str(e))
    # Birinchi saqlashdan keyin kiyim faqat do'konda (pul bilan) almashadi: /api/game/shop/clothes
    old = _avatar_out(await db.get_player(chat_id))
    if old:
        fields = list(CLOTH_FIELDS)
        if old.get("gender") != avatar.get("gender"):
            fields = [f for f in fields if f not in ("bottomType", "romol", "doppi", "topStyle", "bottomStyle", "shoeStyle", "obraz")]  # jins almashganda majburiy moslashuv
        if any(old.get(f) != avatar.get(f) for f in fields):
            raise HTTPException(status_code=402, detail="Kiyimni Navro'z savdo markazidagi do'kondan oling")
    try:
        await db.save_avatar(chat_id, avatar, avatar_signature(avatar))
    except AvatarTaken:
        raise HTTPException(status_code=409, detail="Aynan shu ko'rinish boshqa o'yinchida bor. Biror narsani o'zgartiring")
    return {"ok": True, "avatar": avatar}


# ======================================================================
# BIRGA O'YNASH: taklif → qabul → bitta xona (faqat taklif qilingan 2 kishi)
# ======================================================================

INVITE_TTL = 24 * 3600  # xona, parol va taklif 24 soat amal qiladi
# BotFather /newapp da ochilgan Mini App qisqa nomi. Berilmasa t.me/<bot>/<nom> havolasi umuman
# ishlatilmaydi (aks holda Telegram "Bot application not found" deydi): taklif web_app tugmasi bilan.
GAME_APP_SHORT_NAME = (os.environ.get("GAME_APP_SHORT_NAME") or "").strip()

# main.py ulaydi: messenjer WebSocket'iga xabar yuborish (online bo'lsa)
_messenger_send: Optional[Callable] = None
_bot_username: Optional[str] = None  # getMe'dan (bir marta), qo'lda yozilmaydi
_last_invite_at: Dict[int, float] = {}
_expiry_tasks: Dict[str, asyncio.Task] = {}


def set_messenger_sender(fn: Callable):
    global _messenger_send
    _messenger_send = fn


async def _notify_messenger(chat_id: int, data: dict):
    if _messenger_send:
        try:
            await _messenger_send(chat_id, data)
        except Exception as e:
            print(f"⚠️ messenjerga xabar yuborilmadi: {e}")


async def _get_bot():
    from bot import bot  # kech import: aylanma bog'liqlik bo'lmasin
    return bot


async def bot_username() -> Optional[str]:
    """Bot nomi getMe orqali (keshlanadi). Olib bo'lmasa None: t.me havolasi yasalmaydi"""
    global _bot_username
    if not _bot_username:
        try:
            _bot_username = (await (await _get_bot()).get_me()).username
        except Exception as e:
            print(f"⚠️ bot nomini olib bo'lmadi (getMe): {e}")
            return None
    return _bot_username


def game_web_url(room_id: str) -> Optional[str]:
    """O'yin manzili + ?room=... (web_app tugmasi uchun: BotFather sozlamasiz ham ishlaydi)"""
    base = (config.GAME_URL or "").strip()
    if not base:
        return None
    return f"{base}{'&' if '?' in base else '?'}room={room_id}"


async def game_links(room_id: str) -> dict:
    """{web: o'yin URL'i ?room= bilan, tme: t.me Mini App havolasi yoki None}"""
    tme = None
    if GAME_APP_SHORT_NAME:
        u = await bot_username()
        if u:
            tme = f"https://t.me/{u}/{GAME_APP_SHORT_NAME}?startapp=room_{room_id}"
    return {"web": game_web_url(room_id), "tme": tme}


def _invite_keyboard(links: dict, text: str):
    from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup, WebAppInfo
    rows = []
    if links["web"]:
        # asosiy yo'l: oddiy havola (brauzerda ochiladi, xona paroli so'raladi)
        rows.append([InlineKeyboardButton(text=text, url=links["web"])])
        # zaxira: Telegram ichida (imzolangan initData bilan, parolsiz)
        rows.append([InlineKeyboardButton(text="📲 Telegram ichida ochish", web_app=WebAppInfo(url=links["web"]))])
    if links["tme"]:
        rows.append([InlineKeyboardButton(text="📲 Mini App havolasi", url=links["tme"])])
    return InlineKeyboardMarkup(inline_keyboard=rows) if rows else None


async def _bot_send(chat_id: int, text: str, markup):
    try:
        await (await _get_bot()).send_message(chat_id, text, parse_mode="HTML", reply_markup=markup)
        return True
    except Exception as e:
        print(f"⚠️ bot xabar yubora olmadi ({chat_id}): {e}")
        return False


async def _bot_invite_messages(from_chat: int, to_chat: int, from_name: str, to_name: str, links: dict, parol: str):
    """Ikkala tomonga bir xil havola va bir xil parol"""
    from html import escape
    await _bot_send(
        to_chat,
        f"💌 <b>{escape(from_name)}</b> sizni Sevgi Shahri o'yiniga taklif qilmoqda.\n\nParol: <code>{parol}</code>\nXona 24 soat ochiq.",
        _invite_keyboard(links, "🎮 O'yinga kirish"),
    )
    await _bot_send(
        from_chat,
        f"🏠 Xona tayyor: <b>{escape(to_name)}</b> kutilmoqda.\n\nParol: <code>{parol}</code>\nXona 24 soat ochiq.",
        _invite_keyboard(links, "🎮 Xonaga kirish"),
    )


async def messenger_user(authorization: Optional[str]) -> int:
    """Messenjer tokeni (parol bilan olingan). 401 qaytarilmaydi: messenjer 401 da logout qiladi"""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=403, detail="Token yo'q")
    chat_id = verify_token(authorization[7:])
    if not chat_id:
        raise HTTPException(status_code=403, detail="Token yaroqsiz")
    return chat_id


class InviteRequest(BaseModel):
    to_chat_id: int


class RoomRequest(BaseModel):
    room_id: str


async def _expire_later(room_id: str, inviter: int, invitee: int):
    try:
        await asyncio.sleep(INVITE_TTL)
        if await db.set_invite_status(room_id, "expired"):
            await db.set_room_status(room_id, "closed")
            await hub.send(room_id, inviter, {"t": "expired"})
            await _notify_messenger(invitee, {"type": "game_invite_expired", "room_id": room_id})
    except asyncio.CancelledError:
        pass
    finally:
        _expiry_tasks.pop(room_id, None)


@router.post("/invite")
async def invite(data: InviteRequest, authorization: Optional[str] = Header(None)):
    """Messenjer profilidagi "Birga o'ynash". Taklif qiluvchi darhol o'yinga kiradi (web_url yoki t.me havola)."""
    me = await messenger_user(authorization)
    to = data.to_chat_id
    if to == me:
        raise HTTPException(status_code=400, detail="O'zingizni taklif qila olmaysiz")
    target = await db.get_user(to)
    if not target:
        raise HTTPException(status_code=404, detail="Foydalanuvchi topilmadi")
    if await db.is_blocked(to, me) or await db.is_blocked(me, to):
        raise HTTPException(status_code=403, detail="Bu foydalanuvchini taklif qilib bo'lmaydi")
    now = time.time()
    if now - _last_invite_at.get(me, 0) < 10:
        raise HTTPException(status_code=429, detail="Biroz kuting va qayta urinib ko'ring")
    _last_invite_at[me] = now
    me_user = await db.get_user(me)
    await db.ensure_player(me)
    await db.ensure_player(to)
    room_id = secrets.token_urlsafe(16)  # 128 bit; startapp va URL uchun xavfsiz: A-Za-z0-9_-
    parol = game_parol.yangi_parol()
    for old in await db.create_room_invite(room_id, me, to, INVITE_TTL, await game_parol.hashla(parol)):
        t = _expiry_tasks.pop(old, None)
        if t:
            t.cancel()
        await hub.close_room(old)  # yangi taklif eskisini bekor qiladi
    links = await game_links(room_id)
    from_name = me_user["ism"] if me_user else "Do'stingiz"
    await _notify_messenger(to, {"type": "game_invite", "room_id": room_id, "from_chat": me, "from_ism": from_name, "link": links["tme"], "web_url": links["web"], "parol": parol, "ttl": INVITE_TTL})
    await _bot_invite_messages(me, to, from_name, target["ism"] or "Sherigingiz", links, parol)
    _expiry_tasks[room_id] = asyncio.create_task(_expire_later(room_id, me, to))
    # link: t.me Mini App havolasi (sozlangan bo'lsa), web_url: o'yin manzili ?room= bilan (har doim)
    return {"success": True, "room_id": room_id, "link": links["tme"], "web_url": links["web"], "parol": parol, "ttl": INVITE_TTL}


async def _decline(room_id: str, me: int):
    inv = await db.get_invite(room_id)
    if not inv or inv["to_chat"] != me:
        raise HTTPException(status_code=404, detail="Taklif topilmadi")
    if not await db.set_invite_status(room_id, "declined"):
        return {"success": True, "status": inv["status"]}
    await db.set_room_status(room_id, "closed")
    t = _expiry_tasks.pop(room_id, None)
    if t:
        t.cancel()
    await hub.send(room_id, inv["from_chat"], {"t": "declined"})
    return {"success": True, "status": "declined"}


@router.post("/invite/decline")
async def decline_from_messenger(data: RoomRequest, authorization: Optional[str] = Header(None)):
    return await _decline(data.room_id, await messenger_user(authorization))


@router.post("/room/decline")
async def decline_from_game(data: RoomRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    check_token_room(data.room_id)
    return await _decline(data.room_id, me)


# ---------------------------------------------------------------- brauzerdan kirish: xona paroli
class ParolRequest(BaseModel):
    room_id: str
    parol: str


class IsmRequest(BaseModel):
    ticket: str
    kim: int  # 0 — taklif qilgan, 1 — taklif qilingan


async def _names(r) -> list:
    band = await db.busy_game_names(r["id"])
    out = []
    for i, cid in enumerate((r["player_a"], r["player_b"])):
        u = await db.get_user(cid)
        out.append({"kim": i, "ism": (u["ism"] if u else None) or "O'yinchi", "band": cid in band})
    return out


@router.post("/parol/kirish")
async def parol_kirish(data: ParolRequest, request: Request):
    """1-qadam: parol. To'g'ri bo'lsa ikki ism va ism tanlash uchun chipta qaytadi"""
    room_id = data.room_id[:64]
    keys = [f"ip:{game_parol.mijoz_ip(request)}", f"xona:{room_id}"]
    if not game_parol.urinish(keys):
        raise HTTPException(status_code=429, detail=game_parol.KUTISH_MATN)
    r = await db.get_room(room_id)
    ok = await game_parol.togrimi(game_parol.tozala(data.parol[:64]), r["parol_hash"] if room_alive(r) else None)
    if not ok:
        raise HTTPException(status_code=403, detail=game_parol.XATO_MATN)
    game_parol.urinish_togri(keys)
    return {"ticket": create_room_ticket(room_id), "ismlar": await _names(r)}


@router.post("/parol/ism")
async def parol_ism(data: IsmRequest):
    """2-qadam: "Siz kimsiz?". Bo'sh ism shu qurilmaga biriktiriladi va egasiga botdan xabar boradi"""
    room_id = verify_room_ticket(data.ticket)
    r = await db.get_room(room_id) if room_id else None
    if not room_alive(r):
        raise HTTPException(status_code=403, detail=game_parol.XATO_MATN)
    if data.kim not in (0, 1):
        raise HTTPException(status_code=400, detail="Ismni tanlang")
    chat_id = r["player_b"] if data.kim else r["player_a"]
    user = await db.get_user(chat_id)
    if not user:
        raise HTTPException(status_code=403, detail=game_parol.XATO_MATN)
    sid = secrets.token_urlsafe(12)
    if not await db.create_game_session(sid, room_id, chat_id):
        raise HTTPException(status_code=409, detail=f"{user['ism']} nomi bilan boshqa qurilmadan kirilgan. Bu siz bo'lmasangiz, botdagi \"Bu men emas\" tugmasini bosing")
    await db.ensure_player(chat_id)
    from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
    await _bot_send(chat_id, "🎮 Siz o'yinga kirdingiz.\nBu siz bo'lmasangiz, pastdagi tugmani bosing: o'sha qurilma darhol chiqariladi.",
                    InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="🚫 Bu men emas", callback_data=f"men_emas:{sid}")]]))
    qoldi = int(r["qoldi"]) if r["qoldi"] is not None else INVITE_TTL
    return {
        "token": create_game_token(chat_id, room_id, sid, max(60, qoldi)),
        "chat_id": chat_id,
        "ism": user["ism"],
        "avatar": _avatar_out(await db.get_player(chat_id)),
        "room_id": room_id,
    }


async def men_emas(sid: str, chat_id: int) -> bool:
    """Botdagi "Bu men emas": seans darhol bekor, ulanish uziladi, joy bo'shaydi"""
    room_id = await db.revoke_game_session(sid, chat_id)
    if not room_id:
        return False
    await hub.kick(room_id, chat_id, 4010, sid)
    return True


@router.post("/room/join")
async def join_room(data: RoomRequest, authorization: Optional[str] = Header(None)):
    """O'yin havola (startapp=room_...) bilan ochilganda. Taklif qilingan odam kirsa = qabul."""
    me = await game_user(authorization)
    check_token_room(data.room_id)
    room = await db.get_room(data.room_id)
    if not room or me not in (room["player_a"], room["player_b"]):
        raise HTTPException(status_code=403, detail="Bu xonaga kira olmaysiz")
    inv = await db.get_invite(data.room_id)
    partner_id = room["player_b"] if me == room["player_a"] else room["player_a"]
    role = "inviter" if me == room["player_a"] else "invitee"
    status = room["status"]
    if not room_alive(room):
        raise HTTPException(status_code=410, detail="Taklif muddati o'tgan, rad etilgan yoki xona yopilgan")
    if status == "waiting":
        if not inv or inv["status"] != "pending" or inv["is_expired"]:
            raise HTTPException(status_code=410, detail="Taklif muddati o'tgan yoki bekor qilingan")
        if role == "invitee" and await db.set_invite_status(data.room_id, "accepted"):
            await db.set_room_status(data.room_id, "active")
            status = "active"
            t = _expiry_tasks.pop(data.room_id, None)
            if t:
                t.cancel()
            await hub.send(data.room_id, partner_id, {"t": "accepted"})
    partner_user = await db.get_user(partner_id)
    partner_player = await db.get_player(partner_id)
    expires_in = 0
    if status == "waiting" and inv:
        expires_in = max(0, int(room["qoldi"])) if room["qoldi"] is not None else INVITE_TTL
    return {
        "room_id": data.room_id,
        "role": role,
        "status": status,
        "partner": {"chat_id": partner_id, "ism": partner_user["ism"] if partner_user else "Sherik", "avatar": _avatar_out(partner_player)},
        "expires_in": expires_in,
    }


# ---------------------------------------------------------------- o'yin xonasi WebSocket

MAX_MSG_BYTES = 768
MAX_MSG_PER_SEC = 40  # 15–20 Hz holat + harakatlar uchun zaxira
RELAY_TYPES = {"s", "act"}  # s: holat (pozitsiya, burilish, animatsiya), act: juftlik harakati


class RoomHub:
    """room_id → {chat_id: websocket}. Har xonada faqat 2 a'zo (server get_room bilan tekshiradi)."""

    def __init__(self):
        self.rooms: Dict[str, Dict[int, WebSocket]] = {}
        self.sids: Dict[int, str] = {}  # id(ws) → seans (parol bilan kirgan bo'lsa)

    async def join(self, room_id: str, chat_id: int, ws: WebSocket):
        peers = self.rooms.setdefault(room_id, {})
        old = peers.get(chat_id)
        peers[chat_id] = ws  # qayta ulanish: eski ulanish almashtiriladi
        if old is not None:
            try:
                await old.close(code=4009)
            except Exception:
                pass
        for other, ows in list(peers.items()):
            if other != chat_id:
                await self._safe(ows, {"t": "presence", "online": True})
                await self._safe(ws, {"t": "presence", "online": True})

    async def leave(self, room_id: str, chat_id: int, ws: WebSocket):
        peers = self.rooms.get(room_id, {})
        if peers.get(chat_id) is ws:
            del peers[chat_id]
            for ows in peers.values():
                await self._safe(ows, {"t": "presence", "online": False})
        if not peers:
            self.rooms.pop(room_id, None)

    async def kick(self, room_id: str, chat_id: int, code: int, sid: Optional[str] = None):
        """Ulanishni uzish. sid berilsa, faqat o'sha seans ulanishi (Telegram orqali kirgani qoladi)"""
        ws = self.rooms.get(room_id, {}).get(chat_id)
        if ws is None or (sid and self.sids.get(id(ws)) != sid):
            return
        await self.leave(room_id, chat_id, ws)  # sherik darhol "chiqdi" deb biladi
        try:
            await ws.close(code=code)
        except Exception:
            pass

    async def close_room(self, room_id: str):
        for chat_id in list(self.rooms.get(room_id, {})):
            await self.kick(room_id, chat_id, 4003)

    async def send(self, room_id: str, chat_id: int, data: dict):
        ws = self.rooms.get(room_id, {}).get(chat_id)
        if ws is not None:
            await self._safe(ws, data)

    async def relay(self, room_id: str, sender: int, text: str):
        for other, ows in list(self.rooms.get(room_id, {}).items()):
            if other != sender:
                try:
                    await ows.send_text(text)
                except Exception:
                    pass

    @staticmethod
    async def _safe(ws: WebSocket, data: dict):
        try:
            await ws.send_json(data)
        except Exception:
            pass


hub = RoomHub()


@router.websocket("/ws")
async def game_ws(ws: WebSocket, token: str = "", room: str = ""):
    # yangi klient tokenni subprotokolda yuboradi: manzil (va server logi) da token ko'rinmaydi
    proto = [x.strip() for x in ws.headers.get("sec-websocket-protocol", "").split(",")]
    sub = "sevgi" if proto[0] == "sevgi" and len(proto) == 2 else None
    p = await token_owner(proto[1] if sub else token)
    if not p:
        await ws.close(code=4001)
        return
    chat_id, sid = p["chat_id"], p.get("sid")
    r = await db.get_room(room) if room else None
    if not room_alive(r) or chat_id not in (r["player_a"], r["player_b"]) or (sid and p["room"] != room):
        await ws.close(code=4003)  # begona kira olmaydi
        return
    tugash = None if r["qoldi"] is None else time.monotonic() + r["qoldi"]
    await ws.accept(subprotocol=sub)
    if sid:
        hub.sids[id(ws)] = sid
    await hub.join(room, chat_id, ws)
    for snapshot in game_lift.snapshots(room):
        await hub.send(room, chat_id, snapshot)
    # tekshiruv bilan qo'shilish orasida seans bekor qilingan yoki xona yopilgan bo'lishi mumkin
    if (sid and not await token_owner(proto[1] if sub else token)) or not room_alive(await db.get_room(room)):
        await hub.kick(room, chat_id, 4010 if sid else 4003)
    window_start = time.monotonic()
    count = 0
    try:
        while True:
            text = await ws.receive_text()
            if len(text) > MAX_MSG_BYTES:
                continue
            now = time.monotonic()
            if tugash and now > tugash:
                await ws.close(code=4003)  # xona 24 soatdan keyin yopiladi
                break
            if hub.rooms.get(room, {}).get(chat_id) is not ws:
                break  # bekor qilingan yoki almashtirilgan ulanish: xabari sherikka o'tmaydi
            if now - window_start >= 1:
                window_start, count = now, 0
            count += 1
            if count > MAX_MSG_PER_SEC:
                continue
            try:
                msg = json.loads(text)
            except ValueError:
                continue
            t = msg.get("t") if isinstance(msg, dict) else None
            if t == "ping":
                await ws.send_json({"t": "pong"})
            elif t == "lift":
                event = game_lift.command(room, chat_id, msg)
                if event:
                    for peer in list(hub.rooms.get(room, {})):
                        await hub.send(room, peer, event)
            elif isinstance(t, str) and t in RELAY_TYPES:
                if t == "s":
                    game_lift.position(room, chat_id, msg.get("p"))
                await hub.relay(room, chat_id, text)
    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"⚠️ o'yin WS xato: {e}")
    finally:
        hub.sids.pop(id(ws), None)
        await hub.leave(room, chat_id, ws)
        if chat_id not in hub.rooms.get(room, {}):
            game_lift.depart(room, chat_id, room not in hub.rooms)
