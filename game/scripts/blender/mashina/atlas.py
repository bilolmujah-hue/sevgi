"""Mashina atlasi: python atlas.py <xom papka>. A kanali: 0 = teshik (deraza, g'ildirak), 0.5 = detal, 1 = bo'yoq.
Bo'yoq joylariga rasm rangi tushmaydi - faqat eshik choklari; detal (chiroq, panjara, rom) namunadan."""
import sys, os, json
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from chizma import M, R
D = sys.argv[1]; K = 1360; KENG = [1340, 660, 660]
TART = ['taksi', 'sedan', 'avtobus', 'sport', 'hashamat', 'elektr']
J = json.load(open(f'{D}/mashina.json'))

def xira(a, s):
    if a.ndim == 3 and s > 6 or a.ndim == 2 and s > 14:            # katta xiralik: kichraytirib hisoblash
        q = 4; H, W = a.shape[:2]; h, w = -(-H // q), -(-W // q); b = np.pad(a, [(0, h * q - H), (0, w * q - W)] + [(0, 0)] * (a.ndim - 2), mode='edge')
        b = xira(b.reshape(h, q, w, q, *a.shape[2:]).mean((1, 3)), s / q); yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); return namuna(np.pad(b, [(0, 1), (0, 1)] + [(0, 0)] * (a.ndim - 2), mode='edge'), np.clip((xx - 1.5) / q, 0, w), np.clip((yy - 1.5) / q, 0, h)).astype(np.float32)
    r = max(1, int(s * 3)); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum(); a = a.astype(np.float32)
    for ax in (0, 1):
        a = np.moveaxis(a, ax, 0); p = np.pad(a, [(r, r)] + [(0, 0)] * (a.ndim - 1), mode='edge'); o = 0
        for i, w in enumerate(k): o = o + p[i:i + len(a)] * w
        a = np.moveaxis(o.astype(np.float32), 0, ax)
    return a
def namuna(im, X, Y):
    H, W = im.shape[:2]; X = np.clip(X, 0, W - 1.001); Y = np.clip(Y, 0, H - 1.001); i, j = X.astype(int), Y.astype(int); a, b = X - i, Y - j
    if im.ndim == 3: a, b = a[..., None], b[..., None]
    return (im[j, i] * (1 - a) + im[j, i + 1] * a) * (1 - b) + (im[j + 1, i] * (1 - a) + im[j + 1, i + 1] * a) * b
def poly(p, X, Y):
    """Silliq chetli ko'pburchak (0..1)"""
    d = np.full(X.shape, 1e9); ins = np.zeros(X.shape, bool); n = len(p)
    for i in range(n):
        (ax, ay), (bx, by) = p[i], p[(i + 1) % n]; vx, vy = bx - ax, by - ay; l = vx * vx + vy * vy + 1e-9
        t = np.clip(((X - ax) * vx + (Y - ay) * vy) / l, 0, 1); d = np.minimum(d, np.hypot(X - ax - t * vx, Y - ay - t * vy))
        if ay != by: ins ^= ((ay > Y) != (by > Y)) & (X < vx * (Y - ay) / vy + ax)
    return np.where(ins, d, -d)
s01 = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)

def boyoqmi(c, rang):
    r, g, b = c[..., 0], c[..., 1], c[..., 2]; l = c.mean(-1); ch = c.max(-1) - c.min(-1)
    if rang == 'sariq': return np.maximum(s01(r - b, 55, 85) * s01(g / np.maximum(r, 1), .56, .64) * s01(r, 70, 110), s01(r - b, 8, 20) * s01(r, 190, 215))
    if rang == 'kok': return s01(b - np.maximum(r, g), 14, 30)
    if rang == 'yashil': return s01(g - r, 22, 40) * s01(g - b, 8, 20)
    if rang == 'oq': return s01(l, 128, 150) * (1 - s01(ch, 28, 45))
    return (1 - s01(l - xira(l, 11), 16, 30)) * (1 - s01(ch, 30, 50)) * (1 - s01(l, 125, 150))   # qora

