import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { move, home } from '../shots.js';
import { trail } from '../story.js';
import { Guards } from '../guards.js';
import { carved } from '../sculpt.js';
import { Orangery, Palms, Briars, Rosarium, glassCeiling, ORANGERY, PALMS, BRIARS, ROSARIUM } from './rooms.js';
import { stagAt as stag, mothAt } from './foes.js';
import { Rose, ROSE } from './rose.js';

const S = Math.PI, E = Math.PI / 2, W = -E, P = PALMS.south, B = BRIARS.south, R = ROSARIUM.south, C = ROSARIUM.ring; // which way a stag looks, or what a moth sleeps on lies
const moth = (key) => (...a) => mothAt(key, ...a), om = moth('orangery'), pm = moth('palms'), bm = moth('briars'), rm = moth('rosarium');
const spawns = {
  orangery: [stag(-2.8, 21.5, S, 1), om(-6.5, 4.0, 24, W, 1), om(6.5, 4.4, 24, E, 1), stag(3.0, 34, S, 2), stag(-3.2, 40.5, S, 2), om(-6.5, 4.6, 40, W, 3), om(6.5, 4.0, 40, E, 3), stag(0.4, 54.5, S, 4, true), om(6.5, 4.4, 56, E, 4)],
  palms: [stag(-6.4, 95, S, 1), stag(6.6, 98.5, S, 1), pm(-10.6, 7.4, P + 20, W, 1), pm(10.6, 4.2, P + 20, E, 2), stag(-13.4, 113, E, 2), pm(-10.6, 7.6, P + 40, W, 3, true), pm(10.6, 7.8, P + 40, E, 3), stag(12.6, 118, S, 3), stag(0, 123.6, S, 4, true), pm(10.6, 4.4, P + 50, E, 4)],
  briars: [bm(-9.2, 3.4, B + 12, W, 1), bm(9.2, 3.8, B + 12, E, 1), stag(-3.2, B + 18.5, S, 1), bm(-9.2, 3.6, B + 24, W, 2), bm(9.2, 3.6, B + 24, E, 2, true), stag(6.6, B + 28.8, S, 2), bm(-9.2, 4, B + 36, W, 3), bm(9.2, 3.8, B + 36, E, 3), stag(-5, B + 43.6, S, 3, true), bm(-9.2, 3.8, B + 48, W, 4), bm(9.2, 4, B + 48, E, 4, true)],
  rosarium: [stag(-6.5, 219.5, S, 1), stag(6.5, 219.5, S, 1), rm(-10.5, 3, 224, W, 1), rm(10.5, 3, 224, E, 1)],
};
export const GLASSHOUSE = {
  name: 'The Glasshouse',
  levels: ['orangery', 'palms', 'briars', 'rosarium'],
  // the first of each room is the glass with the moon on it, the second whoever is waiting there
  scenes: {
    orangery: { name: 'The Orangery', shots: [move(3.6, [0.6, 7.6, 10], [0, 3.0, 13], [0, 4, 40], [0, 2.4, 52]), trail(4.4), home(1.6, 1.9)] },
    palms: { name: 'The Palm House', shots: [move(3.8, [-6, 1.2, P + 5], [-4, 8.2, P + 14], [0, 6, P + 30], [0, 6, P + 42]), move(3.0, [1.5, 1.4, P + 8], [1, 2.6, P + 11], [0, 7, P + 30], [0, 10.5, P + 34]), home(1.6, 1.9)] },
    briars: { name: 'The Briar House', shots: [move(3.8, [0, 1.2, B + 5], [0, 5.6, B + 10], [0, 1.6, B + 13], [0, 1.4, B + 40]), move(3.0, [-2.6, 1.0, B + 8.6], [-1.2, 1.2, B + 8.6], [1.5, 1.2, B + 13], [2.5, 1.3, B + 13]), home(1.6, 1.9)] },
    rosarium: { name: 'The Rosarium', shots: [move(4.0, [0, 2.0, R + 6], [0, 3.4, C.z - 15], [0, 10, C.z + 20], [0, 5, C.z + 14]), move(2.8, [-9, 1.3, C.z - 9], [-7, 1.6, C.z - 7], [0, 1.6, C.z + 4], [0, 2.4, C.z + 4]), home(1.5, 1.8)] },
  },
  bosses: { rosarium: { name: 'The Night Rose', hp: ROSE.hp, title: [3.2, 2.8], from: C.z - C.r + 5, pips: (b) => b.left } }, notes: {},
  // the stags creak and rustle, the moths are mostly wings
  sounds: {
    stag: { size: 1, rate: 1, gain: 0.7, wake: 'rustle', crumble: 'rustle', roar: 'stag', growl: 'stag', grunt: 'rustle', groan: 'stag', chip: 'rustle', poof: 'rustle', spit: 'thorns', on: { lunge: ['growl', { gain: 1.1 }], stuck: ['stomp', { gain: 2, rate: 0.6 }] }, let: { lunge: ['stomp', { gain: 1.6 }], spit: ['thorns'], slam: ['slam', { gain: 0.6, rate: 1.3 }] } },
    moth: { size: 1, rate: 1.5, gain: 0.5, wake: 'flutter', crumble: 'rustle', wing: 'flutter', screech: 'flutter', roar: 'hiss', growl: 'flutter', grunt: 'flutter', groan: 'hiss', stomp: 'rustle', chip: 'flutter', poof: 'rustle' },
    rose: { rate: 0.8, gain: 1.2, wake: 'rustle', crumble: 'crumble', roar: 'stag', growl: 'stag', grunt: 'rustle', groan: 'groan', chip: 'rustle', poof: 'glassBreak', stomp: 'slam', on: { open: ['groan', { rate: 1.5 }], shut: ['stomp', { gain: 1.2, rate: 1.2 }] } },
  },
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = glassCeiling; const levels = { orangery: new Orangery(kit, solids), palms: new Palms(kit, solids), briars: new Briars(kit, solids), rosarium: new Rosarium(kit, solids) };
    const doors = (from, F, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [F.north, to.south + 12], behind: [F.south - 4, to.south] });
    return { solids, levels, ceiling: 22, spawns, exits: { orangery: doors('orangery', ORANGERY, PALMS), palms: doors('palms', PALMS, BRIARS), briars: doors('briars', BRIARS, ROSARIUM) }, starts: { orangery: [0, 4], palms: [0, P + 3.4], briars: [0, B + 3.4], rosarium: [0, R + 3.4] }, mids: { orangery: 36, palms: 105, briars: 169, rosarium: 237 } };
  },
  async people(world, hero) { world.owl = hero; await carved('stag', 'rose'); return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { orangery: null, palms: null, briars: null, rosarium: new Rose(world, world.levels.rosarium) } }; },
};
