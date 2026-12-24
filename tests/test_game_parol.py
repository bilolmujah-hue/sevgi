"""Brauzerda birga o'ynash: xona paroli, ism, seans, "Bu men emas", chegara.   python -m unittest tests.test_game_parol"""

import io
import os
import sys
import unittest
from contextlib import redirect_stdout
from datetime import datetime, timedelta
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.update({"BOT_TOKEN": "123:TEST", "ADMIN_ID": "1", "DATABASE_URL": "postgresql://x/x", "JWT_SECRET": "test-secret"})

import bcrypt  # noqa: E402
from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from starlette.websockets import WebSocketDisconnect  # noqa: E402

import auth  # noqa: E402
import game_api  # noqa: E402
import game_economy  # noqa: E402
import game_home  # noqa: E402
import game_parol  # noqa: E402
from fake_db import FakeDB  # noqa: E402


def tez_hash(p):  # testda bcrypt eng arzon sozlamada (algoritm o'sha)
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt(4)).decode()


class ParolTests(unittest.TestCase):
    def setUp(self):
        for target, value in ((game_parol, ("hash_parol", tez_hash)), (game_parol, ("_soxta_hash", None)), (game_api, ("db", FakeDB())), (game_api, ("GAME_APP_SHORT_NAME", ""))):
            p = mock.patch.object(target, *value)
            p.start()
            self.addCleanup(p.stop)
        self.fake = game_api.db
        game_api._last_invite_at.clear()
        game_parol._xatolar.clear()
        game_api.config.GAME_URL = "https://game.example/"
        self.bot, self.sent = [], []

        async def bot_send(chat_id, text, markup):
            self.bot.append((chat_id, text, markup))

        async def send(chat_id, data):
            self.sent.append((chat_id, data))

        p = mock.patch.object(game_api, "_bot_send", bot_send)
        p.start()
        self.addCleanup(p.stop)
        game_api.set_messenger_sender(send)
        app = FastAPI()
        for m in (game_api, game_economy, game_home):
            app.include_router(m.router)

        @app.post("/t/men_emas")
        async def men_emas(sid: str, chat_id: int):
            return await game_api.men_emas(sid, chat_id)

        self.c = TestClient(app)
        self.c.__enter__()
        self.addCleanup(self.c.__exit__, None, None, None)

    def invite(self, a=42, b=43):
        game_api._last_invite_at.clear()
        r = self.c.post("/api/game/invite", headers=self.h(auth.create_token(a)), json={"to_chat_id": b})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    @staticmethod
    def h(token):
        return {"Authorization": "Bearer " + token}

    def parol(self, room, parol, **kw):
        return self.c.post("/api/game/parol/kirish", json={"room_id": room, "parol": parol}, **kw)

    def kir(self, inv, kim):
        t = self.parol(inv["room_id"], inv["parol"]).json()["ticket"]
        return self.c.post("/api/game/parol/ism", json={"ticket": t, "kim": kim})

    def oxirgi_sid(self):
        return self.bot[-1][2].inline_keyboard[0][0].callback_data.split(":", 1)[1]

    def ws(self, token, room):
        return self.c.websocket_connect(f"/api/game/ws?room={room}", subprotocols=["sevgi", token])

    def test_parol_shakli_va_hash(self):
        j = self.invite()
        self.assertEqual(len(j["parol"]), 8)
        self.assertFalse(set(j["parol"]) & set("0O1lIL"))
        r = self.fake.rooms[j["room_id"]]
        self.assertNotIn(j["parol"], repr(self.fake.rooms) + repr(self.fake.invites))
        self.assertTrue(r["parol_hash"].startswith("$2"))
        self.assertNotIn(j["parol"], j["web_url"])
        # bot: ikkalasiga bir xil havola va parol
        self.assertEqual({c for c, _, _ in self.bot}, {42, 43})
        for _, text, m in self.bot:
            self.assertIn(f"<code>{j['parol']}</code>", text)
            self.assertEqual(m.inline_keyboard[0][0].url, j["web_url"])

    def test_togri_parol_ism_va_xona(self):
        j = self.invite()
        r = self.parol(j["room_id"], " " + j["parol"][:4].lower() + "-" + j["parol"][4:])  # kichik harf, chiziqcha
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual([(x["ism"], x["band"]) for x in r.json()["ismlar"]], [("Ali", False), ("Malika", False)])
        self.assertNotIn("42", str([list(x.values()) for x in r.json()["ismlar"]]))  # chat_id oshkor qilinmaydi
        a = self.kir(j, 0).json()
        self.assertEqual((a["ism"], a["chat_id"], a["room_id"]), ("Ali", 42, j["room_id"]))
        self.assertIn("Siz o'yinga kirdingiz", self.bot[-1][1])
        self.assertEqual(self.bot[-1][0], 42)
        b = self.kir(j, 1).json()
        ja = self.c.post("/api/game/room/join", headers=self.h(a["token"]), json={"room_id": j["room_id"]}).json()
        self.assertEqual(ja["role"], "inviter")
        jb = self.c.post("/api/game/room/join", headers=self.h(b["token"]), json={"room_id": j["room_id"]}).json()
        self.assertEqual((jb["role"], jb["status"]), ("invitee", "active"))
        ha = self.c.get(f"/api/game/home?room={j['room_id']}", headers=self.h(a["token"])).json()
        hb = self.c.get(f"/api/game/home?room={j['room_id']}", headers=self.h(b["token"])).json()
        self.assertEqual(ha["home"]["id"], hb["home"]["id"])  # ikkalasi bitta uyda

    def test_xato_matni_bir_xil(self):
        j = self.invite()
        eski = self.invite(43, 44)
        self.fake.rooms[eski["room_id"]]["expires_at"] = datetime.now() - timedelta(seconds=1)
        got = {(r.status_code, r.text) for r in (self.parol(j["room_id"], "XXXXXXXX"), self.parol("yoq-xona", "XXXXXXXX"), self.parol(eski["room_id"], eski["parol"]))}
        self.assertEqual(len(got), 1, got)
        self.assertEqual(got.pop()[0], 403)

    def test_chegara_xona_va_ip(self):
        j = self.invite()
        with mock.patch.dict(os.environ, {"RAILWAY_PROJECT_ID": "x"}):
            # xona: 5 xato har xil IP dan → to'g'ri parol ham kutadi
            for i in range(5):
                self.assertEqual(self.parol(j["room_id"], "XXXXXXXX", headers={"X-Real-IP": f"10.0.0.{i}"}).status_code, 403)
            self.assertEqual(self.parol(j["room_id"], j["parol"], headers={"X-Real-IP": "10.0.0.99"}).status_code, 429)
            # IP: har xil xonalarga 5 xato → o'sha IP hamma xonada kutadi, boshqa IP yo'q
            j2 = self.invite(43, 44)
            for i in range(5):
                self.parol(f"xona{i}", "XXXXXXXX", headers={"X-Real-IP": "10.1.1.1", "X-Forwarded-For": f"9.9.9.{i}"})
            self.assertEqual(self.parol(j2["room_id"], j2["parol"], headers={"X-Real-IP": "10.1.1.1"}).status_code, 429)
            self.assertEqual(self.parol(j2["room_id"], j2["parol"], headers={"X-Real-IP": "10.1.1.2"}).status_code, 200)
            # 10 daqiqadan keyin ochiladi
            for v in game_parol._xatolar.values():
                v[1] -= game_parol.KUTISH
            self.assertEqual(self.parol(j["room_id"], j["parol"], headers={"X-Real-IP": "10.0.0.99"}).status_code, 200)

    def test_togri_parol_ip_xatolarini_ochirmaydi(self):
        """O'z xonasiga to'g'ri kirib, begona xonani cheksiz sinab bo'lmaydi"""
        meniki, begona = self.invite(43, 44), self.invite()
        for _ in range(4):
            self.parol(begona["room_id"], "XXXXXXXX")
        self.assertEqual(self.parol(meniki["room_id"], meniki["parol"]).status_code, 200)
        self.assertEqual(self.parol("boshqa", "XXXXXXXX").status_code, 403)
        self.assertEqual(self.parol("boshqa2", "XXXXXXXX").status_code, 429)

    def test_soxta_ip_sarlavhasi_railwaysiz_ishlamaydi(self):
        with mock.patch.dict(os.environ):
            os.environ.pop("RAILWAY_PROJECT_ID", None)
            os.environ.pop("RAILWAY_ENVIRONMENT", None)
            for i in range(5):
                self.parol(f"x{i}", "XXXXXXXX", headers={"X-Real-IP": f"1.1.1.{i}"})
            self.assertEqual(self.parol("x9", "XXXXXXXX", headers={"X-Real-IP": "1.1.1.9"}).status_code, 429)

    def test_ism_band_va_uchinchi_odam(self):
        j = self.invite()
        self.assertEqual(self.kir(j, 0).status_code, 200)
        self.assertEqual(self.kir(j, 0).status_code, 409)
        self.assertEqual(self.kir(j, 1).status_code, 200)
        r = self.parol(j["room_id"], j["parol"]).json()
        self.assertEqual([x["band"] for x in r["ismlar"]], [True, True])
        for kim in (0, 1):
            self.assertEqual(self.kir(j, kim).status_code, 409)
        self.assertEqual(self.kir(j, 2).status_code, 400)
        self.assertEqual(self.c.post("/api/game/parol/ism", json={"ticket": "soxta", "kim": 0}).status_code, 403)

    def test_men_emas(self):
        j = self.invite()
        tok = self.kir(j, 0).json()["token"]
        sid = self.oxirgi_sid()
        self.assertLessEqual(len(f"men_emas:{sid}"), 64)  # Telegram callback_data chegarasi
        with self.ws(tok, j["room_id"]) as w:
            self.assertFalse(self.c.post(f"/t/men_emas?sid={sid}&chat_id=43").json())  # boshqa odam bekor qila olmaydi
            self.assertEqual(self.c.get("/api/game/me", headers=self.h(tok)).status_code, 200)
            self.assertTrue(self.c.post(f"/t/men_emas?sid={sid}&chat_id=42").json())
            with self.assertRaises(WebSocketDisconnect) as e:
                w.receive_json()
            self.assertEqual(e.exception.code, 4010)
        for path in ("/api/game/me", "/api/game/state", "/api/game/home"):
            self.assertEqual(self.c.get(path, headers=self.h(tok)).status_code, 401, path)
        with self.assertRaises(WebSocketDisconnect):
            with self.ws(tok, j["room_id"]) as w:
                w.receive_json()
        self.assertEqual(self.kir(j, 0).status_code, 200)  # joy bo'shadi

    def test_token_faqat_shu_xona_va_faqat_oyin(self):
        j = self.invite()
        j2 = self.invite(42, 44)
        tok = self.kir(j, 0).json()["token"]
        h = self.h(tok)
        self.assertIsNone(auth.verify_token(tok))  # messenjer API'si
        self.assertIsNone(auth.verify_token(auth.create_room_ticket(j["room_id"])))
        self.assertIsNone(auth.verify_game_token(auth.create_room_ticket(j["room_id"])))
        self.assertEqual(self.c.post("/api/game/invite", headers=h, json={"to_chat_id": 44}).status_code, 403)
        self.assertEqual(self.c.post("/api/game/room/join", headers=h, json={"room_id": j2["room_id"]}).status_code, 403)
        self.assertEqual(self.c.get(f"/api/game/home?room={j2['room_id']}", headers=h).status_code, 403)
        self.assertEqual(self.c.get(f"/api/game/state?room={j2['room_id']}", headers=h).status_code, 403)
        with self.assertRaises(WebSocketDisconnect) as e:
            with self.ws(tok, j2["room_id"]) as w:
                w.receive_json()
        self.assertEqual(e.exception.code, 4003)

    def test_qayta_ulanish(self):
        j = self.invite()
        a, b = self.kir(j, 0).json()["token"], self.kir(j, 1).json()["token"]
        n = len(self.bot)
        with self.ws(b, j["room_id"]) as wb:
            for _ in range(2):  # sahifa yopilib, parolsiz qayta ochildi
                self.assertEqual(self.c.get("/api/game/me", headers=self.h(a)).json()["ism"], "Ali")
                with self.ws(a, j["room_id"]) as wa:
                    self.assertEqual(wb.receive_json(), {"t": "presence", "online": True})
                    self.assertEqual(wa.receive_json(), {"t": "presence", "online": True})
                self.assertEqual(wb.receive_json(), {"t": "presence", "online": False})
        self.assertEqual(len(self.bot), n)

    def test_yangi_taklif_eskisini_bekor_qiladi(self):
        j = self.invite()
        tok = self.kir(j, 0).json()["token"]
        with self.ws(tok, j["room_id"]) as w:
            j2 = self.invite(43, 42)  # teskari tomondan taklif ham
            with self.assertRaises(WebSocketDisconnect):
                w.receive_json()
        self.assertEqual(self.c.get("/api/game/me", headers=self.h(tok)).status_code, 401)
        self.assertEqual(self.parol(j["room_id"], j["parol"]).status_code, 403)
        self.assertEqual(self.parol(j2["room_id"], j2["parol"]).status_code, 200)

    def test_eskirgan_xona_tokeni(self):
        j = self.invite()
        tok = self.kir(j, 0).json()["token"]
        self.fake.rooms[j["room_id"]]["expires_at"] = datetime.now() - timedelta(seconds=1)
        self.assertEqual(self.c.get("/api/game/me", headers=self.h(tok)).status_code, 401)

    def test_parol_logga_chiqmaydi(self):
        out = io.StringIO()
        with redirect_stdout(out):
            j = self.invite()
            self.parol(j["room_id"], "XXXXXXXX")
            self.kir(j, 0)
        self.assertNotIn(j["parol"], out.getvalue())

    def test_eski_xona_muddatsiz_ishlaydi(self):
        """Yangilanishdan oldingi xona (parol va muddat yo'q): Telegram orqali ishlaydi, parol bilan ochilmaydi"""
        self.fake.rooms["ESKI"] = {"id": "ESKI", "player_a": 42, "player_b": 43, "status": "active"}
        t = auth.create_game_token(42)
        self.assertEqual(self.c.post("/api/game/room/join", headers=self.h(t), json={"room_id": "ESKI"}).status_code, 200)
        self.assertEqual(self.parol("ESKI", "").status_code, 403)


if __name__ == "__main__":
    unittest.main()
