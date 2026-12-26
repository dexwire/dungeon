"""Everything that is not a feather: coat, vest, armour, jewellery, limbs, beak, eyes."""
import numpy as np
from util import *
from rig import head_xf, HEAD_S, J, ARM, FORE, FING, FR, FNAME, HF, HAND_S, hand_xf, COAT_N, COAT_SEG

TEAL, RUST, PINK = V(.33, .43, .47), V(.52, .29, .19), V(.70, .46, .42)
COAT, COATB = V(.225, .225, .275), V(.33, .235, .20)
VEST, BRONZE, STEEL = V(.23, .15, .15), V(.66, .38, .19), V(.33, .43, .53)
SKIN, GLOVE, LEATHER = V(.74, .45, .28), V(.20, .19, .235), V(.40, .23, .15)
SPINE = {'hips': (V(0, 0, .8), V(0, 0, 1.08)), 'spine': (V(0, 0, 1.10), V(0, 0, 1.30)), 'chest': (V(0, 0, 1.34), V(0, 0, 1.7))}


def spine_w(p):
    z = p[:, 2]
    a, b = smooth(1.02, 1.16, z), smooth(1.24, 1.40, z)
    return {'hips': 1 - a, 'spine': a * (1 - b), 'chest': b}


# torso section: z, half width, half depth
_T = np.array([[.40, .37, .31], [.60, .325, .272], [.80, .272, .225], [.98, .228, .176], [1.10, .204, .152], [1.25, .230, .160], [1.42, .278, .178],
               [1.54, .296, .178], [1.63, .262, .158], [1.70, .185, .130], [1.76, .13, .11]])
section = lambda z: (np.interp(z, _T[:, 0], _T[:, 1]), np.interp(z, _T[:, 0], _T[:, 2]))


def torso(theta, z, off=0.0):
    """theta 0 is the front, + toward his left."""
    a, b = section(z)
    s, c = np.sin(theta), np.cos(theta)
    e = 2 / 2.35
    return np.stack([(a + off) * np.sign(s) * np.abs(s) ** e, -(b + off) * np.sign(c) * np.abs(c) ** e, np.broadcast_to(z, np.shape(s))], -1)


def torso_n(theta, z):
    a, b = section(z)
    return norm(np.stack([np.sin(theta) / a, -np.cos(theta) / b, 0 * theta], -1))


# ---------------------------------------------------------------- coat
def coat_open(z):
    return np.interp(z, [.4, .8, 1.10, 1.35, 1.56, 1.70], [.66, .72, .78, .76, .80, .95])


def coat_surface(u, z):
    """u in -1..1 from the right front edge round the back to the left front edge."""
    o = coat_open(z)
    th = np.pi + u * (np.pi - o)
    drop = smooth(1.08, .45, z)
    P = torso(th, z, .030 + .012 * drop)
    n = torso_n(th, z)
    fold = np.sin(th * 7 + 1.1 * np.sin(th * 2) + z * 1.2) * .6 + np.sin(th * 13 + 2 + z * 2) * .25
    cinch = np.exp(-((z - 1.09) / .05) ** 2)
    wr = fbm(np.stack([np.sin(th) * .5, np.cos(th) * .5, z * 1.6], -1), 4.5, 3)
    amp = .034 * drop + .004
    flare = .05 * smooth(.85, 1, np.abs(u)) * smooth(1.0, .5, z)
    return P + n * (amp * fold + .010 * wr - .007 * cinch + flare)[..., None]


def coat_ring(c, s):
    u = np.array(-.94 + 1.88 * c / (COAT_N - 1))
    z = np.array([1.06, .86, .64, .42][s])
    return coat_surface(u, z)


def coat_weights(p, u, z):
    w = {}
    t = np.clip((u + .94) / 1.88, 0, 1) * (COAT_N - 1)
    seg = np.clip(np.interp(z, [.42, .64, .86, 1.06], [2.6, 1.8, .9, 0]), 0, 2)
    free = smooth(1.10, .92, z)
    for k, v in spine_w(p).items():
        w[k] = v * (1 - free)
    for c in range(COAT_N):
        hc = np.clip(1 - np.abs(t - c), 0, 1)
        for s in range(COAT_SEG):
            v = hc * np.clip(1 - np.abs(seg - s), 0, 1) * free
            if v.max() > 0:
                w[f'coat{c}_{s}'] = v
    return w


