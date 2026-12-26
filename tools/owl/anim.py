"""Poses and loops. Every clip only touches its own bones, so a game can layer body, wings and blink."""
import bpy, numpy as np
from mathutils import Matrix
from util import *
import rig
from rig import J, ARM, FORE, HF, FNAME, FING, WING, NP, NS

FPS = 30
BONES = rig.bones()
M = np.diag([-1., 1, 1])
RX, RY, RZ = (lambda a: rot(V(1, 0, 0), a)), (lambda a: rot(V(0, 1, 0), a)), (lambda a: rot(V(0, 0, 1), a))
WALK_T, RUN_T = 44 / FPS, 22 / FPS                      # whole frames, so the loops close exactly
WALK_SPEED, RUN_SPEED = 1.0, 4.6                       # metres per second that match the foot planting
aim = lambda d0, o0, d1, o1: frame(d1, o1) @ frame(d0, o0).T
OUT0 = HF[:, 2]
CURL = np.sign(np.linalg.det(HF))


class Pose:
    """G[b] = rotation of bone b away from its rest orientation, in character space."""

    def __init__(s):
        s.rel, s.abs, s.hip = {}, {}, V(0, 0, 0)

    def solve(s, only=None):
        G, H = {}, {}
        for b, (p, h, t) in BONES.items():
            if p is None:
                G[b], H[b] = np.eye(3), h
                continue
            H[b] = H[p] + G[p] @ (h - BONES[p][1]) + (s.hip if b == 'hips' else 0)
            if b in s.abs:
                a = s.abs[b]
                G[b] = a(H, G) if callable(a) else a
            else:
                G[b] = G[p] @ s.rel.get(b, np.eye(3))
        return G, H

    def side(s, sd, b, R, absolute=False):
        """Authored for the left side, mirrored for the right."""
        (s.abs if absolute else s.rel)[f'{b}_{sd}'] = R if sd == 'L' else M @ R @ M

    def arm(s, sd, up, fore, hand, back, curl=.2, spread=0.0, thumb=.1, clav=0.0):
        s.side(sd, 'clavicle', RY(-clav))
        s.side(sd, 'upperarm', aim(ARM, OUT0, up, V(.8, .1, .6)), True)
        o = norm(np.asarray(back, float)); o1 = norm(OUT0 * .35 + o * .65)
        s.side(sd, 'forearm', aim(FORE, OUT0, fore, o1), True)
        s.side(sd, 'hand', aim(FORE, OUT0, hand, o), True)
        for k in range(5):
            c = curl if np.ndim(curl) == 0 else curl[k]
            for i in range(3):
                if k:
                    R = rot(HF[:, 1], CURL * c * [.9, 1.15, .8][i])
                    if i == 0:
                        R = rot(HF[:, 2], CURL * spread * (2.4 - k)) @ R
                else:
                    R = rot(norm(HF @ V(.2, .55, .9)), -CURL * thumb * [.5, .8, .8][i])
                s.side(sd, f'{FNAME[k]}{i + 1}', R)

    def leg(s, sd, ank, pitch=0.0, toe=0.0, yaw=0.0):
        """Two-bone IK to a left-space ankle target; pitch raises the heel."""
        sg = 1 if sd == 'L' else -1
        S = V(sg, 1, 1)
        l1, l2 = np.linalg.norm(J['knee'] - J['hip']), np.linalg.norm(J['ankle'] - J['knee'])

        def both(H):
            h = H[f'thigh_{sd}'] * S
            v = ank - h; D = min(np.linalg.norm(v), (l1 + l2) * .9985); d = norm(v)
            ca = np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1)
            pole = V(.16, -1, 0); pole = norm(pole - (pole @ d) * d)
            k = h + l1 * (ca * d + np.sqrt(1 - ca ** 2) * pole)
            return norm(k - h), norm(h + d * D - k), pole
        mk = lambda R: R if sg > 0 else M @ R @ M
        d1, d2, fw = norm(J['knee'] - J['hip']), norm(J['ankle'] - J['knee']), V(0, -1, 0)
        s.abs[f'thigh_{sd}'] = lambda H, G: mk(aim(d1, fw, both(H)[0], both(H)[2]))
        s.abs[f'shin_{sd}'] = lambda H, G: mk(aim(d2, fw, norm(ank - H[f'shin_{sd}'] * S), both(H)[2]))
        s.abs[f'foot_{sd}'] = mk(RZ(yaw) @ RX(pitch))
        s.abs[f'toes_{sd}'] = mk(RZ(yaw) @ RX(toe))

    def coat(s, fn):
        """fn(outward normal, side, segment) -> direction offset"""
        for c in range(rig.COAT_N):
            for i in range(rig.COAT_SEG):
                b = f'coat{c}_{i}'; _, h, t = BONES[b]
                d0 = norm(t - h); n = norm(V(h[0], h[1], 0)); u = c / (rig.COAT_N - 1) * 2 - 1
                s.abs[b] = aim(d0, n, norm(d0 + fn(n, u, i)), n + 0)


def ankle_pivot(pitch):
    """Ankle position when the heel lifts by rolling over the ball of the foot."""
    r = J['ankle'] - J['ball']
    return J['ball'] + RX(pitch) @ r if pitch > 0 else J['ankle'] + 0


