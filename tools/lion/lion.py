"""The guardian lion's body: a carved stone hide full of curls, plus horns, teeth, claws, gold eyes and the pearl in its mouth."""
from skeleton import *
from util import *
from body import Volume, spike, horn, mirrored

STONE, JADE, DEEP, PALE, DARK = V(.40, .48, .43), V(.26, .455, .36), V(.13, .27, .22), V(.66, .70, .58), V(.17, .25, .21)
STEP = .0055
U = V(0, 0, 1)

# every curl of the coat: centre, way it faces, radius, bone. In order: brow, cheek, beard, mane rings, legs, flanks, tail


def _curls():
    h = head_xf
    out = [(h((.185, -.135, .195)), V(.45, -.75, .45), .056, 'head'), (h((.200, -.100, -.035)), V(.75, -.65, -.05), .058, 'head'), (h((.158, -.120, -.110)), V(.65, -.65, -.4), .044, 'head')]
    out += [(h((x, y, z)), V(x * 5, -.8, -.4), r, 'jaw') for x, y, z, r in ((.045, -.245, -.230, .040), (.110, -.190, -.205, .040), (.042, -.200, -.290, .036))]
    for ring, (y, R, n, r, b) in enumerate(((-.030, .255, 7, .070, 'head'), (.075, .305, 7, .086, 'head'), (.190, .310, 6, .092, 'neck'), (.305, .260, 5, .088, 'neck'))):
        for i in range(n):
            a = np.pi * (i + .5) / n                                        # half offsets, so no curl is cut by the mirror
            d = V(np.sin(a), 0, np.cos(a)); c = d * R * V(.95, 1, .98 if d[2] > 0 else 1.10) + V(0, y, .035)
            if ring > 1: c = c + V(0, -.10 * (d[2] < 0) * -d[2], 0)
            out.append((h(c), d + V(0, -.62 + .34 * ring, 0), r, b))
    out += [(h((x, y, z)), V(x * 2, 1, .35), .080, 'neck') for x, y, z in ((.090, .375, .175), (.095, .425, .010), (.090, .425, -.150))]
    out += [(J['elbow'] + V(.045, .110, .010), V(.75, .75, 0), .062, 'forearm'), (J['elbow'] + V(.030, .095, -.090), V(.7, .8, -.1), .050, 'forearm'), (J['hock'] + V(.04, .065, .055), V(.7, .8, .2), .056, 'meta'), (J['hock'] + V(.03, .055, -.035), V(.7, .8, 0), .044, 'meta')]
    for i, (x, z, r) in enumerate(((.065, .80, .066), (.115, .91, .080), (.145, 1.045, .084), (.120, 1.180, .070))):
        out.append((V(x, .67 + .035 * np.sin(i), z), V(.9, -.25, .1), r, f'tail{min(2, (i + 1) // 2)}'))
        if i < 3: out.append((V(x * .62, .765, z + .02), V(.55, .85, .1), r * .85, f'tail{min(2, (i + 1) // 2)}'))
    return out


SWIRL = [(J['sh'] + V(.075, .015, .045), V(1, -.12, .16), .135, 'upperarm'), (J['hip'] + V(.100, -.045, .015), V(1, -.05, .12), .150, 'thigh')]
CURLS = _curls()


def curl(q, c, n, r, lift=.62, turns=1.65, k=.010, deep=.17):
    """A snail-shell lock: a dome with a spiral groove cut in."""
    c, Fr = np.asarray(c, float), frame(np.asarray(n, float), V(.05, .1, 1))

    def f(p):
        u = (p - c) @ Fr; rho = np.hypot(u[..., 1], u[..., 2]) / r; th = np.arctan2(u[..., 2], u[..., 1])
        g = .5 + .5 * np.cos(th - TAU * turns * rho); return sd_ellipsoid(u, 0, (r * lift, r, r)) + deep * r * g ** 2.2 * smooth(1.25, .95, rho)
    q._put(c - r, c + r, k, f)


