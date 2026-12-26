"""The guardian lion's poses and moves. moves.py <work dir> clip:time[:view] ... renders poses from make.py's look.blend."""
import bpy, numpy as np
from skeleton import *
import clips
from clips import M, RX, RY, RZ, aim
from util import *

WALK_T, WALK_SPEED, RUN_T, RUN_SPEED = 1.0, .95, .50, 3.6


class Pose(clips.Pose):
    bones = bones()

    def torso(s, pitch=0., bend=0., twist=0., roll=0.):
        """pitch raises the chest over the hips, bend arches the back, twist turns the front to his left."""
        s.rel['hips'] = RX(-pitch) @ RY(roll); s.rel['spine'] = RX(-bend * .5) @ RZ(twist * .5); s.rel['chest'] = RX(-bend * .5) @ RZ(twist * .5)

    def head(s, yaw=0., pitch=0., roll=0., jaw=.3):
        """In world terms: the head keeps its aim whatever the body does. jaw 1 is wide open, as sculpted."""
        s.abs['neck'] = RZ(yaw * .5) @ RX(-pitch * .5); s.abs['head'] = RZ(yaw) @ RX(-pitch) @ RY(roll); s.rel['jaw'] = RX(-.40 * (1 - jaw))

    def tail(s, up=0., sway=0., t=0., wave=0.):
        for i in range(3): s.rel[f'tail{i}'] = RX(up) @ RY(sway * .4 + wave * np.sin(TAU * t - i * .9))

    def _reach(s, sd, a, b, c, foot, pole):
        """Two-bone reach: joint a to joint c with the middle joint b bending towards pole."""
        S = V(1 if sd == 'L' else -1, 1, 1); l1, l2 = np.linalg.norm(J[b] - J[a]), np.linalg.norm(J[c] - J[b]); mk = (lambda R: R) if sd == 'L' else (lambda R: M @ R @ M); n = {'sh': ('upperarm', 'forearm'), 'hip': ('thigh', 'shin')}[a]

        def bend(H):
            h = H[f'{n[0]}_{sd}'] * S; v = np.asarray(foot, float) - h; D = np.clip(np.linalg.norm(v), .10, (l1 + l2) * .998); d = norm(v); ca = np.clip((l1 ** 2 + D ** 2 - l2 ** 2) / (2 * l1 * D), -1, 1); q = norm(pole - (pole @ d) * d)
            k = h + l1 * (ca * d + np.sqrt(1 - ca ** 2) * q); return norm(k - h), norm(h + d * D - k), q
        d1, d2 = norm(J[b] - J[a]), norm(J[c] - J[b])
        s.abs[f'{n[0]}_{sd}'] = lambda H, G: mk(aim(d1, pole, bend(H)[0], bend(H)[2])); s.abs[f'{n[1]}_{sd}'] = lambda H, G: mk(aim(d2, pole, bend(H)[1], bend(H)[2]))

    def fore(s, sd, off=(0, 0, 0), curl=0., yaw=0.):
        """Front paw, as an offset from where it stands. curl tips the toes down."""
        s._reach(sd, 'sh', 'elbow', 'wrist', J['wrist'] + np.asarray(off, float), V(.15, 1, .1)); R = RZ(yaw) @ RX(curl); s.abs[f'hand_{sd}'] = R if sd == 'L' else M @ R @ M

    def hind(s, sd, off=(0, 0, 0), heel=0., toe=0., yaw=0.):
        T = RZ(yaw) @ RX(heel); s._reach(sd, 'hip', 'knee', 'hock', J['ball'] + np.asarray(off, float) + T @ (J['hock'] - J['ball']), V(.25, -1, .1)); R = RZ(yaw) @ RX(toe)
        s.abs[f'meta_{sd}'] = T if sd == 'L' else M @ T @ M; s.abs[f'toes_{sd}'] = R if sd == 'L' else M @ R @ M

    def stand(s, wide=.02, stag=.03, drop=0., back=0.):
        s.hip = V(0, back, -drop)
        for sd, k in (('L', 1), ('R', -1)): s.fore(sd, (wide, -stag * k, 0)); s.hind(sd, (wide, stag * k, 0))


