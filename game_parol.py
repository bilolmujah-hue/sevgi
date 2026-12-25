"""
Brauzerda birga o'ynash: xona paroli, urinish chegarasi va haqiqiy IP.

Parol bazada faqat bcrypt hash holida turadi. Havola, log va xato matnlariga parol yozilmaydi.
Urinishlar hisobi xotirada: o'yin xonalari (RoomHub) ham bitta jarayonda ishlaydi.
"""

import asyncio
import os
import secrets
import time
from typing import Dict, List

from auth import hash_parol, tekshir_parol

ALIFBO = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # chalkash belgilar yo'q: 0/O, 1/I/L
UZUNLIK = 8
MAX_XATO = 5
KUTISH = 600  # soniya

XATO_MATN = "Parol noto'g'ri yoki xona topilmadi"  # noto'g'ri parol, yo'q va eskirgan xona uchun bir xil
KUTISH_MATN = "Juda ko'p urinish. 10 daqiqadan keyin qayta urinib ko'ring"

_xatolar: Dict[str, List[float]] = {}  # kalit → [xatolar soni, oxirgi urinish vaqti]
_soxta_hash = None


def yangi_parol() -> str:
    return "".join(secrets.choice(ALIFBO) for _ in range(UZUNLIK))


def tozala(parol: str) -> str:
    """Foydalanuvchi kichik harf, bo'sh joy yoki chiziqcha bilan yozsa ham qabul qilinadi"""
    return "".join(c for c in parol.upper() if c.isalnum())


async def hashla(parol: str) -> str:
    h = await asyncio.to_thread(hash_parol, parol)  # bcrypt sekin: o'yin WebSocket'ini to'xtatmasin
    if not h:
        raise RuntimeError("Parolni hash qilib bo'lmadi")
    return h


async def togrimi(parol: str, hash_) -> bool:
    """Xona yo'q bo'lsa ham bir xil vaqt ketadi (soxta hash): javob vaqtidan xona borligi bilinmaydi"""
    global _soxta_hash
    if not hash_ and _soxta_hash is None:
        _soxta_hash = await hashla(yangi_parol())
    ok = await asyncio.to_thread(tekshir_parol, parol, hash_ or _soxta_hash)
    return bool(hash_) and ok


def urinish(kalitlar: List[str]) -> bool:
    """Tekshirishdan OLDIN joy band qilinadi (parallel so'rovlar chegarani aylanib o'tmasin). False — kutish kerak"""
    now = time.monotonic()
    for k in [k for k, v in _xatolar.items() if now - v[1] >= KUTISH]:
        del _xatolar[k]
    if any(_xatolar.get(k, (0,))[0] >= MAX_XATO for k in kalitlar):
        return False
    for k in kalitlar:
        v = _xatolar.setdefault(k, [0, now])
        v[0] += 1
        v[1] = now
    return True


def urinish_togri(kalitlar: List[str]):
    """Parol to'g'ri chiqdi: faqat shu urinish qaytariladi (oldingi xatolar hisobda qoladi)"""
    for k in kalitlar:
        v = _xatolar.get(k)
        if v:
            v[0] -= 1
            if v[0] <= 0:
                del _xatolar[k]


def mijoz_ip(conn) -> str:
    """Haqiqiy IP. Railway edge X-Real-IP ni o'zi qo'yadi. Boshqa joyda sarlavhaga ishonilmaydi (soxtalash mumkin)"""
    if os.environ.get("RAILWAY_PROJECT_ID") or os.environ.get("RAILWAY_ENVIRONMENT"):
        ip = (conn.headers.get("x-real-ip") or "").strip()
        if ip:
            return ip[:64]
    return conn.client.host if conn.client else "nomalum"
