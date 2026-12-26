"""The gargoyle's poses and moves. Each clip keys the whole body; the game cross-fades between them."""
import bpy, numpy as np
from mathutils import Matrix
from bones import *
from util import *

FPS = 30
BONES = bones()
M = np.diag([-1., 1, 1])
RX, RY, RZ = (lambda a: rot(V(1, 0, 0), a)), (lambda a: rot(V(0, 1, 0), a)), (lambda a: rot(V(0, 0, 1), a))
aim = lambda d0, o0, d1, o1: frame(d1, o1) @ frame(d0, o0).T
OUT0, CURL = HF[:, 2], norm(np.cross(HF[:, 2], HF[:, 0]))
WALK_T, WALK_SPEED, SIDE_T, SIDE_SPEED = 39 / FPS, 1.55, .72, 1.9
WD = [norm(WING[1] - WING[0]), norm(WING[2] - WING[1])] + [norm(WTIP[i] - WING[2]) for i in range(4)]
FOLD = [unit(.46, .66, .34), unit(.10, .16, 1), unit(.22, .46, -1), unit(.12, .34, -1), unit(.02, .24, -1), unit(-.08, .14, -1)]


class Pose:
    """G[b] = rotation of bone b away from rest, in character space."""
    bones = BONES

    def __init__(s):
        s.rel, s.abs, s.hip = {}, {}, V(0, 0, 0)

    def solve(s):
        G, H = {}, {}
        for b, (p, h, t) in s.bones.items():
            if p is None:
                G[b], H[b] = np.eye(3), h; continue
            H[b] = H[p] + G[p] @ (h - s.bones[p][1]) + (s.hip if b == 'hips' else 0)
            a = s.abs.get(b); G[b] = G[p] @ s.rel.get(b, np.eye(3)) if a is None else a(H, G) if callable(a) else a
        return G, H

    def side(s, sd, b, R, absolute=False):
        """Authored for the left side, mirrored for the right."""
        (s.abs if absolute else s.rel)[f'{b}_{sd}'] = R if sd == 'L' else M @ R @ M

    def torso(s, lean=0., twist=0., tilt=0., hips=0.):
        s.rel['hips'] = RX(hips) @ RZ(-twist * .3) @ RY(tilt); s.rel['spine'] = RX(lean * .5) @ RZ(twist * .5); s.rel['chest'] = RX(lean * .5) @ RZ(twist * .6) @ RY(-tilt * .6)

    def head(s, yaw=0., pitch=0., roll=0., jaw=.15):
        s.rel['neck'] = RZ(yaw * .5) @ RX(pitch * .5); s.rel['head'] = RZ(yaw * .5) @ RX(pitch * .5) @ RY(roll); s.rel['jaw'] = RX(-.46 * (1 - jaw))

    def arm(s, sd, keys, curl=.35, spread=.10, shrug=0.):
        """keys: [(weight, (upper arm, forearm, hand, back of hand))]"""
        up, fore, hand, back = [norm(sum(w * np.asarray(k[i], float) for w, k in keys)) for i in range(4)]
        s.side(sd, 'clavicle', RY(-shrug)); s.side(sd, 'upperarm', aim(ARM, OUT0, up, V(.8, .1, .6)), True)
        s.side(sd, 'forearm', aim(FORE, OUT0, fore, norm(OUT0 * .3 + norm(back) * .7)), True); s.side(sd, 'hand', aim(FORE, OUT0, hand, back), True)
        for k, n in enumerate(FNAME):
            for i in range(3):
                R = rot(CURL, curl * (.55 if k == 0 else [.75, 1.1, .8][i]))
                s.side(sd, f'{n}{i + 1}', rot(HF[:, 2], (spread * (2 - k) * (1 if HF[1, 1] < 0 else -1)) if k and i == 0 else 0) @ R)

    def leg(s, sd, ball, pitch=0., toe=0., yaw=.12):
        """Two-bone reach from hip to hock; pitch raises the heel over the ball of the foot."""
        S = V(1 if sd == 'L' else -1, 1, 1); l1, l2 = np.linalg.norm(J['knee'] - J['hip']), np.linalg.norm(J['hock'] - J['knee'])
        T = RZ(yaw) @ RX(pitch); hock = np.asarray(ball, float) + T @ (J['hock'] - J['ball'])

        def bend(H):
            h = H[f'thigh_{sd}'] * S; v = hock - h; D = np.clip(np.linalg.norm(v), .12, (l1 + l2) * .998); d = norm(v)
            ca = np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1); pole = V(.42, -1, .1); pole = norm(pole - (pole @ d) * d)
            k = h + l1 * (ca * d + np.sqrt(1 - ca ** 2) * pole); return norm(k - h), norm(h + d * D - k), pole
        mk = (lambda R: R) if sd == 'L' else (lambda R: M @ R @ M); d1, d2, fw = norm(J['knee'] - J['hip']), norm(J['hock'] - J['knee']), V(0, -1, 0)
        s.abs[f'thigh_{sd}'] = lambda H, G: mk(aim(d1, fw, bend(H)[0], bend(H)[2])); s.abs[f'shin_{sd}'] = lambda H, G: mk(aim(d2, fw, bend(H)[1], bend(H)[2]))
        s.abs[f'meta_{sd}'] = mk(T); s.abs[f'toes_{sd}'] = mk(RZ(yaw) @ RX(toe))

    def tail(s, up=0., sway=0., t=0., wave=.0, curl=0.):
        """up lifts the whole tail; wave runs a swish down its length."""
        for i in range(7):
            s.rel[f'tail{i}'] = RX((up if i < 2 else 0) + curl * (i / 6)) @ RZ(sway * .3 + wave * np.sin(TAU * t - i * .75) * (.4 + .12 * i))

    def wings(s, fold=0., lift=0., sweep=0., tip=0., cup=0., trail=0.):
        """fold 0 spread .. 1 wrapped; lift raises, tip bends the outer wing further, cup curls the fingers."""
        for sd in 'LR':
            n0, n1 = V(0, 1, 0), V(-.80, .57, 0); N = norm(n0 * (1 - fold) + n1 * fold)
            for i, (b, d0, d1) in enumerate(zip(('whum', 'wfore', 'wf0a', 'wf1a', 'wf2a', 'wf3a'), WD, FOLD)):
                k = smooth(0, 1, fold) if i > 1 else fold; d = norm(d0 * (1 - k) + d1 * k); a = lift + (tip if i else 0) * (1 if i == 1 else 1.5) - (trail * (i - 1) * .3 if i > 1 else 0)
                R = RZ(sweep * (1 if i < 2 else 1.3)) @ RY(-a); s.side(sd, b, aim(d0, n0, R @ d, R @ N), True)
            for i in range(4):
                s.side(sd, f'wf{i}b', RX(cup * (1 - .3 * fold)) @ RY(.12 * fold))


