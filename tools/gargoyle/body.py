"""The gargoyle's body: one sculpted hide, plus horns, claws, teeth, wings and the green fire inside him."""
import numpy as np
from bones import *
from util import *

HIDE, OCHRE, DARK, HORN = V(.265, .250, .285), V(.52, .30, .13), V(.20, .18, .22), V(.27, .25, .27)
MEMB, MEMB2, BONEY, TIP = V(.27, .34, .37), V(.40, .27, .22), V(.80, .84, .66), V(.62, .42, .22)
F = V(0, -1, 0)
STEP = .006


class Volume:
    """Left half of a distance field; each shape only touches the cells around it."""

    def __init__(s, lo, hi, step):
        s.lo, s.h = np.asarray(lo, float), step
        s.n = np.ceil((np.asarray(hi) - s.lo) / step).astype(int) + 1
        s.d = np.full(s.n, .2, 'f')

    def box(s, lo, hi):
        a = np.clip(((np.asarray(lo) - s.lo) / s.h).astype(int), 0, s.n); b = np.clip(((np.asarray(hi) - s.lo) / s.h).astype(int) + 2, 0, s.n)
        sl = tuple(slice(i, j) for i, j in zip(a, b))
        G = np.stack(np.meshgrid(*[(np.arange(i, j) * s.h + o).astype('f') for i, j, o in zip(a, b, s.lo)], indexing='ij'), -1)
        return sl, G

    def _put(s, lo, hi, k, f, cut=False):
        sl, G = s.box(np.asarray(lo) - k - .03, np.asarray(hi) + k + .03)
        if min(G.shape[:3]) == 0:
            return
        e, d = f(G).astype('f'), s.d[sl]
        s.d[sl] = -smin(-d, e, k) if cut else smin(d, e, k)

    def cap(s, a, b, ra, rb, k=.04, cut=False):
        a, b, r = np.asarray(a, float), np.asarray(b, float), max(ra, rb)
        s._put(np.minimum(a, b) - r, np.maximum(a, b) + r, k, lambda p: sd_capsule(p, a, b, ra, rb), cut)

    def ell(s, c, r, k=.04, R=None, cut=False):
        c, r = np.asarray(c, float), np.asarray(r, float); m = r.max() if R is not None else r
        s._put(c - m, c + m, k, lambda p: sd_ellipsoid((p - c) @ R if R is not None else p - c, 0, r), cut)

    def mesh(s):
        from skimage.measure import marching_cubes
        full = np.concatenate([s.d[:0:-1], s.d])
        v, f, *_ = marching_cubes(full, 0.0, spacing=(s.h,) * 3)
        return v + V(-(s.n[0] - 1) * s.h, s.lo[1], s.lo[2]), f[:, ::-1]


