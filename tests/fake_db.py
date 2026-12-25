"""Testlar va lokal dev server uchun xotiradagi soxta baza (database.Database bilan bir xil metodlar)."""

import json
import secrets
import time
from datetime import datetime, timedelta

import database
import home_radio


class FakeDB:
    def __init__(self, users=None):
        self.users = users or {42: {"chat_id": 42, "ism": "Ali"}, 43: {"chat_id": 43, "ism": "Malika"}, 44: {"chat_id": 44, "ism": "Begona"}}
        self.players = {}
        self.rooms = {}
        self.invites = []
        self.sessions = {}
        self.blocks = set()
        self.transactions = []
        self.jobs = []
        self.properties = []
        self.vehicles = []
        self.radio_songs = []
        self.radio_state = {}

    # ---- foydalanuvchi / o'yinchi
    async def get_user(self, chat_id):
        return self.users.get(chat_id)

    def _new_player(self, chat_id):
        return {"chat_id": chat_id, "avatar_json": None, "avatar_sig": None, "money": 50000, "energy": 100, "hunger": 80, "needs_at": datetime.now(), "econ_v": 0, "last_sleep": None, "mood": 70, "wardrobe_json": None, "gifts_json": None}

    async def ensure_player(self, chat_id):
        self.players.setdefault(chat_id, self._new_player(chat_id))

    async def get_player(self, chat_id):
        return self.players.get(chat_id)

    async def save_avatar(self, chat_id, avatar, sig):
        for cid, p in self.players.items():
            if cid != chat_id and p["avatar_sig"] == sig:
                raise database.AvatarTaken()
        self.players.setdefault(chat_id, self._new_player(chat_id))
        self.players[chat_id].update(avatar_json=json.dumps(avatar), avatar_sig=sig)

    async def is_blocked(self, chat_id, blocked_chat):
        return (chat_id, blocked_chat) in self.blocks

    # ---- xonalar va takliflar
    async def create_room_invite(self, room_id, from_chat, to_chat, ttl_seconds=300, parol_hash=None):
        pair = {from_chat, to_chat}
        old = [r["id"] for r in self.rooms.values() if {r["player_a"], r["player_b"]} == pair and r["status"] != "closed"]
        for rid in old:
            self.rooms[rid]["status"] = "closed"
        for s in self.sessions.values():
            if s["room_id"] in old:
                s["revoked"] = True
        for inv in self.invites:
            if {inv["from_chat"], inv["to_chat"]} == pair and inv["status"] == "pending":
                inv["status"] = "cancelled"
        self.rooms[room_id] = {"id": room_id, "player_a": from_chat, "player_b": to_chat, "status": "waiting", "parol_hash": parol_hash, "expires_at": datetime.now() + timedelta(seconds=ttl_seconds)}
        now = datetime.now()
        inv = {"id": len(self.invites) + 1, "from_chat": from_chat, "to_chat": to_chat, "room_id": room_id, "status": "pending", "created_at": now, "expires_at": now + timedelta(seconds=ttl_seconds)}
        self.invites.append(inv)
        return old

    async def get_room(self, room_id):
        r = self.rooms.get(room_id)
        if not r:
            return None
        exp = r.get("expires_at")
        return {"parol_hash": None, **r, "qoldi": (exp - datetime.now()).total_seconds() if exp else None}

    async def create_game_session(self, sid, room_id, chat_id):
        if any(s["room_id"] == room_id and s["chat_id"] == chat_id and not s["revoked"] for s in self.sessions.values()):
            return False
        self.sessions[sid] = {"id": sid, "room_id": room_id, "chat_id": chat_id, "revoked": False}
        return True

    async def get_game_session(self, sid):
        return self.sessions.get(sid)

    async def busy_game_names(self, room_id):
        return {s["chat_id"] for s in self.sessions.values() if s["room_id"] == room_id and not s["revoked"]}

    async def revoke_game_session(self, sid, chat_id):
        s = self.sessions.get(sid)
        if not s or s["chat_id"] != chat_id:
            return None
        s["revoked"] = True
        return s["room_id"]

    async def get_invite(self, room_id):
        for inv in reversed(self.invites):
            if inv["room_id"] == room_id:
                return {**inv, "is_expired": inv["expires_at"] < datetime.now()}
        return None

    async def set_invite_status(self, room_id, status, only_if_pending=True):
        for inv in reversed(self.invites):
            if inv["room_id"] == room_id:
                if only_if_pending and inv["status"] != "pending":
                    return False
                inv["status"] = status
                return True
        return False

    async def set_room_status(self, room_id, status):
        if room_id in self.rooms:
            self.rooms[room_id]["status"] = status

    # ---- iqtisod (database.Database bilan bir xil ma'no)
    async def change_money(self, chat_id, amount, reason, conn=None):
        p = self.players[chat_id]
        if p["money"] + amount < 0:
            raise database.NotEnoughMoney()
        p["money"] += amount
        self.transactions.append({"chat_id": chat_id, "amount": amount, "reason": reason})
        return p["money"]

    async def set_needs(self, chat_id, energy, hunger, slept=False, mood=None):
        p = self.players[chat_id]
        p.update(energy=energy, hunger=hunger, needs_at=datetime.now())
        if mood is not None:
            p["mood"] = int(mood)
        if slept:
            p["last_sleep"] = datetime.now()

    async def mark_econ(self, chat_id, version):
        p = self.players[chat_id]
        if p["econ_v"] >= version:
            return False
        p["econ_v"] = version
        return True

    async def list_properties(self, chat_id):
        return [r for r in self.properties if chat_id in (r["owner_chat_id"], r["co_owner_chat_id"])]

    async def buy_property(self, key, price, buyers, co_owner=None):
        if any(self.players[c]["money"] < share for c, share in buyers):
            raise database.NotEnoughMoney()
        for c, share in buyers:
            await self.change_money(c, -share, f"kvartira:{key}")
        row = {"id": len(self.properties) + 1, "key": key, "price": price, "owner_chat_id": buyers[0][0], "co_owner_chat_id": co_owner, "furniture_json": None, "photos_json": None}
        self.properties.append(row)
        return row

    async def ensure_home(self, chat_id, key):
        if any(r["key"] == key and chat_id in (r["owner_chat_id"], r["co_owner_chat_id"]) for r in self.properties):
            return False
        self.properties.append({"id": len(self.properties) + 1, "key": key, "price": 0, "owner_chat_id": chat_id, "co_owner_chat_id": None, "furniture_json": None, "photos_json": None})
        return True

    async def get_home(self, chat_id, key):
        for r in self.properties:
            if r["key"] == key and chat_id in (r["owner_chat_id"], r["co_owner_chat_id"]):
                return r
        return None

    async def get_property(self, prop_id):
        return next((r for r in self.properties if r["id"] == prop_id), None)

    async def save_furniture(self, prop_id, furniture, chat_id=None, cost=0, reason=""):
        money = None
        if cost:
            money = await self.change_money(chat_id, -cost, reason)
        (await self.get_property(prop_id))["furniture_json"] = json.dumps(furniture)
        return money

    async def change_pantry(self, prop_id, user, modify):
        from home_food import pantry
        row = await self.get_property(prop_id)
        state = pantry(row.get("pantry_json"))
        amount = modify(state)
        if amount:
            await self.change_money(user, -amount, "supermarket")
        row["pantry_json"] = json.dumps(state)
        return state, self.players[user]["money"]

    async def save_photos(self, prop_id, photos):
        (await self.get_property(prop_id))["photos_json"] = json.dumps(photos)

    async def set_player_json(self, chat_id, field, value):
        self.players[chat_id][field] = json.dumps(value)

    async def list_vehicles(self, chat_id):
        return [r for r in self.vehicles if r["owner_chat_id"] == chat_id]

    async def buy_vehicle(self, chat_id, model, color, price):
        money = await self.change_money(chat_id, -price, f"mashina:{model}")
        row = {"id": len(self.vehicles) + 1, "owner_chat_id": chat_id, "model": model, "color": color}
        self.vehicles.append(row)
        return row, money

    async def start_job(self, chat_id, job_type, data):
        for j in self.jobs:
            if j["chat_id"] == chat_id and j["status"] == "active":
                j["status"] = "cancelled"
        row = {"id": len(self.jobs) + 1, "chat_id": chat_id, "job_type": job_type, "data": data, "status": "active", "started_at": datetime.now(), "finished_at": None, "reward": 0}
        self.jobs.append(row)
        return row

    async def active_job(self, chat_id):
        for j in reversed(self.jobs):
            if j["chat_id"] == chat_id and j["status"] == "active":
                return {**j, "elapsed": (datetime.now() - j["started_at"]).total_seconds()}
        return None

    async def finish_job(self, job_id, chat_id, status, reward, reason):
        for j in self.jobs:
            if j["id"] == job_id and j["chat_id"] == chat_id and j["status"] == "active":
                j.update(status=status, reward=reward, finished_at=datetime.now())
                if reward:
                    return await self.change_money(chat_id, reward, reason)
                return self.players[chat_id]["money"]
        return None

    async def jobs_done_since(self, chat_id, seconds):
        lim = datetime.now() - timedelta(seconds=seconds)
        return sum(1 for j in self.jobs if j["chat_id"] == chat_id and j["status"] == "done" and j["finished_at"] > lim)

    # ---- uy radiosi (qoidalar home_radio.py da, bu yerda faqat xotira)
    async def radio_control(self, owner, action="state", uid=None):
        mine = [s for s in self.radio_songs if s["owner"] == owner]
        state, removed = home_radio.step(owner, [{"uid": s["uid"], "title": s["title"]} for s in mine], self.radio_state.get(owner), action, uid, time.time())
        self.radio_songs = [s for s in self.radio_songs if s["uid"] != removed]
        if action != "state":
            self.radio_state[owner] = state
        return state

    async def radio_add(self, owner, title, mime, data):
        mine = [s for s in self.radio_songs if s["owner"] == owner]
        home_radio.check_space(len(mine), sum(len(s["data"]) for s in mine), len(data))
        uid = secrets.token_hex(16)
        self.radio_songs.append({"owner": owner, "uid": uid, "title": title, "mime": mime, "data": data})
        return uid

    async def radio_read(self, owner, uid):
        return next((s for s in self.radio_songs if s["owner"] == owner and s["uid"] == uid), None)
