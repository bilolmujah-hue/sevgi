"""
Sevgi Shahri o'yin API'si (/api/game/...).

Kirish: o'yin Telegram Mini App sifatida ochiladi, imzolangan initData yuboradi, server uni
tekshirib o'yin tokeni (scope=game) beradi. Faqat botda ro'yxatdan o'tgan foydalanuvchilar.
O'yin tokeni messenjer API'siga kirita olmaydi (auth.verify_token uni rad etadi).
"""

import json
from typing import Any, Dict, Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

from auth import create_game_token, verify_game_token, verify_telegram_init_data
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
    try:
        await db.save_avatar(chat_id, avatar, avatar_signature(avatar))
    except AvatarTaken:
        raise HTTPException(status_code=409, detail="Aynan shu ko'rinish boshqa o'yinchida bor. Biror narsani o'zgartiring")
    return {"ok": True, "avatar": avatar}
