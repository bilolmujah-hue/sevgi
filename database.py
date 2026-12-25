"""
PostgreSQL bilan ishlash
asyncpg orqali
"""

import json
import secrets
import time

import asyncpg
from datetime import datetime
from config import config


# ==================== SQL KONSTANTALAR ====================

SQL_CREATE_USERS = """
CREATE TABLE IF NOT EXISTS users (
    chat_id BIGINT PRIMARY KEY,
    ism TEXT NOT NULL,
    familya TEXT,
    username TEXT UNIQUE,
    telefon TEXT UNIQUE,
    parol_hash TEXT,
    parol_vaqt TIMESTAMP,
    blok_vaqt TIMESTAMP,
    blok_son TEXT,
    blok_soat INTEGER,
    maxfiylik BOOLEAN DEFAULT FALSE,
    maxfiylik_vaqt TIMESTAMP,
    profil_rasm TEXT,
    tungi_rejim BOOLEAN DEFAULT FALSE,
    tugilgan_kun DATE,
    bio TEXT,
    oxirgi_faollik TIMESTAMP DEFAULT NOW(),
    online BOOLEAN DEFAULT FALSE,
    sana TIMESTAMP DEFAULT NOW()
)
"""

SQL_CREATE_MESSAGES = """
CREATE TABLE IF NOT EXISTS messages (
    id SERIAL PRIMARY KEY,
    from_chat BIGINT,
    to_chat BIGINT,
    group_id INTEGER,
    matn TEXT,
    rasm_url TEXT,
    ovoz_url TEXT,
    ovoz_davomiyligi INTEGER,
    video_url TEXT,
    video_davomiyligi INTEGER,
    fayl_url TEXT,
    fayl_nom TEXT,
    fayl_hajm BIGINT,
    stiker_id TEXT,
    xabar_turi TEXT DEFAULT 'text',
    reply_to_id INTEGER,
    pinned BOOLEAN DEFAULT FALSE,
    ochirilgan BOOLEAN DEFAULT FALSE,
    tahrirlangan BOOLEAN DEFAULT FALSE,
    kurilgan BOOLEAN DEFAULT FALSE,
    vaqt TIMESTAMP DEFAULT NOW()
)
"""

SQL_CREATE_PHOTOS = """
CREATE TABLE IF NOT EXISTS photos (
    id SERIAL PRIMARY KEY,
    chat_id BIGINT,
    rasm_url TEXT NOT NULL,
    nom TEXT,
    vaqt TIMESTAMP DEFAULT NOW()
)
"""

SQL_CREATE_BLOCKS = """
CREATE TABLE IF NOT EXISTS blocks (
    id SERIAL PRIMARY KEY,
    chat_id BIGINT,
    blocked_chat BIGINT,
    vaqt TIMESTAMP DEFAULT NOW(),
    UNIQUE(chat_id, blocked_chat)
)
"""

SQL_CREATE_SESSIONS = """
CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    chat_id BIGINT,
    vaqt TIMESTAMP DEFAULT NOW(),
    ip TEXT
)
"""

SQL_CREATE_ADMIN_LOGS = """
CREATE TABLE IF NOT EXISTS admin_logs (
    id SERIAL PRIMARY KEY,
    admin_id BIGINT,
    harakat TEXT,
    tafsilot TEXT,
    vaqt TIMESTAMP DEFAULT NOW()
)
"""

SQL_CREATE_REACTIONS = """
CREATE TABLE IF NOT EXISTS reactions (
    id SERIAL PRIMARY KEY,
    msg_id INTEGER,
    chat_id BIGINT,
    emoji TEXT,
    vaqt TIMESTAMP DEFAULT NOW(),
    UNIQUE(msg_id, chat_id, emoji)
)
"""

SQL_CREATE_GROUPS = """
CREATE TABLE IF NOT EXISTS groups (
    id SERIAL PRIMARY KEY,
    nom TEXT NOT NULL,
    username TEXT UNIQUE,
    yaratuvchi BIGINT,
    rasm TEXT,
    vaqt TIMESTAMP DEFAULT NOW()
)
"""

SQL_CREATE_GROUP_MEMBERS = """
CREATE TABLE IF NOT EXISTS group_members (
    id SERIAL PRIMARY KEY,
    group_id INTEGER,
    chat_id BIGINT,
    rol TEXT DEFAULT 'member',
    vaqt TIMESTAMP DEFAULT NOW(),
    UNIQUE(group_id, chat_id)
)
"""

SQL_CREATE_CHAT_SETTINGS = """
CREATE TABLE IF NOT EXISTS chat_settings (
    id SERIAL PRIMARY KEY,
    chat_id BIGINT,
    other_chat BIGINT,
    fon_url TEXT,
    vaqt TIMESTAMP DEFAULT NOW(),
    UNIQUE(chat_id, other_chat)
)
"""

# ⚡ YANGI: Global settings
SQL_CREATE_APP_SETTINGS = """
CREATE TABLE IF NOT EXISTS app_settings (
    id SERIAL PRIMARY KEY,
    chat_id BIGINT,
    key TEXT,
    value TEXT,
    vaqt TIMESTAMP DEFAULT NOW(),
    UNIQUE(chat_id, key)
)
"""


# ==================== O'YIN (Sevgi Shahri) ====================
# GAME_SPEC 5-bo'lim. Pul/uy/mashina holati faqat serverda hisoblanadi (keyingi bosqichlar).

SQL_CREATE_PLAYERS = """
CREATE TABLE IF NOT EXISTS players (
    chat_id BIGINT PRIMARY KEY REFERENCES users(chat_id) ON DELETE CASCADE,
    avatar_json JSONB,
    avatar_sig TEXT,
    money BIGINT NOT NULL DEFAULT 50000,
    bank BIGINT NOT NULL DEFAULT 0,
    level INTEGER NOT NULL DEFAULT 1,
    xp INTEGER NOT NULL DEFAULT 0,
    energy INTEGER NOT NULL DEFAULT 100,
    last_pos JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
)
"""

