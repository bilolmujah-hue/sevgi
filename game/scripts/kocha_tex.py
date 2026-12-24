"""A5 namunalaridan (16-20) choksiz ko'cha teksturalari. scripts/kocha_tex.mjs chaqiradi.
Kirish/chiqish: xom RGB(A) fayllar. Rasm kattalashtirilmaydi: o'lcham namunaning haqiqiy piksellari."""
import sys, json
import numpy as np
D = sys.argv[1]
FAQAT = sys.argv[2] if len(sys.argv) > 2 else ''  # 'barg' - faqat atlas
N = 1254
rng = np.random.default_rng(5)

def oqi(f): return np.fromfile(f'{D}/{f}.raw', np.uint8).reshape(N, N, 3).astype(np.float32)

def xira(a, s):
    """Chetlari o'ralgan (davriy) Gauss"""
    H, W = a.shape[:2]
    g = np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(H)[:, None] ** 2 + np.fft.rfftfreq(W)[None] ** 2))
    f = lambda c: np.fft.irfft2(np.fft.rfft2(c) * g, (H, W)).astype(np.float32)
    return f(a) if a.ndim == 2 else np.stack([f(a[..., i]) for i in range(a.shape[2])], -1)

def chok(a, W):
    """Gorizontal choksiz: a[:, W:W+O] a[:, :O] ustiga eng kam farqli egri chiziq bo'ylab ulanadi"""
    O = a.shape[1] - W
    A, B = a[:, W:W + O], a[:, :O]
    e = ((A - B) ** 2).sum(-1)
    e = e + np.roll(e, 1, 0) + np.roll(e, -1, 0)
    c = e.copy()
    for y in range(1, len(c)):
        p = np.pad(c[y - 1], 1, constant_values=1e12)
        c[y] += np.minimum(np.minimum(p[:-2], p[1:-1]), p[2:])
    x = int(np.argmin(c[-1][4:-4])) + 4
    m = np.zeros(e.shape, np.float32)
    for y in range(len(c) - 1, -1, -1):
        m[y] = np.clip((np.arange(O) - x) / 5 + 0.5, 0, 1)
        if y:
            l = max(3, x - 1); x = l + int(np.argmin(c[y - 1][l:min(O - 3, x + 2)]))
    r = a[:, :W].copy()
    r[:, :O] = A * (1 - m[..., None]) + B * m[..., None]
    return r

def choksiz(a, W, H):
    a = chok(a, W)
    return chok(a.transpose(1, 0, 2), H).transpose(1, 0, 2)

def tarqat(a, b=40):
    """Naqshi allaqachon ulanadigan rasm (g'isht): chetdagi farqni tor yo'lakka yoyish"""
    for _ in range(2):
        d = (a[:, :1] - a[:, -1:]) / 2
        w = np.clip(1 - np.arange(a.shape[1]) / b, 0, 1)[None, :, None]
        a = a - d * w + d * w[:, ::-1]
        a = a.transpose(1, 0, 2)
    return a

def tekisla(a, s, k=0.8):
    """Katta yorug' dog'larni olib tashlash: takror ko'zga tashlanmasin"""
    l = xira(a, s)
    return np.clip(a * (1 + k * (a.mean((0, 1)) / np.maximum(l, 1) - 1)), 0, 255)

def normal(h, kuch):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * kuch
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * kuch
    n = np.stack([-dx, dy, np.ones_like(h)], -1)  # GL yo'nalishi (+Y tepaga)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 127.5 + 127.5

out = {}
def saqla(nom, a):
    a = np.clip(a + 0.5, 0, 255).astype(np.uint8)
    a.tofile(f'{D}/out_{nom}.raw'); out[nom] = [a.shape[1], a.shape[0], a.shape[2]]

def toplam(nom, a, h, kuch, rough, ao):
    saqla(nom + '_diff', a)
    saqla(nom + '_nor', normal(h, kuch))
    saqla(nom + '_arm', np.stack([ao * 255, rough * 255, np.zeros_like(ao)], -1))

lum = lambda a: a @ np.array([.3, .59, .11], np.float32) / 255
s01 = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)

