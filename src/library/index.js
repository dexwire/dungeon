import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { move, home, round, statue } from '../shots.js';
import { Reading, Stacks, Scriptorium, Vault, libraryCeiling, READING, STACKS, SCRIPT, VAULT } from './rooms.js';
import { book, ink, armor } from './foes.js';
import { Dragon, DRAGON } from './dragon.js';
import { Guards } from '../guards.js';
import { carved } from '../sculpt.js';

const L = Math.PI / 2, R = -L, N = 0, S = Math.PI;                      // which way those at the desks face: +x, -x, +z, -z
const at = (s, z, team, mid) => armor(s * 6.72, z, s > 0 ? R : L, team, mid);      // at one of the desks along the reading hall
const spawns = {
  reading: [book(-2.6, 17, 1), book(2.8, 19, 1), at(-1, 27, 2), at(1, 33, 2), book(0.4, 38, 2), at(-1, 51, 3), book(-3, 49, 3), book(3.4, 53, 3), at(1, 63, 4, true), book(-2.8, 68, 4)],
  stacks: [book(0, 100, 1), book(-8, 104, 1), ink(0.4, 111, 1), book(8.2, 112, 2), ink(-0.6, 124, 2), ink(8, 128, 2), book(-8, 131, 2), book(0.5, 137, 3), book(-13, 125, 3, true), ink(-0.4, 148, 3), book(8.2, 146, 4), book(-2.6, 154, 4, true), book(3.2, 156, 4)],
  scriptorium: [ink(-1.6, 186, 1), ink(2.2, 190, 1), armor(-6.4, 193, N, 1), ink(6.5, 204, 2), armor(6.8, 199, S, 2, true), ink(-6.6, 209, 2), book(4.4, 215, 3, true), ink(0.5, 222, 3, true), armor(-6.4, 226, S, 3), ink(3.4, 230, 4), armor(6.6, 236, S, 4, true), book(-3.4, 236, 4, true)],
  vault: [book(-2.6, 259, 1), book(2.6, 260, 1), armor(-3.6, 266, S, 1, true), armor(3.6, 268, S, 1, true), book(0, 271, 1)],
};
/** The Forbidden Library: levels five to eight. See runs.js for what each part is. */
export const LIBRARY = {
  name: 'The Forbidden Library',
  levels: ['reading', 'stacks', 'scriptorium', 'vault'],
  scenes: {
    reading: { name: 'The Reading Hall', shots: [move(3.2, [0, 8.6, 60], [0, 5.0, 34], [0, 5.5, 20], [0, 3, 6]), round(2.8, statue('armor'), [2.3, 1.2], [3.4, 2.6], [1.9, 1.5], 1.15), home(1.6, 1.9)] },
    stacks: { name: 'The Stacks', shots: [move(3.4, [0, 15.5, 140], [0.4, 9, 112], [0, 6, 120], [0, 2, 95]), round(2.6, statue('book'), [0.7, -0.3], [3.4, 2.6], [1.9, 1.2], 0.4), home(1.6, 1.9)] },
    scriptorium: { name: 'The Scriptorium', shots: [move(3.4, [-7, 4.4, 230], [-3.4, 3.0, 219], [1, 1.2, 211], [0, 1.2, 208]), round(2.6, statue('ink'), [0.5, -0.4], [4.2, 3.0], [2.4, 1.6], 0.1), home(1.6, 1.9)] },
    vault: { name: 'The Chamber of the Manuscript', shots: [move(3.0, [0, 9.5, 284], [0, 7.6, 296.5], [0, 7, 306], [-2.4, 7.6, 306]), move(2.2, [0, 3.6, 276], [0, 2.8, 266], [0, 5, 300], [0, 3.4, 290]), home(1.4, 1.8)] },
  },
  bosses: { vault: { name: 'The Illuminated Dragon', hp: DRAGON.hp, title: [3.4, 2.6], from: VAULT.den.z - VAULT.den.r + 3, pips: (d) => d.pages } },
  notes: {},
  // the book has the voice of the page it was, the ink hisses and drips, the armour rustles, and the dragon rustles as he roars
  sounds: {
    book: { size: 0.9, rate: 1.25, gain: 0.7, wake: 'page', crumble: 'book', wing: 'page', screech: 'hiss', roar: 'hiss', growl: 'hiss', grunt: 'book', groan: 'hiss', stomp: 'book', swipe: 'bite', poof: 'poof', let: { dive: ['bite', { gain: 1.2 }] } },
    ink: { size: 1, rate: 0.8, gain: 0.75, wake: 'hiss', crumble: 'bileHit', roar: 'hiss', growl: 'hiss', grunt: 'bileHit', groan: 'hiss', stomp: 'none', poof: 'bileHit', spit: 'spit', on: { sink: ['bileHit', { gain: 0.6, rate: 0.7 }], well: ['growl', { rate: 1.3 }], erupt: ['bileHit', { gain: 1.3, rate: 0.9 }] } },
    armor: { size: 1, rate: 1, gain: 0.8, wake: 'page', crumble: 'book', roar: 'page', growl: 'page', grunt: 'book', groan: 'page', stomp: 'book', chip: 'page', poof: 'page', spit: 'page', on: { chop: ['page', { gain: 1.4, rate: 0.8 }], lunge: ['page', { gain: 1.4, rate: 1.2 }] }, let: { chop: ['slam', { gain: 0.7, rate: 1.4 }], lunge: ['swipe', { gain: 1.2 }] } },
    dragon: { rate: 1.1, gain: 1.1, wing: 'page', groan: 'roar', on: { swoop: ['growl', {}], seals: ['primed', { gain: 2.2, rate: 0.6 }], under: ['screech', { gain: 0.8 }], bare: ['groan', {}], home: ['page', { gain: 3 }], peel: ['page', { gain: 4, rate: 0.6 }] } },
  },
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = libraryCeiling;
    const levels = { reading: new Reading(kit, solids, spawns.reading), stacks: new Stacks(kit, solids, spawns.stacks), scriptorium: new Scriptorium(kit, solids, spawns.scriptorium), vault: new Vault(kit, solids, spawns.vault) };
    const doors = (from, P, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [P.north, to.south + 12], behind: [P.south - 4, to.south] });
    return { solids, levels, ceiling: 20, spawns, exits: { reading: doors('reading', READING, STACKS), stacks: doors('stacks', STACKS, SCRIPT), scriptorium: doors('scriptorium', SCRIPT, VAULT) },
      starts: { reading: [0, 6.5], stacks: [0, STACKS.south + 4], scriptorium: [0, SCRIPT.south + 4], vault: [0, VAULT.south + 4] }, mids: { reading: 42, stacks: 130, scriptorium: 211, vault: 285 } };
  },
  async people(world) { await carved('ink'); return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { reading: null, stacks: null, scriptorium: null, vault: new Dragon(world) } }; },
};