# Ikki o'yinchi hech qachon bir xil ko'rinmasin: imzo noyob
SQL_PLAYERS_SIG_INDEX = "CREATE UNIQUE INDEX IF NOT EXISTS players_avatar_sig_uniq ON players (avatar_sig) WHERE avatar_sig IS NOT NULL"


# Ikki kishilik o'yin xonalari va takliflar (GAME_SPEC 5, 9)
SQL_CREATE_GAME_ROOMS = """
CREATE TABLE IF NOT EXISTS game_rooms (
    id TEXT PRIMARY KEY,
    player_a BIGINT NOT NULL REFERENCES users(chat_id) ON DELETE CASCADE,
    player_b BIGINT NOT NULL REFERENCES users(chat_id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'waiting',
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
)
"""

SQL_CREATE_INVITES = """
CREATE TABLE IF NOT EXISTS invites (
    id SERIAL PRIMARY KEY,
    from_chat BIGINT NOT NULL,
    to_chat BIGINT NOT NULL,
    room_id TEXT NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMP NOT NULL
)
"""

SQL_INVITES_INDEX = "CREATE INDEX IF NOT EXISTS invites_room_idx ON invites (room_id)"


# Brauzerda birga o'ynash: xona paroli (faqat hash), 24 soatlik muddat va seanslar.
# expires_at NULL — bu yangilanishdan oldingi xonalar: avvalgidek ishlaydi.
SQL_GAME_PAROL = [
    "ALTER TABLE game_rooms ADD COLUMN IF NOT EXISTS parol_hash TEXT",
    "ALTER TABLE game_rooms ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP",
    """CREATE TABLE IF NOT EXISTS game_sessions (
        id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL REFERENCES game_rooms(id) ON DELETE CASCADE,
        chat_id BIGINT NOT NULL REFERENCES users(chat_id) ON DELETE CASCADE,
        revoked BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )""",
    # bir ismga bitta qurilma: ikki kishi bir vaqtda bosganda ham faqat bittasi o'tadi
    "CREATE UNIQUE INDEX IF NOT EXISTS game_sessions_band_uniq ON game_sessions (room_id, chat_id) WHERE NOT revoked",
]


# Iqtisod (GAME_SPEC 5, 8): pul faqat serverda; har o'zgarish transactions'ga yoziladi
SQL_PLAYERS_ECON = [
    "ALTER TABLE players ADD COLUMN IF NOT EXISTS hunger INTEGER NOT NULL DEFAULT 80",
    "ALTER TABLE players ADD COLUMN IF NOT EXISTS needs_at TIMESTAMP NOT NULL DEFAULT NOW()",
    "ALTER TABLE players ADD COLUMN IF NOT EXISTS econ_v INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE players ADD COLUMN IF NOT EXISTS last_sleep TIMESTAMP",
]

# Uy hayoti (5-topshiriq): kayfiyat, kiyim shkafi, sovg'alar; uydagi rasmlar (selfi)
SQL_HOME = [
    "ALTER TABLE players ADD COLUMN IF NOT EXISTS mood INTEGER NOT NULL DEFAULT 70",
    "ALTER TABLE players ADD COLUMN IF NOT EXISTS wardrobe_json JSONB",
    "ALTER TABLE players ADD COLUMN IF NOT EXISTS gifts_json JSONB",
    "ALTER TABLE properties ADD COLUMN IF NOT EXISTS photos_json JSONB",
    "ALTER TABLE properties ADD COLUMN IF NOT EXISTS pantry_json JSONB",
]

# Uy radiosi: qo'shiq fayllari va umumiy holat. SEVGI_RADIO_DIR berilmaganda ishlatiladi (home_radio.py).
# Fayl faqat himoyalangan /api/game/home/radio/file orqali beriladi.
SQL_HOME_RADIO = [
    """CREATE TABLE IF NOT EXISTS home_radio_songs (
        id BIGSERIAL PRIMARY KEY,
        owner_chat_id BIGINT NOT NULL,
        uid TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        data BYTEA NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
    )""",
    "CREATE INDEX IF NOT EXISTS home_radio_songs_owner_idx ON home_radio_songs (owner_chat_id, id)",
    """CREATE TABLE IF NOT EXISTS home_radio_state (
        owner_chat_id BIGINT PRIMARY KEY,
        uid TEXT NOT NULL,
        playing BOOLEAN NOT NULL,
        start_offset DOUBLE PRECISION NOT NULL,
        stamp DOUBLE PRECISION NOT NULL
    )""",
]

SQL_CREATE_TRANSACTIONS = """
CREATE TABLE IF NOT EXISTS transactions (
    id SERIAL PRIMARY KEY,
    chat_id BIGINT NOT NULL,
    amount BIGINT NOT NULL,
    reason TEXT NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
)
"""

SQL_CREATE_JOBS_LOG = """
CREATE TABLE IF NOT EXISTS jobs_log (
    id SERIAL PRIMARY KEY,
    chat_id BIGINT NOT NULL,
    job_type TEXT NOT NULL,
    data JSONB,
    reward BIGINT NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMP
)
"""

SQL_CREATE_PROPERTIES = """
CREATE TABLE IF NOT EXISTS properties (
    id SERIAL PRIMARY KEY,
    key TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'kvartira',
    district TEXT NOT NULL DEFAULT 'Toshkent Siti',
    price BIGINT NOT NULL,
    owner_chat_id BIGINT NOT NULL,
    co_owner_chat_id BIGINT,
    furniture_json JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
)
"""

SQL_CREATE_VEHICLES = """
CREATE TABLE IF NOT EXISTS vehicles (
    id SERIAL PRIMARY KEY,
    owner_chat_id BIGINT NOT NULL,
    model TEXT NOT NULL,
    color TEXT NOT NULL,
    tuning_json JSONB,
    fuel INTEGER NOT NULL DEFAULT 100,
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
)
"""


