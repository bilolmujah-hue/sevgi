"""
Sevgi Shahri: uy hayoti (/api/game/home/..., /api/game/wardrobe, /api/game/gift/...).

Qoidalar (GAME_SPEC 3.4): hamma narx, mukofot va ruxsat serverda.
  * har o'yinchida bepul boshlang'ich kvartira (game_economy._player beradi)
  * birga o'ynaganda — taklif qilgan odamning (xona player_a) uyi; mehmon ham shu uyni ko'radi
  * mebel joylashuvi properties.furniture_json da: {"items": [...], "gifts": [...]}
  * selfi rasmlari properties.photos_json da (kichik JPEG, 6 tagacha)
  * kiyim shkafi players.wardrobe_json da: faqat bor kiyimlar bepul almashtiriladi
  * kayfiyat (mood) va ochlik o'zgarishlari faqat shu yerda, har harakatning kutish vaqti bor
"""

import base64
import os
import home_radio as radio
from fastapi import Request, Response
from starlette.concurrency import run_in_threadpool
import json
from home_layout import blocks_path
import secrets
import time
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel

import database
import home_food as food
from pydantic import StrictInt, Field
import game_api
import game_economy as eco
from game_api import game_user, hub
from game_avatar import AvatarError, SCHEMA, avatar_signature, validate_avatar

router = APIRouter(prefix="/api/game", tags=["game-home"])


def _db():
    return game_api.db


# ---------------------------------------------------------------- katalog
# Ko'chiriladigan mebel (bezash rejimi). comfort — uy darajasi va kayfiyat bonusi uchun
FURNITURE: Dict[str, Dict[str, Any]] = {
    "sofa_big": {"label": "Divan (katta, baxmal)", "price": 2_600_000, "comfort": 14, "cat": "divan"},
    "sofa": {"label": "Divan (ixcham)", "price": 1_200_000, "comfort": 8, "cat": "divan"},
    "armchair": {"label": "Kreslo", "price": 900_000, "comfort": 6, "cat": "divan"},
    "coffee_round": {"label": "Jurnal stoli (dumaloq)", "price": 450_000, "comfort": 3, "cat": "stol"},
    "coffee_modern": {"label": "Jurnal stoli (zamonaviy)", "price": 600_000, "comfort": 4, "cat": "stol"},
    "rug_red": {"label": "Gilam: qizil naqsh", "price": 700_000, "comfort": 5, "cat": "gilam"},
    "rug_blue": {"label": "Gilam: ko'k", "price": 650_000, "comfort": 5, "cat": "gilam"},
    "rug_beige": {"label": "Gilam: och jigarrang", "price": 600_000, "comfort": 4, "cat": "gilam"},
    "plant": {"label": "Gul (tuvakda)", "price": 180_000, "comfort": 3, "cat": "gul"},
    "suzani": {"label": "So'zana (qo'lda tikilgan)", "price": 550_000, "comfort": 4, "cat": "rasm"},
    "painting_registon": {"label": "Rasm: Registon", "price": 350_000, "comfort": 3, "cat": "rasm"},
    "painting_chorvoq": {"label": "Rasm: Chorvoq", "price": 350_000, "comfort": 3, "cat": "rasm"},
    "painting_lola": {"label": "Rasm: Lolaqizg'aldoq", "price": 300_000, "comfort": 3, "cat": "rasm"},
    "lamp": {"label": "Torsher chiroq", "price": 400_000, "comfort": 3, "cat": "chiroq"},
    "tv": {"label": "Televizor", "price": 2_000_000, "comfort": 6, "cat": "tv"},
    "tv_stand": {"label": "TV tumbasi", "price": 800_000, "comfort": 2, "cat": "tv"},
    "boombox": {"label": "Musiqa markazi", "price": 1_100_000, "comfort": 4, "cat": "tv"},
}
MAX_ITEMS = 40
SELL_RATE = 0.5  # sotilganda narxining yarmi qaytadi (bepul berilgan mebel uchun 0)

# Kvartira chegarasi (lokal, metr): mebel faqat shu xonalar ichida turadi (klientdagi home/layout.js bilan bir xil)
ROOMS = [
    (9.05, 17.95, -4.95, 1.95),  # mehmonxona (devordagi rasm devor tekisligigacha)
    (6.05, 10.95, -10.95, -5.05),  # yotoqxona
    (6.05, 8.95, -4.95, -1.05),  # dahliz
]

