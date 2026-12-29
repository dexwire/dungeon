"""Who dances in the Hall of Mirrors: a lord and a lady of armour in masks of porcelain, and the hands that live behind the glass."""
from sculpt import *
GILT, WINE, JET, BONE = (0.78, 0.46, 0.17), (0.34, 0.02, 0.07), (0.035, 0.035, 0.055), (0.84, 0.80, 0.86); TR = dict(col=GILT, mat='gilt')
def bones():
    t = {'hips': (None, 0, 0.97, 0), 'chest': ('hips', 0, 0.36, 0), 'head': ('chest', 0, 0.42, 0), 'skirt': ('hips', 0, 0, 0)}
    for s, S in ((1, 'L'), (-1, 'R')): t |= {f'arm{S}': ('chest', s * 0.205, 0.20, 0), f'fore{S}': (f'arm{S}', 0, -0.32, 0), f'hand{S}': (f'fore{S}', 0, -0.28, 0), f'thigh{S}': ('hips', s * 0.088, -0.03, 0), f'shin{S}': (f'thigh{S}', 0, -0.45, 0), f'foot{S}': (f'shin{S}', 0, -0.44, 0)}
    return t
def hoop(b, bone, y, R, r, sc, **o): b.shape(bone, lambda p: np.hypot((np.hypot(p[..., 0] / sc[0], p[..., 2] / sc[2]) - R) * min(sc), p[..., 1] - y) - r, (-R * sc[0] - r * 2, y - r, -R * sc[2] - r * 2), (R * sc[0] + r * 2, y + r, R * sc[2] + r * 2), **o)
aged = lambda f=7: (lambda p, n, c: c * (0.74 + 0.45 * noise(p, f, 3))[:, None])

