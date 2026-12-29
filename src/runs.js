import { OSSUARY } from './ossuary/index.js';
import { LIBRARY } from './library/index.js';
import { CLOISTER } from './cloister/index.js';
import { GLASSHOUSE } from './glasshouse/index.js';
import { FOUNDRY } from './foundry/index.js';
import { TOWER_RUN } from './belltower.js';
import { OBSERVATORY } from './observatory/index.js';
import { MIRRORS } from './mirrors/index.js';

/**
 * The levels after the cathedral, a run of four at a time, in the order they are played. The first four are put together in world.js.
 *
 * A run is only built when the owl gets there, behind a dark screen, and has the world to itself: its own solids, and coordinates that may overlap those of the others.
 * Its last level has no doors: once that level's boss is beaten the game goes on to the next run, or to the ending after the last one. A run is an object of:
 *
 * name: what the list of levels on the menu calls it.
 * levels: the keys of its levels in the order they are played, and what ?level= in the address calls them.
 * scenes: { key: { name, shots } }, the scene as each level begins, as in LEVELS in scenes.js; the moves are in shots.js.
 * bosses: { key: { name, hp, title, scene, from, glass, pips } } for the levels that end with one: his name and full health on the bar, when his name shows in his entrance and what it says then,
 *   and how far along z the owl has to be before he comes. duo: [[name, 'fire' or 'bolt', the line under its bar], ...] for a boss of two bodies, with a bar for each. pips(boss), if there is one, says how many marks to show under his bar.
 * notes: { key: what the counter says once the doors are open }.
 * sounds: { kind: how such an enemy sounds }, as in KINDS in audio.js.
 * build(world, kit): makes the rooms. kit: { scene, shared, flags, cut }, as Crypt takes them. Returns { solids, levels, exits, starts, mids, ceiling, spawns }, by level where it matters, like those of World.
 *   A level may have live(dt, hero, fx, play), called each frame the owl is on it, for things in the room that move, hurt or make a sound: play(name, position, how) as in audio.js.
 *   An exit may be apart, when the next level cannot be seen through it, with through(position), dark(position), how dark the screen is on the way, and emerge(hero), which puts him in place on the other side.
 * people(world, hero): async, makes who lives there: { crews: { key: Guards }, halves: { key: boss } }. A boss answers to what the ghost and the stone lion do; one made of several has them in `bodies`, each with its own target, see observatory/eclipse.js.
 * ending: optional, for the last run: { stand: [x, z] where the owl waits, shots, stay: the words on the menu for staying there }. Without one the sun comes up over the cathedral.
 */
export const RUNS = [OSSUARY, LIBRARY, CLOISTER, GLASSHOUSE, FOUNDRY, TOWER_RUN, OBSERVATORY, MIRRORS];
