import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Input } from './input.js';
import { Warmer } from './warm.js';
import { World } from './world.js';
import { Hero, TUNE } from './hero.js';
import { Deck } from './deck.js';
import { Lightning } from './lightning.js';
import { Effects } from './effects.js';
import { Gargoyle, FOE } from './gargoyle.js';
import { Guards } from './guards.js';
import { Reserve } from './reserve.js';
import { AILS } from './ailments.js';
import { Ghost, GHOST } from './ghost.js';
import { StoneLion, GREAT } from './stonelion.js';
import { YARD } from './yard.js';
import { Scenes, about } from './scenes.js';
import { RUNS } from './runs.js';
import { Kills } from './kills.js';
import { Audio } from './audio.js';
import { Menu } from './menu.js';
import { Tutorial, NAMES } from './tutorial.js';

const q = new URLSearchParams(location.search);
const $ = (s) => document.querySelector(s);
const canvas = $('#view');
// phones get half-size textures; ?quality=high|low overrides, and high also has sharper edges, finer shadows and more sparks
const low = q.has('quality') ? q.get('quality') === 'low' : matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8) < 4;
const full = q.get('quality') === 'high';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

function fail(msg) { $('#load p').textContent = msg; $('.bar').hidden = true; }

let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch { fail('This browser could not start WebGL 2, which the 3D view needs.'); throw new Error('no webgl'); }
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
const world = new World(scene, renderer);
world.lights[0].shadow.mapSize.setScalar(full ? 1536 : 1024);
const bolts = new Lightning(scene);
const fx = new Effects(scene, bolts, full ? 1 : 0.65); fx.ground = (x, z, y) => world.solids.ground(x, z, y);
const input = new Input(canvas);
const audio = new Audio();
const scenes = new Scenes($('#film'), scene, { calm, off: q.get('scenes') === '0' });
const kills = new Kills({ calm });

const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: full && devicePixelRatio <= 1.4 ? 4 : 2 });
const composer = new EffectComposer(renderer, target), warm = new Warmer(renderer, scene, camera, target);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.34, 0.5, 1.0);
composer.addPass(bloom);
// the last pass also does a painterly grade: teal shadows, warm highlights, vignette
const output = new OutputPass(), GRADE = `vec3 c=gl_FragColor.rgb; float l=dot(c,vec3(.3,.59,.11));
    c=mix(vec3(l),c,1.14); c+=(1.-smoothstep(0.,.45,l))*vec3(-.006,.004,.014); c*=mix(vec3(1.),vec3(1.03,1.,.95),smoothstep(.4,1.,l));
    c=mix(c,c*c*(3.-2.*c),.25); vec2 p=vUv-.5; c*=1.-dot(p,p)*(.62+edge); gl_FragColor=vec4(c,1.);`;
output.uniforms.edge = { value: 0 };      // darker towards the edges at a kill
output.material.fragmentShader = output.material.fragmentShader.replace('void main', 'uniform float edge;\nvoid main').replace(/\}\s*$/, `${GRADE} }`);
composer.addPass(output);

/** Pixels drawn for each one of the page. Big windows get more of them than small ones, but not in proportion: about 1.6 million in full HD, 2.1 in 1440p. `ease` takes it further down on a graphics card that cannot keep up. */
const sharpness = () => {
  if (full) return Math.min(devicePixelRatio, 1.6); const d = Math.min(devicePixelRatio, low ? 1 : 1.3);
  return d * Math.min(1, (1.2e6 / (innerWidth * innerHeight * d * d)) ** 0.25);
};
let ease = 1;
function resize() {
  const w = innerWidth, h = innerHeight, dpr = sharpness() * ease;
  camera.aspect = w / h; camera.fov = w < h ? 52 : 38; camera.updateProjectionMatrix();
  renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); composer.setPixelRatio(dpr); composer.setSize(w, h);
  world.px.value = h * dpr / 100; fx.sparks.px.value = h * dpr / 100;
}
addEventListener('resize', resize); resize();

// ---------------------------------------------------------------- hints follow whichever device was used last
const HINTS = {
  xbox: [['LS', 'Move'], ['RS', 'Look'], ['A', 'Jump, hold to fly up, double-tap to drop'], ['Y', 'Camera on target, flick right stick to switch'], ['X', 'Dash with the stick'], ['B', 'Blast off, or swoop smash in the air. Hold for purple'], ['L3', 'Glide'], ['LT', 'Homing fire, hold to charge'], ['RT', 'Homing lightning, hold to charge'], ['LB', 'Fire sweep, hold to charge'], ['RB', 'Call lightning, hold to charge'], ['LB + RB', 'Double blast, hold for purple. Clears burning, poison and bleeding'], ['LT + RT', 'Charge both: purple shot'], ['D-pad ◀ ▶', 'Volume'], ['View', 'Show or hide controls'], ['Menu', 'Pause']],
  ps: [['L', 'Move'], ['R', 'Look'], ['✕', 'Jump, hold to fly up, double-tap to drop'], ['△', 'Camera on target, flick right stick to switch'], ['□', 'Dash with the stick'], ['○', 'Blast off, or swoop smash in the air. Hold for purple'], ['L3', 'Glide'], ['L2', 'Homing fire, hold to charge'], ['R2', 'Homing lightning, hold to charge'], ['L1', 'Fire sweep, hold to charge'], ['R1', 'Call lightning, hold to charge'], ['L1 + R1', 'Double blast, hold for purple. Clears burning, poison and bleeding'], ['L2 + R2', 'Charge both: purple shot'], ['D-pad ◀ ▶', 'Volume'], ['Create', 'Show or hide controls'], ['Options', 'Pause']],
  nintendo: [['L stick', 'Move'], ['R stick', 'Look'], ['B', 'Jump, hold to fly up, double-tap to drop'], ['X', 'Camera on target, flick right stick to switch'], ['Y', 'Dash with the stick'], ['A', 'Blast off, or swoop smash in the air. Hold for purple'], ['L stick click', 'Glide'], ['ZL', 'Homing fire, hold to charge'], ['ZR', 'Homing lightning, hold to charge'], ['L', 'Fire sweep, hold to charge'], ['R', 'Call lightning, hold to charge'], ['L + R', 'Double blast, hold for purple. Clears burning, poison and bleeding'], ['ZL + ZR', 'Charge both: purple shot'], ['D-pad ◀ ▶', 'Volume'], ['−', 'Show or hide controls'], ['+', 'Pause']],
  keyboard: [['WASD', 'Move'], ['Mouse drag', 'Look'], ['Space', 'Jump, hold to fly up, double-tap to drop'], ['Q', 'Dash'], ['E', 'Blast off, or swoop smash in the air. Hold for purple'], ['T', 'Glide'], ['V', 'Camera on target'], ['Tab', 'Switch target'], ['F', 'Homing fire, hold to charge'], ['G', 'Homing lightning, hold to charge'], ['1', 'Fire sweep, hold to charge'], ['2', 'Call lightning, hold to charge'], ['3', 'Double blast, hold for purple. Clears burning, poison and bleeding'], ['F + G', 'Charge both: purple shot'], ['C', 'Portrait'], ['M', 'Sound on or off'], ['H', 'Show or hide controls'], ['Esc', 'Pause']],
};
let lessons = null;                                                       // the tutorial, once the owl is here
const hints = $('#hints'), deck = new Deck($('#deck'));
function showHints(device, name = '') {
  const set = device !== 'gamepad' ? 'keyboard' : /054c|dualshock|dualsense|playstation|wireless controller/i.test(name) && !/xbox/i.test(name) ? 'ps' : /057e|nintendo|joy-con|pro controller/i.test(name) ? 'nintendo' : 'xbox';
  hints.replaceChildren(...HINTS[set].map(([k, t]) => { const s = document.createElement('span'), b = document.createElement('kbd'); b.textContent = k; s.append(b, t); return s; }));
  $('#film kbd').textContent = HINTS[set].find(([, t]) => t.startsWith('Jump'))[0]; $('#film kbd').hidden = device === 'touch';
  $('#ails em').textContent = `${device === 'touch' ? 'Double blast' : HINTS[set].find(([, t]) => t.startsWith('Double blast'))[0]} to cleanse`;
  const key = (t) => HINTS[set].find(([, h]) => h.includes(t))[0];
  deck.label({ L: key('Homing fire'), R: key('Homing lightning'), fire: key('Fire sweep'), bolt: key('Call lightning'), both: key('Double blast').replaceAll(' ', ''), swoop: key('swoop smash') }, device === 'touch');
  hints.classList.toggle('pad', device === 'gamepad');
  const names = NAMES[device === 'touch' ? 'touch' : set], [go, back] = document.querySelectorAll('#menu footer kbd'); lessons?.label(names);
  go.textContent = set === 'keyboard' ? 'Enter' : names.jump; back.textContent = set === 'keyboard' ? 'Esc' : names.swoop; $('#menu footer').hidden = device === 'touch';
  hints.hidden = device === 'touch'; $('#touch').hidden = device !== 'touch';
}
input.onDevice = showHints;
for (const b of document.querySelectorAll('#touch button')) b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); input.trigger(b.dataset.act); });
for (const b of document.querySelectorAll('#touch button')) for (const e of ['pointerup', 'pointercancel']) b.addEventListener(e, () => input.release(b.dataset.act));

