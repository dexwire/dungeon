"""Skeleton layout. Left-side joints only; the right side is mirrored in x."""
import numpy as np
from util import V, norm, frame, lerp

J = dict(hip=V(.118, 0, .98), knee=V(.160, -.03, .54), ankle=V(.180, .02, .115), ball=V(.185, -.085, .04), toe=V(.195, -.235, .02),
         clav=V(.06, .01, 1.62), sh=V(.312, .015, 1.612))
ARM = norm(V(.70, -.02, -.71))
FORE = norm(V(.62, -.18, -.76))
J['elbow'] = J['sh'] + .30 * ARM
J['wrist'] = J['elbow'] + .265 * FORE
HAND_S = 1.52                                     # big expressive hands, as painted
HF = np.stack([FORE, norm(np.cross(norm(V(.77, 0, .63) - (V(.77, 0, .63) @ FORE) * FORE), FORE)), norm(V(.77, 0, .63) - (V(.77, 0, .63) @ FORE) * FORE)], -1)
if HF[1, 1] > 0:                                  # local y points at the thumb, which faces forward
    HF[:, 1] *= -1
hand_xf = lambda p: J['wrist'] + (np.asarray(p, float) * HAND_S) @ HF.T


def finger_chain(root, lens, d0, curls, z=V(0, 0, 1)):
    pts = [np.asarray(root, float)]
    d = norm(d0)
    side = norm(np.cross(z, d))
    for L, c in zip(lens, curls):
        a = np.radians(c)
        d = norm(d * np.cos(a) + np.cross(side, d) * np.sin(a))
        pts.append(pts[-1] + d * L)
    return np.array(pts)


FING = {1: finger_chain((.092, .034, .002), (.042, .027, .023), (1, .10, 0), (12, 16, 14)),
        2: finger_chain((.097, .011, .004), (.047, .031, .024), (1, .02, 0), (12, 16, 14)),
        3: finger_chain((.093, -.012, .002), (.043, .029, .023), (1, -.05, 0), (13, 17, 14)),
        4: finger_chain((.085, -.033, -.002), (.035, .022, .021), (1, -.14, 0), (14, 17, 14)),
        0: finger_chain((.022, .030, -.010), (.046, .036, .030), (.62, .72, -.22), (0, 8, 8))}
FR = {1: (.0118, .0085), 2: (.0122, .0088), 3: (.0118, .0085), 4: (.0105, .0075), 0: (.0150, .0098)}
FNAME = {0: 'thumb', 1: 'index', 2: 'middle', 3: 'ring', 4: 'pinky'}

# the head is modelled at a neutral size, then enlarged and sunk between the shoulders
HEAD_C, HEAD_S, HEAD_T = V(0, -.015, 1.955), 1.15, V(0, -.030, -.100)
head_xf = lambda p: HEAD_C + (np.asarray(p, float) - HEAD_C) * HEAD_S + HEAD_T

# wing arm: root, elbow, wrist, hand tip
WING = np.array([[.15, .165, 1.60], [.44, .265, 1.99], [.78, .245, 2.38], [1.01, .225, 2.44]])
NP, NS = 10, 13                                   # primaries, secondaries per wing


def flight_layout():
    """(name, parent bone, root, direction, length, width) for each flight feather."""
    out = []
    for i in range(NP):                           # 0 is the outermost primary
        t = i / (NP - 1)
        root = lerp(WING[3], WING[2], t ** .9)
        ang = np.radians(lerp(33, -66, t ** .92))
        L = .86 * (1 - .28 * (1 - t) ** 3) - .10 * t
        d = norm(V(np.cos(ang), .10, np.sin(ang)))
        out.append((f'p{i}', 'whand', root + V(0, .003 * i, 0), d, L, .118 + .01 * t))
    for i in range(NS):
        t = i / (NS - 1)
        s = t * 1.42
        root = lerp(WING[2], WING[1], s) if s < 1 else lerp(WING[1], WING[0], s - 1)
        ang = np.radians(lerp(-70, -97, t))
        L = .74 - .24 * t
        d = norm(V(np.cos(ang), .10, np.sin(ang)))
        out.append((f's{i}', 'wfore' if s < 1 else 'whum', root + V(0, .003 * (NP + i), 0), d, L, .115))
    return out


COAT_N, COAT_SEG = 10, 3                          # skirt chains


def bones():
    """name -> (parent, head, tail)"""
    B = dict(root=(None, V(0, 0, 0), V(0, 0, .2)), hips=('root', V(0, 0, .98), V(0, 0, 1.10)), spine=('hips', V(0, 0, 1.10), V(0, 0, 1.32)),
             chest=('spine', V(0, 0, 1.32), V(0, 0, 1.64)), neck=('chest', V(0, .01, 1.62), V(0, -.01, 1.72)), head=('neck', V(0, -.01, 1.72), V(0, -.01, 2.08)))
    B['gem_socket'] = ('chest', V(0, -.245, 1.540), V(0, -.29, 1.540))
    for sg, sd in ((1, 'L'), (-1, 'R')):
        m = lambda p: np.asarray(p) * V(sg, 1, 1)
        add = lambda n, p, a, b: B.__setitem__(f'{n}_{sd}', (p if p in ('hips', 'chest', 'head') else f'{p}_{sd}', m(a), m(b)))
        add('ear', 'head', head_xf(V(.125, -.075, 2.10)), head_xf(V(.19, -.05, 2.24)))
        add('lid', 'head', head_xf(V(.078, -.140, 1.958)), head_xf(V(.078, -.19, 1.958)))
        add('clavicle', 'chest', J['clav'], J['sh'])
        add('upperarm', 'clavicle', J['sh'], J['elbow'])
        add('forearm', 'upperarm', J['elbow'], J['wrist'])
        add('hand', 'forearm', J['wrist'], hand_xf((.09, 0, 0)))
        add('cast_socket', 'hand', hand_xf((.09, 0, -.06)), hand_xf((.09, 0, -.10)))
        for k, c in FING.items():
            p = 'hand'
            for i in range(3):
                n = f'{FNAME[k]}{i + 1}'
                add(n, p, hand_xf(c[i]), hand_xf(c[i + 1]))
                p = n
        add('thigh', 'hips', J['hip'], J['knee'])
        add('shin', 'thigh', J['knee'], J['ankle'])
        add('foot', 'shin', J['ankle'], J['ball'])
        add('toes', 'foot', J['ball'], J['toe'])
        add('whum', 'chest', WING[0], WING[1])
        add('wfore', 'whum', WING[1], WING[2])
        add('whand', 'wfore', WING[2], WING[3])
        for n, p, r, d, L, W in flight_layout():
            add(n, p, r, r + d * L)
    from parts import coat_ring
    for c in range(COAT_N):
        p = 'hips'
        for s in range(COAT_SEG):
            B[f'coat{c}_{s}'] = (p, coat_ring(c, s), coat_ring(c, s + 1))
            p = f'coat{c}_{s}'
    return B
