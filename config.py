"""
Konfiguratsiya fayli
Barcha sozlamalar shu yerda saqlanadi
"""

import os


class Config:
    # ==================== TELEGRAM BOT ====================
    BOT_TOKEN = os.environ.get("BOT_TOKEN", "***REMOVED_BOT_TOKEN***")
    ADMIN_ID = int(os.environ.get("ADMIN_ID", "7038296036"))

    # ==================== USERBOT (TELETHON) ====================
    API_ID = int(os.environ.get("API_ID", "***REMOVED_API_ID***"))
    API_HASH = os.environ.get("API_HASH", "***REMOVED_API_HASH***")
    USERBOT_PHONE = os.environ.get("USERBOT_PHONE", "***REMOVED_USERBOT_PHONE***")
    USERBOT_SESSION = os.environ.get("USERBOT_SESSION", "userbot_session")

    # ==================== DATABASE ====================
    # Railway avtomatik DATABASE_URL beradi
    DATABASE_URL = os.environ.get(
        "DATABASE_URL",
        "postgresql://postgres:root@localhost:5432/sevgi_db"
    )

    # ==================== WEB APP ====================
    # ==================== WEB APP ====================
    WEBAPP_URL = os.environ.get("WEBAPP_URL", "https://sevgi-production.up.railway.app")

    # ==================== XAVFSIZLIK ====================
    JWT_SECRET = os.environ.get("JWT_SECRET", "***REMOVED_JWT_SECRET***")
    JWT_ALGORITHM = "HS256"
    JWT_EXPIRE_MINUTES = 60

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
    # ⚠️ Railway PORT ni avtomatik beradi!
    HOST = "0.0.0.0"
    PORT = int(os.environ.get("PORT", 8000))

    # ==================== RASMLAR ====================
    UPLOAD_DIR = "static/uploads"
    MAX_PHOTO_SIZE = 5 * 1024 * 1024
    ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".webp"}

    # ==================== SELF-DESTRUCT ====================
    SELF_DESTRUCT_SECONDS = 5


config = Config()