def sculpt_hide():
    q = Volume((0, -.95, -.02), (1.32, 2.5, 2.62), STEP)
    j = J
    # torso
    q.ell((0, .11, 1.16), (.260, .195, .18)); q.cap((0, .07, 1.22), (0, .03, 1.58), .205, .265, .08); q.ell((0, .03, 1.78), (.43, .28, .30), .08); q.ell((0, .15, 1.95), (.42, .23, .22), .08)
    q.cap((.37, .10, 1.88), (.23, .12, 1.40), .160, .075, .05)
    q.cap((.08, .06, 2.11), (.44, .03, 2.08), .145, .130, .06); q.cap((0, .02, 2.0), j['head'] + V(0, .04, .0), .24, .165, .07)
    q.cap((.06, -.14, 1.98), j['head'] + V(.10, .03, -.03), .060, .050, .020)                                          # neck cords
    q.ell((.195, -.185, 1.825), (.215, .120, .150), .016, rot(V(0, 1, 0), .22)); q.cap((.30, -.14, 1.88), (.50, -.06, 1.97), .110, .115, .03)
    for i, z in enumerate((1.625, 1.515, 1.410, 1.315)):
        q.ell((.074 - .006 * i, -.200 + .026 * i, z), (.076, .050, .054), .012)
    q.cap((0, -.13, 1.28), (0, -.03, 1.12), .10, .08, .04)
    for i in range(3):                                                                                                  # ribs and side cords
        q.cap((.265 - .012 * i, -.150 + .015 * i, 1.660 - .080 * i), (.365 - .040 * i, .04, 1.755 - .090 * i), .034, .046, .022)
    q.cap((.215, -.07, 1.46), (.20, -.03, 1.22), .080, .072, .025); q.ell((.145, .235, 1.10), (.155, .130, .16), .03)
    q.cap((.115, .32, 2.00), (.08, .24, 1.40), .078, .060, .025); q.ell((.27, .29, 1.95), (.17, .100, .16), .025)       # spinal columns, shoulder blades
    # arm
    sh, el, wr = j['sh'], j['elbow'], j['wrist']; G = 1.30; P = lambda a, b, t, o=0.: lerp(a, b, t) + np.asarray(o) * G
    cap = lambda a, b, ra, rb, k: q.cap(a, b, ra * G, rb * G, k)
    q.ell(sh + V(.055, -.005, .005), (.215, .205, .225), .028, frame(ARM, F)); cap(sh, el, .104, .080, .05)
    cap(P(sh, el, .30, V(-.012, -.072, -.012)), P(sh, el, .74, V(0, -.056, -.005)), .076, .054, .016); cap(P(sh, el, .20, V(.012, .075, 0)), P(sh, el, .80, V(.01, .058, 0)), .084, .052, .016)
    cap(P(sh, el, .34, V(.070, 0, .045)), P(sh, el, .75, V(.055, 0, .035)), .050, .036, .018); q.ell(el, (.108,) * 3, .03); cap(el, wr, .088, .060, .04)
    cap(P(el, wr, .06, V(.054, -.012, .032)), P(el, wr, .62, V(.022, -.012, .010)), .074, .036, .016); cap(P(el, wr, .08, V(-.044, .012, -.01)), P(el, wr, .66, V(-.012, .008, 0)), .070, .036, .016); cap(P(el, wr, .05, V(0, -.062, .0)), P(el, wr, .55, V(0, -.032, 0)), .054, .030, .014)
    # hand
    h = hand_xf
    q.cap(h((-.02, 0, 0)), h((.05, 0, 0)), .060, .056, .03)
    for y in (.050, .0, -.048):
        q.cap(h((.03, y * .7, 0)), h((.138, y, 0)), .036, .034, .028)
    q.cap(h((.02, .03, -.012)), h(FING[0][0]), .042, .040, .03); q.cap(h((.02, -.04, -.012)), h((.11, -.052, -.018)), .030, .026, .03)
    for k, c in enumerate(FING):
        r0, r1 = ((.040, .026) if k == 0 else (.034, .024))
        for i in range(3):
            a, b = lerp(r0, r1, i / 3), lerp(r0, r1, (i + 1) / 3); q.cap(h(c[i]), h(c[i + 1]), a * .92, b * .90, .010); q.ell(h(c[i] + V(0, 0, .005)), (a * 1.12,) * 3, .010)
        q.cap(h(c[0] * .35), h(c[0] + V(0, 0, .024)), .008, .010, .014)
    # leg
    hp, kn, hk, bl = j['hip'], j['knee'], j['hock'], j['ball']; G = 1.20; P = lambda a, b, t, o=0.: lerp(a, b, t) + np.asarray(o) * G; cap = lambda a, b, ra, rb, k: q.cap(a, b, ra * G, rb * G, k)
    cap(hp, kn, .160, .100, .05); cap(P(hp, kn, .10, V(.02, -.085, .0)), P(hp, kn, .82, V(.0, -.045, .02)), .095, .062, .022); cap(P(hp, kn, .15, V(.095, .0, .0)), P(hp, kn, .78, V(.055, 0, .0)), .085, .050, .02)
    cap(P(hp, kn, .10, V(0, .10, -.02)), P(hp, kn, .85, V(.0, .075, -.03)), .095, .055, .025); cap(P(hp, kn, .15, V(-.075, 0, -.03)), P(hp, kn, .72, V(-.050, 0, -.02)), .075, .048, .025)
    q.ell(kn + V(0, -.028, .01), (.104, .096, .110), .018); cap(kn, hk, .090, .056, .04); cap(P(kn, hk, .05, V(.018, .055, -.05)), P(kn, hk, .60, V(.008, .035, -.025)), .078, .036, .022); cap(P(kn, hk, .04, V(-.04, .02, -.02)), P(kn, hk, .5, V(-.015, .01, -.01)), .060, .034, .02)
    cap(P(kn, hk, .12, V(0, -.050, .022)), P(kn, hk, .85, V(0, -.022, .012)), .038, .024, .02); q.ell(hk + V(0, .012, .005), (.070, .076, .076), .02); cap(hk, bl + V(0, 0, .02), .056, .060, .03)
    for x in (-.030, .002, .034):
        q.cap(hk + V(x * .6, -.045, .0), bl + V(x * 1.5, -.02, .035), .016, .018, .014)
    for r0, r1, r2 in toes():
        q.cap(bl + V(0, .0, .01), r0, .050, .044, .02); q.cap(r0, r1, .043, .037, .014); q.cap(r1, r2, .037, .028, .010); q.ell(r1 + V(0, 0, .008), (.042,) * 3, .010)
    # tail
    for a, b, ra, rb in zip(TAIL, TAIL[1:], TAIL_R, TAIL_R[1:]):
        q.cap(a, b, ra, rb, .03)
    q.cap((0, .14, 1.15), TAIL[1], .165, .118, .06)
    head(q)
    # chiselled planes and folds, only near the surface
    m = np.nonzero(np.abs(q.d) < .035); p = np.stack(m, -1) * q.h + q.lo
    face = np.exp(-(np.linalg.norm(p - head_xf(V(0, -.12, 0)), axis=1) / .30) ** 4)
    folds = 1 - np.abs(noise(p * V(1, 1, 1.7) + .05 * noise(p, 5)[:, None], 9)); amp = 1 - .72 * face
    q.d[m] += (amp * (.0045 * fbm(p, 8, 3) + .0060 * smooth(.80, 1.0, folds) - .0030 * np.abs(noise(p, 26, 5)))).astype('f')
    return q.mesh()