def coat():
    out = []
    u = np.linspace(-1, 1, 150)
    t = np.linspace(0, 1, 90)
    U, T = np.meshgrid(u, t)
    hem = .43 + .035 * noise(np.stack([u * 9, 0 * u, 0 * u], -1)) + .03 * np.abs(np.sin(u * 17))
    Z = 1.69 + (hem[None] - 1.69) * T
    P = coat_surface(U, Z)
    k = np.clip(.5 + .9 * fbm(P, 3.2, 4, 5), 0, 1)[..., None]
    col = COAT * (1 - .55 * k) + COATB * .55 * k
    col = col * (1 - .25 * smooth(.75, .43, Z))[..., None]
    p = shell(P, .007, 'leather', col, V(0, 0, 1.0), inner_col=V(.17, .12, .14))
    zz, uu = np.tile(Z.ravel(), 2), np.tile(U.ravel(), 2)
    p.w = coat_weights(p.v, uu, zz)
    out.append(p)
    # turned front edge running from lapel to hem
    for sg in (1, -1):
        z = np.linspace(1.50, .455, 90)
        uu = np.linspace(.905, 1.0, 7)
        U, Z = np.meshgrid(uu, z)
        w = 1 + 0 * Z
        P = coat_surface(sg * (1 - (1 - U) * w), Z)
        n = grid_normals(P)
        if (n * (P - V(0, 0, 1)) * V(1, 1, 0)).sum() < 0:
            n = -n
        P = P + n * (.007 + .004 * np.sin((U - .905) / .095 * np.pi))[..., None]
        q = shell(P, .006, 'leather', V(.30, .22, .20), V(0, 0, 1.0))
        q.w = coat_weights(q.v, np.tile((sg * U).ravel(), 2), np.tile(Z.ravel(), 2))
        out.append(q)
        # torn, layered lapel scales
        rs = np.random.RandomState(4)
        for i, (uu, z, L, W, ang, c) in enumerate([(.86, 1.615, .15, .115, -20, 1), (.78, 1.60, .15, .12, 12, 0), (.93, 1.55, .15, .11, -38, 0), (.83, 1.535, .16, .125, -8, 1),
                                                   (.95, 1.475, .15, .105, -30, 1), (.87, 1.46, .16, .12, 4, 0), (.955, 1.40, .15, .10, -22, 0), (.90, 1.385, .13, .10, 14, 1), (.965, 1.33, .13, .08, -14, 1)]):
            o = coat_surface(np.array(sg * uu), np.array(z))
            nn = torso_n(np.array(np.pi + sg * uu * (np.pi - coat_open(z))), np.array(z))
            a = np.radians(ang)
            side = norm(np.cross(nn, V(0, 0, 1))) * (-sg)
            d = -V(0, 0, 1) * np.cos(a) - side * np.sin(a) * (1 if sg > 0 else 1)
            pl = plate(o + nn * (.014 + .0025 * (i % 3)), d, nn, L, W, [TEAL * .85, LEATHER][c], [RUST * .9, V(.60, .38, .27)][c], mat='plate', thick=.005,
                       curl=.10, camber=.12, ridge=.10, nl=10, jag=.22, seed=i + 50, belly=.35, base=.75, hook=.08 * (-1) ** i)
            pl.w = spine_w(pl.v)
            out.append(pl)
    # back mantle: rows of feather plates between the wings, then a half belt
    rs = np.random.RandomState(8)
    for r in range(6):
        z = 1.655 - r * .052
        cnt = [9, 10, 9, 8, 6, 3][r]
        for c in range(cnt):
            th = np.pi + (c - (cnt - 1) / 2) * .245
            o, nn = torso(np.array(th), np.array(z), .036 + .002 * (c % 2)), torso_n(np.array(th), np.array(z))
            k = np.clip(r / 5 + rs.uniform(-.3, .3), 0, 1)
            pl = plate(o, V((th - np.pi) * -.35, .16, -1) + rs.normal(0, .05, 3), nn, .165 + rs.uniform(-.01, .02), .112, lerp(TEAL * 1.05, LEATHER, k), lerp(PINK * .9, RUST, k), thick=.0045,
                       curl=.06, camber=.28, ridge=.18, nl=9, seed=400 + r * 12 + c, base=.6, jag=.06)
            pl.w = spine_w(pl.v)
            out.append(pl)
    u = np.linspace(-.42, .42, 50)
    U, S2 = np.meshgrid(u, np.linspace(-1, 1, 7))
    Z = 1.092 + S2 * .024
    P = coat_surface(U, Z) + torso_n(np.pi + U * (np.pi - coat_open(Z)), Z) * (.010 + .003 * (1 - S2 ** 2))[..., None]
    q = shell(P, .008, 'leather', V(.46, .24, .14), V(0, 0, 1.09)); q.w = spine_w(q.v); out.append(q)
    for uu in (-.40, 0, .40):
        o = coat_surface(np.array(uu), np.array(1.092)); nn = torso_n(np.array(np.pi + uu * (np.pi - .78)), np.array(1.09))
        for dz in (1, -1):
            q = plate(o + nn * .016, V(0, 0, dz), nn, .042, .050, BRONZE, BRONZE * .8, mat='metal', thick=.008, curl=0, ridge=.4, belly=.3, base=.9); q.w = spine_w(q.v); out.append(q)
    # centre-back and side seams
    for uu in (-.50, 0, .50):
        z = np.linspace(1.05 if uu == 0 else 1.40, .47, 80)
        for du in (-.006, .006):
            P = coat_surface(uu + du + 0 * z, z) + torso_n(np.pi + (uu + 0 * z) * 2.3, z) * .0012
            q = tube(P, .0028, 'leather', V(.20, .15, .15), m=6); q.w = coat_weights(q.v, np.repeat(uu + 0 * z, 6), np.repeat(z, 6)); out.append(q)
    # stand collar behind the ruff
    th = np.linspace(-2.5, 2.5, 60) + np.pi
    Th, Zc = np.meshgrid(th, np.linspace(0, 1, 8))
    a = lerp(.205, .250, Zc)
    P = np.stack([a * np.sin(Th), .01 - a * .80 * np.cos(Th), 1.63 + .11 * Zc - .02 * np.cos(Th) * Zc], -1)
    out.append(shell(P, .007, 'leather', TEAL * .62, V(0, 0, 1.7)).bone('chest'))
    return out


