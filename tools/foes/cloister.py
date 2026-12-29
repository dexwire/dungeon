"""The figures off the fountains in the Drowned Cloister, and the Moon Heron. Marble, both."""
from sculpt import *
STONE, SHADE, MOSS = (0.80, 0.82, 0.86), (0.62, 0.66, 0.72), (0.13, 0.21, 0.13)

def weathered(wet=0.0):
    """Moss that has climbed from the hem, and runs of green and grey where water has gone down for a hundred years."""
    def f(p, n, c):
        up = p[:, 1] + 0.28 * noise(p, 5, 3) + 0.10 * noise(p, 19, 4); moss = (1 - step(up, 0.18, 0.62)) * (0.55 + 0.45 * step(noise(p, 26, 5), 0.3, 0.6)); run = step(noise(p * V(1, 0.10, 1), 17, 6), 0.55, 0.80) * 0.45 * step(-n[:, 1], -0.5, 0.4)
        c = c * (1 - run[:, None] * V(0.55, 0.40, 0.50)); return c * (1 - moss[:, None]) + V(*MOSS) * (0.7 + 0.6 * noise(p, 40, 7))[:, None] * moss[:, None]
    return f

def naiad():
    A, F = 0.33, 0.31; tree = {'hips': (None, 0, 0.99, 0), 'chest': ('hips', 0, 0.30, 0), 'head': ('chest', 0, 0.38, 0.01), 'armL': ('chest', 0.205, 0.23, 0), 'foreL': ('armL', 0, -A, 0), 'armR': ('chest', -0.205, 0.23, 0), 'foreR': ('armR', 0, -A, 0)}
    m = Model('naiad', tree)
    # the skirt clings to the legs, one knee forward, and breaks into deep folds that gather at the hem
    b = m.body(res=0.0085, tris=4600, k=0.05).look('marble', STONE).paint(weathered())
    P = spline([(-0.985, 0.47), (-0.90, 0.43), (-0.70, 0.355), (-0.45, 0.285), (-0.20, 0.218), (0.0, 0.152), (0.10, 0.122), (0.16, 0.112)], 40)
    def skirt(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; r = np.hypot(x, z * 1.10); a = np.arctan2(x, z); low = np.clip(-y / 0.95, 0, 1); R = np.interp(y, P[:, 0], P[:, 1]); a2 = a + 0.35 * low * np.sin(a * 2 + 0.6) + 0.10 * np.sin(y * 7 + a * 3); fold = 0.075 * low ** 0.7 * ridge(a2 * 13, 0.7) + 0.030 * low * ridge(a2 * 29 + 1, 0.8) + 0.05 * low * np.sin(a * 4 + 1.2)
        return np.maximum((r - R - fold) * 0.55, np.maximum(-1.0 + 0.02 * np.sin(a2 * 13) - y, y - 0.15))
    b.shape('hips', skirt, (-0.62, -1.02, -0.62), (0.62, 0.17, 0.62)); b.tube('hips', [(0.10, 0.0, 0.03), (0.125, -0.24, 0.155), (0.12, -0.42, 0.21), (0.12, -0.70, 0.16), (0.12, -0.90, 0.20)], [0.10, 0.098, 0.088, 0.062, 0.05], k=0.09); b.tube('hips', [(-0.10, 0.0, 0.0), (-0.12, -0.40, 0.09), (-0.12, -0.75, 0.05)], [0.11, 0.10, 0.07], k=0.09); b.ball('hips', (0, -0.05, -0.05), (0.19, 0.13, 0.15), k=0.08)
    for q in (-1, 1): b.tube('hips', [(q * 0.12, -0.93, 0.36), (q * 0.13, -0.965, 0.44), (q * 0.13, -0.975, 0.50)], [0.045, 0.040, 0.026], k=0.02)
    b.ring('hips', (0, 0.075, 0), 0.136, 0.017, (0.05, 0, 0.06), 1.5, k=0.008, col=SHADE); b.ring('hips', (0, 0.040, 0), 0.150, 0.013, (0.05, 0, 0.10), k=0.008, col=SHADE)
    for i, x in enumerate((0.055, 0.095)): b.tube('hips', [(x, 0.04, 0.165), (x + 0.02, -0.16, 0.262), (x + 0.012, -0.36, 0.335), (x + 0.04, -0.55, 0.350)], [0.020, 0.016, 0.021, 0.028], 0.45, (0.2, 0.3, 1), k=0.010, col=SHADE)
    # a slender trunk under wet cloth: folds fan out from the shoulder where it is pinned
    t = m.body(res=0.0066, tris=4000, k=0.045).look('marble', STONE).paint(weathered()); C = 'chest'
    t.tube(C, [(0, -0.27, 0), (0, -0.14, 0.005), (0, 0.02, 0.0), (0, 0.16, -0.005)], [0.128, 0.112, 0.135, 0.125], n=9); [t.ball(C, (q * 0.075, 0.05, 0), (0.085, 0.16, 0.095)) for q in (-1, 1)]; [t.ball(C, (q * 0.078, 0.108, 0.090), (0.068, 0.070, 0.060), k=0.035) for q in (-1, 1)]; [t.ball(C, (q * 0.180, 0.228, -0.002), (0.056, 0.052, 0.054), k=0.05) for q in (-1, 1)]
    t.ball(C, (0, 0.215, -0.02), (0.17, 0.065, 0.075)); t.tube(C, [(0, 0.22, -0.01), (0, 0.33, 0.0), (0, 0.41, 0.012)], [0.066, 0.046, 0.050], k=0.05); [t.tube(C, [(q * 0.018, 0.262, 0.062), (q * 0.09, 0.282, 0.052), (q * 0.17, 0.272, 0.012)], [0.010, 0.0115, 0.010], k=0.018) for q in (-1, 1)]; [t.tube(C, [(q * 0.014, 0.262, 0.060), (q * 0.040, 0.375, 0.028)], [0.009, 0.012], k=0.018) for q in (-1, 1)]
    pin = V(-0.155, 0.255, 0.05) + V(*[0, 1.29, 0])
    def drape(p, d):
        q = p - pin; a = np.arctan2(q[:, 0], -q[:, 1]); l = np.linalg.norm(q[:, :2], axis=1); on = step(q[:, 0] * 0.55 - q[:, 1], 0.0, 0.05) * step(-(p[:, 1] - 1.545), 0, 0.03) * step(p[:, 1], 1.0, 1.06); f = ridge(a * 30 + 2.2 * np.sin(l * 9), 0.7) * 0.0085 + ridge(a * 61 + 1, 0.8) * 0.0030; f = np.where(p[:, 2] < -0.02, ridge(p[:, 0] * 95 + p[:, 1] * 12, 0.7) * 0.007, f); return d - on * (0.007 + f * np.clip(l * 5, 0.25, 1))
    t.warp(drape); t.tube(C, [(-0.175, 0.285, -0.05), (-0.165, 0.292, 0.03), (-0.11, 0.215, 0.095), (0.00, 0.075, 0.155), (0.10, -0.06, 0.130), (0.135, -0.17, 0.06)], [0.020, 0.024, 0.017, 0.016, 0.020, 0.022], k=0.012); t.ball(C, (-0.152, 0.268, 0.062), (0.026, 0.026, 0.014), k=0.004, col=SHADE); t.ring(C, (-0.152, 0.268, 0.068), 0.017, 0.004, (1.571, 0, 0), k=0.002, col=SHADE)
    # a mantle that hangs from both shoulders down her back
    k = m.body(res=0.0095, tris=2300, k=0.02).look('marble', SHADE).paint(weathered())
    def mantle(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; low = np.clip((0.25 - y) / 1.2, 0, 1); a = np.arctan2(x, -z); r = np.hypot(x, z); R = 0.155 + 0.29 * low + (0.030 * low + 0.006) * ridge(a * 17 + 1.5 * np.sin(y * 4), 0.7) + 0.02 * low * np.sin(a * 5 + y * 5); wide = np.abs(a) - (1.45 - 0.35 * low); return np.maximum(np.maximum(np.abs(r - R) - 0.011, wide * r) * 0.6, np.maximum(y - 0.27, -0.98 + 0.05 * np.sin(a * 4) - y))
    k.shape(C, mantle, (-0.55, -1.05, -0.55), (0.55, 0.30, 0.2))
    # her face, eyes nearly shut, in a wet veil
    h = face(m, 'head', look=('marble', STONE), dark=(0.40, 0.44, 0.50), closed=0.45, tris=4900, res=0.0046); H = 'head'
    def veil(p):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]; top = np.linalg.norm((p - V(0, 0.150, -0.018)) / V(0.112, 0.122, 0.130), axis=-1); a = np.arctan2(x, -z); low = np.clip((0.12 - y) / 0.34, 0, 1); r = np.hypot(x, z + 0.012); fold = 0.011 * (0.25 + low) * ridge(a * 15 + 1.3 * np.sin(y * 11), 0.7)
        dome = (top - 1) * 0.115 + 0.0; fall = r - (0.112 + 0.055 * low + fold); d = np.where(y > 0.12, dome - fold * 0.5, fall * 0.8); shell = np.abs(d) - 0.0075; open_ = np.minimum(z - (0.028 + 0.06 * np.clip(y - 0.16, 0, 1)), 0.268 - y - 0.35 * np.abs(x)); return np.maximum(np.maximum(shell, open_), -0.235 + 0.03 * np.sin(a * 6) - y)
    h.shape(H, veil, (-0.2, -0.27, -0.2), (0.2, 0.29, 0.16), k=0.004); 
    for i in range(9): x = (i - 4) * 0.022; h.tube(H, [(x * 0.5, 0.262 - 0.012 * abs(i - 4) * 0.4, 0.045), (x * 1.05, 0.228 - abs(x) * 0.25, 0.092 - x * x * 3), (x * 1.35 + 0.006 * (-1) ** i, 0.185 - abs(x) * 0.7, 0.092 - x * x * 5.5)], [0.012, 0.012, 0.005], k=0.006, col=SHADE)
    h.tube(H, [(np.sin(a) * 0.112, 0.222 - 0.02 * np.cos(a), -0.015 + np.cos(a) * 0.118) for a in np.linspace(-1.45, 1.45, 11)], 0.0055, k=0.002, col=SHADE); h.paint(lambda p, n, c: c * (1 - 0.35 * (step(noise(p * V(1, 0.12, 1), 24, 6), 0.52, 0.75) * step(-n[:, 1], -0.6, 0.3))[:, None]))
    for s, S in ((1, 'L'), (-1, 'R')):
        a = m.body(res=0.0056, tris=1900, k=0.02, tau=0.03).look('marble', STONE); U, L = f'arm{S}', f'fore{S}'; a.tube(U, [(0, 0.015, 0), (s * 0.006, -0.10, 0.004), (0, -0.22, 0), (0, -A, 0)], [0.047, 0.048, 0.041, 0.038], k=0.03); a.tube(L, [(0, 0, 0), (s * 0.004, -0.075, 0), (0, -0.20, 0), (0, -F + 0.02, 0)], [0.038, 0.042, 0.030, 0.023], k=0.025); hand(a, L, (0, -F + 0.035, 0), s, 0.92, 0.42)
        def sleeve(p, s=s): r = np.hypot(p[..., 0], p[..., 2]); q = np.arctan2(p[..., 0], p[..., 2]); low = np.clip((0.04 - p[..., 1]) / 0.27, 0, 1); return np.maximum(np.abs(r - (0.054 + 0.050 * low + 0.010 * low * ridge(q * 9 + p[..., 1] * 14, 0.7))) - 0.0065, np.maximum(p[..., 1] - 0.03, -0.225 + 0.02 * np.sin(q * 3) - p[..., 1])) * 0.8
        a.shape(U, sleeve, (-0.14, -0.26, -0.14), (0.14, 0.05, 0.14), k=0.006, col=SHADE); a.ring(L, (0, -0.205, 0), 0.034, 0.0065, k=0.003, col=SHADE); a.ring(L, (0, -0.225, 0), 0.031, 0.0045, k=0.003, col=SHADE)
    m.save(44)

def heron():
    N, SEG, HIP = 6, 0.50, 2.28; tree = {'hips': (None, 0, HIP, 0), 'chest': ('hips', 0, 0, 0)}
    for i in range(N): tree[f'neck{i}'] = (f'neck{i - 1}', 0, SEG, 0) if i else ('chest', 0, 0.14, 0.72)
    tree |= {'head': (f'neck{N - 1}', 0, SEG, 0), 'jaw': ('head', 0, 0, 0.05), 'tail0': ('hips', 0, 0.04, -0.86)}
    W = dict(hum=1.25, fore=1.75, hand=0.95)
    for s, S in ((1, 'L'), (-1, 'R')): tree |= {f'hum{S}': ('chest', s * 0.32, 0.26, 0.34), f'fore{S}': (f'hum{S}', s * W['hum'], 0, 0), f'hand{S}': (f'fore{S}', s * W['fore'], 0, 0), f'thigh{S}': ('hips', s * 0.17, -0.26, -0.22), f'shin{S}': (f'thigh{S}', 0, -0.60, 0), f'foot{S}': (f'shin{S}', 0, -1.18, 0)}
    m = Model('heron', tree); GOLD, HORN, DARK = (0.85, 0.58, 0.20), (0.75, 0.55, 0.26), (0.17, 0.20, 0.28)
    stain = lambda p, n, c: c * (1 - 0.40 * (step(noise(p * V(1, 0.3, 1), 6, 6), 0.52, 0.78) * step(-n[:, 1], -0.7, 0.2))[:, None])
    b = m.body(res=0.016, tris=9000, k=0.12, tau=0.10).look('feather', STONE).paint(stain); C = 'chest'
    b.ball(C, (0, -0.02, 0.16), (0.40, 0.46, 0.62)); b.ball(C, (0, -0.16, 0.42), (0.27, 0.32, 0.36)); b.ball('hips', (0, -0.02, -0.45), (0.32, 0.34, 0.60)); b.ball('tail0', (0, 0, 0.02), (0.17, 0.12, 0.30)); b.tube(C, [(0, -0.40, 0.55), (0, -0.49, 0.15), (0, -0.38, -0.25)], [0.06, 0.05, 0.03], k=0.10)
    for q in (-1, 1): b.ball(C, (q * 0.25, 0.20, 0.32), (0.17, 0.20, 0.26)); b.tube(C, [(q * 0.10, 0.30, 0.62), (q * 0.27, 0.26, 0.42), (q * 0.22, 0.30, 0.02), (q * 0.08, 0.28, -0.35)], [0.08, 0.10, 0.08, 0.04], k=0.10); b.ball('hips', (q * 0.17, -0.18, -0.24), (0.15, 0.24, 0.22))
    # the neck: long muscles that wind round it, a windpipe that shows in front
    for i in range(N):
        r0, r1 = 0.205 - 0.018 * i, 0.187 - 0.018 * i; a, c = (r0 * (1.25 if i == 0 else 1), r1); b.limb(f'neck{i}', (0, 0, 0), (0, SEG, 0), a, c, k=0.05)
        for j in range(3): q = j * 2.094 + i * 0.75; b.tube(f'neck{i}', [(np.sin(q + t * 0.75) * r0 * 0.85, t * SEG, np.cos(q + t * 0.75) * r0 * 0.85) for t in (0, 0.5, 1)], [0.045, 0.050, 0.045], k=0.05)
        for j in range(3): b.ring(f'neck{i}', (0, (j + 0.5) * SEG / 3, 0.030), r1 * 0.90, 0.020, k=0.04)
    # feathers cut in relief into the marble, and seams where she was once mended with gold
    def carve(p, d):
        body = step(-(p[:, 2] - 1.0), 0, 0.2); a = np.arctan2(p[:, 0], p[:, 1] - 2.26); u = a * 7; v = p[:, 2] * 7.5; row = np.floor(v); f = v - row; x = u + (row % 2) * 0.5; x = x - np.floor(x) - 0.5; w = 0.5 * np.sqrt(np.clip(1 - np.clip((0.55 - f) / 0.55, 0, 1) ** 2, 0, 1)); h = np.where(np.abs(x) < w, 0.008 * (1 - f) + 0.003 * np.exp(-(x / 0.05) ** 2), 0); neck = step(p[:, 1], 2.5, 2.7) * step(p[:, 2], 0.3, 0.5); a2 = np.arctan2(p[:, 0], p[:, 2] - 0.72); v2 = -p[:, 1] * 9; row2 = np.floor(v2); f2 = v2 - row2; x2 = a2 * 1.6 + (row2 % 2) * 0.5; x2 = x2 - np.floor(x2) - 0.5; w2 = 0.5 * np.sqrt(np.clip(1 - np.clip((f2 - 0.45) / 0.55, 0, 1) ** 2, 0, 1)); h2 = np.where(np.abs(x2) < w2, 0.005 * f2 + 0.002 * np.exp(-(x2 / 0.05) ** 2), 0)
        return d - np.where(neck > 0.5, h2, h * body)
    b.warp(carve)
    # a dagger of a head: a brow over each eye, nostrils, and a ridge down the bill
    h = m.body(res=0.0085, tris=5200, k=0.045, tau=0.03).look('marble', STONE).paint(stain); H = 'head'
    h.ball(H, (0, 0.055, 0.0), (0.118, 0.128, 0.225)); h.ball(H, (0, 0.04, 0.17), (0.085, 0.085, 0.16)); h.limb(H, (0, 0.03, -0.05), (0, -0.05, -0.16), 0.10, 0.095, k=0.06)
    for q in (-1, 1): h.tube(H, [(q * 0.045, 0.125, 0.29), (q * 0.088, 0.142, 0.16), (q * 0.095, 0.135, 0.02), (q * 0.06, 0.12, -0.14)], [0.014, 0.024, 0.026, 0.012], k=0.02); h.ball(H, (q * 0.115, 0.078, 0.120), (0.035, 0.040, 0.050), cut=True, k=0.018, col=DARK); h.tube(H, [(q * 0.09, 0.02, 0.24), (q * 0.105, 0.015, 0.08), (q * 0.085, 0.0, -0.08)], [0.014, 0.022, 0.012], k=0.025); h.tube(H, [(q * 0.040, 0.085, 0.34), (q * 0.030, 0.085, 0.52)], [0.012, 0.004], cut=True, k=0.01, col=(0.10, 0.07, 0.03), mat='horn')
    h.look('horn', HORN); h.tube(H, [(0, 0.062, 0.20), (0, 0.060, 0.55), (0, 0.055, 1.10), (0, 0.050, 1.70)], [0.074, 0.058, 0.036, 0.004], 0.72, (1, 0, 0), k=0.02); h.tube(H, [(0, 0.115, 0.22), (0, 0.108, 0.60), (0, 0.082, 1.15), (0, 0.054, 1.66)], [0.020, 0.014, 0.010, 0.003], k=0.02)
    j = m.body(res=0.0085, tris=1300, k=0.03, tau=0.03).look('horn', (0.62, 0.42, 0.20)); j.tube('jaw', [(0, -0.018, 0.02), (0, -0.032, 0.40), (0, -0.018, 0.95), (0, 0.0, 1.50)], [0.062, 0.046, 0.028, 0.004], 0.70, (1, 0, 0)); j.ball('jaw', (0, -0.03, 0.02), (0.075, 0.045, 0.13), col=STONE, mat='marble'); j.ball('jaw', (0, 0.02, 0.35), (0.030, 0.018, 0.38), cut=True, k=0.012, col=(0.18, 0.04, 0.05))
    for s, S in ((1, 'L'), (-1, 'R')):
        w = m.body(res=0.013, tris=2600, k=0.06, tau=0.07).look('feather', STONE).paint(stain); w.tube(f'hum{S}', [(-s * 0.05, 0, 0), (s * 0.35, 0.02, 0.02), (s * 0.85, 0.01, 0.0), (s * W['hum'], 0, 0)], [0.17, 0.155, 0.105, 0.11], 0.72, (0, 1, 0)); w.tube(f'hum{S}', [(s * 0.10, 0.05, 0.10), (s * 0.60, 0.05, 0.09), (s * 1.18, 0.0, 0.05)], [0.05, 0.065, 0.03], k=0.05)
        w.tube(f'fore{S}', [(0, 0, 0), (s * 0.35, 0.01, 0.01), (s * 1.1, 0, 0), (s * W['fore'], 0, 0)], [0.12, 0.115, 0.075, 0.085], 0.75, (0, 1, 0)); w.tube(f'fore{S}', [(s * 0.02, 0.04, 0.06), (s * 0.5, 0.05, 0.075), (s * 1.6, 0.01, 0.03)], [0.035, 0.05, 0.02], k=0.04); w.tube(f'hand{S}', [(0, 0, 0), (s * 0.45, 0, 0), (s * W['hand'], -0.01, -0.03)], [0.088, 0.062, 0.02], 0.75, (0, 1, 0)); w.tube(f'hand{S}', [(s * 0.02, 0.01, 0.07), (s * 0.16, 0.0, 0.16), (s * 0.30, -0.01, 0.17)], [0.04, 0.03, 0.012], k=0.03)
        for n, r in ((f'fore{S}', 0.118), (f'hand{S}', 0.090)): w.ring(n, (0, 0, 0), r, 0.020, (0, 0, 1.571), k=0.006, col=GOLD, mat='gilt')
        l = m.body(res=0.0095, tris=3000, k=0.03, tau=0.04).look('marble', STONE).paint(stain); l.tube(f'thigh{S}', [(0, 0.06, 0), (0, -0.12, 0.02), (0, -0.38, 0.01), (0, -0.60, 0)], [0.155, 0.150, 0.082, 0.052], k=0.05); l.look('horn', DARK); l.ball(f'shin{S}', (0, 0, 0), (0.058, 0.066, 0.064)); l.tube(f'shin{S}', [(0, 0, 0), (0, -0.30, 0.004), (0, -0.85, 0), (0, -1.17, 0)], [0.044, 0.032, 0.030, 0.044], k=0.02)
        for a, r in ((0, 0.52), (0.55, 0.44), (-0.55, 0.44), (np.pi, 0.34)):
            Q = [(np.sin(a) * r * t, y, np.cos(a) * r * t) for t, y in ((0, 0.01), (0.35, 0.050), (0.70, 0.012), (1, -0.012))]; l.tube(f'foot{S}', Q, [0.036, 0.028, 0.024, 0.017], k=0.02); [l.ball(f'foot{S}', q, 0.030, k=0.012) for q in Q[1:3]]; l.tube(f'foot{S}', [Q[3], (np.sin(a) * (r + 0.07), -0.012, np.cos(a) * (r + 0.07)), (np.sin(a) * (r + 0.12), -0.045, np.cos(a) * (r + 0.12))], [0.017, 0.013, 0.002], k=0.006, col=GOLD)
        l.warp(lambda p, d: d + 0.004 * np.where(p[:, 1] < 1.35, np.abs(np.sin(p[:, 1] * 62)) ** 6, 0))
    m.save(60)

if __name__ == '__main__':
    for n in sys.argv[1:] or ['naiad', 'heron']: globals()[n]()