HANG = ((.62, .05, -.78), (.22, -.62, -.75), (.10, -.72, -.68), (.86, -.30, .30))
BACK = ((.80, .55, .25), (.55, -.55, .62), (.35, -.60, .70), (.55, .60, .45))
ACROSS = ((.05, -.95, -.25), (-.62, -.75, -.25), (-.80, -.50, -.30), (.35, -.75, .55))
WIDE = ((.92, -.18, .12), (.55, -.70, .30), (.40, -.75, .45), (.35, .45, .75))
HIGH = ((.55, .10, .95), (.05, -.20, 1), (-.05, -.55, .85), (.15, .70, .65))
DOWN = ((.28, -.80, -.50), (.02, -.60, -.85), (.0, -.75, -.65), (.35, -.60, .75))
BRACE = ((.30, -.62, -.70), (-.12, -.22, -1), (-.10, -.85, -.35), (.30, -.35, .90))
CLAW = ((.42, -.78, .18), (.12, -1, .02), (.05, -1, -.18), (.30, .15, .95))
B0 = J['ball']


def stance(p, dip=.10, wide=.05, stag=.10, fwd=0., heel=0.):
    p.hip = V(0, -fwd, -dip); p.leg('L', B0 + V(wide, -stag, 0), heel, 0, .16); p.leg('R', B0 + V(wide, stag, 0), heel, 0, .22)


