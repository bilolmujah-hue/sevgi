# Bosh teksturasi (2K): A3 portretining old va yon ko'rinishi kamera proyeksiyasi bilan UV'ga tushiriladi.
#   <blender python> yuz.py <rb/m papkasi> <Textures papkasi> <portret.raw>
# 1) portretdagi yorug'lik (soya, chetki nur) past chastotali maydon sifatida bo'lib tashlanadi; 2) old/yon silliq aralashadi;
# 3) ko'rinmagan joy — Rocketbox terisi, shu rangga tenglangan; 4) mo'ylov alohida (o'chirsa bo'ladi).
import sys, os, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umumiy import *
D, T, PR = sys.argv[1:4]
g = np.load(f'{D}/geo.npz'); V, N, F, M, U = (g[k] for k in 'VNFMU')
S = int(os.environ.get('S', 2048)) # sinov: S=1024
UP = 2 # portret 2 marta kattalashtirilgan holda keladi (lanczos)
P0 = raw(PR, 941 * UP)[:640 * UP, :1130 * UP] # faqat old va yon ko'rinish
CK = f'{D}/kesh{S}.npz'; fresh = os.path.exists(CK) and os.path.getmtime(CK) > os.path.getmtime(f'{D}/geo.npz') # proyeksiya sekin: geometriya o'zgarmasa qayta hisoblanmaydi
fc = np.where(M == 1)[0]
xy = U[fc] * [S, -S] + [0, S]
A = np.concatenate([V[F[fc]], N[F[fc]]], 2)
if fresh: ck = np.load(CK); mp, ok = ck['mp'], ck['ok']
else: mp, ok, _ = raster(xy, None, S, A)
P, Nn = mp[..., :3], mp[..., 3:]; Nn /= np.maximum(np.linalg.norm(Nn, axis=2, keepdims=True), 1e-6)

# ---- kamera (bosh.py dagi moslashda ishlatilgani)
def cam(yaw, roll, ppm, c):
    Rz = lambda a: np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    R = Rz(yaw) @ np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]]) @ Rz(roll); D0 = 1.6; pt = np.array([0, -.112, 1.6855]); pos = pt + R @ [0, 0, D0]
    def f(p):
        q = (p - pos) @ R; z = -q[..., 2]; return np.stack([c[0] + q[..., 0] / z * D0 * ppm, c[1] - q[..., 1] / z * D0 * ppm], -1), z
    return f, pos
def fix(f, A3, px): # portretning assimmetriyasi: nuqtalar bo'yicha mayda 2D tuzatish
    a, _ = f(A3); d = px - a
    far = np.array([[x, y] for x in (0, 1) for y in (0, .33, .66, 1)]) * (np.ptp(a, 0) * [3, 2.4]) + a.mean(0) - np.ptp(a, 0) * [1.5, 1.2]
    a2 = np.vstack([a, far]); d2 = np.vstack([d, far * 0]); r = lambda p, q: np.linalg.norm(p[..., None, :] - q, axis=-1)
    C = np.linalg.solve(r(a2, a2) + np.eye(len(a2)) * -.5, d2); print('nuqta xatosi px: oldin', np.abs(d).max(0).round(1), 'orta', np.abs(d).mean(0).round(1))
    def h(p):
        q, z = f(p); s = q.shape; q = q.reshape(-1, 2); o = np.empty_like(q)
        for i in range(0, len(q), 200000): o[i:i + 200000] = q[i:i + 200000] + r(q[i:i + 200000], a2) @ C
        return o.reshape(s), z
    return h
f1, pos1 = cam(np.radians(-6), np.radians(1.2), 2226, (303, 309.5)); f1 = fix(f1, g['F3'], g['FP'])
f2, pos2 = cam(-np.pi / 2, 0, 2152, (993, 308))
Sm = g['S3'] * [-1, 1, 1]; f2 = fix(f2, np.vstack([Sm]), g['SP'])

def vis(f, pos, Vv, Pm, Nm, x0): # ko'rinish: z-bufer + burchak
    q, z = f(Vv); W, H = 560, 640; sc = 2
    zz = raster((q[F] - [x0, 0]) * sc, None, W * sc, np.zeros((len(F), 3, 1)), H * sc, z[F])[2]
    p, zp = f(Pm); v = pos - Pm; c = (Nm * v).sum(-1) / np.linalg.norm(v, axis=-1)
    i = np.clip(((p - [x0, 0]) * sc).astype(int), 0, [W * sc - 1, H * sc - 1])
    zmin = zz[i[..., 1], i[..., 0]]
    return p, c, (zp < zmin + .004).astype(np.float32)