# ---------------------------------------------------------------- vest, belt, trousers
def vest():
    out = []
    th = np.linspace(0, TAU, 120, endpoint=False)
    z = np.linspace(1.00, 1.74, 60)
    Th, Z = np.meshgrid(th, z)
    P = torso(Th, Z)
    front = smooth(1.5, .9, np.abs(np.where(Th > np.pi, Th - TAU, Th)))
    rib = np.abs(np.sin(Th * 11)) ** .5
    P = P + torso_n(Th, Z) * (.006 * rib * front * smooth(1.5, 1.44, Z) * smooth(1.10, 1.16, Z))[..., None]
    k = smooth(1.50, 1.58, Z)[..., None]
    p = loft(P, 'leather', VEST * (1 - k) + TEAL * .75 * k)
    p.w = spine_w(p.v)
    out.append(p)

    def on(theta, z, off):
        return torso(np.array(theta), np.array(z), off), torso_n(np.array(theta), np.array(z))
    # embossed feather leaves climbing the vest
    leaves = []
    for sg in (1, -1):
        for i, (x, zz, L, W, a) in enumerate([(.10, 1.36, .15, .05, 14), (.24, 1.33, .15, .055, 24), (.40, 1.35, .15, .055, 34), (.10, 1.24, .13, .05, 10), (.26, 1.21, .13, .055, 24), (.45, 1.22, .13, .055, 38),
                                              (.56, 1.40, .14, .06, 30), (.62, 1.28, .13, .06, 36)]):
            o, n = on(sg * x, zz - .06, .008)
            a = np.radians(a)
            d = V(sg * np.sin(a), 0, np.cos(a))
            leaves.append(plate(o, d, n, L, W, VEST * 1.15, V(.40, .25, .20), thick=.005, curl=.03, camber=.1, ridge=.22, seed=i))
        for i, (x, zz) in enumerate([(.18, 1.50), (.36, 1.49), (.54, 1.50)]):   # bronze ribs beneath the gem
            o, n = on(sg * x, zz, .012)
            leaves.append(plate(o, V(-sg * .32, 0, -1), n, .15 - .02 * i, .045, BRONZE * .75, LEATHER, mat='metal', curl=.0, camber=.2, ridge=.3, base=.9, belly=.2, seed=i + 9))
    o, n = on(0, 1.13, .010)
    leaves.append(plate(o, V(0, 0, 1), n, .20, .07, V(.30, .21, .19), V(.44, .30, .24), thick=.007, curl=.02, ridge=.35))
    for q in leaves:
        q.w = spine_w(q.v)
    out += leaves

    # layered belts dipping to a chevron
    def band(zc, h, off, dip, mat, col, col2=None, thick=.008):
        t = np.linspace(0, TAU, 128, endpoint=False)
        s = np.linspace(-1, 1, 7)
        Tt, Ss = np.meshgrid(t, s)
        w = np.where(Tt > np.pi, Tt - TAU, Tt)
        zz = zc + Ss * h / 2 * (1 + .5 * np.exp(-(w / .3) ** 2)) - dip * np.clip(1 - np.abs(w) / .55, 0, 1)
        P = torso(Tt, zz, 0) + torso_n(Tt, zz) * (off - .017 * smooth(.72, .95, np.abs(w)) + .004 * (1 - Ss ** 2))[..., None]
        q = shell(P, thick, mat, col, V(0, 0, zc), closed_m=True)
        q.w = spine_w(q.v)
        return q
    out += [band(1.108, .046, .014, .035, 'leather', V(.52, .23, .12)), band(1.070, .036, .019, .045, 'metal', STEEL * .62),
            band(1.130, .012, .019, .030, 'metal', BRONZE * .8, thick=.006), band(1.035, .040, .016, .050, 'leather', V(.20, .14, .14))]
    o, n = on(0, 1.105, .026)
    out.append(plate(o, V(0, 0, -1), n, .055, .055, STEEL * 1.3, STEEL, mat='metal', thick=.010, curl=0, ridge=.5, belly=.5, base=.05, nl=9))
    for sg in (1, -1):
        o, n = on(0, 1.028, .028)
        out.append(plate(o, V(sg * .95, 0, .42), n, .13, .045, STEEL * 1.15, STEEL * .8, mat='metal', thick=.008, curl=-.18, ridge=.45, belly=.2, base=.7))
        for i in range(3):                                                 # tassets
            o, n = on(sg * (.12 + .30 * i), 1.03, .020)
            out.append(plate(o, V(sg * .10 * i, -.10, -1), n, .20 - .025 * i, .085, V(.24, .17, .17), V(.42, .25, .18), thick=.006, curl=.03, ridge=.14, seed=60 + i))
    o, n = on(0, 1.035, .016)
    out.append(plate(o, V(0, -.08, -1), n, .26, .10, V(.26, .18, .17), V(.46, .27, .18), thick=.006, curl=.02, ridge=.16, seed=66))
    for q in out:
        q.w = spine_w(q.v)
    return out


def trousers():
    m = V(-1, 1, 1)

    def f(p):
        d = sd_ellipsoid(p, (0, .005, 1.00), (.196, .142, .14))
        for s in (V(1, 1, 1), m):
            h, k, a = J['hip'] * s, J['knee'] * s, J['ankle'] * s
            d = smin(d, sd_capsule(p, h, k, .128, .090), .05)
            d = smin(d, sd_capsule(p, k + V(0, .012, -.02), lerp(k, a, .42) + V(0, .025, 0), .084, .080), .03)
            d = smin(d, sd_capsule(p, lerp(k, a, .4) + V(0, .02, 0), a + V(0, 0, .03), .076, .050), .03)
        w = noise(p * V(6, 6, 17), 1) * .5 + noise(p * V(9, 9, 34) + p[..., :1] * 14, 1, 3) * .35
        near = np.exp(-((p[..., 2] - .52) / .10) ** 2) + np.exp(-((p[..., 2] - .90) / .10) ** 2) + .35
        return d - .009 * w * near
    v, f_, _ = sculpt(f, (-.31, -.20, .10), (.31, .21, 1.16), .0075)
    p = Part(v, f_, 'cloth', V(.165, .13, .14))
    segs = {'hips': (V(0, 0, 1.0), V(0, 0, 1.12))}
    for s, sd in ((V(1, 1, 1), 'L'), (m, 'R')):
        segs[f'thigh_{sd}'] = (J['hip'] * s, J['knee'] * s)
        segs[f'shin_{sd}'] = (J['knee'] * s, J['ankle'] * s)
    p.w = seg_weights(v, segs, .028)
    # never let one leg pull the other
    for sd, sg in (('L', 1), ('R', -1)):
        keep = smooth(-.03, .03, v[:, 0] * sg)
        for b in (f'thigh_{sd}', f'shin_{sd}'):
            p.w[b] = p.w[b] * keep
    return [p]


# ---------------------------------------------------------------- arms (left, mirrored by the caller)
def arm_basis(d):
    out = norm(V(.77, 0, .63) - (V(.77, 0, .63) @ d) * d)
    return norm(d), out, np.cross(d, out)


def arm_ring(c, d, r, m=36, phase=0.0, sq=1.0):
    d, o, f = arm_basis(d)
    a = np.arange(m) / m * TAU + phase
    return c + r * (np.cos(a)[:, None] * o + sq * np.sin(a)[:, None] * f), a