def torso(p, breathe=0.0, lean=0.0, twist=0.0, tilt=0.0):
    p.rel['spine'] = RX(lean * .5) @ RZ(twist * .5) @ RY(tilt)
    p.rel['chest'] = RX(lean * .5 - breathe) @ RZ(twist * .5) @ RY(-tilt * .5)


def head(p, yaw=0.0, pitch=0.0, roll=0.0, jut=0.0):
    """jut pushes the head forward and down between the shoulders while the eyes stay level."""
    p.rel['neck'] = RZ(yaw * .4) @ RX(pitch * .4 + jut)
    p.rel['head'] = RZ(yaw * .6) @ RX(pitch * .6 - jut) @ RY(roll)


def idle(t):
    p = Pose(); w = TAU * t; br = np.sin(w)
    p.hip = V(.006 * np.sin(w), .02, -.045 + .004 * br)
    torso(p, .018 * br, .13, 0, .008 * np.sin(w))
    head(p, .10 * np.sin(w + .6) * np.abs(np.sin(w / 2)), -.05 - .012 * br, .03 * np.sin(w + 2), .16)
    b = .02 * np.sin(w - .7)
    p.arm('L', V(.62, .06 + b, -.78), V(.34 + b, -.58, -.70), V(.36, -.90, -.12 + b), V(.12, -.18, -1), [0, .10 + b, .22, .34 + b, .45], .10, -.15, .05 * br)
    p.arm('R', V(.62, .10 - b, -.78), V(.24, -.40 - b, -.86), V(.10, -.42, -.90), V(.80, -.55, .12), [0, .42 - b, .50, .55 + b, .58], .07, .25, .05 * br)
    for sd, y in (('L', -.03), ('R', .045)):
        p.leg(sd, J['ankle'] + V(.035, y, 0), yaw=.16)
    p.coat(lambda n, u, i: n * (.02 + .012 * np.sin(w + u * 3 - i * .6)) + V(.012 * np.sin(w + i), .02 * np.sin(w * 1 + u * 2), 0))
    for k, sd in enumerate('LR'):
        p.side(sd, 'ear', RY(.05 * np.sin(w * 2 + k)))
    return p


def gait(t, T, v, st, lift, lean, bob, drop, armswing, run):
    p = Pose(); w = TAU * t
    A = v * st * T / 2
    p.hip = V(-(.055 if not run else .030) * np.sin(w - .3), -.02 * run, -drop - bob * np.cos(2 * w + (.9 if run else .3)))
    tw = .13 * np.cos(w) * (1.2 if run else 1)
    p.rel['hips'] = RZ(-tw * .6) @ RX(lean * .35) @ RY((.055 if not run else .04) * np.sin(w - .3))
    torso(p, 0, lean, tw * 1.5, (.075 if not run else .03) * np.sin(w - .3))
    head(p, -tw * .7, -lean * .95, 0, .24 if not run else .16)
    ph = {}
    for sd, o in (('L', 0), ('R', .5)):
        q = (t + o) % 1
        if q < st:
            k = q / st; y = -A + 2 * A * k; pit = lerp(-.22 if not run else -.05, 0, smooth(0, .18, k)) + (.62 if run else .52) * smooth(.55, 1, k); z = 0; toe = min(pit, 0) if pit < 0 else 0
        else:
            k = (q - st) / (1 - st)
            y = A + (-2 * A) * smooth(0, 1, k) + (.10 if run else .05) * A * np.sin(TAU * k); z = lift * np.sin(np.pi * k ** (.75 if run else .85)) ** 1.0
            pit = lerp((.62 if run else .52) + (.75 if run else .35) * np.sin(np.pi * min(k * 1.5, 1)), -.22 if not run else -.05, smooth(.15, 1, k)); toe = pit * .8 * smooth(0, .15, k)
        a = ankle_pivot(pit)
        p.leg(sd, a + V(-.012 if not run else -.050, y, z), pit, toe, .16 if not run else .05)
        ph[sd] = -y / A
    for sd in 'LR':
        s = -ph[sd]                                              # arms oppose the legs
        if run:
            p.arm(sd, V(.38, .14 - .36 * s, -.92), V(.04, -.34 - .26 * s, -.93), V(-.04, -.24 - .20 * s, -.96), V(.92, -.36, .06), .34, .08, .18, -.12)
        else:
            p.arm(sd, V(.34, .10 - armswing * s, -.94), V(.02, -.16 - armswing * .8 * s, -.98), V(-.06, -.06 - armswing * .5 * s, -1), V(.95, -.28, .05), .30, .10, .15, -.14)      # loose at the hips, like a gunslinger
    wind = .10 if not run else .62

    def cloth(n, u, i):
        s = ph['L' if u > 0 else 'R']; lag = np.sin(w * 2 - i * .9 - abs(u))
        back = smooth(-.1, .7, n[1])
        push = np.clip(-s, 0, 1) * back * (.30 if not run else .35) + np.clip(s, 0, 1) * (1 - back) * (.10 if not run else .05)
        return n * push * (1.0 if i else .75) + V(0, 1, 0) * wind * ((.55 + .35 * i) * (.45 + .55 * back)) + n * .05 * lag * (1 + i) * (.6 if not run else 1.0) + V(np.sign(u), 0, 0) * (1 - back) * (.10 + .12 * run)
    p.coat(cloth)
    for k, sd in enumerate('LR'):
        p.side(sd, 'ear', RX(-(.10 + .25 * run) - .06 * np.sin(2 * w)) @ RY(.05 * np.sin(2 * w + k)))
    return p


