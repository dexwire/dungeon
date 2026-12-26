"""Guardian lion skeleton, on four legs. Same axes as the owl: Z up, faces -Y, its left is +X. Left side only; the right is mirrored."""
import os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path += [os.path.join(HERE, '..', 'owl'), os.path.join(HERE, '..', 'gargoyle')]
from util import V, norm

J = dict(hips=V(0, .42, .62), spine=V(0, .18, .65), chest=V(0, -.08, .67), neck=V(0, -.30, .78), head=V(0, -.46, .95),
         sh=V(.17, -.22, .60), elbow=V(.205, -.12, .37), wrist=V(.21, -.20, .13), paw=V(.215, -.36, .035),
         hip=V(.13, .42, .56), knee=V(.20, .24, .37), hock=V(.19, .47, .20), ball=V(.195, .40, .055), toe=V(.205, .27, .03))
TAIL = np.array([(0, .56, .70), (0, .68, .86), (0, .72, 1.06), (0, .67, 1.32)])
head_xf = lambda p: J['head'] + np.asarray(p, float) * HEAD_S
HEAD_S = 1.08
CENTRE = ('root', 'hips', 'spine', 'chest', 'neck', 'head', 'jaw', 'mouth_socket')

def bones():
    """name -> (parent, head, tail)"""
    B = dict(root=(None, V(0, 0, 0), V(0, 0, .2)), hips=('root', J['hips'], J['spine']), spine=('hips', J['spine'], J['chest']), chest=('spine', J['chest'], J['neck']), neck=('chest', J['neck'], J['head']),
             head=('neck', J['head'], head_xf((0, -.28, .04))), jaw=('head', head_xf((0, -.01, -.05)), head_xf((0, -.23, -.17))), mouth_socket=('head', head_xf((0, -.22, -.08)), head_xf((0, -.32, -.08))))
    for i in range(3):
        B[f'tail{i}'] = (f'tail{i - 1}' if i else 'hips', TAIL[i], TAIL[i + 1])
    for sg, sd in ((1, 'L'), (-1, 'R')):
        for n, p, a, b in (('upperarm', 'chest', 'sh', 'elbow'), ('forearm', 'upperarm', 'elbow', 'wrist'), ('hand', 'forearm', 'wrist', 'paw'), ('thigh', 'hips', 'hip', 'knee'), ('shin', 'thigh', 'knee', 'hock'), ('meta', 'shin', 'hock', 'ball'), ('toes', 'meta', 'ball', 'toe')):
            B[f'{n}_{sd}'] = (p if p in CENTRE else f'{p}_{sd}', J[a] * V(sg, 1, 1), J[b] * V(sg, 1, 1))
    return B
