import { Solids } from '../solids.js';
import { Doors } from '../doors.js';
import { move, home, round, statue } from '../shots.js';
import { Guards } from '../guards.js';
import { Orangery, Palms, Briars, Rosarium, glassCeiling, ORANGERY, PALMS, BRIARS, ROSARIUM } from './rooms.js';

const spawns = { orangery: [], palms: [], briars: [], rosarium: [] };
export const GLASSHOUSE = {
  levels: ['orangery', 'palms', 'briars', 'rosarium'], scenes: Object.fromEntries(['orangery', 'palms', 'briars', 'rosarium'].map((k) => [k, { name: k, shots: [home(1, 1.5)] }])), bosses: {}, notes: {}, sounds: {},
  build(world, kit) {
    const solids = new Solids(); solids.ceiling = glassCeiling; const levels = { orangery: new Orangery(kit, solids), palms: new Palms(kit, solids), briars: new Briars(kit, solids), rosarium: new Rosarium(kit, solids) };
    const doors = (from, P, to) => new Doors(kit.scene, levels[from].wood, solids, { hinge: to.south - 0.7, ahead: [P.north, to.south + 12], behind: [P.south - 4, to.south] });
    return { solids, levels, ceiling: 22, spawns, exits: { orangery: doors('orangery', ORANGERY, PALMS), palms: doors('palms', PALMS, BRIARS), briars: doors('briars', BRIARS, ROSARIUM) }, starts: { orangery: [0, 4], palms: [0, PALMS.south + 3.4], briars: [0, BRIARS.south + 3.4], rosarium: [0, ROSARIUM.south + 3.4] }, mids: { orangery: 36, palms: 105, briars: 169, rosarium: 237 } };
  },
  async people(world, hero) { world.owl = hero; return { crews: Object.fromEntries(Object.keys(spawns).map((k) => [k, new Guards(world, {}, spawns[k], world.starts[k])])), halves: { orangery: null, palms: null, briars: null, rosarium: null } }; },
};