walk = lambda t: gait(t, WALK_T, WALK_SPEED, .62, .060, .17, .018, .080, .13, 0)
run = lambda t: gait(t, RUN_T, RUN_SPEED, .30, .17, .29, .030, .09, 0, 1)


REST_L, REST_R = [0, .10, .22, .34, .45], [0, .42, .50, .55, .58]
IDLE_ARM = {'L': ((.62, .06, -.78), (.34, -.58, -.70), (.36, -.90, -.12), (.12, -.18, -1)), 'R': ((.62, .10, -.78), (.24, -.40, -.86), (.10, -.42, -.90), (.80, -.55, .12))}


def mix_arm(p, sd, keys, curl, spread=.08, thumb=.0, clav=0.0):
    """keys: [(weight, (up, fore, hand, back))]; the weights sum to one."""
    c = [norm(sum(w * np.asarray(k[i], float) for w, k in keys)) for i in range(4)]
    p.arm(sd, *c, curl, spread, thumb, clav)


def stance(p, dip=0.0, fwd=0.0, wide=.035):
    p.hip = V(0, -fwd, -.026 - dip)
    for sd, y in (('L', -.03), ('R', .045)):
        p.leg(sd, J['ankle'] + V(wide, y, 0), yaw=.16)
    for sd in 'LR':
        p.side(sd, 'ear', RX(-.30 * fwd / .1 if fwd else 0))


def sweep(t):
    """Left bumper. The left hand winds up at the right shoulder, then swipes flat across to the far left."""
    g = smooth(0, .24, t) * (1 - smooth(.36, .50, t)); f = smooth(.36, .54, t) * (1 - smooth(.72, 1, t)); r = max(0, 1 - g - f)
    m = np.exp(-((t - .43) / .045) ** 2)                                       # passing straight ahead
    p = Pose(); torso(p, 0, .13 * r + .16 * g + .20 * f, -.50 * g + .55 * f); head(p, .34 * g - .30 * f, -.05, 0, .16); stance(p, .05 * g + .07 * f, .03 * f, .05)
    mix_arm(p, 'L', [(r, IDLE_ARM['L']), (g, ((-.10, -.98, .02), (-.93, -.20, .32), (-.80, .05, .60), (-.10, -.75, .65))), (f, ((.90, -.12, -.05), (.93, .30, .10), (.90, .42, .05), (.12, .10, 1))), (m * .8, ((.35, -.93, 0), (.10, -1, .05), (.1, -1, .05), (.1, .0, 1)))],
            [0] + [c * r + .22 * g for c in REST_L[1:]], .10 + .12 * f, -.1, .10 * f)
    mix_arm(p, 'R', [(1 - f, IDLE_ARM['R']), (f, ((.70, .55, -.48), (.40, .10, -.90), (.3, 0, -.95), (.8, -.3, .3)))], [0, .5, .55, .58, .6], .05, .2)
    p.coat(lambda n, u, i: n * (.03 + .10 * f) + V(-.30 * f + .18 * g, 0, 0) * (.5 + .5 * i))
    return p


def smite(t):
    """Right bumper. The right arm goes up with an open hand, then hauls the sky down into a fist."""
    g = smooth(0, .30, t) * (1 - smooth(.46, .57, t)); f = smooth(.46, .57, t) * (1 - smooth(.74, 1, t)); r = max(0, 1 - g - f); tr = .02 * np.sin(t * 120) * smooth(.2, .45, t) * g
    p = Pose(); torso(p, 0, .13 * r - .14 * g + .46 * f, -.12 * g + .20 * f, -.10 * g); head(p, 0, -.05 - .30 * g - .16 * f, 0, .16 * (1 - g)); stance(p, -.01 * g + .16 * f, .05 * f, .05)
    fist = smooth(.42, .50, t) * (1 - smooth(.80, 1, t)); op = g * (1 - fist)
    mix_arm(p, 'R', [(r, IDLE_ARM['R']), (g, ((.42, -.10 + tr, .92), (.10, -.16, 1), (.05, -.10 + tr, 1), (.25, .95, .1))), (f, ((.60, -.45, -.62), (-.02, -.90, -.42), (-.02, -.95, -.30), (.55, -.15, .85)))],
            [0] + [lerp(c * (1 - op), 1.05, fist) for c in REST_R[1:]], .07 + .16 * op, lerp(.25 - .4 * op, .75, fist), .22 * g)
    mix_arm(p, 'L', [(1 - g - f, IDLE_ARM['L']), (g + f, ((.80, .30, -.50), (.60, -.35, -.72), (.55, -.45, -.70), (.6, -.1, .8)))], .35, .1, .05)
    p.coat(lambda n, u, i: n * (.03 + .32 * f * (.6 + .4 * i)))
    return p