def perch(t):
    p = Pose(); p.hip = V(0, .10, -.50); p.torso(.40, 0, 0, .28); p.head(.0, -.48, .06, .10)
    for sd in 'LR':
        p.leg(sd, B0 + V(.05, -.05, 0), -.05, 0, .30); p.arm(sd, [(1, BRACE)], .50, .10, .12)
    p.tail(-.12, .9, 0, 0, .10); p.wings(1); return p


def blend(a, b, k):
    """Per-bone blend of two solved poses."""
    from mathutils import Quaternion
    if k <= 0: return a
    if k >= 1: return b
    (Ga, _), (Gb, _) = a.solve(), b.solve(); p = type(a)(); p.hip = lerp(a.hip, b.hip, k)
    for n in p.bones:
        q = Matrix(Ga[n].tolist()).to_quaternion().slerp(Matrix(Gb[n].tolist()).to_quaternion(), float(k)); p.abs[n] = np.array(q.to_matrix())
    return p


READY = ((.66, -.34, -.60), (.20, -.92, -.10), (.08, -.95, -.05), (.62, -.10, .70))


def idle(t):
    """Never at rest: rocks from foot to foot, rolls his shoulders, flexes his claws and lashes his tail."""
    w = TAU * t; b = np.sin(2 * w); sway = np.sin(w); snap = smooth(.30, .36, t) * (1 - smooth(.62, .70, t)); p = Pose(); stance(p, .155 + .022 * b, .09, .13); p.hip = p.hip + V(.075 * sway, .02 * np.cos(w), 0)
    p.leg('L', B0 + V(.09, -.13, 0), .16 * max(0, -sway), 0, .18); p.leg('R', B0 + V(.09, .13, 0), .16 * max(0, sway), 0, .24)
    p.torso(.40 + .05 * b, .16 * np.sin(w + .5), .07 * sway, .03); p.head(-.16 * np.sin(w + .5) + .30 * snap, -.46 - .04 * b, .10 * np.sin(w + 1.1) - .12 * snap, .22 + .16 * b + .15 * snap)
    for sd, o in (('L', 0), ('R', np.pi)):
        k = .45 + .30 * np.sin(w + o); p.arm(sd, [(1 - k, HANG), (k, READY), (.12 * np.sin(2 * w + o), ((.4, 0, .3), (.1, -.3, .4), (0, -.2, .3), (0, 0, 0)))], .40 + .30 * np.sin(2 * w + o), .12, .06 + .09 * np.sin(w + o + .6))
    p.tail(.03 + .05 * b, .10 * sway, t, .34); p.wings(.60 + .07 * np.sin(w + .8), .06 * b, .04 * sway, 0, .12); return p


def roar(t):
    """Chest out, arms and wings thrown wide."""
    p = Pose(); sh = .02 * np.sin(t * 150); stance(p, .16, .12, .10); p.torso(-.08 + sh, 0, 0, .05); p.head(sh, -.30, sh, 1.0)
    for sd in 'LR':
        p.arm(sd, [(1, ((.88, .10, -.32), (.62, -.55, -.10), (.50, -.65, .10), (.45, .30, .80)))], .30, .22, .12)
    p.tail(.18, 0, t * 2, .14); p.wings(0, .12 + sh, .12, .05, .10); return p


