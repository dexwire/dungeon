"""Carves the bodies of the enemies: shapes are melted together into one skin, meshed finely, thinned out, and bound to bones. Needs numpy, scipy, scikit-image and fast-simplification.
Lengths are metres in the resting pose. Everything is placed from the bone it belongs to; y is up and +z is ahead."""
import json, os, struct, sys
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.cluster.vq import kmeans2
from skimage.measure import marching_cubes
import fast_simplification

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'foes')
V = lambda *a: np.array(a, np.float32)
rng = np.random.default_rng(5)

def euler(x=0, y=0, z=0):
    cx, sx, cy, sy, cz, sz = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z)
    return (np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])).astype(np.float32)
def spline(pts, n=24):
    """A smooth line through points of any width (extra columns, such as the radius, come along)."""
    P = np.asarray(pts, float); m = len(P)
    if m < 3: return np.array([P[0] + (P[-1] - P[0]) * t for t in np.linspace(0, 1, n)], np.float32)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for t in np.linspace(0, m - 1 - 1e-6, n):
        i = int(t); f = t - i; a, b, c, d = Q[i:i + 4]; out.append(0.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
    return np.array(out, np.float32)
def noise(p, f, seed=0):
    """Smooth 3D noise from 0 to 1."""
    q = p * f + seed * 17.3; i = np.floor(q).astype(np.int64); u = q - i; u = u * u * (3 - 2 * u)
    h = lambda a: (np.sin(a[..., 0] * 127.1 + a[..., 1] * 311.7 + a[..., 2] * 74.7 + seed) * 43758.5453) % 1
    g = 0
    for x in (0, 1):
        for y in (0, 1):
            for z in (0, 1): g = g + h(i + np.array([x, y, z])) * np.where(x, u[..., 0], 1 - u[..., 0]) * np.where(y, u[..., 1], 1 - u[..., 1]) * np.where(z, u[..., 2], 1 - u[..., 2])
    return g.astype(np.float32)
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * 0.25
def step(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

class Body:
    """One skin. k: how softly its shapes run into each other, unless a shape says otherwise."""
    def __init__(s, model, res, tris, k, tau): s.m, s.res, s.tris, s.k, s.tau, s.shapes, s.warps, s.paints, s.copies = model, res, tris, k, tau, [], [], [], [(np.eye(3), np.zeros(3))]
    def shape(s, bone, sdf, lo, hi, col=None, mat=None, k=None, cut=False, bind=None):
        """sdf takes points relative to the bone. lo, hi: a box round the shape, from the same place. bind: another bone that it moves with."""
        o = s.m.at[bone]; s.shapes.append(dict(bone=bind or bone, o=o, sdf=sdf, lo=np.asarray(lo, float) + o, hi=np.asarray(hi, float) + o, col=np.array(col if col is not None else s.col, np.float32), mat=mat or s.mat, k=s.k if k is None else k, cut=cut)); return s
    def look(s, mat, col): s.mat, s.col = mat, col; return s
    def ball(s, bone, at, r, rot=None, **o):
        c = V(*at); r = V(*(r if np.ndim(r) else (r,) * 3)); R = euler(*rot) if rot else None; b = float(r.max())
        def f(p):
            q = p - c; q = q @ R if R is not None else q; a = np.linalg.norm(q / r, axis=-1); g = np.linalg.norm(q / (r * r), axis=-1); return a * (a - 1) / np.maximum(g, 1e-6)
        return s.shape(bone, f, c - b, c + b, **o)
    def limb(s, bone, a, b, ra, rb, flat=1.0, side=None, **o): return s.tube(bone, [a, b], [ra, rb], flat, side, n=2, **o)
    def tube(s, bone, pts, radii, flat=1.0, side=None, n=None, **o):
        """A line with a thickness that changes along it. flat: how thin it is across `side`, compared with the other way."""
        P = np.asarray(pts, float); R = np.asarray(radii, float) if np.ndim(radii) else np.full(len(P), radii); L = spline(np.column_stack([P, R]), n or max(2, 7 * (len(P) - 1))) if n != 2 else np.column_stack([P, R]).astype(np.float32); L[:, 3] = np.maximum(L[:, 3], 1e-4); q = None
        if side is not None: q = V(*side); q = q / np.linalg.norm(q)
        def f(p):
            best = None
            for a, b in zip(L[:-1], L[1:]):
                d = b[:3] - a[:3]; l = float(d @ d) + 1e-9; t = np.clip(((p - a[:3]) @ d) / l, 0, 1); e = p - a[:3] - t[..., None] * d
                if q is not None: w = e @ q; e = e + (w * (1 / flat - 1))[..., None] * q
                r = a[3] + (b[3] - a[3]) * t; g = np.linalg.norm(e, axis=-1) - r; g = g * (flat if q is not None else 1) if False else g; best = g if best is None else np.minimum(best, g)
            return best * (0.75 if q is not None and flat < 0.6 else 1)
        m = L[:, 3].max() * max(1, flat); return s.shape(bone, f, L[:, :3].min(0) - m, L[:, :3].max(0) + m, **o)
    def box(s, bone, at, half, rot=None, r=0.01, **o):
        c = V(*at); h = V(*half) - r; R = euler(*rot) if rot else None; b = float(np.linalg.norm(half))
        def f(p):
            q = p - c; q = np.abs(q @ R if R is not None else q) - h; return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(-1), 0) - r
        return s.shape(bone, f, c - b, c + b, **o)
    def ring(s, bone, at, R, r, rot=None, flat=1.0, **o):
        """Lies level unless turned."""
        c = V(*at); M = euler(*rot) if rot else None
        def f(p):
            q = p - c; q = q @ M if M is not None else q; return np.hypot(np.hypot(q[..., 0], q[..., 2]) - R, q[..., 1] / flat) - r
        b = R + r * max(1, flat); return s.shape(bone, f, c - b, c + b, **o)
    def stand(s, *places): s.copies = [(euler(*r), V(*t)) for r, t in places]; return s      # made once and put up in several places: (turn, move), turned about the root of the model
    def warp(s, fn): s.warps.append(fn); return s      # fn(points in the model, distance) -> distance
    def paint(s, fn): s.paints.append(fn); return s    # fn(points, normals, colours) -> colours
    def mesh(s):
        add = [q for q in s.shapes if not q['cut']]; lo = np.min([q['lo'] for q in add], 0) - 0.05; hi = np.max([q['hi'] for q in add], 0) + 0.05; n = np.ceil((hi - lo) / s.res).astype(int) + 1; D = np.full(n, 1.0, np.float32); ax = [lo[i] + np.arange(n[i]) * s.res for i in range(3)]
        for q in s.shapes:
            pad = max(q['k'], 0.0) + s.res * 5; a = np.maximum(0, np.floor((q['lo'] - pad - lo) / s.res)).astype(int); b = np.minimum(n, np.ceil((q['hi'] + pad - lo) / s.res).astype(int) + 1); sl = tuple(slice(i, j) for i, j in zip(a, b))
            p = np.stack(np.meshgrid(*[ax[i][sl[i]] for i in range(3)], indexing='ij'), -1).astype(np.float32) - q['o'].astype(np.float32); d = q['sdf'](p).astype(np.float32); D[sl] = -smin(-D[sl], d, q['k']) if q['cut'] else smin(D[sl], d, q['k'])
        near = np.abs(D) < 0.09
        if s.warps:
            I = np.argwhere(near); p = (lo + I * s.res).astype(np.float32); d = D[near]
            for w in s.warps: d = w(p, d)
            D[near] = d
        v, f, _, _ = marching_cubes(D, 0.0); 
        if len(f) > s.tris: v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_reduction=1 - s.tris / len(f), agg=5)
        S = gaussian_filter(D, 0.6); G = np.gradient(S); look = lambda F, v: map_coordinates(F, v.T, order=1, mode='nearest'); grad = lambda v: np.stack([look(g, v) for g in G], -1)
        g = grad(v); l = np.linalg.norm(g, axis=1, keepdims=True); v = v - np.clip(look(D, v)[:, None] / np.maximum(l * l, 1e-4), -1, 1) * g; g = grad(v); N = g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-6); hollow = look(gaussian_filter(D, 0.035 / s.res) - D, v) / 0.01      # above zero where it stands out
        P = (lo + v * s.res).astype(np.float32); fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); 
        if (fn * N[f].sum(1)).sum() < 0: f = f[:, ::-1]
        # who each point belongs to
        E = np.stack([q['sdf'](P - q['o'].astype(np.float32)) for q in add], 1); who = E.argmin(1); col = np.array([q['col'] for q in add])[who]; mats = [q['mat'] for q in add]; mat = np.array([s.m.mat(x) for x in mats])[who]; w = np.zeros((len(P), len(s.m.names)))
        for j, q in enumerate(add): b = s.m.names.index(q['bone']); w[:, b] = np.maximum(w[:, b], np.exp(-np.maximum(E[:, j] - E.min(1), 0) / s.tau))
        for q in s.shapes:
            if q['cut']: inside = q['sdf'](P - q['o'].astype(np.float32)) < s.res * 1.2; col = np.where(inside[:, None] & (q['col'].sum() >= 0), q['col'], col); mat = np.where(inside, s.m.mat(q['mat']), mat)
        if s.paints:
            for fn2 in s.paints: col = fn2(P, N, col)
        col = np.clip(col * np.clip(1 + 0.22 * np.clip(hollow, -2.2, 1.2), 0.3, 1.4)[:, None], 0, 4); return P, N.astype(np.float32), col.astype(np.float32), mat, w, f

