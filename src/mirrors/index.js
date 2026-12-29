import { carved } from '../sculpt.js';
import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { Guards } from '../guards.js';
import { mix, move, home } from '../shots.js';
import { ending, gather, trail } from '../story.js';
import { Promenade, Cabinet, Ballroom, LookingGlass, ceiling, PROMENADE, CABINET, BALLROOM, GLASS } from './rooms.js';
import { Waltzer, Hand, Bond } from './foes.js';
import { MirrorOwl, MIRROR } from './owl.js';

/** The Hall of Mirrors, behind the last door of the observatory: the rooms are in rooms.js, what the glass does in glass.js, who lives there in foes.js and owl.js. See runs.js for what the game expects here. */
const make = (Kind) => (world, s) => new Kind(world, s), hand = (room, x, z, team, mid = false) => ({ kind: 'hand', room, team, mid, at: [x, z], make: make(Hand) });
/** Two who dance together, going round (x, z) at a distance of `ring`. */
const couple = (room, x, z, team, ring = 0, turn = 0, mid = false) => { const bond = new Bond(x, z, ring, turn); return [false, true].map((lady) => ({ kind: 'waltzer', room, team, mid, lady, bond, at: [x, z], make: make(Waltzer) })); };
const C = CABINET.south, B = BALLROOM.z, R = BALLROOM.ring, G = GLASS.z;
const spawns = {
  promenade: [...couple('promenade', 0, 20, 1), hand('promenade', -9, 27, 2), hand('promenade', -9, 36, 2), ...couple('promenade', -2, 55, 3, 1.5), ...couple('promenade', 3, 61, 3, 1, 2), hand('promenade', -9, 62, 3, true)],
  cabinet: [hand('cabinet', 0, C + 5, 1), ...couple('cabinet', -6, C + 15, 2), hand('cabinet', 5, C + 25, 3), hand('cabinet', -5, C + 26, 3), ...couple('cabinet', -8, C + 35, 4), ...couple('cabinet', 4, C + 45, 5, 1), hand('cabinet', 0, C + 46, 5), hand('cabinet', 0, C + 55, 6, true)],
  ballroom: [...couple('ballroom', 0, B, 1, R, 0), ...couple('ballroom', 0, B, 1, R, 2.09), ...couple('ballroom', 0, B, 1, R, 4.19), ...couple('ballroom', 0, B, 1, 0, 0, true), hand('ballroom', 0, 186, 2), hand('ballroom', 0, 192, 2, true)],
  glass: [],
};
let hall = null;
const STAND = [0, G + 9], owl = (draw, y0, y1) => (o, k, g) => { const p = g.hero.position; draw(o, k, g); o.look.set(p.x, p.y + y0 + (y1 - y0) * k, p.z); };
/** Up, and out through the broken mirror over the snow. He is put where he should be frame by frame, because the wall still stands for everyone else. */
const away = ({ hero, scenes }, k) => { if (hero.position.y > 3.4) scenes.lift = false; hero.position.z = STAND[1] + 30 * Math.max(0, k - 0.16) ** 1.6; hero.root.updateMatrixWorld(true); };

