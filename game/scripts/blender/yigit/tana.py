# Tana teksturasi (2K): to'q ko'k trikotaj sviter (rezinka yeng va etakda), qora jinsi, qora botinka. Rang/to'qima turnaround rasmidan.
# Burmalar: Rocketbox normal xaritasi + rang xaritasidagi burma soyasidan olingan relyef. tana_n.B — mato turi: 0 oddiy, .5 jinsi, 1 trikotaj
import sys, os, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umumiy import *
D, T = sys.argv[1:3]
g = np.load(f'{D}/geo.npz'); V, N, F, M, U = (g[k] for k in 'VNFMU'); S = int(os.environ.get('S', 2048))
half = lambda a: a if S == 2048 else a.reshape(S, 2048 // S, S, 2048 // S, -1).mean((1, 3))
C = lin(half(tga(glob.glob(f'{T}/*body_color.tga')[0])))[..., :3]; nm = half(tga(glob.glob(f'{T}/*body_normal.tga')[0]))[..., :3] * 2 - 1; nm[..., 1] *= -1
fc = np.where(M == 0)[0]; P, ok, _ = raster(U[fc] * [S, -S] + [0, S], None, S, V[F[fc]])
y, x = (np.mgrid[0:S, 0:S] + .5) / S; k = S / 2048; X, Yz, Z = P[..., 0], P[..., 1], P[..., 2]; ax = np.abs(X)
l = lum(C); e = lambda a, b: ss(a, b, l)
# zonalar UV orollari bo'yicha (v pastga)
torso = (x > .32) & (x < .68) & (y < .845); leg = (y < .46) & ~torso; sleeve = (y >= .43) & (y < .835) & ((x < .312) | (x > .688)); hand = (y >= .825) & ((x < .245) | (x > .755)); shoe = (y >= .70) & ~torso & ~sleeve & ~hand
leg = ok & (Z < 1.15) & (y < .46) & ~torso; sleeve = ok & (Z > 1.0) & ~torso & (y < .835) & ~leg; hand = (hand | ~(torso | leg | sleeve | shoe)) & (Z > .55); ft = ok & (Z < .125) & (y > .68); sleeve &= ~ft; shoe = (shoe & ~hand) | ft
rg = np.random.default_rng(4); ns = lambda s: (lambda a: a / a.std())(blur(rg.normal(size=(S, S)).astype(np.float32), s * k))
okf = ok.astype(np.float32); col = np.zeros((S, S, 3), np.float32); bump = np.zeros((S, S), np.float32); typ = np.zeros((S, S), np.float32)
# burma soyasi: qovurg'a chiziqlarini yo'qotish uchun gorizontal silliqlash
def hbl(a, s): r = blur(np.concatenate([a], 1), .8 * k); p = r; n_ = int(s * k); return sum(np.roll(p, i, 1) for i in range(-n_, n_ + 1)) / (2 * n_ + 1)
ll = np.log(np.maximum(l, .004))
# ---- sviter
sw = torso | sleeve; m = (sw & ok).astype(np.float32)
fold = mblur(np.where(sw, ll, 0), m, 5)[0]; fold = hbl(fold, 12); fold = fold - mblur(fold, m, 45)[0]
vneck = torso & (Z > 1.435) & (Yz < 0) & (ax < .085) | (torso & (Z > 1.53)); fold = fold * (1 - blur(vneck.astype(np.float32), 8)); fold = np.clip(fold, -.8, .5) * sw
navy = lin(np.array([.118, .170, .305])) # #1f3a86 atrofida
sc = navy * np.exp(fold * .75 + ns(3) * .035 + ns(.9) * .10)[..., None]
# rezinka: etak (6 sm), yeng uchi (6 sm)
zt = Z[torso & ok]; hem0 = np.percentile(zt, .3); hem = torso * ss(hem0 + .062, hem0 + .058, Z)
cuff = sleeve * ss(.835 - .054, .835 - .050, y)
arm = np.zeros((S, S)) 
pitch = 6.5 * k; rib = .5 + .5 * np.cos(2 * np.pi * x * S / pitch); rb = np.clip(hem + cuff, 0, 1)
edge = np.exp(-((Z - hem0 - .060) / .0022) ** 2) * torso + np.exp(-((y - (.835 - .052)) / .0016) ** 2) * sleeve
sc = sc * (1 - rb[..., None] * (.42 * (1 - rib))[..., None]) * (1 - .35 * edge)[..., None]
bump += rb * rib * 1.1 + fold * 4.0 * (1 - .5 * rb) - edge * 1.2
# yeng ulangan chok (yelka): sleeve tepasi va tana yon cheti
armh = sleeve * np.exp(-((ax - .205) / .0022) ** 2) * (Z > 1.30); sc *= (1 - .22 * armh)[..., None]; bump -= armh * .8
col = np.where(sw[..., None], sc, col); typ = np.where(sw, 1 - rb * .55, typ)
# ---- jinsi
m = (leg & ok).astype(np.float32); a = mblur(np.where(leg, ll, 0), m, 40)[0]; det = np.clip(ll - a, -1.2, .9); a2 = np.clip(a - np.median(a[leg & ok]), -.5, .5)
wear = np.exp(-((Yz + .06) / .05) ** 2) * (np.exp(-((Z - .68) / .13) ** 2) + .6 * np.exp(-((Z - .47) / .07) ** 2))
jc = lin(np.array([.146, .149, .158])) * np.exp(det * .75 + a2 * .35 + ns(1.2) * .11 + ns(7) * .06 + wear * .26)[..., None]
col = np.where(leg[..., None], jc, col); bump += np.where(leg, blur(det, 1.2 * k) * 1.5, 0); typ = np.where(leg, .5, typ)
# orqa cho'ntaklar va koketka: qalin chok + och ip
bk = leg & (Yz > .0); px, pz = (ax - .092) / .060, (Z - .860) / .066
sd = np.maximum(np.abs(px) - 1, np.maximum(pz - 1, -pz - 1 + .22 * np.abs(px) - .0)) * .063; sd = np.where(bk, sd, 1)
for off, w_, a_, h_ in ((0, .0022, -.75, -1.6), (-.0055, .0009, .55, .5), (-.0095, .0009, .45, .5)):
    ln = np.exp(-((sd - off) / w_) ** 2); col *= np.exp(a_ * ln)[..., None]; bump += h_ * ln
bump += np.where(bk, ss(.002, -.002, sd) * .5, 0)
# ---- botinka
m = (shoe & ok).astype(np.float32); d2 = np.clip(ll - mblur(np.where(shoe, ll, 0), m, 24)[0], -1.4, 1.2)
bc = np.array([.0082, .0086, .0098]) * np.exp(np.clip(d2, -1, .8) * .8 + ns(5) * .05)[..., None]; col = np.where(shoe[..., None], bc, col); bump += np.where(shoe, blur(d2, k) * .9, 0)
# ---- qo'l: yuz tusiga tenglanadi
yz = np.array([.671, .443, .341]); hb = np.median(C[hand & ok & (l > .1)], 0); hc = C / hb * lin(yz) * .98; col = np.where(hand[..., None], np.clip(hc, 0, .8), col)
# ---- yangi orollar: yoqa (yuqori yo'lak), tag (pastki o'rta)
yk = (y < .053) & (x > .305) & (x < .695); v = (y - .004) / .046; rows = ss(.09, .14, v) * ss(.70, .67, v); r2 = .5 + .5 * np.cos(2 * np.pi * (x - .315) / .37 * 62)
kc = navy * np.exp(ns(3) * .03 + ns(.8) * .045)[..., None] * (1 - .42 * rows * (1 - r2) - .45 * np.exp(-((v - .70) / .022) ** 2))[..., None]
col = np.where(yk[..., None], kc, col); bump = np.where(yk, rows * r2 * 1.3 - 1.4 * np.exp(-((v - .70) / .02) ** 2), bump); typ = np.where(yk, 1 - .55 * rows, typ)
tg = (y > .945) & (x > .44) & (x < .56); col = np.where(tg[..., None], np.array([.0085, .0083, .0085]) * (1 + .1 * ns(2))[..., None], col)
gr = np.where(tg, np.cos(2 * np.pi * x * S / (7 * k)) * (y < .975), 0); bump = np.where(tg, gr * .4, bump)
col = np.where(hand[..., None], col * [.96, 1.02, 1.07], col); 
new = yk | tg; keep = ok | new
# ---- normal
gx = (np.roll(bump, -1, 1) - np.roll(bump, 1, 1)); gy = (np.roll(bump, -1, 0) - np.roll(bump, 1, 0))
okb = blur(okf, 1.5) > .97; gx *= okb | new; gy *= okb | new
f = np.where(sw, 1.5, np.where(leg, 1.25, 1.)); f = np.where(vneck, .15, f); f = np.where(new, 0, f)
z = np.maximum(nm[..., 2], .2); nx = nm[..., 0] / z * f - gx * .55; ny = nm[..., 1] / z * f + gy * .55; L = np.sqrt(nx ** 2 + ny ** 2 + 1)
out = np.stack([nx / L * .5 + .5, ny / L * .5 + .5, typ], 2).astype(np.float32)
save(f'{D}/tana.raw', srgb(grow(np.clip(col, 0, 1), keep, 14))); save(f'{D}/tana_n.raw', grow(out, keep, 14))
R = np.where(hand, 1., 0.); ro = np.where(sw | yk, .93, np.where(leg, .86, np.where(shoe, .50 + .1 * np.clip(-d2, 0, 1), np.where(tg, .75, .60)))); sp = np.where(sw | yk, .25, np.where(leg, .35, np.where(shoe, .45, np.where(tg, .5, .5))))
save(f'{D}/tana_s.raw', np.stack([R, ro, sp], 2))
print('etak z', round(float(hem0), 3))