class Model:
    """tree: the same bones, in the same places, as in the game: { name: (parent, x, y, z) }, parents first."""
    def __init__(s, name, tree):
        s.name, s.tree, s.names, s.at, s.mats, s.bodies = name, tree, list(tree), {}, [], []
        for n, (up, x, y, z) in tree.items(): s.at[n] = np.array([x, y, z], float) + (s.at[up] if up else 0)
    def mat(s, x):
        if x not in s.mats: s.mats.append(x)
        return s.mats.index(x)
    def body(s, res=0.01, tris=6000, k=0.03, tau=0.025): b = Body(s, res, tris, k, tau); s.bodies.append(b); return b
    def save(s, pieces=36):
        made = [(b, b.mesh()) for b in s.bodies]; parts = [((q[0] @ R.T + t).astype(np.float32), (q[1] @ R.T).astype(np.float32), *q[2:]) for b, q in made for R, t in b.copies]; o = np.cumsum([0] + [len(p[0]) for p in parts]); P, N, C, M, W = [np.concatenate([p[i] for p in parts]) for i in range(5)]; F = np.concatenate([p[5] + o[i] for i, p in enumerate(parts)]).astype(np.int64)
        c = P[F].mean(1); lead = W[F].sum(1).argmax(1); seeds = c[rng.choice(len(c), min(pieces, len(c)), replace=False)]; _, bit = kmeans2(np.column_stack([c, lead * 0.12]), np.column_stack([seeds, lead[[np.argmin(((c - q) ** 2).sum(1)) for q in seeds]] * 0.12]), minit='matrix', iter=8)
        key = np.stack([F.ravel(), np.repeat(bit, 3), np.repeat(np.array([np.bincount(t).argmax() for t in M[F]]), 3)], 1); u, inv = np.unique(key, axis=0, return_inverse=True); I = inv.ravel(); P, N, C, W, mat, bit = P[u[:, 0]], N[u[:, 0]], C[u[:, 0]], W[u[:, 0]], u[:, 2], u[:, 1]
        # in the order they are used, which is what graphics cards like
        lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2'); top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); top, w = [np.pad(x, ((0, 0), (0, 4 - x.shape[1]))) for x in (top, w)]; w[w < 0.04 * w[:, :1]] = 0; w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int); w[:, 0] += 255 - w.sum(1)
        big = len(P) > 65535; blocks = [q.tobytes(), np.round(N * 32767).astype('<i2').tobytes(), I.astype('<u4' if big else '<u2').tobytes(), np.round(np.sqrt(np.clip(C, 0, 4) / 4) * 255).astype('u1').tobytes(), top.astype('u1').tobytes(), w.astype('u1').tobytes(), mat.astype('u1').tobytes(), bit.astype('u1').tobytes()]
        head = json.dumps(dict(v=len(P), i=len(I), big=big, lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi], mats=s.mats, bones=s.names)).encode(); head += b' ' * (-(len(head) + 4) % 4); os.makedirs(OUT, exist_ok=True); data = struct.pack('<I', len(head)) + head
        for b in blocks: data += b + b'\0' * (-len(b) % 4)
        with open(os.path.join(OUT, s.name + '.bin'), 'wb') as f: f.write(data)
        print(f'{s.name}: {len(P)} points, {len(I) // 3} triangles, {len(data) // 1024} KB, height {lo[1]:.2f} to {hi[1]:.2f}')


