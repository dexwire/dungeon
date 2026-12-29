import { lathe, wedge } from './brass.js';

/** What the tower and everyone in it are made of. */
export const BRONZE = [0.46, 0.25, 0.085], OLD = [0.22, 0.12, 0.05], GREEN = [0.10, 0.27, 0.21], IRON = [0.035, 0.034, 0.042], GILT = [0.72, 0.44, 0.13], EMBER = [1.9, 0.62, 0.12], PEARL = [0.95, 0.80, 0.58];

/** The outline of a bell with its lip at y = 0: up the inside, over the lip and up the outside to the crown. */
export const bell = (r, h, seg = 28) => lathe([[0, 0.90], [0.46, 0.86], [0.50, 0.66], [0.57, 0.42], [0.70, 0.20], [0.88, 0.04], [0.95, -0.01], [1, 0.0], [0.98, 0.05], [0.84, 0.17], [0.73, 0.32], [0.66, 0.50], [0.62, 0.70], [0.58, 0.86], [0.46, 0.96], [0.26, 1.0], [0, 1.01]].map(([x, y]) => [x * r, y * h]), seg);
/** Raised rings round the outside: [how far up, how thick] in shares of its height. */
export const hoops = (r, h, list, seg = 28) => list.map(([y, t]) => { const w = r * (y < 0.17 ? 0.98 - (y - 0.05) * 1.17 : y < 0.32 ? 0.84 - (y - 0.17) * 0.73 : y < 0.5 ? 0.73 - (y - 0.32) * 0.39 : y < 0.7 ? 0.66 - (y - 0.5) * 0.2 : 0.62 - (y - 0.7) * 0.25); return lathe([[w * 0.97, (y - t) * h], [w + t * h * 0.7, (y - t * 0.5) * h], [w + t * h * 0.7, (y + t * 0.5) * h], [w * 0.95, (y + t) * h]], seg); });
/** Six loops on top of the crown, through which it is hung, are left to whoever builds it. crack: how a bell breaks. */
export const crack = (n, tall) => wedge(n, tall);
