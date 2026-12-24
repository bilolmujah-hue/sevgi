# qur.py ichidan exec qilinadi: qismlar, UV, eksport
SW = dict(boyoq=0, qora=1, salon=2, xrom=3, rezina=4, bej=5, sariq=6, qizil=7, oltin=8, yashil=9, oyna=10)
def sw(n): return np.array([290 + SW[n] * 36 + 16, KATAK - 250 + 16], float) / KATAK

class Yig:
    """Uchburchaklar yig'uvchi: joy, normal, uv yon, uv old/orqa, og'irlik (1 = yon ko'rinish)"""
    def __init__(s): s.v, s.f, s.n = [], [], 0
    def qosh(s, P, N, F, uv, uv2=None, w=None):
        P = np.asarray(P, float); k = len(P); uv = np.broadcast_to(uv, (k, 2)); uv2 = uv if uv2 is None else uv2
        w = np.ones(k) if w is None else w
        s.v.append(np.concatenate([P, N, uv, uv2, np.asarray(w)[:, None]], 1)); s.f.append(np.asarray(F) + s.n); s.n += k
    def ol(s):
        return (np.concatenate(s.v), np.concatenate(s.f)) if s.v else (np.zeros((0, 11)), np.zeros((0, 3), int))

def super_(c, o, e=.35, nu=12, nv=7, kes=0):
    """Yumaloq burchakli quti (superellipsoid). o - yarim o'lchamlar; kes - tepasi torayishi"""
    u = np.linspace(-np.pi, np.pi, nu + 1); v = np.linspace(-np.pi / 2, np.pi / 2, nv + 1); V, U = np.meshgrid(v, u, indexing='ij')
    p = lambda t, q: np.sign(t) * np.abs(t) ** q
    X, Y, Z = p(np.cos(V), e) * p(np.cos(U), e), p(np.sin(V), e), p(np.cos(V), e) * p(np.sin(U), e)
    N = np.stack([p(np.cos(V), 2 - e) * p(np.cos(U), 2 - e) / o[0], p(np.sin(V), 2 - e) / o[1], p(np.cos(V), 2 - e) * p(np.sin(U), 2 - e) / o[2]], -1).reshape(-1, 3)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); t = 1 - kes * (Y + 1) / 2
    P = np.stack([X * o[0] * t, Y * o[1], Z * o[2] * t], -1).reshape(-1, 3) + np.asarray(c)
    F = []
    for i in range(nv):
        for j in range(nu):
            a, b = i * (nu + 1) + j, i * (nu + 1) + j + 1; c_, d = a + nu + 1, b + nu + 1
            if i: F.append((a, c_, b))
            if i < nv - 1: F.append((b, c_, d))
    return P, N, np.array(F)

def tekshir(P, N, F):
    """Uchburchak aylanishi normalga mos bo'lsin"""
    g = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); t = (g * N[F].sum(1)).sum(1) < 0
    F = F.copy(); F[t] = F[t][:, ::-1]; return F

def truba(nuq, r, n=6):
    P, N, F = [], [], []; nuq = np.asarray(nuq, float)
    for i, p in enumerate(nuq):
        d = nuq[min(i + 1, len(nuq) - 1)] - nuq[max(i - 1, 0)]; d /= np.linalg.norm(d)
        a = np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0]); a /= np.linalg.norm(a); b = np.cross(d, a)
        for k in range(n):
            q = 2 * np.pi * k / n; m = a * np.cos(q) + b * np.sin(q); P.append(p + m * r); N.append(m)
    for i in range(len(nuq) - 1):
        for k in range(n):
            A_, B_ = i * n + k, i * n + (k + 1) % n; F += [(A_, B_, A_ + n), (B_, B_ + n, A_ + n)]
    P, N, F = np.array(P), np.array(N), np.array(F); return P, N, tekshir(P, N, F)