def arm_w(p):
    """Smooth hand-over at shoulder and elbow."""
    t = (p - J['sh']) @ ARM
    e = (p - J['elbow']) @ norm(ARM + FORE)
    c, k = smooth(.05, -.05, t), smooth(-.045, .045, e)
    return {'clavicle': c * (1 - k), 'upperarm': (1 - c) * (1 - k), 'forearm': k}


def arm(right):
    out = []
    # sleeve
    n, m = 64, 48
    P = np.zeros((n, m, 3)); C = np.zeros((n, m, 3))
    for i, t in enumerate(np.linspace(0, 1, n)):
        s = -.10 + t * .47                                      # metres along the arm from the shoulder
        k = smooth(.25, .33, s)
        c = J['sh'] + ARM * min(s, .29) + FORE * max(s - .29, 0)
        d = norm(ARM * (1 - k) + FORE * k)
        r = np.interp(s, [-.10, -.04, .05, .20, .29, .33, .37], [.074, .108, .108, .090, .094, .108, .130])
        ring, a = arm_ring(c, d, r, m, sq=.95)
        cuff = smooth(.31, .37, s)
        ring = ring + d * (.075 * np.clip(np.cos(a - .5), 0, 1) ** 3 * cuff)[:, None] + (ring - c) * (.42 * np.clip(np.cos(a - .5), 0, 1) ** 4 * cuff)[:, None]
        w = np.sin(s * 150 + 2.2 * np.sin(a * 2 + 1) + 3 * noise(ring, 7)) * np.exp(-((s - .27) / .09) ** 2) * .0075
        w = w + .011 * fbm(ring, 9, 3, 2)
        P[i] = ring + norm(ring - c) * w[:, None]
        kk = np.clip(.5 + fbm(ring, 5, 3, 8), 0, 1)[:, None]
        C[i] = COAT * (1 - .5 * kk) + COATB * .5 * kk
    p = shell(P, .006, 'leather', C, J['sh'] + ARM * .15, closed_m=True)
    p.w = arm_w(p.v)
    out.append(p)
    # wrapped forearm under the bracer
    R = []
    for t in np.linspace(-.06, 1.02, 40):
        r = np.interp(t, [-.06, .3, .75, 1.02], [.060, .067, .052, .044]) + .0035 * np.abs(np.sin(t * 26))
        R.append(arm_ring(J['elbow'] + FORE * .265 * t, FORE, r, 28, sq=.92)[0])
    p = loft(np.array(R), 'leather', V(.27, .19, .17) if not right else GLOVE * .9)
    p.w = arm_w(p.v)
    out.append(p)
    # overlapping lames, each ending in a point on the outside
    cols = [(TEAL * .72, LEATHER * 1.2), (LEATHER * .95, RUST), (TEAL * .8, RUST), (V(.38, .27, .21), PINK * .75), (TEAL * .75, LEATHER * 1.2), (LEATHER * .9, V(.62, .40, .28))]
    for j in range(6):
        t0 = .22 + j * .125
        m = 44
        rr = np.interp(t0, [.2, 1], [.085, .057])
        G = np.zeros((9, m, 3)); C = np.zeros((9, m, 3)); X = np.zeros((9, m, 3))
        for i, q in enumerate(np.linspace(0, 1, 9)):
            c = J['elbow'] + FORE * (.265 * t0 + .052 * q)
            ring, a = arm_ring(c, FORE, rr * (1.0 + .02 * q) - .012 * q + .004 * np.sin(q * np.pi), m, sq=.95)
            pt = np.clip(np.cos(a - .25), 0, 1) ** 5
            G[i] = ring + FORE * (.050 * pt * q)[:, None] + (ring - c) * (.16 * pt * q ** 2)[:, None]
            G[i] += norm(ring - c) * (.0035 * np.maximum(0, np.cos((a - .25) * 6)) * np.sin(q * np.pi))[:, None]
            kk = smooth(.25, 1, q + .3 * pt - .15)
            pat = np.clip(.5 + 1.2 * fbm(ring, 16, 3, j), 0, 1)[:, None]        # worn paint, so the bands do not read as stripes
            C[i] = (cols[j][0] * (1 - kk)[:, None] + cols[j][1] * kk[:, None]) * (1 - pat * .7) + V(.36, .28, .25) * pat * .7
            X[i] = np.stack([0 * a + smooth(.8, 1, q), 0 * a + q, (np.cos(a) + 1) / 2], -1)
        out.append(shell(G, .005, 'plate', C, J['elbow'] + FORE * .15, closed_m=True, aux=X).bone('forearm'))
    for t, r in ((1.0, .052), (1.045, .050)):
        ring, _ = arm_ring(J['elbow'] + FORE * .265 * t, FORE, r, 40, sq=.92)
        out.append(tube(ring, .0055, 'metal', BRONZE if right is False else STEEL * .8, m=8, closed=True).bone('forearm'))
    # layered shoulder plates
    rs = np.random.RandomState(11 + right)
    d, o, f = arm_basis(ARM)
    for r in range(6):
        s = -.125 + r * .066
        k = r / 5
        cnt = [5, 6, 7, 7, 6, 5][r]
        for c in range(cnt):
            a = (c - (cnt - 1) / 2 + (.25 if r % 2 else -.25)) * (.46 - .01 * r) + .12
            rad = np.interp(s, [-.12, -.05, .05, .25], [.088, .124, .131, .110])
            rn = np.cos(a) * o + np.sin(a) * f
            org = J['sh'] + ARM * s + rn * (rad + .003 * (c % 2))
            dn = norm(ARM * .93 + V(0, 0, -.28) + rn * (.20 - .05 * k) + .16 * f * np.sin(a) + rs.normal(0, .05, 3))
            hue = rs.uniform()
            base = lerp(TEAL * 1.15, LEATHER * 1.0, np.clip(k * 1.1 + rs.uniform(-.3, .25), 0, 1))
            tip = lerp(PINK if hue > .45 else TEAL * 1.35, RUST * 1.05, np.clip(k + rs.uniform(-.4, .2), 0, 1))
            q = plate(org, dn, rn, .178 + rs.uniform(-.01, .03), .108 + rs.uniform(-.008, .010), base, tip, thick=.006, curl=.13 + rs.uniform(0, .10), camber=.30, ridge=.18,
                      nl=9, nw=7, seed=r * 20 + c, belly=.36, base=.6, jag=.05, hook=rs.uniform(-.05, .05))
            w = smooth(-.09, .07, s)
            q.w = {'clavicle': np.full(len(q.v), 1 - w), 'upperarm': np.full(len(q.v), w)}
            out.append(q)
    return out


