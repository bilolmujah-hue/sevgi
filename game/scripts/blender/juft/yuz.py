# Bosh va soch teksturalari: A5 rasmlari (old, yon, orqa, tepa) UV'ga proyeksiya qilinadi.
#   <blender python> yuz.py <m|f> <assets-src/juft> <Rocketbox Textures papkasi>     (S=1024 — tez sinov)
import sys, os, glob, json
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umumiy import *
import nuqta
g, J, T = sys.argv[1:4]; c = nuqta.G[g]; D = f'{J}/{g}'; S = int(os.environ.get('S', 2048)); rg = np.random.default_rng(3)
def img(n): w, h, _ = map(int, open(f'{J}/rasm/{n}.raw.txt').read().split()); return np.fromfile(f'{J}/rasm/{n}.raw', np.uint8).reshape(h, w, 3).astype(np.float32) / 255
q = np.load(f'{D}/geo.npz'); V, N, F, M, U = (q[k] for k in 'VNFMU'); f1 = M == 1
G3 = lambda P: np.stack([P[..., 0] * 1e3, (P[..., 1] - c['y0']) * 1e3, (P[..., 2] - c['ez']) * 1e3], -1)
class Rb2: # 2D tuzatish: nuqtalarda aniq, uzoqda nol
    def __init__(s, A, B):
        far = np.array([[x, y] for x in (-190, 0, 190) for y in (-190, 0, 190) if x or y], float); s.A = np.vstack([A, far]); d = np.vstack([B - A, far * 0]); r = np.linalg.norm(s.A[:, None] - s.A, axis=-1); s.C = np.linalg.solve(r + np.eye(len(r)) * -1.5, d)
    def __call__(s, p):
        o = np.empty_like(p); f = p.reshape(-1, 2); w = o.reshape(-1, 2)
        for i in range(0, len(f), 200000): w[i:i + 200000] = f[i:i + 200000] + np.linalg.norm(f[i:i + 200000, None] - s.A, axis=-1) @ s.C
        return w.reshape(p.shape)