def perch(t):
    """Sits bolt upright like the pair outside a temple, one paw raised."""
    p = Pose(); p.hip = V(0, .06, -.33); p.torso(.62, -.10); p.head(.0, .02, 0, .9); p.tail(.32)
    p.fore('L', (.02, .06, 0)); p.fore('R', (.03, -.14, .20), .15)
    for sd in 'LR': p.hind(sd, (.05, -.10, 0), 0, 0, .30)
    return p


def idle(t):
    """Head low, rocking from paw to paw, one paw scraping the floor, tail lashing."""
    w = TAU * t; b = np.sin(2 * w); sway = np.sin(w); lift = smooth(.55, .63, t) * (1 - smooth(.78, .88, t)); drag = smooth(.63, .80, t); p = Pose(); p.stand(.035, .05, .055 + .012 * b); p.hip = p.hip + V(.035 * sway, .015 * np.cos(w), 0)
    p.torso(-.09 + .03 * b, .04 * b, .13 * np.sin(w + .4), .05 * sway); p.head(.16 * np.sin(w + .2), -.08 + .06 * b, .09 * np.sin(w + 1), .45 + .3 * b); p.tail(.05 * b, 0, t, .34)
    p.fore('L', (.035, -.05 - .10 * lift + .16 * lift * drag, .06 * lift * (1 - drag)), .5 * lift * (1 - drag)); return p


def roar(t):
    sh = .015 * np.sin(t * 150); p = Pose(); p.stand(.05, .05, .06); p.torso(-.12 + sh, .10); p.head(sh, .22, sh, 1.15); p.tail(-.15, 0, t * 2, .16); return p


def wake(t):
    k = smooth(.15, .45, t); p = clips.blend(perch(0), roar(t), k); q = clips.blend(p, idle(0), smooth(.82, 1, t)); q.hip = q.hip + V(np.exp(-((t - .12) / .07) ** 2) * .018 * np.sin(t * 220), 0, 0); return q


def gait(t, T, speed, stance, order, lift, reach):
    """Foot offsets for one stride; order = when each foot lands (front L, front R, hind L, hind R)."""
    A = speed * stance * T / 2; out = []
    for o in order:
        q = (t + o) % 1
        if q < stance: k = q / stance; out.append((-A + 2 * A * k, 0., smooth(.7, 1, k)))
        else: k = (q - stance) / (1 - stance); out.append((A - 2 * A * smooth(0, 1, k) - reach * np.sin(np.pi * k), lift * np.sin(np.pi * k ** .8), 1 - smooth(.35, 1, k)))
    return out


def walk(t):
    """A low, heavy prowl."""
    w = TAU * t; g = gait(t, WALK_T, WALK_SPEED, .62, (0, .5, .75, .25), .085, 0); p = Pose(); p.hip = V(.018 * np.sin(w), 0, -.06 + .010 * np.cos(2 * w)); p.torso(-.07 + .04 * np.sin(2 * w), .03 * np.sin(2 * w), .17 * np.sin(w), .09 * np.sin(w + .5)); p.head(-.13 * np.sin(w), -.13 + .06 * np.sin(2 * w), .07 * np.sin(w), .40 + .12 * np.sin(2 * w)); p.tail(.05, 0, t, .32)
    for sd, (y, z, c) in zip('LR', g[:2]): p.fore(sd, (0, y, z), .70 * c)
    for sd, (y, z, c) in zip('LR', g[2:]): p.hind(sd, (0, y, z), .45 * c, .35 * c)
    return p


