# Mato plitkalari (takrorlanadi): RG — normal, B — yorug'lik (.5 o'rtacha). trikotaj va jins A3'dan qoladi.   python matolar.py <chiqish>
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umumiy import save
O = sys.argv[1]; os.makedirs(O, exist_ok=True); S = 512; rg = np.random.default_rng(1); y, x = np.mgrid[0:S, 0:S] / S; T = 2 * np.pi
fx = np.fft.fftfreq(S)[:, None] * S; fy = np.fft.fftfreq(S)[None] * S; fr = np.hypot(fx, fy)
def ns(f, b=1.): a = np.fft.ifft2(np.fft.fft2(rg.normal(size=(S, S))) * np.exp(-((fr - f) / (f * b)) ** 2)).real; return a / a.std()
def out(n, h, l, k): # h — balandlik (px), l — yorug'lik
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2 * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2 * k; L = np.sqrt(gx ** 2 + gy ** 2 + 1); l = l - l.mean() + .5; save(f'{O}/{n}.raw', np.clip(np.stack([-gx / L * .5 + .5, gy / L * .5 + .5, l], 2), 0, 1).astype(np.float32))
# rezinka: 8 qovurg'a, har birida V ilgaklar
c = np.cos(T * 8 * x); rib = np.clip(c * 1.6 + .5, 0, 1); u = (x * 8 + .5) % 1 - .5; v = np.abs(np.sin(np.pi * (y * 14 - np.abs(u) * 2.2))) ** .6; h = rib * (5 + 1.6 * v) + ns(90) * .15; out('rezinka', h, .28 + .42 * rib + .16 * v * rib + ns(70) * .03, .55)
# mato: zich paxta, 2/1 sarja va mayda tuk
d = np.sin(T * (40 * x + 40 * y)); w = np.sin(T * 80 * x) * np.sin(T * 80 * y); out('mato', d * .5 + w * .3 + ns(60) * .45 + ns(8) * .5, .5 + d * .045 + ns(70) * .05 + ns(6) * .025, .55)
# charm: hujayrali donador yuza (davriy Voronoy) va mayda ajin
P = rg.uniform(0, 1, (900, 2)); F1 = np.full((S, S), 9.); F2 = F1.copy()
for px, py in P: dx = np.abs(x - px); dy = np.abs(y - py); q = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy)); F2 = np.minimum(F2, np.maximum(F1, q)); F1 = np.minimum(F1, q)
e = np.clip((F2 - F1) * 30 / .35, 0, 1) ** .5; out('charm', e * 3.2 + ns(9) * 1.0 + ns(50) * .15, .42 + .13 * e + ns(6) * .02, .55)
# neylon: juda mayda to'qima + yumshoq g'ijim
r = 1 - np.abs(ns(5, .5)) * .8; out('neylon', np.sin(T * 128 * x) * .12 + np.sin(T * 128 * y) * .12 + r * 4 + ns(12) * .7, .5 + ns(5) * .02 + np.sin(T * 128 * x) * .03, .5)