fx1, fx2 = Rb2(q['fp'][:, 0], q['fp'][:, 1]), Rb2(q['sp'][:, 0], q['sp'][:, 1])
px = lambda v, a, b: np.stack([v[1] + a * v[3] / 1e3, v[2] - b * v[4] / 1e3], -1)
def p_old(m): k = fx1(m[..., [0, 2]].astype(np.float64)); return px(c['old'], k[..., 0], k[..., 1])
def p_yon(m): k = fx2(m[..., [1, 2]].astype(np.float64)); return px(c['yon'], k[..., 0], k[..., 1])
p_orqa = lambda m: px(c['orqa'], -m[..., 0], m[..., 2]); p_tepa = lambda m: px(c['tepa'], m[..., 0], m[..., 1] - c['tepa'][5])
smp = lambda I, p: bil(I, p[..., 0] - .5, p[..., 1] - .5)
def fon(I): # chetga ulangan och kulrang fon
    m = ((I.max(2) - I.min(2)) < .09) & (I.min(2) > .62); k = 6; h, w = m.shape; s = m[:h // k * k, :w // k * k].reshape(h // k, k, w // k, k).mean((1, 3)) > .5; r = np.zeros_like(s); r[0] = r[:, 0] = r[:, -1] = True; r &= s
    for _ in range(600):
        n = r.copy(); n[1:] |= r[:-1]; n[:-1] |= r[1:]; n[:, 1:] |= r[:, :-1]; n[:, :-1] |= r[:, 1:]; n &= s
        if (n == r).all(): break
        r = n
    R = np.zeros((h, w), bool); b = np.kron(r, np.ones((k, k), bool)); R[:b.shape[0], :b.shape[1]] = b; return (blur(R.astype(np.float32), 3) > .15) & (m | (blur(R.astype(np.float32), 3) > .6))
def fill(I, ok): # yaroqsiz joyni yaqin yaroqli rang bilan to'ldirish (ko'p bosqichli)
    o = I * ok[..., None]; d = ok.astype(np.float32); r = I.copy(); need = ~ok
    for s in (2, 6, 18, 60, 160):
        if not need.any(): break
        a = blur(o, s); b = blur(d, s); k = need & (b > .02); r[k] = a[k] / b[k][:, None]; need &= ~k
    return r
is_hair = (lambda I: (lum(lin(I)) < .10) & (I.max(2) < .42) & (I[..., 2] < I[..., 0] * 1.12 + .012)) if g == 'm' else (lambda I: (I[..., 0] > I[..., 2] * 1.9) & (I[..., 1] < I[..., 0] * .62) & (I[..., 0] < .80))
skinm = lambda I: ((I[..., 0] > I[..., 1]) & (I[..., 1] > I[..., 2]) & (I[..., 0] > .55) & (I[..., 2] > I[..., 0] * .42)).astype(np.float32)
A1, A2 = img(c['old'][0]), img(c['yon'][0])
def tayyor(I, mm2px, sig=26):
    """fon to'ldiriladi, yorug'lik (past chastota) yumshoq tekislanadi"""
    bg = fon(I); L = lin(fill(I, ~bg)); sk = skinm(I) * ~bg; f, d = mblur(L, sk, sig); med = np.median(L[sk > .5], 0); fb, _ = mblur(L, sk, 90); k = ss(.03, .25, d)[..., None]; f = np.maximum(f * k + fb * (1 - k), .02)
    r = (lum(med) / lum(f))[..., None] ** .62; r = r * ((med / lum(med)) / (f / lum(f)[..., None])) ** .25; hair = blur(is_hair(I).astype(np.float32), 2)[..., None]; r = np.clip(r, .6, 2.) * (1 - hair) + hair; return L * r, med, sk
L1, med1, sk1 = tayyor(A1, 0); L2, med2, sk2 = tayyor(A2, 0); base = med1; L2 = L2 * (med1 / med2); print('teri', srgb(base).round(3))
h, w = A1.shape[:2]; yy, xx = np.mgrid[0:h, 0:w] + .5
def mmpoly(P, v): return poly([(v[1] + a * v[3] / 1e3, v[2] - b * v[4] / 1e3) for a, b in P], h, w)
ek = [((x0, z) if s > 0 else (-x0, z)) for s in (1,) for x0, z in ()]
eye = np.zeros((h, w), bool)
R_, L_ = [np.array([r, l]) for r, l in ((c['F'][0][1], c['F'][0][2]),)][0], np.array([c['F'][1][1], c['F'][1][2]])
for i in (0, 1):
    a, b = R_[i], L_[i]; t = np.linspace(0, 1, 12); top = [(lerp_ := a + (b - a) * u)[0:2] + [0, 5.0 * np.sin(np.pi * u) ** .8] for u in t]; bot = [(a + (b - a) * u) + [0, -5.2 * np.sin(np.pi * u) ** .8] for u in t[::-1]]; eye |= mmpoly([tuple(p) for p in top + bot], c['old'])
L1o = L1.copy(); L1 = inpaint(L1, eye, 160)
# ---- UV xaritasi
fc = np.where(f1)[0]; Bm = q['blink']; at = np.concatenate([V[F[fc]], N[F[fc]], Bm[F[fc]]], 2); mp, ok, _ = raster(U[fc] * [S, -S] + [0, S], None, S, at.astype(np.float32))
P = G3(mp[..., :3]); Nn = mp[..., 3:6]; Nn /= np.maximum(np.linalg.norm(Nn, axis=2, keepdims=True), 1e-6); PB = G3(mp[..., 6:9]); x, y, z = P[..., 0], P[..., 1], P[..., 2]; ax = np.abs(x)
def vis(proj, axis, sgn, Pq): # orto z-bufer, 0.5 mm katak
    m = G3(V); a = [i for i in (0, 1, 2) if i != axis]; s = 2.; W = 520; X = (m[F][..., a] + 130) * s; zb = raster(X, None, W, np.zeros((len(F), 3, 1), np.float32), W, (m[F][..., axis] * sgn))[2]; i = np.clip(((Pq[..., a] + 130) * s).astype(int), 0, W - 1); return (Pq[..., axis] * sgn < zb[i[..., 1], i[..., 0]] + 3.5).astype(np.float32)
v1 = vis(None, 1, 1, P); Pm = P * [1, 1, 1]; Pm[..., 0] = ax; v2 = vis(None, 0, -1, Pm)
ear = ss(62 if g == 'f' else 70, 67 if g == 'f' else 75, ax) * ss(20, 30, y) * ss(20, 14, z) * ss(-60, -52, z)
a1 = ss(.28, .70, -Nn[..., 1]) * v1 * (1 - ear); a2 = ss(.22, .70, np.abs(Nn[..., 0])) * v2; low = ss(-128, -112, z); a1 *= low; a2 *= ss(-132, -112, z)
und = ss(-.35, -.75, Nn[..., 2]) * (z < -75) * (y > -78 + (20 if g == 'f' else 0)); a1 *= 1 - und; a2 *= 1 - und * .7
front = ss(47, 33, ax) * ss(-20 if g == 'f' else -40, -32 if g == 'f' else -52, y) # ko'z, burun, og'iz: faqat old rasm
eyez = ss(62, 54, ax) * ss(-14, -9, z) * ss(26, 21, z) * (y < -10); front = np.maximum(front, eyez * v1)
a1 = blur(a1, 5) * (a1 > 0); a2 = blur(a2, 5) * (a2 > 0); nape = ss(60, 80, y) * ss(-60, -72, z); a2 *= 1 - nape * .4
p1, p2 = p_old(P), p_yon(np.stack([ax, y, z], -1)); bn = ss(-78, -90, z); a1 *= 1 - bn * (1 - ss(.7, .98, smp(blur(sk1, 4)[..., None], p1)[..., 0])); a2 *= 1 - bn * (1 - ss(.7, .98, smp(blur(sk2, 4)[..., None], p2)[..., 0])); s1, s2 = smp(L1, p1), smp(L2, p2)
rb = lin(tga(glob.glob(f'{T}/*head_color.tga')[0])[..., :3]); rb = rb if S == 2048 else rb[::2, ::2]
pn = blur(rg.normal(size=(S, S)).astype(np.float32), 1.3 * S / 2048); pn /= pn.std(); fl = base * (1 + .035 * pn)[..., None]
okf = ok.astype(np.float32); w1, w2 = a1 * (1 + 14 * front), a2 * (1 - front) ** 2 * 1.15; k14 = 16 * S / 2048
def mix(k): a, b = w1 ** k, w2 ** k; e = .06 ** k * (1 - ss(0, .35, w1 + w2)) + 1e-7; t = a + b + e; return a / t, b / t
hz = ss(-2, 6, 0 * z) # to'ldirgich
xa, ya = mix(1.3); xb, yb = mix(5); B1 = mblur(s1, (w1 > .02) * okf + 1e-4, k14)[0]; B2 = mblur(s2, (w2 > .02) * okf + 1e-4, k14)[0]; Bf = np.broadcast_to(base, s1.shape)
col = B1 * xa[..., None] + B2 * ya[..., None] + Bf * (1 - xa - ya)[..., None] + (s1 - B1) * xb[..., None] + (s2 - B2) * yb[..., None] + (fl - Bf) * (1 - xb - yb)[..., None]
# UV'da ikkinchi yengil tekislash: jag' osti va bo'yin yuz bilan bir tusda (chiziq qolmaydi)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
e = nuqta.soch_e(c, P).astype(np.float32); hairz = ss(1, 9, e) if g == 'f' else ss(-3, 11, e + 1.4 * pn) # yigit: chegarada siyrak tola soyasi
lipz = ss(32, 26, ax) * ss(-84, -80, z) * ss(-50, -54, z) * (y < -35); lk = (ok & (lum(col) > .16) & (e < -4)).astype(np.float32) * (1 - lipz); lk *= (w1 + w2 > .25); LF, ld = mblur(col, lk, 11 * S / 2048)
zj = np.interp(y, *(((-80, -60, 45), (-119, -112, -62)) if g == 'm' else ((-58, -40, 48), (-104, -101, -52)))); nk = np.maximum(ss(5, -9, z - zj), und) # jag' chizig'idan past: bo'yin va iyak osti
k_ = S / 2048; good = (lk * (1 - nk) * (1 - ear) * ss(.35, .6, w1 + w2) * (1 - ss(20, 32, z) * .7)).astype(np.float32); LS = np.broadcast_to(base, col.shape); wsum = 0
for s_, th in ((240, .02), (110, .05), (50, .12)): a_, d_ = mblur(col, good, s_ * k_); t_ = ss(th * .2, th, d_)[..., None]; LS = LS * (1 - t_) + a_ * t_
LS = LS * (1 - .10 * nk[..., None]); hp = np.clip(col / np.maximum(LF, .02), .72, 1.25); hp = np.where((lk > 0)[..., None], hp, 1) * np.where((w1 + w2 > .25)[..., None], 1, (1 + .03 * pn)[..., None]) # tus silliq, faqat mayda teri tafsiloti qoladi
tk = np.clip(np.maximum(nk, ss(24, 40, z) * ss(6, -4, e) * .85), 0, 1) * (1 - ear); tk = blur(tk.astype(np.float32), 6 * k_)[..., None]; col = col * (1 - tk) + LS * hp * tk
hc = np.array(c['rang']) * .55; col = col * (1 - hairz[..., None]) + (hc * (1 + .3 * pn)[..., None]) * hairz[..., None]
if g == 'f': # kiprik va qosh qoladi; ko'z osti ko'karishi yumshatiladi
    pass
# ---- og'iz ichi va ko'z orollari Rocketbox'dan
ins = np.zeros((S, S), bool); ins[int(S * .6):, :int(S * .25)] = True; ins[int(S * .84):, :int(S * .37)] = True; ins &= ~(ok & (Nn[..., 1] < -.2) & (z > -40) & (z < 60) & (ax > 8) & False)
qx, qy = (np.mgrid[0:S, 0:S][::-1] + .5) / S; rr = np.hypot(qx - .2625, qy - .932); iris = ss(.0205, .0175, rr); il = lum(rb); im = np.median(il[(iris > .9) & (il > .02)]); br = np.array([.105, .042, .014]) if g == 'f' else np.array([.075, .034, .016])
ey = rb.copy(); reg = np.zeros((S, S), bool); reg[int(S * .84):, int(S * .19):int(S * .36)] = True; ey[reg] *= [.80, .76, .72]; spec_ = il > 5 * im; ic = br * np.clip(il / im, .05, 1.8)[..., None]; ic = np.where(spec_[..., None], br * 1.5, ic); ic *= (1 - .75 * ss(.0160, .0200, rr))[..., None]; ey = ey * (1 - iris[..., None]) + ic * iris[..., None]
col = np.where(ins[..., None], ey, col); okk = ok | ins; col = grow(np.clip(col, 0, 1), okk, 14); save(f'{D}/yuz.raw', srgb(col))
# ---- normal, yaltirash
nm = tga(glob.glob(f'{T}/*head_normal.tga')[0])[..., :3] * 2 - 1; nm = nm if S == 2048 else nm[::2, ::2]; nm[..., 1] *= -1; l = lum(col); hl = blur(l, .9) - blur(l, 5.); dark = ss(.10, .05, l); kf = ok * (1 - hairz) * (1 - dark) * ~ins; sm = np.where(ins, 1, .42 * (1 - hairz)); gx = np.roll(hl, -1, 1) - np.roll(hl, 1, 1); gy = np.roll(hl, -1, 0) - np.roll(hl, 1, 0)
nm[..., 0] = nm[..., 0] * sm - gx * 1.7 * kf; nm[..., 1] = nm[..., 1] * sm + gy * 1.7 * kf; nm /= np.linalg.norm(nm, axis=2, keepdims=True); save(f'{D}/yuz_n.raw', nm * .5 + .5)
lipm = lipz * ss(1.55, 1.9, col[..., 0] / np.maximum(col[..., 1], .01)) * ok; tz = ss(24, 8, ax) * ss(-70, -20, z) * (y < -40); rough = .60 - .07 * tz - .14 * lipm; spc = .5 + .15 * tz + .1 * lipm; sk = (1 - hairz) * ~ins * ok * (1 - dark)
save(f'{D}/yuz_s.raw', np.stack([sk, np.where(ins, .6, .8 + (rough - .8) * sk), np.where(ins, .35, .2 + (spc - .2) * sk)], 2))
# ---- yumuq ko'z rasmi: birinchi rasmga masshtab+siljish bilan tenglanadi (gradientlar korrelyatsiyasi)
C0 = img(c['yumuq'])
def gr(I): l_ = lum(I); l_ = l_[:l_.shape[0] // 2 * 2, :l_.shape[1] // 2 * 2].reshape(l_.shape[0] // 2, 2, l_.shape[1] // 2, 2).mean((1, 3)); l_ = blur(l_, 1.5); gx_, gy_ = np.gradient(l_); a = np.hypot(gx_, gy_); return a - a.mean()
ga = gr(A1); H, Wd = ga.shape; my, mx = np.mgrid[0:H, 0:Wd]; ga *= (np.abs(mx * 2 - c['old'][1]) < 330) & (my * 2 > c['old'][2] - 120) & (my * 2 < c['old'][2] + 420); gb = gr(C0); fs_ = (720, 720); fa = np.conj(np.fft.rfft2(ga, s=fs_)); best = (0,)
for sc in np.arange(.84, 1.2, .015):
    yq, xq = my / sc, mx / sc; b = bil(gb, xq, yq)[..., 0] * ((xq < Wd - 2) & (yq < H - 2)); r = np.fft.irfft2(np.fft.rfft2(b, s=fs_) * fa, s=fs_); v = r.max() / np.linalg.norm(b)
    if v > best[0]: i = np.unravel_index(r.argmax(), r.shape); best = (v, sc, i[1] if i[1] < 360 else i[1] - 720, i[0] if i[0] < 360 else i[0] - 720)
_, sc, dx, dy = best; print('yumuq: masshtab', round(sc, 3), 'siljish', dx * 2, dy * 2, 'mos', round(best[0] / np.linalg.norm(ga), 3)); al = lambda p: (p + [dx * 2, dy * 2]) / sc # old rasm pikseli -> yumuq rasm pikseli
LC, medc, _ = tayyor(C0, 0); LC = LC * (med1 / medc)
def box(m): ys, xs = np.where(m > .03); return [max(0, xs.min() - 8), max(0, ys.min() - 8), min(S, xs.max() + 8), min(S, ys.max() + 8)]
pb = p_old(PB); m = ss(9, 13, np.abs(PB[..., 0])) * ss(58, 52, np.abs(PB[..., 0])) * ss(-17, -11, PB[..., 2]) * ss(14, 8, PB[..., 2]) * (PB[..., 1] < 0) * ok * ~ins; cb = smp(LC, al(pb)); b = box(m); meta = {'yumuq': [v / S for v in b]}; cb = grow(np.where(ok[..., None], cb, 0), ok, 8)
save(f'{D}/yumuq.raw', np.concatenate([srgb(np.clip(cb, 0, 1)), m[..., None]], 2)[b[1]:b[3], b[0]:b[2]])
if g == 'm':
    lc = lum(lin(C0)); mz = ss(38, 33, ax) * ss(-72, -68, z) * ss(-48, -51, z) * (y < -45) * ok * ~ins; lo_ = smp(lc[..., None], al(p_old(P)))[..., 0]; ma = ss(.13, .045, lo_) * mz * (1 - ss(-64, -68, z) * ss(30, 24, ax)); b = box(ma); meta['moylov'] = [v / S for v in b]
    save(f'{D}/moylov.raw', np.concatenate([np.broadcast_to(srgb(np.array([.0085, .0065, .0058])), (S, S, 3)) * (1 + .15 * pn)[..., None], ma[..., None]], 2)[b[1]:b[3], b[0]:b[2]])
# ---- soch qobig'i: to'rt tomondan proyeksiya
sv, sn, sf, su = q['sv'], q['sn'], q['sf'], q['su']; mp, ok, _ = raster(su[sf] * [S, -S] + [0, S], None, S, np.concatenate([sv[sf], sn[sf]], 2).astype(np.float32)); P = G3(mp[..., :3]); Nn = mp[..., 3:]; Nn /= np.maximum(np.linalg.norm(Nn, axis=2, keepdims=True), 1e-6); Pa = P.copy(); Pa[..., 0] = np.abs(Pa[..., 0])
acc = np.zeros((S, S, 3), np.float32); wt = np.zeros((S, S, 1), np.float32); ref = None
for n, pr, wv, PP in ((c['old'][0], p_old, -Nn[..., 1], P), (c['yon'][0], p_yon, np.abs(Nn[..., 0]), Pa), (c['orqa'][0], p_orqa, Nn[..., 1], P), (c['tepa'][0], p_tepa, Nn[..., 2] * (.95 if g == 'm' else .8), P)):
    I = img(n); hm = blur(is_hair(I).astype(np.float32), 3) > .93
    if n == c['orqa'][0] and g == 'f': yq = np.mgrid[0:I.shape[0], 0:I.shape[1]][0]; hm &= yq > c['orqa'][2] - 60 * 2.9
    if n == c['tepa'][0]: yq = np.mgrid[0:I.shape[0], 0:I.shape[1]][0]; hm &= yq < c['tepa'][2] + (330 if g == 'm' else 160); hm &= (yq > c['tepa'][2] - 58 * 2.85) if g == 'f' else True
    if n == c['old'][0]: yq = np.mgrid[0:I.shape[0], 0:I.shape[1]][0]; hm &= (yq < c['old'][2] - 60 * 3.2) | (np.abs(np.mgrid[0:I.shape[0], 0:I.shape[1]][1] - c['old'][1]) > 60 * 3.2); hm &= (yq > c['old'][2] - 112 * 3.15) if g == 'f' else True
    L = lin(fill(I, hm)); md = np.median(L[hm], 0); ref = md if ref is None else ref; L = L * (ref / md) ** .8; wv = np.clip(wv, 0, 1) ** 4 * (.01 + ss(.5, .95, smp(blur(hm.astype(np.float32), 2)[..., None], pr(PP))[..., 0])) + 1e-6; acc += smp(L, pr(PP)) * wv[..., None]; wt += wv[..., None]
hcol = acc / wt; e = nuqta.soch_e(c, P).astype(np.float32); lh = lum(hcol); hp = blur(lh, .8) - blur(lh, 7); st = hp / hp[ok].std(); alp = (ss(-.5, 5.5, e + np.clip(st, -2, 2) * 1.3) if g == 'f' else ss(0, 9, e + np.clip(st, -2, 2) * 2.8)) * ok
if g == 'm': hcol = (hcol * .68 + lh[..., None] * .32) * .9 # qizg'ish tus kamroq (01-04)
if g == 'f':
    T_ = nuqta.TUG; mp, okb, _ = raster(q['bu'][q['bf']] * [S, -S] + [0, S], None, S, np.concatenate([q['bv'][q['bf']], q['bn'][q['bf']]], 2).astype(np.float32)); Pb = G3(mp[..., :3]); n0 = mp[..., 3:]; C_ = np.array(T_['C'], float); ax_ = np.array(T_['a'], float); d_ = Pb - C_; h_ = d_ @ ax_; n0 = d_ - h_[..., None] * ax_; n0 = n0 / T_['R'] ** 2 + h_[..., None] * ax_ / T_['H'] ** 2; n0 /= np.maximum(np.linalg.norm(n0, axis=2, keepdims=True), 1e-9); q1, q2 = T_['orqa'], T_['tepa']; Pa = Pb.copy(); acc = 0; wt = 0
    for n, pr, wv in ((c['orqa'][0], np.stack([q1[0] - Pb[..., 0] * q1[2] / 1e3, q1[1] - (Pb[..., 2] - C_[2]) * q1[3] / 1e3], -1), n0[..., 1]), (c['tepa'][0], np.stack([q2[0] + Pb[..., 0] * q2[2] / 1e3, q2[1] - (Pb[..., 1] - C_[1]) * q2[3] / 1e3], -1), n0[..., 2] * .8), (c['old'][0], px(c['old'], Pb[..., 0], Pb[..., 2]), -n0[..., 1]), (c['yon'][0], px(c['yon'], Pb[..., 1], Pb[..., 2]), np.abs(n0[..., 0]) * .9)):
        I = img(n); hm = blur(is_hair(I).astype(np.float32), 2) > .8; L = lin(fill(I, hm)); L = L * (ref / np.median(L[hm], 0)) ** .8; wv = np.clip(wv, 0, 1) ** 7 + 1e-6; acc = acc + smp(L, pr) * wv[..., None]; wt = wt + wv[..., None]
    hcol = np.where(okb[..., None], acc / wt, hcol); lh = np.where(okb, lum(hcol), lh); hp = np.where(okb, blur(lum(grow(hcol, okb, 6)), .8) - blur(lum(grow(hcol, okb, 6)), 7), hp); alp = np.where(okb, 1, alp); ok = ok | okb
hcol = grow(hcol, ok, 10); alp = np.where(ok, alp, 0); save(f'{D}/qobiq.raw', np.concatenate([srgb(np.clip(hcol, 0, 1)), np.maximum(alp, 0)[..., None]], 2)); rh = hp / max(blur(lh, 7)[ok].mean(), 1e-4); gx = np.roll(rh, -1, 1) - np.roll(rh, 1, 1); gy = np.roll(rh, -1, 0) - np.roll(rh, 1, 0); L = np.sqrt((gx * 1.3) ** 2 + (gy * 1.3) ** 2 + 1); save(f'{D}/qobiq_n.raw', np.stack([-gx * 1.3 / L * .5 + .5, gy * 1.3 / L * .5 + .5, 1 / L * .5 + .5], 2))
print('qobiq rangi', srgb(ref).round(3))
# ---- tutam atlasi: qora fondan alpha, rang alpha'ga bo'linadi; 8 ustun
I = img('38-dark-hair' if g == 'm' else '39-copper-hair'); L = lin(I); l = I.max(2); h, w = l.shape; at_ = np.zeros((1024, 1024, 4), np.float32); cs = l[100:900].mean(0); cs = blur(cs[None], 6)[0]
cen = [ (i + .5) * w / 8 for i in range(8)]
for i, c0 in enumerate(cen):
    r = slice(int(c0 - w / 16 * .8), int(c0 + w / 16 * .8)); c0 = r.start + np.argmax(blur(cs[None, r], 12)[0]); xs_ = np.linspace(c0 - 82, c0 + 82, 128); ys_ = np.linspace(26, 1020, 1024); XX, YY = np.meshgrid(xs_, ys_); at_[:, i * 128:(i + 1) * 128, :3] = bil(L, XX, YY); a = bil(l, XX, YY)[..., 0]; e_ = ss(82, 70, np.abs(xs_ - c0)); at_[:, i * 128:(i + 1) * 128, 3] = ss(.045, .16, a) * e_ if g == 'm' else ss(.10, .42, a) * e_
a = at_[..., 3]; cl = fill(at_[..., :3], a > .6); tgt = ref; md = np.median(cl[a > .6], 0); cl = cl * (tgt / md) ** .9; save(f'{D}/soch.raw', np.concatenate([srgb(np.clip(cl, 0, 1)), a[..., None]], 2)); json.dump(meta, open(f'{D}/meta.json', 'w')); print('tayyor', meta)
