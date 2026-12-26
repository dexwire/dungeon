"""Geometry helpers for the owl build. Blender axes: Z up, character faces -Y, his left is +X."""
import numpy as np

TAU = np.pi * 2
V = lambda *a: np.array(a, float)


def norm(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def frame(x, z):
    """Right-handed matrix with columns x, y, z; x kept exactly, z orthogonalised."""
    x = norm(x)
    z = np.asarray(z, float)
    z = norm(z - (z * x).sum(-1, keepdims=True) * x)
    return np.stack([x, np.cross(z, x), z], -1)


def rot(axis, ang):
    a = norm(axis)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(ang) * K + (1 - np.cos(ang)) * K @ K


# ---------------------------------------------------------------- noise
_perm = np.random.RandomState(7).permutation(256)
_perm = np.concatenate([_perm, _perm, _perm])
_grad = norm(np.random.RandomState(3).normal(size=(256, 3)))


def noise(p, f=1.0, seed=0):
    """Gradient noise, roughly -1..1."""
    p = np.asarray(p, float) * f + seed * 17.13
    i = np.floor(p).astype(int)
    r = p - i
    i &= 255
    u = r * r * r * (r * (r * 6 - 15) + 10)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = _perm[_perm[_perm[(i[..., 0] + dx) & 255] + ((i[..., 1] + dy) & 255)] + ((i[..., 2] + dz) & 255)]
                g = _grad[h]
                d = r - np.array([dx, dy, dz])
                w = ((u[..., 0] if dx else 1 - u[..., 0]) * (u[..., 1] if dy else 1 - u[..., 1])
                     * (u[..., 2] if dz else 1 - u[..., 2]))
                out = out + w * (g * d).sum(-1)
    return out * 1.7


def fbm(p, f=1.0, octaves=4, seed=0):
    return sum(noise(p, f * 2 ** o, seed + o) * 0.5 ** o for o in range(octaves))


# ---------------------------------------------------------------- splines
def catmull(pts, n):
    pts = np.asarray(pts, float)
    P = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    k = len(pts) - 1
    t = np.linspace(0, k, n)
    i = np.minimum(t.astype(int), k - 1)
    f = (t - i)[:, None]
    a, b, c, d = P[i], P[i + 1], P[i + 2], P[i + 3]
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def tangents(c, closed=False):
    if closed:
        return norm(np.roll(c, -1, 0) - np.roll(c, 1, 0))
    return norm(np.gradient(c, axis=0))


# ---------------------------------------------------------------- mesh parts
class Part:
    """verts, polygon list, uv per vertex (or None), attributes, weights."""

    def __init__(s, v, f, mat, col, uv=None, aux=None, weights=None):
        s.v = np.asarray(v, float)
        s.f = f
        n = len(s.v)
        s.mat = mat
        s.col = np.broadcast_to(np.asarray(col, float), (n, 3)).copy()
        s.uv = uv
        s.aux = np.zeros((n, 3)) if aux is None else np.broadcast_to(np.asarray(aux, float), (n, 3)).copy()
        s.w = {} if weights is None else weights

    def xf(s, R=None, t=None):
        if R is not None:
            s.v = s.v @ np.asarray(R).T
        if t is not None:
            s.v = s.v + t
        return s

    def bone(s, name):
        s.w = {name: np.ones(len(s.v))}
        return s


def grid_faces(n, m, closed_m=False, off=0, flip=False):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if closed_m else m - 1), indexing='ij')
    i, j = i.ravel(), j.ravel()
    k = (j + 1) % m
    q = np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], -1) + off
    return q[:, ::-1] if flip else q


def loft(P, mat, col, caps=True, aux=None):
    """Closed tube through rings P[n,m,3], fan-capped."""
    n, m, _ = P.shape
    v = P.reshape(-1, 3)
    f = [list(q) for q in grid_faces(n, m, True)]
    col = np.asarray(col, float)
    if col.ndim == 3:
        col = col.reshape(-1, 3)
    if aux is not None and np.ndim(aux) == 3:
        aux = np.asarray(aux).reshape(-1, 3)
    if caps:
        f.append(list(range(m))[::-1])
        f.append([(n - 1) * m + j for j in range(m)])
    return Part(v, f, mat, col, aux=aux)