if FAQAT != 'barg':
    # ---- 17 plitka: davr 392.5 x 132.4 px (avtokorrelyatsiya bilan o'lchangan)
    a = tekisla(choksiz(oqi('17-paving'), 1178, 1192), 170)
    l = lum(a); L = xira(l, 22)
    bir = xira(s01(L - xira(l, 1.2), 0.09, 0.2), 1.0)          # choklar: atrofdan ancha qora ingichka chiziq
    h = (1 - xira(bir, 2.2)) + (l - xira(l, 4)) * 0.45
    toplam('plitka', a, h, 2.2, np.clip(0.62 + bir * 0.3 - (l - L) * 0.5, .3, 1), 1 - xira(bir, 2.5) * 0.65)

    # ---- 18 g'isht: 4 x 12 dona, butun rasm
    a = tekisla(tarqat(oqi('18-brick')), 200, 0.6)
    l = lum(a)
    qizil = xira((a[..., 0] - a[..., 2]) / 255, 1.5)
    g = xira(s01(qizil, 0.13, 0.27), 1.4)                       # 1 = g'isht, 0 = qorishma
    h = xira(g, 1.5) + (l - xira(l, 4)) * 0.6 * g + (l - xira(l, 2)) * 0.4
    toplam('gisht', a, h, 2.6, np.clip(0.93 - g * 0.12 - (l - xira(l, 20)) * 0.3, .4, 1), 0.55 + 0.45 * xira(g, 3))

    # ---- 19 asfalt
    a = tekisla(choksiz(oqi('19-asphalt'), 1110, 1110), 90)
    l = lum(a)
    yoriq = xira(s01(xira(l, 12) - xira(l, 1.6), 0.045, 0.11), 1)
    h = xira(l, 0.8) * 1.3 - yoriq * 0.5
    toplam('asfalt', a, h, 1.5, np.clip(0.88 + yoriq * 0.1 - s01(l - xira(l, 8), 0.05, 0.4) * 0.3, .4, 1), 1 - yoriq * 0.6)

    # ---- 16 po'stloq (chinor)
    a = tekisla(choksiz(oqi('16-bark'), 1110, 1110), 260, 0.5)
    l = lum(a)
    qat = xira((a[..., 0] - a[..., 2]) / 255, 2)                # jigarrang po'stloq bo'laklari qalinroq
    h = s01(qat, 0.12, 0.32) * 0.5 - s01(xira(l, 2), 0.55, 0.8) * 0.45 + (l - xira(l, 3)) * 0.8
    toplam('postloq', a, xira(h, 0.8), 2.2, np.clip(0.9 - s01(l, .55, .85) * 0.18, .4, 1), np.clip(1 - s01(xira(l, 14) - l, .05, .3) * .5, 0, 1))

# ---- 20 barglar: 8 barg -> 4 xil shoxcha (2x2 atlas)
b = oqi('20-leaves')
oq = b.min(-1)
alfa = np.clip((236 - oq) / 26, 0, 1)
X = xira(alfa, 3)
barg = []
ustun = (alfa > .5)
for r in range(2):
    y0, y1 = (N * r) // 2, (N * (r + 1)) // 2
    sx = ustun[y0:y1].any(0); k = np.flatnonzero(np.diff(np.concatenate([[0], sx.astype(int), [0]])))
    for x0, x1 in k.reshape(-1, 2):
        if x1 - x0 < 60: continue
        sy = np.flatnonzero(ustun[y0:y1, x0:x1].any(1))
        q = slice(y0 + sy[0] - 1, y0 + sy[-1] + 2), slice(x0 - 1, x1 + 1)
        al = alfa[q]; rgb = b[q].copy()
        rgb = np.where(al[..., None] > .02, (rgb - 255 * (1 - al[..., None])) / np.maximum(al[..., None], .02), 0).clip(0, 255)
        barg.append((rgb, al))
print('barglar', len(barg), [x[1].shape for x in barg])
K = 1024
RGB = np.zeros((K * 2, K * 2, 3), np.float32); AL = np.zeros((K * 2, K * 2), np.float32)

