# Tana shakli, kiyim qismlari: yoqa, tag, yubka, kurtka va h.k.
import numpy as np
from soch import Out, nz, lerp, sst
def shape(g, K, V0, Fa, Ma, U, W, vg):
    n = len(V0); ty = np.zeros(n, bool); ty[np.unique(Fa[Ma == 0])] = True; vx, vy = np.zeros(n), np.zeros(n); vy[Fa.ravel()] = U.reshape(-1, 2)[:, 1]; vx[Fa.ravel()] = U.reshape(-1, 2)[:, 0]
    if g == 'm':
        legv = ty & (vy > .54) & ((vx < .32) | (vx > .68)); tor = ty & (vx > .32) & (vx < .68) & (vy > .155)
        kw = .085 * sst(.95, 1.03, V0[:, 2]) * sst(1.36, 1.18, V0[:, 2]) * tor
        for k in K: k[:, 0] -= V0[:, 0] * kw; k[:, 1] -= (V0[:, 1] + .02) * kw * 1.1
        sh = ty & ~legv & (V0[:, 2] < .12) & (V0[:, 2] > .012)
        for k in K: k[sh, 2] += (V0[sh, 2] - .012) * .16 * sst(-.03, -.11, V0[sh, 1])
        for s in (1, -1):
            q = legv & (V0[:, 0] * s > 0) & (V0[:, 2] < .80); zq = V0[q, 2]; b = np.linspace(.08, .80, 13); c = np.array([V0[q][np.abs(zq - z) < .05][:, :2].mean(0) for z in b])
            ce = np.stack([np.interp(zq, b, c[:, j]) for j in (0, 1)], 1); r = .13 * sst(.80, .45, zq) + .08 * sst(.30, .08, zq) + .04 * sst(.80, .6, zq)
            for k in K: k[q, :2] -= (V0[q, :2] - ce) * r[:, None]
        return {}
    return {}
def parts(g, V, N, F, M, U, add, body, gid, extra):
    if g == 'm':
        foot = lambda p: {gid('LeftFoot' if p[0] > 0 else 'RightFoot'): .5, gid('LeftToeBase' if p[0] > 0 else 'RightToeBase'): .5} if p[1] < -.09 else {gid('LeftFoot' if p[0] > 0 else 'RightFoot'): 1.}
        add(collar(), 'Tana', body); add(soles(V, np.unique(F[M == 0])), 'Tana', foot)