// ---------------------------------------------------------------- volume
const speaker = $('#sound');
audio.onChange = (v) => { speaker.dataset.level = v; speaker.setAttribute('aria-pressed', v === 0); speaker.querySelectorAll('i').forEach((b, i) => b.classList.toggle('on', i < v)); };
audio.onChange(audio.level); speaker.hidden = !audio.ac;
speaker.addEventListener('click', () => { audio.mute(); speaker.blur(); });      // keep Space for jumping
// the whole screen. A page that loads afresh has to leave it, so the next click or key brings it back
const page = document.documentElement, whole = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement), frame = $('#full'); let wished = false;      // wished: he means to leave it
const fill = async () => { try { await (page.requestFullscreen?.({ navigationUI: 'hide' }) ?? page.webkitRequestFullscreen?.()); await navigator.keyboard?.lock?.(['Escape']); } catch { /* not allowed here */ } };      // with the lock Esc still pauses, and leaves only when held
const unfill = () => { wished = true; try { (document.exitFullscreen ?? document.webkitExitFullscreen)?.call(document)?.catch?.(() => {}); } catch { /* already out */ } };
frame.hidden = !(document.fullscreenEnabled || document.webkitFullscreenEnabled); frame.addEventListener('click', () => { if (whole()) unfill(); else fill(); frame.blur(); });
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => { const on = whole(); frame.classList.toggle('on', on); frame.title = on ? 'Leave fullscreen' : 'Fullscreen'; frame.setAttribute('aria-label', frame.title); if (!on) { navigator.keyboard?.unlock?.(); if (!wished && !menu.on) { input.trigger('pause'); input.release('pause'); } } wished = false; });
try { if (sessionStorage.getItem('whole')) { sessionStorage.removeItem('whole'); const back = (e) => { if (e.code === 'Escape') return; for (const n of ['click', 'keydown']) removeEventListener(n, back, true); if (!frame.contains(e.target) && !whole()) fill(); }; for (const n of ['click', 'keydown']) addEventListener(n, back, true); } } catch { /* storage blocked */ }
$('#pause').addEventListener('click', (e) => { input.trigger('pause'); input.release('pause'); e.currentTarget.blur(); });

// ---------------------------------------------------------------- third-person camera
const cam = { yaw: Math.PI, pitch: 0.10, dist: 6.4, look: new THREE.Vector3(0, 1.5, 0), at: new THREE.Vector3(), portrait: 1, blend: 1, shake: 0, idleLook: 0 };
const fwd = new THREE.Vector3(), dir = new THREE.Vector3(), want = new THREE.Vector3(), front = new THREE.Vector3(), tmp = new THREE.Vector3(), lookFrom = new THREE.Vector3();
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// How far the owl can stray before the camera comes along, in metres from its usual distance: to either side, away from it, toward it, up and down.
// Within that it only drifts back over him at `ease` a second, beyond it follows at `pull`, and `most` times that far is as far as he ever gets.
const LEASH = { side: 1.15, away: 1.1, near: 0.6, up: 0.8, down: 0.45, ease: 0.7, pull: 6, most: 2.1 };
// The target camera turns after the enemy like a weight on a spring: how stiff it is, how small a drift it lets go, its top speed, and how much of the view (0..1) the enemy may use before the camera looks after it whatever else it is doing; `low` is that for the lower half, which the ability display covers.
const LOCK = { stiff: 7, slack: 0.05, top: 4.5, view: 0.7, low: 0.28 };

// How the target camera copes with a wall behind the owl: between these shares of its distance left it goes up over his head, this many metres above his chest, and widens the view by so many degrees.
const SQUEEZE = { from: 0.25, to: 0.6, up: 1.5, wide: 26 };

const diving = (h) => h.swoop?.let && !h.swoop.hit && h.vy < 0;            // the slam is too fast for any slack

/** Moves the point the camera hangs on, cam.at, after the owl. */
function follow(hero, dt) {
  const p = hero.position, at = cam.at; if (!cam.init || cam.blend > 0.98 || at.distanceToSquared(p) > 64) return at.copy(p);
  const s = Math.sin(cam.yaw), c = Math.cos(cam.yaw), x = p.x - at.x, z = p.z - at.z, size = THREE.MathUtils.clamp(cam.dist / 6.4, 0.4, 1.3);
  const ease = cam.idleLook < 0.2 || cam.re > 0 ? 3 : LEASH.ease;      // turning the camera by hand is round him
  const step = (d, far, back = far, slow = ease) => {
    const lim = (d < 0 ? back : far) * size, over = Math.max(0, Math.abs(d) - lim), left = Math.min(lim * LEASH.most, Math.min(Math.abs(d), lim) * Math.exp(-slow * dt) + over * Math.exp(-LEASH.pull * dt));
    return d - Math.sign(d) * left;
  };
  const wide = Math.min(1, camera.aspect), a = step(x * s + z * c, LEASH.away, LEASH.near), b = step(z * s - x * c, LEASH.side * wide);
  at.x += a * s - b * c; at.z += a * c + b * s; at.y += diving(hero) ? (p.y - at.y) * (1 - Math.exp(-18 * dt)) : step(p.y - at.y, LEASH.up, LEASH.down, hero.grounded ? 4 : 1.2);
}