mir = np.where(P[..., :1] > 0, -1., 1.) * [1, 0, 0] + [0, 1, 1]
if fresh: p1, c1, v1, p2, c2, v2 = (ck[k] for k in ('p1', 'c1', 'v1', 'p2', 'c2', 'v2'))
else:
    p1, c1, v1 = vis(f1, pos1, V, P, Nn, 0)
    p2, c2, v2 = vis(f2, pos2, V, P * mir, Nn * mir, 560)
    np.savez(CK, mp=mp, ok=ok, **{k: np.asarray(v, np.float32) for k, v in dict(p1=p1, c1=c1, v1=v1, p2=p2, c2=c2, v2=v2).items()})

# ---- portretdan yorug'likni ajratish
def L(x, y): return bil(P0, x * UP, y * UP)
h, w = P0.shape[:2]
lo = lin(P0); l = lum(lo); mx, mn = P0.max(2), P0.min(2); sat = (mx - mn) / np.maximum(mx, .02)
r_, g_, b_ = P0[..., 0], P0[..., 1], P0[..., 2]
skin = ((r_ > g_) & (g_ > b_ * .95) & (sat > .28) & (sat < .72) & (r_ > .36)).astype(np.float32)
e1 = [(196, 305), (210, 299), (232, 296), (250, 300), (268, 317), (250, 319), (236, 319), (213, 314)]
e2 = [(341, 317), (357, 303), (376, 298.5), (396, 301), (415, 309), (397, 319), (376, 321.5), (357, 319)]
e3 = [(960, 309), (972, 300), (998, 297), (1003, 305), (998, 320), (975, 318)]
eye = poly([(a * UP, b * UP) for a, b in e1], h, w) | poly([(a * UP, b * UP) for a, b in e2], h, w) | poly([(a * UP, b * UP) for a, b in e3], h, w)
mo = poly([(a * UP, b * UP) for a, b in [(216, 449), (222, 426), (246, 410), (285, 409), (307, 419), (330, 410), (362, 415), (384, 430), (390, 455), (372, 455), (345, 449), (308, 443), (265, 448), (240, 452)]], h, w) \
   | poly([(a * UP, b * UP) for a, b in [(991, 446), (995, 425), (1015, 412), (1046, 406), (1060, 424), (1054, 436), (1030, 436), (1005, 443)]], h, w)
lips = poly([(a * UP, b * UP) for a, b in [(238, 452), (270, 446), (302, 442), (340, 446), (367, 455), (345, 478), (303, 490), (262, 476)]], h, w) | poly([(a * UP, b * UP) for a, b in [(994, 449), (1050, 432), (1052, 470), (1030, 478)]], h, w)
sk = skin * ~eye * ~mo * ~lips
# rim nuri va kuygan chekka: juda yorug' va to'yingan
sk *= (l < .62)
def delight(sig, x0, x1):
    s = np.s_[:, x0 * UP:x1 * UP]; f, d = mblur(lo[s], sk[s], sig * UP); med = np.median(lo[s][sk[s] > .5], 0)
    return f, d, med
base = None; out = np.zeros_like(lo)
for x0, x1 in ((0, 560), (560, 1130)):
    f, d, med = delight(20, x0, x1); fb, _, _ = delight(70, x0, x1)
    k = ss(.02, .2, d)[..., None]; f = f * k + fb * (1 - k)
    if base is None: base = med
    f = np.maximum(f, .004); fl = lum(f)[..., None]; ch = f / fl; mc = base / lum(base)
    # yorqinlik deyarli to'liq tekislanadi, rang farqi (yonoq qizilligi, soqol soyasi) 55% qoladi; ko'rinish umumiy tusi tenglanadi
    cm = med / lum(med)
    corr = (lum(base) / fl) ** .88 * (mc / cm) * (cm / ch) ** .45
    corr = np.clip(corr, .35, 3.2)
    dark = 1 - ss(.02, .07, l[:, x0 * UP:x1 * UP])[..., None] # soch, qosh, mo'ylov: o'z rangida
    out[:, x0 * UP:x1 * UP] = lo[:, x0 * UP:x1 * UP] * (corr * (1 - dark) + np.clip(corr, .7, 1.3) * dark)
