"""
O'yin backend testlari (unittest, tashqi xizmatlarsiz: baza soxta xotira bilan almashtiriladi).

Ishga tushirish (loyiha ildizidan):
    python -m unittest discover -s tests -v
"""

import hashlib
import hmac
import json
import os
import sys
import time
import unittest
from urllib.parse import urlencode

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
# config.py majburiy kalitlarsiz to'xtaydi: test qiymatlari
os.environ.update({"BOT_TOKEN": "123:TEST", "ADMIN_ID": "1", "DATABASE_URL": "postgresql://x/y", "JWT_SECRET": "test-secret"})

import auth  # noqa: E402
from game_avatar import AvatarError, avatar_signature, validate_avatar  # noqa: E402


def valid_avatar(**over):
    a = {
        "gender": "m", "skin": 3, "hairStyle": 2, "hairColor": 1, "faceWidth": 0, "faceLength": -2,
        "height": 4, "shoulders": 1, "weight": -3, "beard": 2, "top": 5, "bottomType": "shim", "bottom": 2,
        "shoes": 1, "glasses": 0, "watch": 1, "bag": 0, "doppi": 1, "romol": 0,
    }
    a.update(over)
    return a


def signed_init_data(user_id=42, token="123:TEST", age=0):
    fields = {"user": json.dumps({"id": user_id, "first_name": "Ali"}, separators=(",", ":")), "auth_date": str(int(time.time()) - age)}
    dcs = "\n".join(f"{k}={v}" for k, v in sorted(fields.items()))
    sk = hmac.new(b"WebAppData", token.encode(), hashlib.sha256).digest()
    return urlencode({**fields, "hash": hmac.new(sk, dcs.encode(), hashlib.sha256).hexdigest()})


class AvatarTests(unittest.TestCase):
    def test_valid(self):
        a = validate_avatar(valid_avatar())
        self.assertEqual(a["v"], 1)

    def test_unknown_fields_removed(self):
        a = validate_avatar(valid_avatar(hack="<script>", money=999999))
        self.assertNotIn("hack", a)
        self.assertNotIn("money", a)

    def test_missing_field(self):
        av = valid_avatar()
        del av["skin"]
        with self.assertRaises(AvatarError):
            validate_avatar(av)

    def test_out_of_range_and_types(self):
        for bad in ({"skin": 99}, {"height": -11}, {"gender": "x"}, {"top": "5"}, {"watch": True}, {"bottomType": "shorts"}):
            with self.subTest(bad=bad), self.assertRaises(AvatarError):
                validate_avatar(valid_avatar(**bad))

    def test_beard_only_male(self):
        with self.assertRaises(AvatarError):
            validate_avatar(valid_avatar(gender="f", beard=1))
        self.assertEqual(validate_avatar(valid_avatar(gender="f", beard=0))["gender"], "f")

    def test_headwear_exclusive(self):
        with self.assertRaises(AvatarError):
            validate_avatar(valid_avatar(doppi=1, romol=3))

    def test_signature_stable_and_distinct(self):
        a = validate_avatar(valid_avatar())
        b = validate_avatar(dict(reversed(list(valid_avatar().items()))))
        self.assertEqual(avatar_signature(a), avatar_signature(b))
        self.assertNotEqual(avatar_signature(a), avatar_signature(validate_avatar(valid_avatar(skin=4))))


class TokenTests(unittest.TestCase):
    def test_game_token_roundtrip(self):
        self.assertEqual(auth.verify_game_token(auth.create_game_token(42)), 42)

    def test_game_token_rejected_by_messenger(self):
        # Parolsiz olingan o'yin tokeni messenjerga kirita olmasligi shart
        self.assertIsNone(auth.verify_token(auth.create_game_token(42)))

    def test_messenger_token_rejected_by_game(self):
        self.assertIsNone(auth.verify_game_token(auth.create_token(42)))
        self.assertEqual(auth.verify_token(auth.create_token(42)), 42)

    def test_init_data(self):
        self.assertEqual(auth.verify_telegram_init_data(signed_init_data(), "123:TEST")["id"], 42)
        self.assertIsNone(auth.verify_telegram_init_data(signed_init_data(token="999:BAD"), "123:TEST"))
        self.assertIsNone(auth.verify_telegram_init_data(signed_init_data(age=90000), "123:TEST"))


# ------------------------------------------------------------------ API (soxta baza bilan)

try:
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    import game_api
    import database
    from fake_db import FakeDB
    HAVE_API = True