def uvlar(s, P):
    """Nuqtalarning uch ko'rinishdagi atlas (katak) koordinatalari va varaq koordinatalari"""
    X = s.a + (s.b - s.a) / 2 + P[:, 2] / s.mpp * (1 if s.m.get('teskari') else -1); Y = s.m['yer'] - P[:, 1] / s.mpp
    q = s.m['quti'][0]; hs = KENG[0] * (q[3] - q[1] + 1) / (q[2] - q[0] + 1)
    r = [(np.stack([10 + X / 1800 * KENG[0], 10 + Y / 1800 * KENG[0]], -1) / KATAK, X, Y)]
    for j in (1, 2):
        i = min(j, len(s.rasm) - 1); q = s.m['quti'][i]; mk, g = s.mk[i - 1]
        px = s.cx[i - 1] + (1 if j == 1 else -1) * P[:, 0] / (mk * s.kx[i - 1]); py = g - P[:, 1] / mk; w = q[2] - q[0] + 1
        k = KENG[j] / w
        uv = np.stack([(10 if j == 1 else 690) + (px - q[0]) * k, 20 + hs + (py - q[1]) * k], -1) / KATAK
        r.append((uv, (px - q[0]) * 900 / w + (900 if i == 2 else 0), (py - q[1]) * 900 / w + s.t1))
    return r

def ogirlik(N):
    a = np.abs(N[:, 0]); return sm(.36, .62, a / (a + np.abs(N[:, 2]) + .5 * np.maximum(N[:, 1], 0) + 1e-6))

def yuz_normal(V, F):
    g = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-12)

def tom_chegara(s):
    """Old va orqa oyna tepasining z si: tom shu ikkisi orasida"""
    r = []
    for j, p, t in ((1, s.m['old_oyna'], 1), (2, s.m['orqa_oyna'], -1)):
        if s.nom == 'avtobus': r.append(t * (s.m['uz'] / 2 - .35)); continue
        i = min(j, len(s.rasm) - 1); q = s.m['quti'][i]; mk, g = s.mk[i - 1]; v = min(b for _, b in p)
        y = (g - ((v - s.t1) * (q[2] - q[0] + 1) / 900 + q[1])) * mk; r.append(float(nur(s, np.array([0.]), np.array([y]), t)[0]) - t * .16)
    return r

def kuzov(s, Y, V, F, N, yengil=False):
    r = uvlar(s, V); w = ogirlik(N)
    if yengil:                                         # LOD1: har uchburchak bitta ko'rinishdan, yirik uchburchakda aralashmasin
        # uchlar qirralarda qoladi, normali qiya: tanlov uchburchakning o'z normalidan; soya normali ham shunga tortiladi
        g = yuz_normal(V, F); wf = ogirlik(g) > .5; k = len(F); V = V[F].reshape(-1, 3); N = N[F].reshape(-1, 3) * .6 + np.repeat(g, 3, 0); N /= np.linalg.norm(N, axis=1, keepdims=True); w = np.repeat(wf.astype(float), 3)
        r = [tuple(a[F].reshape(-1, *a.shape[1:]) for a in t) for t in r]; F = np.arange(k * 3).reshape(-1, 3)
    zf, zr = s.tomz; c = V[F].mean(1); nn = N[F].mean(1)
    ost = nn[:, 1] < -.6; tom = (nn[:, 1] > .8) & (c[:, 1] > s.H - .2) & (c[:, 2] < zf) & (c[:, 2] > zr)
    old = c[:, 2] > 0
    def bolak(q, uv2, og=None, uv=None):
        if not q.any(): return
        u, inv = np.unique(F[q], return_inverse=True); k = len(u)
        Y.qosh(V[u], N[u], inv.reshape(-1, 3), r[0][0][u] if uv is None else uv, np.broadcast_to(uv2, (k, 2)) if np.ndim(uv2) == 1 else uv2[u], w[u] if og is None else np.zeros(k))
    bolak(ost, sw('qora'), 0, sw('qora'))
    bolak(tom, sw('qora' if s.m['tom_qora'] else 'boyoq'), 0)
    bolak(~ost & ~tom & old, r[1][0]); bolak(~ost & ~tom & ~old, r[2][0])

def shisha(s, G, V, F, N, yengil=False):
    r = uvlar(s, V); w = ogirlik(N); c = V[F].mean(1); wc = ogirlik(yuz_normal(V, F)) if yengil else w[F].mean(1); q = np.zeros(len(F), bool)
    def sina(polys, k, mos, chet):
        C = np.stack([r[k][1], r[k][2]], -1)[F]; t = np.concatenate([C, C.mean(1, keepdims=True)], 1)
        for p in polys: q[:] |= mos & (masofa(p, t[..., 0], t[..., 1]) > -chet).any(1)
    sina(s.m['oyna'], 0, wc > .15, 8); sina([s.m['old_oyna']], 1, (wc < .85) & (c[:, 2] > 0), 8)
    if s.m['orqa_oyna']: sina([s.m['orqa_oyna']], 2, (wc < .85) & (c[:, 2] < 0), 8)
    u, inv = np.unique(F[q], return_inverse=True)
    G.qosh(V[u] - N[u] * .012, N[u], inv.reshape(-1, 3), sw('oyna'))