def run(t):
    """A bounding gallop: the back gathers and stretches."""
    w = TAU * t; g = gait(t, RUN_T, RUN_SPEED, .34, (0, .10, .52, .62), .15, .04); p = Pose(); p.hip = V(0, 0, -.05 + .055 * np.sin(w - .4)); p.torso(.16 * np.sin(w + .4), .28 * np.sin(w + 1.8)); p.head(0, -.05 + .06 * np.sin(w), 0, .65); p.tail(.35 + .2 * np.sin(w), 0, t, .06)
    for sd, (y, z, c) in zip('LR', g[:2]): p.fore(sd, (0, y * .85, z), 1.1 * c)
    for sd, (y, z, c) in zip('LR', g[2:]): p.hind(sd, (.01, y * .85, z), .7 * c, .6 * c)
    return p


def hop(t):
    """Springs back off all fours. Off the ground from about a quarter to three quarters."""
    c = smooth(0, .15, t) * (1 - smooth(.18, .30, t)); a = smooth(.18, .32, t) * (1 - smooth(.62, .75, t)); g = smooth(.66, .77, t) * (1 - smooth(.80, 1, t)); p = Pose(); p.hip = V(0, .05 * c - .04 * a, -.05 - .12 * c - .10 * g)
    p.torso(-.12 * c + .20 * a - .10 * g, .10 * a, .10 * a); p.head(0, .14 * c + .02 * a, .08 * a, .4 + .5 * a); p.tail(-.2 * c + .35 * a, 0, t, .1)
    for sd, o in (('L', 0), ('R', .04)): p.fore(sd, (.04, -.05 * c - .10 * a, (.17 - o) * a), .8 * a); p.hind(sd, (.04, .05 * c - .06 * a, (.10 + o) * a), .5 * a, .5 * a)
    return p


def taunt(t):
    """Shakes out its mane, then plants its feet and roars."""
    k = smooth(0, .10, t) * (1 - smooth(.40, .50, t)); r = smooth(.46, .58, t) * (1 - smooth(.86, 1, t)); s = k * np.sin(t * 62); sh = r * .02 * np.sin(t * 170); p = Pose(); p.stand(.05 + .02 * r, .06, .05 + .04 * r); p.hip = p.hip + V(.02 * s, .06 * r, 0)
    p.torso(-.06 - .10 * r + sh, .08 * r, .12 * s, .06 * s); p.head(.30 * s + sh, -.14 * k + .26 * r, .42 * np.sin(t * 62 - .8) * k + sh, .35 + .85 * r); p.tail(-.18 * r, .25 * s, t * 2, .20); return p


def bite(t):
    """Draws the head back, then lunges with a snap and a shake."""
    g = smooth(0, .30, t) * (1 - smooth(.34, .44, t)); f = smooth(.34, .44, t) * (1 - smooth(.62, 1, t)); snap = smooth(.40, .47, t); shake = f * np.sin(t * 60) * .22 * smooth(.45, .5, t); p = Pose()
    p.hip = V(0, .10 * g - .20 * f, -.05 - .07 * g - .02 * f); p.torso(.02 - .10 * g + .10 * f, .12 * g - .05 * f, .20 * g - .10 * f); p.head(.25 * g + shake, .30 * g - .12 * f, .25 * f + shake, .4 + .8 * g + .7 * f * (1 - snap)); p.tail(-.2 * g + .3 * f, 0, t, .1)
    p.fore('L', (.03, .02 - .22 * f, .10 * np.exp(-((t - .38) / .05) ** 2)), 0); p.fore('R', (.03, .02, 0)); p.hind('L', (.03, .03, 0), .25 * f, 0); p.hind('R', (.03, -.05, 0), .35 * f, 0); return p