# ---------------------------------------------------------------- parts that more than one of them has
def face(m, bone, at=(0, 0.13, 0.015), s=1.0, look=('marble', (0.8, 0.82, 0.86)), dark=(0.45, 0.48, 0.54), res=0.0042, tris=3000, stern=0.0, closed=0.0, eyes=True, long=1.0):
    """A face with eyes, lids, a nose and lips; about 0.22 high at s = 1. stern: lowers the brows. closed: how far the lids are down. Gives the body, so that hair or a helm can be added to it."""
    b = m.body(res=res, tris=tris, k=0.014 * s, tau=0.02).look(*look); o = V(*at); P = lambda x, y, z: tuple(o + V(x, y * long, z) * s)
    b.ball(bone, P(0, 0.035, -0.020), (0.082 * s, 0.098 * s, 0.100 * s)); b.ball(bone, P(0, -0.040, 0.012), (0.062 * s, 0.085 * s, 0.072 * s), k=0.03 * s); b.ball(bone, P(0, -0.105, 0.052), (0.024 * s, 0.018 * s, 0.022 * s), k=0.03 * s)
    b.tube(bone, [P(-0.056, -0.055, 0.0), P(-0.036, -0.098, 0.036), P(0, -0.112, 0.050), P(0.036, -0.098, 0.036), P(0.056, -0.055, 0.0)], 0.014 * s, k=0.03 * s)
    for q in (-1, 1):
        b.ball(bone, P(q * 0.046, -0.022, 0.052), (0.024 * s, 0.018 * s, 0.024 * s), k=0.022 * s); b.ball(bone, P(q * 0.033, 0.012, 0.092), (0.024 * s, 0.0145 * s, 0.020 * s), cut=True, k=0.012 * s, col=dark)
        if eyes: b.ball(bone, P(q * 0.032, 0.010, 0.0655), 0.0170 * s, k=0.001)
        up = 0.0125 - 0.012 * closed; b.tube(bone, [P(q * 0.012, 0.007 - stern * 0.004, 0.0805), P(q * 0.030, up + 0.010, 0.0850), P(q * 0.047, up + 0.005, 0.0765), P(q * 0.057, 0.003, 0.063)], [0.0022 * s, 0.0040 * s, 0.0036 * s, 0.002 * s], k=0.004 * s)
        if closed > 0: b.ball(bone, P(q * 0.032, 0.016 - 0.008 * closed, 0.067), (0.0180 * s, 0.0165 * s, 0.0178 * s), k=0.002)
        b.tube(bone, [P(q * 0.014, 0.0, 0.0795), P(q * 0.032, -0.0055, 0.0810), P(q * 0.050, 0.001, 0.0710)], [0.002 * s, 0.0032 * s, 0.002 * s], k=0.005 * s)
        b.tube(bone, [P(q * 0.007, 0.028 - stern * 0.012, 0.0880), P(q * 0.030, 0.037, 0.0850), P(q * 0.056, 0.030 + stern * 0.006, 0.0620)], [0.0055 * s, 0.0060 * s, 0.0035 * s], k=0.014 * s)
        b.ball(bone, P(q * 0.0105, -0.038, 0.0905), (0.0075 * s, 0.0062 * s, 0.0085 * s), k=0.008 * s); b.ball(bone, P(q * 0.0058, -0.0435, 0.0965), (0.0032 * s, 0.0026 * s, 0.004 * s), cut=True, k=0.003 * s, col=dark)
        b.tube(bone, [P(0, -0.0625, 0.0900), P(q * 0.007, -0.0600, 0.0905), P(q * 0.024, -0.0655, 0.0745)], [0.0048 * s, 0.0050 * s, 0.0014 * s], k=0.005 * s); b.tube(bone, [P(0, -0.0755, 0.0880), P(q * 0.012, -0.0740, 0.0855), P(q * 0.022, -0.0675, 0.0755)], [0.0068 * s, 0.0055 * s, 0.0014 * s], k=0.006 * s)
        b.tube(bone, [P(q * 0.004, -0.0680, 0.0950), P(q * 0.024, -0.0665, 0.0790)], [0.0014 * s, 0.0010 * s], cut=True, k=0.002 * s, col=dark); b.ball(bone, P(q * 0.028, -0.067, 0.077), 0.0042 * s, cut=True, k=0.008 * s)
    b.tube(bone, [P(0, 0.022, 0.0820), P(0, -0.008, 0.0930), P(0, -0.0320, 0.1040), P(0, -0.0385, 0.1010)], [0.0062 * s, 0.0058 * s, 0.0082 * s, 0.0070 * s], k=0.012 * s); b.tube(bone, [P(0, -0.0455, 0.0920), P(0, -0.0570, 0.0890)], 0.0028 * s, cut=True, k=0.005 * s); return b