def dancer(lady):
    m = Model('lady' if lady else 'lord', bones()); MAIN, DARK = ((0.66, 0.60, 0.70), (0.40, 0.40, 0.50)) if lady else ((0.13, 0.14, 0.26), (0.055, 0.055, 0.09)); STEEL = 'silver' if lady else 'engraved'; C, H = 'chest', 'head'; SC = (1.06, 1, 0.80); D = dict(col=DARK, mat='steel')
    b = m.body(res=0.0082, tris=4800, k=0.008).look(STEEL, MAIN).paint(aged()); bust = 0.205 if lady else 0.228
    turned(b, 'hips', [(0, -0.10), (0.150, -0.09), (0.157, 0.02), (0.140, 0.11), (0.108, 0.20), (0, 0.22)], sc=(1.05, 1, 0.82), r=0.004, **D); turned(b, C, [(0, -0.19), (0.104, -0.19), (0.112, -0.12), (0.165, 0.0), (bust, 0.12), (0.200, 0.21), (0.125, 0.295), (0.07, 0.31), (0, 0.31)], sc=SC, r=0.006)
    if lady: [b.ball(C, (q * 0.075, 0.105, 0.115), (0.078, 0.072, 0.066), k=0.045) for q in (-1, 1)]; b.tube(C, [(0, 0.03, 0.150), (0, -0.10, 0.108), (0, -0.215, 0.120), (0, -0.30, 0.135)], [0.030, 0.050, 0.045, 0.006], 0.5, (0, 0, 1), k=0.02)
    else: b.tube(C, [(0, 0.24, 0.135), (0, 0.10, 0.185), (0, -0.05, 0.150), (0, -0.19, 0.100)], [0.016, 0.026, 0.022, 0.014], k=0.03); [b.ball(C, (q * 0.09, 0.12, 0.11), (0.085, 0.080, 0.050), k=0.04) for q in (-1, 1)]
    for y, r, t in ((-0.185, 0.106, 0.015), (-0.150, 0.110, 0.007), (0.300, 0.092, 0.013)): hoop(b, C, y, r, t, (1.06, 1, 0.82), k=0.004, **TR)
    for q in (-1, 1):      # scrolls of gold that climb the breastplate
        F = lambda x, y: (q * x, y, 0.80 * np.sqrt(max(0.0, np.interp(y, [-0.19, -0.12, 0, 0.12, 0.21, 0.295], [0.104, 0.112, 0.165, bust, 0.200, 0.125]) ** 2 - (x / 1.06) ** 2)) + (0.030 if lady and 0.03 < y < 0.18 else 0.014 if y > 0.03 else 0.004) * (1 if x < 0.15 else 0.4))
        for y0 in ((-0.10, 0.16) if lady else (-0.09, 0.015, 0.12)): b.tube(C, [F(0.016, y0 - 0.03), F(0.055, y0 + 0.005), F(0.100, y0 + 0.045), F(0.118, y0 + 0.085), F(0.092, y0 + 0.105), F(0.078, y0 + 0.080), F(0.092, y0 + 0.066)], [0.005, 0.0075, 0.0075, 0.007, 0.0065, 0.0055, 0.006], k=0.004, **TR)
        b.tube(C, [F(0.17, 0.20), F(0.15, 0.09), F(0.11, -0.05), F(0.075, -0.17)], 0.0062, k=0.004, **TR)
    b.ring(C, (0, 0.085, 0.80 * bust + (0.004 if lady else 0.010)), 0.040, 0.009, (1.4, 0, 0), k=0.004, **TR); [b.ball(C, (0.052 * np.sin(a), 0.085 + 0.052 * np.cos(a), 0.80 * bust + (0.004 if lady else 0.010)), 0.0088, k=0.003, **TR) for a in np.linspace(0, 6.283, 8, False)]
    for i in range(4): shell(b, C, [(0.092 - 0.008 * i, 0.300 + 0.034 * i), (0.080 - 0.005 * i, 0.345 + 0.034 * i)], 0.0050, sc=(1.02, 1, 0.92), roll=0.0028, trim=TR, k=0.002)
    b.limb(C, (0, 0.26, 0), (0, 0.45, 0.0), 0.066, 0.056, k=0.01, **D)
    # shoulders in three leaves, plates down the arms, elbows like shells, gauntlets with a flared cuff
    for s, S in ((1, 'L'), (-1, 'R')):
        A, F, G = f'arm{S}', f'fore{S}', f'hand{S}'; a = m.body(res=0.0074, tris=2500, k=0.006).look(STEEL, MAIN).paint(aged()); q = 0.88 if lady else 1.0; a.limb(A, (0, 0.02, 0), (0, -0.31, 0), 0.052 * q, 0.043 * q, **D); a.tube(F, [(0, 0, 0), (0, -0.10, 0.004), (0, -0.27, 0)], [0.043 * q, 0.047 * q, 0.032 * q], **D)
        for i, (o, y, r) in enumerate(((0.012, 0.020, 0.118), (0.020, -0.018, 0.108), (0.024, -0.058, 0.096))): dome(a, A, (s * o, y, 0), (r * q, r * 0.95 * q, r * 1.02 * q), (0, 0, -s * 0.55), 0.0062, 0.05, 0.0042, TR, k=0.002)
        a.tube(A, [(s * 0.02, 0.135 * q, 0.0), (s * 0.085, 0.125 * q, 0.0), (s * 0.130, 0.060, 0.0)], [0.006, 0.013, 0.005], k=0.010, **TR); a.ball(A, (s * 0.082, 0.050, 0.088 * q), 0.018, k=0.006, **TR); a.ring(A, (s * 0.082, 0.050, 0.083 * q), 0.027, 0.0055, (1.2, s * 0.5, 0), k=0.003, **TR)
        for i in range(4): shell(a, A, [(0.060 * q - 0.002 * i, -0.105 - 0.045 * i), (0.066 * q - 0.002 * i, -0.158 - 0.045 * i)], 0.0050, roll=0.0025, trim=TR, k=0.002)
        a.ball(F, (0, 0.004, -0.004), (0.058 * q, 0.056, 0.060 * q), k=0.006); shell(a, F, [(0.088, 0.055), (0.056, 0.0), (0.088, -0.055)], 0.0045, s * 1.57, 0.75, roll=0.0035, trim=TR, k=0.005); [a.tube(F, [(s * 0.056, 0, 0.0), (s * 0.090, 0.055 * np.cos(x), 0.055 * np.sin(x))], [0.004, 0.007], k=0.006) for x in np.linspace(0.3, 2.84, 5)]
        turned(a, F, [(0, -0.06), (0.053 * q, -0.06), (0.056 * q, -0.10), (0.042 * q, -0.235), (0, -0.235)], r=0.003); [a.tube(F, [(np.sin(x) * 0.055 * q, -0.07, np.cos(x) * 0.055 * q), (np.sin(x) * 0.044 * q, -0.22, np.cos(x) * 0.044 * q)], 0.004, k=0.005, **TR) for x in (0, 1.57, 3.14, 4.71)]
        shell(a, F, [(0.041, -0.245), (0.054, -0.205), (0.086 if lady else 0.080, -0.150)], 0.0048, roll=0.0045, trim=TR, k=0.003); [a.ball(F, (np.sin(x) * 0.084, -0.150, np.cos(x) * 0.084), 0.0085, k=0.004, **TR) for x in np.linspace(0, 6.283, 10, False)]
        hand(a, G, (0, 0.010, 0), s, 0.92 if lady else 1.06, 0.62 if S == 'R' else 0.28, 1.0, None, DARK, 'steel'); a.ball(G, (0, -0.044, -0.013), (0.036 * q, 0.042, 0.014), k=0.004); [a.ball(G, (((i - 1.45) * 0.0185) * q, -0.080, -0.012), 0.0085, k=0.003, **TR) for i in range(4)]
    # the mask: porcelain, with painted eyes and a painted mouth, tied on over a hood
    SH = 1.02; h = face(m, H, at=(0, 0.128 / SH, 0.030 / SH), s=SH, look=('porcelain', BONE), dark=(0.02, 0.012, 0.03), stern=0.0 if lady else 0.55, res=0.0042, tris=4000, eyes=False)
    def paint(p, n, c):
        x, y, z = np.abs(p[:, 0]), p[:, 1] - 1.75, p[:, 2]; front = z > 0.075; lips = front & (np.hypot(x / 0.026, (y - 0.060) / 0.0125) < 1); c = np.where(lips[:, None], V(0.42, 0.01, 0.05), c); u = x - 0.034; v = y - 0.142
        mark = (np.abs(u) / 0.036 + np.abs(v) / 0.022 < 1) if lady else (np.abs(u) / 0.017 + np.abs(v) / 0.066 < 1); c = np.where((front & mark & ~lips)[:, None], V(*(WINE if lady else JET)), c); blush = np.exp(-((x - 0.050) ** 2 + (y - 0.100) ** 2) / 0.00030) * front; c = c * (1 - 0.40 * blush[:, None]) + V(0.62, 0.16, 0.20) * 0.40 * blush[:, None]
        k = np.abs(noise(p, 7, 9) - 0.5) < 0.0045; return np.where((k & (y > 0.13))[:, None], c * 0.45, c)      # a few hairs of craquelure
    h.paint(paint)
    g = m.body(res=0.0066, tris=4200, k=0.008).look('cloth' if not lady else 'silver', DARK if not lady else MAIN); g.ball(H, (0, 0.165, -0.022), (0.104, 0.128, 0.112)); g.limb(H, (0, 0.10, -0.03), (0, 0.0, -0.01), 0.088, 0.066, k=0.03); g.ball(H, (0, 0.118, 0.095), (0.092, 0.135, 0.085), cut=True, k=0.006)
    E = [(np.sin(a) * 0.095, 0.130 + np.cos(a) * (0.112 if np.cos(a) > 0 else 0.122), 0.050 + 0.030 * abs(np.cos(a)) - 0.012) for a in np.linspace(0, 6.283, 17)]; g.tube(H, E, 0.0072, k=0.004, n=32, **TR)
    for s in (-1, 1): g.tube(H, [(s * 0.012, 0.176, 0.128), (s * 0.045, 0.192, 0.118), (s * 0.085, 0.196, 0.078), (s * 0.122, 0.235, 0.040), (s * 0.110, 0.262, 0.030), (s * 0.098, 0.245, 0.035)], [0.0055, 0.0085, 0.0085, 0.007, 0.006, 0.0065], k=0.004, **TR)
    if lady:
        g.ring(H, (0, 0.238, -0.010), 0.106, 0.011, (0.10, 0, 0), k=0.004, **TR); g.ring(H, (0, 0.262, -0.012), 0.101, 0.006, (0.10, 0, 0), k=0.004, **TR)
        for i in range(11): a = (i - 5) * 0.29; l = 0.085 if i % 2 else 0.150 + 0.05 * np.cos(a); O = V(np.sin(a) * 0.104, 0.238 + 0.010 * np.cos(a), np.cos(a) * 0.104 - 0.010); X = V(np.sin(a) * 0.16, 1, np.cos(a) * 0.10); g.tube(H, [tuple(O), tuple(O + X * l * 0.55), tuple(O + X * l)], [0.013, 0.0075, 0.003], k=0.006, **TR); g.ball(H, tuple(O + X * l), 0.0105, k=0.003, **TR); g.ball(H, tuple(O + V(np.sin(a), 0, np.cos(a)) * 0.008), 0.012, k=0.004, col=WINE, mat='porcelain')
        [g.tube(H, [(np.sin(a) * q, 0.232 + np.cos(a) * q, -0.108 - 0.050 * (1 - q / 0.075)) for a, q in ((u * 1.9, 0.075 - 0.0062 * u) for u in range(11))], 0.0165, k=0.003, n=60, col=(0.50, 0.42, 0.52)) for _ in (0,)]; g.ball(H, (0, 0.232, -0.085), (0.075, 0.075, 0.055), k=0.006); g.tube(H, [(-0.115, 0.265, -0.115), (0, 0.232, -0.178), (0.115, 0.195, -0.125)], [0.004, 0.006, 0.004], k=0.003, **TR); [g.ball(H, (q * 0.118, 0.231 - q * 0.036, -0.120), 0.013, k=0.003, **TR) for q in (-1, 1)]
        [g.tube(H, [(s * 0.100, 0.10, 0.028), (s * 0.106, 0.062, 0.034)], 0.0035, k=0.002, **TR) for s in (-1, 1)]; [g.ball(H, (s * 0.106, 0.050, 0.035), (0.010, 0.016, 0.010), k=0.003, **TR) for s in (-1, 1)]
        # a collar of lace that stands up behind the head, on ribs of gold
        w = m.body(res=0.0088, tris=3400, k=0.005).look('silver', (0.76, 0.70, 0.80)); half = 1.95
        def lace(p):
            x, y, z = p[..., 0], p[..., 1] - 0.27, p[..., 2] + 0.02; a = np.arctan2(x, -z); r = np.hypot(x, z); t = np.clip(y / 0.34, 0, 1); R = 0.115 + 0.22 * t ** 1.25; top = (0.33 - 0.19 * (np.abs(a) / half) ** 2) * (0.90 + 0.10 * np.abs(np.cos(a * 4.6))); d = np.maximum(np.abs(r - R) * 0.80 - 0.0050 - 0.002 * np.cos(a * 27.6), np.maximum(y - top, -0.01 - y)); d = np.maximum(d, (np.abs(a) - half) * np.maximum(r, 0.05))
            u = (a * 4.6 / np.pi + 0.5) % 1 - 0.5; v = y / np.maximum(top, 0.05); hole = lambda q, h, k: np.hypot(u * np.pi / 4.6 * r, (v - q) * top * h) - k; return np.maximum(d, -np.minimum(np.minimum(hole(0.84, 0.8, 0.018), hole(0.60, 0.55, 0.021)), hole(0.36, 0.6, 0.011)))
        w.shape(C, lace, (-0.42, 0.24, -0.42), (0.42, 0.64, 0.30))
        for i in range(-3, 4): a = (i + (0.0)) * 0.6830 * 0.92; q = [(0.115 + 0.22 * t ** 1.25 + 0.004, t * 0.34) for t in (0, 0.33, 0.66, 0.97 - 0.10 * abs(i) ** 1.5 / 3)]; w.tube(C, [(np.sin(a) * r, 0.27 + y, -0.02 - np.cos(a) * r) for r, y in q], [0.009, 0.007, 0.006, 0.005], k=0.004, **TR); w.ball(C, (np.sin(a) * q[-1][0], 0.27 + q[-1][1] + 0.008, -0.02 - np.cos(a) * q[-1][0]), 0.013, k=0.004, **TR)
        # a ball gown: four tiers that overlap, folded like cloth and hemmed with gold
        for j, (r0, y0, r1, y1) in enumerate(((0.140, 0.03, 0.300, -0.20), (0.240, -0.13, 0.425, -0.42), (0.360, -0.34, 0.545, -0.67), (0.480, -0.58, 0.655, -0.945))):
            k = m.body(res=0.0125, tris=2300, k=0.004).look('silver' if j % 2 == 0 else 'engraved', MAIN if j % 2 == 0 else (0.54, 0.46, 0.58)); n = 14
            def tier(p, only=False, j=j, r0=r0, y0=y0, r1=r1, y1=y1, n=n):
                x, y, z = p[..., 0], p[..., 1], p[..., 2]; a = np.arctan2(x, z) + j * 0.224; t = np.clip((y0 - y) / (y0 - y1), 0, 1.05); f = np.abs(np.cos(a * n / 2)); R = r0 + (r1 - r0) * (0.55 * t + 0.45 * t ** 2.2) + (0.010 + 0.022 * t) * (f ** 0.6 - 0.5) + 0.005 * np.sin(a * n * 1.5) * t; hem = y1 + 0.050 * (1 - f ** 0.7) + 0.01; r = np.hypot(x, z); e = (np.abs(r - R)) * 0.74
                if only: return np.hypot(e, (y - hem) * 0.75) - 0.0125
                return np.maximum(np.minimum(e - 0.0085, np.hypot(e, y - hem - 0.045) - 0.0115), np.maximum(y - y0, (hem - y) * 0.75))
            L, U = (-r1 - 0.06, y1 - 0.03, -r1 - 0.06), (r1 + 0.06, y0 + 0.02, r1 + 0.06); k.shape('skirt', tier, L, U); k.shape('skirt', lambda p, tier=tier: tier(p, True), L, U, k=0.003, **TR)
            for i in range(n): a = (i + 0.5) * 6.283 / n - j * 0.224; k.ball('skirt', (np.sin(a) * (r1 - 0.020), y1 + 0.075, np.cos(a) * (r1 - 0.020)), (0.021, 0.026, 0.021), k=0.006, **(TR if j % 2 else dict(col=WINE, mat='porcelain')))
        hoop(b, 'hips', 0.045, 0.152, 0.016, (1.05, 1, 0.84), k=0.004, **TR); [b.tube('hips', [(q * 0.02, 0.05, 0.135), (q * 0.075, -0.02 - 0.03 * i, 0.150 + 0.01 * i), (q * (0.14 + 0.01 * i), 0.045, 0.075)], 0.007, k=0.003, **TR) for q in (-1, 1) for i in range(2)]
    else:
        g.look('leather', JET); turned(g, H, [(0, 0.225), (0.106, 0.225), (0.110, 0.245), (0.103, 0.30), (0.112, 0.385), (0.108, 0.395), (0, 0.390)], at=(0, 0, -0.010), sc=(1, 1, 1.06), r=0.003); g.shape(H, lambda p: (lambda r, a: np.maximum(np.abs(p[..., 1] - 0.236 - 0.040 * np.abs(np.sin(a)) ** 1.5 * np.clip((r - 0.10) / 0.1, 0, 1)) - 0.0055, np.maximum(r - 0.212, 0.08 - r)) * 0.8)(np.hypot(p[..., 0], (p[..., 2] + 0.010) / 1.08), np.arctan2(p[..., 0], p[..., 2])), (-0.23, 0.20, -0.25), (0.23, 0.30, 0.23), k=0.006)
        g.tube(H, [(np.sin(a) * 0.212, 0.236 + 0.040 * abs(np.sin(a)) ** 1.5, np.cos(a) * 0.229 - 0.010) for a in np.linspace(0, 6.283, 25)], 0.0068, k=0.003, n=48, **TR); shell(g, H, [(0.110, 0.246), (0.108, 0.285)], 0.0055, at=(0, 0, -0.010), sc=(1, 1, 1.06), k=0.003, col=WINE, mat='cloth'); g.ring(H, (0.100, 0.268, 0.045), 0.022, 0.006, (1.571, 1.1, 0), k=0.003, **TR); g.ball(H, (0.100, 0.268, 0.045), 0.013, k=0.003, **TR)
        for i in range(4): shell(b, 'hips', [(0.146 + 0.008 * i, 0.060 - 0.045 * i), (0.160 + 0.008 * i, 0.002 - 0.045 * i)], 0.0052, sc=(1.06, 1, 0.86), roll=0.003, trim=TR, k=0.002)
        b.tube(C, [(-0.195, 0.235, 0.02), (-0.130, 0.17, 0.178), (0.02, 0.00, 0.196), (0.135, -0.12, 0.112), (0.150, -0.17, 0.02), (0.09, -0.12, -0.11), (-0.06, 0.05, -0.185), (-0.17, 0.21, -0.09)], [0.040, 0.044, 0.044, 0.040, 0.038, 0.040, 0.044, 0.040], 0.42, (0, 0.25, 1), k=0.004, col=WINE, mat='cloth'); b.ball(C, (0.135, -0.145, 0.085), 0.026, k=0.005, **TR)
        # the tails of his coat, lined and hemmed, and the plates of his legs
        k = m.body(res=0.0088, tris=3400, k=0.005).look('cloth', (0.075, 0.075, 0.14))
        for s in (-1, 1):
            def tail(p, s=s, only=False):
                y = p[..., 1]; t = np.clip(-y / 0.86, 0, 1); cx = s * (0.092 + 0.035 * t); W = 0.098 * (1 - 0.35 * t ** 2); x = p[..., 0] - cx; Z = -0.128 - 0.12 * t - 0.05 * t * t + 0.9 * x * x + (0.004 + 0.016 * t) * np.sin(x * 62 + s + t * 2) ; hem = -0.84 + 0.9 * np.abs(x + s * 0.02); e = np.abs(p[..., 2] - Z) * 0.8; side = np.abs(x) - W
                if only: return np.minimum(np.hypot(e, side), np.maximum(np.hypot(e, y - hem), side)) - 0.0082 + np.maximum(y - 0.02, 0) + np.maximum(hem - y - 0.01, 0)
                return np.maximum(e - 0.0072, np.maximum(side, np.maximum(y - 0.02, hem - y)))
            L, U = (min(s * 0.26, 0.0), -0.88, -0.42), (max(s * 0.26, 0.0), 0.04, -0.09); k.shape('skirt', tail, L, U); k.shape('skirt', lambda p, s=s, t=tail: t(p, s, True), L, U, k=0.002, **TR); [k.ball('skirt', (s * 0.03, -0.02 - 0.05 * i, -0.138 - 0.007 * i), 0.0125, k=0.004, **TR) for i in range(3)]
        for s, S in ((1, 'L'), (-1, 'R')):
            T, N, F = f'thigh{S}', f'shin{S}', f'foot{S}'; l = m.body(res=0.0084, tris=2900, k=0.006).look(STEEL, MAIN).paint(aged()); l.limb(T, (0, 0.0, 0), (0, -0.44, 0), 0.078, 0.052, **D); l.tube(N, [(0, 0, 0), (0, -0.13, -0.010), (0, -0.42, 0)], [0.050, 0.056, 0.036], **D)
            for i in range(4): shell(l, T, [(0.088 - 0.003 * i, -0.02 - 0.058 * i), (0.094 - 0.003 * i, -0.090 - 0.058 * i)], 0.0052, roll=0.0028, trim=TR, k=0.002)
            turned(l, T, [(0, -0.26), (0.080, -0.26), (0.066, -0.40), (0, -0.40)], r=0.004); l.ball(N, (0, 0.004, 0.012), (0.062, 0.066, 0.062), k=0.006); shell(l, N, [(0.096, 0.070), (0.060, 0.0), (0.090, -0.060)], 0.0045, s * 1.57, 0.6, roll=0.003, trim=TR, k=0.005); l.tube(N, [(0, -0.045, 0.060), (0, 0.010, 0.078), (0, 0.095, 0.070)], [0.012, 0.018, 0.004], k=0.012, **TR)
            turned(l, N, [(0, -0.07), (0.060, -0.07), (0.067, -0.15), (0.050, -0.36), (0.054, -0.41), (0, -0.41)], r=0.004); l.tube(N, [(0, -0.07, 0.060), (0, -0.16, 0.070), (0, -0.38, 0.048)], [0.007, 0.010, 0.006], k=0.012, **TR); [l.ring(N, (0, y, 0), r, 0.0065, k=0.003, **TR) for y, r in ((-0.075, 0.062), (-0.405, 0.055))]
            l.tube(F, [(0, 0.0, -0.03), (0, -0.012, 0.06), (0, -0.020, 0.15), (0, -0.018, 0.265)], [0.042, 0.042, 0.034, 0.005], 0.72, (0, 1, 0), k=0.01, **D); [l.tube(F, [(-0.044 + 0.004 * i, -0.030, 0.015 + 0.037 * i), (0, 0.026 - 0.008 * i, 0.028 + 0.037 * i), (0.044 - 0.004 * i, -0.030, 0.015 + 0.037 * i)], [0.007, 0.012, 0.007], k=0.006, **(TR if i % 2 else {})) for i in range(5)]; l.box(F, (0, -0.040, -0.045), (0.028, 0.014, 0.022), r=0.004, k=0.004, **D); l.tube(F, [(0, 0.01, -0.05), (0, 0.02, -0.105)], [0.008, 0.005], k=0.004, **TR); l.ball(F, (0, 0.022, -0.112), 0.013, k=0.004, **TR)
    m.save(34)