def hand(right):
    out = []
    g = .0022 if right else 0
    skel = {k: c for k, c in FING.items()}

    def f(p):
        # palm: broad slab of blended capsules, with thumb and heel pads
        d = sd_capsule(p, (-.03, 0, 0), (.02, .0, 0), .024, .026)
        for k in (1, 2, 3, 4):
            r = skel[k][0]
            d = smin(d, sd_capsule(p, (.012, r[1] * .62, 0), r + V(-.004, 0, -.002), .0175, .0140 if k < 4 else .0125), .014)
        d = smin(d, sd_capsule(p, (.018, .016, -.010), skel[0][1] * .55 + skel[0][0] * .45, .018, .0165), .016)
        d = smin(d, sd_capsule(p, (.02, -.024, -.010), (.065, -.030, -.008), .0135, .012), .014)
        hollow = np.linalg.norm((p - V(.056, .000, -.034)) / V(1.5, 1.1, 1), axis=-1) - .019
        d = np.maximum(d, -hollow) * .5 + d * .5
        for k, c in skel.items():
            r0, r1 = FR[k]
            q = None
            for i in range(3):
                a, b = r0 + (r1 - r0) * i / 3, r0 + (r1 - r0) * (i + 1) / 3
                e = sd_capsule(p, c[i], c[i + 1], a, b)
                q = e if q is None else smin(q, e, .004)
                q = smin(q, np.linalg.norm(p - c[i] - V(0, 0, .0015), axis=-1) - a * 1.07, .005)     # knuckle
            d = smin(d, q, .0065)
        # tendons and creases
        for k in (1, 2, 3, 4):
            r = skel[k][0]
            d = d - .0016 * np.exp(-(sd_capsule(p, (.02, r[1] * .5, .020), r + V(0, 0, .013), 0, 0) / .004) ** 2)
        for k, c in skel.items():
            for i in (1, 2):
                ax = norm(c[i + 1] - c[i - 1])
                h = (p - c[i]) @ ax
                near = np.exp(-(np.linalg.norm(p - c[i], axis=-1) / .014) ** 2)
                d = d + .0008 * near * (np.cos(h * 1900) * np.exp(-(h / .005) ** 2))
        return d - g - .0005 * fbm(p, 160, 2)
    v, fc, _ = sculpt(f, (-.055, -.062, -.105), (.215, .125, .040), .0018)
    tipd = np.min([np.linalg.norm(v - c[3], axis=-1) for c in skel.values()], 0)
    k = smooth(.030, .004, tipd)[:, None]
    red = smooth(.2, .9, .5 + .5 * fbm(v, 45, 3))[:, None]
    col = GLOVE * (.85 + .3 * red) if right else (SKIN * (1 - .32 * red * V(.6, 1, 1.1))) * (1 - k * .75) + V(.13, .19, .28) * k * .75
    p = Part(v, fc, 'leather' if right else 'skin', col)
    segs = {'hand': (V(-.03, 0, 0), V(.075, 0, 0))}
    for kk, c in skel.items():
        for i in range(3):
            segs[f'{FNAME[kk]}{i + 1}'] = (c[i], c[i + 1])
    p.w = seg_weights(v, segs, .0045)
    p.v = hand_xf(p.v)
    out.append(p)

    def put(q, bone):
        q.v = hand_xf(q.v)
        out.append(q.bone(bone))
    for kk, c in skel.items():
        r0, r1 = FR[kk]
        d = norm(c[3] - c[2])
        up = V(0, 0, 1) if kk else norm(V(-.5, .35, .8))
        up = norm(up - (up @ d) * d)
        L = {0: .046, 4: .044}.get(kk, .038)
        put(claw(c[3] - d * .012 + up * .0012, norm(d + up * .22), -up, L, r1 * 1.05 + g, n=14, m=12, curve=1.15), f'{FNAME[kk]}3')
        if right:                                               # articulated finger lames
            for i in range(3):
                a, b = c[i], c[i + 1]
                dd = norm(b - a)
                u2 = norm(up - (up @ dd) * dd)
                rad = (r0 + (r1 - r0) * i / 3) + .0045
                sd = np.cross(dd, u2)
                Lx = np.linalg.norm(b - a)
                ph = np.linspace(-1.75, 1.75, 13)
                G = np.array([a + dd * Lx * (q * 1.02 - .10 + .16 * q * np.cos(ph)[:, None] ** 2) + (rad * (1 - .10 * q) + .0018 * np.sin(q * np.pi)) * (np.cos(ph)[:, None] * u2 + np.sin(ph)[:, None] * sd)
                              + u2 * .0022 * (np.abs(ph)[:, None] < .3) for q in np.linspace(0, 1, 7)])
                put(shell(G, .0018, 'plate', lerp(STEEL * .85, LEATHER * .9, (i + kk) % 3 / 3), a - u2), f'{FNAME[kk]}{i + 1}')
    if right:
        for r in range(4):                                      # back of hand
            for c in range(3):
                o = V(-.022 + r * .029, (c - 1) * .024 * (.8 + .1 * r), .0295 - .003 * r - .0035 * abs(c - 1))
                n = norm(V(.05, (c - 1) * .45, 1))
                q = plate(o, V(1, (c - 1) * .14, -.10), n, .052, .036, STEEL * .62, LEATHER * 1.0 if (r + c) % 2 else STEEL * .9, mat='plate', thick=.0022, curl=-.05, camber=.35, ridge=.2, seed=r * 3 + c, nl=8)
                put(q, 'hand')
    else:
        for r in range(2):
            for c in range(3):
                o = V(-.030 + r * .020, (c - 1) * .024, .0285 - .004 * abs(c - 1))
                q = plate(o, V(1, (c - 1) * .2, .02), norm(V(0, (c - 1) * .6, 1)), .045, .032, V(.55, .33, .18), BRONZE, mat='plate', thick=.0022, curl=.05, camber=.35, ridge=.2, seed=r * 3 + c, nl=8)
                put(q, 'hand')
    return out