def nur(s, x, y, tomon):
    """(x, y) nuqtadan old/orqa yuzagacha: z"""
    L = s.m['uz'] / 2; zs = np.linspace(L + .15, 0, 160)[:, None] * tomon
    P = np.stack(np.broadcast_arrays(x[None], y[None], zs), -1); f = s.F(P) > 0
    i = f.argmax(0); z = zs[i, 0]; z = np.where(f.any(0), z, np.nan); return z

def chiroq(s, C, polys, j, simm=True, n=(26, 13), tablo=False):
    """Chiroq yuzasi: UV — atlasdagi haqiqiy linza (yorug'lik shu naqsh bo'yicha), tablo — yozuv joyi (mashina.mjs)"""
    for p in polys:
        p = np.asarray(p, float); i = min(j, len(s.rasm) - 1); q = s.m['quti'][i]; w = q[2] - q[0] + 1; mk, g = s.mk[i - 1]
        xs, ys = np.linspace(p[:, 0].min(), p[:, 0].max(), n[0] + 1), np.linspace(p[:, 1].min(), p[:, 1].max(), n[1] + 1)
        X, Y = np.meshgrid(xs, ys); px = (X - (900 if i == 2 else 0)) * w / 900 + q[0]; py = (Y - s.t1) * w / 900 + q[1]
        t = 1 if j == 1 else -1; x = (px - s.cx[i - 1]) * mk * s.kx[i - 1] * t; y = (g - py) * mk
        z = nur(s, x.ravel(), y.ravel(), t).reshape(x.shape); P = np.stack([x, y, z], -1).reshape(-1, 3)
        F = []
        for a in range(n[1]):
            for b in range(n[0]):
                v = [a * (n[0] + 1) + b, a * (n[0] + 1) + b + 1, (a + 1) * (n[0] + 1) + b + 1, (a + 1) * (n[0] + 1) + b]
                if ichida(p, np.array(X.ravel()[v].mean()), np.array(Y.ravel()[v].mean())) and not np.isnan(P[v]).any(): F += [(v[0], v[1], v[2]), (v[0], v[2], v[3])]
        if not F: continue
        F = np.array(F); P = np.nan_to_num(P); N = s.normal(P); P = P + N * (.022 if s.nom == 'avtobus' else .01)
        for e in ((1, -1) if simm else (1,)):
            k = np.array([e, 1, 1.]); uv = uvlar(s, P * k)[j][0] if not tablo else np.stack([720 + (X.ravel() - X.min()) / np.ptp(X) * 480, 1200 + (Y.ravel() - Y.min()) / np.ptp(Y) * 72], -1) / KATAK; C.qosh(P * k, N * k, tekshir(P * k, N * k, F), uv)

