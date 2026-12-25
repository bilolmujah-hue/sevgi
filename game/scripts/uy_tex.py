"""A5 uy teksturalari: 46 so'zana, 47 gilam (butun rasm), 48 parket (choksiz). scripts/uy_tex.mjs chaqiradi."""
import sys, json, re
import numpy as np
D = sys.argv[1]
# umumiy funksiyalar kocha_tex.py dan (choksiz, tekisla, normal...): faqat ta'riflar qismi
src = open('scripts/kocha_tex.py', encoding='utf8').read().split("if FAQAT != 'barg':")[0]
exec(src)
def oqi2(f, w, h): return np.fromfile(f'{D}/{f}.raw', np.uint8).reshape(h, w, 3).astype(np.float32)

a = tekisla(choksiz(oqi('48-parquet'), 867, 1058), 200, 0.7)
l = lum(a); L = xira(l, 14)
chok_ = xira(s01(L - xira(l, 1.1), 0.05, 0.16), 0.8)
h = (1 - xira(chok_, 1.6)) * 1.2 + (l - xira(l, 3)) * 0.35
toplam('parket', a, h, 1.6, np.clip(0.4 + chok_ * 0.4 - (l - L) * 0.6, .25, 1), 1 - xira(chok_, 2) * 0.55)
for f, k in (('46-suzani', 'sozana'), ('47-carpet', 'gilam')):
    a = oqi2(f, 1536, 1024); l = lum(a)
    toplam(k, a, (l - xira(l, 3)) * 1.1 + xira(l, 1) * .15, 1.8, np.full_like(l, .93), np.clip(1 - (xira(l, 5) - l) * 1.2, .6, 1))
json.dump(out, open(f'{D}/out_uy.json', 'w'))
print(list(out))