def sculpt_hide():
    q = Volume((0, -.95, -.02), (.52, .98, 1.46), STEP); j = J
    # torso
    q.ell((0, -.14, .64), (.220, .245, .225), .06); q.cap((0, -.05, .61), (0, .32, .60), .200, .180, .06); q.ell((0, .42, .60), (.200, .185, .195), .06); q.ell((0, -.33, .62), (.170, .130, .180), .06); q.cap((0, -.24, .74), j['head'] + V(0, .08, -.02), .205, .195, .06)
    for i in range(4): q.cap((.115, -.02 + .085 * i, .735 - .01 * i), (.185 - .006 * i, .0 + .085 * i, .585), .020, .026, .018)                    # ribs
    for i in range(9): q.ell((0, .02 + .066 * i, .815 - .003 * i - .0035 * max(0, i - 5) ** 2), (.030, .026, .034), .012)                              # beads of the spine
    # collar and bell
    c = V(0, -.255, .715); e = V(0, .90, .43); a = np.linspace(0, np.pi, 15)
    ring = c + .240 * (np.sin(a)[:, None] * V(1, 0, 0) - np.cos(a)[:, None] * e)
    for p, r in zip(ring, ring[1:]): q.cap(p, r, .026, .026, .008)
    q.ell(ring[0] + V(0, -.030, -.050), (.058, .056, .060), .010); q.cap(ring[0] + V(0, -.060, -.075), ring[0] + V(0, -.085, -.055), .006, .006, .004, cut=True)
    # legs
    cap = q.cap; L = lerp
    q.ell(j['sh'] + V(.01, .01, .02), (.105, .150, .165), .05); cap(j['sh'], j['elbow'], .128, .104, .04); cap(j['elbow'], j['wrist'], .100, .080, .03); cap(L(j['elbow'], j['wrist'], .1) + V(.015, -.03, 0), L(j['elbow'], j['wrist'], .7) + V(.01, -.030, 0), .072, .054, .016)
    q.ell(j['hip'] + V(.03, -.03, -.02), (.110, .170, .175), .05); cap(j['hip'] + V(.02, -.02, 0), j['knee'], .140, .104, .04); cap(j['knee'], j['hock'], .094, .066, .03); cap(j['hock'], j['ball'], .068, .074, .03)
    for paw, y in ((j['wrist'] * V(1, 1, 0) + V(0, -.045, .062), 1), (j['ball'] * V(1, 1, 0) + V(0, -.03, .058), .92)):
        q.ell(paw, (.100, .104 * y, .062), .03)
        for x, f in TOES: q.ell(paw + V(x, -.075 * y + f, -.018), (.034, .048, .040), .010)
    for c, n, r, _ in SWIRL: curl(q, c, n, r, .46, 1.9, .014, .20)
    # tail: a flame of locks
    cap(TAIL[0] + V(0, -.06, -.04), TAIL[1], .060, .080, .04); cap(TAIL[1], TAIL[2], .085, .095, .03); cap(TAIL[2], TAIL[3] + V(0, 0, -.02), .092, .012, .03)
    for a, b, r in (((.05, .72, 1.02), (.200, .73, 1.29), .060), ((.03, .77, .95), (.070, .930, 1.22), .060), ((.03, .68, 1.0), (.080, .540, 1.24), .054), ((.05, .70, .88), (.245, .70, 1.09), .052)): cap(a, b, r, .007, .012)
    head(q)
    for c, n, r, _ in CURLS: curl(q, c, n, r)
    m = np.nonzero(np.abs(q.d) < .03); p = np.stack(m, -1) * q.h + q.lo; q.d[m] += (.0028 * fbm(p, 9, 3) - .0016 * np.abs(noise(p, 30, 5))).astype('f')      # chisel marks
    q.d[..., :int((.004 - q.lo[2]) / q.h)] = .05                                                                                                      # flat soles
    return q.mesh()


TOES = ((-.072, .022), (-.025, .0), (.025, .0), (.072, .022))