print('teri tusi (sRGB)', srgb(base).round(3))
# yorqin dog'lar (yaltirash) yumshatiladi
ol = lum(out); lim = lum(base) * 1.22; out *= np.where(ol > lim, (lim + (ol - lim) * .3) / np.maximum(ol, 1e-4), 1)[..., None]
clean = inpaint(out, eye, 300)
nomo = inpaint(clean, mo & (blur((l < .16).astype(np.float32), 3) > .02) | (mo & (l < .2)), 500)
hf = clean - blur(clean, 5); rng = np.roll(hf, (-60 * UP, 0), (0, 1)) # yonoq g'ovaklari
nomo = np.where(mo[..., None] & (np.abs(nomo - clean).sum(2, keepdims=True) > .01), nomo + np.roll(hf, (-70 * UP, -60 * UP), (0, 1)) * .8, nomo)
src = np.clip(nomo, 0, 1)

# ---- Rocketbox terisi (to'ldiruvchi): yorug'ligi tekislangan, tusi tenglangan
half = lambda a: a if S == 2048 else a.reshape(S, 2048 // S, S, 2048 // S, -1).mean((1, 3))
RB = lin(half(tga(glob.glob(f'{T}/*head_color.tga')[0]))); rl = lum(RB); rs = srgb(RB)
rsat = (rs.max(2) - rs.min(2)) / np.maximum(rs.max(2), .02)
rk = ((rsat > .2) & (rs[..., 0] > .42) & ok).astype(np.float32); rb, rd = mblur(RB, rk, 60)
rf = RB / np.maximum(rb, .02) * base; rf = np.where((rk * ss(.05, .3, rd))[..., None] > .5, rf, base)
pore = np.clip(rl / np.maximum(blur(rl, 5), .01), .8, 1.2); pore = np.where(rk > .5, pore, 1)
fill = np.clip(mblur(rf, rk + 1e-3, 1.5)[0], 0, 1)

# ---- soch osti (kalla terisi): to'q soch rangi, mayda tola
hair = np.array([.012, .0085, .0075], np.float32)
yy, zz = P[..., 1], P[..., 2]
zl = np.interp(yy, [-.13, -.105, -.06, -.045, -.035, .012, .02, .05], [1.752, 1.752, 1.735, 1.715, 1.703, 1.703, 1.612, 1.603])
rng = np.random.default_rng(3); ns = blur(rng.normal(size=(S, S)).astype(np.float32), 1.2) ; ns /= ns.std()
sc = ss(-.004, .004, zz - zl + ns * .0015)
sc *= ~((np.abs(P[..., 0]) > .082) & (yy > -.035) & (yy < .02) & (zz < 1.70)) # quloq
hh = hair * (1 + .35 * ns)[..., None]

# ---- aralashtirish
a1 = ss(.30, .72, c1) * v1; a2 = ss(.30, .75, c2) * v2
qb = ss(1.684, 1.692, zz) * ss(1.718, 1.710, zz) # qosh dumi ham old portretdan
front = ss(.066 + .010 * qb, .046 + .014 * qb, np.abs(P[..., 0])) * ss(-.055 + .012 * qb, -.075 + .014 * qb, yy) # ko'z, burun, og'iz: faqat old portret
a1 = blur(a1, 6) * (a1 > 0) ; a2 = blur(a2, 6) * (a2 > 0)
# quloq: old portretdan olinmaydi
ear = (np.abs(P[..., 0]) > .076) & (yy > -.045); a1 = np.where(ear, a1 * .05, a1)
blue = ss(.0, .06, P0[..., 2] - P0[..., 0]); blue = blur(blue, 4) # sviter, fon: teriga tushmasin
bg = lambda p: 1 - ss(.05, .3, bil(blue, p[..., 0] * UP, p[..., 1] * UP)[..., 0])
low = ss(1.592, 1.580, zz) * (yy > -.12) # iyak osti: portretdagi soya olinmaydi
a1 = a1 * bg(p1) * (1 - low * ss(.85, .6, c1)) * ss(1.545, 1.56, zz); a2 = a2 * bg(p2) * ss(1.545, 1.56, zz)
nape = (yy > .012) & (zz < 1.625); dk = bil((l < .10).astype(np.float32), p2[..., 0] * UP, p2[..., 1] * UP)[..., 0]
a2 = np.where(nape, a2 * (1 - ss(.0, .3, blur(dk, 5))), a2)
und = ss(-.25, -.65, Nn[..., 2]) * (zz < 1.606) # iyak va jag' osti: soyali proyeksiya o'rniga tekis teri
back = ss(.004, .026, yy) * ss(1.632, 1.622, zz)
a1 = a1 * (1 - und); a2 = a2 * (1 - und) * (1 - back)
ftr = lambda a: a * ss(.45, .95, blur(((a > .04) | ~ok).astype(np.float32), 20 * S / 1024)) # chegarasi yumshoq so'nadi
a1, a2 = ftr(a1), ftr(a2)
fill = np.where(((yy > .0) & (zz < 1.64) & ok)[..., None], base, fill); fill = blur(fill, 1)
w1 = a1 * (1 + 12 * front) ; w2 = a2 * (1 - front) ** 2 * 1.2
# past chastotada keng, yuqori chastotada tor chok
ok3 = ok.astype(np.float32)
def smp(p): return bil(src, p[..., 0] * UP, p[..., 1] * UP)
s1, s2 = smp(p1), smp(p2)
def mix(k): # k — keskinlik
    x, y = w1 ** k, w2 ** k; z = (.10 ** k); t = x + y + z * (1 - ss(0, .3, w1 + w2)) + 1e-6
    return x / t, y / t
lum1, lum2 = s1, s2
lowF = lambda a, ww: mblur(a, ww, 14)[0]
x, y = mix(1.2); x2, y2 = mix(4)
B1, B2 = lowF(s1, (w1 > .02) * ok3 + 1e-4), lowF(s2, (w2 > .02) * ok3 + 1e-4)
Bf = lowF(fill, ok3 + 1e-4)
col = (B1 * x[..., None] + B2 * y[..., None] + Bf * (1 - x - y)[..., None]) + ((s1 - B1) * x2[..., None] + (s2 - B2) * y2[..., None] + (fill - Bf) * (1 - x2 - y2)[..., None])
pore = np.where((yy > .0) & (zz < 1.64), 1, pore)
isdark = ss(.09, .04, lum(col))
col = col * (1 + (pore - 1) * .75 * (1 - isdark))[..., None]
# UV'dagi ikkinchi tekislash: jag' osti, bo'yin — proyeksiya va to'ldirilgan teri bir xil past chastotali tusda
on1 = lambda m_: np.where(front > .02, bil(m_, p1[..., 0] * UP, p1[..., 1] * UP)[..., 0], 0)
lipU = on1(blur(lips.astype(np.float32), 2)); moU = on1(blur(mo.astype(np.float32), 5)) * (1 - ss(.1, .5, lipU))
lk = (ok & (lum(col) > .055) & (sc < .1)).astype(np.float32) * (1 - ss(.1, .4, lipU)); LF, ld = mblur(col, lk, 8 * S / 1024)
ax_ = np.abs(P[..., 0]); mouth = ss(.052, .036, ax_) * ss(1.598, 1.606, zz) * (yy < -.08)
jaw = np.maximum(ss(1.606, 1.590, zz), ss(1.652, 1.622, zz) * (1 - mouth)); jaw = jaw * (1 - .9 * ((ax_ > .072) & (yy > -.045) & (yy < .02) & (zz > 1.634)))
nos = .55 * ss(.034, .026, ax_) * ss(1.652, 1.660, zz) * ss(1.704, 1.696, zz) * (yy < -.09)
wq = np.maximum(np.maximum(jaw, nos), moU * .9) * ss(.02, .2, ld)
eq = np.clip(base / np.maximum(LF, .01), .7, 2.4) ** .9; det = np.where((moU > .3)[..., None], LF + (col - LF) * (1 - .65 * moU[..., None]), col)
col = col + (det * eq - col) * (wq * (lk > 0))[..., None]
# mo'ylov o'rni: chiziq va to'q qoldiqlar butunlay silliq teri bilan almashadi (mo'ylovsiz holat uchun)
ms = ss(.12, .45, moU) * (ld > .02) * (1 - ss(.02, .2, lipU)); pn = rng.normal(size=(S, S)).astype(np.float32); pn = blur(pn, 1.1); pn /= pn.std()
col = col + (LF * eq * (1 + .035 * pn)[..., None] - col) * ms[..., None]
# soch zonasi: portretda ko'ringan chiziq saqlanadi, qolgani to'ldiriladi
seen = np.clip(w1 + w2, 0, 1) * ss(1.765, 1.75, zz)
col = col * (1 - sc[..., None]) + hh * sc[..., None]
col = np.where((lum(col) < .06)[..., None], col * .6 + hh * .4, col)
# og'iz ichi va ko'z orollari Rocketbox'dan (UV: v > 0.6)
col = col * (1 + (np.array([.96, 1.02, 1.07]) - 1) * (1 - sc[..., None])) # o'yin rang berishi terini qizartiradi
inside = np.zeros((S, S), bool); inside[int(S * .6):, :int(S * .25)] = True; inside[int(S * .84):, :int(S * .37)] = True
eyeb = RB.copy(); eyeb[int(S * .84):, int(S * .19):int(S * .36)] *= [.70, .66, .60]
qx, qy = (np.mgrid[0:S, 0:S][::-1] + .5) / S; iris = ss(.0205, .0165, np.hypot(qx - .2625, qy - .932))[..., None]; eyeb = eyeb * (1 - iris) + eyeb * iris * np.array([.36, .225, .14]) # ko'z: to'qroq jigarrang
col = np.where(inside[..., None], eyeb, col)
# lab ichki cheti va teshiklar: UV'dan tashqarisi cho'ziladi
okk = ok | inside
col = grow(np.clip(col, 0, 1), okk, 16)

# ---- mo'ylov: alohida RGBA (UV bo'lagi)
ma = ss(.085, .035, l) * blur(mo.astype(np.float32), 2); m2 = np.where(front > .02, bil(ma, p1[..., 0] * UP, p1[..., 1] * UP)[..., 0] * v1, 0) * ok
m2 = m2 * ~inside; ys, xs = np.where(m2 > .05); bx = [max(0, xs.min() - 16), max(0, ys.min() - 16), xs.max() + 16, ys.max() + 16]
mc = bil(np.clip(lo, 0, .06), p1[..., 0] * UP, p1[..., 1] * UP)
MB = np.concatenate([srgb(mc * .7), m2[..., None]], 2)[bx[1]:bx[3], bx[0]:bx[2]]
save(f'{D}/moylov.raw', MB); print('moylov uv', [round(b / S, 5) for b in bx])
open(f'{D}/moylov.json', 'w').write(str([b / S for b in bx]))

# ---- normal: Rocketbox relyefi, kalla terisida silliq; portretdan mayda g'ovak
nm = half(tga(glob.glob(f'{T}/*head_normal.tga')[0]))[..., :3] * 2 - 1; nm[..., 1] *= -1
hl = blur(lum(col), 1.) - blur(lum(col), 4.); gx = np.roll(hl, -1, 1) - np.roll(hl, 1, 1); gy = np.roll(hl, -1, 0) - np.roll(hl, 1, 0)
kf = (1 - sc) * ok * (1 - isdark) * ~inside
sm = np.where(inside, 1, .62 * (1 - sc) + .08 * sc)
nm[..., 0] = nm[..., 0] * sm - gx * 2.2 * kf; nm[..., 1] = nm[..., 1] * sm + gy * 2.2 * kf
nm /= np.linalg.norm(nm, axis=2, keepdims=True)
save(f'{D}/yuz_n.raw', nm * .5 + .5)
save(f'{D}/yuz.raw', srgb(col))
# teri niqobi / roughness / specular
sp = half(tga(glob.glob(f'{T}/*head_specular.tga')[0]))[..., 0]; p95 = np.percentile(sp[rk > .5], 95); s = np.clip(sp / max(p95, .09), 0, 1)
sm = (1 - sc) * ss(.03, .08, lum(col)) * ~inside * ok; lipm = np.where(front > .02, bil(lips.astype(np.float32), p1[..., 0] * UP, p1[..., 1] * UP)[..., 0], 0)
rough = .62 - .16 * s - .1 * lipm; spec = .4 + .45 * s + .1 * lipm
pk = np.stack([sm, np.where(inside, .6, .75 + (rough - .75) * sm), np.where(inside, .35, .15 + (spec - .15) * sm)], 2)
save(f'{D}/yuz_s.raw', pk)
if 'dbg' in sys.argv: save(f'{D}/dbg.raw', np.stack([x2, y2, sc], 2))
