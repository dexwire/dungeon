import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { move, home, round, statue } from '../shots.js';
import { Guards } from '../guards.js';
import { carved } from '../sculpt.js';
import { Walk, Garth, Cistern, Mere, cloisterCeiling, WALK, GARTH, CISTERN, MERE } from './rooms.js';
import { Heron, HERON } from './heron.js';
import { naiadAt as naiad, echoAt as echo } from './foes.js';

const N = 0, S = Math.PI, E = Math.PI / 2, W = -E;                         // which way a statue looks
const spawns = { 
  walk: [echo(-3.6, 19, 1), naiad(7.2, 24, W, 1), echo(3.4, 29.5, 2), naiad(-7.2, 34.5, E, 2), echo(0.6, 42, 3), echo(-1.4, 50, 3), naiad(7.2, 54.2, W, 3), echo(3.6, 60.6, 4, true)],
  garth: [naiad(-6, 96.6, S, 1), naiad(6, 96.6, S, 1), echo(-13, 99, 2), echo(13, 98, 2), naiad(-9.6, 107.6, W, 3), naiad(9.6, 107.6, E, 3), echo(-17, 111, 3), echo(16.4, 113, 3), naiad(0, 118.4, S, 4, true), echo(-8, 126, 4), echo(8, 122, 4, true)],
  cistern: [echo(0, 159, 1), echo(-7, 155, 1), naiad(6.8, 152, S, 1), echo(6.8, 167.4, 2), naiad(-3.4, 167.4, S, 2), echo(-6.8, 179, 2, true), echo(1, 181.4, 3), naiad(-13.6, 183, E, 3), naiad(13.6, 175.6, W, 3), echo(6.8, 195, 4, true), naiad(-6.8, 196, S, 4, true), echo(0, 197.4, 4)],
  mere: [echo(-3.4, 219.6, 1), echo(3.4, 219.6, 1), naiad(-5.6, 223.6, S, 1), naiad(5.6, 223.6, S, 1)],
 };
export const CLOISTER = {
  name: 'The Drowned Cloister',
  levels: ['walk', 'garth', 'cistern', 'mere'],
  // the first of each room is the water with the moon in it, the second whoever is waiting there
  scenes: {
    walk: { name: 'The Drowned Walk', shots: [move(3.4, [0.6, 0.6, 8], [0, 2.6, 17], [0, 1.6, 30], [0, 2.0, 44]), round(2.6, statue('naiad'), [0.9, 0.2], [3.4, 2.5], [1.9, 1.4], 1.2), home(1.6, 1.9)] },
    garth: { name: 'The Moonlit Garth', shots: [move(3.6, [-15, 7.5, 90], [-5, 4.6, 93], [4, 1.5, 112], [0, 2.4, 118]), round(2.8, statue('naiad'), [-0.8, 0.25], [4.0, 2.6], [1.0, 1.7], 1.3), home(1.6, 1.9)] },
    cistern: { name: 'The Cistern', shots: [move(3.6, [0, 1.0, 147], [0, 2.2, 160], [0, 2.4, 176], [0, 2.2, 196]), move(2.6, [3.0, 0.7, 156], [1.4, 1.3, 156], [0, 0.2, 159]), home(1.6, 1.9)] },
    mere: { name: "The Heron's Pool", shots: [move(3.4, [0, 1.2, 226], [0, 3.4, 238], [0, 5, 262], [0, 8.4, 271]), move(2.4, [-9, 0.8, 246], [-5, 1.0, 250], [0, 7, 271], [0, 8, 271]), home(1.4, 1.8)] },
  },
  bosses: { mere: { name: 'The Moon Heron', hp: HERON.hp, title: [3.2, 2.8], from: MERE.pool.z - MERE.pool.r + 5 } }, notes: {}, 
  // the statues grind and pour, the reflections splash and hiss, and the heron cries
  sounds: {
    naiad: { size: 1, rate: 1.1, gain: 0.7, roar: 'gush', growl: 'gush', grunt: 'jade', groan: 'gush', stomp: 'splash', chip: 'jade', poof: 'glassBreak', spit: 'gush', on: { lance: ['growl', { gain: 0.5, rate: 0.7 }], chop: ['growl', { gain: 0.6, rate: 1.4 }] }, let: { spit: ['gush', { rate: 1.3 }], chop: ['splash', { gain: 2, rate: 0.7 }] } },
    echo: { size: 1, rate: 1, gain: 0.7, wake: 'gush', crumble: 'splash', roar: 'hiss', growl: 'hiss', grunt: 'splash', groan: 'gush', stomp: 'splash', poof: 'splash', spit: 'splash', on: { sink: ['splash', { gain: 1, rate: 0.7 }], well: ['growl', { rate: 0.8 }], erupt: ['gush', { gain: 1.4, rate: 1.2 }], hop: ['splash', { rate: 1.2 }] }, let: { swipe: ['gush', { gain: 0.9, rate: 1.5 }] } },
    heron: { rate: 1, gain: 1.1, wake: 'heron', crumble: 'crumble', wing: 'wing', screech: 'heron', roar: 'heron', growl: 'heron', grunt: 'jade', groan: 'heron', stomp: 'jade', chip: 'jade', poof: 'glassBreak', on: { lance: ['screech', { gain: 0.8, rate: 1.2 }], storm: ['screech', { rate: 0.8 }], quills: ['wing', { gain: 1.4, rate: 1.3 }], blades: ['wing', { gain: 1.3 }], spears: ['screech', { gain: 0.7, rate: 1.4 }], down: ['groan', { rate: 0.8 }], stuck: ['stomp', { gain: 2.2, rate: 0.6 }], dead: ['groan', { rate: 0.6 }] } },
  },
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = cloisterCeiling; const levels = { walk: new Walk(kit, solids), garth: new Garth(kit, solids), cistern: new Cistern(kit, solids), mere: new Mere(kit, solids) };
    const doors = (from, P, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [P.north, to.south + 12], behind: [P.south - 4, to.south] });
    return { solids, levels, ceiling: 20, spawns, exits: { walk: doors('walk', WALK, GARTH), garth: doors('garth', GARTH, CISTERN), cistern: doors('cistern', CISTERN, MERE) }, starts: { walk: [0, 5], garth: [0, GARTH.south + 3.4], cistern: [0, CISTERN.south + 3.6], mere: [0, MERE.south + 3.4] }, mids: { walk: 36, garth: 108, cistern: 175, mere: 253 } };
  },
  async people(world, hero) { world.owl = hero; await carved('naiad', 'heron'); return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { walk: null, garth: null, cistern: null, mere: new Heron(world, world.levels.mere) } }; },
};