def wake(t):
    k = smooth(.18, .50, t); shake = np.exp(-((t - .12) / .08) ** 2) * .03 * np.sin(t * 220); p = blend(perch(0), roar(t), k)
    q = blend(p, idle(0), smooth(.84, 1, t))
    if shake: q.hip = q.hip + V(shake, 0, 0)
    return q


def walk(t):
    w = TAU * t; st = .62; A = WALK_SPEED * st * WALK_T / 2; p = Pose(); ph = {}
    p.hip = V(-.05 * np.sin(w - .3), -.02, -.165 - .035 * np.cos(2 * w + .4)); p.torso(.44 + .05 * np.cos(2 * w), .24 * np.cos(w), .11 * np.sin(w - .3), .05); p.head(-.17 * np.cos(w), -.50 + .05 * np.cos(2 * w), .06 * np.sin(w), .18 + .06 * np.cos(2 * w))
    for sd, o in (('L', 0), ('R', .5)):
        q = (t + o) % 1
        if q < st:
            k = q / st; y, z, pit = -A + 2 * A * k, 0, .55 * smooth(.62, 1, k); toe = 0
        else:
            k = (q - st) / (1 - st); y, z, pit = A - 2 * A * smooth(0, 1, k), .20 * np.sin(np.pi * k ** .8), .55 + .45 * np.sin(np.pi * min(1, k * 1.5)) - .55 * smooth(.3, 1, k); toe = .75 * np.sin(np.pi * k ** .7)
        p.leg(sd, B0 + V(.01, y, z), pit, toe, .12); ph[sd] = -y / A
    for sd in 'LR':
        s = -ph[sd]; p.arm(sd, [(1, HANG), (.38 * s, ((0, -1, .15), (0, -.8, .4), (0, -.7, .5), (0, 0, .2)))], .45, .08, .05)
    p.tail(.05, 0, t, .32); p.wings(.64 + .06 * np.cos(2 * w), .05 * np.cos(2 * w), 0, 0, .12); return p


def side(sd):
    """Quick crouched sidesteps with his claws up; sd is the side he moves to."""
    def fn(t):
        w = TAU * t; st = .56; A = SIDE_SPEED * st * SIDE_T / 2; sg = 1 if sd == 'L' else -1; p = Pose(); p.hip = V(sg * .03 * np.cos(w), -.02, -.20 + .035 * np.cos(2 * w))
        for f, o in (('L', 0), ('R', .5)):
            q = (t + o) % 1; way = sg if f == 'L' else -sg                   # offsets are mirrored for the right foot
            if q < st: x, z, pit = A - 2 * A * q / st, 0, .22 * smooth(.7, 1, q / st)
            else: k = (q - st) / (1 - st); x, z, pit = -A + 2 * A * smooth(0, 1, k), .13 * np.sin(np.pi * k), .30 * (1 - k)
            p.leg(f, B0 + V(.13 + x * way, -.06 if f == 'L' else .06, z), pit, 0, .20)
        p.torso(.44, .10 * np.sin(w), sg * (.10 + .04 * np.sin(2 * w))); p.head(-.08 * np.sin(w), -.50, -sg * .10, .30 + .08 * np.sin(2 * w))
        for f, o in (('L', 0), ('R', np.pi)): p.arm(f, [(.25, HANG), (.75, READY), (.14 * np.sin(w + o), ((.5, 0, .4), (.1, -.3, .5), (0, 0, .3), (0, 0, 0)))], .35 + .15 * np.sin(w + o), .14, .10)
        p.tail(.06, -sg * .35, t, .16); p.wings(.50 + .06 * np.cos(2 * w), .10 * np.cos(2 * w), 0, 0, .12); return p
    return fn


