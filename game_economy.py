"""
Sevgi Shahri iqtisodi (/api/game/...): pul, ehtiyojlar, ishlar, do'konlar, ko'chmas mulk, mashinalar.

Qoida (GAME_SPEC 3.4): pul FAQAT serverda hisoblanadi. Klient "menga pul qo'sh" deya olmaydi:
  * narxlar va mukofotlar shu fayldagi katalogdan olinadi (klient yuborgan son ishlatilmaydi)
  * ish boshlanganda manzilni server tanlaydi va vaqtini yozadi; tugaganda server masofa bo'yicha
    eng qisqa mumkin bo'lgan vaqtni tekshiradi (teleport/aldovni ushlaydi), soatiga limit bor
  * har bir pul o'zgarishi transactions jadvaliga yoziladi
"""

import json
import math
import random
import secrets
import time
from typing import Any, Dict, Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

import database
import game_api
from game_api import game_user, hub
from game_avatar import AvatarError, avatar_signature, validate_avatar

router = APIRouter(prefix="/api/game", tags=["game-economy"])


def _db():
    # game_api.db testlarda va dev serverda soxta baza bilan almashtiriladi
    return game_api.db


WELCOME_BONUS = 1_000_000  # birinchi kirishda bir marta (transactions'ga yoziladi)
ECON_VERSION = 1

# ---------------------------------------------------------------- katalog
FOOD = {
    "cafe": {
        "osh": {"label": "Osh", "price": 35_000, "hunger": 55},
        "lagmon": {"label": "Lag'mon", "price": 30_000, "hunger": 45},
        "somsa": {"label": "Somsa", "price": 9_000, "hunger": 20},
        "shashlik": {"label": "Shashlik", "price": 42_000, "hunger": 50},
        "choy": {"label": "Ko'k choy", "price": 6_000, "hunger": 5},
    },
    "foodcourt": {
        "lavash": {"label": "Lavash", "price": 28_000, "hunger": 40},
        "burger": {"label": "Burger", "price": 32_000, "hunger": 40},
        "shashlik": {"label": "Shashlik", "price": 42_000, "hunger": 50},
        "kola": {"label": "Ichimlik", "price": 8_000, "hunger": 5},
    },
}

CARS = {
    "damas": 2_200_000,
    "spark": 2_600_000,
    "nexia": 3_000_000,
    "cobalt": 4_000_000,
    "gentra": 4_600_000,
    "malibu": 9_500_000,
}
CAR_COLORS = ["#f2f2ee", "#c9ccd0", "#1b1d21", "#7b8088", "#1f3d6b", "#7a1c1c", "#2f5a43", "#4f86b8", "#5a1424", "#c8b89a", "#e8c547"]

PROPERTIES = {
    "apt-5-18": {"label": "Kvartira: 5-qavat, 18-xonadon", "price": 15_000_000, "type": "kvartira", "district": "Toshkent Siti"},
}

CLOTH_PRICES = {"top": 120_000, "bottom": 100_000, "bottomType": 0, "shoes": 90_000, "glasses": 60_000, "watch": 80_000, "bag": 70_000, "doppi": 40_000, "romol": 40_000, "outer": 250_000, "outerColor": 60_000,
                "topStyle": 80_000, "bottomStyle": 70_000, "shoeStyle": 60_000, "obraz": 0}  # bichimi (futbolka → sviter ...); rangi alohida
CLOTH_FIELDS = list(game_api.CLOTH_FIELDS)

# Shahar nuqtalari (trotuarda, bordyur yonida). Klientdagi xarita bilan bir xil koordinatalar.
POINTS = [
    ("Navro'z savdo markazi", 43.0, 14.5),
    ('"Oqshom" kafesi', 25.0, -14.5),
    ("Tashkent City Park", -42.0, -14.5),
    ("Grand Tashkent mehmonxonasi", -128.0, 14.5),
    ("Tashkent City minoralari", -42.0, 14.5),
    ("Sevgi Group ofisi", 128.0, 14.5),
    ("Turar-joy binosi", 134.0, -14.5),
    ("Kafelar ko'chasi", -128.0, -14.5),
    ("Sharqiy ko'cha", 93.5, -40.0),
    ("G'arbiy ko'cha", -93.5, 40.0),
    ("Shimoliy mahalla", 42.0, 93.5),
    ("Janubiy mahalla", -42.0, -93.5),
    ("Bog' ko'chasi", -76.5, -40.0),
    ("Minoralar ko'chasi", 76.5, 128.0),
]
PICKUPS = [  # kuryer: ovqat olinadigan joylar
    ('"Oqshom" kafesi', 25.0, -14.5),
    ("Navro'z food court", 43.0, 14.5),
    ("Kafelar ko'chasi", -128.0, -14.5),
]