class NotEnoughMoney(Exception):
    """Hisobda pul yetarli emas"""


class AvatarTaken(Exception):
    """Aynan shu ko'rinish boshqa o'yinchida bor"""


class Database:
    def __init__(self):
        self.pool = None

    async def connect(self):
        url = config.DATABASE_URL
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        
        ssl_param = "require" if ("railway" in url or "render" in url) else None
        
        self.pool = await asyncpg.create_pool(
            url, min_size=2, max_size=10, ssl=ssl_param
        )
        await self.create_tables()
        print("✅ Database ulandi")

    async def create_tables(self):
        async with self.pool.acquire() as conn:
            await conn.execute(SQL_CREATE_USERS)
            await conn.execute(SQL_CREATE_MESSAGES)
            await conn.execute(SQL_CREATE_PHOTOS)
            await conn.execute(SQL_CREATE_BLOCKS)
            await conn.execute(SQL_CREATE_SESSIONS)
            await conn.execute(SQL_CREATE_ADMIN_LOGS)
            await conn.execute(SQL_CREATE_REACTIONS)
            await conn.execute(SQL_CREATE_GROUPS)
            await conn.execute(SQL_CREATE_GROUP_MEMBERS)
            await conn.execute(SQL_CREATE_CHAT_SETTINGS)
            await conn.execute(SQL_CREATE_APP_SETTINGS)
            await conn.execute(SQL_CREATE_PLAYERS)
            await conn.execute(SQL_PLAYERS_SIG_INDEX)
            await conn.execute(SQL_CREATE_GAME_ROOMS)
            await conn.execute(SQL_CREATE_INVITES)
            for q in SQL_GAME_PAROL:
                await conn.execute(q)
            await conn.execute(SQL_INVITES_INDEX)
            for q in SQL_PLAYERS_ECON:
                await conn.execute(q)
            await conn.execute(SQL_CREATE_TRANSACTIONS)
            await conn.execute(SQL_CREATE_JOBS_LOG)
            await conn.execute(SQL_CREATE_PROPERTIES)
            await conn.execute(SQL_CREATE_VEHICLES)
            for q in SQL_HOME + SQL_HOME_RADIO:
                await conn.execute(q)

            alters = [
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS tugilgan_kun DATE",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT",
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS online BOOLEAN DEFAULT FALSE",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS ovoz_url TEXT",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS ovoz_davomiyligi INTEGER",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS video_url TEXT",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS video_davomiyligi INTEGER",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS fayl_url TEXT",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS fayl_nom TEXT",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS fayl_hajm BIGINT",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id INTEGER",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS pinned BOOLEAN DEFAULT FALSE",
                "ALTER TABLE messages ADD COLUMN IF NOT EXISTS group_id INTEGER",
                "ALTER TABLE groups ADD COLUMN IF NOT EXISTS username TEXT",
            ]
            for sql in alters:
                try: await conn.execute(sql)
                except Exception: pass

            try:
                await conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_groups_username ON groups(username) WHERE username IS NOT NULL")
            except Exception: pass

            indexes = [
                "CREATE INDEX IF NOT EXISTS idx_messages_chat ON messages(from_chat, to_chat)",
                "CREATE INDEX IF NOT EXISTS idx_messages_vaqt ON messages(vaqt DESC)",
                "CREATE INDEX IF NOT EXISTS idx_messages_group ON messages(group_id)",
                "CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)",
                "CREATE INDEX IF NOT EXISTS idx_messages_kurilgan ON messages(to_chat, kurilgan)",
                "CREATE INDEX IF NOT EXISTS idx_reactions_msg ON reactions(msg_id)",
                "CREATE INDEX IF NOT EXISTS idx_group_members ON group_members(group_id, chat_id)",
            ]
            for sql in indexes:
                try: await conn.execute(sql)
                except Exception: pass

        print("✅ Jadvallar yaratildi")

    # ==================== FOYDALANUVCHILAR ====================

    async def add_user(self, chat_id, ism, familya, username, telefon):
        sql = (
            "INSERT INTO users (chat_id, ism, familya, username, telefon) "
            "VALUES ($1, $2, $3, $4, $5) "
            "ON CONFLICT (chat_id) DO UPDATE "
            "SET ism = $2, familya = $3, username = $4, telefon = $5"
        )
        async with self.pool.acquire() as conn:
            await conn.execute(sql, chat_id, ism, familya, username, telefon)

    async def get_user(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM users WHERE chat_id = $1", chat_id)

    async def get_user_by_username(self, username):
        username = username.lstrip("@")
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM users WHERE username = $1", username)

    async def update_parol(self, chat_id, parol_hash):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "UPDATE users SET parol_hash = $1, parol_vaqt = NOW() WHERE chat_id = $2",
                parol_hash, chat_id
            )

    async def update_profil_rasm(self, chat_id, rasm_url):
        async with self.pool.acquire() as conn:
            await conn.execute("UPDATE users SET profil_rasm = $1 WHERE chat_id = $2", rasm_url, chat_id)

    async def update_tungi_rejim(self, chat_id, holat):
        async with self.pool.acquire() as conn:
            await conn.execute("UPDATE users SET tungi_rejim = $1 WHERE chat_id = $2", holat, chat_id)

    async def get_all_users(self):
        """Admin uchun — BARCHA ma'lumotlar"""
        async with self.pool.acquire() as conn:
            return await conn.fetch("SELECT * FROM users ORDER BY sana DESC")

    async def update_oxirgi_faollik(self, chat_id):
        async with self.pool.acquire() as conn:
            await conn.execute("UPDATE users SET oxirgi_faollik = NOW() WHERE chat_id = $1", chat_id)

    async def set_online(self, chat_id, online: bool):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "UPDATE users SET online = $1, oxirgi_faollik = NOW() WHERE chat_id = $2",
                online, chat_id
            )

    async def update_profile(self, chat_id, ism=None, familya=None, tugilgan_kun=None, bio=None):
        updates = []
        params = []
        i = 1
        if ism is not None: updates.append(f"ism = ${i}"); params.append(ism); i += 1
        if familya is not None: updates.append(f"familya = ${i}"); params.append(familya); i += 1
        if tugilgan_kun is not None: updates.append(f"tugilgan_kun = ${i}"); params.append(tugilgan_kun); i += 1
        if bio is not None: updates.append(f"bio = ${i}"); params.append(bio); i += 1
        if not updates: return
        params.append(chat_id)
        sql = f"UPDATE users SET {', '.join(updates)} WHERE chat_id = ${i}"
        async with self.pool.acquire() as conn:
            await conn.execute(sql, *params)

    # ⚡ YANGI: Admin uchun statistika
    async def get_stats(self):
        """Umumiy statistika"""
        async with self.pool.acquire() as conn:
            users_count = await conn.fetchval("SELECT COUNT(*) FROM users")
            messages_count = await conn.fetchval("SELECT COUNT(*) FROM messages WHERE ochirilgan = FALSE")
            groups_count = await conn.fetchval("SELECT COUNT(*) FROM groups")
            online_count = await conn.fetchval("SELECT COUNT(*) FROM users WHERE online = TRUE")
            with_parol = await conn.fetchval("SELECT COUNT(*) FROM users WHERE parol_hash IS NOT NULL")
            return {
                "users": users_count,
                "messages": messages_count,
                "groups": groups_count,
                "online": online_count,
                "with_parol": with_parol
            }

    # ==================== XABARLAR ====================

    async def add_message(self, from_chat, to_chat, matn=None,
                          rasm_url=None, stiker_id=None, xabar_turi='text',
                          ovoz_url=None, ovoz_davomiyligi=None,
                          video_url=None, video_davomiyligi=None,
                          fayl_url=None, fayl_nom=None, fayl_hajm=None,
                          reply_to_id=None, group_id=None):
        sql = (
            "INSERT INTO messages "
            "(from_chat, to_chat, group_id, matn, rasm_url, stiker_id, xabar_turi, "
            "ovoz_url, ovoz_davomiyligi, video_url, video_davomiyligi, "
            "fayl_url, fayl_nom, fayl_hajm, reply_to_id) "
            "VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) "
            "RETURNING id"
        )
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                sql, from_chat, to_chat, group_id, matn, rasm_url, stiker_id, xabar_turi,
                ovoz_url, ovoz_davomiyligi, video_url, video_davomiyligi,
                fayl_url, fayl_nom, fayl_hajm, reply_to_id
            )

    async def get_messages(self, chat1, chat2, limit=50, offset=0):
        sql = (
            "SELECT * FROM messages "
            "WHERE ((from_chat = $1 AND to_chat = $2) OR (from_chat = $2 AND to_chat = $1)) "
            "  AND group_id IS NULL AND ochirilgan = FALSE "
            "ORDER BY vaqt DESC LIMIT $3 OFFSET $4"
        )
        async with self.pool.acquire() as conn:
            return await conn.fetch(sql, chat1, chat2, limit, offset)

    async def get_group_messages(self, group_id, limit=50, offset=0):
        sql = (
            "SELECT * FROM messages WHERE group_id = $1 AND ochirilgan = FALSE "
            "ORDER BY vaqt DESC LIMIT $2 OFFSET $3"
        )
        async with self.pool.acquire() as conn:
            return await conn.fetch(sql, group_id, limit, offset)

    async def get_message_by_id(self, msg_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM messages WHERE id = $1", msg_id)

    async def delete_message(self, msg_id, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "UPDATE messages SET ochirilgan = TRUE WHERE id = $1 AND from_chat = $2 RETURNING *",
                msg_id, chat_id
            )

    async def edit_message(self, msg_id, chat_id, yangi_matn):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "UPDATE messages SET matn = $1, tahrirlangan = TRUE WHERE id = $2 AND from_chat = $3 RETURNING *",
                yangi_matn, msg_id, chat_id
            )

    async def mark_as_read(self, from_chat, to_chat):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "UPDATE messages SET kurilgan = TRUE WHERE from_chat = $1 AND to_chat = $2 AND kurilgan = FALSE",
                from_chat, to_chat
            )

    async def get_unread_count(self, from_chat, to_chat):
        async with self.pool.acquire() as conn:
            return await conn.fetchval(
                "SELECT COUNT(*) FROM messages WHERE from_chat = $1 AND to_chat = $2 AND kurilgan = FALSE AND ochirilgan = FALSE",
                from_chat, to_chat
            )

    async def pin_message(self, msg_id, chat_id):
        async with self.pool.acquire() as conn:
            msg = await conn.fetchrow("SELECT * FROM messages WHERE id = $1", msg_id)
            if not msg: return None
            if msg['group_id']:
                await conn.execute("UPDATE messages SET pinned = FALSE WHERE group_id = $1 AND pinned = TRUE", msg['group_id'])
            else:
                await conn.execute(
                    "UPDATE messages SET pinned = FALSE WHERE ((from_chat = $1 AND to_chat = $2) OR (from_chat = $2 AND to_chat = $1)) AND pinned = TRUE",
                    msg['from_chat'], msg['to_chat']
                )
            return await conn.fetchrow("UPDATE messages SET pinned = TRUE WHERE id = $1 RETURNING *", msg_id)

    async def unpin_message(self, msg_id, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "UPDATE messages SET pinned = FALSE WHERE id = $1 AND from_chat = $2 RETURNING *",
                msg_id, chat_id
            )

    async def get_pinned_message(self, chat1, chat2):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "SELECT * FROM messages WHERE ((from_chat = $1 AND to_chat = $2) OR (from_chat = $2 AND to_chat = $1)) AND pinned = TRUE AND ochirilgan = FALSE LIMIT 1",
                chat1, chat2
            )

    async def get_group_pinned_message(self, group_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "SELECT * FROM messages WHERE group_id = $1 AND pinned = TRUE AND ochirilgan = FALSE LIMIT 1",
                group_id
            )

    # ==================== RASMLAR ====================

    async def add_photo(self, chat_id, rasm_url, nom=None):
        async with self.pool.acquire() as conn:
            count = await conn.fetchval("SELECT COUNT(*) FROM photos WHERE chat_id = $1", chat_id)
            if count >= config.MAX_PHOTOS_PER_USER: return None
            return await conn.fetchrow(
                "INSERT INTO photos (chat_id, rasm_url, nom) VALUES ($1, $2, $3) RETURNING id",
                chat_id, rasm_url, nom
            )

    async def get_photos(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetch("SELECT * FROM photos WHERE chat_id = $1 ORDER BY vaqt DESC", chat_id)

    async def delete_photo(self, photo_id, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("DELETE FROM photos WHERE id = $1 AND chat_id = $2 RETURNING *", photo_id, chat_id)

    # ==================== BLOKLAR ====================

    async def block_user(self, chat_id, blocked_chat):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO blocks (chat_id, blocked_chat) VALUES ($1, $2) ON CONFLICT DO NOTHING",
                chat_id, blocked_chat
            )

    async def unblock_user(self, chat_id, blocked_chat):
        async with self.pool.acquire() as conn:
            await conn.execute("DELETE FROM blocks WHERE chat_id = $1 AND blocked_chat = $2", chat_id, blocked_chat)

    async def is_blocked(self, chat_id, blocked_chat):
        async with self.pool.acquire() as conn:
            result = await conn.fetchval(
                "SELECT COUNT(*) FROM blocks WHERE chat_id = $1 AND blocked_chat = $2",
                chat_id, blocked_chat
            )
            return result > 0

    async def get_blocked_list(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetch(
                "SELECT b.blocked_chat, u.ism, u.familya, u.username "
                "FROM blocks b JOIN users u ON u.chat_id = b.blocked_chat WHERE b.chat_id = $1",
                chat_id
            )

    # ==================== SESSIONS ====================

    async def save_session(self, token, chat_id, ip=None):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO sessions (token, chat_id, ip) VALUES ($1, $2, $3) "
                "ON CONFLICT (token) DO UPDATE SET chat_id = EXCLUDED.chat_id, vaqt = NOW(), ip = EXCLUDED.ip",
                token, chat_id, ip
            )

    async def delete_session(self, token):
        async with self.pool.acquire() as conn:
            await conn.execute("DELETE FROM sessions WHERE token = $1", token)

    async def clear_user_sessions(self, chat_id):
        async with self.pool.acquire() as conn:
            await conn.execute("DELETE FROM sessions WHERE chat_id = $1", chat_id)

    # ==================== REACTIONS ====================

    async def add_reaction(self, msg_id, chat_id, emoji):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO reactions (msg_id, chat_id, emoji) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                msg_id, chat_id, emoji
            )

    async def remove_reaction(self, msg_id, chat_id, emoji):
        async with self.pool.acquire() as conn:
            await conn.execute("DELETE FROM reactions WHERE msg_id = $1 AND chat_id = $2 AND emoji = $3", msg_id, chat_id, emoji)

    async def get_reactions(self, msg_id):
        async with self.pool.acquire() as conn:
            return await conn.fetch(
                "SELECT emoji, COUNT(*) as count, array_agg(chat_id) as chat_ids FROM reactions WHERE msg_id = $1 GROUP BY emoji",
                msg_id
            )

    async def get_reactions_for_messages(self, msg_ids):
        if not msg_ids: return {}
        async with self.pool.acquire() as conn:
            rows = await conn.fetch(
                "SELECT msg_id, emoji, COUNT(*) as count, array_agg(chat_id) as chat_ids FROM reactions WHERE msg_id = ANY($1) GROUP BY msg_id, emoji",
                msg_ids
            )
        result = {}
        for r in rows:
            if r['msg_id'] not in result: result[r['msg_id']] = []
            result[r['msg_id']].append({'emoji': r['emoji'], 'count': r['count'], 'chat_ids': list(r['chat_ids'])})
        return result

    # ==================== GROUPS ====================

    async def create_group(self, nom, yaratuvchi, username=None, rasm=None):
        async with self.pool.acquire() as conn:
            group = await conn.fetchrow(
                "INSERT INTO groups (nom, username, yaratuvchi, rasm) VALUES ($1, $2, $3, $4) RETURNING *",
                nom, username, yaratuvchi, rasm
            )
            await conn.execute(
                "INSERT INTO group_members (group_id, chat_id, rol) VALUES ($1, $2, 'admin')",
                group['id'], yaratuvchi
            )
            return group

    async def get_group(self, group_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM groups WHERE id = $1", group_id)

    async def get_group_by_username(self, username):
        username = username.lstrip("@")
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM groups WHERE username = $1", username)

    async def username_exists(self, username, exclude_group_id=None):
        username = username.lstrip("@")
        async with self.pool.acquire() as conn:
            if exclude_group_id:
                result = await conn.fetchval("SELECT COUNT(*) FROM groups WHERE username = $1 AND id != $2", username, exclude_group_id)
            else:
                result = await conn.fetchval("SELECT COUNT(*) FROM groups WHERE username = $1", username)
            return result > 0

    async def get_user_groups(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetch(
                "SELECT g.*, gm.rol FROM groups g JOIN group_members gm ON gm.group_id = g.id WHERE gm.chat_id = $1 ORDER BY g.vaqt DESC",
                chat_id
            )

    async def add_group_member(self, group_id, chat_id, rol='member'):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO group_members (group_id, chat_id, rol) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
                group_id, chat_id, rol
            )

    async def remove_group_member(self, group_id, chat_id):
        async with self.pool.acquire() as conn:
            await conn.execute("DELETE FROM group_members WHERE group_id = $1 AND chat_id = $2", group_id, chat_id)

    async def get_group_members(self, group_id):
        async with self.pool.acquire() as conn:
            return await conn.fetch(
                "SELECT gm.*, u.ism, u.familya, u.username, u.profil_rasm, u.online "
                "FROM group_members gm JOIN users u ON u.chat_id = gm.chat_id WHERE gm.group_id = $1",
                group_id
            )

    async def is_group_member(self, group_id, chat_id):
        async with self.pool.acquire() as conn:
            result = await conn.fetchval(
                "SELECT COUNT(*) FROM group_members WHERE group_id = $1 AND chat_id = $2",
                group_id, chat_id
            )
            return result > 0

    async def is_group_admin(self, group_id, chat_id):
        async with self.pool.acquire() as conn:
            result = await conn.fetchval(
                "SELECT rol FROM group_members WHERE group_id = $1 AND chat_id = $2",
                group_id, chat_id
            )
            return result == 'admin'

    async def delete_group(self, group_id):
        async with self.pool.acquire() as conn:
            await conn.execute("DELETE FROM group_members WHERE group_id = $1", group_id)
            await conn.execute("DELETE FROM messages WHERE group_id = $1", group_id)
            await conn.execute("DELETE FROM groups WHERE id = $1", group_id)

    # ==================== CHAT SETTINGS ====================

    async def set_chat_fon(self, chat_id, other_chat, fon_url):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO chat_settings (chat_id, other_chat, fon_url) VALUES ($1, $2, $3) "
                "ON CONFLICT (chat_id, other_chat) DO UPDATE SET fon_url = EXCLUDED.fon_url",
                chat_id, other_chat, fon_url
            )

    async def get_chat_fon(self, chat_id, other_chat):
        async with self.pool.acquire() as conn:
            return await conn.fetchval("SELECT fon_url FROM chat_settings WHERE chat_id = $1 AND other_chat = $2", chat_id, other_chat)

    async def delete_chat_fon(self, chat_id, other_chat):
        async with self.pool.acquire() as conn:
            await conn.execute("DELETE FROM chat_settings WHERE chat_id = $1 AND other_chat = $2", chat_id, other_chat)

    # ==================== ADMIN ====================

    async def log_admin_action(self, admin_id, harakat, tafsilot=None):
        async with self.pool.acquire() as conn:
            await conn.execute(
                "INSERT INTO admin_logs (admin_id, harakat, tafsilot) VALUES ($1, $2, $3)",
                admin_id, harakat, tafsilot
            )

    async def close(self):
        if self.pool:
            await self.pool.close()

    # ==================== O'YIN ====================

    async def get_player(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM players WHERE chat_id = $1", chat_id)

    async def ensure_player(self, chat_id):
        async with self.pool.acquire() as conn:
            await conn.execute("INSERT INTO players (chat_id) VALUES ($1) ON CONFLICT (chat_id) DO NOTHING", chat_id)

    async def save_avatar(self, chat_id, avatar: dict, signature: str):
        """Avatarni saqlaydi. Aynan shu ko'rinish boshqa o'yinchida bo'lsa AvatarTaken."""
        async with self.pool.acquire() as conn:
            try:
                await conn.execute(
                    """
                    INSERT INTO players (chat_id, avatar_json, avatar_sig) VALUES ($1, $2::jsonb, $3)
                    ON CONFLICT (chat_id) DO UPDATE
                      SET avatar_json = EXCLUDED.avatar_json, avatar_sig = EXCLUDED.avatar_sig, updated_at = NOW()
                    """,
                    chat_id, json.dumps(avatar), signature,
                )
            except asyncpg.UniqueViolationError as e:
                raise AvatarTaken() from e

    async def create_room_invite(self, room_id, from_chat, to_chat, ttl_seconds=300, parol_hash=None):
        """Yangi xona + taklif. Shu juftlikning (kim taklif qilganidan qat'i nazar) eski xonalari, takliflari va
        seanslari bekor qilinadi. Qaytaradi: yopilgan eski xonalar ID lari."""
        a, b = sorted((from_chat, to_chat))
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                # ikkalasi bir vaqtda taklif qilsa ham bitta ochiq xona qolsin
                await conn.execute("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", f"xona:{a}:{b}")
                await conn.execute(
                    "UPDATE invites SET status = 'cancelled' WHERE LEAST(from_chat, to_chat) = $1 AND GREATEST(from_chat, to_chat) = $2 AND status = 'pending'",
                    a, b,
                )
                old = [r["id"] for r in await conn.fetch(
                    "UPDATE game_rooms SET status = 'closed' WHERE LEAST(player_a, player_b) = $1 AND GREATEST(player_a, player_b) = $2 AND status <> 'closed' RETURNING id",
                    a, b,
                )]
                if old:
                    await conn.execute("UPDATE game_sessions SET revoked = TRUE WHERE room_id = ANY($1::text[])", old)
                await conn.execute(
                    """INSERT INTO game_rooms (id, player_a, player_b, status, parol_hash, expires_at)
                       VALUES ($1, $2, $3, 'waiting', $4, NOW() + make_interval(secs => $5))""",
                    room_id, from_chat, to_chat, parol_hash, ttl_seconds,
                )
                await conn.execute(
                    """INSERT INTO invites (from_chat, to_chat, room_id, status, expires_at)
                       VALUES ($1, $2, $3, 'pending', NOW() + make_interval(secs => $4))""",
                    from_chat, to_chat, room_id, ttl_seconds,
                )
                return old

    async def get_room(self, room_id):
        async with self.pool.acquire() as conn:
            # qoldi: necha soniyadan keyin eskiradi (NULL — muddatsiz eski xona)
            return await conn.fetchrow("SELECT *, EXTRACT(EPOCH FROM expires_at - NOW())::float8 AS qoldi FROM game_rooms WHERE id = $1", room_id)

    async def create_game_session(self, sid, room_id, chat_id) -> bool:
        """Ism band bo'lsa False"""
        async with self.pool.acquire() as conn:
            r = await conn.fetchrow(
                "INSERT INTO game_sessions (id, room_id, chat_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id",
                sid, room_id, chat_id,
            )
            return r is not None

    async def get_game_session(self, sid):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM game_sessions WHERE id = $1", sid)

    async def busy_game_names(self, room_id):
        async with self.pool.acquire() as conn:
            return {r["chat_id"] for r in await conn.fetch("SELECT chat_id FROM game_sessions WHERE room_id = $1 AND NOT revoked", room_id)}

    async def revoke_game_session(self, sid, chat_id):
        """Faqat o'z seansini bekor qiladi. Qaytaradi: xona ID si yoki None (topilmadi, boshqaniki)"""
        async with self.pool.acquire() as conn:
            r = await conn.fetchrow("UPDATE game_sessions SET revoked = TRUE WHERE id = $1 AND chat_id = $2 RETURNING room_id", sid, chat_id)
            return r["room_id"] if r else None

    async def get_invite(self, room_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "SELECT *, (expires_at < NOW()) AS is_expired FROM invites WHERE room_id = $1 ORDER BY id DESC LIMIT 1",
                room_id,
            )

    async def set_invite_status(self, room_id, status, only_if_pending=True):
        """Qaytaradi: o'zgartirildimi (True) — poyga holatida ikki marta qabul/rad bo'lmasin"""
        async with self.pool.acquire() as conn:
            cond = " AND status = 'pending'" if only_if_pending else ""
            r = await conn.execute(f"UPDATE invites SET status = $2 WHERE room_id = $1{cond}", room_id, status)
            return r.endswith(" 1") or (r.split()[-1] != "0")

    async def set_room_status(self, room_id, status):
        async with self.pool.acquire() as conn:
            await conn.execute("UPDATE game_rooms SET status = $2 WHERE id = $1", room_id, status)

    # ==================== IQTISOD ====================

    async def change_money(self, chat_id, amount, reason, conn=None):
        """Atomik: balans manfiy bo'lmaydi. Qaytaradi yangi balans, pul yetmasa NotEnoughMoney"""
        async def run(c):
            row = await c.fetchrow(
                "UPDATE players SET money = money + $2, updated_at = NOW() WHERE chat_id = $1 AND money + $2 >= 0 RETURNING money",
                chat_id, amount,
            )
            if row is None:
                raise NotEnoughMoney()
            await c.execute("INSERT INTO transactions (chat_id, amount, reason) VALUES ($1, $2, $3)", chat_id, amount, reason)
            return row["money"]
        if conn is not None:
            return await run(conn)
        async with self.pool.acquire() as c:
            async with c.transaction():
                return await run(c)

    async def set_needs(self, chat_id, energy, hunger, slept=False, mood=None):
        """Ehtiyojlar (needs_at = hozir). mood berilmasa o'zgarmaydi"""
        async with self.pool.acquire() as conn:
            extra = ", last_sleep = NOW()" if slept else ""
            if mood is not None:
                extra += f", mood = {int(mood)}"
            await conn.execute(f"UPDATE players SET energy = $2, hunger = $3, needs_at = NOW(){extra} WHERE chat_id = $1", chat_id, energy, hunger)

    async def mark_econ(self, chat_id, version):
        """Bir martalik belgi (masalan boshlang'ich sovg'a). True — hozir belgilandi"""
        async with self.pool.acquire() as conn:
            r = await conn.execute("UPDATE players SET econ_v = $2 WHERE chat_id = $1 AND econ_v < $2", chat_id, version)
            return r.split()[-1] != "0"

    async def list_properties(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetch("SELECT * FROM properties WHERE owner_chat_id = $1 OR co_owner_chat_id = $1 ORDER BY id", chat_id)

    async def buy_property(self, key, price, buyers, co_owner=None):
        """buyers: [(chat_id, ulush)] — bitta tranzaksiyada (kimdadir pul yetmasa hech kim to'lamaydi)"""
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                for chat_id, share in buyers:
                    await self.change_money(chat_id, -share, f"kvartira:{key}", conn=conn)
                return await conn.fetchrow(
                    "INSERT INTO properties (key, price, owner_chat_id, co_owner_chat_id) VALUES ($1, $2, $3, $4) RETURNING *",
                    key, price, buyers[0][0], co_owner,
                )

    # ---- uy (5-topshiriq)
    async def ensure_home(self, chat_id, key):
        """Bepul boshlang'ich kvartira (bir marta). True — hozir berildi"""
        async with self.pool.acquire() as conn:
            r = await conn.execute(
                """INSERT INTO properties (key, price, owner_chat_id)
                   SELECT $2, 0, $1 WHERE NOT EXISTS (
                     SELECT 1 FROM properties WHERE key = $2 AND (owner_chat_id = $1 OR co_owner_chat_id = $1))""",
                chat_id, key,
            )
            return r.split()[-1] != "0"

    async def get_home(self, chat_id, key):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "SELECT * FROM properties WHERE key = $2 AND (owner_chat_id = $1 OR co_owner_chat_id = $1) ORDER BY id LIMIT 1",
                chat_id, key,
            )

    async def get_property(self, prop_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT * FROM properties WHERE id = $1", prop_id)

    async def save_furniture(self, prop_id, furniture, chat_id=None, cost=0, reason=""):
        """Mebel holatini saqlash; cost != 0 bo'lsa pul bilan BITTA tranzaksiyada (cost>0 — to'lov)"""
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                money = None
                if cost:
                    money = await self.change_money(chat_id, -cost, reason, conn=conn)
                await conn.execute("UPDATE properties SET furniture_json = $2::jsonb WHERE id = $1", prop_id, json.dumps(furniture))
                return money

    async def change_pantry(self, prop_id, user, modify):
        from home_food import pantry
        async with self.pool.acquire() as conn, conn.transaction():
            raw = await conn.fetchval("SELECT pantry_json FROM properties WHERE id=$1 FOR UPDATE", prop_id)
            state = pantry(raw)
            amount = modify(state)
            if amount:
                balance = await self.change_money(user, -amount, "supermarket", conn=conn)
            else:
                balance = await conn.fetchval("SELECT money FROM players WHERE chat_id=$1", user)
            await conn.execute("UPDATE properties SET pantry_json=$2::jsonb WHERE id=$1", prop_id, json.dumps(state))
            return state, balance

    # ---- uy radiosi (home_radio.py)
    async def _radio_lock(self, conn, owner):
        # bir uyda ikki so'rov bir vaqtda kelsa ham chegara va holat buzilmaydi
        await conn.execute("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", f"radio:{owner}")

    async def radio_control(self, owner, action="state", uid=None):
        from home_radio import step
        async with self.pool.acquire() as conn, conn.transaction():
            if action != "state":
                await self._radio_lock(conn, owner)
            songs = [dict(r) for r in await conn.fetch("SELECT uid, title FROM home_radio_songs WHERE owner_chat_id = $1 ORDER BY id", owner)]
            row = await conn.fetchrow("SELECT uid, playing, start_offset AS \"offset\", stamp FROM home_radio_state WHERE owner_chat_id = $1", owner)
            state, removed = step(owner, songs, row, action, uid, time.time())
            if removed:
                await conn.execute("DELETE FROM home_radio_songs WHERE owner_chat_id = $1 AND uid = $2", owner, removed)
            if action != "state":
                await conn.execute(
                    """INSERT INTO home_radio_state (owner_chat_id, uid, playing, start_offset, stamp) VALUES ($1, $2, $3, $4, $5)
                       ON CONFLICT (owner_chat_id) DO UPDATE SET uid = $2, playing = $3, start_offset = $4, stamp = $5""",
                    owner, state["uid"], state["playing"], state["offset"], state["stamp"],
                )
            return state

    async def radio_add(self, owner, title, mime, data):
        from home_radio import check_space
        async with self.pool.acquire() as conn, conn.transaction():
            await self._radio_lock(conn, owner)
            r = await conn.fetchrow("SELECT count(*) AS n, coalesce(sum(size), 0) AS used FROM home_radio_songs WHERE owner_chat_id = $1", owner)
            check_space(r["n"], r["used"], len(data))
            uid = secrets.token_hex(16)
            await conn.execute(
                "INSERT INTO home_radio_songs (owner_chat_id, uid, title, mime, size, data) VALUES ($1, $2, $3, $4, $5, $6)",
                owner, uid, title, mime, len(data), data,
            )
            return uid

    async def radio_read(self, owner, uid):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow("SELECT mime, data FROM home_radio_songs WHERE owner_chat_id = $1 AND uid = $2", owner, uid)

    async def save_photos(self, prop_id, photos):
        async with self.pool.acquire() as conn:
            await conn.execute("UPDATE properties SET photos_json = $2::jsonb WHERE id = $1", prop_id, json.dumps(photos))

    async def set_player_json(self, chat_id, field, value):
        if field not in ("wardrobe_json", "gifts_json"):
            raise ValueError(field)
        async with self.pool.acquire() as conn:
            await conn.execute(f"UPDATE players SET {field} = $2::jsonb WHERE chat_id = $1", chat_id, json.dumps(value))

    async def list_vehicles(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetch("SELECT * FROM vehicles WHERE owner_chat_id = $1 ORDER BY id", chat_id)

    async def buy_vehicle(self, chat_id, model, color, price):
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                money = await self.change_money(chat_id, -price, f"mashina:{model}", conn=conn)
                row = await conn.fetchrow("INSERT INTO vehicles (owner_chat_id, model, color) VALUES ($1, $2, $3) RETURNING *", chat_id, model, color)
                return row, money

    async def start_job(self, chat_id, job_type, data):
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                await conn.execute("UPDATE jobs_log SET status = 'cancelled', finished_at = NOW() WHERE chat_id = $1 AND status = 'active'", chat_id)
                return await conn.fetchrow(
                    "INSERT INTO jobs_log (chat_id, job_type, data) VALUES ($1, $2, $3::jsonb) RETURNING *",
                    chat_id, job_type, json.dumps(data),
                )

    async def active_job(self, chat_id):
        async with self.pool.acquire() as conn:
            return await conn.fetchrow(
                "SELECT *, EXTRACT(EPOCH FROM (NOW() - started_at)) AS elapsed FROM jobs_log WHERE chat_id = $1 AND status = 'active' ORDER BY id DESC LIMIT 1",
                chat_id,
            )

    async def finish_job(self, job_id, chat_id, status, reward, reason):
        """Ishni yopadi va mukofotni beradi (bitta tranzaksiya). Qaytaradi yangi balans yoki None (allaqachon yopilgan)"""
        async with self.pool.acquire() as conn:
            async with conn.transaction():
                r = await conn.execute(
                    "UPDATE jobs_log SET status = $3, reward = $4, finished_at = NOW() WHERE id = $1 AND chat_id = $2 AND status = 'active'",
                    job_id, chat_id, status, reward,
                )
                if r.split()[-1] == "0":
                    return None
                if reward:
                    return await self.change_money(chat_id, reward, reason, conn=conn)
                return await conn.fetchval("SELECT money FROM players WHERE chat_id = $1", chat_id)

    async def jobs_done_since(self, chat_id, seconds):
        async with self.pool.acquire() as conn:
            return await conn.fetchval(
                "SELECT COUNT(*) FROM jobs_log WHERE chat_id = $1 AND status = 'done' AND finished_at > NOW() - make_interval(secs => $2)",
                chat_id, seconds,
            )


db = Database()