/** Target camera: the boss unless another was picked by hand, and back to him when that one falls. Returns the target while the camera is on one. */
function lockOn(hero, dt) {
  if (!cam.focus || cam.portrait) return (fx.focus = null);
  const way = input.flick ?? (input.pressed('nextTarget') ? { x: 1, y: 0 } : null);
  // a fallen enemy keeps the camera only until he breaks apart, and hardly at all while another is about; picking the next one by hand never waits
  if (fx.focus?.dead > 0 && !way) {
    cam.mourn = (cam.mourn ?? 0) + dt / Math.max(0.05, kills.pace * scenes.pace);
    const falls = fx.focus === foe?.target || everyone().some((e) => e.target === fx.focus && e.state === 'dead' && e.st < e.c.end);
    if (falls && cam.mourn < (kills.busy(fx.targets, hero, fx.focus) ? 0.2 : 4)) return fx.focus;
  }
  cam.mourn = 0; const from = way && fx.focus?.dead > 0 ? fx.nextTarget(camera, way) : null; if (from) { fx.focus = from; cam.manual = true; input.rumble(0.05, 0.3, 60); return from; }
  if (!(fx.focus?.dead <= 0)) { fx.focus = null; cam.manual = false; }
  if (!cam.manual && !(hero.winding && fx.focus)) fx.focus = hero.winding && fx.locked?.dead <= 0 ? fx.locked : fx.autoTarget(hero.position);      // never away from what an attack is being charged for
  const next = way && fx.focus ? fx.nextTarget(camera, way) : null;
  if (next) { fx.focus = next; cam.manual = true; input.rumble(0.05, 0.3, 60); }
  return fx.focus;
}

/** Turns the view the rest of the way when the target would leave it, as long as the owl stays in it too. */
const seen = new THREE.Vector3(), sight = new THREE.Vector3(), glancing = { x: 0, y: 0 };
function glance(target, p, dt, low = 0.8) {
  const half = THREE.MathUtils.degToRad(camera.fov / 2), wide = Math.atan(Math.tan(half) * camera.aspect), goal = { x: 0, y: 0 };
  if (target) {
    camera.updateMatrixWorld(); const angles = (x, y, z) => { seen.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); return [Math.atan2(seen.x, -seen.z), Math.atan2(seen.y, Math.hypot(seen.x, seen.z))]; };
    const at = angles(target.pos.x, target.pos.y, target.pos.z), owl = angles(p.x, p.y + 1, p.z);
    ['x', 'y'].forEach((k, i) => { const lim = (i ? half : wide), over = Math.sign(at[i]) * Math.max(0, Math.abs(at[i]) - lim * (i && at[i] < 0 ? LOCK.low : LOCK.view)); goal[k] = THREE.MathUtils.clamp(over, Math.min(0, owl[i] - lim * 0.8), Math.max(0, owl[i] + lim * (i ? low : 0.8))); });
  }
  for (const k of ['x', 'y']) glancing[k] += (goal[k] - glancing[k]) * (1 - Math.exp(-9 * dt));
  if (Math.abs(glancing.x) + Math.abs(glancing.y) > 1e-4) { camera.rotateOnWorldAxis(camera.up, -glancing.x); camera.rotateX(glancing.y); }
}

