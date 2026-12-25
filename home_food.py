"""Narx, retsept, uy zaxirasi va kassa cheki. Miqdorlar dona yoki o'ramda."""
import json

from pathlib import Path

_catalog = json.loads((Path(__file__).parent / "game/src/home/products.json").read_text(encoding="utf8"))
PRODUCTS = _catalog["goods"]
RECIPES = _catalog["recipes"]
START = _catalog["initial"]


def pantry(raw):
    if isinstance(raw, str):
        raw = json.loads(raw)
    if raw is None:
        return {"stock": dict(START), "bags": {}, "receipts": {}}
    return raw


def consume(state, dish):
    stock = state["stock"]
    for key, qty in RECIPES[dish].items():
        if stock.get(key, 0) < qty:
            raise ValueError(f"{PRODUCTS[key][0]} yetishmaydi, do'kondan oling")
    for key, qty in RECIPES[dish].items():
        stock[key] -= qty
    return 0


def checkout(state, user, order, cart):
    if not cart or any(k not in PRODUCTS or type(q) is not int or not 1 <= q <= 20 for k, q in cart.items()):
        raise ValueError("Savatni tekshiring")
    key = f"{user}:{order}"
    receipts = state["receipts"]
    if key in receipts:
        if receipts[key] != cart:
            raise ValueError("Chek boshqa savatga tegishli")
        return 0
    bag = state["bags"].setdefault(str(user), {})
    if sum(cart.values()) + sum(bag.values()) > 50:
        raise ValueError("Paket to'ldi, avval uyga olib boring")
    cost = sum(PRODUCTS[k][1] * qty for k, qty in cart.items())
    for k, qty in cart.items():
        bag[k] = bag.get(k, 0) + qty
    receipts[key] = dict(cart)
    return cost


def unpack(state, user):
    for k, qty in state["bags"].pop(str(user), {}).items():
        state["stock"][k] = state["stock"].get(k, 0) + qty
    return 0