def burst_both(t):
    """Both bumpers: the charge is squeezed between the hands in front of the chest, then thrown open."""
    g = smooth(0, .22, t) * (1 - smooth(.56, .64, t)); f = smooth(.56, .64, t) * (1 - smooth(.78, 1, t)); r = max(0, 1 - g - f)
    p = Pose(); tr = .02 * np.sin(t * 130) * smooth(.2, .55, t) * g
    torso(p, -.05 * g + .12 * f, .16 * g - .14 * f); head(p, 0, .12 * g - .20 * f); stance(p, .09 * g, .04 * g, .035 + .02 * g)
    for sd in 'LR':
        mix_arm(p, sd, [(r, IDLE_ARM[sd]), (g, ((.62, -.42, -.62), (-.36, -.88 + tr, .22), (-.50, -.80, .30 + tr), (.86, -.42, .20))), (f, ((.94, -.10, .02), (.80, -.32, .45), (.60, -.30, .75), (-.25, .92, .25)))],
                [0] + [c * r + .28 * g for c in (REST_L if sd == 'L' else REST_R)[1:]], .10 + .14 * f, -.15, .12 * f)
    p.coat(lambda n, u, i: n * (.03 * g + .48 * f * (.6 + .4 * i)) + V(0, 1, 0) * .06 * f)
    return p


def aim_arm(sd):
    """Straight arm at the target, fingers out, palm down. Only that arm is keyed, so it layers over any movement; the game steers it."""
    def fn(t):
        g = smooth(0, .22, t); k = np.exp(-((t - .44) / .09) ** 2)
        p = Pose()
        mix_arm(p, sd, [(1 - g, IDLE_ARM[sd]), (g, ((.06, -1, .02 + .06 * k), (0, -1, .02 + .08 * k), (0, -1, .02 + .30 * k), (.06, .05, 1)))],
                [0] + [c * (1 - g) for c in (REST_L if sd == 'L' else REST_R)[1:]], .08 + .10 * g, -.25 * g, .12 * g)
        return p
    return fn


def draw_arm(sd):
    """Charging: from the straight aim, the hand is hauled back beside the chest while the elbow swings out to the side."""
    def fn(t):
        k = smooth(0, 1, t); tr = .012 * np.sin(t * 160) * t; m = np.sin(np.pi * k)
        p = Pose()
        mix_arm(p, sd, [(1 - k, ((.06, -1, .02), (0, -1, .02), (0, -1, .02), (.06, .05, 1))), (k, ((.95, .42, .02), (-.30, -.95, .06 + tr), (-.10, -1, .16 + tr), (.10, .15, 1))), (.35 * m, ((.95, -.40, 0), (-.25, -1, .05), (0, -1, .1), (.1, .1, 1)))],
                [0] + [.42 * k] * 4, .18, -.25 + .1 * k, .10)
        return p
    return fn


def air(t):
    """0 = rising from the push-off, 1 = falling with legs reaching for the ground."""
    p = Pose(); u = smooth(0, 1, t)
    torso(p, 0, .10 - .14 * u); head(p, 0, .05 + .16 * u)
    p.hip = V(0, 0, 0)
    for sd, a, b in (('L', (.0, -.24, .30), (0, -.08, .10)), ('R', (0, .22, .16), (0, .14, .16))):
        p.leg(sd, J['ankle'] + V(.01, 0, 0) + lerp(np.array(a), np.array(b), u), lerp(.75, .45, u), .55, .05)
    for sd, o in (('L', 0), ('R', .12)):
        p.arm(sd, lerp(V(.72, .28 + o, -.62), V(.86, .10, -.22 + o), u), lerp(V(.45, -.30, -.82), V(.72, -.42, -.10), u), lerp(V(.40, -.35, -.84), V(.70, -.50, .10), u), V(.5, .1, .85), .22, .12, -.05, .06 * u)
    p.coat(lambda n, u2, i: n * (.10 + .30 * u) * (.6 + .5 * i) + V(0, .12, .10 * u * (1 + i)))
    for sd in 'LR':
        p.side(sd, 'ear', RX(.25 - .5 * u))
    return p


def glide(t):
    """Body laid along the flight path, talons trailing."""
    p = Pose(); w = TAU * t; b = np.sin(w)
    p.rel['hips'] = RX(1.02 + .02 * b); p.hip = V(0, 0, .02 * b)
    torso(p, .02 * b, -.10); head(p, 0, -.80 + .02 * b)
    for sd, o in (('L', 0), ('R', 1.3)):
        s = .05 * np.sin(w + o)
        p.side(sd, 'thigh', RX(.10 + s) @ RY(-.04)); p.side(sd, 'shin', RX(.26 - s)); p.side(sd, 'foot', RX(.85)); p.side(sd, 'toes', RX(.25))
        p.arm(sd, V(.70, .52, -.42), V(.52, .60, -.52 + .03 * b), V(.45, .70, -.50), V(.45, .25, .85), .12, .10, -.05, .04)
    p.coat(lambda n, u, i: V(0, 1.15 + .12 * i + .10 * np.sin(w * 2 - i * 1.1 + u * 2), .30 + .10 * np.sin(w * 3 - i + u * 3)) + n * .05)
    for sd in 'LR':
        p.side(sd, 'ear', RX(-.75 + .05 * np.sin(w * 3)))
    return p


def dash_forward(t):
    g = smooth(0, .16, t) * (1 - smooth(.58, 1, t)); p = Pose()
    p.hip = V(0, 0, -.04 * g); p.rel['hips'] = RX(.80 * g); torso(p, 0, .13 - .08 * g); head(p, 0, -.05 - .52 * g, 0, .16 * (1 - g))
    for sd, k in (('L', 1.0), ('R', .55)):
        p.side(sd, 'thigh', RX(.30 * k * g) @ RY(-.06 * g)); p.side(sd, 'shin', RX(.55 * g)); p.side(sd, 'foot', RX(.80 * g))
        mix_arm(p, sd, [(1 - g, IDLE_ARM[sd]), (g, ((.62, .70, -.35), (.45, .85, -.10), (.40, .88, .05), (.55, -.2, .8)))], .25, .10, .05)
    p.coat(lambda n, u, i: V(0, 1.0, .10) * g * (.7 + .4 * i) + n * .04)
    for sd in 'LR':
        p.side(sd, 'ear', RX(-.7 * g))
    return p


