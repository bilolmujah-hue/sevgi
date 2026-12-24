"""
Autentifikatsiya: JWT, parol hash
passlib o'rniga to'g'ridan-to'g'ri bcrypt
"""

import hashlib
import hmac
import json
import time
import uuid
from typing import Optional
from urllib.parse import parse_qsl

import bcrypt
from jose import jwt, JWTError
from datetime import datetime, timedelta
from config import config


def hash_parol(parol: str) -> str:
    """Parolni hash qilish"""
    try:
        parol_bytes = parol.encode('utf-8')[:72]
        salt = bcrypt.gensalt()
        hashed = bcrypt.hashpw(parol_bytes, salt)
        return hashed.decode('utf-8')
    except Exception as e:
        print(f"❌ hash_parol xatosi: {e}")
        return ""


def tekshir_parol(parol: str, hash_: str) -> bool:
    """Parolni tekshirish"""
    try:
        if not hash_:
            return False
        parol_bytes = parol.encode('utf-8')[:72]
        hash_bytes = hash_.encode('utf-8')
        return bcrypt.checkpw(parol_bytes, hash_bytes)
    except Exception as e:
        print(f"❌ tekshir_parol xatosi: {e}")
        return False


def create_token(chat_id: int) -> str:
    """JWT token yaratish (unikal — har safar yangi jti)"""
    expire = datetime.utcnow() + timedelta(minutes=config.JWT_EXPIRE_MINUTES)
    payload = {
        "chat_id": chat_id,
        "exp": expire,
        "jti": uuid.uuid4().hex  # ⚡ Har safar unikal
    }
    return jwt.encode(payload, config.JWT_SECRET, algorithm=config.JWT_ALGORITHM)


def verify_token(token: str):
    """JWT tokenni tekshirish"""
    try:
        payload = jwt.decode(
            token, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM]
        )
        # O'yin tokeni (parolsiz, initData bilan olingan) messenjerga kirita olmasin
        if payload.get("scope"):  # "game" yoki "game_ticket"
            return None
        return payload.get("chat_id")
    except JWTError:
        return None
    except Exception:
        return None


# ==================== TELEGRAM WEBAPP initData ====================

def verify_telegram_init_data(init_data: str, bot_token: str, max_age: Optional[int] = None):
    """
    Telegram WebApp initData imzosini tekshiradi
    (https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app).
    To'g'ri bo'lsa user dict'ni qaytaradi, aks holda None.
    """
    if not init_data:
        return None
    if max_age is None:
        max_age = config.INIT_DATA_MAX_AGE
    try:
        params = dict(parse_qsl(init_data, keep_blank_values=True, strict_parsing=True))
        hash_ = params.pop('hash', None)
        if not hash_:
            return None
        data_check_string = '\n'.join(f"{k}={v}" for k, v in sorted(params.items()))
        secret_key = hmac.new(b"WebAppData", bot_token.encode(), hashlib.sha256).digest()
        calculated_hash = hmac.new(secret_key, data_check_string.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(calculated_hash, hash_):
            return None
        auth_date = int(params.get('auth_date', '0'))
        if max_age and time.time() - auth_date > max_age:
            return None
        user = json.loads(params.get('user', '{}'))
        if not isinstance(user, dict) or not isinstance(user.get('id'), int):
            return None
        return user
    except Exception as e:
        print(f"⚠️ initData xatosi: {e}")
        return None


# ==================== O'YIN TOKENI ====================

GAME_TOKEN_HOURS = 12


def create_game_token(chat_id: int, room: Optional[str] = None, sid: Optional[str] = None, seconds: Optional[int] = None) -> str:
    """O'yin uchun JWT (scope=game). Messenjer tokenidan alohida: o'yinga parol so'ralmaydi,
    chunki kirish Telegram imzolagan initData bilan tasdiqlanadi.
    room va sid: brauzerda xona paroli bilan olingan token (faqat shu xona, seans bekor qilinsa ishlamaydi)."""
    expire = datetime.utcnow() + (timedelta(seconds=seconds) if seconds else timedelta(hours=GAME_TOKEN_HOURS))
    payload = {"chat_id": chat_id, "scope": "game", "exp": expire, "jti": uuid.uuid4().hex}
    if sid:
        payload.update(room=room, sid=sid)
    return jwt.encode(payload, config.JWT_SECRET, algorithm=config.JWT_ALGORITHM)


def create_room_ticket(room: str, minutes: int = 10) -> str:
    """Parol to'g'ri kiritilgani haqida qisqa muddatli chipta: faqat ism tanlash uchun"""
    return jwt.encode({"scope": "game_ticket", "room": room, "exp": datetime.utcnow() + timedelta(minutes=minutes)}, config.JWT_SECRET, algorithm=config.JWT_ALGORITHM)


def verify_room_ticket(ticket: str) -> Optional[str]:
    try:
        p = jwt.decode(ticket, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM])
        return p.get("room") if p.get("scope") == "game_ticket" else None
    except Exception:
        return None


def verify_game_token(token: str) -> Optional[dict]:
    """O'yin tokenini tekshiradi: {chat_id, room?, sid?} yoki None. sid bo'lsa, seansni bazadan tekshirish shart"""
    try:
        payload = jwt.decode(token, config.JWT_SECRET, algorithms=[config.JWT_ALGORITHM])
        if payload.get("scope") != "game":
            return None
        return payload if payload.get("chat_id") else None
    except Exception:
        return None