# ---------------------------------------------------------------- legs (left)
def leg():
    out = []
    K, A = J['knee'], J['ankle']
    d = norm(A - K)
    fr = norm(V(.10, -1, 0) - (V(.10, -1, 0) @ d) * d)
    sd = np.cross(d, fr)
    L = np.linalg.norm(A - K)
    rs = np.random.RandomState(5)
    # greave: rows of feather plates wrapping the shin
    for r in range(7):
        s = -.02 + r * .058
        cnt = 7
        for c in range(cnt):
            a = (c - 3 + (.25 if r % 2 else -.25)) * .56
            c0 = K + d * s + V(0, .020 * np.sin(np.clip(s / .3, 0, 1) * np.pi), 0)
            rad = np.interp(s, [0, .12, .25, .36], [.098, .095, .082, .066])
            rn = np.cos(a) * fr + np.sin(a) * sd
            k = r / 6
            q = plate(c0 + rn * rad, norm(d + rn * .13 + rs.normal(0, .03, 3)), rn, .120, .080, lerp(TEAL * .85, LEATHER * .8, np.clip(k + rs.uniform(-.3, .3), 0, 1)),
                      lerp(RUST, PINK * .85, rs.uniform()), thick=.0045, curl=.05, camber=.30, ridge=.18, seed=100 + r * 9 + c, base=.6)
            out.append(q.bone('shin'))
    q = plate(K + fr * .086 + V(0, 0, .085), V(0, -.02, -1), fr, .18, .135, STEEL * .8, BRONZE * .8, mat='metal', thick=.007, curl=.03, camber=.42, ridge=.30, nl=12, nw=9, belly=.4, base=.35)
    q.w = {'thigh': np.full(len(q.v), .4), 'shin': np.full(len(q.v), .6)}
    out.append(q)
    for s, r in ((-.055, .103), (.345, .073)):
        a = np.arange(48) / 48 * TAU
        ring = K + d * s + r * (np.cos(a)[:, None] * fr + np.sin(a)[:, None] * sd)
        q = tube(ring, .010, 'leather', V(.36, .20, .13), m=8, closed=True, squash=.5, up=d)
        out.append(q.bone('shin' if s > 0 else 'thigh'))
    # bird foot
    ba = J['ball']
    toes = []
    for ang, tl in ((-30, .150), (0, .178), (30, .152)):
        a = np.radians(ang + 5)
        dr = V(np.sin(a), -np.cos(a), 0)
        toes.append((ba + dr * .010, dr, tl, .0265))
    toes.append((J['ankle'] + V(0, .018, -.070), norm(V(-.12, 1, 0)), .085, .023))

    def toe_pts(o, dr, tl):
        ts = np.array([0, .34, .68, 1.0])
        zz = np.array([.036, .040, .034, .024])
        return np.stack([np.append((o + dr * tl * t)[:2], z) for t, z in zip(ts, zz)])

    def f(p):
        q = smin(sd_capsule(p, A + V(0, 0, .055), A, .038, .040), sd_capsule(p, A, ba + V(0, 0, .010), .042, .036), .03)
        for o, dr, tl, r in toes:
            c = toe_pts(o, dr, tl)
            e = None
            for i in range(3):
                g = sd_capsule(p, c[i], c[i + 1], r * (1 - .13 * i), r * (1 - .13 * (i + 1)))
                e = g if e is None else smin(e, g, .01)
                e = smin(e, np.linalg.norm(p - c[i + 1] + V(0, 0, .007), axis=-1) - r * (1.08 - .13 * i), .01)     # toe pad
                # scutes over the top
                h = (p - c[i]) @ norm(c[i + 1] - c[i])
                e = e - .0016 * np.abs(np.sin(h * 210)) * smooth(.0, .02, p[..., 2] - .034)
            q = smin(q, e, .02)
        return np.maximum(q, -(p[..., 2] - .002))
    v, fc, _ = sculpt(f, (.0, -.31, -.004), (.35, .16, .215), .0042)
    k = np.clip(.5 + .8 * fbm(v, 22, 3), 0, 1)[:, None]
    p = Part(v, fc, 'scale', V(.36, .27, .25) * (1 - k * .5) + V(.21, .23, .28) * k * .5)
    p.w = seg_weights(v, {'shin': (A + V(0, 0, .1), A + V(0, 0, .02)), 'foot': (A + V(0, .06, -.07), ba), 'toes': (ba + V(0, -.02, 0), J['toe'])}, .02)
    out.append(p)
    for i, (o, dr, tl, r) in enumerate(toes):
        c = toe_pts(o, dr, tl)
        out.append(claw(c[3] - dr * .012 + V(0, 0, .006), norm(dr + V(0, 0, .42)), V(0, 0, -1) + dr * .2, .078 if i < 3 else .062, r * .66, n=16, m=12, curve=1.45).bone('toes' if i < 3 else 'foot'))
        b = 'toes' if i < 3 else 'foot'
        if i < 3:                                               # armoured toe caps
            for j in range(2):
                out.append(plate(lerp(c[0], c[1], .2 + .75 * j) + V(0, 0, .027 - .003 * j), dr + V(0, 0, -.05), V(0, 0, 1), .072, .050, STEEL * .7, BRONZE * .7, mat='metal', thick=.004, curl=-.06, camber=.5, ridge=.25, seed=j).bone(b))
    for r in range(3):
        for c in range(3):
            o = A + V((c - 1) * .024, -.036 - .030 * r, .030 - .022 * r - .006 * abs(c - 1))
            out.append(plate(o, V((c - 1) * .2, -.8, -.45), norm(V((c - 1) * .7, -.5, .8)), .062, .046, STEEL * .6, RUST * .9, mat='plate', thick=.004, curl=.02, camber=.3, ridge=.2, seed=r * 3 + c).bone('foot'))
    return out