def dash_back(t):
    g = smooth(0, .16, t) * (1 - smooth(.58, 1, t)); p = Pose()
    p.rel['hips'] = RX(-.38 * g); torso(p, 0, .13 + .28 * g); head(p, 0, -.05 + .12 * g, 0, .16)
    for sd, k in (('L', 1.0), ('R', .6)):
        p.side(sd, 'thigh', RX(-.75 * k * g) @ RY(-.08 * g)); p.side(sd, 'shin', RX(.60 * g)); p.side(sd, 'foot', RX(.20 * g))
        mix_arm(p, sd, [(1 - g, IDLE_ARM[sd]), (g, ((.72, -.55, -.30), (.25, -.95, .10), (.15, -.95, .20), (.55, .1, .8)))], .20, .12, .05)
    p.coat(lambda n, u, i: V(0, -.45, .05) * g * (.6 + .4 * i) * smooth(.5, -.5, n[1]) + n * .16 * g)
    return p


def dive(t):
    """Swooping: head first at a steep angle, right fist cocked for the blow."""
    p = Pose(); w = TAU * t
    p.rel['hips'] = RX(1.45); torso(p, .02 * np.sin(w), .06, -.20); head(p, .1, -.62)
    for sd, o in (('L', 0), ('R', 1.2)):
        p.side(sd, 'thigh', RX(.02 + .04 * np.sin(w * 2 + o)) @ RY(-.05)); p.side(sd, 'shin', RX(.45 if sd == 'R' else .15)); p.side(sd, 'foot', RX(.9)); p.side(sd, 'toes', RX(.3))
    p.arm('L', V(.55, -.60, -.58), V(.30, -.80, -.52), V(.25, -.80, -.55), V(.6, .1, .8), .15, .12, -.1)
    p.arm('R', V(.92, .30, .22), V(-.10, -.85, .52), V(-.1, -.9, .42), V(.7, .3, .6), 1.05, 0, .75)
    p.coat(lambda n, u, i: V(0, 1.0, .75 + .12 * np.sin(w * 3 - i + u * 3)) * (.9 + .3 * i) + n * .05)
    for sd in 'LR':
        p.side(sd, 'ear', RX(-.8 + .06 * np.sin(w * 3)))
    return p


def smash(t):
    """The landing: one knee and one fist on the ground, head coming up, then he rises."""
    k = 1 - smooth(.58, 1, t); hit = np.exp(-t / .05); p = Pose(); b = .10 * hit
    p.hip = V(.03 * k, .06 * k, -.488 * k - .045 * (1 - k)); p.rel['hips'] = RX(.42 * k) @ RZ(.10 * k); torso(p, 0, lerp(.13, .71 + b, k), .12 * k, -.24 * k)
    head(p, 0, lerp(-.05, -.62 + .62 * smooth(.14, 0, t), k), 0, .16 * (1 - k))
    p.leg('L', J['ankle'] + lerp(V(.035, -.03, 0), V(.05, -.36, 0), k), yaw=.22)
    d1, d2, fw = norm(J['knee'] - J['hip']), norm(J['ankle'] - J['knee']), V(0, -1, 0)
    up = smooth(.62, .85, t)                                                    # the kneeling leg pushes off
    if up < 1e-3:
        p.side('R', 'thigh', aim(d1, fw, norm(V(.22, -.10, -1)), V(.1, -1, 0)), True); p.side('R', 'shin', aim(d2, fw, norm(V(.06, 1, -.07)), V(.05, -.1, -1)), True)
        p.side('R', 'foot', RX(1.35), True); p.side('R', 'toes', RX(.35), True)
    else:
        pit = 1.35 * (1 - up); p.leg('R', J['ankle'] + lerp(V(.05, .42, .06), V(.035, .045, 0), up), pit, .35 * (1 - up), .16)
    mix_arm(p, 'R', [(1 - k, IDLE_ARM['R']), (k, ((.30, -.12, -.95), (.10, -.10, -1), (.06, -.10, -1), (.72, -.62, .05)))], [0] + [lerp(c, 1.05, k) for c in REST_R[1:]], .02, .25 + .5 * k)
    mix_arm(p, 'L', [(1 - k, IDLE_ARM['L']), (k, ((.84, .52, .05), (.80, .52, .32), (.78, .48, .40), (.1, -.5, .85)))], [0] + [c * (1 - k) + .12 * k for c in REST_L[1:]], .16, -.1)
    p.coat(lambda n, u, i: (n * (.45 + .5 * hit) + V(0, .55, 0)) * k * (.6 + .45 * i))
    for sd in 'LR':
        p.side(sd, 'ear', RX(-.35 * k))
    return p