def hop(t):
    """Springs away on one beat of his wings. Off the ground from about a quarter to three quarters."""
    c = smooth(0, .16, t) * (1 - smooth(.20, .32, t)); a = smooth(.20, .34, t) * (1 - smooth(.62, .76, t)); g = smooth(.66, .78, t) * (1 - smooth(.80, 1, t)); p = Pose(); p.hip = V(0, .04 * a, -.15 - .20 * c - .20 * g + .03 * a)
    p.leg('L', B0 + V(.08, -.12 - .10 * a, .16 * a), .55 * a, .4 * a, .18); p.leg('R', B0 + V(.08, .10 - .06 * a, .28 * a), .75 * a, .6 * a, .24)
    p.torso(.38 + .20 * c - .10 * a + .24 * g, .12 * a, 0); p.head(0, -.42 - .16 * c - .20 * g, 0, .3 + .5 * a)
    for sd in 'LR': p.arm(sd, [(.4 * (1 - a), HANG), (.6 * (1 - a), READY), (a, WIDE)], .35, .16, .14 * a)
    p.tail(.05 + .30 * a, 0, 0, 0); p.wings(.62 - .60 * max(a, .5 * c), .75 * c - .55 * a + .15 * g, .10 * a, -.15 * a, .15); return p


def taunt(t):
    """Beats his chest twice, throws his arms and wings wide and bellows."""
    k = smooth(0, .12, t) * (1 - smooth(.50, .58, t)); r = smooth(.52, .62, t) * (1 - smooth(.86, 1, t)); n = max(0, 1 - k - r); sh = r * .025 * np.sin(t * 170); bang = np.sin(np.clip(t / .50, 0, 1) * TAU * 2)
    p = Pose(); stance(p, .155 + .03 * k * abs(bang) + .05 * r, .09 + .04 * r, .13); p.torso(.40 * n + .05 * k - .16 * r + sh, .22 * k * bang, 0, .03); p.head(sh, -.46 * n - .05 * k - .24 * r, sh, .25 + .25 * k + .8 * r)
    beat = ((.42, -.50, -.72), (-.78, -.42, .02), (-.85, .05, .10), (.20, -.70, .60)); back = ((.80, -.45, .05), (.05, -.80, .55), (-.15, -.70, .60), (.40, -.30, .80)); wide = ((.88, .10, -.10), (.62, -.45, .45), (.50, -.45, .70), (.35, .30, .80))
    for sd, o in (('L', 1), ('R', -1)):
        q = .5 + .5 * o * bang; p.arm(sd, [(.5 * n, HANG), (.5 * n, READY), (k * q, beat), (k * (1 - q), back), (r, wide)], .40 + .8 * k - .1 * r, .10 + .14 * r, .12 * k + .12 * r)
    p.tail(.05 + .14 * r, 0, t * 2, .22); p.wings(.60 * n + .34 * k + .02 * r, .10 * k * abs(bang) + .22 * r + sh * 2, .1 * r, .05 * r, .1); return p


def fly(t):
    """Hanging in the air on slow, heavy beats, as in the painting."""
    w = TAU * t; b = np.cos(w); p = Pose(); p.hip = V(0, 0, .10 * np.sin(w)); p.torso(.10 + .05 * np.sin(w), 0, 0, .34); p.head(0, -.18, 0, .55)
    for sd, a, c in (('L', -.95, 1.05), ('R', -.20, .95)):
        o = .06 * np.sin(w + (1 if sd == 'L' else 2)); p.side(sd, 'thigh', RX(a + o) @ RY(-.10)); p.side(sd, 'shin', RX(c - o)); p.side(sd, 'meta', RX(.55)); p.side(sd, 'toes', RX(.35 + o))
    p.arm('L', [(1, ((.85, -.30, -.15), (.45, -.65, -.62), (.25, -.65, -.72), (.6, -.2, .75))), (.1 * np.sin(w), ((0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0, 0)))], .40, .18, .10)
    p.arm('R', [(1, ((.92, -.10, .22), (.62, -.72, .10), (.35, -.80, -.45), (.45, -.25, .85))), (.1 * np.sin(w), ((0, 0, 1), (0, 0, 1), (0, 0, 1), (0, 0, 0)))], .45, .20, .12)
    p.tail(-.26, 0, t, .12, .10); p.wings(.05, .62 * b - .05, .22 * np.sin(w), -.34 * np.sin(w) - .05, .18 * np.sin(w - .6)); return p