function updateCamera(dt, hero, t) {
  const p = hero.root.position, lk = input.look, moving = hero.speed > 0.05;
  scenes.release(camera); kills.release(camera);                                       // carry on from where it stood behind the owl
  if (input.pressed('portrait')) cam.portrait = cam.portrait ? 0 : 1;
  if (input.pressed('focus')) {
    if (cam.portrait) { cam.portrait = 0; cam.yaw = hero.heading; cam.pitch = 0.16; cam.focus = true; } else cam.focus = !cam.focus;
    cam.manual = false; input.rumble(0.05, 0.35, 70);
  }
  const aimed = lockOn(hero, dt);
  if (cam.portrait && Math.hypot(input.move.x, input.move.y) > 0.1) { cam.portrait = 0; if (cam.blend > 0.9) { cam.yaw = hero.heading; cam.pitch = 0.16; } }
  if (!aimed && (!cam.portrait || Math.abs(lk.x) + Math.abs(lk.y) > 0)) {
    cam.yaw = wrap(cam.yaw - lk.x); cam.pitch = THREE.MathUtils.clamp(cam.pitch + lk.y, -0.32, 1.15);
  }
  cam.dist = THREE.MathUtils.clamp(cam.dist * (1 + input.zoom), 2, 13);
  cam.idleLook = lk.x || lk.y ? 0 : cam.idleLook + dt;
  if (input.pressed('recenter')) cam.re = 0.5;
  const f = foe?.awake && !cam.portrait ? foe.position : null;
  follow(hero, dt); const at = cam.at; let far = 0, steep = 0, over = 0;
  if (aimed) {
    const dx = aimed.pos.x - at.x, dz = aimed.pos.z - at.z, d = Math.hypot(dx, dz), off = Math.asin(Math.min(0.9, 1.07 / Math.max(d + cam.dist, 1)));
    const goal = Math.atan2(dx, dz) + off * 1.2, e = wrap(goal - cam.yaw), same = cam.on === aimed, near = THREE.MathUtils.smoothstep(d, 0.7, 2.3);      // straight above or below there is no direction to face
    if (!same) { cam.spin = cam.lead = 0; cam.on = aimed; }
    cam.lead += ((same && dt > 0 ? THREE.MathUtils.clamp(wrap(goal - cam.goal) / dt, -3, 3) * near : 0) - cam.lead) * (1 - Math.exp(-7 * dt)); cam.goal = goal;      // how fast he is going round, so it keeps pace and does not trail behind
    const pull = Math.sign(e) * Math.max(0, Math.abs(e) - LOCK.slack), pace = cam.lead + pull * LOCK.stiff * near;
    cam.spin += (THREE.MathUtils.clamp(pace, -LOCK.top, LOCK.top) - cam.spin) * (1 - Math.exp(-14 * dt)); cam.yaw = wrap(cam.yaw + cam.spin * dt);
    const rise = aimed.pos.y - at.y - 1.2; far = 0.55 * THREE.MathUtils.smoothstep(rise / (d + cam.dist), 0.2, 0.8);      // stands back to fit in one that is high up
    over = THREE.MathUtils.clamp(0.4 - Math.atan2(rise, Math.max(d, 1)), 0, 1.05); const under = THREE.MathUtils.smoothstep(-rise, 1.5, 4.5); steep = under * THREE.MathUtils.smoothstep(-rise / Math.max(d, 0.1), 0.6, 1.8);      // flying above it: the camera looks down past the owl, who moves further aside
    cam.pitch += (THREE.MathUtils.clamp(0.20 - (0.75 + 0.2 * under) * Math.atan2(rise, Math.max(d, 2.5 - 1.7 * under)), -0.3, 1.32) - cam.pitch) * (1 - Math.exp(-4 * dt)); cam.re = 0;
  } else if (cam.re > 0) { cam.re -= dt; cam.yaw = wrap(cam.yaw + wrap((f ? Math.atan2(f.x - p.x, f.z - p.z) : hero.heading) - cam.yaw) * (1 - Math.exp(-9 * dt))); cam.pitch += (0.16 - cam.pitch) * (1 - Math.exp(-9 * dt)); }
  else if (moving && cam.idleLook > 1.2 && !cam.portrait) {     // drift in behind when the look stick is at rest
    const d = wrap(hero.heading - cam.yaw), over = Math.sign(d) * Math.max(0, Math.abs(d) - 0.3); if (Math.abs(d) < 2.4) cam.yaw = wrap(cam.yaw + over * (1 - Math.exp(-0.6 * dt)));
  }
  if (!aimed) cam.on = null; cam.steep = (cam.steep ?? 0) + (steep - (cam.steep ?? 0)) * (1 - Math.exp(-4 * dt)); cam.far = (cam.far ?? 0) + (far - (cam.far ?? 0)) * (1 - Math.exp(-3 * dt)); const dist = cam.dist * (1 + cam.far);
  const slow = cam.blend > 0.02 && cam.blend < 0.98;
  cam.blend += (cam.portrait - cam.blend) * (1 - Math.exp(-3.2 * dt));
  // orbit; on a target he stands further to one side, so he does not hide it
  cam.lean = (cam.lean ?? 0) + ((aimed ? 1 : 0) - (cam.lean ?? 0)) * (1 - Math.exp(-5 * dt));
  const pitch = cam.pitch + Math.max(0, over - cam.pitch) * (cam.tuck ?? 0), cp = Math.cos(pitch), side = (0.32 + 0.75 * cam.lean + 1.3 * cam.steep) * Math.min(1, cam.dist / 4);
  fwd.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
  const chest = lookFrom.set(p.x, p.y + 1.3, p.z);
  tmp.set(at.x - fwd.z * side, at.y + 1.52, at.z + fwd.x * side);
  const open = world.solids.sight(chest, tmp, 0.25, true); if (open < 1) tmp.lerpVectors(chest, tmp, open);      // never on the far side of a wall from him
  if (aimed) tmp.lerp(chest, 1 - THREE.MathUtils.smoothstep(cam.clear ?? 1, 0.15, 0.6));      // close up there is no room for slack
  // a wall right behind: go up and look down over him instead of pressing against his back
  const flat = Math.cos(cam.pitch) * dist, room = aimed ? world.solids.sight(chest, front.set(chest.x - fwd.x * flat, chest.y + Math.sin(cam.pitch) * dist, chest.z - fwd.z * flat), 0.25, true) : 1;
  cam.tight = room < 0.45 || (cam.tight && room < 0.65); cam.tuck = (cam.tuck ?? 0) + ((cam.tight ? 1 : 0) - (cam.tuck ?? 0)) * (1 - Math.exp(-6 * dt));
  want.set(tmp.x - fwd.x * cp * dist, tmp.y + Math.sin(pitch) * dist, tmp.z - fwd.z * cp * dist);
  if (want.y < 0.18) want.y = 0.18;
  // portrait: the framing of the concept painting, still orbitable
  if (cam.portrait) { cam.pYaw = (cam.pYaw ?? 0) - lk.x; cam.pPitch = THREE.MathUtils.clamp((cam.pPitch ?? 0) + lk.y, -0.35, 0.9); cam.pDist = THREE.MathUtils.clamp((cam.pDist ?? 1) * (1 + input.zoom), 0.35, 2.2); }
  const a = hero.heading + (cam.pYaw ?? 0) + (calm ? 0 : Math.sin(t * 0.22) * 0.10), pd = (camera.aspect < 1 ? 5.2 : 4.4) * (cam.pDist ?? 1), pp = cam.pPitch ?? 0;
  const py = THREE.MathUtils.lerp(1.80, 1.42, Math.min(1, cam.pDist ?? 1));
  front.set(p.x + Math.sin(a) * pd * Math.cos(pp), Math.max(0.15, p.y + py + 0.02 + Math.sin(pp) * pd), p.z + Math.cos(a) * pd * Math.cos(pp));
  const b = THREE.MathUtils.smoothstep(cam.blend, 0, 1);
  if (b > 0.001 && b < 0.999) {                                  // swing round him, never through him
    const ax = Math.atan2(want.x - p.x, want.z - p.z), bx = Math.atan2(front.x - p.x, front.z - p.z), r1 = Math.hypot(want.x - p.x, want.z - p.z), r2 = Math.hypot(front.x - p.x, front.z - p.z);
    let d = bx - ax; d = ((d % 6.2832) + 6.2832) % 6.2832; if (d > 4.7) d -= 6.2832;
    const an = ax + d * b, r = r1 + (r2 - r1) * b;
    want.set(p.x + Math.sin(an) * r, want.y + (front.y - want.y) * b, p.z + Math.cos(an) * r);
  } else if (b >= 0.999) want.copy(front);
  tmp.lerp(front.set(p.x, p.y + py, p.z), b);
  // slide in front of piers, walls and vaults rather than looking through them
  const clear = Math.max(0.12, Math.min(world.solids.sight(tmp, want, 0.25, true), world.solids.sight(chest, want, 0.25, true)));
  cam.clear = clear < (cam.clear ?? 1) ? clear : (cam.clear ?? 1) + (clear - (cam.clear ?? 1)) * (1 - Math.exp(-3 * dt));
  if (cam.clear < 0.999) want.sub(tmp).multiplyScalar(cam.clear).add(tmp);
  // backed against a wall he would fill the picture: there the camera sits over his head, with a wider view that keeps both in it
  const squeeze = aimed && !cam.portrait ? 1 - THREE.MathUtils.smoothstep(cam.clear, SQUEEZE.from, SQUEEZE.to) : 0, crown = chest.y + SQUEEZE.up * squeeze;
  if (squeeze > 0 && want.y < crown) { front.set(want.x, crown, want.z); want.y += (crown - want.y) * Math.min(world.solids.sight(want, front, 0.25, true), world.solids.sight(chest, front, 0.1, true)); }
  const k = 1 - Math.exp(-(slow || diving(hero) ? 30 : 14) * dt);
  camera.position.lerp(want, cam.init ? k : 1); cam.look.lerp(tmp, cam.init ? 1 - Math.exp(-18 * dt) : 1); cam.init = true;
  world.solids.resolve(camera.position, { r: 0.2, h: 0.2 });
  const look = scenes.on ? scenes.frame(camera, cam.look) : kills.frame(camera, sight.copy(cam.look), world.solids), star = scenes.now?.half ?? scenes.now?.star ?? foe;
  if (scenes.on && scenes.fixed && star) { cam.portrait = cam.blend = 0; cam.yaw = Math.atan2(star.position.x - p.x, star.position.z - p.z); cam.pitch = 0.1; }      // by the time the game has the camera back it faces the boss
  cam.shake = Math.max(0, cam.shake - dt * 2.6);
  if (cam.shake && !calm) { const s = cam.shake ** 2 * 0.05; camera.position.x += Math.sin(t * 91) * s; camera.position.y += Math.sin(t * 77) * s; }
  if (squeeze > 0 && !scenes.on && !kills.now) look.lerp(aimed.pos, 0.2 * squeeze * THREE.MathUtils.smoothstep(aimed.pos.distanceTo(p), 0.5, 2.5));      // straight down at him there is no telling left from right
  camera.lookAt(look); glance(scenes.on || cam.portrait ? null : aimed, p, dt, 0.8 + squeeze * (0.15 + 0.3 * (1 - THREE.MathUtils.smoothstep(Math.hypot(camera.position.x - p.x, camera.position.z - p.z), 0.5, 1.3))));      // from right over his head the enemy matters more than he does
  const fov = (innerWidth < innerHeight ? 52 : 38) + (SQUEEZE.wide * squeeze + 6 * THREE.MathUtils.smoothstep(hero.speed, 2, 4.4) + 6 * hero.w.glide + (hero.dash ? 9 : 0)) * (1 - b);
  cam.fov ??= camera.fov; cam.fov += (fov - cam.fov) * (1 - Math.exp(-(4 + 5 * squeeze) * dt)); if (Math.abs(cam.fov - kills.zoom - camera.fov) > 0.02) { camera.fov = cam.fov - kills.zoom; camera.updateProjectionMatrix(); }
  output.uniforms.edge.value = kills.shade * 1.1;
}