except ImportError:  # fastapi o'rnatilmagan muhitda API testlari o'tkazib yuboriladi
    HAVE_API = False


@unittest.skipUnless(HAVE_API, "fastapi yo'q")
class ApiTests(unittest.TestCase):
    def setUp(self):
        self.fake = FakeDB()
        game_api.db = self.fake
        app = FastAPI()
        app.include_router(game_api.router)
        self.c = TestClient(app)

    def login(self, uid):
        r = self.c.post("/api/game/session", json={"init_data": signed_init_data(uid)})
        self.assertEqual(r.status_code, 200, r.text)
        return {"Authorization": "Bearer " + r.json()["token"]}

    def test_session_requires_valid_init_data(self):
        r = self.c.post("/api/game/session", json={"init_data": signed_init_data(token="9:BAD")})
        self.assertEqual(r.status_code, 401)

    def test_session_requires_registered_user(self):
        r = self.c.post("/api/game/session", json={"init_data": signed_init_data(77)})
        self.assertEqual(r.status_code, 403)

    def test_first_login_has_no_avatar_then_saved(self):
        h = self.login(42)
        self.assertIsNone(self.c.get("/api/game/me", headers=h).json()["avatar"])
        r = self.c.put("/api/game/avatar", headers=h, json={"avatar": valid_avatar()})
        self.assertEqual(r.status_code, 200, r.text)
        me = self.c.get("/api/game/me", headers=h).json()
        self.assertEqual(me["avatar"]["skin"], 3)
        # keyingi kirishda avatar qaytadi (tanlash ekrani chiqmaydi)
        r = self.c.post("/api/game/session", json={"init_data": signed_init_data(42)})
        self.assertEqual(r.json()["avatar"]["hairStyle"], 2)

    def test_two_players_cannot_look_identical(self):
        h1 = self.login(42)
        h2 = self.login(43)
        self.assertEqual(self.c.put("/api/game/avatar", headers=h1, json={"avatar": valid_avatar()}).status_code, 200)
        r = self.c.put("/api/game/avatar", headers=h2, json={"avatar": valid_avatar()})
        self.assertEqual(r.status_code, 409)
        self.assertEqual(self.c.put("/api/game/avatar", headers=h2, json={"avatar": valid_avatar(hairColor=2)}).status_code, 200)
        # o'zi o'z ko'rinishini qayta saqlashi mumkin
        self.assertEqual(self.c.put("/api/game/avatar", headers=h1, json={"avatar": valid_avatar()}).status_code, 200)

    def test_invalid_avatar_400_and_auth_401(self):
        h = self.login(42)
        self.assertEqual(self.c.put("/api/game/avatar", headers=h, json={"avatar": valid_avatar(skin=50)}).status_code, 400)
        self.assertEqual(self.c.put("/api/game/avatar", json={"avatar": valid_avatar()}).status_code, 401)
        bad = {"Authorization": "Bearer " + auth.create_token(42)}  # messenjer tokeni
        self.assertEqual(self.c.get("/api/game/me", headers=bad).status_code, 401)