# Boshlang'ich (bepul) mebel: barcha uy funksiyalari birinchi kundanoq ishlasin
STARTER_ITEMS = [
    {"kind": "sofa_big", "x": 13.0, "z": -3.9, "r": 0},
    {"kind": "armchair", "x": 16.4, "z": -2.6, "r": 6},
    {"kind": "coffee_round", "x": 13.0, "z": -1.9, "r": 0},
    {"kind": "rug_red", "x": 13.0, "z": -2.2, "r": 0},
    {"kind": "tv_stand", "x": 13.0, "z": 1.66, "r": 4},
    {"kind": "tv", "x": 13.0, "z": 1.68, "r": 4},
    {"kind": "boombox", "x": 10.0, "z": 1.55, "r": 4},
    {"kind": "plant", "x": 17.2, "z": 1.2, "r": 0},
    {"kind": "lamp", "x": 9.8, "z": -4.2, "r": 0},
    {"kind": "painting_registon", "x": 15.6, "z": 1.93, "r": 4},
    {"kind": "suzani", "x": 13.0, "z": -4.93, "r": 0},
]

GIFTS = {
    "gul": {"label": "Atirgul guldastasi", "price": 60_000, "mood": 15},
    "shokolad": {"label": "Shokolad qutisi", "price": 35_000, "mood": 10},
}
MAX_GIFTS_ON_TABLE = 12

DISHES = {
    "osh": {"label": "Osh", "cost": 14_000, "hunger": 45, "min_time": 9},
    "lagmon": {"label": "Lag'mon", "cost": 12_000, "hunger": 40, "min_time": 8},
    "tuxum": {"label": "Quymoq (tuxum)", "cost": 5_000, "hunger": 22, "min_time": 5},
}
PORTIONS = 2

# Uy harakatlari: kayfiyat, ochlik va kutish vaqti (s). together — sherik bilan bo'lsa bonus
ACTS = {
    "shower": {"mood": 15, "cd": 120},
    "tea": {"mood": 6, "hunger": 4, "cd": 60},
    "movie": {"mood": 18, "cd": 300, "together": 8},
    "dance": {"mood": 12, "cd": 120, "together": 6},
    "music": {"mood": 5, "cd": 120},
    "cuddle": {"mood": 12, "cd": 120, "together": 0},
    "sunset": {"mood": 14, "cd": 300, "together": 6},
    "selfie": {"mood": 6, "cd": 60, "together": 4},
}

PHOTO_MAX_CHARS = 120_000  # ~90 KB JPEG (data URL)
MAX_PHOTOS = 6

# Kiyim shkafi: boshlang'ich kiyimlar (bepul) — joriy kiyimga qo'shiladi
STARTER_WARDROBE = {
    "top": [0, 1, 4, 5, 13], "bottom": [1, 2, 4], "bottomType": ["shim", "yubka", "koylak"], "shoes": [0, 1, 2],
    "topStyle": [0, 1], "bottomStyle": [0], "shoeStyle": [0],
    "outer": [0, 1], "outerColor": [1, 4, 14], "glasses": [0], "watch": [0], "bag": [0], "doppi": [0], "romol": [0],
    "obraz": [1, 2, 3],  # tayyor obrazlar (haqiqiy 3D kiyim): uchalasi shkafda bor
}
WARDROBE_FIELDS = list(game_api.CLOTH_FIELDS)
MIRROR_FIELDS = ["hairStyle", "hairColor", "moylov"]  # ko'zgu oldida bepul


# ---------------------------------------------------------------- yordamchilar
def _j(v, default):
    if v is None:
        return default
    if isinstance(v, str):
        try:
            return json.loads(v)
        except ValueError:
            return default
    return v


def _field(row, k, default=None):
    try:
        v = row[k]
    except (KeyError, IndexError):
        return default
    return default if v is None else v


