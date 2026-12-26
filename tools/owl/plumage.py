"""Head, ruff and wings: feathers as curved textured blades, each bound rigidly to at most two bones."""
import numpy as np
from util import *
from feather_tex import TILES, outline
from rig import WING, flight_layout, head_xf
from parts import EYE, EYE_R

TAN, BROWN, DARK = V(.74, .56, .38), V(.50, .30, .18), V(.27, .16, .11)
WHITE, GREY, DISC = V(.93, .93, .95), V(.62, .66, .73), V(.52, .315, .185)


class Plumes:
    def __init__(s):
        s.v, s.n, s.f, s.uv, s.c, s.bones, s.off = [], [], [], [], [], [], 0

    def add(s, o, d, n, L, W, tile, c0, c1, bones, curl=.12, camber=.18, nl=5, nw=3, bend=0.0, soft=None, mirror=False):
        """o,d,n [N,3]; bones = list per feather of [(name, weight), ...]"""
        o, d, n = (np.atleast_2d(np.asarray(q, float)) for q in (o, d, n))
        N = len(o)
        ar = lambda q: np.broadcast_to(np.asarray(q, float), (N,))[:, None, None]
        L, W, curl, camber, bend = map(ar, (L, W, curl, camber, bend))
        t = np.linspace(0, 1, nl)
        q = np.linspace(-1, 1, nw)
        hw = np.minimum(1, outline(tile, np.clip(t, .02, .93)) + .10)
        T, Q = np.meshgrid(t, q, indexing='ij')
        w = hw[:, None] * Q
        x = T * L
        y = w * W / 2 + bend * L * T ** 2
        z = curl * L * T ** 2 - camber * W * .5 * w ** 2 * (.4 + .6 * T)
        F = frame(d, n)
        P = np.stack([x, y, z], -1)
        P = np.einsum('nij,nabj->nabi', F, P) + o[:, None, None]
        nz = np.stack([-2 * curl * T * .8, 2 * camber * w * .9, np.ones((N, nl, nw))], -1)
        Nn = norm(np.einsum('nij,nabj->nabi', F, norm(nz)))
        if soft is not None:                       # borrow the body's normal so fluff shades as a mass
            Nn = norm(Nn * (1 - soft) + np.asarray(n)[:, None, None] * soft)
        u0, v0, u1, v1 = TILES[tile]
        uv = np.stack([u0 + (u1 - u0) * (.5 + w * .5), v0 + (v1 - v0) * np.clip(T, .004, .996)], -1)
        c0, c1 = np.broadcast_to(c0, (N, 3))[:, None, None], np.broadcast_to(c1, (N, 3))[:, None, None]
        k = smooth(.25, 1, T)[None, ..., None]
        C = c0 * (1 - k) + c1 * k
        f = grid_faces(nl, nw)
        f = (f[None] + (np.arange(N) * nl * nw)[:, None, None]).reshape(-1, 4)
        if mirror:
            P = P * V(-1, 1, 1); Nn = Nn * V(-1, 1, 1); f = f[:, ::-1]
        # make winding agree with the normals
        a, b, c = (P.reshape(-1, 3)[f[:, i]] for i in range(3))
        fl = (np.cross(b - a, c - a) * Nn.reshape(-1, 3)[f[:, 0]]).sum(-1).mean() < 0
        if fl:
            f = f[:, ::-1]
        s.v.append(P.reshape(-1, 3)); s.n.append(Nn.reshape(-1, 3)); s.f.append(f + s.off)
        s.uv.append(np.broadcast_to(uv, (N, nl, nw, 2)).reshape(-1, 2)); s.c.append(np.broadcast_to(C, P.shape).reshape(-1, 3))
        if isinstance(bones, str):
            bones = [[(bones, 1.0)]] * N
        for b in bones:
            s.bones += [b] * (nl * nw)
        s.off += N * nl * nw