def toes():
    b = J['ball']
    for x, y in ((-.36, -1), (.06, -1.05), (.48, -.92)):
        d = unit(x, y, 0); yield b + d * .05 + V(0, 0, .005), b + d * .135 + V(0, 0, -.018), b + d * .205 + V(0, 0, -.044)


def head(q):
    h, S = head_xf, HEAD_S
    E = lambda c, r, k=.02, **kw: q.ell(h(c), np.asarray(r) * S, k, **kw)
    C = lambda a, b, ra, rb, k=.02, **kw: q.cap(h(a), h(b), ra * S, rb * S, k, **kw)
    E((0, .0, .060), (.138, .15, .108), .04); C((0, -.10, .025), (0, -.205, .006), .086, .066, .03)
    C((.075, -.11, .0), (.115, .0, .02), .040, .050, .03)
    C((.014, -.212, .066), (.142, -.118, .132), .034, .036, .012); C((.0, -.13, .115), (.0, -.215, .062), .030, .022, .015)     # scowl
    C((.064, -.186, .000), (.140, -.075, .040), .032, .040, .012); C((.050, -.215, .018), (.100, -.120, -.020), .013, .015, .008); E((.0, -.268, .030), (.036, .030, .024), .012); E((.026, -.258, .022), (.020, .024, .018), .008)
    C((.030, -.245, -.022), (.088, -.120, -.030), .022, .026, .012); C((.028, -.200, .035), (.050, -.235, -.005), .012, .012, .008)
    C((.092, .010, -.045), (.052, -.205, -.168), .036, .026, .016); C((.052, -.205, -.168), (0, -.232, -.176), .027, .030, .012); C((0, -.03, -.115), (0, -.20, -.178), .034, .026, .02)
    C((.0, .04, -.07), (0, -.02, -.10), .06, .05, .04)
    E((.0, -.13, -.088), (.056, .115, .036), .010, R=rot(V(1, 0, 0), .33), cut=True)                                          # maw
    E((.066, -.196, .037), (.036, .034, .017), .008, R=rot(V(0, 1, 0), -.45), cut=True); E((.017, -.292, .024), (.0085, .012, .0075), .005, cut=True)