def _furniture(prop) -> dict:
    f = _j(_field(prop, "furniture_json"), None)
    if not isinstance(f, dict) or "items" not in f:
        f = {"items": [{"id": i + 1, "paid": False, **it} for i, it in enumerate(STARTER_ITEMS)], "gifts": [], "next": len(STARTER_ITEMS) + 1}
    f.setdefault("gifts", [])
    f.setdefault("next", max([it["id"] for it in f["items"]] + [0]) + 1)
    # Eski uylar: divan ustidagi bepul rasm joyidan qimirlamagan bo'lsa, so'zana qo'shiladi, rasm qarshi
    # devorga o'tadi. Hech narsa o'chmaydi; ro'yxat keyingi saqlashda yoziladi, ungacha natija bir xil.
    if not any(it["kind"] == "suzani" for it in f["items"]) and not f.get("suzani"):
        for it in f["items"]:
            if it["kind"] == "painting_registon" and not it.get("paid") and abs(it["x"] - 13.0) < 0.01 and abs(it["z"] + 4.93) < 0.01:
                it.update(x=15.6, z=1.93, r=4)
                f["items"].append({"id": f["next"], "paid": False, "kind": "suzani", "x": 13.0, "z": -4.93, "r": 0})
                f["next"] += 1
                break
    f["suzani"] = True
    return f


def comfort_of(items) -> int:
    return sum(FURNITURE.get(it["kind"], {}).get("comfort", 0) for it in items)