class RoomTests(unittest.TestCase):
    """Birga o'ynash: taklif → qabul → bitta xona; begona kira olmaydi; rad; muddat"""

    def setUp(self):
        self.fake = FakeDB()
        game_api.db = self.fake
        game_api._last_invite_at.clear()
        game_api._bot_username = "test_bot"
        game_api.GAME_APP_SHORT_NAME = ""
        game_api.config.GAME_URL = "https://game.example/"
        self.sent = []
        self.bot_msgs = []

        async def bot_send(chat_id, text, markup):
            self.bot_msgs.append((chat_id, text, markup))
            return True

        game_api._bot_send = bot_send

        async def send(chat_id, data):
            self.sent.append((chat_id, data))

        game_api.set_messenger_sender(send)
        app = FastAPI()
        app.include_router(game_api.router)
        # Kontekst ichida: bitta doimiy event loop (taklif muddati taymeri fon vazifasi sifatida ishlaydi)
        self.c = TestClient(app)
        self.c.__enter__()
        self.addCleanup(self.c.__exit__, None, None, None)

    def msg_h(self, uid):
        return {"Authorization": "Bearer " + auth.create_token(uid)}  # messenjer tokeni

    def game_h(self, uid):
        r = self.c.post("/api/game/session", json={"init_data": signed_init_data(uid)})
        return {"Authorization": "Bearer " + r.json()["token"]}, r.json()["token"]

    def invite(self, a=42, b=43):
        r = self.c.post("/api/game/invite", headers=self.msg_h(a), json={"to_chat_id": b})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def test_invite_web_app_fallback_without_mini_app(self):
        """Mini App (BotFather) sozlanmagan: t.me havola YO'Q, ikkala tomonga web_app tugmali xabar"""
        j = self.invite()
        self.assertIsNone(j["link"])
        self.assertEqual(j["web_url"], f"https://game.example/?room={j['room_id']}")
        self.assertTrue(any(cid == 43 and d["type"] == "game_invite" and d["from_ism"] == "Ali" and d["web_url"] == j["web_url"] for cid, d in self.sent))
        to = {cid: m for cid, _, m in self.bot_msgs}
        self.assertEqual(set(to), {42, 43})
        for cid in (42, 43):
            rows = to[cid].inline_keyboard
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0][0].web_app.url, j["web_url"])
            self.assertIsNone(rows[0][0].url)

    def test_invite_mini_app_link_when_configured(self):
        game_api.GAME_APP_SHORT_NAME = "shahar"
        j = self.invite()
        self.assertEqual(j["link"], f"https://t.me/test_bot/shahar?startapp=room_{j['room_id']}")
        rows = {cid: m for cid, _, m in self.bot_msgs}[43].inline_keyboard
        self.assertEqual(rows[0][0].web_app.url, j["web_url"])  # web_app tugmasi baribir birinchi
        self.assertEqual(rows[1][0].url, j["link"])

    def test_invite_no_tme_when_get_me_fails(self):
        game_api.GAME_APP_SHORT_NAME = "shahar"
        game_api._bot_username = None

        async def broken():
            raise RuntimeError("bot yo'q")

        orig = game_api._get_bot
        game_api._get_bot = broken
        self.addCleanup(setattr, game_api, "_get_bot", orig)
        j = self.invite()
        self.assertIsNone(j["link"])
        self.assertTrue(j["web_url"].endswith(j["room_id"]))

    def test_invite_rules(self):
        self.assertEqual(self.c.post("/api/game/invite", headers=self.msg_h(42), json={"to_chat_id": 42}).status_code, 400)
        self.assertEqual(self.c.post("/api/game/invite", headers=self.msg_h(42), json={"to_chat_id": 999}).status_code, 404)
        self.fake.blocks.add((43, 42))
        self.assertEqual(self.c.post("/api/game/invite", headers=self.msg_h(42), json={"to_chat_id": 43}).status_code, 403)
        # o'yin tokeni bilan taklif qilib bo'lmaydi (faqat messenjerdan), 401 emas 403 (messenjer logout qilmasin)
        gh, _ = self.game_h(42)
        self.assertEqual(self.c.post("/api/game/invite", headers=gh, json={"to_chat_id": 44}).status_code, 403)

    def test_rate_limit(self):
        self.invite(42, 43)
        self.assertEqual(self.c.post("/api/game/invite", headers=self.msg_h(42), json={"to_chat_id": 44}).status_code, 429)

    def test_accept_flow_and_ws_relay(self):
        room = self.invite()["room_id"]
        ha, ta = self.game_h(42)
        hb, tb = self.game_h(43)
        ja = self.c.post("/api/game/room/join", headers=ha, json={"room_id": room}).json()
        self.assertEqual((ja["role"], ja["status"]), ("inviter", "waiting"))
        self.assertGreater(ja["expires_in"], 290)
        with self.c.websocket_connect(f"/api/game/ws?token={ta}&room={room}") as wa:
            jb = self.c.post("/api/game/room/join", headers=hb, json={"room_id": room}).json()
            self.assertEqual((jb["role"], jb["status"], jb["partner"]["ism"]), ("invitee", "active", "Ali"))
            self.assertEqual(wa.receive_json(), {"t": "accepted"})
            with self.c.websocket_connect(f"/api/game/ws?token={tb}&room={room}") as wb:
                self.assertEqual(wa.receive_json(), {"t": "presence", "online": True})
                self.assertEqual(wb.receive_json(), {"t": "presence", "online": True})
                state = '{"t":"s","p":[1,0,2],"r":0.5,"v":1.4}'
                wb.send_text(state)
                self.assertEqual(wa.receive_text(), state)
                wa.send_text('{"t":"act","k":"req","id":1,"act":"hug"}')
                self.assertEqual(wb.receive_json()["act"], "hug")
                # noma'lum turlar va juda katta xabarlar uzatilmaydi
                wa.send_text('{"t":"admin","x":1}')
                wa.send_text('{"t":"s","pad":"' + "x" * 2000 + '"}')
                wa.send_text('{"t":"ping"}')
                self.assertEqual(wa.receive_json(), {"t": "pong"})
            self.assertEqual(wa.receive_json(), {"t": "presence", "online": False})

    def test_stranger_cannot_join_or_connect(self):
        room = self.invite()["room_id"]
        hc, tc = self.game_h(44)
        self.assertEqual(self.c.post("/api/game/room/join", headers=hc, json={"room_id": room}).status_code, 403)
        with self.assertRaises(Exception):
            with self.c.websocket_connect(f"/api/game/ws?token={tc}&room={room}") as w:
                w.receive_json()
        # messenjer tokeni bilan o'yin WS'iga ham kirib bo'lmaydi
        with self.assertRaises(Exception):
            with self.c.websocket_connect(f"/api/game/ws?token={auth.create_token(42)}&room={room}") as w:
                w.receive_json()

    def test_decline_notifies_inviter(self):
        room = self.invite()["room_id"]
        ha, ta = self.game_h(42)
        with self.c.websocket_connect(f"/api/game/ws?token={ta}&room={room}") as wa:
            r = self.c.post("/api/game/invite/decline", headers=self.msg_h(43), json={"room_id": room})
            self.assertEqual(r.json()["status"], "declined")
            self.assertEqual(wa.receive_json(), {"t": "declined"})
        hb, _ = self.game_h(43)
        self.assertEqual(self.c.post("/api/game/room/join", headers=hb, json={"room_id": room}).status_code, 410)
        # faqat taklif qilingan odam rad eta oladi
        room2 = self.invite(43, 44)["room_id"]
        self.assertEqual(self.c.post("/api/game/invite/decline", headers=self.msg_h(42), json={"room_id": room2}).status_code, 404)

    def test_expiry(self):
        game_api.INVITE_TTL = 1
        try:
            room = self.invite()["room_id"]
            ha, ta = self.game_h(42)
            with self.c.websocket_connect(f"/api/game/ws?token={ta}&room={room}") as wa:
                self.assertEqual(wa.receive_json(), {"t": "expired"})
            self.assertTrue(any(cid == 43 and d["type"] == "game_invite_expired" for cid, d in self.sent))
            hb, _ = self.game_h(43)
            self.assertEqual(self.c.post("/api/game/room/join", headers=hb, json={"room_id": room}).status_code, 410)
        finally:
            game_api.INVITE_TTL = 300