def head(q):
    h, S = head_xf, HEAD_S
    E = lambda c, r, k=.02, **kw: q.ell(h(c), np.asarray(r) * S, k, **kw)
    C = lambda a, b, ra, rb, k=.02, **kw: q.cap(h(a), h(b), ra * S, rb * S, k, **kw)
    E((0, .06, .035), (.235, .19, .235), .04); E((0, .22, .000), (.260, .20, .275), .06); E((0, -.02, .065), (.185, .175, .155), .03)                                                          # mane, skull
    E((0, -.17, .010), (.135, .150, .080), .03); E((.062, -.265, .000), (.082, .068, .058), .014); C((.05, -.31, -.018), (.135, -.175, -.020), .030, .034, .012)      # broad muzzle and lips
    C((0, -.10, .135), (0, -.265, .080), .060, .046, .03); E((0, -.325, .066), (.050, .038, .034), .010); E((.052, -.312, .056), (.036, .036, .032), .008); E((.040, -.350, .046), (.014, .020, .011), .005, cut=True)       # nose
    for i in range(3): C((0, -.170 - .032 * i, .180 - .014 * i), (.052, -.165 - .030 * i, .150 - .014 * i), .013, .011, .006)                         # wrinkles
    E((.100, -.150, .105), (.070, .062, .062), .02); E((.104, -.190, .102), (.050, .040, .040), .006, cut=True)                                      # eye sockets
    C((.060, -.215, .130), (.150, -.170, .140), .013, .013, .006); C((.062, -.215, .070), (.148, -.172, .070), .012, .012, .006)                     # lids
    C((.030, -.215, .160), (.110, -.200, .195), .030, .036, .010); C((.110, -.200, .195), (.180, -.140, .205), .036, .030, .010)                      # rolled brows
    E((.150, -.080, .020), (.070, .090, .070), .02); C((.075, -.292, .030), (.165, -.205, .045), .016, .020, .008); C((.165, -.205, .045), (.225, -.150, .085), .020, .008, .008)      # cheeks and whiskers
    C((.110, .0, -.055), (.080, -.200, -.150), .046, .040, .02); C((.080, -.200, -.150), (0, -.258, -.165), .040, .042, .014); C((0, -.04, -.125), (0, -.20, -.165), .05, .045, .03)     # jaw
    E((0, -.15, -.082), (.090, .170, .050), .012, R=rot(V(1, 0, 0), .36), cut=True)                                                                 # mouth
    E((.215, .000, .165), (.034, .060, .078), .012, R=rot(V(0, 1, 0), .5)); E((.232, -.042, .172), (.020, .034, .052), .008, R=rot(V(0, 1, 0), .5), cut=True)      # ears


def hide_color(v):
    x = np.abs(v) * V(1, 0, 0) + v * V(0, 1, 1); n1, n2 = fbm(v, 5, 4, 2), fbm(v * V(1, 1, .4), 16, 3, 8)
    k = np.zeros(len(v))
    for c, n, r, _ in CURLS: k = np.maximum(k, smooth(r * 1.25, r * .8, np.linalg.norm(x - c, axis=1)))
    for c, n, r, _ in SWIRL: k = np.maximum(k, .55 * smooth(r * 1.15, r * .85, np.linalg.norm(x - c, axis=1)))
    k = np.clip(k * .80 + .30 * n1 + .22, 0, 1)[:, None]; c = lerp(STONE, JADE, k)
    c = lerp(c, PALE, (.35 * smooth(.25, .9, n1))[:, None]); c = lerp(c, DEEP, (.45 * smooth(.25, .0, v[:, 2]))[:, None])
    e = np.linalg.norm(x - head_xf((.104, -.185, .102)), axis=1); m = sd_ellipsoid(x, head_xf((0, -.15, -.082)), V(.085, .15, .06) * HEAD_S)
    c = lerp(c, V(.05, .10, .08), np.maximum(smooth(.075, .045, e) * .7, smooth(.02, -.01, m) * .8)[:, None])
    return np.clip(c * (1 + .10 * n2)[:, None], .02, 1)