def qoy(ox, oy, i, cx, cy, burch, olcham, yorug):
    """Bargni band uchi (cx,cy) nuqtada, burch yo'nalishida qo'yish (teskari namuna, 2x2 silliqlash)"""
    rgb, al = barg[i]; H, W = al.shape
    s = H / olcham; R = int(olcham * 1.15)
    ys, xs = np.mgrid[max(6, cy - R):min(K - 6, cy + R), max(6, cx - R):min(K - 6, cx + R)]
    if ys.size == 0: return
    c, t = np.cos(burch), np.sin(burch)
    u0, v0 = xs - cx, ys - cy
    acc = 0; aa = 0
    bandx = np.average(np.arange(W), weights=al[-8:].sum(0) + 1e-6)
    for du, dv in ((-.25, -.25), (.25, -.25), (-.25, .25), (.25, .25)):
        u = ((u0 + du) * c + (v0 + dv) * t) * s + bandx; v = (-(u0 + du) * t + (v0 + dv) * c) * s + H - 1
        ui, vi = np.round(u).astype(int), np.round(v).astype(int)
        ok = (ui >= 0) & (ui < W) & (vi >= 0) & (vi < H)
        A = np.where(ok, al[vi.clip(0, H - 1), ui.clip(0, W - 1)], 0)
        acc = acc + rgb[vi.clip(0, H - 1), ui.clip(0, W - 1)] * A[..., None]; aa = aa + A
    A = aa / 4; C = acc / np.maximum(aa, 1e-4)[..., None] * yorug
    sl = slice(oy + ys[0, 0], oy + ys[-1, 0] + 1), slice(ox + xs[0, 0], ox + xs[0, -1] + 1)
    # barg ostidagiga yumshoq soya
    RGB[sl] = RGB[sl] * (1 - A[..., None]) + C * A[..., None]
    AL[sl] = np.maximum(AL[sl], A)

def novda(ox, oy, x0, y0, bu, uz, q0):
    """Egri ingichka novda; nuqtalar va yo'nalishlarni qaytaradi"""
    pts = []; x, y = x0, y0; eg = rng.uniform(-.35, .35)
    for i in range(int(uz)):
        f = i / uz; b_ = bu + eg * f
        x += np.sin(b_); y -= np.cos(b_)
        pts.append((x, y, b_, f))
        r = max(1.0, q0 * (1 - .75 * f)); R = int(r) + 1
        X0, Y0 = int(x), int(y)
        if not (8 + R < X0 < K - 8 - R and 8 + R < Y0 < K - R): break
        yy, xx = np.mgrid[Y0 - R:Y0 + R + 1, X0 - R:X0 + R + 1]
        m = np.hypot(xx - x, yy - y) <= r
        RGB[oy + Y0 - R:oy + Y0 + R + 1, ox + X0 - R:ox + X0 + R + 1][m] = np.array([98, 84, 62]) * rng.uniform(.85, 1.05)
        AL[oy + Y0 - R:oy + Y0 + R + 1, ox + X0 - R:ox + X0 + R + 1][m] = 1
    return pts

for kat in range(4):
    ox, oy = (kat % 2) * K, (kat // 2) * K
    tana = novda(ox, oy, K / 2, K - 22, rng.uniform(-.08, .08), 760, 9)
    joy = []
    shox = [tana]
    n = 7
    for i in range(n):
        x, y, b_, f = tana[int(len(tana) * (.16 + .74 * i / n))]
        t = 1 if (i + kat) % 2 else -1
        shox.append(novda(ox, oy, x, y, b_ + t * rng.uniform(.75, 1.15), rng.uniform(300, 400) * (1.1 - .62 * f), 5))
    for si, pts in enumerate(shox):
        q = 40 if si else 62
        for k, i in enumerate(range(50 if si else 260, len(pts), q)):
            x, y, b_, f = pts[i]
            joy.append((x, y, b_ + (1 if k % 2 else -1) * rng.uniform(.35, 1.25), rng.uniform(135, 200)))
        x, y, b_, f = pts[-1]
        joy.append((x, y, b_ + rng.uniform(-.2, .2), rng.uniform(165, 205)))
    for z, j in enumerate(rng.permutation(len(joy))):
        x, y, bu, o = joy[j]
        qoy(ox, oy, int(rng.integers(len(barg))), int(x), int(y), bu, o, .58 + .46 * z / len(joy))
# shaffof joy ostidagi rang: eng yaqin barg rangi (mip'da oq/qora hoshiya bo'lmasin)
f, w = RGB * AL[..., None], AL.copy()
for s in (2, 6, 18, 60):
    fx, wx = xira(RGB * AL[..., None], s), xira(AL, s)
    t = (w < .02)
    f[t] = fx[t]; w[t] = wx[t]
RGB = np.where(AL[..., None] > .5, RGB, f / np.maximum(w, 1e-4)[..., None])
saqla('barg', np.concatenate([RGB, AL[..., None] * 255], -1))
print('barg qoplami %.2f' % (AL > .5).mean())
if FAQAT:
    out = {**json.load(open(f'{D}/out.json')), **out}
json.dump(out, open(f'{D}/out.json', 'w'))
