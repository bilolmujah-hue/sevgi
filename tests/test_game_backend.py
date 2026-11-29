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
    HAVE_API = True
except ImportError:  # fastapi o'rnatilmagan muhitda API testlari o'tkazib yuboriladi
    HAVE_API = False


class FakeDB:
    def __init__(self):
        self.users = {42: {"chat_id": 42, "ism": "Ali"}, 43: {"chat_id": 43, "ism": "Malika"}}
        self.players = {}

    async def get_user(self, chat_id):
        return self.users.get(chat_id)

    async def ensure_player(self, chat_id):
        self.players.setdefault(chat_id, {"chat_id": chat_id, "avatar_json": None, "avatar_sig": None, "money": 50000})

    async def get_player(self, chat_id):
        return self.players.get(chat_id)

    async def save_avatar(self, chat_id, avatar, sig):
        for cid, p in self.players.items():
            if cid != chat_id and p["avatar_sig"] == sig:
                raise database.AvatarTaken()
        self.players.setdefault(chat_id, {"chat_id": chat_id, "money": 50000})
        self.players[chat_id].update(avatar_json=json.dumps(avatar), avatar_sig=sig)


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


if __name__ == "__main__":
    unittest.main()