// ---------------------------------------------------------------- main loop
let time = 0, last = 0, slowFrames = 0, held = 0;
const ACTS = ['jump', 'dash', 'swoop', 'fireShot', 'boltShot', 'fireBurst', 'boltBurst', 'bothBurst', 'glide'];
const aimPoint = new THREE.Vector3();
let reserve = null;                                                      // the glass knights who join the boss as his fight goes on
let foe = null, guards = null;                                            // the boss, and the enemies of the level the owl is in
const ghost = new Ghost(world, GHOST, { fire: YARD.flame });              // the half-boss of the yard
const FIRST = Object.keys(world.levels), after = (l) => { const k = Object.keys(world.levels); return k[k.indexOf(l) + 1]; };      // after: none for the last level of a run
const halves = { gallery: null, yard: ghost };                                         // the half-boss of each level, or null if there is none or his model did not load: they all answer to rise, skip, retry, clear, awake, entering and beaten
const HALF = {                                                          // his name and full health, what is said before he comes, and how far in the owl has to be
  crypt: { name: 'Stone lion', hp: GREAT.hp, from: -152 },
  yard: { name: 'Stained glass ghost', hp: GHOST.hp, glass: true, from: -80 },
  ...Object.assign({}, ...RUNS.map((r) => r.bosses)),
};
const OPEN = { gallery: 'The way down is open', crypt: 'The way up is open', yard: 'The cathedral doors are open', ...Object.assign({}, ...RUNS.map((r) => r.notes)) };
let hung = [];                                                          // the chandeliers, there before the rest of the enemies have loaded
const crews = {};                                                       // those enemies by level
// health bars: the owl's, and the gargoyle's while he is awake; before that, how many of the small ones are left
const hud = { foe: $('#foe'), pips: $('#foe em'), duo: [...document.querySelectorAll('#foe .pair > div')], left: $('#left'), ails: $('#ails'), hurt: $('#hurt'), fade: $('#fade') };
function updateHud(hero) {
  deck.update(hero); deck.el.hidden = false;
  hud.hurt.style.opacity = hero.down ? 0.8 : Math.max(0, 0.7 - hero.hurtT * 1.6, hero.sting);
  hud.ails.hidden = !hero.ails.any; for (const s of hud.ails.querySelectorAll('span')) { const a = hero.ails.on[s.dataset.ail]; s.hidden = !a; if (a) { const stays = a.left === Infinity; s.classList.toggle('stays', stays); s.style.setProperty('--left', stays ? 1 : a.left / AILS[s.dataset.ail].time); } } hud.fade.style.opacity = hero.down ? THREE.MathUtils.smoothstep(hero.down.t, 1.8, 2.8) : Math.max(scenes.veil, world.doors?.dark?.(hero.position) ?? 0);
  const half = halves[world.level], H = HALF[world.level], duel = !!half && (half.target.awake || (half.state === 'dead' && half.st < 2.4)) && !half.entering, big = duel ? half.target : foe?.target, name = duel ? H.name : 'Gargoyle';
  const barred = duel || (!!foe && (foe.awake || foe.state === 'dead'));      // while the bar fades away it keeps the name it had
  if (barred && name !== hud.name) { hud.name = name; hud.foe.classList.toggle('glass', duel && !!H.glass); hud.foe.classList.toggle('duo', duel && !!H.duo); if (duel && H.duo) for (const [i, e] of hud.duo.entries()) { const [who, kind, note] = H.duo[i]; e.dataset.weak = kind; e.querySelector('span').textContent = who; e.querySelector('small').textContent = note; } hud.foe.querySelector('span').textContent = name; }
  hud.foe.classList.toggle('on', barred); if (barred && big) hud.foe.querySelector('b').style.transform = `scaleX(${big.hp / (duel ? H.hp : FOE.hp)})`;
  if (duel && H.duo) for (const [i, e] of hud.duo.entries()) { const m = half.bodies[i]; e.classList.toggle('out', m.target.hp <= 0); e.querySelector('b').style.transform = `scaleX(${m.target.hp / m.c.hp})`; }
  const pips = duel && H.pips ? H.pips(half) : 0; if (pips !== hud.count) { hud.count = pips; hud.pips.replaceChildren(...Array.from({ length: pips }, () => document.createElement('i'))); }
  const n = guards?.left ?? 0, doorsOpen = world.doors?.want > 0, waits = !n && !!half && ['glass', 'statue'].includes(half.state), shown = guards && (guards.quiet < 3 || waits);
  const note = !shown && !doorsOpen ? hud.note : n ? `${n} guardian${n > 1 ? 's' : ''} left` : doorsOpen ? OPEN[world.level] : 'No guardians left';
  if (note !== hud.note) hud.left.textContent = hud.note = note;      // only when it changes: writing it makes the browser lay the page out again
  hud.left.classList.toggle('on', !!(shown || doorsOpen) && !foe?.awake && !duel && !half?.entering);
}
/** Moves the game on: once the guardians are down and the owl is far enough in the half-boss comes out, the doors open when he is beaten, and shut behind the owl. */
function enterLevel(level) {
  world.enter(level); guards = crews[level] ?? null; fx.focus = null;
  for (const [k, c] of Object.entries(crews)) { c.seal(k !== level); c.show(k === level); }
  if (world.run !== world.first) { for (const [k, h] of Object.entries(halves)) if (h) h.group.visible = k === level; return; }
  if (level === 'hall') ghost.clear(); if (FIRST.indexOf(level) > FIRST.indexOf('crypt')) halves.crypt?.clear(); if (halves.crypt) halves.crypt.group.visible = level === 'crypt'; if (foe) foe.group.visible = level === 'hall';
}
function advance(hero) {
  const l = world.level, d = world.doors, crew = crews[l], half = halves[l]; if (!crew || (!d && !half)) return;
  const clear = !crew.left && crew.quiet > 1.2, next = after(l); if (half && clear && !hero.down && hero.position.z > HALF[l].from) half.rise();
  if (!d) { if (half.beaten && !hero.down) scenes.leave(); return; }      // the end of a run
  if (!d.want && (half ? half.beaten : half === null && clear)) { d.swing(); crews[next]?.show(true); if (world.run !== world.first && halves[next]) halves[next].group.visible = true; if (foe && next === 'hall') foe.group.visible = true; if (halves.crypt && next === 'crypt') halves.crypt.group.visible = true; input.rumble(0.7, 0.3, 900); }
  if (d.want && (d.through?.(hero.position) ?? hero.position.z > d.at.z + (l === 'yard' ? 7.2 : 5.4))) { enterLevel(next); if (d.emerge) { d.emerge(hero); Object.assign(cam, { yaw: 0, pitch: 0.16, init: false }); } cam.shake = Math.max(cam.shake, 1); input.rumble(1, 0.6, 350); }
}