JOBS = {
    # base + per_m * masofa; max_speed: eng tez yurish (m/s) — undan tez yetib bo'lmaydi
    "taxi": {"label": "Taksi", "base": 40_000, "per_m": 900, "max_speed": 34, "timeout": 900},
    "courier": {"label": "Kuryer", "base": 30_000, "per_m": 650, "max_speed": 34, "timeout": 900},
    "waiter": {"label": "Ofitsiant", "base": 0, "per_order": 45_000, "orders": 3, "min_per_order": 2.5, "timeout": 900},
}
MAX_JOBS_PER_HOUR = 40

# Ehtiyojlar: real vaqtda kamayadi (daqiqada)
ENERGY_DECAY = 1 / 3.0  # 3 daqiqada 1
HUNGER_DECAY = 1 / 2.0  # 2 daqiqada 1
MOOD_DECAY = 1 / 4.0  # 4 daqiqada 1 (uyda birga vaqt o'tkazish, dush, kino bilan oshadi)
HOME_KEY = "apt-5-18"  # har bir o'yinchining (bepul) boshlang'ich kvartirasi


def _needs(p) -> Dict[str, int]:
    """Bazadagi qiymat + o'tgan vaqt bo'yicha hozirgi energiya va to'qlik"""
    at = p.get("needs_at") if isinstance(p, dict) else p["needs_at"]
    mins = 0.0
    if at is not None:
        try:
            mins = max(0.0, (time.time() - at.timestamp()) / 60)
        except Exception:
            mins = 0.0
    energy = max(0, min(100, round((p["energy"] if p["energy"] is not None else 100) - mins * ENERGY_DECAY)))
    hunger = max(0, min(100, round((p["hunger"] if p.get("hunger") is not None else 80) - mins * HUNGER_DECAY)))
    mood = max(0, min(100, round((_row(p, "mood", 70)) - mins * MOOD_DECAY)))
    return {"energy": energy, "hunger": hunger, "mood": mood}


def _row(p, k, default=None):
    try:
        v = p[k]
    except (KeyError, IndexError):
        return default
    return default if v is None else v


async def _player(chat_id):
    db = _db()
    await db.ensure_player(chat_id)
    if await db.mark_econ(chat_id, ECON_VERSION):
        await db.change_money(chat_id, WELCOME_BONUS, "boshlang'ich sovg'a")
    await db.ensure_home(chat_id, HOME_KEY)  # bepul boshlang'ich kvartira (pul o'zgarmaydi)
    p = await db.get_player(chat_id)
    return dict(p)


def _prop_out(r, me):
    pr = PROPERTIES.get(r["key"], {})
    return {"key": r["key"], "label": pr.get("label", r["key"]), "owner": r["owner_chat_id"] == me, "co_owner": r["co_owner_chat_id"]}


async def _room_partner(me: int, room_id: Optional[str]):
    if not room_id:
        return None
    game_api.check_token_room(room_id)
    r = await _db().get_room(room_id)
    if not game_api.room_alive(r) or me not in (r["player_a"], r["player_b"]):
        return None
    return r["player_b"] if r["player_a"] == me else r["player_a"]


def _income_factor(needs):
    """Charchagan yoki och o'yinchi kamroq topadi (GAME_SPEC 7.4)"""
    return 0.6 if needs["energy"] < 15 or needs["hunger"] < 15 else 1.0