# ---------------------------------------------------------------- jewellery
def collar():
    out = []
    B = lambda q: out.append(q.bone('chest'))

    def ring(a, grow=0.0, lift=0.0):
        """Tilted loop over the shoulders; a=0 front centre."""
        s, c = np.sin(a), np.cos(a)
        f = smooth(-1, 1, c)
        x = (.292 + grow) * np.sign(s) * np.abs(s) ** .9
        y = np.where(c > 0, -(.225 + grow) * np.abs(c) ** .85, (.185 + grow) * np.abs(c)) - .012 * np.abs(c)
        z = 1.735 - .185 * f + lift
        return np.stack([x, y, z], -1)
    a = np.linspace(-np.pi, np.pi, 160, endpoint=False)
    # main band: flat, stepped, broken into panels
    S = np.linspace(-1, 1, 9)
    P = np.stack([ring(a, .000 + .016 * s, -.026 * s) for s in S])
    N = grid_normals(P, True)
    if (N * (P - V(0, 0, 1.6))).sum() < 0:
        N = -N
    pan = (np.abs(((a * 11 / np.pi) % 1) - .5) < .42).astype(float)
    prof = np.array([.004, .010, .010, .005, .005, .005, .010, .010, .004])
    P = P + N * (prof[:, None] + .006 * pan[None] * (np.abs(S) < .5)[:, None])[..., None]
    X = np.zeros(P.shape); X[[0, 1, 2, 6, 7, 8], :, 0] = .7
    C = np.where((np.abs(S) < .5)[:, None, None], V(.44, .24, .14), BRONZE)
    B(shell(P, .009, 'metal', np.broadcast_to(C, P.shape), V(0, 0, 1.6), closed_m=True, aux=X))
    # pipes and wire
    for g, l, r, c in ((.026, -.036, .0060, BRONZE), (-.018, .030, .0055, BRONZE * .85), (.034, -.014, .0036, V(.85, .60, .34))):
        B(tube(ring(a, g + .008, l), r, 'metal', c, m=10, closed=True))
    rs = np.random.RandomState(2)
    for sg in (1, -1):
        for j in range(9):                                      # tangled cable loops at the shoulders
            t = np.linspace(0, 1, 40)
            a0, a1 = rs.uniform(.95, 1.5), rs.uniform(1.7, 2.3)
            ang = lerp(a0, a1, t)
            q = ring(sg * ang, .012, .01)
            h = np.sin(t * np.pi) ** .7
            q = q + h[:, None] * V(sg * rs.uniform(.0, .045), rs.uniform(-.03, .03), rs.uniform(.025, .075)) + (np.sin(t * TAU * rs.randint(1, 4))[:, None] * rs.uniform(-.012, .012, 3))
            B(tube(q, rs.uniform(.0028, .0050), 'metal', [BRONZE, V(.40, .24, .16), V(.78, .52, .30)][j % 3], m=7))
        for ang in (.52, .98, 1.42, 1.86, 2.3):                 # clamps with coiled wire
            c = ring(np.array(sg * ang), .008, 0); T = norm(ring(np.array(sg * ang + .01), .008) - ring(np.array(sg * ang - .01), .008))
            up = V(0, 0, 1); F = frame(T, up)
            aa = np.arange(28) / 28 * TAU
            for k in (-1, 0, 1):
                B(tube(c + T * .010 * k + (np.cos(aa)[:, None] * F[:, 1] * .024 + np.sin(aa)[:, None] * F[:, 2] * .040), .0056 if k else .0076, 'metal', BRONZE * (1.05 if k else .8), m=8, closed=True))
            B(plate(c + V(0, 0, .036), norm(V(sg * .35 * np.sin(ang), -.3 * np.cos(ang), 1)), norm(c - V(0, 0, 1.55)), .045, .022, BRONZE, V(.80, .55, .32), mat='metal', thick=.006, curl=.1, ridge=.4))
        # hanging wire, front
        t = np.linspace(0, 1, 40)
        for dz, r in ((.020, .0028), (.036, .0022)):
            q = ring(sg * lerp(.16, 1.0, t), .030, -.03) - V(0, .004, 0) - np.sin(t * np.pi)[:, None] * V(0, 0, dz)
            B(tube(q, r, 'metal', V(.82, .58, .34), m=6))
        for i, ang in enumerate((.30, .44, .60, .78)):         # little feather charms
            c = ring(np.array(sg * ang), .030, -.036)
            B(plate(c, V(sg * .15, -.05, -1), V(sg * .3, -1, .2), .075 - .008 * i, .026, BRONZE * .8, LEATHER, mat='metal', thick=.003, curl=.05, ridge=.3))
    # gem housing: hexagonal bezel, stepped rings
    G = V(0, -.252, 1.540)
    fw = norm(V(0, -1, .10)); F = frame(V(1, 0, 0), fw)          # columns: x, y(up), z(out)

    def disc(rad, zz, m, mat, col, ph=0.0, cap=True):
        aa = np.arange(m) / m * TAU + ph
        R = np.array([np.stack([r * np.cos(aa), r * np.sin(aa), 0 * aa + z], -1) for r, z in zip(rad, zz)]) @ F.T + G
        q = loft(R, mat, col)
        q.aux[:, 0] = .5
        return q
    B(disc([.060, .071, .071, .063, .055, .053], [-.035, -.028, -.004, .006, .006, -.002], 6, 'metal', BRONZE * .75, np.pi / 6))
    B(disc([.054, .054, .050, .046, .043, .042], [-.01, .009, .014, .014, .010, .002], 48, 'metal', V(.80, .50, .27)))
    B(disc([.0425, .0425, .037, .029, .027, .0265], [0, .008, .0125, .0125, .008, .002], 48, 'glow_ring', V(1, .45, .35)))
    B(disc([.027, .026, .021, .012, .003], [.0, .009, .015, .018, .019], 40, 'glow_core', V(.9, .1, .12)))
    for i in range(6):                                          # bezel studs and claws
        an = np.pi / 6 + i * np.pi / 3
        o = G + F @ V(.0615 * np.cos(an), .0615 * np.sin(an), .004)
        aa = np.arange(12) / 12 * TAU
        R = np.array([o + (np.stack([r * np.cos(aa), r * np.sin(aa), 0 * aa + z], -1) @ F.T) for r, z in ((.0075, -.004), (.0072, .003), (.005, .006), (.001, .007))])
        B(loft(R, 'metal', V(.85, .60, .35)))
    B(plate(G + F @ V(0, -.050, .006), V(0, -.10, -1), fw, .115, .030, V(.95, .55, .30), V(.75, .35, .20), mat='metal', thick=.010, curl=.02, camber=.5, ridge=.6, belly=.3, base=.35, nl=14))
    B(plate(G + F @ V(0, .055, .002), V(0, .05, 1), fw, .06, .035, BRONZE, V(.85, .55, .32), mat='metal', thick=.008, ridge=.5))
    # thin rail crossing the gem, as in the painting
    t = np.linspace(-1, 1, 30)
    B(tube(np.stack([t * .135, -.283 + .030 * t ** 2, 1.528 + .012 * t ** 2], -1), .0026, 'metal', V(.98, .75, .45), m=8))
    return out


