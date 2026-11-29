"""
Sevgi Shahri o'yin API'si (/api/game/...).

Kirish: o'yin Telegram Mini App sifatida ochiladi, imzolangan initData yuboradi, server uni
tekshirib o'yin tokeni (scope=game) beradi. Faqat botda ro'yxatdan o'tgan foydalanuvchilar.
O'yin tokeni messenjer API'siga kirita olmaydi (auth.verify_token uni rad etadi).
"""

import asyncio
import json
import os
import secrets
import time
from typing import Any, Callable, Dict, Optional

from fastapi import APIRouter, Header, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

from auth import create_game_token, verify_game_token, verify_telegram_init_data, verify_token
from config import config
from database import db, AvatarTaken
from game_avatar import AvatarError, avatar_signature, validate_avatar

router = APIRouter(prefix="/api/game", tags=["game"])


class SessionRequest(BaseModel):
    init_data: str


class AvatarRequest(BaseModel):
    avatar: Dict[str, Any]


async def game_user(authorization: Optional[str] = Header(None)) -> int:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token yo'q")
    chat_id = verify_game_token(authorization[7:])
    if not chat_id:
        raise HTTPException(status_code=401, detail="Token yaroqsiz yoki muddati o'tgan")
    return chat_id


CLOTH_FIELDS = ("top", "bottom", "bottomType", "shoes", "glasses", "watch", "bag", "doppi", "romol")


def _avatar_out(row):
    if not row or row["avatar_json"] is None:
        return None
    a = row["avatar_json"]
    return json.loads(a) if isinstance(a, str) else a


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
            fields = [f for f in fields if f not in ("bottomType", "romol", "doppi")]  # jins almashganda majburiy moslashuv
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

INVITE_TTL = 300  # 5 daqiqa
GAME_APP_SHORT_NAME = os.environ.get("GAME_APP_SHORT_NAME", "oyin")  # BotFather /newapp nomi

# main.py ulaydi: messenjer WebSocket'iga xabar yuborish (online bo'lsa)
_messenger_send: Optional[Callable] = None
_bot_username: Optional[str] = None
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


async def _game_link(room_id: str) -> str:
    """t.me/<bot>/oyin?startapp=room_<id> — Telegram o'yinni shu xona bilan ochadi"""
    global _bot_username
    if not _bot_username:
        _bot_username = os.environ.get("BOT_USERNAME") or None
    if not _bot_username:
        try:
            from bot import bot  # kech import: aylanma bog'liqlik bo'lmasin
            _bot_username = (await bot.get_me()).username
        except Exception as e:
            print(f"⚠️ bot nomini olib bo'lmadi: {e}")
            _bot_username = "bot"
    return f"https://t.me/{_bot_username}/{GAME_APP_SHORT_NAME}?startapp=room_{room_id}"


async def _bot_invite_message(to_chat: int, from_name: str, link: str):
    try:
        from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
        from bot import bot
        await bot.send_message(
            to_chat,
            f"💌 <b>{from_name}</b> sizni Sevgi Shahri o'yiniga taklif qilmoqda.\nTaklif 5 daqiqa amal qiladi.",
            parse_mode="HTML",
            reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text="🎮 O'yinga kirish", url=link)]]),
        )
    except Exception as e:
        print(f"⚠️ bot taklif xabarini yubora olmadi: {e}")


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
    """Messenjer profilidagi "Birga o'ynash". Taklif qiluvchi darhol o'yinga kiradi (havola orqali)."""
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
    room_id = secrets.token_urlsafe(9)  # startapp faqat A-Za-z0-9_- qabul qiladi (token_urlsafe mos)
    await db.create_room_invite(room_id, me, to, INVITE_TTL)
    link = await _game_link(room_id)
    from_name = me_user["ism"] if me_user else "Do'stingiz"
    await _notify_messenger(to, {"type": "game_invite", "room_id": room_id, "from_chat": me, "from_ism": from_name, "link": link, "ttl": INVITE_TTL})
    await _bot_invite_message(to, from_name, link)
    _expiry_tasks[room_id] = asyncio.create_task(_expire_later(room_id, me, to))
    return {"success": True, "room_id": room_id, "link": link, "ttl": INVITE_TTL}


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
    return await _decline(data.room_id, await game_user(authorization))


@router.post("/room/join")
async def join_room(data: RoomRequest, authorization: Optional[str] = Header(None)):
    """O'yin havola (startapp=room_...) bilan ochilganda. Taklif qilingan odam kirsa = qabul."""
    me = await game_user(authorization)
    room = await db.get_room(data.room_id)
    if not room or me not in (room["player_a"], room["player_b"]):
        raise HTTPException(status_code=403, detail="Bu xonaga kira olmaysiz")
    inv = await db.get_invite(data.room_id)
    partner_id = room["player_b"] if me == room["player_a"] else room["player_a"]
    role = "inviter" if me == room["player_a"] else "invitee"
    status = room["status"]
    if status == "closed":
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
        expires_in = max(0, int(INVITE_TTL - (time.time() - inv["created_at"].timestamp())))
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
    chat_id = verify_game_token(token)
    if not chat_id:
        await ws.close(code=4001)
        return
    r = await db.get_room(room) if room else None
    if not r or chat_id not in (r["player_a"], r["player_b"]) or r["status"] == "closed":
        await ws.close(code=4003)  # begona kira olmaydi
        return
    await ws.accept()
    await hub.join(room, chat_id, ws)
    window_start = time.monotonic()
    count = 0
    try:
        while True:
            text = await ws.receive_text()
            if len(text) > MAX_MSG_BYTES:
                continue
            now = time.monotonic()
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
            elif t in RELAY_TYPES:
                await hub.relay(room, chat_id, text)
    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"⚠️ o'yin WS xato: {e}")
    finally:
        await hub.leave(room, chat_id, ws)
