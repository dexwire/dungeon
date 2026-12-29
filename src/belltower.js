import { Solids } from './solids.js';
import { Guards } from './guards.js';
import { Tower, middle } from './tower.js';
import { Bat } from './bats.js';
import { Saint } from './saints.js';
import { GreatBell, GREATBELL } from './greatbell.js';
import { mix, move, home, statue, round } from './shots.js';

/** The bell tower: the rooms are in tower.js, who lives there in bats.js, saints.js and greatbell.js. See runs.js for what the game expects here. */
const KEYS = ['ropes', 'clock', 'bells', 'belfry'];
const bat = (x, y, z, team, o = {}) => ({ kind: 'bat', team, y, at: [x, z], cord: 1.2, ...o, make: (world, s) => new Bat(world, s) });
/** pen: the floor it keeps to, [x0, x1, z0, z1]. Everything here is measured from the middle of its room. */
const saint = (x, y, z, team, pen, o = {}) => ({ kind: 'saint', team, y, at: [x, z], pen, ...o, make: (world, s) => new Saint(world, s) });
const ALL = [-12.6, 12.6, -12.6, 12.6], NORTH = [-9, 9, 12.1, 12.9], SOUTH = [-9, 9, -12.9, -12.1];
const ROOMS = {
  ropes: [bat(-3.4, 5.2, -1, 0), bat(3.4, 5.6, 0.5, 0), bat(0, 4.8, 4.5, 0), saint(0, 7, 12.4, 1, NORTH), bat(-4.5, 11.2, -4, 1), bat(4.6, 11.6, 2, 1), bat(0, 12.4, 5, 1, { mid: true }), saint(0, 14, -12.4, 2, SOUTH), bat(-3.6, 17.6, 3, 2), bat(3.8, 17.2, -2, 2)],
  clock: [saint(-2.6, 0, 2, 0, ALL), saint(3, 0, 4.5, 0, ALL), bat(0.5, 6.4, -1, 0), saint(0, 7, 12.5, 1, [-7, 7, 12.2, 12.9], { mid: true }), bat(-1.5, 11.6, 0, 1), bat(1.5, 11.2, 4, 1), saint(12.4, 14, 0, 2, [12.1, 12.9, -6, 7]), bat(0, 17.8, 1.5, 2, { mid: true }), bat(-3, 17.4, -4, 2)],
  bells: [bat(-9.7, 7.6, -6, 0, { cord: 1.1 }), bat(-4.1, 7.6, 5, 0, { cord: 1.1 }), bat(-9.7, 7.6, 7, 0, { cord: 1.1 }), saint(4, 0, 5, 0, ALL), saint(6, 5, -12.4, 1, [-2.5, 12, -12.9, -12.2]), bat(4.1, 12.8, -6, 1, { cord: 1.1 }), bat(9.7, 12.8, 6, 1, { cord: 1.1, mid: true }), saint(-12.4, 14, 0, 2, [-12.9, -12.1, -7, 7], { mid: true }), bat(-3, 16.4, 5.4, 2, { cord: 1.3 }), bat(4, 16.4, 5.4, 2, { cord: 1.3, mid: true })],
  belfry: [saint(-5, 0, 7, 0, ALL), saint(5, 0, 7, 0, ALL), saint(0, 0, 10.5, 0, ALL, { mid: true }), bat(-6, 13, 0, 0, { cord: 1.4 }), bat(6, 13, 0, 0, { cord: 1.4 }), bat(8.2, 12.6, 0, 0, { cord: 1.8, mid: true }), ...[0, 1, 2, 3].map((i) => bat(0, -6, i, 9, { wild: true }))],
};
const SPAWNS = Object.fromEntries(KEYS.map((k, i) => [k, ROOMS[k].map((s) => ({ ...s, at: [s.at[0], s.at[1] + middle(i)], pen: s.pen && [s.pen[0], s.pen[1], s.pen[2] + middle(i), s.pen[3] + middle(i)], look: [0, middle(i) - 9] }))]));

const STAND = [3, middle(3) + 3], owl = (draw, y0, y1) => (o, k, g) => { const p = g.hero.position; draw(o, k); o.look.set(p.x, p.y + y0 + (y1 - y0) * k, p.z); };