def land(t):
    p = Pose(); g = smooth(0, .18, t) * (1 - smooth(.30, 1, t))
    torso(p, 0, .24 * g); head(p, 0, .05 - .14 * g); stance(p, .17 * g, .03 * g, .035 + .03 * g)
    for sd in 'LR':
        mix_arm(p, sd, [(1 - g, IDLE_ARM[sd]), (g, ((.80, .25, -.50), (.55, -.35, -.75), (.5, -.4, -.77), (.5, -.1, .85)))], .3, .1, .05)
    p.coat(lambda n, u, i: n * .30 * g * (.5 + .5 * i))
    return p


def dash(side):
    """Hard sideways wing-beat, leaning into it with the outer leg trailing. side +1 = toward his left."""
    def fn(t):
        g = smooth(0, .18, t) * (1 - smooth(.55, 1, t)); p = Pose()
        p.hip = V(0, 0, -.02); p.rel['hips'] = RY(.42 * side * g) @ RX(.14 * g) @ RZ(.12 * side * g)
        torso(p, 0, .10 * g, .10 * side * g, .12 * side * g); head(p, .16 * side * g, .05, -.40 * side * g)
        lead = 'L' if side > 0 else 'R'
        for sd in 'LR':
            if sd == lead:
                p.side(sd, 'thigh', RX(-.75 * g) @ RY(-.10 * g)); p.side(sd, 'shin', RX(1.15 * g)); p.side(sd, 'foot', RX(.35 * g))
                q = ((.75, .30, -.50), (.30, -.75, -.40), (.2, -.8, -.5), (.6, -.2, .7))
            else:
                p.side(sd, 'thigh', RX(.25 * g) @ RY(-.34 * g)); p.side(sd, 'shin', RX(.40 * g)); p.side(sd, 'foot', RX(.60 * g))
                q = ((.92, .15, -.05), (.85, -.05, -.35), (.8, -.1, -.5), (.4, .1, .9))
            mix_arm(p, sd, [(1 - g, IDLE_ARM[sd]), (g, q)], .30, .08, .05)
        p.coat(lambda n, u, i: V(-.62 * side * g, -.10 * g, .10 * g) * (.6 + .4 * i) + n * .10 * g)
        for sd in 'LR':
            p.side(sd, 'ear', RY(-.30 * side * g * (1 if sd == 'L' else -1)))
        return p
    return fn


def turn(A, B, k):
    """Rotation k of the way from A to B."""
    return np.array(Matrix(A.tolist()).to_quaternion().slerp(Matrix(B.tolist()).to_quaternion(), float(k)).to_matrix())


def dash_between(a, b):
    """A diagonal dash: halfway between two straight ones."""
    def fn(t):
        (A, _), (B, _), p = a(t).solve(), b(t).solve(), Pose()
        p.hip = (a(t).hip + b(t).hip) / 2
        p.abs = {n: turn(A[n], B[n], .5) for n in A if BONES[n][0] is not None}
        return p
    return fn


# clip -> pose and travel (x toward his left, y forward)
DASHES = {'DashForward': (dash_forward, (0, 1)), 'DashBack': (dash_back, (0, -1)), 'DashLeft': (dash(1), (1, 0)), 'DashRight': (dash(-1), (-1, 0)),
          'DashForwardLeft': (dash_between(dash_forward, dash(1)), (1, 1)), 'DashForwardRight': (dash_between(dash_forward, dash(-1)), (-1, 1)),
          'DashBackLeft': (dash_between(dash_back, dash(1)), (1, -1)), 'DashBackRight': (dash_between(dash_back, dash(-1)), (-1, -1))}


LAUNCH = .30, .38                                      # crouched and holding; hands down, blast goes off


def launch(t):
    """Crouch with both hands drawn up, slam them straight down, and ride the blast upward. The game holds on the crouch while it charges."""
    a, b = LAUNCH
    g = smooth(0, a, t) * (1 - smooth(a + .02, b, t)); f = smooth(a + .02, b, t) * (1 - smooth(.72, 1, t)); r = max(0, 1 - g - f); u = smooth(b - .02, b + .12, t)
    p = Pose(); torso(p, 0, .13 * r + .44 * g - .06 * f); head(p, 0, -.05 - .30 * g + .24 * f * (1 - u) + .05 * u, 0, .16 * (1 - f))
    p.hip = V(0, -.03 - .05 * g, -.026 - .27 * g) * (1 - u)
    for sd, y in (('L', -.03), ('R', .045)):
        p.leg(sd, J['ankle'] + V(.035 + .05 * g, y * (1 - u) + (.10 if sd == 'L' else .20) * u, (.02 if sd == 'L' else .12) * u), .95 * u, .55 * u, .16 * (1 - u))
    for sd in 'LR':
        mix_arm(p, sd, [(r, IDLE_ARM[sd]), (g, ((.88, .22, -.10), (-.10, -.92, .30), (.05, -.98, -.05), (.05, .0, 1))), (f, ((.42, -.10, -.90), (.10, -.12, -1), (.18, -.96, -.30), (.05, -.25, 1)))],
                [0] + [c * r + .10 * g for c in (REST_L if sd == 'L' else REST_R)[1:]], .08 + .14 * (g + f), -.15 * (1 - r), .10 * g - .06 * f)
        p.side(sd, 'ear', RX(-.35 * g + .30 * f))
    p.coat(lambda n, k, i: n * (.10 * g + .50 * f * (1 - u) + .14 * u * f) * (.6 + .4 * i))
    return p