def pounce(t):
    """0 to .5 gathers itself on the ground, wriggling; .5 to 1 is the leap, stretched out with claws first."""
    g = smooth(0, .22, t) * (1 - smooth(.46, .56, t)); f = smooth(.46, .60, t); p = Pose(); wig = g * np.sin(t * 75) * .05
    p.hip = V(wig, .10 * g, -.05 - .16 * g + .03 * f); p.torso(-.10 * g + .22 * f * (1 - 1.5 * smooth(.7, 1, t)), .10 * f, wig); p.head(0, .12 * g + .02 * f, 0, .3 + .9 * f); p.tail(-.25 * g + .5 * f, 0, t * 3, .12 * g)
    late = smooth(.75, 1, t)
    for sd, o in (('L', 0), ('R', .05)):
        p.fore(sd, (.04 * (1 - f) + .05 * f, -.06 * g - (.40 - o) * f, (.36 - .20 * late) * f), -.45 * f); p.hind(sd, (.04, .02 * g + (.34 - o) * f - .30 * late, .16 * f), .9 * f, .8 * f)
    return p


def land(t):
    g = 1 - smooth(.20, 1, t); p = Pose(); p.stand(.03 + .05 * g, .04, .035 + .13 * g, -.04 * g); p.torso(-.04 - .16 * g, 0); p.head(0, -.04 + .15 * g, 0, .45 + .4 * g); p.tail(.3 * g); return p


def hit(t):
    g = smooth(0, .15, t) * (1 - smooth(.35, 1, t)); p = Pose(); p.stand(.05, .06, .035 + .07 * g, .10 * g); p.torso(.12 * g, 0, .35 * g, .15 * g); p.head(-.45 * g, .30 * g, .35 * g, .45 + .7 * g); p.tail(.4 * g, .5 * g); return p


def death(t):
    """Rears back, legs give way, and it settles into stone."""
    a = smooth(0, .22, t) * (1 - smooth(.30, .55, t)); k = smooth(.28, .70, t); p = Pose(); p.hip = V(.03 * k, .08 * a, -.035 - .34 * k); p.torso(.30 * a - .05 * k, 0, .15 * a - .20 * k, .20 * k); p.head(.25 * a + .30 * k, .45 * a - .30 * k, .35 * k, .5 + .6 * a); p.tail(.3 * k, .8 * k)
    p.fore('L', (.10 * k, -.05 - .20 * k, .0), 0, .2 * k); p.fore('R', (.10 * k, -.02 - .06 * k, .16 * a), 0, .3 * k)
    for sd in 'LR': p.hind(sd, (.10 * k, -.10 * k, 0), 0, 0, .4 * k)
    return p


def stomp(t):
    """The giant's: rears up on his hind legs, hangs there, and brings both paws down at .55."""
    c = smooth(0, .12, t) * (1 - smooth(.14, .28, t)); u = smooth(.12, .38, t) * (1 - smooth(.47, .55, t)); d = smooth(.50, .55, t) * (1 - smooth(.66, 1, t)); p = Pose(); p.hip = V(0, .07 * c + .10 * u - .05 * d, -.05 - .08 * c - .07 * u - .09 * d)
    p.torso(-.10 * c + .85 * u - .20 * d, .10 * c - .15 * u + .10 * d); p.head(.06 * u * np.sin(t * 40), .10 * c + .22 * u - .10 * d, 0, .4 + .7 * u + .5 * d); p.tail(.15 * c - .20 * u + .35 * d, 0, t, .1)
    for sd, o in (('L', 0), ('R', .05)): p.fore(sd, (.04 + .06 * u, -.05 * c - .10 * u - .10 * d, (.62 - o) * u), .9 * u); p.hind(sd, (.07, .02 * c - .06 * u, 0), .10 * u, 0, .15 * u)
    return p


def paw(t):
    """The giant's: head down, scraping the floor before he charges."""
    k = smooth(0, .15, t); f = smooth(.80, 1, t); s = (t * 3) % 1; lift = np.sin(np.pi * smooth(.60, 1, s)); y = -.14 + .26 * smooth(.05, .60, s) - .26 * smooth(.60, 1, s); p = Pose(); p.stand(.045, .05, .05 + .05 * k); p.hip = p.hip + V(.015 * np.sin(TAU * t * 3), .05 * k + .05 * f, 0)
    p.torso(-.17 * k, .08 * k, .06 * np.sin(TAU * t * 3)); p.head(0, -.28 * k + .10 * f, .06 * np.sin(TAU * t * 3), .3 + .5 * f); p.tail(.25 * k, 0, t * 2, .22); p.fore('L', (.04, -.05 + y * k * (1 - f), .13 * lift * k * (1 - f)), .7 * lift * k); return p