def hide_color(v):
    n1, n2 = fbm(v, 4, 4, 2), fbm(v * V(1, 1, .35), 14, 3, 8)
    j = J; x = np.abs(v) * V(1, 0, 0) + v * V(0, 1, 1)
    t = lambda a, b: np.clip(((x - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 3)
    near = lambda a, b, r: smooth(r, r * .55, sd_capsule(x, a, b, 0, 0))
    k = near(j['knee'], j['hock'], .24) * .55 + near(j['hock'], j['toe'], .22) * .75 + near(j['elbow'], hand_xf((.3, 0, 0)), .26) * smooth(.45, 1.25, t(j['elbow'], j['wrist'])) * .85
    k = np.maximum(k, smooth(.45, 1.55, v[:, 1]) * .95 * (v[:, 2] < 1.1)); k = np.maximum(k, near(head_xf((0, -.2, -.17)), head_xf((0, -.26, -.17)), .16) * .55)
    k = np.clip(k * (1 + .7 * n1) + .16 * smooth(.1, .8, n1), 0, 1)[:, None]
    c = lerp(HIDE, OCHRE, k) * (1 + .12 * n2)[:, None]
    belly = (smooth(-.02, -.2, v[:, 1]) * smooth(1.2, 1.4, v[:, 2]) * smooth(.3, .1, np.abs(v[:, 0])) * smooth(2.0, 1.85, v[:, 2]))[:, None]
    c = lerp(c, V(.46, .35, .33), .40 * belly)
    e = np.linalg.norm(x - head_xf((.062, -.18, .044)), axis=1); m = sd_ellipsoid(x, head_xf((0, -.13, -.088)), V(.07, .14, .07) * HEAD_S)
    c = lerp(c, V(.12, .20, .18), np.maximum(smooth(.055, .025, e) * .8, smooth(.03, -.01, m) * .75)[:, None])
    return np.clip(c, .02, 1)


def hide_weights(v):
    x = np.abs(v) * V(1, 0, 0) + v * V(0, 1, 1)
    j = J; hx = hand_xf
    seg = {'hips': (V(0, .11, 1.10), V(0, .11, 1.24), .17), 'spine': (V(0, .08, 1.38), V(0, .06, 1.56), .19), 'chest': (V(0, .05, 1.76), V(0, .06, 1.98), .32), 'neck': (V(0, -.13, 2.04), V(0, -.24, 2.08), .15), 'head': (head_xf((0, 0, .04)), head_xf((0, -.22, .02)), .13),
           'clavicle': (V(.26, .02, 2.0), V(.40, .0, 2.0), .12), 'upperarm': (lerp(j['sh'], j['elbow'], .10), j['elbow'], .135), 'forearm': (j['elbow'], j['wrist'], .10), 'hand': (j['wrist'], hx((.115, 0, 0)), .055),
           'thigh': (lerp(j['hip'], j['knee'], .22), j['knee'], .145), 'shin': (j['knee'], j['hock'], .085), 'meta': (j['hock'], j['ball'], .055), 'toes': (j['ball'] + V(0, -.05, -.01), j['toe'], .06)}
    soft = {'hand': .02, 'meta': .03, 'toes': .025, 'head': .04, 'neck': .05}
    for k, c in enumerate(FING):
        for i in range(3):
            seg[f'{FNAME[k]}{i + 1}'] = (hx(c[i]), hx(c[i + 1]), .030); soft[f'{FNAME[k]}{i + 1}'] = .010
    for i in range(7):
        seg[f'tail{i}'] = (TAIL[i] + (V(0, .10, -.06) if i == 0 else 0), TAIL[i + 1], TAIL_R[i] * .95)
    names = list(seg); D = np.stack([sd_capsule(x, *seg[n][:2], seg[n][2], seg[n][2]) for n in names], -1)
    m = D.min(-1); s = np.array([soft.get(n, .055) for n in names]); w = np.exp(-(D - m[:, None]) / np.minimum(s, s[D.argmin(-1)][:, None])); w[w < .04] = 0
    out = {}
    L = smooth(-.03, .03, v[:, 0])
    for i, n in enumerate(names):
        if n in ('hips', 'spine', 'chest', 'neck', 'head') or n.startswith('tail'):
            out[n] = w[:, i]
        else:
            out[n + '_L'] = w[:, i] * L; out[n + '_R'] = w[:, i] * (1 - L)
    # jaw: everything under the line of the open mouth, ahead of the hinge
    l = (v - j['head']) / HEAD_S; line = -.055 + (l[:, 1] + .01) * .22
    k = smooth(.012, -.012, l[:, 2] - line) * smooth(.045, -.045, l[:, 1]) * smooth(-.30, -.24, l[:, 2]) * smooth(.17, .14, np.abs(l[:, 0]))
    for n in out:
        out[n] = out[n] * (1 - k)
    out['jaw'] = k
    return out


# ---------------------------------------------------------------- solids
def horn(pts, r, col=HORN, tip=TIP, m=14, n=40, rings=16, amp=.07, bone='head', p=1.25):
    c = catmull(pts, n); t = np.linspace(0, 1, n); a = np.arange(m) / m * TAU
    T = tangents(c); Fr = frame(T, np.broadcast_to(V(.13, 1, .2), T.shape))
    rad = r * (1 - t ** p) + .0012; ring = 1 + amp * (np.abs(np.sin(t * np.pi * rings)) ** .6 - .6) * (1 - t)
    prof = (1 + .10 * np.cos(a * 3))[None] * (rad * ring)[:, None]
    P = c[:, None] + prof[..., None] * (np.cos(a)[None, :, None] * Fr[:, None, :, 1] + np.sin(a)[None, :, None] * Fr[:, None, :, 2])
    col = np.repeat(lerp(np.asarray(col), np.asarray(tip), smooth(.45, 1, t)[:, None]), m, 0)
    q = loft(P, 'horn', V(0, 0, 0)); q.col = col; q.aux[:, 1] = np.repeat(t, m)
    return q.bone(bone)


def spike(base, d, bend, L, r, bone, col=HORN, tip=TIP, **kw):
    q = claw(np.asarray(base, float) - norm(np.asarray(d, float)) * L * .15, d, bend, L * 1.15, r, col, tip, **kw)
    return q.bone(bone)


def solids():
    """Left-side pieces, then centre pieces."""
    h, S, one, mid = head_xf, HEAD_S, [], []
    hp = lambda *p: [h(q) for q in p]
    one.append(horn(hp((.062, -.060, .125), (.105, -.045, .235), (.160, .030, .365), (.170, .105, .500), (.130, .130, .640)), .047 * S))
    one.append(horn(hp((.105, -.015, .095), (.185, .000, .130), (.285, .045, .160), (.360, .055, .250), (.385, .030, .345)), .034 * S, rings=13))
    one.append(horn(hp((.095, .06, .10), (.165, .12, .165), (.215, .205, .205), (.235, .29, .275)), .022 * S, rings=9, n=26, m=10))
    for (a, d, L, r) in (((.070, -.150, .125), (.3, -.35, 1), .055, .014), ((.112, -.105, .140), (.6, -.2, 1), .070, .016), ((.108, -.03, -.03), (1, -.05, -.35), .075, .017), ((.085, -.085, -.10), (.9, -.25, -.6), .055, .013), ((.045, -.205, -.19), (.25, -.35, -1), .060, .014)):
        one.append(spike(h(a), V(*d), V(0, 1, .4), L * S, r * S, 'jaw' if a[2] < -.05 else 'head', n=9, m=8))
    mid.append(spike(h((0, -.235, -.20)), V(0, -.35, -1), V(0, 1, 0), .095 * S, .019 * S, 'jaw', n=10, m=8))
    # ears
    e = plate(h((.112, .015, .055)), V(.86, .42, .42), V(.25, -.9, .35), .25 * S, .115 * S, HIDE * .9, OCHRE * .75, 'hide2', .010, .12, -.55, 0, 16, 9, belly=.30, base=.55, tip=.9, hook=.10); one.append(e.bone('head'))
    # teeth
    for y, x, L in ((-.262, .016, .026), (-.252, .040, .058), (-.222, .060, .030), (-.190, .072, .038), (-.158, .080, .026), (-.128, .086, .024)):
        one.append(spike(h((x, y + .010, -.036)), V(.10, -.12, -1), V(0, 1, .0), L * S, L * .22 * S + .003, 'head', BONEY, BONEY * 1.1, n=8, m=8, curve=.35))
    for y, x, L in ((-.238, .014, .026), (-.224, .043, .064), (-.188, .056, .028), (-.155, .066, .032), (-.122, .074, .022)):
        z = np.interp(y, (-.232, .01), (-.150, -.030)); one.append(spike(h((x, y + .008, z)), V(.12, -.10, 1), V(0, 1, .0), L * S, L * .22 * S + .003, 'jaw', BONEY, BONEY * 1.1, n=8, m=8, curve=.35))
    # claws
    for k, c in enumerate(FING):
        d = hand_d(c[3] - c[2]); one.append(spike(hand_xf(c[3]), d, -HF[:, 2], .125 if k else .105, .024, f'{FNAME[k]}3', DARK * 1.2, TIP, n=14, m=10, curve=.85))
    for a, b, c in toes():
        one.append(spike(c + V(0, 0, .010), norm(V(*(c - b)[:2], .010)), V(0, 0, -1), .125, .027, 'toes', DARK * 1.2, TIP, n=14, m=10, curve=.62))
    one.append(spike(J['hock'] + V(0, .068, .03), V(0, 1, .35), V(0, 0, 1), .13, .026, 'meta', n=10, m=8)); one.append(spike(J['ball'] + V(-.02, .045, .02), V(-.1, 1, -.1), V(0, 0, -1), .09, .02, 'meta', DARK * 1.2, TIP, n=10, m=8))
    # spurs along elbows, shoulders and shins
    for t, L in ((-.02, .15), (.16, .11), (.32, .08)):
        one.append(spike(lerp(J['elbow'], J['wrist'], t) + V(.03, .090, .0), V(.25, 1, .15), V(0, 0, 1), L, .026 * (L / .13), 'forearm', n=10, m=8))
    for o, d, L in ((V(.07, .02, .215), V(.35, .15, 1), .12), (V(.175, .03, .155), V(.9, .2, .8), .10), (V(-.09, .07, .20), V(-.1, .4, 1), .10)):
        one.append(spike(J['sh'] + o, d, V(0, 1, 0), L, .026, 'clavicle', n=10, m=8))
    one.append(spike(J['knee'] + V(.0, -.112, .03), V(.05, -1, .35), V(0, 0, 1), .085, .026, 'shin', n=10, m=8))
    # ridge down the spine and tail
    ridge = [(V(0, .13, 2.23), 'chest', .10), (V(0, .29, 2.13), 'chest', .15), (V(0, .37, 1.98), 'chest', .17), (V(0, .375, 1.82), 'chest', .16), (V(0, .30, 1.67), 'spine', .14), (V(0, .27, 1.53), 'spine', .12), (V(0, .265, 1.40), 'spine', .11), (V(0, .29, 1.28), 'hips', .10)]
    c = catmull(TAIL, 60); T = tangents(c); s = np.linspace(0, 7, 60)
    for u in np.linspace(.25, 6.6, 15):
        i = int(np.argmin(np.abs(s - u))); up = norm(np.cross(T[i], V(1, 0, 0)));  up = up if up[2] > 0 else -up
        ridge.append((c[i] + up * np.interp(u, range(8), TAIL_R) * .92, f'tail{min(6, int(u))}', lerp(.105, .035, u / 7)))
    for p, b, L in ridge:
        out = V(0, 1, .55) if not b.startswith('tail') else V(0, .7, .75)
        mid.append(spike(p, out, V(0, .3, -1) if not b.startswith('tail') else V(0, 1, -.2), L, L * .24, b, n=10, m=8, flat=.55))
    return one, mid


hand_d = lambda d: norm(np.asarray(d) @ HF.T)


def glow():
    h, S, out = head_xf, HEAD_S, []
    def ball(c, r, bone, R=np.eye(3), n=12, m=18):
        a = np.linspace(.02, np.pi - .02, n); b = np.arange(m) / m * TAU
        P = np.stack([np.sin(a)[:, None] * np.cos(b), np.sin(a)[:, None] * np.sin(b), np.cos(a)[:, None] * np.ones(m)], -1) * np.asarray(r) @ np.asarray(R).T + c
        return loft(P, 'glow', V(1, 1, 1)).bone(bone)
    for sg in (1, -1):
        out.append(ball(h((.067 * sg, -.167, .036)), V(.026, .014, .0095) * S, 'head', rot(V(0, 1, 0), -.45 * sg)))
    out.append(ball(h((0, -.040, -.078)), V(.040, .030, .022) * S, 'head', rot(V(1, 0, 0), .33)))
    return out


# ---------------------------------------------------------------- wings
def wing():
    """Arm, fingers and four panels of ragged skin for the left wing."""
    out = []
    def limb(c, r, wts, m=14, col=(HIDE, OCHRE * .85), knots=0.0):
        n = len(c); t = np.linspace(0, 1, n); a = np.arange(m) / m * TAU; T = tangents(c); Fr = frame(T, np.broadcast_to(V(.1, 1, .1), T.shape))
        k = 1 + .10 * np.cos(a * 2)[None] + knots * noise(np.stack([np.cos(a)[None] * np.ones((n, 1)), np.sin(a)[None] * np.ones((n, 1)), t[:, None] * n * .25 * np.ones(m)], -1), 1.0, 3)
        P = c[:, None] + (r[:, None] * k)[..., None] * (np.cos(a)[None, :, None] * Fr[:, None, :, 1] + np.sin(a)[None, :, None] * Fr[:, None, :, 2])
        q = loft(P, 'hide', V(0, 0, 0)); q.col = np.repeat(lerp(col[0], col[1], t[:, None]), m, 0); q.w = {b: np.repeat(w, m) for b, w in wts(t).items()}; q.aux[:, 1] = np.repeat(t, m); out.append(q)
    A, B, C = WING; n = 46
    arm = catmull(np.array([A + V(-.10, -.06, -.12), A, lerp(A, B, .5) + V(-.02, .02, .03), B, lerp(B, C, .5) + V(-.02, .03, 0), C]), n); t = np.linspace(0, 1, n)
    r = np.interp(t, (0, .2, .38, .52, .60, .68, .85, .95, 1), (.17, .155, .135, .085, .100, .100, .070, .075, .055))
    limb(arm, r, lambda t: {'chest': smooth(.22, .08, t), 'whum': smooth(.08, .22, t) * smooth(.64, .56, t), 'wfore': smooth(.56, .64, t)}, 20, (HIDE, HIDE * .95), .10)
    out.append(spike(C + V(.0, -.02, .02), V(.10, -.35, 1), V(-.2, -1, 0), .22, .036, 'wfore', DARK * 1.2, TIP, n=16, m=10, curve=1.0)); out.append(spike(B + V(-.02, .05, -.03), V(-.2, 1, -.5), V(0, 0, 1), .14, .03, 'whum', n=10, m=8))
    fw = lambda i: (lambda t: {f'wf{i}a': smooth(.60, .42, t), f'wf{i}b': smooth(.42, .60, t)})
    for i in range(4):
        t = np.linspace(0, 1, 30); joint = 1 + .32 * np.exp(-((t - .5) / .035) ** 2) + .25 * np.exp(-(t / .05) ** 2)
        limb(wing_finger(i, t), (lerp(.036, .008, t ** .8) - .002 * i) * joint, fw(i), 10, (HIDE * .85, OCHRE * .8), .05)
        d = norm(WTIP[i] - wing_finger(i, .93)); out.append(spike(WTIP[i], d, V(0, 0, -1), .10, .011, f'wf{i}b', DARK, TIP, n=8, m=7))
    NT, NS = 34, 26; t, s = np.meshgrid(np.linspace(0, 1, NT), np.linspace(0, 1, NS), indexing='ij')

    def panel(fa, fb, wa, wb, top, scallop, billow, seed):
        rag = noise(np.stack([s * 9, s * 0 + seed, s * 0], -1), 1.0, seed) * .040 + np.abs(noise(np.stack([s * 23, s * 0, s * 0 + seed], -1), 1.0, 5)) * .035
        u = t * (1 - (scallop * np.sin(np.pi * s) ** .75 + rag * np.sin(np.pi * s) ** .5) * t ** 3)
        P = fa(u) * (1 - s)[..., None] + fb(u) * s[..., None] + (top(s) - (fa(u * 0) * (1 - s)[..., None] + fb(u * 0) * s[..., None])) * (np.clip(1 - u, 0, 1) ** 1.5)[..., None]
        P = P + V(0, 1, 0) * (billow * np.sin(np.pi * s) * np.sin(np.pi * np.clip(u, 0, 1) * .8 + .2) + .010 * np.sin(s * 40 + 6 * u) * u * np.sin(np.pi * s))[..., None]
        edge = np.maximum(smooth(.86, 1, t), .7 * np.maximum(smooth(.12, 0, s), smooth(.88, 1, s)))
        c = lerp(MEMB, MEMB2, (np.clip(.60 * edge + .30 * fbm(P, 3, 3, seed), 0, 1))[..., None]) * (1 + .25 * noise(P * V(1, 1, 1), 7, seed))[..., None]
        q = Part(P.reshape(-1, 3), [list(k) for k in grid_faces(NT, NS)], 'membrane', c.reshape(-1, 3), aux=np.stack([edge, t, s], -1).reshape(-1, 3)); w = {}
        for k, side in ((1 - s, wa), (s, wb)):
            for b, x in side(u, s).items():
                w[b] = w.get(b, 0) + (k * x)
        q.w = {b: x.reshape(-1) for b, x in w.items()}; out.append(q)
    F2 = lambda i: (lambda u, s: fw(i)(u)); at_wrist = lambda s: np.broadcast_to(C, s.shape + (3,))
    for i, sc in enumerate((.30, .26, .24)):
        panel(lambda u, i=i: wing_finger(i, u), lambda u, i=i: wing_finger(i + 1, u), F2(i), F2(i + 1), at_wrist, sc, .07, i + 1)
    flank = lambda u: lerp(V(.10, .25, 1.92), V(.10, .24, 1.30), np.asarray(u, float)[..., None])
    top = lambda s: np.stack([np.interp(s, (0, .5, 1), c) for c in zip(C, B, V(.10, .25, 1.92))], -1)
    near = lambda u, s: np.clip(1 - u, 0, 1) ** 1.6 * np.sin(np.pi * np.clip(s, 0, 1)) ** .5
    panel(lambda u: wing_finger(3, u), flank, lambda u, s: {**{b: x * (1 - near(u, s)) for b, x in fw(3)(u).items()}, 'wfore': near(u, s) * smooth(.62, .38, s), 'whum': near(u, s) * smooth(.38, .62, s)},
          lambda u, s: {'chest': 1 - near(u, s), 'wfore': near(u, s) * smooth(.62, .38, s), 'whum': near(u, s) * smooth(.38, .62, s)}, top, .20, .10, 5)
    # skin in front of the elbow
    a, b = lerp(A, B, .1), lerp(B, C, .92); P = np.stack([lerp(lerp(A, B, k), lerp(C, B, k), 0) for k in np.linspace(0, 1, 12)])
    k, e = np.meshgrid(np.linspace(0, 1, 12), np.linspace(0, 1, 18), indexing='ij')
    chord = lerp(a, b, e[..., None]) + V(0, 0, -1) * (.10 * np.sin(np.pi * e))[..., None]; bone = np.stack([np.interp(e, (0, .5, 1), c) for c in zip(a, B, b)], -1)
    P = lerp(bone, chord, k[..., None]); out.append(Part(P.reshape(-1, 3), [list(q) for q in grid_faces(12, 18)], 'membrane', lerp(MEMB, MEMB2, .3), aux=np.stack([smooth(.8, 1, k), k, e], -1).reshape(-1, 3), weights={'whum': smooth(.65, .35, e).reshape(-1), 'wfore': smooth(.35, .65, e).reshape(-1)}))
    return out


def mirrored(p):
    v = p.v * V(-1, 1, 1); q = Part(v, [list(f)[::-1] for f in p.f], p.mat, p.col, p.uv, p.aux)
    q.w = {(k[:-2] + '_R' if k.endswith('_L') else k): w for k, w in p.w.items()}
    return q


def sided(ps):
    bare = ('hips', 'spine', 'chest', 'neck', 'head', 'jaw')
    for p in ps:
        p.w = {(k if k in bare or k.startswith('tail') else k + '_L'): w for k, w in p.w.items()}
    return ps + [mirrored(p) for p in ps]
