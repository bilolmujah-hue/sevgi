# Soch kartasi teksturasi (1024, RGBA): 6 ta soch tutami + 2 ta mo'ylov ustuni. Ildiz tepada.
import sys, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umumiy import *
D = sys.argv[1]; S = 1024; C = S // 8; rg = np.random.default_rng(11)
col = np.zeros((S, S, 3), np.float32); al = np.zeros((S, S), np.float32); Y = np.arange(S); X = np.arange(S) + .5
base = np.array([.0125, .0092, .0078])
for c in range(8):
    m = c >= 6; n = 30 if m else [150, 135, 120, 140, 100, 80][c]
    wv = rg.uniform(.5, 1.4) * (0 if m else 1); p0 = rg.uniform(0, 6)
    for i in range(n):
        x0 = rg.uniform(.10, .90) * C; e = rg.uniform(.55, 1.0) ** .7; t = Y / S / e
        fan = (x0 - C / 2) * (.12 if m else rg.normal() * .22); con = -(x0 - C / 2) * rg.uniform(.0, .45)
        cx = x0 + fan * t + con * t ** 2 + wv * 7 * np.sin(p0 + t * 3.2) * t + rg.normal() * 5 * np.sin(rg.uniform(0, 6) + t * rg.uniform(2, 6)) * t
        cx = np.clip(cx, 3, C - 3) + c * C
        w = (3.4 if m else rg.uniform(1.6, 3.4)) * np.clip(1.15 - t ** 3, 0, 1) * (t < 1)
        a = np.clip(w[:, None] / 2 + .5 - np.abs(X[None, c * C:(c + 1) * C] - cx[:, None]), 0, 1)
        b = base * np.exp(rg.normal() * .55) * (1 + .5 * rg.random() * np.array([1, .75, .55])); sh = (.50 + .5 * np.minimum(1, t * 2.2))[:, None] * (1 + .35 * np.sin(6 * t + rg.uniform(0, 6)))[:, None]
        q = np.s_[:, c * C:(c + 1) * C]; col[q] = col[q] * (1 - a[..., None]) + (b * sh)[:, None, :] * a[..., None]; al[q] = 1 - (1 - al[q]) * (1 - a)
al[:10] *= np.linspace(0, 1, 10)[:, None]
k = al > .02; f = mblur(col / np.maximum(al, .02)[..., None], k * al, 3)[0]; f2 = mblur(col / np.maximum(al, .02)[..., None], k * al, 24)[0]
c2 = np.where((al > .4)[..., None], col / np.maximum(al, .02)[..., None], np.where((blur(al, 3) > .01)[..., None], f, f2))
save(f'{D}/soch.raw', np.concatenate([srgb(c2), al[..., None]], 2))
# trikotaj va jins mayda to'qimasi: takrorlanuvchi 256 plitka. RG — normal, B — och/to'q. Chap yarmi trikotaj, o'ng yarmi jins — alohida fayl
n = 256; y, x = np.mgrid[0:n, 0:n] / n
def pack(h, a, k, f):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(gx ** 2 + gy ** 2 + 1); save(f'{D}/{f}.raw', np.stack([-gx / l * .5 + .5, gy / l * .5 + .5, a], 2).astype(np.float32))
N = 16; u = x * N; v = y * N * 1.0 # 16 halqa
fu = u % 1; s = np.where(fu < .5, 1, -1); a = np.abs(fu - .5) * 2 # "V" halqalar
vv = (v + .75 * (1 - a) + 0) % 1; h = np.sin(np.pi * vv) ** .7 * np.sqrt(np.clip(1 - (2 * np.abs(a - .5)) ** 2.2, 0, 1))
nq = rg.normal(size=(n, n)).astype(np.float32); per = lambda s: (lambda t: blur(np.tile(t, (3, 3)), s)[n:2 * n, n:2 * n])(nq)
f1 = per(1.0); f1 /= f1.std(); f2 = per(4); f2 /= f2.std(); h2 = h + f1 * .10
pack(h2, np.clip(.5 + (h - h.mean()) * .42 + f1 * .055 + f2 * .03, 0, 1), 1.6, 'trikotaj')
N = 32; h = np.sin(2 * np.pi * (x * N + y * N)) * .5 + .5; pack(h * .7 + f1 * .12, np.clip(.5 + (h - .5) * .28 + f1 * .07 + f2 * .03, 0, 1), .8, 'jins')