def poisson(p, r, rs, limit=None):
    """Greedy blue-noise subset of points p."""
    from scipy.spatial import cKDTree
    order = rs.permutation(len(p)); r = np.broadcast_to(r, (len(p),))
    tr = cKDTree(p); dead = np.zeros(len(p), bool); keep = []
    for i in order:
        if dead[i]:
            continue
        keep.append(i)
        dead[tr.query_ball_point(p[i], r[i])] = True
    return np.array(keep)


# brow line: from above the beak up and out to the ear tuft
B0, B1 = V(.010, 0, 1.945), V(.150, 0, 2.070)


def head_sdf(p):
    q = np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)
    d = sd_ellipsoid(q, (0, -.015, 1.955), (.188, .172, .175))
    d = smin(d, sd_ellipsoid(q, (0, .0, 1.80), (.165, .150, .14)), .08)
    d = smin(d, sd_capsule(q, V(.018, -.186, 1.968), V(.140, -.130, 2.070), .025, .029), .025)           # angry brow ridge
    sock = np.linalg.norm((q - V(.079, -.222, 1.957)) / V(1, .84, 1), axis=-1) - .068                    # dished facial disc
    d = -smin(-d, sock, .025)
    return np.maximum(d, -(np.linalg.norm(q - EYE, axis=-1) - EYE_R * 1.05))                              # eye hole