def hand(b, bone, at, s, size=1.0, curl=0.35, spread=1.0, turn=None, col=None, mat=None, thumb=True):
    """Hangs down from `at`, palm towards the body; s is 1 for the left. curl: 0 open, 1 a fist."""
    o = V(*at); R = euler(*turn) if turn else np.eye(3, dtype=np.float32); L = dict(col=col, mat=mat); W = lambda x, y, z: tuple(o + R @ (V(x, y, z) * size)); rot = turn
    b.ball(bone, W(0, -0.045, 0.002), tuple(V(0.036, 0.050, 0.0175) * size), rot, k=0.016 * size, **L); b.ball(bone, W(0, -0.078, 0.003), tuple(V(0.036, 0.018, 0.0145) * size), rot, k=0.012 * size, **L)
    for i in range(4):
        x = (i - 1.45) * 0.0185; l = (0.074, 0.086, 0.080, 0.062)[i]; a = 0.0; y = -0.084; z = 0.003; pts = [(x, y, z)]
        for j, q in enumerate((0.42, 0.32, 0.26)): a += curl * (1.25, 1.35, 0.9)[j]; y -= np.cos(a) * l * q; z += np.sin(a) * l * q; pts.append((x * (1 + 0.16 * spread * (j + 1)), y, z))
        b.tube(bone, [W(*p) for p in pts], [0.0092 * size, 0.0086 * size, 0.0078 * size, 0.0062 * size], k=0.007 * size, n=10, **L); [b.ball(bone, W(*p), 0.0094 * size, k=0.006 * size, **L) for p in pts[:3]]
    if thumb: q = -s; b.tube(bone, [W(q * 0.026, -0.028, 0.006), W(q * 0.046, -0.058, 0.016 + 0.010 * curl), W(q * (0.050 - 0.02 * curl), -0.088, 0.024 + 0.016 * curl)], [0.0125 * size, 0.0100 * size, 0.0074 * size], k=0.010 * size, n=8, **L)