let moving = null, roster = null;                                          // the run the owl is on the way to; and the game's own list of targets, as the tutorial puts another in place for a while
/** A boss may be more than one body, each with its own health and its own target. */
const members = (e) => (e ? e.bodies ?? [e] : []);
/** Gets someone ready to be seen, aimed at and bumped into. */
async function join(e, hero) { await warm.ready(e.group); roster.push(...members(e).map((m) => m.target)); if (e.solid) { e.solid.alive = true; world.solids.push(e.solid); } e._pose?.(1 / 60, hero); }
/** The owl leaves one run of levels and comes out in another, which is built behind a dark screen. level: where to begin, if not at its start. */
async function travel(hero, run, level = run.levels[0]) {
  moving = run; scenes.won = false; hud.fade.style.opacity = 1; audio.hush(); kills.stop(); fx.clear(); await new Promise((done) => setTimeout(done, 60));      // so the dark is on the screen before the work begins
  try {
    for (const c of Object.values(crews)) for (const e of c.list) scene.remove(e.group); for (const e of [...Object.values(halves), foe, ...(reserve?.list ?? []), ...hung]) if (e) scene.remove(e.group);
    for (const o of [crews, halves]) for (const k of Object.keys(o)) delete o[k]; foe = reserve = guards = null; hung = []; roster.length = 0; fx.ails.on.clear(); fx.focus = fx.locked = null;
    const built = { module: run, ...run.build(world, world.kit) }; world.swap(built); for (const l of Object.values(built.levels)) await warm.ready(l.group);
    const people = await run.people(world, hero); for (const [k, c] of Object.entries(people.crews)) { for (const e of c.list) await join(e, hero); crews[k] = c; } for (const [k, h] of Object.entries(people.halves)) { if (h) await join(h, hero); halves[k] = h; }
    arrive(hero, level); hero.revive(world.start);
  } catch (e) { console.error('The next levels did not load.', e); $('#load').classList.remove('done'); fail('The next levels did not load. Check the connection and refresh the page.'); return; }
  moving = null;
}
function arrive(hero, level) { enterLevel(level); hero.halt(); Object.assign(cam, { yaw: 0, pitch: 0.16, init: false, portrait: 0, blend: 0, focus: false, manual: false }); input.flush(); }
/** Back to the levels the game began with, with nobody left in them. */
function homeward(hero) {
  if (world.run === world.first) return; for (const c of Object.values(crews)) c.show(false); for (const h of Object.values(halves)) if (h) h.group.visible = false; for (const o of [crews, halves]) for (const k of Object.keys(o)) delete o[k]; roster.length = 0; world.swap(world.first); arrive(hero, 'hall'); scenes.level = 'hall';
}
/** What follows the last boss of a run: the next one, or the ending, which is over the cathedral unless the run has its own. */
function onward(hero) {
  const i = RUNS.indexOf(world.run.module), next = RUNS[i + 1], own = world.run.module?.ending; if (next) return travel(hero, next);
  if (!own) homeward(hero);
  scenes.finale(own); hero.halt(); hero.revive(own?.stand ?? [0, 56]);
}
// ---------------------------------------------------------------- pause, main menu, tutorial
const menu = new Menu($('#menu'), { onKey: () => input._use('keyboard'), sound: (n) => audio.cue(n === 'go' ? 'book' : 'page', { wet: 0.15 }) });
let begun = false;                                                        // false until the player first presses Play: the owl waits behind the main menu
/** Whether the game stands still, with the last picture left on the screen. */
const frozen = () => menu.on && (begun || !!lessons?.on);

const resume = () => { menu.hide(); input.flush(); };
/** Back to the start of the level with full health. Enemies already beaten stay beaten, as after a fall. */
function restart(hero) {
  hero.halt(); hero.revive(world.start); fx.clear(); if (world.level === 'hall') foe?.reset(); guards?.retry(); halves[world.level]?.retry(); if (!guards) for (const s of hung) s.reset();
  Object.assign(cam, { yaw: 0, pitch: 0.16, init: false, portrait: 0, blend: 0, focus: false, manual: false });
}
/** Out of the run and back to the title, which is a page loaded afresh. */
const QUIT = { label: 'Quit', sure: 'Lose this run and quit?', act: () => { const u = new URL(location.href); u.searchParams.delete('level'); if (u.href === location.href) location.reload(); else location.replace(u); } };
/** From the title there is only the page itself to leave, and a browser lets a game close only a tab that has shown nothing else. */
function goodbye(hero) { if (whole()) unfill(); window.close(); setTimeout(() => { if (menu.on && !begun) mainMenu(hero, 'The browser keeps this tab open. Close it to quit.', false, 'Quit'); }, 250); }
function pause(hero) {
  audio.hush();
  if (lessons.on) menu.show({ kind: 'pause', title: 'Paused', back: resume, items: [{ label: 'Resume', act: resume }, { label: 'Skip this lesson', act: () => { lessons.skip(); resume(); } }, { label: 'Leave the tutorial', act: () => leaveLessons(hero) }] });
  else menu.show({ kind: 'pause', title: 'Paused', back: resume, items: [{ label: 'Resume', act: resume }, { label: 'Restart checkpoint', act: () => { scenes.cut(); restart(hero); resume(); } }, { label: 'Menu', act: () => mainMenu(hero) }, QUIT] });
}
/** Loads the page afresh at a level, and goes straight in: everything beaten and opened lives in the page. */
function startAt(level) {
  const u = new URL(location.href); if (level === 'gallery') u.searchParams.delete('level'); else u.searchParams.set('level', level === 'hall' ? 'cathedral' : level);
  try { sessionStorage.setItem('begin', '1'); if (whole()) sessionStorage.setItem('whole', '1'); } catch { /* storage blocked */ } if (u.href === location.href) location.reload(); else location.replace(u);
}
/** The list of levels: first the eight places, then the four levels of the one chosen. All are open from the start. */
const PLACES = [{ name: 'The Cathedral', levels: FIRST }, ...RUNS];
function levelMenu(hero, back, place = begun ? PLACES.findIndex((p) => p.levels.includes(world.level)) : 0) {
  const kind = begun ? 'main' : 'title', way = { label: 'Back', act: back };
  menu.show({ kind, title: 'Levels', back, dense: true, at: place, items: [...PLACES.map((p, i) => ({ label: p.name, tag: `${about(p.levels[0]).number} to ${about(p.levels.at(-1)).number}`, act: () => rooms(p, i) })), way] });
  function rooms(p, i) {
    const out = () => levelMenu(hero, back, i), sure = begun ? 'Leave this run and start here?' : undefined;
    menu.show({ kind, title: p.name, back: out, dense: true, at: begun ? Math.max(0, p.levels.indexOf(world.level)) : 0, items: [...p.levels.map((l) => { const { number, name, boss } = about(l); return { label: `${number}. ${name}`, tag: boss, sure, act: () => startAt(l) }; }), { label: 'Back', act: out }] });
  }
}
function mainMenu(hero, note, won = false, at = '') {
  const play = () => { audio.cue('bell', { wet: 1.2, vary: 0 }); begun = true; resume(); }, lesson = { label: 'Tutorial', act: () => { menu.hide(); lessons.begin([...(guards?.list ?? hung), halves[world.level], foe]); input.flush(); } };
  const anew = () => startAt('gallery'), pick = { label: 'Levels', act: () => levelMenu(hero, () => mainMenu(hero, note, won, 'Levels')) };
  const items = won ? [{ label: 'New game', act: anew }, pick, { label: world.run.module?.ending?.stay ?? 'Stay in the cathedral', act: resume }, { ...QUIT, sure: undefined }] : begun ? [{ label: 'Continue', act: resume }, pick, lesson, { label: 'New game', sure: 'Lose this run and start over?', act: anew }, QUIT] : [{ label: 'Play', act: play }, pick, lesson, { label: 'Quit', act: () => goodbye(hero) }];
  menu.show({ kind: begun ? 'main' : 'title', title: won ? 'The End' : 'Owlin’s Cathedral', note, back: won ? resume : begun ? () => pause(hero) : null, items, at: Math.max(0, items.findIndex((it) => it.label === at)) });
}
function leaveLessons(hero, note) { lessons.end(); play(hero, 1 / 240, true); audio.hush(); mainMenu(hero, note); }      // one breath of the real game, so the picture behind the menu is of it

/** On the main menu the owl stands to one side of the list, or above it on a tall screen. */
let placed = '';
function placeTitle() {
  const on = menu.on && !begun && !lessons?.on, key = on ? `${innerWidth}x${innerHeight}` : ''; if (key === placed) return; placed = key;
  if (!on) camera.clearViewOffset(); else { const w = innerWidth, h = innerHeight; camera.setViewOffset(w, h, w > h ? -0.17 * w : 0, w > h ? 0 : 0.16 * h, w, h); }
}