# ---------------------------------------------------------------- holat
@router.get("/state")
async def state(room: str = "", authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    p = await _player(me)
    db = _db()
    props = [_prop_out(r, me) for r in await db.list_properties(me)]
    cars = [{"id": r["id"], "model": r["model"], "color": r["color"]} for r in await db.list_vehicles(me)]
    partner = await _room_partner(me, room)
    partner_props = [_prop_out(r, partner) for r in await db.list_properties(partner)] if partner else []
    job = await db.active_job(me)
    return {
        "money": p["money"],
        "needs": _needs(p),
        "properties": props,
        "partner_properties": partner_props,
        "vehicles": cars,
        "job": _job_out(job) if job else None,
        "catalog": {
            "food": {k: {ik: {"label": v["label"], "price": v["price"]} for ik, v in items.items()} for k, items in FOOD.items()},
            "cars": CARS,
            "properties": {k: {"label": v["label"], "price": v["price"]} for k, v in PROPERTIES.items()},
            "cloth": CLOTH_PRICES,
            "jobs": {k: v["label"] for k, v in JOBS.items()},
        },
    }


# ---------------------------------------------------------------- ovqat
class FoodRequest(BaseModel):
    place: str
    item: str


@router.post("/food")
async def buy_food(data: FoodRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    item = FOOD.get(data.place, {}).get(data.item)
    if not item:
        raise HTTPException(status_code=400, detail="Bunday taom yo'q")
    p = await _player(me)
    needs = _needs(p)
    if needs["hunger"] >= 98:
        raise HTTPException(status_code=409, detail="Siz to'qsiz")
    db = _db()
    try:
        money = await db.change_money(me, -item["price"], f"ovqat:{data.place}:{data.item}")
    except database.NotEnoughMoney:
        raise HTTPException(status_code=402, detail="Pul yetarli emas")
    hunger = min(100, needs["hunger"] + item["hunger"])
    await db.set_needs(me, needs["energy"], hunger, mood=needs["mood"])
    return {"money": money, "needs": {**needs, "hunger": hunger}, "label": item["label"]}


# ---------------------------------------------------------------- uxlash
class SleepRequest(BaseModel):
    key: str
    room_id: Optional[str] = None


@router.post("/sleep")
async def sleep(data: SleepRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    p = await _player(me)
    db = _db()
    owners = {r["key"] for r in await db.list_properties(me)}
    partner = await _room_partner(me, data.room_id)
    if partner:
        owners |= {r["key"] for r in await db.list_properties(partner)}
    if data.key not in owners:
        raise HTTPException(status_code=403, detail="Bu sizning uyingiz emas")
    last = _row(p, "last_sleep")
    if last is not None and time.time() - last.timestamp() < 120:
        raise HTTPException(status_code=429, detail="Hozirgina uxladingiz")
    needs = _needs(p)
    mood = min(100, needs["mood"] + (10 if partner else 5))
    await db.set_needs(me, 100, max(0, needs["hunger"] - 10), slept=True, mood=mood)
    return {"needs": {"energy": 100, "hunger": max(0, needs["hunger"] - 10), "mood": mood}, "morning": True}


# ---------------------------------------------------------------- mashina
class CarRequest(BaseModel):
    model: str
    color: str


@router.post("/car/buy")
async def buy_car(data: CarRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    price = CARS.get(data.model)
    if price is None or data.color not in CAR_COLORS:
        raise HTTPException(status_code=400, detail="Bunday mashina yoki rang yo'q")
    await _player(me)
    try:
        row, money = await _db().buy_vehicle(me, data.model, data.color, price)
    except database.NotEnoughMoney:
        raise HTTPException(status_code=402, detail="Pul yetarli emas")
    return {"money": money, "vehicle": {"id": row["id"], "model": row["model"], "color": row["color"]}}


# ---------------------------------------------------------------- kvartira (juftlik birga ham)
class PropertyRequest(BaseModel):
    key: str
    room_id: Optional[str] = None
    with_partner: bool = False


class OfferRequest(BaseModel):
    offer_id: str
    accept: bool


_offers: Dict[str, Dict[str, Any]] = {}  # birga sotib olish takliflari (xotirada, 2 daqiqa)


@router.post("/property/buy")
async def buy_property(data: PropertyRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    pr = PROPERTIES.get(data.key)
    if not pr:
        raise HTTPException(status_code=400, detail="Bunday mulk yo'q")
    await _player(me)
    db = _db()
    if any(r["key"] == data.key for r in await db.list_properties(me)):
        raise HTTPException(status_code=409, detail="Bu kvartira allaqachon sizniki")
    if not data.with_partner:
        try:
            await db.buy_property(data.key, pr["price"], [(me, pr["price"])])
        except database.NotEnoughMoney:
            raise HTTPException(status_code=402, detail="Pul yetarli emas")
        p = await db.get_player(me)
        return {"done": True, "money": p["money"]}
    partner = await _room_partner(me, data.room_id)
    if not partner:
        raise HTTPException(status_code=400, detail="Sherigingiz bilan bitta o'yinda emassiz")
    if any(r["key"] == data.key for r in await db.list_properties(partner)):
        raise HTTPException(status_code=409, detail="Bu kvartira sherigingizda bor")
    now = time.time()
    for k in [k for k, o in _offers.items() if now - o["t"] > 120]:
        _offers.pop(k, None)
    oid = secrets.token_urlsafe(8)
    _offers[oid] = {"from": me, "to": partner, "key": data.key, "room": data.room_id, "t": now}
    sender = await db.get_user(me)
    await hub.send(data.room_id, partner, {"t": "offer", "kind": "property", "offer_id": oid, "label": pr["label"], "price": pr["price"], "share": pr["price"] // 2, "from_ism": sender["ism"] if sender else ""})
    return {"done": False, "offer_id": oid}


@router.post("/property/offer")
async def answer_offer(data: OfferRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    o = _offers.get(data.offer_id)
    if not o or o["to"] != me or time.time() - o["t"] > 120:
        raise HTTPException(status_code=404, detail="Taklif topilmadi yoki muddati o'tgan")
    game_api.check_token_room(o["room"])
    _offers.pop(data.offer_id, None)
    if not data.accept:
        await hub.send(o["room"], o["from"], {"t": "offer_result", "ok": False, "kind": "property"})
        return {"done": False}
    pr = PROPERTIES[o["key"]]
    half = pr["price"] // 2
    db = _db()
    await _player(me)
    try:
        await db.buy_property(o["key"], pr["price"], [(o["from"], pr["price"] - half), (me, half)], co_owner=me)
    except database.NotEnoughMoney:
        await hub.send(o["room"], o["from"], {"t": "offer_result", "ok": False, "kind": "property", "reason": "Birortangizda pul yetmadi"})
        raise HTTPException(status_code=402, detail="Birortangizda pul yetarli emas")
    await hub.send(o["room"], o["from"], {"t": "offer_result", "ok": True, "kind": "property", "key": o["key"]})
    p = await db.get_player(me)
    return {"done": True, "money": p["money"]}


# ---------------------------------------------------------------- kiyim do'koni
class ClothesRequest(BaseModel):
    avatar: Dict[str, Any]


def cloth_cost(old: Optional[dict], new: dict) -> int:
    if not old:
        return 0
    fields = [f for f in CLOTH_FIELDS if old.get(f) != new.get(f)]
    if "outerColor" in fields and not new.get("outer"):
        fields.remove("outerColor")  # ustki kiyim yo'q: rangi bepul
    return sum(CLOTH_PRICES[f] for f in fields)


@router.post("/shop/clothes")
async def buy_clothes(data: ClothesRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    try:
        avatar = validate_avatar(data.avatar)
    except AvatarError as e:
        raise HTTPException(status_code=400, detail=str(e))
    p = await _player(me)
    old = game_api._avatar_out(p)
    if not old:
        raise HTTPException(status_code=400, detail="Avval personaj yarating")
    # faqat kiyim maydonlari o'zgarishi mumkin (tana, yuz, soch — bu yerda emas)
    if any(old.get(k) != avatar.get(k) for k in avatar if k not in CLOTH_FIELDS):
        raise HTTPException(status_code=400, detail="Do'konda faqat kiyim almashtiriladi")
    cost = cloth_cost(old, avatar)
    import game_home  # kech import (aylanma bog'liqlik)
    if cost == 0:
        if old != avatar:
            await db_save_free(me, avatar)
        await game_home.add_to_wardrobe(me, avatar, p)
        return {"money": p["money"], "avatar": avatar, "cost": 0}
    db = _db()
    try:
        money = await db.change_money(me, -cost, "kiyim")
    except database.NotEnoughMoney:
        raise HTTPException(status_code=402, detail="Pul yetarli emas")
    try:
        await db.save_avatar(me, avatar, avatar_signature(avatar))
    except database.AvatarTaken:
        await db.change_money(me, cost, "kiyim: qaytarildi (ko'rinish band)")
        raise HTTPException(status_code=409, detail="Aynan shu ko'rinish boshqa o'yinchida bor. Biror narsani o'zgartiring")
    await game_home.add_to_wardrobe(me, avatar, p)  # sotib olingan kiyim uydagi shkafga ham tushadi
    await game_home.notify_avatar(me, avatar)
    return {"money": money, "avatar": avatar, "cost": cost}


async def db_save_free(me, avatar):
    try:
        await _db().save_avatar(me, avatar, avatar_signature(avatar))
    except database.AvatarTaken:
        raise HTTPException(status_code=409, detail="Aynan shu ko'rinish boshqa o'yinchida bor. Biror narsani o'zgartiring")


# ---------------------------------------------------------------- ishlar
class JobRequest(BaseModel):
    type: str


class JobFinish(BaseModel):
    job_id: int


def _dist(a, b):
    return math.hypot(a[1] - b[1], a[2] - b[2])


def _job_out(row):
    d = row["data"]
    d = json.loads(d) if isinstance(d, str) else d
    return {"id": row["id"], "type": row["job_type"], "label": JOBS[row["job_type"]]["label"], **d}


@router.post("/jobs/start")
async def start_job(data: JobRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    spec = JOBS.get(data.type)
    if not spec:
        raise HTTPException(status_code=400, detail="Bunday ish yo'q")
    await _player(me)
    db = _db()
    if await db.jobs_done_since(me, 3600) >= MAX_JOBS_PER_HOUR:
        raise HTTPException(status_code=429, detail="Bir soatda juda ko'p ish. Biroz dam oling")
    rnd = random.SystemRandom()
    if data.type == "waiter":
        payload = {"orders": rnd.sample(range(6), spec["orders"]), "reward": spec["per_order"] * spec["orders"]}
    else:
        src = rnd.choice(PICKUPS if data.type == "courier" else POINTS)
        dst = rnd.choice([p for p in POINTS if _dist(p, src) > 60])
        dist = _dist(src, dst)
        payload = {
            "from": {"name": src[0], "x": src[1], "z": src[2]},
            "to": {"name": dst[0], "x": dst[1], "z": dst[2]},
            "distance": round(dist),
            "reward": int(spec["base"] + spec["per_m"] * dist) // 1000 * 1000,
        }
    row = await db.start_job(me, data.type, payload)
    return _job_out(row)


@router.post("/jobs/finish")
async def finish_job(data: JobFinish, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    db = _db()
    job = await db.active_job(me)
    if not job or job["id"] != data.job_id:
        raise HTTPException(status_code=404, detail="Faol ish topilmadi")
    spec = JOBS[job["job_type"]]
    d = job["data"]
    d = json.loads(d) if isinstance(d, str) else d
    elapsed = float(job["elapsed"])
    if elapsed > spec["timeout"]:
        await db.finish_job(job["id"], me, "expired", 0, "")
        raise HTTPException(status_code=410, detail="Ish vaqti tugadi")
    # eng qisqa mumkin bo'lgan vaqt: masofa / eng katta tezlik (+ yo'lovchi tushishi)
    if job["job_type"] == "waiter":
        min_time = spec["min_per_order"] * spec["orders"]
    else:
        min_time = d["distance"] / spec["max_speed"] + 3
    if elapsed < min_time:
        await db.finish_job(job["id"], me, "rejected", 0, "")
        raise HTTPException(status_code=422, detail="Juda tez: bu ish qabul qilinmadi")
    p = await _player(me)
    reward = int(d["reward"] * _income_factor(_needs(p)))
    money = await db.finish_job(job["id"], me, "done", reward, f"ish:{job['job_type']}")
    if money is None:
        raise HTTPException(status_code=409, detail="Ish allaqachon yopilgan")
    return {"money": money, "reward": reward}


@router.post("/jobs/cancel")
async def cancel_job(data: JobFinish, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    await _db().finish_job(data.job_id, me, "cancelled", 0, "")
    return {"ok": True}
