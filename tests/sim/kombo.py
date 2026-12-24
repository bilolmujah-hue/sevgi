"""Kombinatsiyalar ro'yxati (avatar.mjs uchun) va varaqlar: python tests/sim/kombo.py yoz <papka> | varaq <papka> <chiqish>"""
import json, subprocess, sys, pathlib
HAIR = {"m": [0, 1, 2, 3, 4, 5, 6, 11], "f": [1, 5, 4, 6, 9, 7, 8, 10]}
def sets():
    r = {}
    for g in "mf":
        acc = [dict(glasses=1), dict(glasses=2), dict(glasses=3), dict(doppi=1), dict(doppi=1, glasses=2), dict(romol=1), dict(romol=1, glasses=1)]
        if g == "m": acc += [dict(beard=b, glasses=b % 4) for b in range(1, 6)]
        L = [dict(av=dict(gender=g, hairStyle=h, **a), view="face", yaw=0.5 if i % 2 else -0.5) for h in HAIR[g] for i, a in enumerate(acc)]
        r[f"{g}-bosh"] = (len(acc), L)
        r[f"{g}-soch-4-tomon"] = (8, [dict(av=dict(gender=g, hairStyle=h), view="face", yaw=y) for h in HAIR[g] for y in (0, 1.57, 3.14, -1.57)])
        low = [("shim", 0), ("shim", 1)] + ([("yubka", 0), ("yubka", 1)] if g == "f" else [])
        tops = range(4 if g == "m" else 3)
        L = []
        for o in (0, 1, 2):
            for t in tops if o == 0 else [0]:
                for b, s in low:
                    for y in (0.5, 3.6):
                        L.append(dict(av=dict(gender=g, outer=o, topStyle=t, bottomType=b, bottomStyle=s, shoeStyle=t % (2 if g == "m" else 3), hairStyle=HAIR[g][(t + s) % 7 + 1], bag=t % 4 if y < 1 else 0), yaw=y))
        if g == "f":
            for o in (0, 1, 2):
                for s in (0, 1):
                    for y in (0.5, 3.6):
                        L.append(dict(av=dict(gender=g, outer=o, bottomType="koylak", bottomStyle=s, shoeStyle=s + 1, hairStyle=8), yaw=y))
        r[f"{g}-kiyim"] = (8, L)
        # yurish va o'tirishda ham kiyim teshilmasin
        L = []
        for t in tops:
            for b, s in low + ([("koylak", 0), ("koylak", 1)] if g == "f" else []):
                L += [dict(av=dict(gender=g, topStyle=t, bottomType=b, bottomStyle=s), yaw=0.9, clip="Walk", t=0.35), dict(av=dict(gender=g, topStyle=t, bottomType=b, bottomStyle=s), yaw=0.7, sit=1)]
        r[f"{g}-harakatda"] = (8, L)
    return r
if __name__ == "__main__":
    d = pathlib.Path(sys.argv[2]); d.mkdir(parents=True, exist_ok=True); S = sets()
    if sys.argv[1] == "yoz":
        for k, (_, L) in S.items():
            for i, x in enumerate(L): x.update(name=f"{k}-{i:03}", w=300, h=300 if x.get("view") == "face" else 420)
        (d / "k.json").write_text(json.dumps([x for _, L in S.values() for x in L]))
        print(sum(len(L) for _, L in S.values()), "ta kombinatsiya")
    else:
        out = pathlib.Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
        for k, (c, L) in S.items():
            subprocess.run([sys.executable, str(pathlib.Path(__file__).with_name("varaq.py")), str(out / f"{k}.jpg"), "220" if "bosh" in k or "soch" in k else "300", str(c)] + [str(d / f"{k}-{i:03}.jpg") for i in range(len(L))], check=True)
