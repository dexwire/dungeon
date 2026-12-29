"""What grows in the glasshouse: the wood of the thorn stags under their leaves, and the stock of the Night Rose. Leaves, petals and thorns are laid on in the game."""
from sculpt import *
BARK, DARK, PALE, MOSS = (0.125, 0.090, 0.066), (0.060, 0.045, 0.038), (0.23, 0.17, 0.12), (0.07, 0.13, 0.035)

def mossy(amount=0.6, low=0.30):
    """Moss on whatever faces the sky, pale wood where strands stand out."""
    def f(p, n, c):
        g = step(n[:, 1] * 0.6 + noise(p, 7, 3), 0.62, 0.95) * amount * step(noise(p, 30, 4), low, low + 0.3); c = c * (0.75 + 0.5 * noise(p, 11, 5))[:, None]; return c * (1 - g[:, None]) + V(*MOSS) * (0.6 + 0.9 * noise(p, 45, 6))[:, None] * g[:, None]
    return f

def strands(axis, n=5, twist=4.0, deep=0.028, at=(0, 0, 0), wob=1.6):
    """Ropes of root that wind round a limb along one axis, 1 for y and 2 for z."""
    o = V(*at)
    def f(p, d):
        q = p - o; l = q[:, axis]; a = np.arctan2(q[:, 0], q[:, 3 - axis]); w = a * n + l * twist * 2 + wob * np.sin(l * 9 + a * 2) + 2.5 * noise(p, 5, 9); r1 = np.abs(np.sin(w * 0.5)) ** 0.7; w2 = a * (n + 2) - l * twist * 2.6 + 2.0 * noise(p, 7, 12); r2 = np.abs(np.sin(w2 * 0.5)) ** 0.7; return d - deep * (np.maximum(r1, r2 * 0.85) - 0.55) - 0.004 * noise(p, 60, 8)
    return f

