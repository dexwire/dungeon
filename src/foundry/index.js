import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { move, home } from '../shots.js';
import { trail } from '../story.js';
import { Guards } from '../guards.js';
import { carved } from '../sculpt.js';
import { Casting, Moulds, Rivers, Furnace, foundryCeiling, CASTING, MOULDS, RIVERS, FURNACE } from './rooms.js';
import { Founder, FOUNDER } from './founder.js';
import { castAt as cast, hammerAt as hammer } from './foes.js';

const S = Math.PI, E = Math.PI / 2, W = -E;                               // which way a statue looks
const spawns = {
  casting: [cast(-6.6, 18.6, E, 1), hammer(6.4, 20.4, W, 1), hammer(-6, 25.6, S, 2), cast(6.4, 30.8, S, 2), cast(6.8, 37, W, 3, true), hammer(-6.2, 41, S, 3), hammer(0, 46, S, 3), cast(-7, 51, E, 4), hammer(6.6, 57.6, W, 4), cast(-3.4, 66.6, S, 5, true), hammer(4, 65.4, S, 5)],
  moulds: [cast(-5.6, 90, S, 1), cast(5.6, 90, S, 1), hammer(0, 92.4, S, 1), cast(-17, 95, E, 2), hammer(-16, 102, S, 2), cast(17, 101, W, 3, true), hammer(16, 94, S, 3), hammer(-5.4, 108.6, S, 4), hammer(5.4, 108.6, S, 4), cast(0, 120.4, S, 5, true), cast(-17, 119, E, 5), hammer(16.6, 118, W, 5), hammer(0, 129.4, S, 6, true), cast(-7, 130, S, 6), cast(7, 130, S, 6)],
  rivers: [cast(-9, 145.6, S, 1), hammer(9, 145.6, S, 1), cast(-16, 158.5, E, 2), hammer(-15.6, 167, E, 2), hammer(-2, 169, S, 3), cast(2.2, 169.4, S, 3), cast(16.4, 172, W, 4, true), hammer(15.6, 179.6, W, 4), cast(-8.2, 181, S, 5), hammer(0, 191.4, S, 5, true), hammer(-16, 189, E, 5), cast(-5, 204, S, 6, true), cast(5, 204, S, 6), hammer(0, 206, S, 6)],
  furnace: [cast(-5.4, 224.4, S, 1), cast(5.4, 224.4, S, 1), hammer(-2.4, 226.4, S, 1), hammer(2.4, 226.4, S, 1)],
};
export const FOUNDRY = {
  name: 'The Foundry',
  levels: ['casting', 'moulds', 'rivers', 'furnace'],
  // the first of each room is the bronze in it, the second whoever is waiting there
  scenes: {
    casting: { name: 'The Casting Hall', shots: [move(3.6, [-1.4, 0.9, 9], [0.4, 1.9, 11.5], [0, 1.6, 30], [0, 3.4, 44]), trail(4.4), home(1.6, 1.9)] },
    moulds: { name: 'The Moulding Floor', shots: [move(3.8, [-15, 5.4, 84], [-7, 3.2, 92], [2, 2.6, 106], [0, 4.4, 106]), move(3.0, [-10, 1.5, 87], [-11.4, 1.9, 91], [-18, 1.6, 98], [-18, 1.6, 101]), home(1.6, 1.9)] },
    rivers: { name: 'The Rivers of Bronze', shots: [move(4.0, [-9, 1.0, 150], [-5, 4.6, 154], [2, 1.2, 172], [2, 5.0, 186]), move(3.0, [5, 1.8, 149], [3.4, 2.6, 153], [-3, 7, 168], [-3, 8.5, 172]), home(1.6, 1.9)] },
    furnace: { name: 'The Great Furnace', shots: [move(3.6, [0, 1.2, 229], [0, 3.2, 240], [0, 3.4, 262], [0, 5.6, 273]), move(2.8, [-6, 1.0, 258], [-3.4, 1.6, 260], [0, 3.0, 271], [0, 3.4, 271]), home(1.4, 1.8)] },
  },
  bosses: { furnace: { name: 'The Bellfounder', hp: FOUNDER.hp, title: [4.6, 2.8], from: FURNACE.z - FURNACE.dais + 3, pips: (b) => b.plates } }, notes: {},
  // the statues gurgle and clank, the hammers ring, and he does both
  sounds: {
    cast: { size: 1, rate: 1, gain: 0.7, wake: 'forgeBlub', crumble: 'forgeBlub', roar: 'forgeBlub', growl: 'forgeBlub', grunt: 'clank', groan: 'forgeBlub', stomp: 'forgeBlub', chip: 'clank', poof: 'brass', spit: 'forgeBlub', on: { set: ['forgeQuench', { gain: 1.3 }], lunge: ['growl', { gain: 1.2, rate: 0.7 }] }, let: { spit: ['forgeBlub', { rate: 1.3 }], swipe: ['swipe', { gain: 0.8 }] } },
    hammer: { size: 0.9, rate: 1.1, gain: 0.7, wake: 'clank', crumble: 'chain', roar: 'clank', growl: 'chain', grunt: 'clank', groan: 'chain', stomp: 'clank', chip: 'clank', poof: 'brass', on: { chop: ['growl', { gain: 0.5, rate: 1.4 }], pounce: ['swipe', { rate: 0.8 }], land: ['forgeAnvil', { gain: 1.1 }] }, let: { chop: ['forgeAnvil', { gain: 1.2 }] } },
    founder: { rate: 0.8, gain: 1.2, wake: 'chain', crumble: 'forgePour', roar: 'roar', growl: 'growl', grunt: 'grunt', groan: 'groan', stomp: 'stomp', chip: 'clank', poof: 'brass', on: { swat: ['growl', { gain: 0.6, rate: 1.1 }], chop: ['grunt', { rate: 0.7 }], toll: ['growl', { rate: 0.75 }], fling: ['forgeBlub', { gain: 1.3 }], lunge: ['roar', { gain: 0.8, rate: 1.1 }], retreat: ['growl', { rate: 0.8 }], recast: ['forgePour', { gain: 1.2 }], emerge: ['roar', { rate: 0.85 }], daze: ['groan', { rate: 0.8 }], dead: ['groan', { rate: 0.6 }] }, let: { swat: ['swipe', { gain: 2, rate: 0.6 }], chop: ['forgeAnvil', { gain: 2, rate: 0.55 }], clang: ['forgeAnvil', { gain: 2, rate: 0.5 }], toll: ['forgeAnvil', { gain: 2, rate: 0.5 }], fling: ['swipe', { gain: 1.5, rate: 0.7 }] } },
  },
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = foundryCeiling; const levels = { casting: new Casting(kit, solids), moulds: new Moulds(kit, solids), rivers: new Rivers(kit, solids), furnace: new Furnace(kit, solids) };
    const doors = (from, P, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [P.north, to.south + 12], behind: [P.south - 4, to.south] });
    return { solids, levels, ceiling: 20, spawns, exits: { casting: doors('casting', CASTING, MOULDS), moulds: doors('moulds', MOULDS, RIVERS), rivers: doors('rivers', RIVERS, FURNACE) }, starts: { casting: [0, 5], moulds: [0, MOULDS.south + 3.4], rivers: [0, RIVERS.south + 3.4], furnace: [0, FURNACE.south + 3.4] }, mids: { casting: 36, moulds: 105, rivers: 175, furnace: 252 } };
  },
  async people(world) { await carved('cast', 'hammer', 'founder'); return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { casting: null, moulds: null, rivers: null, furnace: new Founder(world, world.levels.furnace) } }; },
};