# ---------------------------------------------------------------- wings
# A wing is two parts: whum from the back to the one joint, and wfore beyond it. whand is only the fixed curve of the tip, so no clip bends it.
FL = rig.flight_layout()
WN = V(0, 1, 0)
SEG = [norm(WING[i + 1] - WING[i]) for i in range(3)]


def wings_spread(t, flap=0.0):
    p = Pose(); w = TAU * t
    a = lambda k: (.030 * np.sin(w - k * .7) if not flap else flap * (np.cos(w - k * .55) * [.52, .30, .22, .20][k] - [.18, .05, .0, .0][k]))
    sweep = .05 * np.sin(w - .5) if not flap else .28 * np.sin(w)
    for sd in 'LR':
        p.side(sd, 'whum', RY(-a(0)) @ RZ(sweep))
        p.side(sd, 'wfore', RY(-a(1)) @ RZ(sweep * .4))
        for i, (n, *_r) in enumerate(FL):
            k = i / len(FL)
            p.side(sd, n, RY(-a(3) * (.25 + .4 * (1 - k)) + .008 * np.sin(w * 2 + i * .9)) @ RX((.02 * np.sin(w + i * .4)) if not flap else .30 * np.sin(w - .6) * (1 - .4 * k)))
    return p


def wings_folded(t):
    p = Pose(); w = TAU * t; b = .012 * np.sin(w)
    tgt = [V(.42 + b, .34, .80), V(.30 + b, .06, -1)]              # up off the back to the one joint, then straight down
    nrm = V(.42, .90, 0)
    for sd in 'LR':
        for b_, d0, d1 in zip(('whum', 'wfore'), SEG, tgt):
            p.side(sd, b_, aim(d0, WN, norm(d1), nrm), True)
        for i, (n, par, r, d, L, W) in enumerate(FL):
            k = i / (len(FL) - 1)
            d1 = norm(V(lerp(.04, -.60, k), .12 + .06 * k + b, -1))
            p.side(sd, n, aim(d, WN, d1, V(.38, .92, .0)), True)
    return p


def wings_glide(t):
    """Held wide and nearly flat, tips breathing on the air."""
    p = Pose(); w = TAU * t
    for sd in 'LR':
        b = .035 * np.sin(w)
        p.side(sd, 'whum', RY(.34 - b) @ RZ(.20)); p.side(sd, 'wfore', RY(.30 - b * .6) @ RZ(-.10))
        for i, (n, *_r) in enumerate(FL):
            k = i / len(FL)
            p.side(sd, n, RY(-.10 * (1 - k) + .012 * np.sin(w * 3 + i * .8)) @ RX(.02 * np.sin(w * 2 + i * .5)))
    return p


def wings_dash(name):
    """Both wings stream out behind the dash, opposite to where he is going, whatever his body is doing underneath."""
    body, (tx, ty) = DASHES[name]

    def fn(t):
        p = Pose(); C = body(t).solve()[0]['chest']; g = smooth(0, .20, t) * (1 - smooth(.60, 1, t))
        for sd in 'LR':
            m = 1 if sd == 'L' else -1; s = norm(V(-tx * m, ty, 0))         # the stream, in this wing's own left-hand space (forward is -y)
            inward, back = max(0, -s[0]), smooth(-.3, .3, s[1])
            # a wing that has to cross the body goes round behind it, or up and over when the stream runs forward
            d = norm(s + V(.42, 0, .32) + inward * V(.12, lerp(.25, .75, back), lerp(1.0, .22, back)))
            hang = V(.35, 0, -.9) + .45 * s
            for b, d0, bend in zip(('whum', 'wfore'), SEG, (V(.22, 0, .22), .15 * s)):
                a = norm(d + bend); T = aim(d0, WN, a, norm(np.cross(a, hang)))
                p.abs[f'{b}_{sd}'] = C.T @ turn(C, T if m > 0 else M @ T @ M, g)
            for i, (n, *_r) in enumerate(FL):
                k = i / len(FL)
                p.side(sd, n, RY(-.22 * (1 - k) * g) @ RX(.10 * np.sin(t * 22 - i * .35) * g))
        return p
    return fn


def wings_dive(t):
    p = Pose(); w = TAU * t
    for sd in 'LR':
        b = .02 * np.sin(w * 2)
        p.side(sd, 'whum', RZ(.85 + b) @ RY(.12)); p.side(sd, 'wfore', RZ(.30))
        for i, (n, *_r) in enumerate(FL):
            p.side(sd, n, RY(.28 * (1 - i / len(FL)) + .015 * np.sin(w * 4 + i)))
    return p


def wings_launch(t):
    """Raised through the crouch, then one huge downstroke as the blast goes off."""
    a, b = LAUNCH; p = Pose(); up = smooth(0, a, t) * (1 - smooth(a, b + .02, t)); dn = smooth(a, b + .04, t) * (1 - smooth(.62, 1, t))
    for sd in 'LR':
        p.side(sd, 'whum', RY(-.30 * up + 1.15 * dn) @ RZ(.25 * up + .10 * dn)); p.side(sd, 'wfore', RY(-.25 * up + .42 * dn))
        for i, (n, *_r) in enumerate(FL):
            p.side(sd, n, RY((.5 - i / len(FL)) * -.20 * up + .10 * dn * (1 - i / len(FL))) @ RX(-.15 * dn))
    return p