def swat(t):
    """The giant's: a wide sweep of the left paw, landing at .42."""
    g = smooth(0, .28, t) * (1 - smooth(.33, .44, t)); f = smooth(.33, .46, t); e = f * (1 - smooth(.60, 1, t)); up = max(g, np.sin(np.pi * np.clip((t - .30) / .28, 0, 1))); p = Pose(); p.hip = V(-.05 * g, .06 * g - .10 * e, -.05 - .05 * g - .04 * e)
    p.torso(.14 * g, 0, .32 * g - .42 * e, -.12 * g + .12 * e); p.head(.22 * g - .15 * e, .10 * g - .08 * e, -.15 * g + .15 * e, .5 + .6 * max(g, e)); p.tail(.1, -.5 * g + .6 * e, t, .1)
    p.fore('L', (.30 * g - .30 * e, -.04 - .20 * g - .30 * e, .38 * up * (1 - .4 * e)), -.3 * up, .5 * g - .7 * e); p.fore('R', (.04, .02, 0)); p.hind('L', (.04, .05, 0), .15 * e); p.hind('R', (.04, -.04, 0), .15 * e); return p


def daze(t):
    """The giant's: after running into a wall. Sits back, then sways with his head hanging."""
    j = np.exp(-(t / .06) ** 2); k = smooth(0, .12, t) * (1 - smooth(.80, 1, t)); w = TAU * t * 2.5; p = Pose(); p.stand(.05 + .03 * k, .05, .05 + .08 * k + .05 * j, .10 * k); p.hip = p.hip + V(.04 * k * np.sin(w), 0, 0)
    p.torso(-.05 * k + .15 * j, .05 * k, .10 * k * np.sin(w), .10 * k * np.sin(w + .5)); p.head(.30 * k * np.sin(w - .6), -.30 * k + .4 * j, .28 * k * np.sin(w - 1.1), .7); p.tail(.05 - .1 * k, .3 * k * np.sin(w), t, .08); return p


CLIPS = {'Perch': (perch, .5), 'Wake': (wake, 1.7), 'Idle': (idle, 2.6), 'Walk': (walk, WALK_T), 'Run': (run, RUN_T), 'Hop': (hop, .6), 'Taunt': (taunt, 1.5), 'Bite': (bite, .95), 'Pounce': (pounce, 1.1), 'Land': (land, .45), 'Hit': (hit, .5), 'Death': (death, 1.4)}
GREAT = {'Stomp': (stomp, 1.7), 'Paw': (paw, 1.3), 'Swat': (swat, 1.05), 'Daze': (daze, 2.4)}                    # only the giant has these
LOOPS = {'Idle', 'Walk', 'Run', 'Perch'}

if __name__ == '__main__':
    import preview
    W = sys.argv[1]; bpy.ops.wm.open_mainfile(filepath=f'{W}/look.blend'); rig = clips.armature('Lion', Pose.bones); bpy.data.objects.remove(bpy.data.objects['Sculpt']); clips.bind(rig, [bpy.data.objects[k] for k in ('Hide', 'Glow')])
    preview.lights(); preview.VIEWS = {'q': ((2.6, -3.3, 1.2), (0, 0, .62), 46), 's': ((4.1, 0, .9), (0, 0, .62), 46), 'f': ((0, -4.2, .9), (0, 0, .62), 46)}
    for a in sys.argv[2:]:
        n, t, v = (a.split(':') + ['q'])[:3]; clips.apply(rig, {**CLIPS, **GREAT}[n][0](float(t))); preview.shoot(f'{W}/p_{n}{t}', [v], 300, 4)
