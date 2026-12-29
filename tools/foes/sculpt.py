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
    def __init__(s, model, res, tris, k, tau): s.m, s.res, s.tris, s.k, s.tau, s.shapes, s.warps, s.paints = model, res, tris, k, tau, [], [], []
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
        m = L[:, 3].max(); return s.shape(bone, f, L[:, :3].min(0) - m, L[:, :3].max(0) + m, **o)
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
        parts = [b.mesh() for b in s.bodies]; o = np.cumsum([0] + [len(p[0]) for p in parts]); P, N, C, M, W = [np.concatenate([p[i] for p in parts]) for i in range(5)]; F = np.concatenate([p[5] + o[i] for i, p in enumerate(parts)]).astype(np.int64)
        c = P[F].mean(1); lead = W[F].sum(1).argmax(1); seeds = c[rng.choice(len(c), min(pieces, len(c)), replace=False)]; _, bit = kmeans2(np.column_stack([c, lead * 0.12]), np.column_stack([seeds, lead[[np.argmin(((c - q) ** 2).sum(1)) for q in seeds]] * 0.12]), minit='matrix', iter=8)
        key = np.stack([F.ravel(), np.repeat(bit, 3), np.repeat(np.array([np.bincount(t).argmax() for t in M[F]]), 3)], 1); u, inv = np.unique(key, axis=0, return_inverse=True); I = inv.ravel(); P, N, C, W, mat, bit = P[u[:, 0]], N[u[:, 0]], C[u[:, 0]], W[u[:, 0]], u[:, 2], u[:, 1]
        # in the order they are used, which is what graphics cards like
        lo, hi = P.min(0), P.max(0); q = np.round((P - lo) / (hi - lo) * 65535).astype('<u2'); top = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, top, 1); w[w < 0.04 * w[:, :1]] = 0; w = np.round(w / w.sum(1, keepdims=True) * 255).astype(int); w[:, 0] += 255 - w.sum(1)
        big = len(P) > 65535; blocks = [q.tobytes(), np.round(N * 32767).astype('<i2').tobytes(), I.astype('<u4' if big else '<u2').tobytes(), np.round(np.sqrt(np.clip(C, 0, 4) / 4) * 255).astype('u1').tobytes(), top.astype('u1').tobytes(), w.astype('u1').tobytes(), mat.astype('u1').tobytes(), bit.astype('u1').tobytes()]
        head = json.dumps(dict(v=len(P), i=len(I), big=big, lo=[round(float(x), 5) for x in lo], hi=[round(float(x), 5) for x in hi], mats=s.mats, bones=s.names)).encode(); head += b' ' * (-(len(head) + 4) % 4); os.makedirs(OUT, exist_ok=True); data = struct.pack('<I', len(head)) + head
        for b in blocks: data += b + b'\0' * (-len(b) % 4)
        with open(os.path.join(OUT, s.name + '.bin'), 'wb') as f: f.write(data)
        print(f'{s.name}: {len(P)} points, {len(I) // 3} triangles, {len(data) // 1024} KB, height {lo[1]:.2f} to {hi[1]:.2f}')