export const TOWER_RUN = {
  levels: KEYS,
  scenes: {
    ropes: { name: 'The Rope Room', shots: [move(4.4, [-4.5, 1.2, -11], [-8.5, 7, -8.5], [2, 9, 4], [3, 14, 6]), round(2.6, statue('bat'), [0.7, 0.2], [4.6, 3.6], [-0.9, -0.3], -0.4), home(2.2, 2.2)] },
    clock: { name: 'The Clockwork', shots: [move(4.4, [8.5, 2.2, 50], [4, 9.5, 51], [-3, 8, 66], [0, 13, 74]), round(2.8, statue('saint'), [0.8, 0.35], [4.2, 3.2], [0.8, 1.5], 1.2), home(2.2, 2.2)] },
    bells: { name: 'The Swinging Bells', shots: [move(5.2, [-1, 1.5, 109], [9, 12, 110], [-5, 9, 121], [-3, 13, 123]), home(2.4, 2.4)] },
    belfry: { name: 'The Belfry', shots: [move(4.0, [13, 5, 167], [6, 3, 168.5], [-9, 7, 192], [-3, 9, 184]), move(3.0, [5.5, 1.6, 173.5], [4.2, 1.2, 174.5], [0, 10, 180]), home(2.2, 2.2)] },
  },
  bosses: { belfry: { name: 'The Great Bell', hp: GREATBELL.hp, title: [3.9, 2.6], from: -1e9 } },
  ending: { stand: STAND, stay: 'Stay on the tower', shots: [
    [5.4, (o, k) => { mix(o.eye, [-8, 1.3, 171], [-9.5, 3.2, 169], k); mix(o.look, [6, 3.2, 186], [6, 4.4, 186], k); }, (g) => { g.hero.halt(); g.hero.revive(STAND); g.hero.heading = g.hero.base = 0.88; g.scenes.day = 1; return true; }],
    [3.6, owl((o, k) => mix(o.eye, [STAND[0] + 2.6, 1.2, STAND[1] + 2.7], [STAND[0] + 1.1, 1.8, STAND[1] + 2.9], k), 1.5, 1.7)],
    [5.6, owl((o, k) => mix(o.eye, [STAND[0] - 4.2, 0.8, STAND[1] - 3.4], [STAND[0] - 3.4, 1.4, STAND[1] - 2.8], k), 1.3, 0.8), (g) => { g.hero.jump(); g.scenes.lift = true; return true; }],
  ] },
  notes: { ropes: 'The hatch above is open', clock: 'The hatch above is open', bells: 'The hatch above is open' },
  sounds: {
    bat: { size: 0.9, rate: 1.1, gain: 0.8, crumble: 'ding', wake: 'ding', roar: 'ding', screech: 'ding', growl: 'tick', grunt: 'clank', groan: 'clank', stomp: 'clank', wing: 'flap', chip: 'clank', poof: 'brass', let: { roar: ['toll', { rate: 2.4, gain: 0.8, wet: 0.9 }] } },
    saint: { size: 0.95, rate: 1, gain: 0.8, wake: 'chain', roar: 'chain', growl: 'tick', grunt: 'clank', groan: 'chain', stomp: 'tick', chip: 'clank', poof: 'brass', on: { strike: ['chain', { gain: 0.5, rate: 1.4 }] }, let: { strike: ['ding', { gain: 2.2, rate: 0.62, wet: 1 }], swipe: ['clank', { gain: 0.8 }] } },
    greatbell: { size: 1, rate: 0.7, gain: 1.5, crumble: 'chain', wake: 'chain', roar: 'toll', growl: 'chain', grunt: 'clank', groan: 'chain', stomp: 'stomp', chip: 'clank', poof: 'brass', crash: 'brass',
      on: { sway: ['chain', { gain: 1.4, wet: 0.8 }], rouse: ['chain', { gain: 1.2, rate: 0.8 }], shut: ['clank', { gain: 1.4 }], toll: ['toll', { gain: 1.5, rate: 1.35, wet: 1, gap: 0 }], spin: ['chain', { gain: 1.4 }], leap: ['chain', { gain: 1.2 }], daze: ['clank', { gain: 1.2, rate: 0.9 }], swat: ['swipe', { gain: 1.4, rate: 0.9 }], call: ['chain'], gone: ['toll', { gain: 1.6, rate: 0.9, wet: 1 }] },
      let: { crash: ['toll', { gain: 1.8, rate: 1.1, wet: 1 }], drop: ['toll', { gain: 1.6, rate: 1.25, wet: 1 }], clang: ['toll', { gain: 1.6, rate: 1.9, wet: 1 }], call: ['toll', { gain: 1.4, rate: 1.7, wet: 1 }], swat: ['swipe', { gain: 1.4 }] } },
  },
  build(world, kit) {
    const solids = new Solids(), tower = new Tower(kit, solids), by = (f) => Object.fromEntries(KEYS.map((k, i) => [k, f(i)]));
    return { solids, levels: by((i) => tower.rooms[i]), exits: Object.fromEntries(KEYS.slice(0, 3).map((k, i) => [k, tower.open[i]])), starts: by((i) => [0, middle(i) - 9]), mids: by(middle), ceiling: 17.5, spawns: SPAWNS };
  },
  async people(world) {
    const crews = Object.fromEntries(KEYS.map((k) => [k, new Guards(world, {}, SPAWNS[k], world.starts[k])]));
    return { crews, halves: { ropes: null, clock: null, bells: null, belfry: new GreatBell(world, crews.belfry.list.filter((e) => e.wild)) } };
  },
};
