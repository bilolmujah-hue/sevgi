"""
O'yin avatari (personaj ko'rinishi): tekshirish va noyob imzo.

Sxema klient bilan BITTA faylda: game/src/player/avatar/schema.json
(o'yin ham, server ham shuni o'qiydi: ikkalasi hech qachon ajrab ketmaydi).
"""

import json
import os

_SCHEMA_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "game", "src", "player", "avatar", "schema.json")

with open(_SCHEMA_PATH, encoding="utf-8") as f:
    SCHEMA = json.load(f)


class AvatarError(ValueError):
    pass


def validate_avatar(data) -> dict:
    """Klientdan kelgan avatarni tekshiradi va tozalangan nusxasini qaytaradi.
    Noma'lum maydonlar olib tashlanadi, yetishmayotgan yoki chegaradan tashqari qiymat xato."""
    if not isinstance(data, dict):
        raise AvatarError("Avatar obyekt bo'lishi kerak")
    out = {}
    for name, spec in SCHEMA["fields"].items():
        if name not in data:
            if "default" in spec:  # keyin qo'shilgan maydon (masalan ustki kiyim): eski avatarlar uchun
                out[name] = spec["default"]
                continue
            raise AvatarError(f"Maydon yo'q: {name}")
        v = data[name]
        if spec["type"] == "enum":
            if v not in spec["values"]:
                raise AvatarError(f"Noto'g'ri qiymat: {name}")
        elif spec["type"] == "int":
            # bool ham int'ning bolasi: uni rad etamiz
            if isinstance(v, bool) or not isinstance(v, int) or not (spec["min"] <= v <= spec["max"]):
                raise AvatarError(f"Noto'g'ri qiymat: {name}")
        out[name] = v

    rules = SCHEMA.get("rules", {})
    if rules.get("beardOnlyMale") and out["gender"] != "m" and out["beard"] != 0:
        raise AvatarError("Soqol faqat yigit personajida")
    excl = rules.get("headwearExclusive") or []
    if sum(1 for k in excl if out.get(k)) > 1:
        raise AvatarError("Do'ppi va ro'mol birga kiyilmaydi")
    out["v"] = SCHEMA["version"]
    return out


def avatar_signature(avatar: dict) -> str:
    """Ko'rinishning kanonik imzosi: ikki o'yinchi bir xil ko'rinmasligi shu bilan tekshiriladi"""
    return json.dumps(avatar, sort_keys=True, separators=(",", ":"))


def with_defaults(avatar):
    """Keyin qo'shilgan maydonlarni (standart qiymati bor) eski avatarga qo'shadi"""
    if not isinstance(avatar, dict):
        return avatar
    out = dict(avatar)
    for name, spec in SCHEMA["fields"].items():
        if name not in out and "default" in spec:
            out[name] = spec["default"]
    return out
