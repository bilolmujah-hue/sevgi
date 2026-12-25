"""Serverdagi mebel izi va o'tish yo'llari klient bilan umumiy."""
import json
import math
from pathlib import Path

PLAN = json.loads((Path(__file__).parent / "game/src/home/passages.json").read_text(encoding="utf8"))


def blocks_path(kind, x, z, r):
    if not math.isfinite(x) or not math.isfinite(z):
        return True
    a = r % 8 * math.pi / 4
    c, s = math.cos(a), math.sin(a)
    for u, v, w, d in PLAN["footprints"].get(kind, ()):
        for left, right, bottom, top in PLAN["paths"]:
            dx = x + c*u + s*v - (left + right)/2
            dz = z - s*u + c*v - (bottom + top)/2
            hx, hz = (right-left)/2, (top-bottom)/2
            if (abs(dx) < hx + (abs(c)*w + abs(s)*d)/2
                    and abs(dz) < hz + (abs(s)*w + abs(c)*d)/2
                    and abs(dx*c-dz*s) < w/2 + abs(c)*hx + abs(s)*hz
                    and abs(dx*s+dz*c) < d/2 + abs(s)*hx + abs(c)*hz):
                return True
    return False