const ring = (name, at, how) => audio.play(name, at, how);                 // for the rooms that make sounds of their own
/** One frame: the menus, the tutorial or the game. */
function step(hero, dt) {
  if (moving) return; const device = input.device; input.airborne = !hero.grounded; input.update(dt);
  if (input.pressed('mute')) audio.mute(); if (input.pressed('quieter')) audio.nudge(-1); if (input.pressed('louder')) audio.nudge(1);
  $('#wake').hidden = !audio.padWake(input.padDown, dt);
  const was = menu.on; if (was) menu.drive(input, dt); else if (input.pressed('pause')) pause(hero);
  placeTitle(); if (frozen()) return;
  play(hero, dt, was || menu.on, device);      // the press that closes a menu is not one for the owl
}

/** The owl as his enemies see him. While a scene plays they take him for beaten: they stop, nothing they do can hurt him, and what they have thrown is gone. For a moment afterwards they still cannot hurt him. */
const SAFE = { hurt: { value: () => false }, afflict: { value: () => {} }, plummet: { value: () => false } }, SHELTER = 0.8;
let shelter = 0;
function asPrey(hero, dt) {
  shelter = scenes.on ? SHELTER : Math.max(0, shelter - dt); if (!shelter) return hero;
  if (scenes.on) for (const e of [...(guards?.list ?? hung), ...members(halves[world.level]), foe, ...(reserve?.list ?? [])]) if (e && !e.entering) { for (const s of e.shots) if (s.m) s.m.visible = false; e.shots.length = 0; if (e.charge) e.charge = 0; }
  return Object.create(hero, scenes.on ? { ...SAFE, down: { value: hero.down ?? { t: 0 } } } : SAFE);
}

/** After the last scene: the owl back under the open roof, and what to do next. */
function theEnd(hero) {
  hero.halt(); hero.revive(world.run.module?.ending?.stand ?? [0, 56]); fx.clear(); world.uniforms.dawn.value = 1; Object.assign(cam, { yaw: 0, pitch: 0.05, init: false, y: undefined, portrait: 0, blend: 0, focus: false, manual: false });
  play(hero, 1 / 240, true); audio.hush(); mainMenu(hero, '', true);
}

/** Moves the world on. held: the owl gets no orders. */
function play(hero, dt, held = false, device = input.device) {
  const title = held && !begun, lesson = lessons?.on ?? false; if (scenes.on || lesson || title || hero.down) kills.stop(); else kills.tick(dt, Math.abs(input.look.x) + Math.abs(input.look.y) > 0.004); dt *= scenes.pace * kills.pace; time += dt;
  if (held) { input.still(); input.look.x = input.look.y = input.zoom = 0; input.flick = null; }
  if (hero.down) { if (hero.down.t > 3) { hero.revive(world.start); if (world.level === 'hall') foe?.reset(); guards?.retry(); halves[world.level]?.retry(); cam.yaw = 0; cam.pitch = 0.16; cam.init = false; } input.still(); }
  // any attack or jump button cuts a scene short, but not the press that first wakes a controller up
  const skip = ACTS.some((a) => input.pressed(a)) && device === input.device;
  if (!title && !lesson && scenes.update(dt, { level: world.level, hero, guards, hung, foe: world.level === 'hall' ? foe : null, half: halves[world.level], solids: world.solids, world, ring, homeward: () => homeward(hero) }, skip)) input.still();
  world.day = scenes.day; if (scenes.finished) { const on = scenes.finished === 'more'; scenes.finished = false; return on ? onward(hero) : theEnd(hero); }
  const prey = asPrey(hero, dt);
  if (cam.portrait && ACTS.some((a) => input.pressed(a))) { cam.portrait = 0; cam.yaw = hero.heading; cam.pitch = 0.16; }
  if (input.pressed('jump')) input.rumble(...({ fly: [0.3, 0.2, 140], drop: [0.1, 0.4, 90], jump: [0.1, 0.2, 80] })[hero.jump()]);
  // both bumpers on the same frame, or within the hero's chord window, make the big blast
  const f1 = input.pressed('fireBurst'), f2 = input.pressed('boltBurst');
  hero.denied = null;
  if (input.pressed('bothBurst') || (f1 && f2)) hero.startBurst('both'); else if (f1) hero.bumper('fire', input.held('boltBurst')); else if (f2) hero.bumper('bolt', input.held('fireBurst'));
  if (input.pressed('fireShot')) hero.shoot('L');
  if (input.pressed('boltShot')) hero.shoot('R');
  if (input.pressed('glide')) hero.toggleGlide();
  if (input.pressed('help')) hints.classList.toggle('faded');
  // stick direction is relative to where the camera looks
  const yaw = cam.portrait ? hero.heading : cam.yaw;
  fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
  dir.set(fwd.x * input.move.y - fwd.z * input.move.x, 0, fwd.z * input.move.y + fwd.x * input.move.x);
  if (input.pressed('dash') && hero.startDash(dir)) input.rumble(0.55, 0.3, 200);
  if (input.pressed('swoop')) { if (hero.grounded) hero.startLaunch(); else if (hero.startSwoop()) input.rumble(0.2, 0.5, 220); }
  // while he charges he stays on his target, however he or the camera moves, until the player turns the view to another
  const looked = Math.hypot(input.look.x, input.look.y); cam.sway = !hero.winding ? 0 : looked > 0.002 ? (cam.sway ?? 0) + looked : 0;
  const target = fx.pick(camera, hero.position, hero.winding && cam.sway < 0.1);
  fx.hideReticle = cam.blend > 0.4 || scenes.on;
  if (target) aimPoint.copy(target.pos);
  else { camera.getWorldDirection(aimPoint); aimPoint.multiplyScalar(20).add(camera.position); if (aimPoint.y < 0.5) aimPoint.y = 0.5; }
  fx.ails.paused = scenes.on;
  const ctl = { paused: scenes.on, jumpHeld: scenes.lift || (!scenes.on && input.held('jump')), launchHeld: input.held('swoop'), focus: fx.focus?.pos ?? null, target: target?.pos ?? null, targetRef: target, aimPoint, camYaw: cam.yaw, shotHeld: { L: input.held('fireShot'), R: input.held('boltShot') }, burstHeld: { fire: input.held('fireBurst'), bolt: input.held('boltBurst'), both: input.held('bothBurst') || (input.held('fireBurst') && input.held('boltBurst')) } };
  hero.update(dt, dir, world.solids, ctl);
  updateCamera(dt, hero, time);
  bolts.begin(camera); fx.begin(); scenes.dress(dt, hero, fx);
  world.view = scenes.view; world.update(time, dt, scenes.view ? scenes.look : hero.position, bolts, camera);
  hero.fired = null;
  hero.energy(bolts, fx, ctl, dt);
  const boss = world.level === 'hall' && !lesson ? foe : null, half = lesson ? null : halves[world.level]; if (!title && !lesson) advance(hero);
  if (!lesson && !title) world.levels[world.level].live?.(dt, prey, fx, ring);
  if (lesson) learn(hero, dt); else guards?.update(dt, prey, fx, world.solids, camera, boss); if (!guards && !lesson) for (const s of hung) s.update(dt, prey, fx, world.solids, camera);
  if (!title) half?.update(dt, prey, fx, world.solids, camera); if (half?.roared || half?.landed) { half.roared = half.landed = false; input.rumble(0.9, 0.5, 400); }
  if (boss) { foe.update(dt, prey, fx, world.solids, camera); if (foe.roared) { foe.roared = false; input.rumble(0.8, 0.5, 700); } reserve?.update(dt, prey, foe, fx, world.solids, scenes.on); }
  if (hero.struck) { hero.struck = false; input.rumble(1, 0.7, 260); }
  if (!lesson && !title) felled(hero, boss);
  updateHud(hero); if (hero.denied) input.rumble(0, 0.25, 60);
  fx.update(dt, camera, world.solids);
  audio.still = title || scenes.on; audio.follow(hero, boss, fx, world, camera, lesson ? [] : boss && reserve && guards ? [...guards.list, ...reserve.list] : guards?.list, half);
  if (hero.smashed) input.rumble(1, 1, hero.smashed === 'both' ? 520 : 340); else if (hero.swoop?.primed) input.rumble(0.2, 0.9, 120);
  if (hero.launched) input.rumble(1, 0.8, hero.launched === 'both' ? 480 : 260); else if (hero.launch?.primed) input.rumble(0.2, 0.9, 120);
  if (hero.fired) input.rumble(0.25, 0.6, 90);
  if (hero.burstFired) input.rumble(1, 0.8, hero.burstFired === 'both' ? 520 : 300);
  else if (hero.burst && !hero.burst.fired) { if ((cam.buzz = (cam.buzz ?? 0) + dt) > 0.12) { cam.buzz = 0; input.rumble(0.02 + 0.1 * hero.burst.power, 0.15 + 0.5 * hero.burst.t + 0.2 * hero.burst.power, 130); } }
  if (hero.primed || hero.burst?.primed) input.rumble(0.3, 0.9, 140);
  const draw = Math.max(hero.aim.L.draw, hero.aim.R.draw, hero.launch && !hero.launch.fired ? hero.launch.power : 0, hero.swoop && !hero.swoop.let ? hero.swoop.power : 0);
  if (draw > 0 && (cam.buzz = (cam.buzz ?? 0) + dt) > 0.12) { cam.buzz = 0; input.rumble(0.02 + 0.1 * draw, 0.1 + 0.35 * draw, 130); }
  cam.shake = Math.max(cam.shake, fx.kick);
  bolts.end();
  if (cam.over) { cam.over = false; leaveLessons(hero, 'Tutorial finished.'); }
}