# ---------------------------------------------------------------- beak and eyes
def beak():
    n, m = 26, 28
    t = np.linspace(0, 1, n)
    c = catmull([(0, -.170, 1.957), (0, -.205, 1.940), (0, -.232, 1.905), (0, -.234, 1.860), (0, -.214, 1.818)], n)
    T = tangents(c)
    w = np.interp(t, [0, .25, .5, .75, .92, 1], [.021, .025, .0215, .0145, .006, .0008])
    h = np.interp(t, [0, .25, .5, .75, .92, 1], [.020, .027, .025, .017, .007, .0008])
    a = np.arange(m) / m * TAU
    P = np.zeros((n, m, 3))
    for i in range(n):
        up = norm(np.cross(V(1, 0, 0), T[i])); up = up if up[1] < 0 or up[2] > .5 else -up
        x = np.sin(a) * w[i] * (1 - .28 * np.clip(np.cos(a), 0, 1))
        y = np.cos(a) * h[i] * np.where(np.cos(a) > 0, 1.05, .8)
        P[i] = c[i] + x[:, None] * V(1, 0, 0) + y[:, None] * up
    col = lerp(V(.12, .17, .24), V(.045, .07, .11), np.repeat(smooth(.0, .8, t), m)[:, None])
    p = loft(P, 'horn', V(0, 0, 0)); p.col = col; p.aux[:, 1] = np.repeat(t, m)
    q = loft(np.array([[(np.sin(b) * ww, -.196 - yy + .010 * np.cos(b) * -1, zz + .004 * np.cos(b)) for b in a] for ww, yy, zz in
                       ((.017, -.02, 1.895), (.017, .005, 1.885), (.012, .012, 1.868), (.004, .010, 1.850), (.0006, .008, 1.846))]), 'horn', V(.05, .06, .08))
    out = [p.bone('head'), q.bone('head')]
    for sg in (1, -1):                                           # nostrils
        o = V(sg * .0195, -.226, 1.928)
        aa = np.arange(14) / 14 * TAU
        out.append(tube(o + np.stack([0 * aa, .0042 * np.cos(aa), .0065 * np.sin(aa)], -1), .0014, 'horn', V(.03, .04, .06), m=6, closed=True).bone('head'))
    return out


EYE = V(.078, -.140, 1.958); EYE_R = .0400


def eye():
    """Left eyeball (uv = frontal disc), upper and lower lids."""
    n, m = 30, 48
    ph = np.linspace(.001, np.pi * .62, n); a = np.arange(m) / m * TAU
    gaze = frame(V(1, .10, 0), V(.10, -1, -.02))
    bulge = 1 + 0 * smooth(.75, .2, ph)
    P = np.stack([np.stack([np.sin(q) * np.cos(a), np.sin(q) * np.sin(a), 0 * a + np.cos(q) * b], -1) for q, b in zip(ph, bulge)]) * EYE_R
    r = np.sin(np.minimum(ph, np.pi / 2)) * .5
    uv = np.stack([np.stack([.5 + q * np.cos(a), .5 + q * np.sin(a)], -1) for q in r]).reshape(-1, 2)
    p = loft(P @ gaze.T + EYE, 'eye', V(1, 1, 1), caps=False); p.uv = uv
    out = [p.bone('head')]
    for lo in (0, 1):
        al = np.linspace(-.02, np.pi + .02, 40)
        be = np.linspace(-.55, 1.22 if not lo else .60, 14)
        A2, B2 = np.meshgrid(al, be)
        R = EYE_R * 1.045 + .0028 * smooth(.8, 1, (B2 - be[0]) / np.ptp(be))
        x = np.cos(A2); s = np.sin(A2)
        # lid sweeps from behind over the ball; the upper one slants down toward the beak
        edge = B2 + (.44 * (-x) * smooth(-.3, 1, B2) if not lo else .10 * x * smooth(-.3, 1, B2))
        y, z = -s * np.sin(edge), s * np.cos(edge) * (1 if not lo else -1)
        P = np.stack([x, y, z], -1) * R[..., None] + EYE
        q = shell(P, .003, 'skin', V(.075, .055, .06), EYE)
        out.append(q.bone('lid' if not lo else 'head'))
    return out


def mirror(ps):
    for p in ps:
        p.v = p.v * V(-1, 1, 1)
    return ps


def sided(ps, sd):
    single = {'hips', 'spine', 'chest', 'neck', 'head'}
    for p in ps:
        p.w = {k if k in single or k.startswith('coat') else f'{k}_{sd}': v for k, v in p.w.items()}
    return ps


def everything():
    def big(ps):
        for p in ps:
            p.v = head_xf(p.v)
        return ps
    out = coat() + vest() + trousers() + collar() + big(beak())
    for sd in 'LR':
        ps = sided(arm(sd == 'R') + hand(sd == 'R') + leg() + big(eye()), sd)
        out += ps if sd == 'L' else mirror(ps)
    return out