def ridge(x, sharp=0.6):
    """Folds of cloth, -1 to 1: broad backs and narrow valleys."""
    return 1 - 2 * np.abs(np.sin(x * 0.5)) ** sharp

def profile(q, pts, closed=False):
    """Distance in a plane from the points (r, y) to a line of points; below 0 inside, if it is closed."""
    P = np.asarray(pts, np.float32); E = np.roll(P, -1, 0) if closed else P[1:]; A = P if closed else P[:-1]; best = None; sign = np.ones(q.shape[:-1], np.float32)
    for a, b in zip(A, E):
        e = b - a; w = q - a; t = np.clip((w @ e) / (e @ e + 1e-12), 0, 1); g = w - t[..., None] * e; d = (g * g).sum(-1); best = d if best is None else np.minimum(best, d)
        if closed: c1, c2, c3 = q[..., 1] >= a[1], q[..., 1] < b[1], e[0] * w[..., 1] > e[1] * w[..., 0]; sign = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -sign, sign)
    return np.sqrt(best) * sign

def frame(p, at, rot, sc=(1, 1, 1)): q = p - V(*at); q = q @ euler(*rot) if rot else q; return q / V(*sc)

def turned(b, bone, pts, at=(0, 0, 0), rot=None, sc=(1, 1, 1), flutes=None, r=0.0, **o):
    """Turned on a lathe: a closed outline of (r, y) round the y axis. flutes: (how many, how deep) grooves."""
    def f(p):
        q = frame(p, at, rot, sc); R = np.hypot(q[..., 0], q[..., 2]); 
        if flutes: a = np.arctan2(q[..., 0], q[..., 2]); R = R + flutes[1] * np.abs(np.sin(a * flutes[0] / 2)) ** 1.5
        return (profile(np.stack([R, q[..., 1]], -1), pts, True) - r) * min(sc)
    m = max(max(abs(x) for x in P) for P in pts) * max(sc) * 1.05 + r; w = m if rot else max(P[0] for P in pts) * max(sc) * 1.05 + r; ys = [P[1] * sc[1] for P in pts]; lo, hi = (V(-w, -w, -w), V(w, w, w)) if rot else (V(-w, min(ys) - r, -w), V(w, max(ys) + r, w)); return b.shape(bone, f, V(*at) + lo, V(*at) + hi, **o)