def stag():
    U, L = 0.52, 0.58; tree = {'hips': (None, 0, 1.10, -0.52), 'spine': ('hips', 0, 0.03, 0.42), 'chest': ('spine', 0, 0.02, 0.44), 'neck': ('chest', 0, 0.16, 0.22), 'head': ('neck', 0, 0.44, 0.24), 'jaw': ('head', 0, -0.05, 0.05), 'tail0': ('hips', 0, 0.16, -0.26)}
    for S, s in (('L', 1), ('R', -1)): tree |= {f'arm{S}': ('chest', s * 0.18, -0.05, 0.08), f'hand{S}': (f'arm{S}', 0, -U, 0), f'leg{S}': ('hips', s * 0.17, -0.04, 0), f'foot{S}': (f'leg{S}', 0, -U, 0)}
    m = Model('stag', tree); b = m.body(res=0.0125, tris=4200, k=0.09, tau=0.10).look('bark', BARK).paint(mossy())
    b.ball('chest', (0, -0.03, 0.02), (0.205, 0.300, 0.34)); b.ball('chest', (0, -0.10, 0.22), (0.12, 0.17, 0.15)); b.ball('spine', (0, 0.0, 0.03), (0.170, 0.205, 0.38)); b.ball('hips', (0, 0.02, -0.02), (0.195, 0.235, 0.30)); [b.ball('chest', (q * 0.13, 0.05, 0.05), (0.09, 0.19, 0.15)) for q in (-1, 1)]; [b.ball('hips', (q * 0.12, 0.0, -0.05), (0.10, 0.18, 0.19)) for q in (-1, 1)]; b.tube('spine', [(0, 0.19, -0.60), (0, 0.16, -0.1), (0, 0.18, 0.35), (0, 0.27, 0.60)], [0.05, 0.045, 0.05, 0.07], k=0.06)
    b.tube('neck', [(0, -0.20, -0.16), (0, 0.02, -0.01), (0, 0.24, 0.10), (0, 0.42, 0.20)], [0.20, 0.155, 0.112, 0.095], k=0.08); b.tube('tail0', [(0, -0.04, 0.08), (0, 0.02, -0.04), (0, -0.05, -0.16)], [0.06, 0.04, 0.015], k=0.04)
    for q in (-1, 1):
        for i in range(4): z = 0.20 - i * 0.12; b.tube('chest', [(q * 0.05, 0.24, z + 0.03), (q * 0.205, 0.08, z + 0.02), (q * 0.205, -0.12, z - 0.03), (q * 0.08, -0.30, z - 0.04)], [0.016, 0.022, 0.020, 0.012], k=0.018, col=PALE)
        b.tube('chest', [(q * 0.03, -0.24, 0.30), (q * 0.10, 0.06, 0.30), (q * 0.07, 0.40, 0.33)], [0.03, 0.034, 0.022], k=0.03)
    b.warp(strands(2, 6, 4.0, 0.030, (0, 1.12, 0)))
    # a long, fine head: brows, cheekbones, hollow eyes, a wet nose and a burr at the root of each antler
    h = m.body(res=0.0062, tris=3000, k=0.030, tau=0.03).look('bark', BARK).paint(mossy(0.5)); H = 'head'
    h.ball(H, (0, 0.045, 0.035), (0.082, 0.090, 0.120)); h.tube(H, [(0, 0.045, 0.08), (0, 0.002, 0.22), (0, -0.050, 0.36), (0, -0.075, 0.425)], [0.082, 0.062, 0.046, 0.042], 1.12, (0, 1, 0)); h.tube(H, [(0, 0.125, 0.04), (0, 0.088, 0.17), (0, 0.022, 0.33), (0, -0.028, 0.42)], [0.030, 0.026, 0.020, 0.018], k=0.025); h.limb(H, (0, 0.02, 0.0), (0, -0.07, -0.08), 0.085, 0.10, k=0.05); h.ball(H, (0, -0.052, 0.445), (0.040, 0.028, 0.022), k=0.012, col=(0.03, 0.022, 0.02), mat='wet')
    for q in (-1, 1): h.tube(H, [(q * 0.030, 0.110, 0.16), (q * 0.075, 0.100, 0.125), (q * 0.088, 0.072, 0.07)], [0.012, 0.017, 0.012], k=0.015, col=DARK); h.ball(H, (q * 0.092, 0.058, 0.130), (0.026, 0.022, 0.032), cut=True, k=0.012, col=DARK); h.tube(H, [(q * 0.080, 0.012, 0.09), (q * 0.072, -0.004, 0.18), (q * 0.044, -0.035, 0.29)], [0.018, 0.016, 0.008], k=0.02); h.ball(H, (q * 0.026, -0.044, 0.452), (0.010, 0.007, 0.014), cut=True, k=0.006, col=(0.01, 0.008, 0.008)); h.tube(H, [(q * 0.040, -0.092, 0.20), (q * 0.042, -0.108, 0.34), (q * 0.022, -0.100, 0.43)], 0.007, cut=True, k=0.008, col=DARK); h.ring(H, (q * 0.050, 0.120, 0.005), 0.036, 0.013, (0.1, 0, -q * 0.4), k=0.012, col=PALE)
    h.warp(strands(2, 5, 3.0, 0.010, (0, 1.75, 0), 1.0)); j = m.body(res=0.0068, tris=700, k=0.02, tau=0.03).look('bark', DARK); j.tube('jaw', [(0, 0.0, 0.0), (0, -0.035, 0.14), (0, -0.055, 0.27), (0, -0.052, 0.355)], [0.045, 0.036, 0.027, 0.020], 0.8, (1, 0, 0))
    a = m.body(res=0.0088, tris=3800, k=0.022, tau=0.03).look('bark', PALE).paint(lambda p, n, c: (c * (0.55 + 0.75 * noise(p, 13, 5))[:, None]) * (1 - 0.35 * step(1.98 - p[:, 1], 0, 0.3))[:, None])
    for s in (-1, 1):
        X = lambda *P: [(s * x, y, z) for x, y, z in P]; beam = [(0.05, 0.10, 0), (0.13, 0.30, -0.10), (0.30, 0.52, -0.16), (0.44, 0.78, -0.10), (0.46, 1.02, 0.06), (0.38, 1.20, 0.20)]; a.tube(H, X(*beam), [0.046, 0.040, 0.038, 0.034, 0.026, 0.009])
        for i, x, y, z, r in ((0, 0.10, 0.22, 0.34, 0.026), (1, 0.20, 0.42, 0.26, 0.026), (2, 0.56, 0.62, 0.14, 0.026), (3, 0.66, 0.98, 0.04, 0.024), (4, 0.62, 1.24, 0.10, 0.020), (2, 0.42, 0.72, -0.36, 0.022), (4, 0.30, 1.30, -0.06, 0.020)): A = V(*beam[i]); E = V(x, y, z); a.tube(H, X(tuple(A), tuple((A + E) / 2 + V(0, -0.05, 0.03)), tuple(E)), [r * 1.15, r, 0.007])
        for i in range(12): t = rng.random() * 3.9; k = int(t); p = V(*beam[k]) * (1 - t + k) + V(*beam[k + 1]) * (t - k); a.ball(H, X(tuple(p + rng.normal(size=3) * 0.024))[0], 0.013 + 0.010 * rng.random(), k=0.018)
    a.warp(lambda p, d: d - 0.007 * np.abs(np.sin(p[:, 1] * 34 + np.arctan2(p[:, 2] - 1.0, np.abs(p[:, 0]) - 0.3) * 3 + 3 * noise(p, 9, 2))))
    # legs of twisted root, knuckled at the joints, on cloven hooves
    for A, B, s, fore in (('armL', 'handL', 1, 1), ('armR', 'handR', -1, 1), ('legL', 'footL', 1, 0), ('legR', 'footR', -1, 0)):
        f = 1 if fore else 1.18; g = m.body(res=0.0088, tris=1300, k=0.035, tau=0.045).look('bark', BARK).paint(mossy(0.4)); g.tube(A, [(-s * 0.02, 0.10, 0), (0, -0.04, 0.0), (0, -0.26, 0.012 if fore else -0.01), (0, -U, 0)], [0.10 * f, 0.105 * f, 0.062 * f, 0.044]); g.ball(B, (0, 0, 0.006), (0.052, 0.058, 0.056), k=0.03, col=PALE); g.tube(B, [(0, 0, 0), (0, -0.16, 0), (0, -0.40, 0), (0, -L + 0.12, 0)], [0.042, 0.031, 0.027, 0.034], k=0.025); g.ball(B, (0, -L + 0.12, 0.004), (0.040, 0.034, 0.042), k=0.02)
        for i in range(3): w = [i * 2.1 + t * 4.4 for t in np.linspace(0, 1, 6)]; g.tube(A, [(np.cos(v) * r, y, np.sin(v) * r) for v, r, y in zip(w, np.linspace(0.095 * f, 0.044, 6), np.linspace(0.02, -U, 6))], [0.026, 0.026, 0.024, 0.021, 0.018, 0.014], k=0.012, col=(BARK, DARK, PALE)[i])
        w = np.linspace(s, s + 7, 8); g.tube(B, [(np.cos(v) * 0.033, y, np.sin(v) * 0.033) for v, y in zip(w, np.linspace(-0.02, -L + 0.12, 8))], 0.013, k=0.008, col=DARK)
        for q in (-1, 1): g.tube(B, [(q * 0.014, -L + 0.12, 0.0), (q * 0.022, -L + 0.055, 0.022), (q * 0.024, -L + 0.004, 0.044)], [0.026, 0.030, 0.027], k=0.006, col=(0.045, 0.035, 0.035), mat='horn')
        g.warp(strands(1, 4, 5.0, 0.008))
    m.save(44)

