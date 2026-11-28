"""
Konfiguratsiya fayli.

Maxfiy qiymatlar (tokenlar, kalitlar, parollar) FAQAT environment variable'dan
o'qiladi va kodda standart qiymat yo'q. Majburiy kalit topilmasa, server aniq
xato bilan to'xtaydi. Lokal ishlash uchun `.env` fayl (`.env.example`ga qarang).
"""

import os
import sys

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:
    pass


def _required(name: str) -> str:
    value = os.environ.get(name, "").strip()
    if not value:
        _missing.append(name)
    return value


def _optional(name: str) -> str | None:
    value = os.environ.get(name, "").strip()
    return value or None


_missing: list[str] = []


class Config:
    # ==================== TELEGRAM BOT ====================
    BOT_TOKEN = _required("BOT_TOKEN")
    _admin_id = _required("ADMIN_ID")
    ADMIN_ID = int(_admin_id) if _admin_id.isdigit() else 0

    # ==================== USERBOT (TELETHON, ixtiyoriy) ====================
    # Hammasi berilmasa, userbot o'chiq turadi (server ishlayveradi).
    _api_id = _optional("API_ID")
    API_ID = int(_api_id) if _api_id and _api_id.isdigit() else None
    API_HASH = _optional("API_HASH")
    USERBOT_PHONE = _optional("USERBOT_PHONE")
    # Telethon StringSession matni (fayl o'rniga, repoga hech qachon qo'yilmaydi)
    USERBOT_SESSION_STRING = _optional("USERBOT_SESSION_STRING")
    USERBOT_SESSION = os.environ.get("USERBOT_SESSION", "userbot_session")
    USERBOT_ENABLED = bool(API_ID and API_HASH)

    # ==================== DATABASE ====================
    DATABASE_URL = _required("DATABASE_URL")

    # ==================== WEB APP ====================
    WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://bilolmujah-hue.github.io/sevgi/")
    # "Sevgi Shahri" o'yini (Railway static servis). Berilmasa /oyin o'chiq.
    GAME_URL = _optional("GAME_URL")

    # ==================== XAVFSIZLIK ====================
    JWT_SECRET = _required("JWT_SECRET")
    JWT_ALGORITHM = "HS256"
    JWT_EXPIRE_MINUTES = 60
    # Telegram initData necha soniyagacha yaroqli
    INIT_DATA_MAX_AGE = int(os.environ.get("INIT_DATA_MAX_AGE", 24 * 3600))

    # ==================== AI (faqat serverda, 4-bosqich) ====================
    ANTHROPIC_API_KEY = _optional("ANTHROPIC_API_KEY")

    # ==================== LIMITLAR ====================
    MAX_PHOTOS_PER_USER = 20
    PAROL_LENGTH = 5
    MAX_LOGIN_ATTEMPTS = 5
    RATE_LIMIT_WINDOW = 60

    # ==================== VAQT BLOK ====================
    BLOK_MAX_HOURS = 24

    # ==================== MAXFIYLIK ====================
    MAXFIYLIK_KUN = 3

    # ==================== SERVER ====================
    HOST = "0.0.0.0"
    PORT = int(os.environ.get("PORT", 8000))

    # ==================== RASMLAR ====================
    UPLOAD_DIR = "static/uploads"
    MAX_PHOTO_SIZE = 5 * 1024 * 1024
    ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}

    # ==================== SELF-DESTRUCT ====================
    SELF_DESTRUCT_SECONDS = 5


if Config._admin_id and not Config._admin_id.isdigit():
    _missing.append("ADMIN_ID (son bo'lishi kerak)")

if _missing:
    sys.stderr.write(
        "\n❌ Server ishga tushmadi: quyidagi environment variable(lar) yo'q yoki noto'g'ri:\n"
        + "".join(f"   - {name}\n" for name in _missing)
        + "Railway → Variables bo'limiga qo'shing (lokal uchun .env faylga, .env.example'ga qarang).\n\n"
    )
    raise SystemExit(1)

config = Config()