def head(pl, rs):
    v, f, n = sculpt(head_sdf, (-.26, -.27, 1.66), (.26, .22, 2.17), .007)
    base = Part(v, f, 'cloth', V(.20, .13, .09)).bone('head')
    # colour the skin under the face to match its plumage, so gaps never read as holes
    rr = np.hypot(np.abs(v[:, 0]) - EYE[0], v[:, 2] - EYE[2]); fr = smooth(-.08, -.12, v[:, 1])[:, None]
    base.col = base.col * (1 - fr) + fr * lerp(DISC * .62, GREY * .6, smooth(.085, .095, rr)[:, None])
    up = smooth(.020, .030, -(np.abs(v[:, 0]) - B0[0]) * .667 + (v[:, 2] - B0[2]) * .745)[:, None]      # above the brow line it is crown again
    base.col = base.col * (1 - up) + TAN * .55 * up
    # exact normals from the field gradient
    eps = 1e-3
    g = lambda p: norm(np.stack([head_sdf(p + V(*(eps if i == j else 0 for j in range(3)))) - head_sdf(p - V(*(eps if i == j else 0 for j in range(3)))) for i in range(3)], -1))
    # dense candidates: jittered triangle samples
    tri = v[f]
    ar = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=-1)
    pick = rs.choice(len(f), 60000, p=ar / ar.sum())
    b = rs.dirichlet((1, 1, 1), 60000)
    p = (tri[pick] * b[..., None]).sum(1)
    p = p[p[:, 2] > 1.74]
    p = p[np.linalg.norm(p * np.stack([np.sign(p[:, 0]), 1 + 0 * p[:, 0], 1 + 0 * p[:, 0]], -1) - EYE, axis=1) > EYE_R * 1.12]           # nothing grows inside the eye sockets
    N = g(p)
    q = np.stack([np.abs(p[:, 0]), p[:, 1], p[:, 2]], -1)
    sg = np.sign(p[:, 0])
    front = (N[:, 1] < -.05) & (p[:, 1] < -.03)
    ex, ez = q[:, 0] - EYE[0], q[:, 2] - EYE[2]
    r = np.hypot(ex, ez * 1.0)
    bd = norm((B1 - B0)[[0, 2]])
    h = -(q[:, 0] - B0[0]) * bd[1] + (q[:, 2] - B0[2]) * bd[0]        # height above the brow line
    along = (q[:, 0] - B0[0]) * bd[0] + (q[:, 2] - B0[2]) * bd[1]
    crown = ~front | (h > .026) | (r > .150)
    brow = front & ~crown & (h > -.016) & (along > -.01)
    nose = front & ~crown & ~brow & ((q[:, 0] < .030) | ((q[:, 0] < .036) & (ez < -.02)))
    disc = front & ~crown & ~brow & ~nose
    inner = disc & (r < .088)
    rim = disc & ~inner
    beakzone = (q[:, 0] < .020) & (p[:, 2] < 1.948) & (p[:, 2] > 1.83) & front

    def tang(d, nn):
        return norm(d - (d * nn).sum(-1, keepdims=True) * nn)

    def put(mask, rad, d, tile, L, W, c0, c1, lift, **kw):
        idx = np.nonzero(mask)[0]
        k = idx[poisson(p[idx], rad, rs)]
        nn = N[k]; dd = tang(d[k], nn)
        dd = norm(dd + rs.normal(0, .07, dd.shape))
        m = len(k); ln = L * rs.uniform(.82, 1.18, m)
        jit = rs.uniform(.82, 1.14, (m, 1))
        c0, c1 = (np.asarray(c)[k] if np.ndim(c) == 2 else np.broadcast_to(c, (m, 3)) for c in (c0, c1))
        pl.add(p[k] - nn * .004, norm(dd + nn * lift), norm(nn - dd * lift), ln, W * rs.uniform(.85, 1.15, m), tile, c0 * jit, c1 * jit, 'head', **kw)
        return m
    X = np.stack([sg, 0 * sg, 0 * sg], -1)
    # crown: sweeps up and back from the brow, then down the nape
    top = smooth(1.93, 2.10, p[:, 2])[:, None]
    D = V(0, 1.0, .10) * top + V(0, .55, -1.0) * (1 - top) + X * .55 * smooth(.0, .10, q[:, 0])[:, None] * smooth(.1, -.12, p[:, 1])[:, None]
    mix = np.clip(.5 + 1.1 * fbm(p, 11, 3), 0, 1)[:, None]
    streak = smooth(.03, .0, q[:, 0])[:, None] * smooth(-.02, -.14, p[:, 1])[:, None]
    base_c = lerp(TAN, BROWN * 1.05, mix * .65) * (1 - .22 * streak)
    back = smooth(-.05, .14, p[:, 1])[:, None]
    base_c = lerp(base_c, BROWN * .85, back * .55)
    put(crown, .0165, D, 'point', .072, .038, base_c * .62, base_c * 1.24, .16, curl=.10, nl=4)
    # facial disc: rings of fine feathers radiating from the eye
    R = norm(np.stack([sg * ex, 0 * ex, ez], -1))
    ring = smooth(.045, .088, r)[:, None]
    dc = lerp(V(.24, .13, .09), DISC * 1.08, smooth(.045, .062, r)[:, None]) * (1 - .25 * smooth(.070, .090, r)[:, None])
    put(inner & (r > EYE_R * .98), .0052, R, 'fuzz', .030, .016, dc * .85, dc * 1.10, .30, curl=.10, nl=3, soft=.5)
    low = smooth(.0, -.08, ez)[:, None]
    rc = lerp(GREY, WHITE, np.clip(low + .3 * mix, 0, 1))
    put(rim, .0070, norm(R + V(0, 0, -.35) * low), 'down', .042, .024, rc * .95, rc * 1.15, .22, curl=.12, nl=4, soft=.3)
    # muzzle bristles pour out and down either side of the beak
    ND = norm(X * (.9 - .3 * low) + V(0, 0, -.9) + V(0, 0, 1.9) * smooth(-.012, .02, ez)[:, None])
    nc = lerp(GREY * .85, WHITE, smooth(1.97, 1.85, p[:, 2])[:, None])
    put(nose & ~beakzone, .0058, ND, 'bristle', .046, .020, nc * .95, nc * 1.15, .26, curl=.10, nl=4, soft=.3)
    # pale brow stripes
    BD = norm(np.stack([sg * bd[0], .22 + 0 * sg, bd[1] + 0 * sg], -1))
    bc = lerp(V(.93, .94, .96), V(.66, .66, .70), smooth(.03, .17, along)[:, None])
    put(brow, .0065, BD, 'bristle', .050, .018, bc * 1.0, bc * 1.25, .30, curl=.05, nl=4, soft=.3)
    # overhanging dark hood that gives the scowl
    for s in (1, -1):
        for row, (dh, ln, col) in enumerate(((.032, .054, V(.50, .34, .22)), (.043, .062, V(.64, .46, .30)), (.054, .068, TAN * .92), (.066, .070, TAN * .85))):
            m = 17
            t = np.linspace(0, 1, m) + rs.uniform(-.02, .02, m)
            x = B0[0] + (B1[0] - B0[0]) * t - bd[1] * dh; z = B0[2] + (B1[2] - B0[2]) * t + bd[0] * dh
            o = np.stack([np.maximum(x, .001), -.30 + 0 * x, z], -1)
            for _ in range(24):
                o[:, 1] += np.maximum(head_sdf(o), 0) * .8
            hit = np.abs(head_sdf(o)) < .004            # drop rows that slide past the edge of the skull
            o, t = o[hit], t[hit]; m = len(o)
            nn = g(o)
            d = np.stack([bd[0] + 0 * t, .15 + .3 * t, bd[1] + 0 * t - .28], -1)
            d = tang(d, nn)
            pl.add(o + nn * .003, norm(d + nn * .14), nn, ln, .026, 'point', col * .7, col * rs.uniform(.9, 1.2, (m, 1)), 'head', curl=.06, nl=5, mirror=s < 0)
    # ear tufts: long curved blades that flick outward then up
    for s, sd in ((1, 'L'), (-1, 'R')):
        for i, (dx, dy, L, W, a, b, c1) in enumerate([(0, 0, .185, .042, 24, .20, V(.92, .72, .60)), (.016, -.006, .150, .038, 40, .24, V(.86, .60, .52)), (-.018, .006, .125, .036, 10, .12, V(.80, .56, .44)),
                                                      (.026, -.010, .120, .034, 56, .30, V(.86, .58, .54)), (.008, .014, .150, .038, 18, .16, V(.62, .40, .32)), (-.004, -.012, .115, .034, 30, .20, V(.72, .48, .38)),
                                                      (.032, .004, .098, .030, 66, .30, V(.66, .42, .36)), (-.028, -.002, .085, .030, 2, .1, V(.74, .54, .38))]):
            a = np.radians(a)
            for face in (V(0, -1, .1), V(0, 1, .1)):
                pl.add(V(.128 + dx, -.080 + dy + .002 * face[1], 2.062 - abs(dx) * .6), V(np.sin(a), -.06, np.cos(a)), face, L, W, 'point', V(.36, .20, .15), c1, [[(f'ear_{sd}', .85), ('head', .15)]],
                       curl=.06 * -face[1] * -1, camber=.35, nl=10, nw=5, bend=(b if face[1] > 0 else -b) * -1, mirror=s < 0)
    return base