if __name__ == "__main__":
    unittest.main()


@unittest.skipUnless(HAVE_API, "fastapi yo'q")
class EconomyTests(unittest.TestCase):
    """Pul faqat serverda: narx/mukofot katalogdan, ish vaqti tekshiriladi, har o'zgarish yoziladi"""

    def setUp(self):
        import game_economy
        from datetime import timedelta
        self.econ = game_economy
        self.td = timedelta
        self.fake = FakeDB()
        game_api.db = self.fake
        app = FastAPI()
        app.include_router(game_api.router)
        app.include_router(game_economy.router)
        self.c = TestClient(app)

    def h(self, uid):
        return {"Authorization": "Bearer " + auth.create_game_token(uid)}

    def money(self, uid):
        return self.c.get("/api/game/state", headers=self.h(uid)).json()["money"]

    def test_welcome_bonus_once_and_logged(self):
        m1 = self.money(42)
        self.assertEqual(m1, 50000 + self.econ.WELCOME_BONUS)
        self.assertEqual(self.money(42), m1)
        self.assertEqual(sum(1 for t in self.fake.transactions if t["chat_id"] == 42), 1)

    def test_food_price_from_server_and_hunger(self):
        m = self.money(42)
        self.fake.players[42]["hunger"] = 30
        r = self.c.post("/api/game/food", headers=self.h(42), json={"place": "cafe", "item": "osh", "price": 1})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["money"], m - 35000)  # klient yuborgan narx e'tiborsiz
        self.assertGreater(r.json()["needs"]["hunger"], 80)
        self.assertEqual(self.c.post("/api/game/food", headers=self.h(42), json={"place": "cafe", "item": "pizza"}).status_code, 400)

    def test_not_enough_money(self):
        self.money(42)
        self.fake.players[42]["money"] = 1000
        self.assertEqual(self.c.post("/api/game/car/buy", headers=self.h(42), json={"model": "malibu", "color": "#1b1d21"}).status_code, 402)
        self.assertEqual(self.fake.players[42]["money"], 1000)
        self.assertEqual(self.c.post("/api/game/car/buy", headers=self.h(42), json={"model": "ferrari", "color": "#1b1d21"}).status_code, 400)

    def test_buy_car(self):
        self.money(42)
        self.fake.players[42]["money"] = m = 5_000_000
        r = self.c.post("/api/game/car/buy", headers=self.h(42), json={"model": "spark", "color": "#4f86b8"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["money"], m - self.econ.CARS["spark"])
        st = self.c.get("/api/game/state", headers=self.h(42)).json()
        self.assertEqual(st["vehicles"][0]["model"], "spark")

    def test_job_too_fast_rejected_then_valid(self):
        self.money(42)
        j = self.c.post("/api/game/jobs/start", headers=self.h(42), json={"type": "taxi"}).json()
        self.assertGreater(j["distance"], 60)
        r = self.c.post("/api/game/jobs/finish", headers=self.h(42), json={"job_id": j["id"]})
        self.assertEqual(r.status_code, 422)  # darhol tugatib bo'lmaydi (teleport)
        j = self.c.post("/api/game/jobs/start", headers=self.h(42), json={"type": "taxi"}).json()
        self.fake.jobs[-1]["started_at"] -= self.td(seconds=j["distance"] / 10)
        m = self.money(42)
        r = self.c.post("/api/game/jobs/finish", headers=self.h(42), json={"job_id": j["id"]})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["money"], m + j["reward"])
        # ikkinchi marta shu ishni topshirib bo'lmaydi
        self.assertEqual(self.c.post("/api/game/jobs/finish", headers=self.h(42), json={"job_id": j["id"]}).status_code, 404)

    def test_property_alone_and_with_partner(self):
        price = self.econ.PROPERTIES["apt-5-18"]["price"]
        for u in (42, 43):
            self.money(u)
            self.fake.players[u]["money"] = 10_000_000
        # yolg'iz: pul yetmaydi
        self.assertEqual(self.c.post("/api/game/property/buy", headers=self.h(42), json={"key": "apt-5-18"}).status_code, 402)
        room = "R1"
        self.fake.rooms[room] = {"id": room, "player_a": 42, "player_b": 43, "status": "active"}
        r = self.c.post("/api/game/property/buy", headers=self.h(42), json={"key": "apt-5-18", "room_id": room, "with_partner": True})
        self.assertEqual(r.status_code, 200, r.text)
        oid = r.json()["offer_id"]
        # begona taklifga javob bera olmaydi
        self.assertEqual(self.c.post("/api/game/property/offer", headers=self.h(44), json={"offer_id": oid, "accept": True}).status_code, 404)
        r = self.c.post("/api/game/property/offer", headers=self.h(43), json={"offer_id": oid, "accept": True})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.fake.players[42]["money"], 10_000_000 - (price - price // 2))
        self.assertEqual(self.fake.players[43]["money"], 10_000_000 - price // 2)
        st = self.c.get("/api/game/state", headers=self.h(43)).json()
        self.assertEqual(st["properties"][0]["key"], "apt-5-18")
        # uxlash: egasi bo'lgan uyda ishlaydi, boshqa uyda yo'q
        self.assertEqual(self.c.post("/api/game/sleep", headers=self.h(43), json={"key": "apt-5-18"}).status_code, 200)
        self.assertEqual(self.c.post("/api/game/sleep", headers=self.h(44), json={"key": "apt-5-18"}).status_code, 403)

    def test_clothes_only_in_shop_and_paid(self):
        h = self.h(42)
        self.money(42)
        self.assertEqual(self.c.put("/api/game/avatar", headers=h, json={"avatar": valid_avatar()}).status_code, 200)
        # yaratish ekranida kiyim tekin o'zgarmaydi
        self.assertEqual(self.c.put("/api/game/avatar", headers=h, json={"avatar": valid_avatar(top=9)}).status_code, 402)
        self.assertEqual(self.c.put("/api/game/avatar", headers=h, json={"avatar": valid_avatar(hairColor=4)}).status_code, 200)
        m = self.money(42)
        r = self.c.post("/api/game/shop/clothes", headers=h, json={"avatar": valid_avatar(hairColor=4, top=9, shoes=3)})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["cost"], self.econ.CLOTH_PRICES["top"] + self.econ.CLOTH_PRICES["shoes"])
        self.assertEqual(r.json()["money"], m - r.json()["cost"])
        # do'konda soch/yuz o'zgarmaydi
        self.assertEqual(self.c.post("/api/game/shop/clothes", headers=h, json={"avatar": valid_avatar(hairColor=1, top=9, shoes=3)}).status_code, 400)
