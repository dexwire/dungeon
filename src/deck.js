// The ability display: a low arch of discs, triggers outside, bumpers inside, the double bumper in the middle, blast-off and swoop above.
// Lines join the ones that combine. Each disc shows its button, how charged it is, and how long until it can be used again.
import { TUNE } from './hero.js';

const FLAME = 'M0-11C2-6 8-4 7.4 3.4A7.4 7.4 0 0 1-7.4 3.4C-7.4 0-5.4-2-4.4-4.4C-3.6-2.4-2.4-1.4-1.2-1.4C.4-4.4-1.8-7 0-11Z', BOLT = 'M3-12L-7 2H-1L-3.4 12L7.4-2.4H1.2Z';
const tongue = (deg, s) => `<path transform="rotate(${deg} 0 13) translate(0 -5.6) scale(${s})" d="${FLAME}"/>`;
const spikes = Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 4.6 : i % 4 ? 9 : 13, a = i * Math.PI / 8; return `${(r * Math.sin(a)).toFixed(1)} ${(-r * Math.cos(a)).toFixed(1)}`; }).join('L');
const WINGS = 'M3.4 1C7 1 10-2 12.4-6.4C13 0 10 5.4 3.4 6ZM-3.4 1C-7 1-10-2-12.4-6.4C-13 0-10 5.4-3.4 6Z';
// place, radius, the colours of its ring (left and right), its icon
const DISCS = {
  L: { x: 52, y: 142, r: 27, hue: 'fire', act: 'fireShot', icon: `<path d="${FLAME}"/>` },
  fire: { x: 142, y: 112, r: 29, hue: 'fire', act: 'fireBurst', icon: `${tongue(-48, .5)}${tongue(0, .66)}${tongue(48, .5)}<path class="line" d="M-12 9.4A14.6 14.6 0 0 1 12 9.4"/>` },
  both: { x: 250, y: 96, r: 40, hue: 'twin', act: 'bothBurst', icon: `<path d="M${spikes}Z"/>` },
  bolt: { x: 358, y: 112, r: 29, hue: 'bolt', act: 'boltBurst', icon: `<path transform="translate(0 -3) scale(.8)" d="${BOLT}"/><path class="line" d="M-4.6 7.2C-9 7.8-11 9-11 10C-11 12-6 13 0 13S11 12 11 10C11 9 9 7.8 4.6 7.2"/>` },
  R: { x: 448, y: 142, r: 27, hue: 'bolt', act: 'boltShot', icon: `<path d="${BOLT}"/>` },
  launch: { x: 193, y: 32, r: 24, hue: 'twin', act: 'swoop', icon: `<path d="M0-12L5.4-5.4H2V5H-2V-5.4H-5.4Z${WINGS}M-3.4 8.4H-1L-2.2 13ZM1 8.4H3.4L2.2 13Z"/>` },
  dive: { x: 307, y: 32, r: 24, hue: 'twin', act: 'swoop', icon: `<path d="M0 9L5.4 2.4H2V-9H-2V2.4H-5.4Z"/><path d="${WINGS}" transform="translate(0 -4)"/><path class="line" d="M-11 12L-6 10L-3 12.6L0 11L3 12.6L6 10L11 12"/>` },
};
// flame on the left half of each join, lightning on the right, purple where they meet
const JOINS = {
  bumpers: 'M171 110C178 104 183 114 190 108S202 102 210 102M290 102L300 98L304 111L316 101L320 113L329 109',
  triggers: 'M79 149C96 142 102 160 118 153S142 162 158 156S184 164 200 158S232 162 250 157L268 163L274 153L298 164L306 152L332 162L340 150L366 160L376 147L400 157L421 149',
};

export class Deck {
  constructor(el) {
    this.el = el; this.was = {};
    const disc = ([k, d]) => `<g data-ability="${k}" class="${d.hue}" transform="translate(${d.x} ${d.y})"><g class="body">
      <circle class="glow" r="${d.r + 9}"/><circle class="base" r="${d.r}"/><g class="icon" transform="scale(${(d.r / 21).toFixed(2)}) translate(0 -1.5)">${d.icon}</g>
      <circle class="wait" r="${d.r / 2}" stroke-width="${d.r}" pathLength="100" transform="rotate(-90) scale(1 -1)"/><circle class="ring" r="${d.r}"/><circle class="fill" r="${d.r + 4.5}" pathLength="100" transform="rotate(-90)"/>
      <text class="secs" y="7"></text><g class="key" transform="translate(0 ${d.r + 1})"><rect y="-8.5" height="17" rx="8.5"/><text y="4.2"></text></g></g></g>`;
    el.querySelector('svg').innerHTML = `<defs>
      <linearGradient id="mix" gradientUnits="userSpaceOnUse" x1="80" x2="420" y1="0" y2="0"><stop offset=".12" stop-color="#ff8a2b"/><stop offset=".5" stop-color="#b469ff"/><stop offset=".88" stop-color="#58b4ff"/></linearGradient>
      <linearGradient id="twin"><stop offset=".25" stop-color="#ff9a3d"/><stop offset=".5" stop-color="#b469ff"/><stop offset=".75" stop-color="#58b4ff"/></linearGradient>
      ${[['fire', '#ff7a1e', '#3a1406'], ['bolt', '#3f9dff', '#07203e'], ['both', '#a24bff', '#240b42'], ['twin', '#a24bff', '#1d1226']].map(([n, c, d]) => `<radialGradient id="glow-${n}"><stop offset=".6" stop-color="${c}" stop-opacity=".75"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient><radialGradient id="base-${n}" cy=".75" r=".8"><stop stop-color="${d}"/><stop offset="1" stop-color="#090d13"/></radialGradient>`).join('')}</defs>
      ${Object.entries(JOINS).map(([k, d]) => `<g class="join" data-join="${k}"><path class="halo" d="${d}"/><path d="${d}"/></g>`).join('')}${Object.entries(DISCS).map(disc).join('')}`;
    this.discs = Object.fromEntries(Object.keys(DISCS).map((k) => { const g = el.querySelector(`[data-ability=${k}]`); return [k, { g, wait: g.querySelector('.wait'), fill: g.querySelector('.fill'), secs: g.querySelector('.secs'), touch: document.querySelector(`#touch [data-act=${DISCS[k].act}]`) }]; }));
    this.joins = Object.fromEntries(Object.keys(JOINS).map((k) => [k, el.querySelector(`[data-join=${k}]`)]));
    this.hp = el.querySelector('#hp'); this.stamina = el.querySelector('#stamina'); this.stamina.style.setProperty('--dash', `${100 * TUNE.dashCost / TUNE.stamina}%`);
    this.shots = el.querySelector('#shots'); this.shots.style.setProperty('--dash', `${100 / TUNE.shots}%`);
  }

