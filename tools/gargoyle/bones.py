"""Gargoyle skeleton. Same axes as the owl: Z up, faces -Y, his left is +X. Left side only; the right is mirrored."""
import os, sys
import numpy as np
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'owl'))
from util import V, norm, frame, lerp

unit = lambda *a: norm(V(*a))
J = dict(hips=V(0, .12, 1.16), spine=V(0, .11, 1.38), chest=V(0, .06, 1.66), neck=V(0, -.10, 2.02), head=V(0, -.34, 2.10),
         clav=V(.12, .02, 1.96), sh=V(.47, -.01, 1.97), hip=V(.19, .10, 1.12), knee=V(.32, -.16, .74), hock=V(.31, .17, .37), ball=V(.33, -.02, .075), toe=V(.35, -.25, .03))
ARM, FORE = unit(.62, .06, -.78), unit(.42, -.34, -.84)
J['elbow'] = J['sh'] + .47 * ARM
J['wrist'] = J['elbow'] + .45 * FORE

# hand frame: x along the hand, y towards the thumb, z out of the back of the hand
_z = V(.87, .0, .48); _z = norm(_z - (_z @ FORE) * FORE)
HF = np.stack([FORE, -np.cross(_z, FORE), _z], -1)
hand_xf = lambda p: J['wrist'] + np.asarray(p, float) @ HF.T
FNAME = ('thumb', 'index', 'middle', 'ring')


def _chain(root, lens, d, drop):
    pts, d = [V(*root)], norm(V(*d))
    for i, L in enumerate(lens):
        d = norm(d + V(0, 0, -drop * (i > 0)))
        pts.append(pts[-1] + d * L)
    return np.array(pts)


FING = [_chain((.045, .060, -.015), (.075, .060, .050), (.62, .72, -.25), .10), _chain((.135, .052, 0), (.085, .066, .052), (1, .17, 0), .22),
        _chain((.145, .000, .004), (.092, .070, .055), (1, .0, 0), .22), _chain((.130, -.050, 0), (.082, .062, .050), (1, -.18, 0), .22)]

HEAD_S = 1.28
head_xf = lambda p: J['head'] + np.asarray(p, float) * HEAD_S

TAIL = np.array([[0, .22, 1.13], [0, .50, .95], [0, .80, .68], [0, 1.12, .44], [0, 1.45, .28], [0, 1.78, .20], [0, 2.09, .20], [0, 2.38, .27]])
TAIL_R = np.array([.150, .122, .100, .080, .062, .046, .032, .014])

# wing: root, elbow, wrist, then four fingers of two bones each
WING = np.array([[.17, .24, 1.94], [.66, .46, 2.36], [1.18, .38, 2.98]])
WTIP = np.array([[2.62, .50, 3.22], [2.66, .60, 2.16], [2.12, .62, 1.42], [1.34, .58, 1.12]])
WBOW = np.array([[.05, 0, .22], [.20, -.02, .16], [.17, -.02, .02], [.08, -.02, -.06]])


def wing_finger(i, t):
    """Point on finger i at t = 0 (wrist) .. 1 (tip)."""
    t = np.asarray(t, float)[..., None]
    return WING[2] * (1 - t) + WTIP[i] * t + WBOW[i] * 4 * t * (1 - t) * .9


def bones():
    """name -> (parent, head, tail)"""
    B = dict(root=(None, V(0, 0, 0), V(0, 0, .2)), hips=('root', J['hips'], J['spine']), spine=('hips', J['spine'], J['chest']), chest=('spine', J['chest'], J['neck']),
             neck=('chest', J['neck'], J['head']), head=('neck', J['head'], head_xf(V(0, -.28, .02))), jaw=('head', head_xf(V(0, -.02, -.045)), head_xf(V(0, -.21, -.165))), mouth_socket=('head', head_xf(V(0, -.24, -.09)), head_xf(V(0, -.32, -.09))))
    for i in range(7):
        B[f'tail{i}'] = (f'tail{i - 1}' if i else 'hips', TAIL[i], TAIL[i + 1])
    for sg, sd in ((1, 'L'), (-1, 'R')):
        m = lambda p: np.asarray(p, float) * V(sg, 1, 1)

        def add(n, p, a, b):
            B[f'{n}_{sd}'] = (p if p in ('hips', 'chest', 'head') else f'{p}_{sd}', m(a), m(b))
        add('clavicle', 'chest', J['clav'], J['sh']); add('upperarm', 'clavicle', J['sh'], J['elbow']); add('forearm', 'upperarm', J['elbow'], J['wrist']); add('hand', 'forearm', J['wrist'], hand_xf((.13, 0, 0)))
        for k, c in enumerate(FING):
            p = 'hand'
            for i in range(3):
                n = f'{FNAME[k]}{i + 1}'; add(n, p, hand_xf(c[i]), hand_xf(c[i + 1])); p = n
        add('thigh', 'hips', J['hip'], J['knee']); add('shin', 'thigh', J['knee'], J['hock']); add('meta', 'shin', J['hock'], J['ball']); add('toes', 'meta', J['ball'], J['toe'])
        add('whum', 'chest', WING[0], WING[1]); add('wfore', 'whum', WING[1], WING[2])
        for i in range(4):
            a, b, c = wing_finger(i, 0), wing_finger(i, .5), wing_finger(i, 1)
            add(f'wf{i}a', 'wfore', a, b); add(f'wf{i}b', f'wf{i}a', b, c)
    return B