def simm(p, o): return [(2 * o - x, y) for x, y in p]
def katak(nom):
    m, j = M[nom], J[nom]; C = np.zeros((K, K, 4), np.float32); C[..., :3] = 255; C[..., 3] = 1
    q = m['quti'][0]; hs = KENG[0] * (q[3] - q[1] + 1) / (q[2] - q[0] + 1)
    for v in range(3):
        orqa_yoq = v == 2 and len(m['quti']) < 3; i = 1 if orqa_yoq else v; q = m['quti'][i]; w0 = q[2] - q[0] + 1
        w, h = KENG[v], int(np.ceil(KENG[v] * (q[3] - q[1] + 1) / w0)); k = w0 / w
        im = np.fromfile(f'{D}/{nom}_{["yon","old","orqa"][i]}.raw', np.uint8).reshape(m['olcham'][i][1], m['olcham'][i][0], 3).astype(np.float32)
        fon = np.fromfile(f'{D}/{nom}_{["yon","old","orqa"][i]}_fon.raw', np.uint8).reshape(im.shape[:2]).astype(np.float32)
        if k > 1.15: im = xira(im, .35 * k)
        py, px = np.mgrid[0:h, 0:w].astype(np.float32); ax, ay = (px + .5) * k + q[0] - .5, (py + .5) * k + q[1] - .5
        c = namuna(im, ax, ay); F = namuna(xira(fon, 1.5), ax, ay)
        W = 1800 if v == 0 else 900; X = (px + .5) * W / w + (900 if i == 2 else 0); Y = (py + .5) * W / w + (0 if v == 0 else j['t1'])
        e = w / W                                                       # varaq pikseli -> atlas pikseli
        p = boyoqmi(c, m['rang']); p = s01(xira(p, .8), .35, .65)
        for pl in (m.get('toza') or [[], [], []])[v]: p = np.maximum(p, np.clip(poly(pl, X, Y) * e + .5, 0, 1))
        for pl in (m.get('detal') or [[], [], []])[v] if not orqa_yoq else []: p = p * (1 - np.clip(poly(pl, X, Y) * e + .5, 0, 1))
        l = c.mean(-1); L = xira(l, 7); chiz = np.clip(l / np.maximum(L, 1), .3, 1); chiz = np.where(chiz < .9, chiz, 1); chiz = 1 - (1 - chiz) * (0.9 if m['rang'] != 'qora' else .0)
        if orqa_yoq:                                                    # avtobus orqasi: namunada yo'q, o'zimiz chizamiz
            c[:] = 255; p[:] = 1; chiz[:] = 1; F = F * 0
            def qut(P, rang):
                a = np.clip(poly(P, X, Y) * e + .5, 0, 1); c[:] = c * (1 - a[..., None]) + np.array(rang, np.float32) * a[..., None]; p[:] = p * (1 - a)
            qut(R(150, 640, 752, 700), (16, 17, 19)); qut([(165, 720), (737, 720), (745, 900), (157, 900)], (26, 30, 34)); qut(R(260, 655, 640, 690), (34, 35, 38))
            for yy in range(1010, 1120, 14): qut(R(300, yy, 600, yy + 7), (14, 60, 34))
            qut(R(352, 1150, 548, 1200), (225, 225, 225)); qut(R(95, 1238, 805, 1246), (20, 20, 22))
        rgb = np.where(p[..., None] > 0, 0, 0) + 255 * chiz[..., None] * p[..., None] + c * (1 - p[..., None])
        # rasm foni: ichkaridagi eng yaqin qiymat bilan to'ldiriladi
        T = np.concatenate([rgb, p[..., None]], -1); ich = 1 - s01(F, .04, .12); A = T.copy(); g = ich.copy()
        A = np.where(ich[..., None] > .5, T, 0); tol = ich > .5
        for sg in (1.5, 4, 12, 40):
            a = xira(T * ich[..., None], sg); b = xira(ich, sg); z = ~tol & (b > .02); A[z] = a[z] / b[z][:, None]; tol |= z
        A[~tol] = (255, 255, 255, 1); rgb, p = A[..., :3], A[..., 3]
        hol = np.zeros(p.shape, np.float32); koy = lambda pl: np.maximum(hol, np.clip(poly(pl, X, Y) * e + .5, 0, 1))
        if v == 0:
            for pl in m['oyna']: hol = koy(pl)
            if nom == 'avtobus': hol = hol * (1 - s01(c[..., 0] - c[..., 2], 40, 70))   # sariq tutqichlar qoladi
            for gx, gy in m['g']: hol = np.maximum(hol, np.clip((m['r'] + 4 - np.hypot(X - gx, Y - gy)) * e + .5, 0, 1))
        elif v == 1: hol = koy(m['old_oyna'])
        elif m['orqa_oyna']: hol = koy(m['orqa_oyna'])
        a = (.5 + .5 * p) * (1 - hol)
        x0, y0 = (10, 10) if v == 0 else ((10 if v == 1 else 690), int(round(20 + hs)))
        h2 = min(h, K - y0); C[y0:y0 + h2, x0:x0 + w] = np.concatenate([rgb, a[..., None]], -1)[:h2]
        # disk (g'ildirak yuzi) - aylanada aylanadi, shuning uchun yorug'lik o'rtachalanadi
        if v == 0:
            gx, gy = m['g'][-1 if nom == 'avtobus' else 0]; n = 256; yy, xx = np.mgrid[0:n, 0:n]; u, t = (xx - 127.5) / 126, (yy - 127.5) / 126; ks = w0 / 1800
            d = namuna(im, (gx + u * m['disk']) * ks + q[0], (gy + t * m['disk']) * ks + q[1]); C[K - 260:K - 4, 10:266, :3] = d; C[K - 260:K - 4, 10:266, 3] = .5
    for n, (rgb, a) in enumerate([((255,)*3, 1), ((22, 22, 24), .5), ((44, 46, 50), .5), ((205, 207, 210), .5), ((13, 13, 14), .5), ((178, 170, 158), .5), ((230, 130, 20), .5), ((170, 14, 12), .5), ((238, 188, 28), .5), ((26, 74, 62), .5), ((120, 130, 138), .5)]):
        C[K - 250:K - 218, 290 + n * 36:322 + n * 36] = (*rgb, a)
    return C
A = np.zeros((K * 2, K * 3, 4), np.uint8)
for i, n in enumerate(TART):
    if n not in J: continue
    c = katak(n); c[..., 3] *= 255; A[(i // 3) * K:(i // 3 + 1) * K, (i % 3) * K:(i % 3 + 1) * K] = np.clip(c + .5, 0, 255)
A.tofile(f'{D}/atlas.raw')