def ruff(pl, rs):
    """Big overlapping breast feathers spilling over the collar."""
    rows = 5
    for r in range(rows):
        k = r / (rows - 1)                          # 0 = top row, tucked under the chin
        z0 = lerp(1.800, 1.728, k)
        cnt = int(lerp(28, 25, k))
        a = (np.arange(cnt) + .5 * (r % 2)) / cnt * TAU + rs.normal(0, .045, cnt)
        s, c = np.sin(a), np.cos(a)
        fr = smooth(-.1, 1, c)
        rx, ry = lerp(.188, .262, k), lerp(.170, .214, k)
        o = np.stack([rx * s, -.012 - ry * c, z0 - .012 * fr * k + rs.normal(0, .009, cnt)], -1)
        n = norm(np.stack([s / rx, -c / ry, .0 * s + 1.6], -1))
        d = norm(np.stack([s * .52 * (1 - .8 * fr) + rs.normal(0, .06, cnt), -c * .34, -1 + 0 * s], -1))
        L = lerp(.090, .138, k) * (1 - .06 * fr) * rs.uniform(.82, 1.15, cnt)
        mix = rs.uniform(0, 1, (cnt, 1))
        c0 = lerp(V(.17, .095, .06), V(.25, .15, .09), mix)
        c1 = lerp(V(.86, .64, .41), V(.60, .41, .25), mix)
        w = .25 + .6 * k
        pl.add(o, d, n, L, lerp(.066, .108, k) * rs.uniform(.85, 1.12, cnt), 'point', c0, c1, [[('head', (1 - w) * .7), ('neck', .3 + .0 * w), ('chest', w * .7)]] * cnt, curl=.06 + .16 * rs.uniform(size=cnt), camber=.50, nl=8, nw=5)


