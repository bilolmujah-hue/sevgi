"""
Uy hayoti backend testlari: bepul kvartira, mezbon uyi, bezash, shkaf, oshxona, sovg'a, selfi.

    python -m unittest discover -s tests -v
"""

import base64
import json
import os
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.update({"BOT_TOKEN": "123:TEST", "ADMIN_ID": "1", "DATABASE_URL": "postgresql://x/y", "JWT_SECRET": "test-secret"})

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import auth  # noqa: E402
import game_api  # noqa: E402
import game_economy  # noqa: E402
import game_home  # noqa: E402
from fake_db import FakeDB  # noqa: E402


def valid_avatar(**over):
    a = {
        "gender": "m", "skin": 3, "hairStyle": 2, "hairColor": 1, "faceWidth": 0, "faceLength": -2,
        "height": 4, "shoulders": 1, "weight": -3, "beard": 2, "top": 5, "bottomType": "shim", "bottom": 2,
        "shoes": 1, "glasses": 0, "watch": 0, "bag": 0, "doppi": 0, "romol": 0,
    }
    a.update(over)
    return a


class HomeTests(unittest.TestCase):
    def setUp(self):
        self.fake = FakeDB()
        game_api.db = self.fake
        game_home._cooldowns.clear()
        game_home._dishes.clear()
        game_home._cooking.clear()
        app = FastAPI()
        app.include_router(game_api.router)
        app.include_router(game_economy.router)
        app.include_router(game_home.router)
        self.c = TestClient(app)

    def h(self, uid):
        return {"Authorization": "Bearer " + auth.create_game_token(uid)}

    def home(self, uid, room=""):
        r = self.c.get(f"/api/game/home?room={room}", headers=self.h(uid))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def active_room(self):
        self.fake.rooms["R1"] = {"id": "R1", "player_a": 42, "player_b": 43, "status": "active"}
        return "R1"

    def test_radio_room_permissions(self):
        import tempfile
        from unittest.mock import patch
        from home_radio import control
        room = self.active_room()
        hm = self.home(42,room)["home"]
        path = f"/api/game/home/radio?home_id={hm['id']}&room={room}"
        with tempfile.TemporaryDirectory() as tmp, patch.dict(os.environ, SEVGI_RADIO_DIR=tmp):
            self.assertEqual(self.c.get(path).status_code,401)
            self.assertEqual(self.c.get(path,headers=self.h(44)).status_code,403)
            r=self.c.post(path+"&action=play&uid=1",headers=self.h(43))
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(self.c.get(path,headers=self.h(42)).json()["stamp"],control(42)["stamp"])
            upload=path.replace("radio?","radio/file?")+"&name=a.mp3"
            self.assertEqual(self.c.post(upload,content=b"invalid",headers=self.h(43)).status_code,400)
            self.assertEqual(self.c.post(upload,content=b"invalid",headers=self.h(44)).status_code,403)
            self.assertEqual(self.c.post(path+"&action=remove&uid=2",headers=self.h(43)).status_code,403)
            # sherik hali kirmagan: uy egasi radiosini ishlatadi, taklif qilingan odam esa kirgach
            self.fake.rooms[room]["status"]="waiting"
            self.assertEqual(self.c.get(path,headers=self.h(42)).status_code,200)
            self.assertEqual(self.c.get(path,headers=self.h(43)).status_code,403)
            self.fake.rooms[room]["status"]="closed"
            self.assertEqual(self.c.get(path,headers=self.h(42)).status_code,403)
            self.assertEqual(self.c.get(path,headers=self.h(43)).status_code,403)

    def test_radio_without_folder_uses_database(self):
        from unittest.mock import patch
        room = self.active_room()
        hm = self.home(42, room)["home"]
        q = f"home_id={hm['id']}&room={room}"
        path, file = f"/api/game/home/radio?{q}", f"/api/game/home/radio/file?{q}"
        # haqiqiy MP3 freymlari (128 kbit/s, 44.1 kHz): tekshiruv ham ishlaydi
        song = (b"\xff\xfb\x90\x00" + bytes(413)) * 4
        env = {k: v for k, v in os.environ.items() if k != "SEVGI_RADIO_DIR"}
        for extra in ({}, {"SEVGI_RADIO_DIR": ""}):
            with patch.dict(os.environ, {**env, **extra}, clear=True):
                self.assertEqual(self.c.get(path, headers=self.h(42)).status_code, 200)
        with patch.dict(os.environ, env, clear=True):
            r = self.c.post(file + "&name=qoshiq.mp3", content=song, headers=self.h(43))
            self.assertEqual(r.status_code, 200, r.text)
            uid = r.json()["songs"][0]["uid"]
            self.assertEqual(r.json()["songs"][0]["title"], "qoshiq")
            self.assertEqual(len(self.fake.radio_songs), 1)
            for uid_ in (42, 43):
                got = self.c.get(file + "&uid=" + uid, headers=self.h(uid_))
                self.assertEqual((got.status_code, got.content, got.headers["content-type"]), (200, song, "audio/mpeg"))
                self.assertEqual(got.headers["cache-control"], "private, no-store")
            self.assertEqual(self.c.get(file + "&uid=" + uid).status_code, 401)
            self.assertEqual(self.c.get(file + "&uid=" + uid, headers=self.h(44)).status_code, 403)
            # begona o'z uyi orqali ham birovning qo'shig'ini ololmaydi
            begona = self.home(44)["home"]["id"]
            self.assertEqual(self.c.get(f"/api/game/home/radio/file?home_id={begona}&uid={uid}", headers=self.h(44)).status_code, 404)
            self.assertEqual(self.c.post(file + "&name=a.mp3", content=b"invalid", headers=self.h(43)).status_code, 400)
            with patch("home_radio.HOME_LIMIT", len(song) * 2 - 1):
                r = self.c.post(file + "&name=b.mp3", content=song, headers=self.h(42))
                self.assertEqual(r.status_code, 400)
                self.assertIn("100 MB", r.json()["detail"])
            self.assertEqual(self.c.post(path + "&action=play&uid=" + uid, headers=self.h(43)).json()["uid"], uid)
            self.assertTrue(self.c.get(path, headers=self.h(42)).json()["playing"])
            self.assertEqual(self.c.post(path + "&action=remove&uid=" + uid, headers=self.h(43)).status_code, 403)
            r = self.c.post(path + "&action=remove&uid=" + uid, headers=self.h(42)).json()
            self.assertEqual((r["songs"], r["uid"], r["playing"]), ([], "0", False))

    def test_starter_home_free_and_once(self):
        j = self.home(42)
        self.assertTrue(j["home"]["mine"])
        self.assertEqual(j["home"]["key"], "apt-5-18")
        self.assertGreaterEqual(len(j["home"]["items"]), 8)
        self.home(42)
        self.assertEqual(sum(1 for r in self.fake.properties if r["owner_chat_id"] == 42), 1)
        st = self.c.get("/api/game/state", headers=self.h(42)).json()
        self.assertTrue(any(p["key"] == "apt-5-18" and p["owner"] for p in st["properties"]))
        self.assertEqual(st["money"], 50000 + game_economy.WELCOME_BONUS)  # kvartira bepul
        self.assertIn("mood", st["needs"])

    def test_old_home_gets_suzani_without_losing_items(self):
        old = [
            {"id": 1, "paid": False, "kind": "sofa_big", "x": 13.0, "z": -3.9, "r": 0},
            {"id": 2, "paid": False, "kind": "painting_registon", "x": 13.0, "z": -4.93, "r": 0},
            {"id": 3, "paid": True, "kind": "lamp", "x": 9.8, "z": -4.2, "r": 0},
        ]
        f = game_home._furniture({"furniture_json": json.dumps({"items": old, "gifts": [], "next": 4})})
        self.assertEqual([(i["id"], i["kind"]) for i in f["items"]], [(1, "sofa_big"), (2, "painting_registon"), (3, "lamp"), (4, "suzani")])
        self.assertEqual(f["next"], 5)
        # o'yinchi so'zanani sotsa, qayta paydo bo'lmaydi; rasmni o'zi ko'chirgan bo'lsa, tegilmaydi
        f["items"] = [i for i in f["items"] if i["kind"] != "suzani"]
        self.assertEqual(len(game_home._furniture({"furniture_json": json.dumps(f)})["items"]), 3)
        old[1]["x"] = 11.0
        g = game_home._furniture({"furniture_json": json.dumps({"items": old, "gifts": [], "next": 4})})
        self.assertEqual(g["items"], old)

    def test_room_uses_inviter_home(self):
        room = self.active_room()
        a = self.home(42, room)["home"]
        b = self.home(43, room)["home"]
        self.assertEqual(a["id"], b["id"])
        self.assertEqual(b["owner"], 42)
        self.assertFalse(b["mine"])
        self.assertTrue(b["editable"])  # xonadagi sherik ham bezay oladi
        self.assertNotEqual(self.home(43)["home"]["id"], a["id"])  # yolg'iz — o'z uyi

    def test_layout_validation_and_stranger(self):
        hm = self.home(42)["home"]
        it = hm["items"][0]
        ok = self.c.post("/api/game/home/layout", headers=self.h(42), json={"home_id": hm["id"], "items": [{"id": it["id"], "x": 12.0, "z": -2.0, "r": 3}]})
        self.assertEqual(ok.status_code, 200, ok.text)
        self.assertEqual(json.loads(self.fake.properties[0]["furniture_json"])["items"][0]["r"], 3)
        out = self.c.post("/api/game/home/layout", headers=self.h(42), json={"home_id": hm["id"], "items": [{"id": it["id"], "x": 40.0, "z": -2.0}]})
        self.assertEqual(out.status_code, 400)
        self.home(44)
        stranger = self.c.post("/api/game/home/layout", headers=self.h(44), json={"home_id": hm["id"], "items": []})
        self.assertEqual(stranger.status_code, 403)

    def test_door_clearance_even_when_rotated(self):
        hm = self.home(42)["home"]
        plant = next(it for it in hm["items"] if it["kind"] == "plant")
        for x, z in [(6.89, -1.42), (7.5, -5.8), (6.6, -3), (17.4, -3.15), (16, -4.4)]:
            data = {"home_id": hm["id"], "items": [{"id": plant["id"], "x": x, "z": z, "r": 1}]}
            r = self.c.post("/api/game/home/layout", headers=self.h(42), json=data)
            self.assertEqual(r.status_code, 400, r.text)
            self.assertIn("eshik", r.json()["detail"])
        self.assertEqual(self.home(42)["home"]["items"], hm["items"])

    def test_delivery_stays_in_storage_until_placed(self):
        hm = self.home(42)["home"]
        req = {"home_id": hm["id"], "kind": "plant", "delivery": True}
        buy = self.c.post("/api/game/home/buy", headers=self.h(42), json=req)
        self.assertEqual(buy.status_code, 200, buy.text)
        item = buy.json()["item"]
        self.assertTrue(item["stored"])
        self.assertEqual(self.home(42)["home"]["items"][:-1], hm["items"])
        place = {"home_id": hm["id"], "items": [{"id": item["id"], "x": 10, "z": 0, "r": 0}]}
        self.assertEqual(self.c.post("/api/game/home/layout", headers=self.h(44), json=place).status_code, 403)
        r = self.c.post("/api/game/home/layout", headers=self.h(42), json=place)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertNotIn("stored", self.home(42)["home"]["items"][-1])

    def test_buy_and_sell_furniture(self):
        hm = self.home(42)["home"]
        m0 = self.fake.players[42]["money"]
        r = self.c.post("/api/game/home/buy", headers=self.h(42), json={"home_id": hm["id"], "kind": "plant", "x": 10, "z": 0})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["money"], m0 - game_home.FURNITURE["plant"]["price"])
        new_id = r.json()["item"]["id"]
        s = self.c.post("/api/game/home/sell", headers=self.h(42), json={"home_id": hm["id"], "item_id": new_id})
        self.assertEqual(s.json()["refund"], game_home.FURNITURE["plant"]["price"] // 2)
        s2 = self.c.post("/api/game/home/sell", headers=self.h(42), json={"home_id": hm["id"], "item_id": hm["items"][0]["id"]})
        self.assertEqual(s2.json()["refund"], 0)  # bepul mebelni sotib pul ishlab bo'lmaydi
        self.assertEqual(self.c.post("/api/game/home/buy", headers=self.h(42), json={"home_id": hm["id"], "kind": "ferrari"}).status_code, 400)

    def test_wardrobe_owned_only_and_mirror(self):
        self.home(42)
        av = valid_avatar()
        self.assertEqual(self.c.put("/api/game/avatar", headers=self.h(42), json={"avatar": av}).status_code, 200)
        ok = self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**av, "top": 13, "outer": 1, "outerColor": 4}})
        self.assertEqual(ok.status_code, 200, ok.text)
        cur = {**av, "top": 13, "outer": 1, "outerColor": 4}
        self.assertEqual(self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**cur, "top": 9}}).status_code, 402)
        self.assertEqual(self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**cur, "hairStyle": 7}}).status_code, 400)
        self.assertEqual(self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**cur, "hairStyle": 7}, "mirror": True}).status_code, 200)
        self.assertEqual(self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**cur, "hairStyle": 7, "skin": 8}, "mirror": True}).status_code, 400)

    def test_obraz_free_and_moylov_only_at_mirror(self):
        self.home(42)
        self.assertEqual(self.c.put("/api/game/avatar", headers=self.h(42), json={"avatar": valid_avatar()}).status_code, 200)
        av = self.c.get("/api/game/me", headers=self.h(42)).json()["avatar"]
        self.assertEqual((av["obraz"], av["moylov"]), (1, 1))  # eski avatarlar standart qiymat oladi
        r = self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**av, "obraz": 3}})
        self.assertEqual(r.status_code, 200, r.text)
        av = r.json()["avatar"]
        self.assertEqual(av["obraz"], 3)
        self.assertEqual(self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**av, "obraz": 4}}).status_code, 400)
        self.assertEqual(self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**av, "moylov": 0}}).status_code, 400)
        self.assertEqual(self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**av, "moylov": 0}, "mirror": True}).status_code, 200)

    def test_shop_purchase_goes_to_wardrobe(self):
        self.home(42)
        av = valid_avatar()
        self.c.put("/api/game/avatar", headers=self.h(42), json={"avatar": av})
        r = self.c.post("/api/game/shop/clothes", headers=self.h(42), json={"avatar": {**av, "top": 9}})
        self.assertEqual(r.status_code, 200, r.text)
        back = self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**av, "top": 5}})
        self.assertEqual(back.status_code, 200, back.text)
        again = self.c.post("/api/game/wardrobe", headers=self.h(42), json={"avatar": {**av, "top": 9}})
        self.assertEqual(again.status_code, 200, again.text)  # sotib olingan kiyim endi shkafda

    def test_cart_checkout_shared_pantry_and_access(self):
        room = self.active_room()
        hm = self.home(42, room)["home"]
        b = self.home(43, room)
        data = {"room_id": room, "home_id": hm["id"], "order": "test-order-1234", "cart":{"sabzi":2}}
        def pay(uid):
            return self.c.post("/api/game/shop/checkout", headers=self.h(uid), json=data)
        self.assertEqual(pay(44).status_code, 403)
        for _ in range(2):
            r = pay(43)
            self.assertEqual(r.status_code, 200, r.text)
            self.assertEqual(r.json()["money"], b["money"] - 3000)
            self.assertEqual(r.json()["bag"], {"sabzi": 2})
        self.assertEqual(self.home(42,room)["home"]["bag"], {})
        self.assertEqual(self.c.post("/api/game/home/unpack",headers=self.h(43),json=data).status_code,200)
        self.assertEqual(self.home(42,room)["home"]["stock"]["sabzi"],hm["stock"]["sabzi"]+2)

    def test_cook_and_eat_together(self):
        room = self.active_room()
        self.home(42, room)
        self.fake.players[42]["hunger"] = 20
        self.c.get("/api/game/state", headers=self.h(43))
        self.fake.players[43]["hunger"] = 20
        r = self.c.post("/api/game/home/cook/start", headers=self.h(42), json={"dish": "tuxum", "room_id": room})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(self.c.post("/api/game/home/cook/finish", headers=self.h(42), json={"quality": 1, "room_id": room}).status_code, 422)
        game_home._cooking[42]["t"] -= 30
        dish = self.c.post("/api/game/home/cook/finish", headers=self.h(42), json={"quality": 0.8, "room_id": room}).json()["dish"]
        self.assertEqual(dish["portions"], 2)
        e1 = self.c.post("/api/game/home/eat", headers=self.h(42), json={"room_id": room})
        e2 = self.c.post("/api/game/home/eat", headers=self.h(43), json={"room_id": room})
        self.assertEqual((e1.status_code, e2.status_code), (200, 200))
        self.assertGreater(e2.json()["needs"]["hunger"], 20)
        self.assertEqual(self.c.post("/api/game/home/eat", headers=self.h(43), json={"room_id": room}).status_code, 404)

    def test_act_cooldown_and_mood(self):
        self.home(42)
        r = self.c.post("/api/game/home/act", headers=self.h(42), json={"kind": "shower"})
        self.assertEqual(r.status_code, 200, r.text)
        self.assertGreater(r.json()["needs"]["mood"], 70)
        self.assertEqual(self.c.post("/api/game/home/act", headers=self.h(42), json={"kind": "shower"}).status_code, 429)
        self.assertEqual(self.c.post("/api/game/home/act", headers=self.h(42), json={"kind": "money"}).status_code, 400)

    def test_gift_needs_purchase_and_partner(self):
        room = self.active_room()
        self.home(42, room)
        self.home(43, room)
        self.assertEqual(self.c.post("/api/game/gift/give", headers=self.h(42), json={"kind": "gul", "room_id": room}).status_code, 409)
        self.assertEqual(self.c.post("/api/game/gift/buy", headers=self.h(42), json={"kind": "gul"}).status_code, 200)
        g = self.c.post("/api/game/gift/give", headers=self.h(42), json={"kind": "gul", "room_id": room})
        self.assertEqual(g.status_code, 200, g.text)
        self.assertEqual(self.home(43, room)["home"]["gifts"][0]["kind"], "gul")  # stolda saqlanadi
        self.assertEqual(self.c.post("/api/game/gift/give", headers=self.h(42), json={"kind": "gul", "room_id": ""}).status_code, 400)

    def test_photo_validation(self):
        self.home(42)
        jpg = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff\xe0" + b"0" * 100).decode()
        self.assertEqual(self.c.post("/api/game/home/photo", headers=self.h(42), json={"image": jpg}).status_code, 200)
        self.assertEqual(self.c.post("/api/game/home/photo", headers=self.h(42), json={"image": "data:image/png;base64,AAAA"}).status_code, 400)
        self.assertEqual(self.c.post("/api/game/home/photo", headers=self.h(42), json={"image": "data:image/jpeg;base64," + "A" * 200000}).status_code, 400)
        self.assertEqual(len(self.home(42)["home"]["photos"]), 1)


if __name__ == "__main__":
    unittest.main()