def rose():
    N, SEG = 4, 0.9; tree = {'chest': (None, 0, 0, 0)}
    for i in range(N): tree[f'stem{i}'] = (f'stem{i - 1}', 0, SEG, 0) if i else ('chest', 0, 0, 0)
    tree['bud'] = (f'stem{N - 1}', 0, SEG, 0); m = Model('rose', tree); GREEN, RED = (0.060, 0.125, 0.045), (0.16, 0.035, 0.045)
    def green(p, n, c): k = step(p[:, 1] + 0.7 * noise(p, 2.6, 3), 0.5, 1.7)[:, None]; r = step(noise(p, 3.4, 8), 0.55, 0.75)[:, None] * 0.6; w = V(*BARK) * (0.6 + 0.7 * noise(p, 8, 5))[:, None]; g = V(*GREEN) * (0.7 + 0.6 * noise(p, 9, 6))[:, None]; g = g * (1 - r) + V(*RED) * r; return w * (1 - k) + g * k
    b = m.body(res=0.024, tris=9000, k=0.09, tau=0.20).look('bark', BARK).paint(green)
    # three stems grown into one, that wind round each other
    for j in range(3):
        for i in range(N): r0, r1 = 0.27 - 0.045 * i, 0.225 - 0.045 * i; q = [j * 2.094 + (i + t) * 1.5 for t in (0, 0.5, 1)]; R = [0.17 - 0.030 * (i + t) for t in (0, 0.5, 1)]; b.tube(f'stem{i}', [(np.cos(v) * k, t * SEG, np.sin(v) * k) for v, k, t in zip(q, R, (0, 0.5, 1))], [r0, (r0 + r1) / 2, r1], k=0.05)
    for i in range(11):
        a = i / 11 * 6.283 + 0.2 * np.sin(i * 7); l = 1.7 + 0.9 * abs(np.sin(i * 4.1)); P = [(np.cos(a) * 0.16, 0.95, np.sin(a) * 0.16), (np.cos(a) * 0.50, 0.42, np.sin(a) * 0.50), (np.cos(a + 0.12) * 1.05, 0.13, np.sin(a + 0.12) * 1.05), (np.cos(a + 0.05) * l, 0.03, np.sin(a + 0.05) * l), (np.cos(a + 0.3) * (l + 0.6), -0.22, np.sin(a + 0.3) * (l + 0.6))]; b.tube('chest', P, [0.13, 0.155, 0.125, 0.085, 0.04], k=0.09); c = V(*P[2]); b.tube('chest', [tuple(c), (np.cos(a - 0.30) * l * 0.85, 0.05, np.sin(a - 0.30) * l * 0.85), (np.cos(a - 0.5) * (l + 0.2), -0.18, np.sin(a - 0.5) * (l + 0.2))], [0.07, 0.055, 0.025], k=0.05)
    b.warp(strands(1, 5, 2.0, 0.035, wob=1.2))
    # the cup, a ruff of sepals with ragged edges under it, and a collar of small ones
    c = m.body(res=0.016, tris=5200, k=0.05, tau=0.06).paint(lambda p, n, c: c * (0.6 + 0.8 * noise(p, 8, 5))[:, None] + V(0.10, 0.004, 0.02) * step(noise(p, 4, 9), 0.5, 0.8)[:, None]); c.look('petal', (0.075, 0.15, 0.05)); c.ball('bud', (0, 0.06, 0), (0.50, 0.36, 0.50)); c.tube('bud', [(0, -0.42, 0), (0, -0.20, 0)], [0.20, 0.32], k=0.10)
    for i in range(8):
        a = i / 8 * 6.283; o = V(np.sin(a), 0, np.cos(a)); D = lambda r, y: tuple(o * r + V(0, y, 0)); wide = (float(o[2]), 0, -float(o[0])); c.tube('bud', [D(0.30, 0.0), D(0.62, -0.06), D(0.98, -0.02), D(1.30, -0.26), D(1.46, -0.62)] if i % 2 else [D(0.30, 0.05), D(0.55, 0.16), D(0.72, 0.52), D(0.84, 0.84), D(1.02, 1.02)], [0.085, 0.070, 0.050, 0.034, 0.012], 2.6, wide, k=0.03); c.tube('bud', [D(0.36, 0.0), D(0.95, 0.02), D(1.28, -0.22)] if i % 2 else [D(0.34, 0.06), D(0.62, 0.22), D(0.80, 0.70)], [0.034, 0.024, 0.010], k=0.02)
    m.save(40)

if __name__ == '__main__':
    for n in sys.argv[1:] or ['stag', 'rose']: globals()[n]()