def hide_weights(v):
    x = np.abs(v) * V(1, 0, 0) + v * V(0, 1, 1); j = J
    seg = {'hips': (V(0, .46, .60), V(0, .36, .60), .16), 'spine': (V(0, .22, .60), V(0, .08, .61), .17), 'chest': (V(0, -.08, .64), V(0, -.28, .64), .20), 'neck': (V(0, -.30, .80), V(0, -.36, .88), .20), 'head': (head_xf((0, .05, .03)), head_xf((0, -.24, .02)), .21),
           'upperarm': (j['sh'] + V(.03, 0, 0), j['elbow'], .10), 'forearm': (j['elbow'], j['wrist'], .075), 'hand': (j['wrist'] + V(0, -.02, -.05), j['paw'], .06), 'thigh': (j['hip'] + V(.03, -.02, 0), j['knee'], .11), 'shin': (j['knee'], j['hock'], .070), 'meta': (j['hock'], j['ball'], .050), 'toes': (j['ball'] + V(0, -.03, 0), j['toe'], .055)}
    for i in range(3): seg[f'tail{i}'] = (TAIL[i] + (V(0, .04, .04) if i == 0 else 0), TAIL[i + 1], .08)
    names = list(seg); D = np.stack([sd_capsule(x, *seg[n][:2], seg[n][2], seg[n][2]) for n in names], -1)
    for c, n, r, b in CURLS:                                                 # a lock moves as one piece
        if b in seg: D[:, names.index(b)] -= .10 * smooth(r * 1.5, r * .9, np.linalg.norm(x - c, axis=1))
    m = D.min(-1); s = np.array([{'hand': .02, 'meta': .025, 'toes': .02}.get(n, .045) for n in names]); w = np.exp(-(D - m[:, None]) / np.minimum(s, s[D.argmin(-1)][:, None])); w[w < .04] = 0
    out, L = {}, smooth(-.03, .03, v[:, 0])
    for i, n in enumerate(names):
        if n in CENTRE or n.startswith('tail'): out[n] = w[:, i]
        else: out[n + '_L'] = w[:, i] * L; out[n + '_R'] = w[:, i] * (1 - L)
    l = (v - j['head']) / HEAD_S; line = -.052 + (l[:, 1] + .01) * .26
    k = smooth(.012, -.012, l[:, 2] - line) * smooth(.03, -.05, l[:, 1]) * smooth(-.36, -.31, l[:, 2]) * smooth(.150, .125, np.abs(l[:, 0]))
    for n in out: out[n] = out[n] * (1 - k)
    out['jaw'] = k
    return out


def sided(ps):
    for p in ps: p.w = {(k if k in CENTRE or k.startswith('tail') else k + '_L'): w for k, w in p.w.items()}
    return ps + [mirrored(p) for p in ps]


def solids():
    h, S, one = head_xf, HEAD_S, []
    one.append(horn([h(p) for p in ((.075, -.110, .190), (.100, -.050, .285), (.135, .050, .345), (.140, .150, .360))], .036 * S, DARK * 1.2, PALE, m=10, n=20, rings=9))
    ivory = V(.80, .82, .66)
    for x, y, L in ((.020, -.300, .026), (.052, -.295, .026), (.088, -.272, .072), (.108, -.225, .028), (.116, -.180, .026)): one.append(spike(h((x, y, -.040)), V(.05, -.05, -1), V(0, 1, 0), L * S, L * .20 * S + .006, 'head', ivory, ivory, n=6, m=7, curve=.35))
    for x, y, L in ((.022, -.262, .024), (.066, -.246, .058), (.084, -.195, .026), (.090, -.150, .022)): one.append(spike(h((x, y, np.interp(y, (-.26, -.02), (-.140, -.070)))), V(.05, -.05, 1), V(0, 1, 0), L * S, L * .20 * S + .006, 'jaw', ivory, ivory, n=6, m=7, curve=.35))
    for paw, b in ((J['wrist'] * V(1, 1, 0) + V(0, -.045, .062), 'hand'), (J['ball'] * V(1, 1, 0) + V(0, -.03, .058), 'toes')):
        for x, f in TOES: one.append(spike(paw + V(x, -.110 + f, -.022), V(0, -1, .05), V(0, 0, -1), .055, .015, b, DARK, PALE, n=7, m=7, curve=.9))
    return one


def glow():
    def ball(c, r, bone, n=8, m=12):
        a = np.linspace(.02, np.pi - .02, n); b = np.arange(m) / m * TAU
        return loft(np.stack([np.sin(a)[:, None] * np.cos(b), np.sin(a)[:, None] * np.sin(b), np.cos(a)[:, None] * np.ones(m)], -1) * np.asarray(r) + c, 'glow', V(1, 1, 1)).bone(bone)
    return [ball(head_xf((.103 * s, -.180, .101)), V(.036, .034, .030) * HEAD_S, 'head') for s in (1, -1)] + [ball(head_xf((0, -.150, -.100)), V(.040, .040, .040) * HEAD_S, 'jaw')]
