"""Paints the shared feather atlas (base colour + cut-out alpha, normal, roughness)."""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from util import noise, smooth, norm

# tile -> (u0, v0, u1, v1), v measured from the feather root to its tip
S = 2048
TILES = {'flight': (0, 0, .25, 1), 'covert': (.25, 0, .5, .5), 'covert2': (.25, .5, .5, 1),
         'point': (.5, 0, .75, .5), 'down': (.5, .5, .75, 1), 'fuzz': (.75, 0, 1, .5), 'bristle': (.75, .5, 1, 1)}


def outline(name, t):
    if name == 'flight':
        return np.where(t < .12, .10 + .6 * smooth(0, .12, t), .70 + .28 * smooth(.12, .6, t)) * np.sqrt(np.clip(1 - np.clip((t - .72) / .28, 0, 1) ** 2.2, 0, 1))
    if name in ('covert', 'covert2'):
        return np.clip(.35 + .65 * smooth(0, .35, t), 0, 1) * np.sqrt(np.clip(1 - np.clip((t - .5) / .5, 0, 1) ** 2.4, 0, 1))
    if name == 'point':
        return np.clip(.4 + .6 * smooth(0, .35, t), 0, 1) * np.cos(np.clip((t - .4) / .6, 0, 1) * np.pi / 2) ** .85
    return np.ones_like(t)


def tile(name, w, h):
    t, s = np.meshgrid((np.arange(h) + .5) / h, (np.arange(w) + .5) / w * 2 - 1, indexing='ij')
    seed = list(TILES).index(name) * 11 + 1
    P = lambda a, b: np.stack([a, b, np.zeros_like(a) + seed], -1)
    if name in ('down', 'fuzz', 'bristle'):
        # overlapping tapered strands
        rs = np.random.RandomState(seed)
        H = np.zeros((h, w)); A = np.zeros((h, w)); C = np.zeros((h, w))
        n = {'down': 80, 'fuzz': 46, 'bristle': 24}[name]
        for i in range(n):
            x0 = rs.uniform(-.75, .75); fan = {'down': .5, 'fuzz': .22, 'bristle': .3}[name]
            x1 = x0 * (1 + fan * .4) + rs.normal(0, fan * .35)
            L = rs.uniform(.55, .99) * (1 - .25 * abs(x0))
            r = {'down': .08, 'fuzz': .09, 'bristle': .07}[name] * rs.uniform(.6, 1.2)
            u = np.clip(t / L, 0, 1)
            cx = x0 + (x1 - x0) * u ** 1.4 + .03 * np.sin(u * 5 + i)
            rr = r * (1 - u ** 1.8) * (t < L) + 1e-6
            k = 1 - ((s - cx) / rr) ** 2
            z = np.where(k > 0, np.sqrt(np.clip(k, 0, 1)) * .5 + i / n, 0)
            hit = (k > 0) & (z > H)
            H = np.where(hit, z, H); A = np.where(k > 0, 1, A); C = np.where(hit, rs.uniform(.6, 1.0) * (.75 + .3 * u), C)
        A *= (np.abs(s) < .97)
        return C, A, gaussian_filter(H, .8) * 9, .85 * np.ones_like(H)
    o = outline(name, t)
    q = s / np.maximum(o, 1e-3)
    a = np.abs(s)
    # barbs sweep toward the tip as they leave the shaft
    aspect = h / w * (3.0 if name == 'flight' else 1.5)
    slope = .62
    b = t * aspect - a * slope + .02 * noise(P(s * 3, t * 9))
    side = np.where(s > 0, 0, 31.7)
    clump = noise(np.stack([b * 7, a * .8, side + seed], -1))
    fine = np.sin(b * (190 if name == 'flight' else 150) + 1.5 * noise(P(s * 6, t * 30)))
    mid = noise(np.stack([b * 30, a * 1.5, side + seed + 5], -1))
    # splits where barbs separate near the edge
    split = noise(np.stack([b * 11, a * .4, side + seed + 9], -1))
    cut = smooth(.42, .62, split) * smooth(.35, .95, np.abs(q))
    ragged = o * (1 - .07 * np.abs(noise(np.stack([b * 26, 0 * a, side], -1))) - .30 * smooth(.45, .7, split) * smooth(.15, .4, t))
    A = ((a < ragged) & (cut < .62)).astype(float)
    raw = np.maximum(.030 * (1 - t * .75), .008)
    shaft = np.clip(1 - (s / raw) ** 2, 0, 1) ** .5 * (t < .97)
    A = np.maximum(A, (shaft > 0) * (t < .93))
    H = 5 * np.sqrt(np.clip(1 - np.clip(np.abs(q), 0, 1) ** 2.2, 0, 1)) + 1.5 * clump + .18 * mid + .07 * fine + 7 * shaft - 5 * smooth(.3, .62, split) * smooth(.2, .9, np.abs(q))
    C = .72 + .10 * clump + .028 * mid + .012 * fine - .22 * smooth(.3, .65, split) * smooth(.2, .9, np.abs(q))
    C *= .62 + .38 * smooth(0, .65, t)          # painted root-to-tip gradient
    C += .20 * smooth(.62, 1, np.abs(q)) * smooth(.4, .9, t)          # pale worn rim
    if name == 'flight':
        C *= 1 - .22 * smooth(.1, .5, np.sin(t * 40 + 2.2 * a + noise(P(s * 2, t * 3))))   # barring
    C = np.where(shaft > .1, C * .55 + .42 * shaft, C)
    R = .62 + .12 * clump - .16 * shaft
    return C, A, H, R


def paint(out):
    C = np.zeros((S, S)); A = np.zeros((S, S)); N = np.zeros((S, S, 3)); N[..., 2] = 1; R = np.ones((S, S)) * .7
    for k, (u0, v0, u1, v1) in TILES.items():
        x0, x1, y0, y1 = [int(round(q * S)) for q in (u0, u1, v0, v1)]
        c, a, h, r = tile(k, x1 - x0, y1 - y0)
        gy, gx = np.gradient(gaussian_filter(h, .7))
        n = norm(np.stack([-gx * .8, -gy * .8, np.ones_like(h)], -1))
        # colour bleeds under the cut-out so mip maps stay clean
        m = gaussian_filter(a, 6) + 1e-4
        c = np.where(a > 0, c, gaussian_filter(c * a, 6) / m)
        C[y0:y1, x0:x1] = c; A[y0:y1, x0:x1] = gaussian_filter(a, .6); N[y0:y1, x0:x1] = n; R[y0:y1, x0:x1] = r
    f = lambda q: (np.clip(q, 0, 1) * 255).astype(np.uint8)[::-1]    # v up
    c = f(C)
    Image.fromarray(np.dstack([c, c, c, f(A)]), 'RGBA').save(f'{out}/feather_color.png')
    Image.fromarray(f(N * .5 + .5)).save(f'{out}/feather_normal.png')
    z = np.zeros_like(c)
    Image.fromarray(np.dstack([z + 255, f(R), z])).save(f'{out}/feather_rough.png')


if __name__ == '__main__':
    import sys
    paint(sys.argv[1])