def wings(pl, rs):
    fl = flight_layout()
    seg = np.linalg.norm(np.diff(WING, axis=0), axis=-1)
    cum = np.concatenate([[0], np.cumsum(seg)]); tot = cum[-1]
    fs, fd, fn = [], [], []
    for n, p, r, d, L, W in fl:                      # arc position of every flight feather along the arm
        k = {'whum': 0, 'wfore': 1, 'whand': 2}[p]
        t = np.clip((r - WING[k])[[0, 2]] @ (WING[k + 1] - WING[k])[[0, 2]] / seg[k] ** 2, 0, 1)
        fs.append(cum[k] + t * seg[k]); fd.append(d); fn.append(n)
    o = np.argsort(fs); fs, fd, fn = np.array(fs)[o], np.array(fd)[o], [fn[i] for i in o]
    arm = lambda s: np.stack([np.interp(s, cum, WING[:, i]) for i in range(3)], -1)
    fdir = lambda s: norm(np.stack([np.interp(s, fs, fd[:, i]) for i in range(3)], -1))
    spread = lambda s: 1 + .0 * s

    def bind(s, sd, k):
        """k = share given to the nearest flight feather, so coverts travel with the fan as it folds."""
        out = []
        for q in np.atleast_1d(s):
            a = 'whum' if q < cum[1] else 'wfore' if q < cum[2] else 'whand'
            f = fn[int(np.argmin(np.abs(fs - q)))]
            out.append([(f'{a}_{sd}', 1 - k), (f'{f}_{sd}', k)] if k > 0 else [(f'{a}_{sd}', 1.0)])
        return out
    rest = {}
    for sd in 'LR':
        rs2 = np.random.RandomState(21)
        mir = sd == 'R'
        N = V(0, 1, 0)
        for i, (n, p, r, d, L, W) in enumerate(fl):
            c = lerp(V(.34, .19, .14), V(.45, .25, .16), rs2.uniform())
            pl.add(r, d, V(-.1, 1, .1), L, W, 'flight', c * 1.05, c * V(.62, .55, .60), [[(f'{n}_{sd}', 1.0)]], curl=-.07, camber=.22, nl=16, nw=5, bend=.035 * (1 if n[0] == 'p' else -.5), mirror=mir)
        # rows of coverts, back (+y) and front (-y) of the wing
        for face in (1, -1):
            for off, ln, wd, cnt, kf, c0, c1, tile in ((.090, .34, .085, 40, .9, V(.36, .20, .14), V(.45, .25, .16), 'covert'), (.055, .235, .070, 52, .6, V(.44, .25, .16), V(.36, .20, .14), 'covert2'),
                                                       (.030, .165, .056, 64, .3, V(.52, .30, .19), V(.42, .23, .15), 'covert'), (.012, .115, .044, 80, .12, V(.62, .38, .24), V(.48, .27, .17), 'covert2'),
                                                       (-.006, .080, .036, 100, 0, V(.74, .50, .33), V(.60, .37, .24), 'covert')):
                s = np.linspace(.0, tot * .995, cnt) + rs2.normal(0, .006, cnt); s = np.clip(s, 0, tot)
                d = norm(fdir(s) + rs2.normal(0, .035, (cnt, 3)))
                sh = np.interp(s, [0, .25, tot * .85, tot], [.72, .95, 1.0, .62])
                th = np.interp(off, [-.01, .02, .09], [.036, .032, .008]) * np.interp(s, [0, cum[2], tot], [1.3, .9, .55])
                org = arm(s) + d * (off * sh)[:, None] + N * (face * (th + .002 * (np.arange(cnt) % 3)))[:, None]
                jit = rs2.uniform(.78, 1.2, (cnt, 1))
                nn = np.broadcast_to(N * face, d.shape) + rs2.normal(0, .10, d.shape)
                dark = .82 if face < 0 else 1.0
                pl.add(org, norm(d + N * face * (-.02 if off > .05 else .03)), nn, ln * sh * rs2.uniform(.9, 1.1, cnt), wd, tile, c0 * jit * dark, c1 * jit * dark, bind(s, sd, kf), curl=.03, camber=.25, nl=6, nw=3 if wd < .05 else 5, mirror=mir)
        # fluffy leading edge, wrapping the arm
        cnt = 420
        s = rs2.uniform(0, tot, cnt); a = rs2.uniform(-2.0, 2.0, cnt)
        d = fdir(s); T = norm(np.stack([np.interp(s, (cum[1:] + cum[:-1]) / 2, np.diff(WING, axis=0)[:, i] / seg[i2]) for i, i2 in ((0, 0), (1, 1), (2, 2))], -1))
        up = norm(np.cross(np.cross(T, -d), T)); up = np.where((up * d).sum(-1, keepdims=True) > 0, -up, up)
        rad = np.interp(s, [0, cum[1], cum[2], tot], [.052, .044, .034, .018])
        nn = norm(np.cos(a)[:, None] * up + np.sin(a)[:, None] * N)
        org = arm(s) + nn * (rad * .85)[:, None]
        fd2 = norm(d * .75 + T * .9 + 0 * nn); fd2 = norm(fd2 - (fd2 * nn).sum(-1, keepdims=True) * nn * .85)
        k = rs2.uniform(.8, 1.18, (cnt, 1))
        pl.add(org, fd2, nn, rs2.uniform(.095, .14, cnt), .042, 'point', V(.50, .32, .20) * k, V(.88, .64, .43) * k, bind(s, sd, 0), curl=.06, camber=.3, nl=4, mirror=mir)
        # alula: the hooked thumb feathers at the wrist
        for i in range(5):
            pl.add(WING[2] + V(-.02 + .03 * i, -.012 + .003 * i, .012), norm(V(.35 + .12 * i, -.02, 1 - .12 * i)), V(0, -1, 0), .26 - .03 * i, .046, 'covert', V(.52, .32, .21), V(.88, .62, .44), [[(f'whand_{sd}', 1.0)]],
                   curl=.05, camber=.3, nl=9, bend=-.22, mirror=mir)
    arms = []
    for sd in 'LR':
        c = catmull(WING, 40); r = np.interp(np.linspace(0, 1, 40), [0, .33, .66, 1], [.050, .042, .032, .014])
        p = tube(c, r, 'cloth', V(.26, .15, .10), m=14)
        s = np.repeat(np.linspace(0, tot, 40), 14)
        a, b = smooth(cum[1] - .04, cum[1] + .04, s), smooth(cum[2] - .04, cum[2] + .04, s)
        p.w = {f'whum_{sd}': 1 - a, f'wfore_{sd}': a * (1 - b), f'whand_{sd}': b}
        if sd == 'R':
            p.v = p.v * V(-1, 1, 1)
        arms.append(p)
    return arms


def everything():
    pl, rs = Plumes(), np.random.RandomState(1)
    solids = [head(pl, rs)]
    solids[0].v = head_xf(solids[0].v); pl.v = [head_xf(v) for v in pl.v]
    ruff(pl, rs)
    solids += wings(pl, rs)
    return pl, solids