  /** Button names for the device in hand: { L, R, fire, bolt, both, swoop }. */
  label(names, touch) {
    this.el.classList.toggle('touch', touch);
    for (const [k, { g }] of Object.entries(this.discs)) {
      const t = names[k] ?? names.swoop, w = Math.max(24, 12 + t.length * 7.2), r = g.querySelector('.key rect'); g.querySelector('.key text').textContent = t; r.setAttribute('width', w); r.setAttribute('x', -w / 2);
    }
  }

  /** Touches the page only where something changed. */
  _set(key, v, apply) { if (this.was[key] !== v) { const old = this.was[key]; this.was[key] = v; apply(v, old); } }

  update(hero) {
    const { aim, burst: b, launch: la } = hero, live = b && !b.fired ? b : null, wind = la && !la.fired;
    const use = { L: aim.L.held ? aim.L.draw : -1, R: aim.R.held ? aim.R.draw : -1, fire: -1, bolt: -1, both: -1, launch: wind ? la.power : -1, dive: hero.swoop && !hero.swoop.hit ? hero.swoop.power : -1 };
    if (live) use[live.kind] = live.power;
    for (const [k, d] of Object.entries(this.discs)) {
      const left = hero.wait[k], cooling = left > 0, off = (k === 'launch' && !hero.grounded) || (k === 'dive' && hero.grounded);
      this._set(`${k}wait`, cooling ? Math.ceil(100 * left / hero.waitOf[k]) : 0, (v) => d.wait.style.strokeDasharray = `${v} 100`);
      this._set(`${k}secs`, cooling && hero.waitOf[k] > 1.2 ? left < 1 ? left.toFixed(1) : `${Math.ceil(left)}` : '', (v) => d.secs.textContent = v);
      this._set(`${k}cool`, cooling, (v, old) => { d.g.classList.toggle('cooling', v); if (old && !v) this._pulse(d.g, 'ready'); });
      this._set(`${k}use`, Math.round(100 * use[k]), (v) => { d.g.classList.toggle('live', v >= 0); d.g.classList.toggle('full', v === 100); d.fill.style.strokeDasharray = `${Math.max(0, v)} 200`; });
      this._set(`${k}off`, off, (v) => d.g.classList.toggle('off', v));
      if (d.touch && !off) this._set(`touch${DISCS[k].act}`, cooling ? Math.ceil(50 * left / hero.waitOf[k]) * 2 : 0, (v) => d.touch.style.setProperty('--wait', `${v}%`));
      if (hero.denied === k) this._pulse(d.g, 'no');
    }
    // the joins light up while both halves are being held
    this._set('bumpers', use.both >= 0, (v) => this.joins.bumpers.classList.toggle('live', v)); this._set('merged', use.both === 1, (v) => this.joins.bumpers.classList.toggle('full', v)); this._set('triggers', aim.L.held && aim.R.held, (v) => this.joins.triggers.classList.toggle('live', v));
    this._set('fused', !!hero.fused, (v) => { this.joins.triggers.classList.toggle('full', v); for (const k of 'LR') this.discs[k].g.classList.toggle('fused', v); });
    this._set('hp', Math.ceil(1000 * hero.hp / TUNE.health) / 1000, (v) => { this.hp.querySelector('b').style.transform = `scaleX(${v})`; this.hp.classList.toggle('low', v < 0.3); });
    this._set('stamina', Math.floor(200 * hero.stamina / TUNE.stamina) / 200, (v) => this.stamina.querySelector('b').style.transform = `scaleX(${v})`);
    this._set('spent', hero.stamina < TUNE.dashCost, (v) => this.stamina.classList.toggle('low', v));
    this._set('shots', Math.floor(20 * hero.shots) / 20 / TUNE.shots, (v) => this.shots.querySelector('b').style.transform = `scaleX(${v})`);
    this._set('dry', hero.shots < 1, (v) => { this.shots.classList.toggle('low', v); for (const k of 'LR') this.discs[k].g.classList.toggle('dry', v); });
    if (hero.aim[hero.denied] && !hero._loaded(hero.denied)) this._pulse(this.shots, 'no');
    if (hero.denied === 'dash') this._pulse(this.stamina, 'no');
  }

  /** Restarts a one-shot animation. */
  _pulse(el, name) { const t = el.querySelector('.body') ?? el; t.getAnimations?.().forEach((a) => a.cancel()); t.animate(name === 'no' ? [{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '-3px' }, { translate: '0' }] : [{ scale: 1, filter: 'brightness(2.4)' }, { scale: 1.16, filter: 'brightness(2)' }, { scale: 1, filter: 'none' }], name === 'no' ? 220 : 340); }
}