def level_of(comfort: int) -> int:
    return max(1, min(5, 1 + comfort // 15))


def _inside(x, z):
    return any(x0 <= x <= x1 and z0 <= z <= z1 for x0, x1, z0, z1 in ROOMS)


async def _room_info(me: int, room_id: Optional[str]):
    """(host, partner): birga o'ynaganda uy egasi — taklif qilgan (player_a). Aks holda o'zi"""
    game_api.check_token_room(room_id)
    if room_id:
        r = await _db().get_room(room_id)
        if game_api.room_alive(r) and me in (r["player_a"], r["player_b"]):
            partner = r["player_b"] if r["player_a"] == me else r["player_a"]
            return (r["player_a"] if r["status"] == "active" else me), partner
    return me, None


async def _host_home(me: int, room_id: Optional[str]):
    host, partner = await _room_info(me, room_id)
    await eco._player(host)  # boshlang'ich kvartira shu yerda beriladi
    home = await _db().get_home(host, eco.HOME_KEY)
    if not home:
        raise HTTPException(status_code=404, detail="Uy topilmadi")
    return home, host, partner


async def _editable_home(me: int, home_id: int, room_id: Optional[str]):
    """Bezash: uy egasi, sherik-egasi yoki shu uyda turgan (xonadagi) sherik"""
    home = await _db().get_property(home_id)
    if not home:
        raise HTTPException(status_code=404, detail="Uy topilmadi")
    owners = {home["owner_chat_id"], _field(home, "co_owner_chat_id")}
    if me in owners:
        return home
    _, partner = await _room_info(me, room_id)
    if partner and partner in owners:
        return home
    raise HTTPException(status_code=403, detail="Bu uyni faqat egalari bezay oladi")


def _photos(home) -> list:
    p = _j(_field(home, "photos_json"), [])
    return p if isinstance(p, list) else []


async def _home_out(home, me, host, partner):
    f = _furniture(home)
    comfort = comfort_of(f["items"])
    owner_user = await _db().get_user(home["owner_chat_id"])
    owners = {home["owner_chat_id"], _field(home, "co_owner_chat_id")}
    return {
        "id": home["id"],
        "key": home["key"],
        "owner": home["owner_chat_id"],
        "owner_ism": owner_user["ism"] if owner_user else "",
        "mine": me in owners,
        "editable": me in owners or (partner is not None and partner in owners),
        "items": f["items"],
        "stock": food.pantry(_field(home, "pantry_json"))["stock"],
        "bag": food.pantry(_field(home, "pantry_json"))["bags"].get(str(me), {}),
        "gifts": f["gifts"],
        "photos": _photos(home),
        "comfort": comfort,
        "level": level_of(comfort),
    }


def _wardrobe(p, avatar) -> Dict[str, list]:
    w = _j(_field(p, "wardrobe_json"), None)
    if not isinstance(w, dict):
        w = {k: list(v) for k, v in STARTER_WARDROBE.items()}
    for k in WARDROBE_FIELDS:
        w.setdefault(k, list(STARTER_WARDROBE.get(k, [])))
        if avatar and k in avatar and avatar[k] not in w[k]:
            w[k].append(avatar[k])
    return w


async def add_to_wardrobe(me, avatar, p=None):
    """Kiyim do'konida sotib olingan narsa shkafga qo'shiladi"""
    p = p or await _db().get_player(me)
    w = _wardrobe(p, avatar)
    await _db().set_player_json(me, "wardrobe_json", w)
    return w


async def notify_avatar(me, avatar):
    """Kiyim/soch o'zgardi: shu o'yinchi turgan xonadagi sherik darhol ko'radi"""
    for room_id, peers in list(hub.rooms.items()):
        if me in peers:
            for other in list(peers):
                if other != me:
                    await hub.send(room_id, other, {"t": "avatar", "avatar": avatar})


async def _notify_partner(me, room_id, data):
    _, partner = await _room_info(me, room_id)
    if partner:
        await hub.send(room_id, partner, data)


# ---------------------------------------------------------------- uy holati
@router.get("/home")
async def get_home(room: str = "", authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    home, host, partner = await _host_home(me, room)
    p = await eco._player(me)
    avatar = game_api._avatar_out(p)
    gifts_inv = _j(_field(p, "gifts_json"), {}) or {}
    return {
        "home": await _home_out(home, me, host, partner),
        "needs": eco._needs(p),
        "money": p["money"],
        "wardrobe": _wardrobe(p, avatar),
        "gift_inventory": gifts_inv,
        "dish": _dishes.get(home["id"]),
        "catalog": {
            "furniture": FURNITURE,
            "gifts": {k: {"label": v["label"], "price": v["price"]} for k, v in GIFTS.items()},
            "products": {k: {"label": v[0], "price": v[1]} for k,v in food.PRODUCTS.items()},
            "dishes": {k: {"label": v["label"], "recipe": food.RECIPES[k]} for k, v in DISHES.items()},
            "cloth": eco.CLOTH_PRICES,
        },
    }


class LayoutItem(BaseModel):
    id: int
    x: float
    z: float
    r: int = 0


class LayoutRequest(BaseModel):
    home_id: int
    items: List[LayoutItem]
    room_id: Optional[str] = None


@router.post("/home/layout")
async def save_layout(data: LayoutRequest, authorization: Optional[str] = Header(None)):
    """Bezash rejimi: faqat joy va burilish o'zgaradi (yangi mebel faqat /home/buy orqali)"""
    me = await game_user(authorization)
    home = await _editable_home(me, data.home_id, data.room_id)
    f = _furniture(home)
    by_id = {it["id"]: it for it in f["items"]}
    if len(data.items) > MAX_ITEMS:
        raise HTTPException(status_code=400, detail="Juda ko'p mebel")
    for it in data.items:
        cur = by_id.get(it.id)
        if not cur:
            raise HTTPException(status_code=400, detail="Bunday mebel uyda yo'q")
        if not _inside(it.x, it.z):
            raise HTTPException(status_code=400, detail="Mebel xona tashqarisida")
        if blocks_path(cur["kind"], round(it.x, 2), round(it.z, 2), it.r):
            raise HTTPException(status_code=400, detail="Mebel eshik yo'lini to'smoqda. Boshqa joy tanlang.")
        cur.pop("stored", None)
        cur.update(x=round(it.x, 2), z=round(it.z, 2), r=int(it.r) % 8)
    await _db().save_furniture(home["id"], f)
    await _notify_partner(me, data.room_id, {"t": "home", "ev": "layout", "items": f["items"]})
    return {"ok": True, "items": f["items"]}


class BuyFurniture(BaseModel):
    home_id: int
    kind: str
    delivery: bool = False
    x: float = 13.0
    z: float = -1.0
    r: int = 0
    room_id: Optional[str] = None


@router.post("/home/buy")
async def buy_furniture(data: BuyFurniture, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    spec = FURNITURE.get(data.kind)
    if not spec:
        raise HTTPException(status_code=400, detail="Bunday mebel yo'q")
    home = await _editable_home(me, data.home_id, data.room_id)
    await eco._player(me)
    f = _furniture(home)
    if len(f["items"]) >= MAX_ITEMS:
        raise HTTPException(status_code=409, detail="Uyda joy qolmadi")
    x, z = (data.x, data.z) if _inside(data.x, data.z) else (13.0, -1.0)
    item = {"id": f["next"], "kind": data.kind, "x": round(x, 2), "z": round(z, 2), "r": data.r % 8, "paid": True}
    if data.delivery:
        item["stored"] = True
    elif blocks_path(item["kind"], item["x"], item["z"], item["r"]):
        raise HTTPException(status_code=400, detail="Mebel eshik yo'lini to'smoqda")
    f["next"] += 1
    f["items"].append(item)
    try:
        money = await _db().save_furniture(home["id"], f, chat_id=me, cost=spec["price"], reason=f"mebel:{data.kind}")
    except database.NotEnoughMoney:
        raise HTTPException(status_code=402, detail="Pul yetarli emas")
    # yangi mebel — kayfiyatga bonus (uy darajasi oshadi)
    p = await _db().get_player(me)
    needs = eco._needs(p)
    needs["mood"] = min(100, needs["mood"] + max(2, spec["comfort"]))
    await _db().set_needs(me, needs["energy"], needs["hunger"], mood=needs["mood"])
    await _notify_partner(me, data.room_id, {"t": "home", "ev": "layout", "items": f["items"]})
    comfort = comfort_of(f["items"])
    return {"money": money, "item": item, "items": f["items"], "needs": needs, "comfort": comfort, "level": level_of(comfort)}


class SellFurniture(BaseModel):
    home_id: int
    item_id: int
    room_id: Optional[str] = None


@router.post("/home/sell")
async def sell_furniture(data: SellFurniture, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    home = await _editable_home(me, data.home_id, data.room_id)
    await eco._player(me)
    f = _furniture(home)
    item = next((it for it in f["items"] if it["id"] == data.item_id), None)
    if not item:
        raise HTTPException(status_code=404, detail="Mebel topilmadi")
    f["items"].remove(item)
    refund = int(FURNITURE.get(item["kind"], {}).get("price", 0) * SELL_RATE) if item.get("paid") else 0
    money = await _db().save_furniture(home["id"], f, chat_id=me, cost=-refund, reason=f"mebel sotildi:{item['kind']}")
    if money is None:
        money = (await _db().get_player(me))["money"]
    await _notify_partner(me, data.room_id, {"t": "home", "ev": "layout", "items": f["items"]})
    comfort = comfort_of(f["items"])
    return {"money": money, "refund": refund, "items": f["items"], "comfort": comfort, "level": level_of(comfort)}


# ---------------------------------------------------------------- uy harakatlari (kayfiyat)
_cooldowns: Dict[tuple, float] = {}


class ActRequest(BaseModel):
    kind: str
    room_id: Optional[str] = None
    together: bool = False


@router.post("/home/act")
async def home_act(data: ActRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    spec = ACTS.get(data.kind)
    if not spec:
        raise HTTPException(status_code=400, detail="Bunday harakat yo'q")
    now = time.time()
    key = (me, data.kind)
    if now - _cooldowns.get(key, 0) < spec["cd"]:
        raise HTTPException(status_code=429, detail="Biroz keyinroq")
    _cooldowns[key] = now
    home, host, partner = await _host_home(me, data.room_id)
    p = await eco._player(me)
    needs = eco._needs(p)
    level = level_of(comfort_of(_furniture(home)["items"]))
    gain = spec["mood"] + level + (spec.get("together", 0) if data.together and partner else 0)
    needs["mood"] = min(100, needs["mood"] + gain)
    needs["hunger"] = min(100, needs["hunger"] + spec.get("hunger", 0))
    await _db().set_needs(me, needs["energy"], needs["hunger"], mood=needs["mood"])
    return {"needs": needs, "gain": gain}


# ---------------------------------------------------------------- oshxona
_dishes: Dict[int, Dict[str, Any]] = {}  # uy id → stoldagi ovqat (xotirada)
_cooking: Dict[int, Dict[str, Any]] = {}  # o'yinchi → pishirilayotgan ovqat


class BagRequest(BaseModel):
    home_id: int
    room_id: Optional[str] = None


class CheckoutRequest(BagRequest):
    order: str = Field(min_length=12, max_length=64, pattern=r"^[a-zA-Z0-9_-]+$")
    cart: Dict[str, StrictInt]


async def _shop_home(me, data):
    home, _, partner = await _host_home(me, data.room_id)
    if data.home_id != home["id"] or (data.room_id and not partner):
        raise HTTPException(status_code=403, detail="Xonadonga kirish huquqi yo'q")
    await eco._player(me)
    return home


async def _change_stock(me, home, room_id, modify):
    try:
        state, money = await _db().change_pantry(home["id"], me, modify)
    except database.NotEnoughMoney:
        raise HTTPException(status_code=402, detail="Pul yetarli emas")
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    bag = state["bags"].get(str(me), {})
    await _notify_partner(me, room_id, {"t": "home", "ev": "stock", "stock": state["stock"], "carrying": bool(bag)})
    return {"money": money, "stock": state["stock"], "bag": bag}


@router.post("/shop/checkout")
async def pay_cart(data: CheckoutRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    home = await _shop_home(me, data)
    return await _change_stock(me, home, data.room_id, lambda s: food.checkout(s, me, data.order, data.cart))


@router.post("/home/unpack")
async def unpack(data: BagRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    home = await _shop_home(me, data)
    return await _change_stock(me, home, data.room_id, lambda s: food.unpack(s, me))


class CookStart(BaseModel):
    dish: str
    room_id: Optional[str] = None


@router.post("/home/cook/start")
async def cook_start(data: CookStart, authorization: Optional[str] = Header(None)):
    """Tayyorlanadigan taom uchun uydagi masalliqlarni tekshiramiz."""
    me = await game_user(authorization)
    d = DISHES.get(data.dish)
    if not d:
        raise HTTPException(status_code=400, detail="Bunday taom yo'q")
    home, _, _ = await _host_home(me, data.room_id)
    p = await eco._player(me)
    money = p["money"]
    try:
        food.consume(food.pantry(_field(home, "pantry_json")), data.dish)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    _cooking[me] = {"dish": data.dish, "t": time.time(), "home": home["id"]}
    return {"money": money, "dish": data.dish, "label": d["label"]}


class CookFinish(BaseModel):
    quality: float
    together: bool = False
    room_id: Optional[str] = None


@router.post("/home/cook/finish")
async def cook_finish(data: CookFinish, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    c = _cooking.get(me)
    if not c:
        raise HTTPException(status_code=404, detail="Pishirilayotgan ovqat yo'q")
    d = DISHES[c["dish"]]
    if time.time() - c["t"] < d["min_time"]:
        raise HTTPException(status_code=422, detail="Juda tez: ovqat xom qoldi")  # masalliq yo'qolmaydi
    home, _, partner = await _host_home(me, data.room_id)
    if home["id"] != c["home"] or _cooking.get(me) is not c:
        raise HTTPException(status_code=409, detail="Pishirish boshqa xonadonda boshlangan")
    _cooking.pop(me, None)
    result = await _change_stock(me, home, data.room_id, lambda s: food.consume(s, c["dish"]))
    q = max(0.0, min(1.0, float(data.quality)))
    if data.together and partner:
        q = min(1.0, q + 0.15)  # birga pishirilsa mazaliroq
    dish = {"dish": c["dish"], "label": d["label"], "quality": round(q, 2), "portions": PORTIONS, "by": me}
    _dishes[c["home"]] = dish
    await _notify_partner(me, data.room_id, {"t": "home", "ev": "dish", "dish": dish})
    return {"dish": dish, **result}


class EatRequest(BaseModel):
    room_id: Optional[str] = None


@router.post("/home/eat")
async def eat(data: EatRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    home, _, partner = await _host_home(me, data.room_id)
    dish = _dishes.get(home["id"])
    if not dish or dish["portions"] <= 0:
        raise HTTPException(status_code=404, detail="Stolda ovqat yo'q")
    p = await eco._player(me)
    needs = eco._needs(p)
    if needs["hunger"] >= 98:
        raise HTTPException(status_code=409, detail="Siz to'qsiz")
    dish["portions"] -= 1
    if dish["portions"] <= 0:
        _dishes.pop(home["id"], None)
    spec = DISHES[dish["dish"]]
    needs["hunger"] = min(100, needs["hunger"] + round(spec["hunger"] * (0.6 + 0.4 * dish["quality"])))
    needs["mood"] = min(100, needs["mood"] + (6 if partner else 3))
    await _db().set_needs(me, needs["energy"], needs["hunger"], mood=needs["mood"])
    await _notify_partner(me, data.room_id, {"t": "home", "ev": "dish", "dish": _dishes.get(home["id"])})
    return {"needs": needs, "dish": _dishes.get(home["id"]), "label": dish["label"]}


# ---------------------------------------------------------------- kiyim shkafi va ko'zgu
class WardrobeRequest(BaseModel):
    avatar: Dict[str, Any]
    mirror: bool = False


@router.post("/wardrobe")
async def wardrobe(data: WardrobeRequest, authorization: Optional[str] = Header(None)):
    """Uydagi shkaf: faqat bor kiyimlar (bepul). Ko'zgu: soch turmagi va rangi (bepul)"""
    me = await game_user(authorization)
    try:
        avatar = validate_avatar(data.avatar)
    except AvatarError as e:
        raise HTTPException(status_code=400, detail=str(e))
    p = await eco._player(me)
    old = game_api._avatar_out(p)
    if not old:
        raise HTTPException(status_code=400, detail="Avval personaj yarating")
    allowed = set(WARDROBE_FIELDS) | (set(MIRROR_FIELDS) if data.mirror else set())
    allowed.add("v")
    if any(old.get(k) != avatar.get(k) for k in avatar if k not in allowed):
        raise HTTPException(status_code=400, detail="Bu yerda faqat kiyim (ko'zguda — soch) almashtiriladi")
    w = _wardrobe(p, old)
    for k in WARDROBE_FIELDS:
        if avatar.get(k) != old.get(k) and avatar.get(k) not in w.get(k, []):
            raise HTTPException(status_code=402, detail="Bu kiyim shkafingizda yo'q: Navro'z savdo markazidan oling")
    try:
        await _db().save_avatar(me, avatar, avatar_signature(avatar))
    except database.AvatarTaken:
        raise HTTPException(status_code=409, detail="Aynan shu ko'rinish boshqa o'yinchida bor. Biror narsani o'zgartiring")
    await notify_avatar(me, avatar)
    return {"avatar": avatar, "wardrobe": w}


# ---------------------------------------------------------------- sovg'alar
class GiftBuy(BaseModel):
    kind: str


@router.post("/gift/buy")
async def gift_buy(data: GiftBuy, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    g = GIFTS.get(data.kind)
    if not g:
        raise HTTPException(status_code=400, detail="Bunday sovg'a yo'q")
    p = await eco._player(me)
    inv = _j(_field(p, "gifts_json"), {}) or {}
    if inv.get(data.kind, 0) >= 5:
        raise HTTPException(status_code=409, detail="Bunday sovg'adan yetarli bor")
    try:
        money = await _db().change_money(me, -g["price"], f"sovg'a:{data.kind}")
    except database.NotEnoughMoney:
        raise HTTPException(status_code=402, detail="Pul yetarli emas")
    inv[data.kind] = inv.get(data.kind, 0) + 1
    await _db().set_player_json(me, "gifts_json", inv)
    return {"money": money, "inventory": inv, "label": g["label"]}


class GiftGive(BaseModel):
    kind: str
    room_id: str


@router.post("/gift/give")
async def gift_give(data: GiftGive, authorization: Optional[str] = Header(None)):
    """Sherikka sovg'a: uydagi stolga qo'yiladi va saqlanadi, ikkalasining kayfiyati oshadi"""
    me = await game_user(authorization)
    g = GIFTS.get(data.kind)
    if not g:
        raise HTTPException(status_code=400, detail="Bunday sovg'a yo'q")
    home, host, partner = await _host_home(me, data.room_id)
    if not partner:
        raise HTTPException(status_code=400, detail="Sovg'a sherikka beriladi: birga o'ynang")
    p = await eco._player(me)
    inv = _j(_field(p, "gifts_json"), {}) or {}
    if inv.get(data.kind, 0) <= 0:
        raise HTTPException(status_code=409, detail="Avval do'kondan sotib oling")
    inv[data.kind] -= 1
    await _db().set_player_json(me, "gifts_json", inv)
    f = _furniture(home)
    me_user = await _db().get_user(me)
    to_user = await _db().get_user(partner)
    gift = {"kind": data.kind, "label": g["label"], "from": me_user["ism"] if me_user else "", "to": to_user["ism"] if to_user else "", "at": int(time.time())}
    f["gifts"] = (f["gifts"] + [gift])[-MAX_GIFTS_ON_TABLE:]
    await _db().save_furniture(home["id"], f)
    for cid in (me, partner):
        pp = await eco._player(cid)
        n = eco._needs(pp)
        await _db().set_needs(cid, n["energy"], n["hunger"], mood=min(100, n["mood"] + g["mood"]))
    await hub.send(data.room_id, partner, {"t": "home", "ev": "gift", "gift": gift, "gifts": f["gifts"]})
    return {"inventory": inv, "gift": gift, "gifts": f["gifts"]}


# ---------------------------------------------------------------- selfi (ramkadagi rasm)
class PhotoRequest(BaseModel):
    image: str
    room_id: Optional[str] = None


def _valid_jpeg(data_url: str) -> bool:
    if not data_url.startswith("data:image/jpeg;base64,") or len(data_url) > PHOTO_MAX_CHARS:
        return False
    try:
        raw = base64.b64decode(data_url.split(",", 1)[1], validate=True)
    except Exception:
        return False
    return raw[:3] == b"\xff\xd8\xff"


@router.post("/home/photo")
async def save_photo(data: PhotoRequest, authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    if not _valid_jpeg(data.image):
        raise HTTPException(status_code=400, detail="Rasm noto'g'ri yoki juda katta")
    home, host, partner = await _host_home(me, data.room_id)
    photos = _photos(home)
    photo = {"id": secrets.token_hex(4), "image": data.image, "at": int(time.time())}
    photos = (photos + [photo])[-MAX_PHOTOS:]
    await _db().save_photos(home["id"], photos)
    if partner:
        await hub.send(data.room_id, partner, {"t": "home", "ev": "photos", "ids": [x["id"] for x in photos]})
    return {"photo": {"id": photo["id"], "at": photo["at"]}, "count": len(photos)}


@router.get("/home/photos")
async def get_photos(room: str = "", authorization: Optional[str] = Header(None)):
    me = await game_user(authorization)
    home, _, _ = await _host_home(me, room)
    return {"photos": _photos(home)}


# Private media is never mounted as a static directory.
async def _radio_owner(authorization, room, home_id):
    me = await game_user(authorization)
    game_api.check_token_room(room)
    if game_api._token_room.get() and not room:
        raise HTTPException(403, "Xona kerak")
    if room:
        r = await _db().get_room(room)
        if not game_api.room_alive(r) or me not in ((r["player_a"], r["player_b"]) if r["status"] == "active" else (r["player_a"],)):
            raise HTTPException(403, "Xona yopiq")
    home, owner, _ = await _host_home(me, room)
    if home["id"] != home_id:
        raise HTTPException(403, "Boshqa xonadon")
    if not os.environ.get('SEVGI_RADIO_DIR'):
        raise HTTPException(503, "Radio papkasi sozlanmagan")
    return me, owner


async def _radio_call(fn, *args):
    try:
        return await run_in_threadpool(fn, *args)
    except ValueError as e:
        raise HTTPException(400, str(e))


async def _radio_notify(me, owner, room, action='state', uid=None):
    state = await _radio_call(radio.control, owner, action, uid)
    await _notify_partner(me, room, {"t":"home", "ev":"radio"})
    return state


@router.get("/home/radio")
async def radio_get(home_id:int, room:str='', authorization:Optional[str]=Header(None)):
    _, owner = await _radio_owner(authorization, room, home_id)
    return await _radio_call(radio.control, owner)


@router.post("/home/radio")
async def radio_set(home_id:int, action:str, room:str='', uid:str='', authorization:Optional[str]=Header(None)):
    me,owner = await _radio_owner(authorization, room, home_id)
    if action=='remove' and me!=owner:
        raise HTTPException(403, "Faqat uy egasi o‘chira oladi")
    return await _radio_notify(me,owner,room,action,uid)


@router.post("/home/radio/file")
async def radio_add(request:Request, home_id:int, name:str, room:str='', authorization:Optional[str]=Header(None)):
    me,owner = await _radio_owner(authorization, room, home_id)
    data = bytearray()
    async for chunk in request.stream():
        if len(data)+len(chunk)>radio.LIMIT:
            raise HTTPException(413, "15 MB chegara")
        data.extend(chunk)
    await _radio_call(radio.add,owner,name[:256],bytes(data))
    return await _radio_notify(me,owner,room)


@router.get("/home/radio/file")
async def radio_file(home_id:int, uid:str, room:str='', authorization:Optional[str]=Header(None)):
    _,owner = await _radio_owner(authorization,room,home_id)
    song = await _radio_call(radio.read,owner,uid)
    if not song:
        raise HTTPException(404, "Qo‘shiq topilmadi")
    return Response(song['data'], media_type=song['mime'],
                    headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'})
