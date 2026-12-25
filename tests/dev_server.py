"""
FAQAT LOKAL SINOV UCHUN: o'yin API'sini (haqiqiy game_api kodi) xotiradagi soxta baza bilan ishga
tushiradi va Telegram'siz kirish (dev login) beradi. Ikki brauzer oynasida "birga o'ynash"ni
sinash uchun. Prod'ga (main.py) ulanmaydi, Railway'da ishga tushmaydi.

    .venv/Scripts/python tests/dev_server.py        # http://localhost:8765
"""

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.update({"BOT_TOKEN": "123:DEV", "ADMIN_ID": "1", "DATABASE_URL": "postgresql://dev/dev", "JWT_SECRET": "dev-secret", "BOT_USERNAME": "sevgi_dev_bot"})

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402
from pydantic import BaseModel  # noqa: E402

import auth  # noqa: E402
import game_api  # noqa: E402
import game_economy  # noqa: E402
import game_home  # noqa: E402
from fake_db import FakeDB  # noqa: E402

fake = FakeDB({42: {"chat_id": 42, "ism": "Ali"}, 43: {"chat_id": 43, "ism": "Malika"}, 44: {"chat_id": 44, "ism": "Begona"}})
game_api.db = fake
messenger_log = []


async def messenger_send(chat_id, data):
    messenger_log.append((chat_id, data))
    print(f"[messenjer → {chat_id}] {data.get('type')}")


game_api.set_messenger_sender(messenger_send)
bot_log = []


async def bot_send(chat_id, text, markup):
    """Bot xabarlari (haqiqiy Telegram'ga yuborilmaydi): tugmalar bilan yoziladi"""
    rows = [[{"text": b.text, "web_app": b.web_app.url if b.web_app else None, "url": b.url, "callback": b.callback_data} for b in row] for row in (markup.inline_keyboard if markup else [])]
    bot_log.append({"to": chat_id, "text": text, "buttons": rows})
    print(f"[bot → {chat_id}] {len(text)} belgi, {len(rows)} qator tugma")  # parol logga yozilmaydi
    return True


game_api._bot_send = bot_send
game_api._bot_username = os.environ.get("BOT_USERNAME")  # dev: getMe yo'q

app = FastAPI(title="Sevgi Shahri DEV")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])
app.include_router(game_api.router)
app.include_router(game_economy.router)
app.include_router(game_home.router)


class DevLogin(BaseModel):
    chat_id: int


@app.post("/api/game/dev/login")
async def dev_login(d: DevLogin):
    await fake.ensure_player(d.chat_id)
    p = await fake.get_player(d.chat_id)
    return {"token": auth.create_game_token(d.chat_id), "chat_id": d.chat_id, "ism": fake.users[d.chat_id]["ism"], "avatar": game_api._avatar_out(p)}


@app.get("/api/dev/messenger_token")
async def messenger_token(chat_id: int):
    return {"token": auth.create_token(chat_id)}


@app.get("/api/dev/bot_log")
async def get_bot_log():
    return bot_log


@app.get("/api/dev/messenger_log")
async def get_log():
    return [{"to": c, "data": d} for c, d in messenger_log]


class DevSid(BaseModel):
    chat_id: int
    sid: str


@app.post("/api/dev/men_emas")
async def dev_men_emas(d: DevSid):
    """Botdagi "Bu men emas" tugmasi bosilgandek"""
    return {"ok": await game_api.men_emas(d.sid, d.chat_id)}


class DevMoney(BaseModel):
    chat_id: int
    money: int


@app.post("/api/game/dev/money")
async def dev_money(d: DevMoney):
    """FAQAT LOKAL SINOV: balansni o'rnatish (prod'da bu endpoint yo'q)"""
    await fake.ensure_player(d.chat_id)
    fake.players[d.chat_id]["money"] = d.money
    fake.players[d.chat_id]["econ_v"] = 1
    return {"ok": True}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8765, log_level="warning")

