# Qo'l (kaft) teksturasi: Rocketbox qo'li, teri tusi yuznikiga tenglangan.   qol.py <g> <assets-src/juft> <Textures>
import sys, os, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from umumiy import *
g, J, T = sys.argv[1:4]; D = f'{J}/{g}'; h = lambda a: a.reshape(1024, 2, 1024, 2, -1).mean((1, 3)); S = 1024; C = lin(h(tga(glob.glob(f'{T}/*body_color.tga')[0])[..., :3])); nm = h(tga(glob.glob(f'{T}/*body_normal.tga')[0])[..., :3]) * 2 - 1; nm[..., 1] *= -1
q = np.load(f'{D}/geo.npz'); F, M, U, W = q['F'], q['M'], q['U'], q['W']; hi = [i for i, n in enumerate(q['bones']) if 'Hand' in str(n)]; f = np.where((M == 0) & (W[:, hi].sum(1)[F].mean(1) > .5))[0]; _, ok, _ = raster(U[f] * [S, -S] + [0, S], None, S, np.zeros((len(f), 3, 1), np.float32)); y = np.mgrid[0:S, 0:S][0] / S; ok &= (y > .828) if g == 'm' else (y < .24)
base = lin(np.array([.800, .584, .471] if g == 'm' else [.855, .627, .529])); sk = ok & (lum(C) > .08); med = np.median(C[sk], 0); LF, d = mblur(C, sk.astype(np.float32), 40); LF = np.where((d > .02)[..., None], LF, med); c = C / med * base; c = c * (base / np.maximum(LF / med * base, .02)) ** .45; hp = lum(C) / np.maximum(lum(LF), .02); c = c * [1.0, .97, .96]
col = grow(np.where(ok[..., None], np.clip(c, 0, 1), base), ok, 10); save(f'{D}/tana.raw', srgb(col)); n = np.where(ok[..., None], nm, [0, 0, 1]); n[..., 2] = 0; save(f'{D}/tana_n.raw', np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.sqrt(np.clip(1 - n[..., 0] ** 2 - n[..., 1] ** 2, 0, 1)) * .5 + .5], 2)); save(f'{D}/tana_s.raw', np.stack([ok * 1., np.full((S, S), .62), np.full((S, S), .45)], 2)); print('qol', srgb(med).round(3))