def dive(t):
    w = TAU * t; p = Pose(); p.torso(.10, 0, 0, .92); p.head(0, -1.30, 0, .95)
    for sd, o in (('L', 0), ('R', 1.5)):
        p.side(sd, 'thigh', RX(-.25 + .05 * np.sin(w * 2 + o)) @ RY(-.08)); p.side(sd, 'shin', RX(.80)); p.side(sd, 'meta', RX(.45)); p.side(sd, 'toes', RX(.5)); p.arm(sd, [(1, CLAW)], .30 + .1 * np.sin(w * 2 + o), .25, .10)
    p.tail(.10, 0, t * 2, .10, .05); p.wings(.34, .10 + .03 * np.sin(w * 3), .55, -.10, .10 * np.sin(w * 2)); return p


def land(t):
    g = 1 - smooth(.25, 1, t); p = Pose(); stance(p, .125 + .34 * g, .05 + .08 * g, .10, .06 * g); p.torso(.30 + .55 * g, 0, 0, .15 * g); p.head(0, -.34 - .50 * g, 0, .35 + .4 * g)
    for sd in 'LR': p.arm(sd, [(1 - g, HANG), (g, DOWN)], .30, .15, .05)
    p.tail(.02 + .10 * g, 0, 0, 0); p.wings(.62 * (1 - g) + .15 * g, .25 * g, .1 * g, 0, .1); return p


def swipe(sd):
    """A raking claw from high outside to low across the body, stepping into it."""
    def fn(t):
        g = smooth(0, .28, t) * (1 - smooth(.34, .48, t)); f = smooth(.34, .48, t) * (1 - smooth(.66, 1, t)); r = max(0, 1 - g - f); m = np.exp(-((t - .41) / .04) ** 2); sg = 1 if sd == 'L' else -1; ot = 'R' if sd == 'L' else 'L'
        p = Pose(); p.hip = V(0, .06 * g - .16 * f, -.125 - .06 * g - .13 * f); lead = .30 * f
        p.leg(sd, B0 + V(.06, .10 - lead - .02 * g, .10 * m), .25 * g * (1 - f), 0, .15); p.leg(ot, B0 + V(.06, .05 + .12 * f, 0), .30 * f, 0, .22)
        p.torso(.30 + .22 * f, sg * (.55 * g - .72 * f), -.12 * sg * f); p.head(sg * (-.42 * g + .50 * f), -.36 - .12 * f, 0, .3 + .5 * (g + f))
        p.arm(sd, [(r, HANG), (g, BACK), (f, ACROSS), (m * 1.2, ((.75, -.80, .05), (.20, -1, .0), (.05, -1, -.1), (.6, -.2, .7)))], .25 + .2 * r, .10 + .14 * (g + f), .15 * g); p.arm(ot, [(1 - g - f, HANG), (g + f, ((.72, .42, -.55), (.55, -.45, -.62), (.4, -.6, -.6), (.7, 0, .6)))], .5, .1, 0)
        p.tail(.05, sg * (-.5 * g + .6 * f), 0, 0); p.wings(.62 - .34 * (g + f), .14 * g - .05 * f, -.05, 0, .12); return p
    return fn