ARM, FORE = 1.45, 1.45; FINGERS = ((-0.165, 0.42), (-0.055, 0.46), (0.055, 0.45), (0.160, 0.39))
def grasp():
    SKIN, DEEP, SIL = (0.46, 0.52, 0.68), (0.13, 0.16, 0.27), (0.62, 0.68, 0.84); tree = {'arm': (None, 0, 0, 0), 'fore': ('arm', 0, 0, ARM), 'chest': ('fore', 0, 0, FORE), 'thumb0': ('chest', -0.20, -0.02, 0.12), 'thumb1': ('thumb0', 0, 0, 0.24)}
    for i, (x, l) in enumerate(FINGERS): tree |= {f'f{i}a': ('chest', x, 0.03, 0.46), f'f{i}b': (f'f{i}a', 0, 0, l * 0.62), f'f{i}c': (f'f{i}b', 0, 0, l * 0.46)}
    m = Model('grasp', tree); C = 'chest'; veins = lambda p, n, c: c * (0.62 + 0.6 * noise(p, 5, 3))[:, None] * (1 - 0.45 * np.exp(-((noise(p, 3.2, 11) - 0.5) / 0.012) ** 2))[:, None]
    a = m.body(res=0.019, tris=3400, k=0.06, tau=0.12).look('steel', SKIN).paint(veins); a.tube('arm', [(0, 0, -0.60), (0, 0, 0), (0, 0.01, 0.55), (0, 0, 1.10), (0, 0, ARM)], [0.27, 0.25, 0.215, 0.165, 0.160]); a.ball('arm', (0, 0.09, 0.55), (0.15, 0.14, 0.42)); a.ball('arm', (0, -0.10, 0.70), (0.13, 0.12, 0.44)); a.ball('fore', (0, 0.075, -0.02), (0.085, 0.085, 0.11)); [a.ball('fore', (s * 0.12, 0, 0), (0.06, 0.07, 0.09)) for s in (-1, 1)]
    a.tube('fore', [(0, 0, 0), (0, 0.0, 0.32), (0, 0, 0.85), (0, 0, 1.25), (0, 0, FORE + 0.02)], [0.155, 0.178, 0.135, 0.100, 0.105]); [a.ball('fore', (s * 0.075, y, 0.36), (0.105, 0.11, 0.33)) for s in (-1, 1) for y in (0.03, -0.05)]
    for x, y in ((-0.055, 0.092), (0.0, 0.102), (0.055, 0.092)): a.tube('fore', [(x * 1.6, y + 0.055, 0.55), (x, y, 1.05), (x * 1.1, y + 0.004, 1.45)], [0.010, 0.020, 0.018], k=0.03)
    [a.tube('fore', [(x, -0.150, 0.5), (x * 0.7, -0.096, 1.05), (x * 0.6, -0.094, 1.42)], [0.010, 0.017, 0.015], k=0.03) for x in (-0.03, 0.025)]; a.tube('fore', [(0.13, 0.08, 0.30), (0.06, 0.150, 0.55), (0.10, 0.09, 0.85), (0.03, 0.112, 1.15)], 0.013, k=0.02); a.ball('fore', (0.085, 0.045, 1.33), (0.04, 0.045, 0.06), k=0.04)
    # a cuff of lace in three falls, with splinters of a mirror caught in it
    for j in range(3):
        c = m.body(res=0.0155, tris=2300, k=0.006).look('silver', SIL if j % 2 == 0 else (0.34, 0.39, 0.56)); z0, l, w = 1.04 - 0.17 * j, 0.40 - 0.03 * j, 0.115 + 0.022 * j
        def fall(p, only=False, j=j, z0=z0, l=l, w=w):
            x, y, z = p[..., 0], p[..., 1], z0 - p[..., 2]; an = np.arctan2(x, y) + j * 0.3; t = np.clip(z / l, 0, 1.1); R = w + 0.21 * t ** 1.4 + (0.05 * t) * np.sin(an * 9) + 0.012 * np.sin(an * 23) * t; hem = l * (0.90 + 0.10 * np.sin(an * 18)); r = np.hypot(x, y); e = np.abs(r - R) * 0.70
            if only: return np.hypot(e, (z - hem) * 0.8) - 0.012
            u = (an * 18 / 6.283 + 0.25) % 1 - 0.5; d = np.maximum(e - 0.0095, np.maximum(-z, (z - hem) * 0.8)); return np.maximum(d, -np.minimum(np.hypot(u * r * 0.35, z - hem + 0.055) - 0.017, np.hypot((np.abs(u) - 0.5) * r * 0.35, z - hem + 0.115) - 0.015))
        L, U = (-0.42, -0.42, z0 - l - 0.06), (0.42, 0.42, z0 + 0.02); c.shape('fore', fall, L, U); c.shape('fore', lambda p, fall=fall: fall(p, True), L, U, k=0.004, **TR); c.ring('fore', (0, 0, z0), w + 0.004, 0.017, (1.571, 0, 0), k=0.006, **TR)
    # the back of the hand, the pads of the palm and an eye with lids in the middle of it
    h = m.body(res=0.0125, tris=5200, k=0.045, tau=0.07).look('steel', SKIN).paint(veins); h.limb('fore', (0, 0, FORE - 0.10), (0, 0, FORE), 0.102, 0.105); h.tube(C, [(0, 0, 0.0), (0, 0.01, 0.10)], [0.105, 0.115]); h.box(C, (0, 0.012, 0.27), (0.165, 0.045, 0.155), r=0.05); h.ball(C, (-0.125, -0.040, 0.155), (0.105, 0.080, 0.155), (0, -0.35, 0)); h.ball(C, (0.135, -0.040, 0.18), (0.075, 0.070, 0.165)); h.ball(C, (0, -0.045, 0.42), (0.19, 0.052, 0.060))
    for i, (x, l) in enumerate(FINGERS): h.ball(C, (x, 0.055, 0.445), (0.054, 0.050, 0.062), k=0.03); h.tube(C, [(x * 0.25, 0.085, 0.05), (x * 0.65, 0.088, 0.24), (x, 0.088, 0.42)], [0.014, 0.017, 0.012], k=0.022); h.tube(C, [(x, 0.03, 0.40), (x, 0.03, 0.49)], 0.050)
    h.tube(C, [(0.12, 0.080, 0.10), (0.05, 0.098, 0.20), (0.11, 0.092, 0.33)], 0.010, k=0.014); h.ball(C, (0, -0.115, 0.25), (0.105, 0.060, 0.075), cut=True, k=0.025, col=DEEP)
    for q in (-1, 1): h.tube(C, [(-0.125, -0.070, 0.25), (-0.06, -0.098, 0.25 + q * 0.060), (0.06, -0.098, 0.25 + q * 0.060), (0.125, -0.070, 0.25)], [0.014, 0.026, 0.026, 0.014], k=0.018); h.tube(C, [(-0.12, -0.082, 0.25 + q * 0.09), (0, -0.092, 0.25 + q * 0.118), (0.11, -0.080, 0.25 + q * 0.10)], [0.006, 0.010, 0.006], cut=True, k=0.018, col=DEEP); [h.tube(C, [(x, -0.105, 0.25 + q * 0.082), (x * 1.35, -0.150, 0.25 + q * 0.125)], [0.0075, 0.001], k=0.004, col=(0.05, 0.06, 0.12), mat='horn') for x in (-0.08, -0.045, 0, 0.045, 0.08)]
    h.tube(C, [(-0.04, -0.10, 0.03), (-0.045, -0.115, 0.13), (-0.10, -0.115, 0.27), (-0.17, -0.09, 0.32)], 0.009, cut=True, k=0.018, col=DEEP)
    # fingers with knuckles and creases, and nails that have grown into claws; two of them wear rings
    def finger(bones, L, R, ring=None):
        f = m.body(res=0.0086, tris=1500, k=0.020, tau=0.03).look('steel', SKIN).paint(veins); f.ball(bones[0], (0, 0, 0), R[0] * 1.02)
        for n, (b, l, r) in enumerate(zip(bones, L, R)):
            last = n == len(bones) - 1; r1 = R[n + 1] if not last else r * 0.62; f.tube(b, [(0, 0, 0), (0, 0.002, l * 0.5), (0, 0, l if not last else l * 0.62)], [r, r * 0.86, r1 * 1.04]); f.ball(b, (0, -r * 0.40, l * 0.45), (r * 0.72, r * 0.62, l * 0.30), k=0.02)
            if not last: f.ball(b, (0, r1 * 0.40, l), (r1 * 1.12, r1 * 0.90, r1 * 1.25), k=0.012); [f.tube(b, [(-r1 * 0.75, r1 * 0.75, l + d), (0, r1 * 1.34, l + d), (r1 * 0.75, r1 * 0.75, l + d)], 0.0042, cut=True, k=0.008, col=DEEP) for d in (-0.022, 0, 0.022)]; f.tube(b, [(-r1 * 0.8, -r1 * 0.5, l), (0, -r1 * 1.05, l), (r1 * 0.8, -r1 * 0.5, l)], 0.0055, cut=True, k=0.010, col=DEEP)
            else: f.tube(b, [(0, r * 0.55, l * 0.34), (0, r * 0.62, l * 0.70), (0, r * 0.10, l * 1.08), (0, -r * 0.75, l * 1.30)], [r * 0.62, r * 0.56, r * 0.32, 0.001], 0.55, (0, 1, 0), k=0.005, col=(0.07, 0.09, 0.17), mat='horn'); f.tube(b, [(-r * 0.66, r * 0.42, l * 0.52), (-r * 0.5, r * 0.66, l * 0.33), (r * 0.5, r * 0.66, l * 0.33), (r * 0.66, r * 0.42, l * 0.52)], 0.006, k=0.008)
        if ring: b, z, r = ring; f.ring(b, (0, 0, z), r, 0.0125, (1.571, 0, 0), k=0.003, **TR); f.ball(b, (0, r + 0.012, z), (0.030, 0.020, 0.034), k=0.004, **TR); f.ball(b, (0, r + 0.030, z), (0.021, 0.014, 0.025), k=0.002, col=WINE, mat='porcelain')
    for i, (x, l) in enumerate(FINGERS): finger([f'f{i}a', f'f{i}b', f'f{i}c'], [l * 0.62, l * 0.46, l * 0.62], [0.054, 0.046, 0.038], {1: ('f1a', 0.15, 0.052), 3: ('f3a', 0.12, 0.052)}.get(i))
    finger(['thumb0', 'thumb1'], [0.24, 0.32], [0.066, 0.052], ('thumb1', 0.10, 0.052)); m.save(44)

if __name__ == '__main__':
    A = dict(lord=lambda: dancer(False), lady=lambda: dancer(True), grasp=grasp)
    for n in sys.argv[1:] or list(A): A[n]()