/** Every enemy of the level but the gargoyle, whose fall is the ending. */
function everyone() {
  const all = [...(guards?.list ?? hung)], half = halves[world.level]; all.push(...members(half)); if (world.level === 'hall' && reserve) all.push(...reserve.list); return all;
}

/** The moment an enemy falls. The gargoyle's own is the ending. */
function felled(hero, boss) {
  const k = kills.watch(everyone(), hero, camera, fx.targets); if (k === null) return; if (scenes.on || hero.down || (boss && boss.state === 'dead')) { kills.stop(); return; }
  if (k > 0.3) { audio.play('smash', kills.at, { gain: k, rate: THREE.MathUtils.lerp(0.72, 0.4, k), wet: 0.9 }); fx.kick = Math.max(fx.kick, k); } input.rumble(0.25 + 0.75 * k, 0.45, 80 + 620 * k);
}

/** The tutorial's part of a frame. */
function learn(hero, dt) {
  const news = lessons.update(dt, input);
  if (news === 'task') { audio.play('book'); input.rumble(0.1, 0.4, 90); } else if (news === 'lesson') { audio.play('bell', null, { gain: 0.7, wet: 1, vary: 0 }); input.rumble(0.3, 0.7, 200); }
  if (news === 'over') cam.over = true;      // after this frame is finished
}

const file = low ? 'assets/owl-lite.glb' : 'assets/owl.glb';
Hero.load(file, (e) => { $('.bar b').style.width = `${Math.min(100, 100 * e.loaded / (e.total || 8e6))}%`; }).then(async (hero) => {
  const far = RUNS.find((r) => r.levels.includes(q.get('level'))), first = { crypt: 'crypt', yard: 'yard', ghost: 'yard', cathedral: 'hall' }[q.get('level')]; if (first) enterLevel(first); hero.revive(q.get('level') === 'ghost' ? [4, -43] : world.start);
  scene.add(hero.root, ...hero.lights, ghost.group); fx.targets.push(ghost.target); ghost.group.visible = true;
  const lit = world.level === 'gallery' && !far ? Guards.hang(world, world.spawns.gallery) : []; for (const s of lit) { s.seal(true); scene.add(s.group); } hung = lit;
  lessons = new Tutorial($('#lesson'), { hero, fx, world, scene, scenes, cam });
  showHints(input.device);
  // ?menu=0 goes straight in, and so does a new game
  let again = false; try { again = !!sessionStorage.getItem('begin'); sessionStorage.removeItem('begin'); } catch { /* storage blocked */ }
  if (again || (q.get('menu') ?? (q.has('debug') ? '0' : '1')) === '0') begun = true; else mainMenu(hero);
  step(hero, 1 / 60);
  await warm.ready(scene); composer.render(); ghost.group.visible = ghost.state !== 'glass' && ghost.state !== 'gone';
  const debug = q.has('debug');
  // the enemies arrive after the hero, so the first screen is not held up
  roster = fx.targets; const enter = (e) => join(e, hero);
  if (far) await travel(hero, far, q.get('level'));
  const boss = far ? null : Gargoyle.load(low ? 'assets/gargoyle-lite.glb' : 'assets/gargoyle.glb', world.stone, world);
  const small = far ? null : Guards.fetch().then(async (models) => {
    for (const k of FIRST.slice(FIRST.indexOf(world.level))) {
      const c = new Guards(world, models, world.spawns[k], world.starts[k], k === 'gallery' ? [...lit] : []); c.seal(k !== world.level); for (const e of c.list) await enter(e); c.show(k === world.level); crews[k] = c; if (k === world.level) guards = c;
      if (k === 'crypt') await StoneLion.load(low ? 'assets/lion-great-lite.glb' : 'assets/lion-great.glb', world.stone, world).then(async (l) => { await enter(l); l.group.visible = world.level === 'crypt'; halves.crypt = l; }).catch((e) => { console.error('The stone lion did not load.', e); halves.crypt = null; });
    }
    if (q.get('level') === 'ghost') crews.yard.clear();
  }).catch((e) => { console.error('The small enemies did not load.', e); if (!guards) enterLevel('hall'), hero.revive(world.start); });
  const ready = far ? null : small.then(() => boss).then(async (g) => { g.seal(!!crews.hall); await enter(g); g.group.visible = world.level === 'hall' || (world.level === 'yard' && world.doors.want > 0); foe = g; const r = new Reserve(world); for (const e of r.list) await enter(e); reserve = r; }).catch((e) => console.error('The gargoyle did not load.', e));
  if (debug) window.game = { ready, menu, lessons, audio, scenes, kills, get foe() { return foe; }, get guards() { return guards; }, get reserve() { return reserve; }, ghost, halves, crews, enterLevel, travel: (r) => travel(hero, r), onward: () => onward(hero), fx, hero, cam, camera, input, world, renderer, scene, THREE, step: (dt) => step(hero, dt), draw: () => composer.render() };
  if (!debug) renderer.setAnimationLoop((now) => {
    const raw = (now - last) / 1000; last = now;
    step(hero, Math.min(raw, 1 / 20)); if (moving) return;
    if (frozen() && ++held % 15) return;      // nothing moves: the picture only needs to be there after a resize
    composer.render(); if (frozen()) return;
    // trade resolution for smoothness on slower GPUs
    slowFrames = raw > 1 / 42 && raw < 0.5 ? slowFrames + 1 : Math.max(0, slowFrames - 0.5);
    if (slowFrames > 45 && ease > 0.6) { ease = Math.max(0.6, ease * 0.82); slowFrames = 0; resize(); }
  });
  $('#load').classList.add('done');
  document.body.dataset.ready = '1';
}).catch((e) => { console.error(e); fail('The hero model did not load. Check the connection and refresh the page.'); });

// the previous game on this site installed an offline worker; retire it
navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