def collar():
    """Yumaloq yoqa: 3 sm rezinka, pastda sviterga qo'shilib ketadi. UV: tananing bo'sh yuqori yo'lagi (yarmi ko'zgu)"""
    o = Out(); n = 64
    # burchak: 0 — old, pi — orqa. Kesim nuqtalari: (r tashqariga mm, z mm) ichkaridan tashqariga
    key = [0, .35, .8, 1.25, 1.75, 2.4, np.pi]
    top = [(0, -.0655, 1.5085), (.0235, -.0600, 1.5125), (.0495, -.0440, 1.5250), (.0665, -.0200, 1.5400), (.0700, .0140, 1.5530), (.0480, .0500, 1.5620), (0, .0660, 1.5645)]
    bot = [(0, -.0905, 1.4805), (.0330, -.0840, 1.4850), (.0650, -.0590, 1.5005), (.0830, -.0240, 1.5200), (.0855, .0190, 1.5405), (.0590, .0660, 1.5470), (0, .0855, 1.5470)]
    end = [(0, -.1040, 1.4550), (.0370, -.0970, 1.4640), (.0720, -.0680, 1.4860), (.0890, -.0260, 1.5135), (.0905, .0200, 1.5365), (.0630, .0710, 1.5415), (0, .0920, 1.5390)]
    I = lambda K, a: np.array([np.interp(a, key, [k[j] for k in K]) for j in range(3)])
    rows = 8
    for i in range(n + 1):
        a = i / n * 2 * np.pi; m = a if a <= np.pi else 2 * np.pi - a; s = 1 if a <= np.pi else -1
        # silliqroq: qo'shni burchaklar o'rtachasi
        sm = lambda K: sum(I(K, abs(m + e) if m + e <= np.pi else 2 * np.pi - m - e) * [np.sign(m + e) if abs(m + e) > 1e-6 and m + e < np.pi else (1 if m + e < np.pi else -1), 1, 1] for e in (-.24, -.12, 0, .12, .24)) / 5
        A, B, C = sm(top), sm(bot), sm(end)
        ax = nz(B - A); out = nz(np.array([A[0], A[1] - .002, .0]) + 1e-6); nr = nz(out - ax * out.dot(ax)); 
        pr = [(A - out * .006 - np.array([0, 0, .010]), -out, 0.0), (A - out * .0015 + ax * -.001, nz(-out + [0, 0, 1.2]), .06), (A + nr * .0030, nz(nr + [0, 0, .9]), .14), (lerp(A, B, .33) + nr * .0052, nr, .32), (lerp(A, B, .67) + nr * .0052, nr, .5), (B + nr * .0036, nr, .68), (B + nr * .0012 + ax * .001, nr, .72), (C - nr * .0015, nr, 1.0)]
        for q, nn, v in pr:
            o.v.append(q * [s, 1, 1]); o.n.append(nz(nn) * [s, 1, 1]); o.u.append((.315 + .37 * m / np.pi, 1 - (.004 + .046 * v)))
        if i:
            b = (i - 1) * rows
            for r in range(rows - 1): c = b + r; o.f += [(c, c + rows, c + rows + 1), (c, c + rows + 1, c + 1)]
    return o

def soles(V, tana):
    """Botinka tagi: poyabzal konturidan 4 mm chiqib turgan qalin rezina"""
    o = Out(); S = V[tana]
    for s in (1, -1):
        P = S[(S[:, 0] * s > 0) & (S[:, 2] < .045)][:, :2]; P = P[np.lexsort((P[:, 1], P[:, 0]))]
        def half(Q):
            h = []
            for p in Q:
                while len(h) > 1 and np.cross(h[-1] - h[-2], p - h[-2]) <= 0: h.pop()
                h.append(p)
            return h[:-1]
        H = np.array(half(P) + half(P[::-1])); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([H, H[:1]]), axis=0), axis=1))]
        t = np.linspace(0, d[-1], 41)[:-1]; C = np.stack([np.interp(t, d, np.r_[H[:, k], H[0, k]]) for k in (0, 1)], 1)
        for _ in range(3): C = (np.roll(C, 1, 0) + 2 * C + np.roll(C, -1, 0)) / 4
        c = C.mean(0); b0 = len(o.v); n = len(C)
        prof = [(-.004, .000), (.0030, .001), (.0055, .005), (.0055, .024), (.0035, .0285), (-.006, .030)]
        for r, (e, z) in enumerate(prof):
            for i in range(n):
                tg = nz(C[(i + 1) % n] - C[i - 1]); nn = np.array([tg[1], -tg[0]]); toe = sst(c[1] - .05, c[1] - .14, C[i][1]) * .006
                q = C[i] + nn * e; o.v.append(np.array([q[0], q[1], z + toe * (1 if z < .015 else .5)])); o.n.append(nz(np.array([nn[0], nn[1], [-1, -.4, 0, 0, .6, 1][r]]))); o.u.append((.47 + .06 * i / n, 1 - (.965 + .02 * z / .030)))
        for r in range(len(prof) - 1):
            for i in range(n): a, b = b0 + r * n + i, b0 + r * n + (i + 1) % n; o.f += [(a, b, b + n), (a, b + n, a + n)]
        o.v.append(np.array([c[0], c[1], .001])); o.n.append(np.array([0, 0, -1.])); o.u.append((.5, .03)); k = len(o.v) - 1
        o.f += [(b0 + (i + 1) % n, b0 + i, k) for i in range(n)]
    return o