def mashina(nom):
    s = Model(nom); m = s.m; s.tayyor(); bus = nom == 'avtobus'
    s.tomz = tom_chegara(s)
    q0 = .032 if not bus else .06
    V, Fq = s.tur(q0); V = s.yuzaga(V)
    out = {}
    for lod, son in ((0, 5200 if not bus else 3600), (1, 2200 if not bus else 2800)):
        if lod: V, Fq = s.tur(.06 if not bus else .08); V = s.yuzaga(V)   # mayda to'rni bunchalik soddalashtirsa sirt yig'ilib ketadi
        P, F = soddalash(V, Fq, son); xato = np.abs(s.F(P[F].mean(1))).max(); assert xato < .06, (nom, lod, 'sirt buzildi', xato)
        mid = np.abs(P[:, 0]) < 1e-4; P = s.yuzaga(P, 3); P[mid, 0] = 0
        N = s.normal(P); N[mid, 0] = 0; N /= np.linalg.norm(N, axis=1, keepdims=True); F = tekshir(P, N, F)
        B, G = Yig(), Yig()
        for e in (1, -1):
            k = np.array([e, 1, 1.]); Fe = F if e > 0 else F[:, ::-1]
            kuzov(s, B, P * k, Fe, N * k, lod == 1); shisha(s, G, P * k, Fe, N * k, lod == 1)
        # g'ildirak uyasi
        r = m['r'] * s.mpp
        for gx, gy in m['g']:
            z0, y0 = s.z(gx), s.y(gy); a = np.linspace(-.35, np.pi + .35, 15 if lod == 0 else 8); Ru = r + .075
            for e in (1, -1):
                ys_ = y0 + np.sin(a) * Ru; zs_ = z0 + np.cos(a) * Ru; x1 = s.W - .05; x0 = s.W - (.42 if not bus else .55)
                PP = np.concatenate([np.stack([np.full_like(a, e * x), ys_, zs_], -1) for x in (x1, x0)]); NN = np.tile(np.stack([0 * a, -np.sin(a), -np.cos(a)], -1), (2, 1)); n = len(a)
                FF = np.array([t for i in range(n - 1) for t in ((i, i + 1, n + i), (i + 1, n + i + 1, n + i))]); B.qosh(PP, NN, tekshir(PP, NN, FF), sw('rezina'))
                PP = np.concatenate([[[e * x0, y0, z0]], PP[n:]]); NN = np.tile([e, 0, 0.], (n + 1, 1)); FF = np.array([(0, i, i + 1) for i in range(1, n)]); B.qosh(PP, NN, tekshir(PP, NN, FF), sw('rezina'))
        qoy = lambda c, o, rang, **kw: (lambda t: B.qosh(t[0], t[1], tekshir(*t), sw(rang)))(super_(c, o, **kw))
        # ko'zgular
        x0, y0, x1, y1 = m['oyna_kozgu']; q = m['quti'][1]; tash = max(q[2] - s.cx[0], s.cx[0] - q[0]) * s.mk[0][0] * s.kx[0]
        zc, yc = s.z((x0 + x1) / 2), s.y((y0 + y1) / 2); hy, hz = (y1 - y0) / 2 * s.mpp, (x1 - x0) / 2 * s.mpp
        ich = max(s.W * (.80 if not bus else 1.0), tash - .24)
        for e in (1, -1):
            nn = dict(nu=14, nv=8) if lod == 0 else dict(nu=6, nv=4)
            qoy((e * (tash + ich) / 2, yc, zc), ((tash - ich) / 2, hy, hz * .8), 'boyoq' if m['kozgu_boyoq'] else 'qora', e=.55, **nn)
            if lod == 0:
                qoy((e * (tash + ich) / 2, yc, zc - hz * .8), ((tash - ich) / 2 * .84, hy * .78, .012), 'oyna', e=.5)
                if bus: t = truba([(e * tash * .97, yc + hy, zc), (e * tash * .95, yc + hy + .16, zc - .1), (e * s.W * .97, yc + hy + .2, zc - .45)], .03); B.qosh(*t[:2], t[2], sw('qora'))
                else: qoy((e * (ich - .02), yc - hy * .75, zc), (.07, .022, .05), 'qora')
        fl = s.past + .1
        if bus:
            for a, b, t in ((168, 356, 28), (921, 1522, 2)): # konditsioner va tuynuk
                h = s.y(t) - s.H; z = (s.z(a) + s.z(b)) / 2; qoy((0, s.H + h / 2 - .06, z), (.62 if t == 2 else .5, h / 2 + .06, abs(s.z(b) - s.z(a)) / 2), 'boyoq', e=.3, kes=.1)
            if lod == 0:
                qoy((0, fl + .02, 0), (s.W - .12, .03, m['uz'] / 2 - .25), 'salon', e=.15)
                for z in np.arange(-4.4, 3.4, .85):
                    for e in (1, -1):
                        if e < 0 and any(min(s.z(a), s.z(b)) - .3 < z < max(s.z(a), s.z(b)) + .3 for a, b in m['eshik']): continue
                        qoy((e * .78, fl + .45, z), (.4, .05, .2), 'yashil', nu=8, nv=4); qoy((e * .78, fl + .78, z - .2), (.4, .33, .04), 'yashil', nu=8, nv=4)
                for z in (-3.3, -1.2, .9, 2.6):
                    for e in (1, -1): t = truba([(e * .36, fl, z), (e * .36, s.H - .3, z)], .018, 5); B.qosh(*t[:2], t[2], sw('oltin'))
        elif lod == 0:
            tr = 'bej' if m['salon'] == 1 else 'salon'; bel = s.y(m['oyna'][0][-1][1]); zo = s.z(m['oyna'][0][0][0])
            qoy((0, fl, -.1), (s.W - .16, .04, 1.35), 'salon', e=.15)
            for x in (.37, -.37):
                qoy((x, fl + .24, -.02), (.25, .10, .27), tr); qoy((x, fl + .55, -.33), (.235, .32, .085), tr); qoy((x, bel + .13, -.40), (.125, .095, .055), tr, e=.55)
            qoy((0, fl + .24, -.95), (s.W - .25, .11, .26), tr); qoy((0, fl + .52, -1.22), (s.W - .27, .30, .09), tr)
            for x in (.42, -.42): qoy((x, bel + .08, -1.24), (.12, .08, .05), tr, e=.55)
            qoy((0, bel - .1, zo + .28), (s.W - .22, .13, .30), 'salon', e=.4)
            a = np.linspace(0, 2 * np.pi, 21); t = truba(np.stack([.37 + .18 * np.cos(a), bel - .02 + .165 * np.sin(a), zo - .10 + .07 * np.sin(a)], -1), .014, 5); B.qosh(*t[:2], t[2], sw('qora'))
            qoy((0, s.H - .20, zo - .42), (.115, .03, .015), 'qora')
        siz = sum(len(f) for f in B.f)                 # taksi belgisisiz uchburchaklar soni (belgi oxirida)
        if nom == 'taksi':
            h = s.y(5) - s.H; qoy((0, s.H + h / 2, s.z(964)), (.115, h / 2 + .005, .075), 'oltin', kes=.28); qoy((0, s.H + .002, s.z(964)), (.125, .012, .085), 'qora')
        out[f'body{lod}'], out[f'glass{lod}'] = (*B.ol(), siz), G.ol()
    Fr, Re, Si = Yig(), Yig(), Yig(); chiroq(s, Fr, m['fara'], 1)
    if bus:
        for x in (.95,): 
            for yy in (1.05, 1.35): 
                for e in (1, -1):
                    z = nur(s, np.array([e * x]), np.array([yy]), -1)[0]; t = super_((e * x, yy, z), (.12, .11, .02)); Re.qosh(t[0], t[1], tekshir(*t), sw('xrom'))
        chiroq(s, Si, [R(208, 633, 695, 703)], 1, False, tablo=True)
    else: chiroq(s, Re, m['stop'], 2, not (nom == 'elektr'), (40, 5) if nom == 'elektr' else (26, 13))
    if nom == 'taksi':
        z = s.z(964); h = s.y(5) - s.H; t = super_((0, s.H + h / 2, z), (.115, h / 2 + .005, .075), kes=.28, nu=20, nv=10); Si.qosh(t[0] + t[1] * .004, t[1], tekshir(*t), sw('xrom'))
    out['front0'], out['rear0'], out['sign0'] = Fr.ol(), Re.ol(), Si.ol()
    # yozish
    buf, man, o = b'', {}, 0
    for k, (v, f, *siz) in out.items():
        if not len(v): continue
        b = v.astype('<f4').tobytes() + f.astype('<u2').tobytes(); b += b'\0' * (-len(b) % 4)
        assert len(v) < 65536; man[k] = [o, len(v), len(f), *siz]; buf += b; o += len(b)
    open(f'{D}/{nom}.bin', 'wb').write(buf)
    zs = [s.z(g[0]) for g in m['g']]; q = m['quti'][0]
    mk = dict(uz=m['uz'], w=round(2 * s.W, 3), h=round(s.H, 3), past=round(s.past, 3), r=round(m['r'] * s.mpp, 3), disk=round(m['disk'] / m['r'], 3), g=[round(z, 3) for z in sorted(zs, reverse=True)], qism=man,
        mk=s.mk, cx=s.cx, t1=s.t1, ky=s.ky)
    print(nom, 'KB', len(buf) // 1024, {k: v[2] for k, v in man.items()}, 'g', mk['g'], 'r', mk['r']); return mk

fj = f'{D}/mashina.json'; J = json.load(open(fj)) if os.path.exists(fj) else {}
for n in NOM:
    J[n] = mashina(n); json.dump(J, open(fj, 'w'))