def grid_normals(P, closed_m=False):
    du = np.gradient(P, axis=0)
    dv = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) if closed_m else np.gradient(P, axis=1)
    return norm(np.cross(du, dv))


def shell(P, thick, mat, col, out_from, closed_m=False, aux=None, inner_col=None):
    """Thick sheet: outer surface P plus an inner copy, stitched along its borders."""
    n, m, _ = P.shape
    N = grid_normals(P, closed_m)
    if ((P - out_from) * N).sum() < 0:
        N = -N
    v = np.concatenate([P.reshape(-1, 3), (P - N * thick).reshape(-1, 3)])
    k = n * m
    f = [list(q) for q in grid_faces(n, m, closed_m)] + [list(q) for q in grid_faces(n, m, closed_m, k, True)]
    g = np.arange(k).reshape(n, m)
    edges = []
    if closed_m:
        edges += [(g[0], np.roll(g[0], -1)), (np.roll(g[-1], -1), g[-1])]
    else:
        edges += [(g[0, :-1], g[0, 1:]), (g[-1, 1:], g[-1, :-1]), (g[1:, 0], g[:-1, 0]), (g[:-1, -1], g[1:, -1])]
    for a, b in edges:
        f += [[int(y), int(x), int(x) + k, int(y) + k] for x, y in zip(a, b)]
    col = np.broadcast_to(np.asarray(col, float).reshape((n, m, 3) if np.size(col) > 3 else 3), (n, m, 3)).reshape(-1, 3)
    ic = col * 0.55 if inner_col is None else np.broadcast_to(inner_col, col.shape)
    if aux is None:
        aux = np.zeros((n, m, 3))
        aux[..., 1] = np.linspace(0, 1, n)[:, None]
        aux[..., 2] = np.linspace(0, 1, m)[None]
        aux[[0, -1], :, 0] = 1
        if not closed_m:
            aux[:, [0, -1], 0] = 1
    aux = np.asarray(aux).reshape(-1, 3)
    return Part(v, f, mat, np.concatenate([col, ic]), aux=np.concatenate([aux, aux]))


def tube(c, r, mat, col, m=8, closed=False, squash=1.0, up=(0.13, 0.2, 1), taper=False):
    c = np.asarray(c, float)
    n = len(c)
    r = np.broadcast_to(np.asarray(r, float), (n,))
    T = tangents(c, closed)
    F = frame(T, np.broadcast_to(np.asarray(up, float), T.shape))
    a = np.arange(m) / m * TAU
    P = c[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * F[:, None, :, 1]
                                         + squash * np.sin(a)[None, :, None] * F[:, None, :, 2])
    if closed:
        f = [list(q) for q in grid_faces(n, m, True)]
        f += [[(n - 1) * m + j, (n - 1) * m + (j + 1) % m, (j + 1) % m, j] for j in range(m)]
        return Part(P.reshape(-1, 3), f, mat, col)
    return loft(P, mat, col)


def leaf_width(t, belly=0.42, base=0.45, tip=1.0):
    """Leaf outline half width, 1 at the belly, pointed at t=1."""
    t = np.asarray(t, float)
    a = base + (1 - base) * np.sin(np.clip(t / belly, 0, 1) * np.pi / 2)
    b = np.cos(np.clip((t - belly) / (1 - belly), 0, 1) * np.pi / 2) ** tip
    return np.where(t < belly, a, b)