def shell(b, bone, pts, t, mid=0.0, half=9.0, at=(0, 0, 0), rot=None, sc=(1, 1, 1), roll=0.0, trim=None, **o):
    """A plate that has been beaten round: an open outline (r, y), so thick, from mid - half to mid + half round the y axis. roll: how much thicker its edges are."""
    def f(p, only=False):
        q = frame(p, at, rot, sc); R = np.hypot(q[..., 0], q[..., 2]); a = np.arctan2(q[..., 0], q[..., 2]) - mid; a = np.abs(np.arctan2(np.sin(a), np.cos(a))); Q = np.stack([R, q[..., 1]], -1); d = profile(Q, pts); side = (a - half) * R; k = min(sc); body = np.maximum(d - t, side)
        ends = np.minimum(np.hypot(R - pts[0][0], q[..., 1] - pts[0][1]), np.hypot(R - pts[-1][0], q[..., 1] - pts[-1][1])); e = np.maximum(ends - t - roll, side - roll); e = np.minimum(e, np.hypot(d, side) - t - roll) if half < 3.2 else e
        return (e if only else body) * k
    m = max(max(abs(x) for x in P) for P in pts) * max(sc) * 1.02 + 2 * (t + roll); L, H = V(*at) - m, V(*at) + m; b.shape(bone, f, L, H, **o)
    if roll: b.shape(bone, lambda p: f(p, True), L, H, **{**o, **(trim or {})})
    return b

def dome(b, bone, at, r, rot=None, t=0.01, cut=0.0, roll=0.0, trim=None, **o):
    """Part of the shell of an egg, open below the height `cut` (1 is its top)."""
    f = lambda p: (lambda q: np.maximum(np.abs(np.linalg.norm(q, axis=-1) - 1) * min(r) - t, (cut - q[..., 1]) * r[1]))(frame(p, at, rot, r)); m = max(r) + t + roll; b.shape(bone, f, V(*at) - m, V(*at) + m, **o)
    if roll: s = float(np.sqrt(max(0, 1 - cut * cut))); b.shape(bone, lambda p: (lambda q: np.hypot((np.hypot(q[..., 0], q[..., 2]) - s) * min(r[0], r[2]), (q[..., 1] - cut) * r[1]) - t - roll)(frame(p, at, rot, r)), V(*at) - m, V(*at) + m, **{**o, **(trim or {})})
    return b

def prism(b, bone, at, n, R, half, axis=1, bevel=0.02, taper=0.0, turn=0.0, **o):
    """An n-sided block along an axis; R is the distance to its sides."""
    def f(p):
        q = p - V(*at); y = q[..., axis]; u, v = [q[..., i] for i in range(3) if i != axis]; a = np.arctan2(u, v) + turn; s = 6.28318 / n; a = np.abs((a + s / 2) % s - s / 2); d = np.hypot(u, v) * np.cos(a) - R - taper * y; e = np.abs(y) - half; return np.minimum(np.maximum(d + bevel, e + bevel), 0) + np.hypot(np.maximum(d + bevel, 0), np.maximum(e + bevel, 0)) - bevel
    m = (R + abs(taper) * half) / np.cos(3.14159 / n) + 0.01; L = [m] * 3; L[axis] = half + 0.01; return b.shape(bone, f, V(*at) - V(*L), V(*at) + V(*L), **o)
