"""Testlar va lokal dev server uchun xotiradagi soxta baza (database.Database bilan bir xil metodlar)."""

import json
from datetime import datetime, timedelta

import database


class FakeDB:
    def __init__(self, users=None):
        self.users = users or {42: {"chat_id": 42, "ism": "Ali"}, 43: {"chat_id": 43, "ism": "Malika"}, 44: {"chat_id": 44, "ism": "Begona"}}
        self.players = {}
        self.rooms = {}
        self.invites = []
        self.blocks = set()

    # ---- foydalanuvchi / o'yinchi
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

    async def is_blocked(self, chat_id, blocked_chat):
        return (chat_id, blocked_chat) in self.blocks

    # ---- xonalar va takliflar
    async def create_room_invite(self, room_id, from_chat, to_chat, ttl_seconds=300):
        for inv in self.invites:
            if inv["from_chat"] == from_chat and inv["to_chat"] == to_chat and inv["status"] == "pending":
                inv["status"] = "cancelled"
        self.rooms[room_id] = {"id": room_id, "player_a": from_chat, "player_b": to_chat, "status": "waiting"}
        now = datetime.now()
        inv = {"id": len(self.invites) + 1, "from_chat": from_chat, "to_chat": to_chat, "room_id": room_id, "status": "pending", "created_at": now, "expires_at": now + timedelta(seconds=ttl_seconds)}
        self.invites.append(inv)
        return inv

    async def get_room(self, room_id):
        return self.rooms.get(room_id)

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
