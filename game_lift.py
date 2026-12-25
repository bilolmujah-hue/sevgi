"""Xona bo'yicha lift holati. Faqat tekshirilgan o'yin WebSocket'i orqali chaqiriladi."""
import math
import time

# ilk qavat, qavatlar, qavat balandligi, dunyo x va z
BUILDINGS = {"home": (5, 12, 3, 6000, 5992),
             "mall": (1, 2, 5, 6792, 5970),
             "office": (1, 2, 20, 7206.25, 5986)}
rooms = {}


def initial(floor):
    return {"start": floor, "to": floor, "at": 0, "ms": 0, "open": False}


def tick():
    return time.time_ns() // 1_000_000


def position(room, user, point):
    if (isinstance(point, list) and len(point) == 3
            and all(type(v) in (int, float) and -100000 < v < 100000 for v in point)):
        rooms.setdefault(room, {}).setdefault("people", {})[user] = tuple(point)


def depart(room, user, empty):
    if empty:
        rooms.pop(room, None)
    elif room in rooms:
        rooms[room].get("people", {}).pop(user, None)


def packet(key, state, now):
    return {"t": "lift", "building": key, "now": now, "trip": state}


def snapshots(room):
    return [packet(k, v, tick()) for k, v in rooms.get(room, {}).items() if k in BUILDINGS]


def command(room, user, msg, now=None):
    key, op = msg.get("building"), msg.get("op")
    if not isinstance(key, str) or key not in BUILDINGS or op not in ("call","select","open","close","sensor"):
        return
    first, count, height, x, z = BUILDINGS[key]
    data = rooms.get(room, {})
    riders = data.get("people", {})
    if user not in riders:
        return
    px, py, pz = riders[user]
    floor = round(py / height) + 1
    if not 1 <= floor <= count or abs(py - (floor-1)*height) > 1.45:
        return
    dx, dz = abs(px-x), pz-z
    inside = dx < 1.25 and -2.4 < dz < -.32
    now = tick() if now is None else now
    s = data.get(key, initial(first))
    if now < s["at"] + s["ms"]:
        if (op != "sensor" or now >= s["at"] or floor != s["start"]
                or dx > 1.12 or abs(dz) > .57):
            return
    elif op == "sensor":
        if floor != s["to"] or dx > 1.12 or abs(dz) > .57 or s["open"]:
            return
    elif op == "call":
        if dx > 1.85 or not -.32 <= dz < 2.05:
            return
    elif not inside or floor != s["to"]:
        return
    target = msg.get("floor") if op == "select" else floor
    if type(target) is not int or not 1 <= target <= count:
        return
    if op == "select" and s["open"] and now < s["at"] + s["ms"] + 720:
        return
    blocked = any(abs(a-x) < 1.08 and abs(b-(s["to"]-1)*height) < 1.45 and abs(c-z) < .55
                  for a, b, c in riders.values())
    if (target != s["to"] or op == "close") and blocked and op != "sensor":
        return
    source = floor if op == "sensor" else s["to"]
    moving = source != target
    ms = 5000 + 240 * abs(target-source) if moving else 0
    state = {"start": source, "to": target, "at": now + (850 if s["open"] and moving else 0),
             "ms": ms, "open": op != "close"}
    data[key] = state
    return packet(key, state, now)
