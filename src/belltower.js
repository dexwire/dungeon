import { Solids } from './solids.js';
import { Guards } from './guards.js';
import { carved } from './sculpt.js';
import { Tower, middle } from './tower.js';
import { Bat } from './bats.js';
import { Saint } from './saints.js';
import { GreatBell, GREATBELL } from './greatbell.js';
import { move, home } from './shots.js';
import { trail } from './story.js';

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

export const TOWER_RUN = {
  name: 'The Bell Tower',
  levels: KEYS,
  scenes: {
    ropes: { name: 'The Rope Room', shots: [move(4.2, [-4.5, 1.2, -11], [-8.5, 7, -8.5], [2, 9, 4], [3, 14, 6]), trail(4.4), home(2.2, 2.2)] },
    clock: { name: 'The Clockwork', shots: [move(4.2, [8.5, 2.2, 50], [4, 9.5, 51], [-3, 8, 66], [0, 13, 74]), move(3.2, [5, 10.5, 60], [2.5, 12, 64], [0, 13.2, 74]), home(2.2, 2.2)] },
    bells: { name: 'The Swinging Bells', shots: [move(4.6, [-1, 1.5, 109], [9, 12, 110], [-5, 9, 121], [-3, 13, 123]), move(3.0, [-2, 1.4, 112], [-1, 1.4, 114], [-6, 10, 121], [-5, 14, 121]), home(2.4, 2.4)] },
    belfry: { name: 'The Belfry', shots: [move(4.0, [13, 5, 167], [6, 3, 168.5], [-14, 6, 192], [-10, 7, 194]), move(3.4, [-3, 1.6, 183], [0, 2.8, 185], [6, 4.0, 215], [2, 4.6, 215]), home(2.2, 2.2)] },
  },
  bosses: { belfry: { name: 'The Great Bell', hp: GREATBELL.hp, title: [3.9, 2.6], from: -1e9 } },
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
    await carved('bat', 'saint', 'greatbell');
    const crews = Object.fromEntries(KEYS.map((k) => [k, new Guards(world, {}, SPAWNS[k], world.starts[k])]));
    return { crews, halves: { ropes: null, clock: null, bells: null, belfry: new GreatBell(world, crews.belfry.list.filter((e) => e.wild)) } };
  },
};