def plate(origin, d, n, L, W, col_a, col_b, mat='plate', thick=0.005, curl=0.15, camber=0.25, ridge=0.12,
          nl=9, nw=7, jag=0.0, seed=0, belly=0.42, base=0.5, tip=1.0, hook=0.0):
    """One solid curved leaf or feather shaped plate. d = direction of the tip, n = outward normal."""
    rs = np.random.RandomState(seed)
    t = np.linspace(0, 1, nl) ** 0.9
    s = np.linspace(-1, 1, nw)
    w = np.maximum(leaf_width(t, belly, base, tip), 0.015) * W * 0.5
    T, S = np.meshgrid(t, s, indexing='ij')
    ww = w[:, None] * np.ones_like(S)
    if jag:
        ww = ww * (1 + jag * rs.uniform(-1, 0.25, S.shape) * (np.abs(S) > 0.99) * (T > 0.15))
    x = T * L
    y = S * ww + hook * L * T ** 2
    z = curl * L * (T ** 2) - camber * W * 0.5 * (S * ww / (W * 0.5)) ** 2 + ridge * W * 0.5 * (1 - np.abs(S)) * np.sin(np.pi * np.clip(T * 0.9 + 0.1, 0, 1))
    P = np.stack([x, y, z], -1)
    F = frame(d, n)
    P = P @ F.T + origin
    k = smooth(0.25, 1.0, T + rs.uniform(-0.12, 0.12))[..., None]
    col = (np.asarray(col_a) * (1 - k) + np.asarray(col_b) * k) * rs.uniform(0.8, 1.2)
    aux = np.stack([np.maximum(smooth(0.72, 1.0, np.abs(S)), smooth(0.9, 1, T)), T, S * 0.5 + 0.5], -1)
    p = shell(P, thick, mat, col, np.asarray(origin) - np.asarray(norm(n)) * 10, aux=aux)
    return p


def claw(base, d, bend, L, r, col_a=(0.05, 0.09, 0.15), col_b=(0.09, 0.16, 0.25), n=12, m=10, curve=0.9, flat=0.8):
    """Curved talon: starts along d and bends toward `bend`."""
    d = norm(d)
    bend = np.asarray(bend, float)
    bend = norm(bend - (bend @ d) * d)
    t = np.linspace(0, 1, n)
    a = t * curve
    seg = L / (n - 1)
    dirs = np.cos(a)[:, None] * d + np.sin(a)[:, None] * bend
    c = base + np.concatenate([[V(0, 0, 0)], np.cumsum(dirs[:-1] * seg, 0)])
    rad = r * (1 - t ** 1.6) + 0.0006
    col = lerp(np.asarray(col_a), np.asarray(col_b), smooth(0.1, 0.9, t)[:, None])
    p = tube(c, rad, 'horn', V(0, 0, 0), m=m, squash=flat, up=np.cross(d, bend))
    p.col = np.repeat(col, m, 0)
    p.aux[:, 1] = np.repeat(t, m)
    return p


# ---------------------------------------------------------------- signed distance sculpting
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def sd_capsule(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    t = np.clip(((p - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
    return np.linalg.norm(p - a - t[..., None] * ab, axis=-1) - (ra + (rb - ra) * t)


def sd_ellipsoid(p, c, r):
    q = (p - np.asarray(c)) / np.asarray(r)
    k0 = np.linalg.norm(q, axis=-1)
    k1 = np.linalg.norm(q / np.asarray(r), axis=-1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-9)


def sculpt(fn, lo, hi, step):
    """Marching cubes of fn over a box -> verts, faces."""
    from skimage.measure import marching_cubes
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    ax = [np.arange(lo[i], hi[i] + step, step) for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    v, f, n, _ = marching_cubes(fn(G), 0.0, spacing=(step,) * 3)
    return v + lo, f, norm(n)


def seg_weights(p, segs, soft=0.03, power=None):
    """Skin weights from the distance to bone segments {bone: (a, b)}."""
    names = list(segs)
    D = np.stack([sd_capsule(p, *segs[k], 0, 0) for k in names], -1)
    m = D.min(-1, keepdims=True)
    w = np.exp(-((D - m) / soft) ** 1)
    w[w < 0.03] = 0
    w /= w.sum(-1, keepdims=True)
    return {k: w[:, i] for i, k in enumerate(names)}
