import numpy as np
def tga(p):
    b = open(p, 'rb').read(); w, h, ch = int.from_bytes(b[12:14], 'little'), int.from_bytes(b[14:16], 'little'), b[16] // 8
    a = np.frombuffer(b, np.uint8, w * h * ch, 18 + b[0]).reshape(h, w, ch)
    if not b[17] & 32: a = a[::-1]
    return (a[..., [2, 1, 0, 3]] if ch == 4 else a[..., ::-1]).astype(np.float32) / 255
def raw(p, h, ch=3): # sharp raw
    a = np.fromfile(p, np.uint8); return a.reshape(h, -1, ch).astype(np.float32) / 255
def save(p, a):
    a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); a.tofile(p)
    open(p + '.txt', 'w').write(f'{a.shape[1]} {a.shape[0]} {a.shape[2]}')
lin = lambda c: np.where(c <= .04045, c / 12.92, ((np.maximum(c, 0) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def _gb(a, s):
    r = int(s * 3 + 1); k = np.exp(-.5 * (np.arange(-r, r + 1) / s) ** 2); k = (k / k.sum()).astype(np.float32)
    for ax in (0, 1):
        n = a.shape[ax]; p = np.take(a, np.clip(np.arange(-r, n + r), 0, n - 1), ax); o = np.zeros_like(a)
        for i, q in enumerate(k): o += q * (p[i:i + n] if ax == 0 else p[:, i:i + n])
        a = o
    return a
def blur(a, s):
    """Gauss (chekka cho'zilgan). Katta sigma: kichraytirilgan nusxada (tez), keyin bichiziqli kattalashtirish"""
    a = np.asarray(a, np.float32)
    if s < .3: return a
    k = int(s // 3)
    if k < 2: return _gb(a, s)
    h, w = a.shape[:2]; H, W = -(-h // k), -(-w // k); p = np.pad(a, ((0, H * k - h), (0, W * k - w)) + ((0, 0),) * (a.ndim - 2), 'edge'); d = _gb(p.reshape((H, k, W, k) + a.shape[2:]).mean((1, 3)), s / k)
    for ax, n in ((0, h), (1, w)):
        x = np.clip((np.arange(n) + .5) / k - .5, 0, d.shape[ax] - 1); i = np.minimum(x.astype(int), max(d.shape[ax] - 2, 0)); j = np.minimum(i + 1, d.shape[ax] - 1); f = (x - i).astype(np.float32); f = f.reshape((-1,) + (1,) * (a.ndim - 1)) if ax == 0 else f.reshape((1, -1) + (1,) * (a.ndim - 2)); d = np.take(d, i, ax) * (1 - f) + np.take(d, j, ax) * f
    return d
def mblur(a, m, s):
    d = blur(m, s); return blur(a * (m[..., None] if a.ndim == 3 else m), s) / np.maximum(d[..., None] if a.ndim == 3 else d, 1e-4), d
def bil(im, x, y):
    h, w = im.shape[:2]; x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    i, j = x.astype(int), y.astype(int); f, g = (x - i)[..., None], (y - j)[..., None]
    if im.ndim == 2: im = im[..., None]
    return im[j, i] * (1 - f) * (1 - g) + im[j, i + 1] * f * (1 - g) + im[j + 1, i] * (1 - f) * g + im[j + 1, i + 1] * f * g
def raster(XY, F, n, attrs, h=None, zbuf=None):
    """XY piksel (nF,3,2), attrs (nF,3,k) -> xarita va niqob. zbuf: (nF,3) chuqurlik (kichigi yaqin)"""
    h = h or n; k = attrs.shape[2]; out = np.zeros((h, n, k), np.float32); ok = np.zeros((h, n), bool); zb = np.full((h, n), 1e9, np.float32)
    for t in range(len(XY)):
        a, b, c = XY[t]; d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-9: continue
        x0, y0 = np.floor(XY[t].min(0)).astype(int); x1, y1 = np.ceil(XY[t].max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, n), min(y1, h)
        if x0 >= x1 or y0 >= y1: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        u = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / d; v = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / d
        e = -1e-3; m = (u >= e) & (v >= e) & (u + v <= 1 - e)
        if not m.any(): continue
        w = np.stack([1 - u - v, u, v], -1)
        if zbuf is not None:
            z = w @ zbuf[t]; m &= z < zb[y0:y1, x0:x1]; zb[y0:y1, x0:x1][m] = z[m]
        out[y0:y1, x0:x1][m] = (w @ attrs[t])[m]; ok[y0:y1, x0:x1] |= m
    return out, ok, zb
def grow(a, ok, it=12):
    """UV chekkasidan tashqariga cho'zish"""
    a = a.copy(); ok = ok.copy()
    for _ in range(it):
        s = np.zeros_like(a); c = np.zeros(ok.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            o = np.roll(ok, (dy, dx), (0, 1)); s += np.roll(a, (dy, dx), (0, 1)) * o[..., None]; c += o
        n = ~ok & (c > 0); a[n] = s[n] / c[n][:, None]; ok |= n
    return a
def poly(pts, h, w):
    Y, X = np.mgrid[0:h, 0:w] + .5; r = np.zeros((h, w), bool); q = pts[-1]
    for p in pts:
        c = (p[1] > Y) != (q[1] > Y); r ^= c & (X < (q[0] - p[0]) * (Y - p[1]) / ((q[1] - p[1]) or 1e-9) + p[0]); q = p
    return r
def inpaint(a, m, it=400):
    """niqob ichini chekkadagi ranglar bilan silliq to'ldirish"""
    ys, xs = np.where(m); p = 6; y0, y1, x0, x1 = ys.min() - p, ys.max() + p, xs.min() - p, xs.max() + p
    s = a[y0:y1, x0:x1].copy(); k = m[y0:y1, x0:x1]; s[k] = s[~k].mean(0)
    for _ in range(it):
        q = (np.roll(s, 1, 0) + np.roll(s, -1, 0) + np.roll(s, 1, 1) + np.roll(s, -1, 1)) / 4; s[k] = q[k]
    a = a.copy(); a[y0:y1, x0:x1] = s; return a