def slam(t):
    """Rears up with both fists overhead and brings them down on the ground."""
    g = smooth(0, .34, t) * (1 - smooth(.46, .56, t)); f = smooth(.46, .56, t) * (1 - smooth(.72, 1, t)); r = max(0, 1 - g - f); hit = np.exp(-max(0, t - .56) / .04) * (t > .5)
    p = Pose(); stance(p, .125 - .10 * g + .36 * f, .05 + .08 * f, .10, .10 * f - .05 * g, .25 * g); p.torso(.30 * r - .30 * g + .92 * f, 0, 0, -.10 * g + .24 * f + .04 * hit); p.head(0, -.34 * r - .15 * g - .85 * f, 0, .25 + .7 * (g + f))
    for sd in 'LR': p.arm(sd, [(r, HANG), (g, HIGH), (f, ((.22, -.72, -.66), (-.06, -.35, -.95), (-.04, -.45, -.90), (.45, -.85, .30)))], .40 + .75 * (g + f), .02, .25 * g)
    p.tail(.05 + .15 * f - .08 * g, 0, 0, 0); p.wings(.62 * r + .02, .30 * g - .02 * f + .30 * f, .12 * f, .10 * g, .1); return p


def spit(t):
    """Fills his throat with green fire, then throws his head forward."""
    g = smooth(0, .40, t) * (1 - smooth(.50, .60, t)); f = smooth(.50, .60, t) * (1 - smooth(.76, 1, t)); r = max(0, 1 - g - f); tr = .02 * np.sin(t * 150) * g
    p = Pose(); stance(p, .125 + .03 * g + .08 * f, .08, .10, .10 * f - .06 * g); p.torso(.30 * r - .16 * g + .55 * f, 0, 0, 0); p.head(tr, -.34 * r - .42 * g - .52 * f, 0, .22 * r + .30 * g + 1.0 * f)
    for sd in 'LR': p.arm(sd, [(r, HANG), (g, ((.85, .42, -.35), (.60, -.45, -.45), (.45, -.6, -.4), (.6, 0, .7))), (f, ((.78, .50, -.45), (.62, .10, -.75), (.5, .1, -.8), (.7, .2, .5)))], .35 + .5 * g, .15, .1 * g)
    p.tail(.05, 0, t, .12); p.wings(.62 * r + .10 * g + .20 * f, .22 * g - .10 * f, .15 * f, 0, .12); return p


def hit(t):
    g = smooth(0, .14, t) * (1 - smooth(.35, 1, t)); p = Pose(); stance(p, .125 + .08 * g, .05, .10, -.14 * g); p.torso(.30 - .50 * g, .35 * g, .10 * g); p.head(-.40 * g, -.34 + .10 * g, .25 * g, .25 + .7 * g)
    for sd in 'LR': p.arm(sd, [(1 - g, HANG), (g, ((.80, -.35, -.10), (.30, -.80, .30), (.1, -.8, .5), (.4, -.6, .6)))], .4, .15, .15 * g)
    p.tail(.05, -.4 * g, 0, 0); p.wings(.62 - .30 * g, .2 * g, -.1 * g, 0, .1); return p


def death(t):
    """Staggers, drops to his knees and hardens with one claw still reaching."""
    a = smooth(0, .25, t) * (1 - smooth(.35, .65, t)); k = smooth(.30, .68, t); p = Pose(); p.hip = V(.02 * k, .10 * a + .04 * k, -.125 - .10 * a - .46 * k)
    p.leg('L', B0 + V(.08, -.10 - .10 * k, 0), 0, 0, .25); p.leg('R', B0 + V(.08, .10 + .22 * k, .03 * k), .95 * k, .1 * k, .25)
    p.torso(.30 - .45 * a + .28 * k, .2 * a - .25 * k, .06 * k, .16 * k); p.head(.2 * k, -.34 - .2 * a - .55 * k, .15 * k, .3 + .7 * max(a, k))
    p.arm('L', [(1 - k, HANG), (k, ((.42, -.90, .12), (.05, -.95, .38), (-.05, -.85, .55), (.2, .3, .9)))], .30, .2, .1 * k); p.arm('R', [(1 - k, HANG), (k, ((.45, -.42, -.80), (.02, -.35, -.95), (0, -.8, -.4), (.4, -.4, .8)))], .4, .15, 0)
    p.tail(.05, .7 * k, 0, 0); p.wings(.62 - .35 * a + .10 * k, .12 * a - .22 * k, 0, -.1 * k, .15); return p