export const MIRRORS = {
  name: 'The Hall of Mirrors',
  levels: ['promenade', 'cabinet', 'ballroom', 'glass'],
  scenes: {
    promenade: { name: 'The Promenade', shots: [move(4.0, [7.2, 1.3, 9], [5.4, 4.8, 21], [-6, 3.2, 27], [-3, 3.4, 44]), trail(4.2), home(1.8, 2.0)] },
    cabinet: { name: 'The Cabinet of Doors', shots: [move(4.0, [-11, 1.3, C + 4.4], [-5.4, 2.2, C + 1.8], [-6, 2.8, C + 10], [-1, 2.2, C + 10]), trail(4.2, 0, -1, 5.4), home(1.8, 2.0)] },
    ballroom: { name: 'The Ballroom', shots: [move(4.4, [6.5, 0.9, B - 25], [3, 6.8, B - 20], [-3, 5, B], [0, 1.6, B]), move(2.8, [-2, 1.2, B - 13], [-1, 1.6, B - 9], [0, 9, B], [0, 11, B]), home(1.8, 2.0)] },
    glass: { name: 'The Looking Glass', shots: [move(4.2, [-7, 1.2, G - 16], [6, 5.5, G - 15], [0, 14, G], [0, 6, GLASS.north]), move(3.4, [2.2, 1.7, GLASS.south + 9], [0.6, 1.8, GLASS.south + 13], [0, 3.4, GLASS.north], [0, 2.6, GLASS.north]), home(1.8, 2.0)] },
  },
  bosses: { glass: { name: 'The Mirror Owl', hp: MIRROR.hp, title: [4.7, 2.5], from: G - 9 } },
  notes: {},
  // the great mirror is gone, the sun comes up in the hole it has left, and the owl flies out into it
  // then the house by daylight, see story.js
  ending: { stand: STAND, stay: 'Stay in the hall of mirrors', ...ending([
    [5.6, (o, k, g) => { gather(o, g.hero, [0, 7.2, GLASS.north + 14], k); mix(o.eye, [-4.6, 1.5, G - 6], [-1.6, 3.2, G - 9], k); mix(o.look, [0, 5.0, GLASS.north], [0, 6.6, GLASS.north], k); }, (g) => { g.hero.halt(); g.hero.revive(STAND); g.hero.heading = g.hero.base = 0; hall.opening = true; g.scenes.day = 1; return true; }],
    [3.6, owl((o, k) => mix(o.eye, [2.3, 1.2, STAND[1] + 2.6], [0.9, 1.8, STAND[1] + 2.9], k), 1.5, 1.7)],
    [6.4, owl((o, k, g) => { away(g, k); mix(o.eye, [2.6, 0.7, STAND[1] - 6.4], [0.5, 1.5, STAND[1] - 1.5], k); }, 1.4, 0.8), (g) => { g.hero.jump(); g.scenes.lift = true; return true; }],
  ]) },
  // porcelain and glass, and the clank of empty steel
  sounds: {
    waltzer: { size: 1, rate: 1.15, gain: 0.7, wake: 'ding', crumble: 'chain', roar: 'chain', growl: 'chain', grunt: 'clank', groan: 'ghostWail', stomp: 'tick', chip: 'clank', poof: 'chandelier', spit: 'swipe', on: { slash: ['swoop', { gain: 0.9, rate: 1.3 }], lunge: ['chain', { gain: 0.8, rate: 1.3 }], throw: ['ding', { gain: 1, rate: 0.8 }], grieve: ['ghostWail', { gain: 0.9, rate: 1.2, wet: 1 }] }, let: { lunge: ['swipe', { gain: 1.2, rate: 1.2 }] } },
    hand: { size: 1, rate: 1.1, gain: 0.75, wake: 'glassStir', crumble: 'glassStir', roar: 'glassStir', growl: 'glassStir', grunt: 'glassHit', groan: 'glassBreak', stomp: 'glassHit', chip: 'glassHit', poof: 'glassBreak', spit: 'glassStir', on: { sink: ['glassStir', { gain: 0.8, rate: 0.7 }], well: ['ghostWail', { gain: 0.6, rate: 1.4 }], erupt: ['glassBreak', { gain: 0.7, rate: 1.3 }] }, let: { slam: ['glassBreak', { gain: 0.8, rate: 0.9 }] } },
    mirrorowl: { size: 1, rate: 1, gain: 0.9, grunt: 'none', groan: 'ghostWail', chip: 'glassHit', poof: 'glassBreak', stomp: 'none', on: { daze: ['chandelier', { gain: 0.9, rate: 1.2 }] } },
    copy: { size: 1, gain: 0, poof: 'none' },
  },
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = ceiling;
    const levels = { promenade: new Promenade(kit, solids), cabinet: new Cabinet(kit, solids), ballroom: new Ballroom(kit, solids), glass: (hall = new LookingGlass(kit, solids)) }, doors = (from, P, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [P.north, to.south + 12], behind: [P.south - 4, to.south] });
    const exits = { promenade: doors('promenade', PROMENADE, CABINET), cabinet: doors('cabinet', CABINET, BALLROOM), ballroom: doors('ballroom', BALLROOM, GLASS) };
    return { solids, levels, ceiling: 20, spawns, exits, starts: { promenade: [0, 5], cabinet: [0, CABINET.south + 4], ballroom: [0, BALLROOM.south + 4], glass: [0, GLASS.south + 4] }, mids: { promenade: 36, cabinet: 105, ballroom: B, glass: G } };
  },
  async people(world, hero) {
    await carved('lord', 'lady', 'grasp');
    const glass = new MirrorOwl(world, hero); for (const k of ['promenade', 'cabinet', 'ballroom']) glass.haunt(world.levels[k]);
    return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { promenade: null, cabinet: null, ballroom: null, glass } };
  },
};