def wings_flare(t):
    """Thrown open; turned back against the smash's deep bow so they still stand up behind him."""
    p = Pose(); g = smooth(0, .06, t); k = 1 - smooth(.60, 1, t); q = np.exp(-t / .10) * np.sin(t * 60) * .10
    for sd in 'LR':
        p.side(sd, 'whum', RX(-.85 * k) @ RY(-.10 * k + (1 - g) * .4 + q) @ RZ(-.18 * k), True)
        p.side(sd, 'wfore', RY(.16 * k + q))
        for i, (n, *_r) in enumerate(FL):
            p.side(sd, n, RY((.5 - i / len(FL)) * -.20 * k))
    return p


def blink(t):
    p = Pose(); a = smooth(0, .4, t) * (1 - smooth(.55, 1, t))
    for sd in 'LR':
        p.side(sd, 'lid', RX(1.15 * a))
    return p


is_wing = lambda b: b.startswith('w') or (b[0] in 'ps' and b[1].isdigit())
CLIPS = {'Idle': (idle, 4.0, 'body'), 'Walk': (walk, WALK_T, 'body'), 'Run': (run, RUN_T, 'body'), 'Air': (air, 1.0, 'body'), 'Glide': (glide, 3.0, 'body'), 'Land': (land, 14 / FPS, 'body'),
         **{n: (fn, .60, 'body') for n, (fn, _) in DASHES.items()}, 'Dive': (dive, 1.0, 'body'), 'Smash': (smash, 1.4, 'body'), 'Sweep': (sweep, 1.0, 'body'), 'Smite': (smite, 1.2, 'body'), 'BurstBoth': (burst_both, 46 / FPS, 'body'), 'Launch': (launch, 1.2, 'body'), 'WingsLaunch': (wings_launch, 1.2, 'wing'),
         'AimL': (aim_arm('L'), .60, 'armL'), 'AimR': (aim_arm('R'), .60, 'armR'), 'DrawL': (draw_arm('L'), 1.0, 'armL'), 'DrawR': (draw_arm('R'), 1.0, 'armR'),
         'WingsSpread': (wings_spread, 4.0, 'wing'), 'WingsFolded': (wings_folded, 4.0, 'wing'), 'WingsFlap': (lambda t: wings_spread(t, 1.0), .8, 'wing'), 'WingsGlide': (wings_glide, 3.0, 'wing'),
         **{f'Wings{n}': (wings_dash(n), .60, 'wing') for n in DASHES}, 'WingsDive': (wings_dive, 1.0, 'wing'), 'WingsFlare': (wings_flare, 1.4, 'wing'), 'Blink': (blink, 7 / FPS, 'lid')}
LOOPS = {'Idle', 'Walk', 'Run', 'Glide', 'Dive', 'WingsDive', 'WingsSpread', 'WingsFolded', 'WingsFlap', 'WingsGlide'}
ARM_BONES = ('clavicle', 'upperarm', 'forearm', 'hand') + tuple(f'{n}{i}' for n in FNAME.values() for i in (1, 2, 3))


def bone_set(kind):
    lid = lambda b: b.startswith('lid')
    sock = lambda b: 'socket' in b or b == 'root'
    if kind in ('armL', 'armR'):
        return [f'{b}_{kind[-1]}' for b in ARM_BONES]
    return [b for b in BONES if not sock(b) and {'body': not is_wing(b) and not lid(b), 'wing': is_wing(b), 'lid': lid(b)}[kind]]


def armature():
    arm = bpy.data.armatures.new('OwlRig'); ob = bpy.data.objects.new('Owl', arm)
    bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for b, (p, h, t) in BONES.items():
        e = arm.edit_bones.new(b); e.head, e.tail = h, t
        if p:
            e.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    for q in ob.pose.bones:
        q.rotation_mode = 'QUATERNION'
    return ob


def apply(ob, pose, names, f=None, last=None):
    G, _ = pose.solve()
    for b in names:
        p = BONES[b][0]
        R0 = np.array(ob.data.bones[b].matrix_local.to_3x3())
        q = Matrix((R0.T @ G[p].T @ G[b] @ R0).tolist()).to_quaternion()
        if last is not None:
            if b in last and last[b].dot(q) < 0:
                q.negate()
            last[b] = q
        pb = ob.pose.bones[b]; pb.rotation_quaternion = q
        if b == 'hips':
            pb.location = (R0.T @ pose.hip).tolist()
        if f is not None:
            pb.keyframe_insert('rotation_quaternion', frame=f)
            if b == 'hips':
                pb.keyframe_insert('location', frame=f)


def bake_clips(ob):
    ob.animation_data_create()
    bpy.context.scene.render.fps = FPS
    for name, (fn, T, kind) in CLIPS.items():
        ob.animation_data.action = None
        for pb in ob.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0); pb.location = (0, 0, 0)
        ac = bpy.data.actions.new(name); ob.animation_data.action = ac
        n = max(8, int(round(T * (12 if T > 2 else 24)))); names = bone_set(kind); last = {}
        for i in range(n + 1):
            t = i / n
            apply(ob, fn(t % 1.0 if name in LOOPS else t), names, i * T * FPS / n, last)
        tr = ob.animation_data.nla_tracks.new(); tr.name = name
        st = tr.strips.new(name, 0, ac); st.name = name
        ob.animation_data.action = None
        tr.mute = True


def bind(ob, objs):
    for o in objs:
        o.parent = ob
        m = o.modifiers.new('rig', 'ARMATURE'); m.object = ob