CLIPS = {'Perch': (perch, .5), 'Wake': (wake, 2.4), 'Idle': (idle, 3.0), 'Walk': (walk, WALK_T), 'SideL': (side('L'), SIDE_T), 'SideR': (side('R'), SIDE_T), 'Hop': (hop, .75), 'Taunt': (taunt, 1.8), 'Fly': (fly, 1.0), 'Dive': (dive, 1.0), 'Land': (land, .7), 'SwipeL': (swipe('L'), 1.05), 'SwipeR': (swipe('R'), 1.05), 'Slam': (slam, 1.6), 'Spit': (spit, 1.4), 'Hit': (hit, .55), 'Death': (death, 1.7)}
LOOPS = {'Idle', 'Walk', 'SideL', 'SideR', 'Fly', 'Dive', 'Perch'}


def armature(name='Gargoyle', bones=BONES):
    arm = bpy.data.armatures.new(name + 'Rig'); ob = bpy.data.objects.new(name, arm); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for b, (p, h, t) in bones.items():
        e = arm.edit_bones.new(b); e.head, e.tail = h, t
        if p: e.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    for q in ob.pose.bones: q.rotation_mode = 'QUATERNION'
    return ob


def apply(ob, pose, f=None, last=None):
    G, _ = pose.solve()
    for b, (p, *_r) in pose.bones.items():
        if p is None or 'socket' in b: continue
        R0 = np.array(ob.data.bones[b].matrix_local.to_3x3()); q = Matrix((R0.T @ G[p].T @ G[b] @ R0).tolist()).to_quaternion()
        if last is not None:
            if b in last and last[b].dot(q) < 0: q.negate()
            last[b] = q
        pb = ob.pose.bones[b]; pb.rotation_quaternion = q
        if b == 'hips': pb.location = (R0.T @ pose.hip).tolist()
        if f is not None:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if b == 'hips': pb.keyframe_insert('location', frame=f)


def bake_clips(ob, clips=CLIPS, loops=LOOPS):
    ob.animation_data_create(); bpy.context.scene.render.fps = FPS
    for name, (fn, T) in clips.items():
        ac = bpy.data.actions.new(name); ob.animation_data.action = ac; n = max(6, int(round(T * 20))) if name != 'Perch' else 1; last = {}
        for i in range(n + 1): apply(ob, fn((i / n) % 1.0 if name in loops else i / n), i * T * FPS / n, last)
        tr = ob.animation_data.nla_tracks.new(); tr.name = name; st = tr.strips.new(name, 0, ac); st.name = name; ob.animation_data.action = None; tr.mute = True


def bind(ob, objs):
    for o in objs:
        o.parent = ob; m = o.modifiers.new('rig', 'ARMATURE'); m.object = ob


if __name__ == '__main__':                                # clips.py <work dir> name:time ...  -> contact sheet frames from look.blend
    import sys, preview
    W = sys.argv[1]; bpy.ops.wm.open_mainfile(filepath=f'{W}/look.blend'); rig = armature(); bind(rig, [bpy.data.objects[k] for k in ('Hide', 'Wings', 'Glow')])
    sc = bpy.context.scene; sc.render.threads_mode = 'AUTO'
    preview.VIEWS = {'q': ((4.4, -7.2, 2.3), (0, .1, 1.55), 40), 'f': ((0, -8.5, 1.7), (0, 0, 1.65), 40), 's': ((8.5, -.6, 1.7), (0, .1, 1.55), 40), 'b': ((-4, 7.4, 2.8), (0, .1, 1.6), 40)}
    for a in sys.argv[2:]:
        n, t, v = (a.split(':') + ['q'])[:3]; apply(rig, CLIPS[n][0](float(t))); preview.shoot(f'{W}/{n}{t}', [v], 420, 6)
