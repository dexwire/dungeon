import * as THREE from 'three';
import { Gargoyle } from '../gargoyle.js';
import { KINDS } from '../effects.js';
import { v3, rnd } from '../masonry.js';
import { vellum, script, initial } from './kit.js';
import { VAULT } from './rooms.js';

/**
 * The Illuminated Dragon: a drawing in gold leaf on the right-hand page of the great manuscript, that slides off it and flies. He has no thickness at all.
 * His body is a ribbon laid along the way his head has gone, so he leaves the page the way a thread leaves a cloth, and goes back in the same way.
 * Loose pages hang on him as armour. Fire burns them away one by one; without them he comes down, and is open to every blow until he has gone back into the book for new ones.
 */
const { clamp, lerp, smoothstep } = THREE.MathUtils;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), rand = (a = 1) => (Math.random() * 2 - 1) * a, TAU = 6.28318;
export const DRAGON = {
  boss: true, kind: 'dragon', hp: 95, scale: 2.1, size: 1.35, end: 2.6, dust: 1.6, fx: 'gilt', ail: 'burn', pages: 5, again: 3, sheet: 6.5, hide: 0.35, bare: 6.5,      // sheet: how much fire each page takes. hide: the share of a blow that gets through them. bare: seconds he lies on the floor
  spit: { damage: 11, radius: 1.3, speed: 13, count: 3 }, swoop: { damage: 17, speed: 25, wide: 1.5, high: 2.7, warn: 1.0 }, seal: { damage: 15, radius: 2.3, high: 3.4, warn: 1.15, count: 5 }, rise: { damage: 18, radius: 2.2, high: 5.5, speed: 7.2, time: 3.4, warn: 0.7 },
};
const N = 56, LONG = 12.6, HALF = 1.12, D = VAULT.den, M = VAULT.book, C = v3(D.x, 0, D.z), UP = v3(0, 1, 0);      // cross-sections along his body, its length, and half the height of the strip it is drawn on

// ---------------------------------------------------------------- the drawing
const GOLD = '#d8961f', LIGHT = '#f6cf62', SHADE = '#8a4f10', LINE = '#1d0d04', LAPIS = '#1d3f9a', SKY = '#3f7fd0', RED = '#a8231a', GREEN = '#2d6a3c', CREAM = '#ecd9a4';
const PX = 2048, PY = 1536, AT = { body: [0, 0, 2048, 512], wing: [0, 512, 1024, 1024], head: [1024, 512, 640, 640], jaw: [1024, 1152, 640, 256], leg: [1664, 512, 384, 640], page: [1664, 1152, 384, 384] };
const width = (t) => t < 0.06 ? lerp(0.34, 0.40, t / 0.06) : t < 0.34 ? lerp(0.40, 0.62, smoothstep(t, 0.06, 0.30)) : lerp(0.62, 0.05, Math.pow((t - 0.34) / 0.66, 0.85));      // half his thickness as a share of the strip, from the neck to the tip of the tail
function drawing() {
  const c = document.createElement('canvas'); c.width = PX; c.height = PY; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round';
  const leaf = (y0, y1) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, SHADE); q.addColorStop(0.18, GOLD); q.addColorStop(0.45, LIGHT); q.addColorStop(0.75, GOLD); q.addColorStop(1, SHADE); return q; }, path = (pts, close = true) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); }, curve = (pts, close = true) => { g.beginPath(); if (close) { const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = pts.length, s = m(pts[n - 1], pts[0]); g.moveTo(...s); pts.forEach((p, i) => g.quadraticCurveTo(...p, ...m(p, pts[(i + 1) % n]))); g.closePath(); } else { g.moveTo(...pts[0]); for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(...pts[i], ...(i === pts.length - 2 ? pts[i + 1] : [(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2])); } }, ink = (w = 7, s = LINE) => { g.lineWidth = w; g.strokeStyle = s; g.stroke(); };
  // the body, head to the left
  const Y = 270, H = 256, top = (x) => Y - width(x / PX) * H * 0.92, low = (x) => Y + width(x / PX) * H * 0.78, xs = Array.from({ length: 129 }, (_, i) => i * 16);
  for (let i = 0; i < 46; i++) { const x = 20 + i * 42, w = width(x / PX), h = 50 + 95 * w; path([[x, top(x) + 14], [x + 34 + 30 * w, top(x + 40) - h], [x + 46, top(x + 46) + 14]]); g.fillStyle = [RED, LAPIS][i % 2]; g.fill(); ink(6); path([[x + 14, top(x + 14) + 6], [x + 33 + 24 * w, top(x + 40) - h * 0.7]], false); ink(3, LIGHT); }
  path([...xs.map((x) => [x, top(x)]), ...xs.toReversed().map((x) => [x, low(x)])]); g.fillStyle = leaf(60, 450); g.fill(); g.save(); g.clip();
  for (let j = 0; j < 9; j++) for (let i = 0; i < 74; i++) { const x = i * 29 + (j % 2) * 14, w = width(x / PX), y = lerp(top(x), low(x) - w * 95, (j + 0.5) / 9), r = 8 + 19 * w; g.beginPath(); g.arc(x, y, r, -1.35, 1.35); ink(2.6 + 1.5 * w, 'rgba(60,26,4,.85)'); g.beginPath(); g.arc(x - 3, y, r * 0.6, -0.9, 0.9); ink(2, 'rgba(255,232,150,.55)'); }
  path([...xs.map((x) => [x, low(x) - width(x / PX) * 100]), ...xs.toReversed().map((x) => [x, low(x) + 6])]); g.fillStyle = CREAM; g.fill(); ink(5); for (let i = 0; i < 90; i++) { const x = i * 23; path([[x, low(x) - width(x / PX) * 100], [x + 14, low(x)]], false); ink(3.4, '#8c4a1a'); } g.restore(); path(xs.map((x) => [x, top(x)]), false); ink(9); path(xs.map((x) => [x, low(x)]), false); ink(9);
  curve([[1900, 270], [1950, 170], [2010, 190], [2040, 268], [2010, 350], [1950, 370]]); g.fillStyle = LAPIS; g.fill(); ink(8); curve([[1935, 270], [1965, 215], [2005, 225], [2020, 268], [2005, 315], [1965, 325]]); g.fillStyle = RED; g.fill(); ink(4, LIGHT);
  // a wing: its shoulder at the bottom left, five fingers of gold with skin of lapis between them
  g.save(); g.translate(0, 512); const S = [70, 940], W = [200, 330], tips = [[330, 40], [620, 90], [850, 270], [965, 520], [930, 790]], skin = [S, [60, 640], W, [250, 180], ...tips.flatMap((p, i) => (i < 4 ? [p, [(p[0] + tips[i + 1][0]) / 2 - 85 + 10 * i, (p[1] + tips[i + 1][1]) / 2 + 62 - 34 * i]] : [p])), [560, 830], [330, 985]];
  path(skin); const sk = g.createRadialGradient(...W, 60, ...W, 800); sk.addColorStop(0, SKY); sk.addColorStop(0.35, LAPIS); sk.addColorStop(0.8, '#142a70'); sk.addColorStop(1, RED); g.fillStyle = sk; g.fill(); g.save(); g.clip(); for (let i = 0; i < 90; i++) { const x = 90 + rnd(i, 1) * 880, y = 60 + rnd(i, 2) * 900; g.fillStyle = i % 3 ? 'rgba(246,207,98,.8)' : 'rgba(236,217,164,.75)'; g.beginPath(); g.arc(x, y, 4 + 5 * rnd(i, 3), 0, 7); g.fill(); } for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(...W, 230 + i * 130, -0.8, 1.9); ink(4, 'rgba(246,207,98,.45)'); } g.restore(); path(skin); ink(10);
  for (const p of tips) { const b = [lerp(W[0], p[0], 0.5) + 20, lerp(W[1], p[1], 0.5) - 30]; curve([W, b, p], false); ink(24); ink(15, GOLD); ink(4, LIGHT); } curve([S, [20, 620], W], false); ink(58); ink(46, GOLD); ink(14, LIGHT); g.beginPath(); g.arc(...W, 34, 0, 7); g.fillStyle = GOLD; g.fill(); ink(8); path([[W[0] - 20, W[1] - 20], [130, 235], [W[0] + 14, W[1] - 30]]); g.fillStyle = CREAM; g.fill(); ink(6); g.restore();
  // the head looks right, the neck joins on at the left
  g.save(); g.translate(1024, 512); for (const [a, b, d, col] of [[[60, 300], [10, 160], [120, 230], RED], [[60, 390], [-6, 330], [120, 330], LAPIS], [[80, 460], [10, 480], [150, 400], RED]]) { path([[a[0] + 130, a[1]], b, [d[0] + 90, d[1] + 90]]); g.fillStyle = col; g.fill(); ink(7); }
  for (const [p, w] of [[[[230, 220], [150, 110], [60, 60], [16, 20]], 42], [[[270, 200], [230, 90], [170, 40], [130, 6]], 30]]) { curve(p, false); ink(w + 12); ink(w, CREAM); g.setLineDash([5, 16]); ink(w, '#a4611f'); g.setLineDash([]); }
  curve([[0, 290], [70, 230], [190, 190], [300, 190], [360, 250], [470, 270], [560, 262], [625, 310], [618, 372], [560, 385], [440, 392], [330, 420], [250, 470], [120, 480], [0, 470]]); g.fillStyle = leaf(180, 480); g.fill(); ink(10); for (let i = 0; i < 26; i++) { const x = 30 + (i % 7) * 42, y = 270 + Math.floor(i / 7) * 48; g.beginPath(); g.arc(x, y, 17, -1.3, 1.3); ink(4, 'rgba(60,26,4,.8)'); }
  curve([[270, 262], [330, 215], [400, 262], [340, 292]]); g.fillStyle = '#fff3c4'; g.fill(); ink(8); g.beginPath(); g.ellipse(342, 258, 15, 27, 0, 0, 7); g.fillStyle = '#d01c0c'; g.fill(); ink(5); curve([[250, 232], [320, 190], [420, 236]], false); ink(16); g.beginPath(); g.arc(575, 300, 13, 0, 7); g.fillStyle = LINE; g.fill(); curve([[430, 320], [500, 335], [610, 330]], false); ink(5); for (let i = 0; i < 7; i++) { const x = 600 - i * 40; path([[x - 13, 378], [x, 432 - 3 * i], [x + 13, 378]]); g.fillStyle = '#fbf3da'; g.fill(); ink(5); } curve([[560, 300], [612, 236], [560, 190], [598, 150]], false); ink(12); ink(6, LIGHT); g.restore();
  // the lower jaw, hinged at the left, with a forked tongue
  g.save(); g.translate(1024, 1152); curve([[60, 100], [200, 84], [360, 96], [470, 60], [540, 96], [630, 40]], false); ink(24); ink(14, RED); path([[628, 42], [600, 14]], false); ink(8, RED); for (let i = 0; i < 6; i++) { const x = 490 - i * 44; path([[x - 12, 122], [x, 74], [x + 12, 122]]); g.fillStyle = '#fbf3da'; g.fill(); ink(5); } curve([[0, 60], [90, 100], [280, 116], [470, 108], [545, 130], [520, 180], [380, 190], [180, 200], [0, 170]]); g.fillStyle = leaf(90, 220); g.fill(); ink(10); for (const x of [150, 250, 350]) { curve([[x, 185], [x - 30, 225], [x - 70, 246]], false); ink(12); ink(6, RED); } g.restore();
  // a leg, hanging from the top
  g.save(); g.translate(1664, 512); curve([[90, 10], [270, 20], [290, 150], [230, 270], [250, 400], [215, 520], [130, 520], [120, 400], [70, 250], [60, 110]]); g.fillStyle = leaf(-100, 640); g.fill(); ink(10); for (let i = 0; i < 18; i++) { g.beginPath(); g.arc(110 + (i % 3) * 52, 60 + Math.floor(i / 3) * 74, 20, 0.2, 2.9); ink(4, 'rgba(60,26,4,.8)'); } for (const [x, y] of [[350, 560], [300, 620], [210, 630], [60, 590]]) { curve([[170, 500], [(170 + x) / 2 + 20, 500], [x, y]], false); ink(36); ink(24, GOLD); path([[x - 16, y - 12], [x + (x > 170 ? 26 : -26), y + 14], [x + 14, y - 16]]); g.fillStyle = CREAM; g.fill(); ink(5); } g.restore();
  g.save(); g.translate(1664, 1152); vellum(g, 4, 4, 376, 376, 9); initial(g, 26, 28, 110, 'G', '#7a1d16'); script(g, 150, 34, 206, 110, 24, 5, '#2a1a0c'); script(g, 26, 150, 330, 210, 24, 11, '#2a1a0c'); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const ink = (u) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: u, vertexShader: 'attribute vec2 part; varying vec2 u, k; varying vec3 w; void main(){ u=uv; k=part; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
  // part: 0 for himself, else the number of one of his pages; and how far along his body it is. die runs from the tail to the head
  fragmentShader: /* glsl */`uniform sampler2D map; uniform float time, flash, hurt, die, glow, burnt[6]; varying vec2 u, k; varying vec3 w;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
    void main(){ vec4 t=texture2D(map,u); if(t.a<.5) discard; int id=int(k.x+.5); float gone=die>0.?clamp((die*1.5-(1.-k.y))*2.6,0.,1.05):0.; if(id>0) gone=max(gone,burnt[id]); float q=n(u*90.)*.6+n(u*260.)*.4; if(gone>0.&&q<gone) discard;
      vec3 c=t.rgb, N=normalize(cross(dFdx(w),dFdy(w))), V=normalize(cameraPosition-w); if(dot(N,V)<0.) N=-N; N=normalize(N+.30*(vec3(n(w.xy*7.+w.z*5.),n(w.yz*7.+w.x*5.),n(w.zx*7.))-.5));
      float gold=id>0?0.:smoothstep(.10,.30,c.r-c.b)*smoothstep(.30,.60,c.r); vec3 R=reflect(-V,N); float s=pow(max(0.,dot(R,normalize(vec3(.3,.75,-.6)))),7.)+pow(max(0.,dot(R,normalize(vec3(-.7,.3,.4)))),9.)+.5*pow(.5+.5*sin(R.x*7.+R.y*5.+time*.8),10.);
      vec3 o=c*(vec3(.46,.38,.30)+vec3(.62,.44,.26)*max(0.,N.y*.5+.5))*(1.+flash*.7); o+=gold*vec3(1.35,.80,.24)*(s*.55+.05+glow*.32); o+=hurt*(c+.12)*vec3(1.3,1.,.7);
      float edge=gone>0.?1.-smoothstep(0.,.13,q-gone):0.; o=mix(o,vec3(.02,.01,.005),gone>0.?(1.-smoothstep(.1,.26,q-gone))*.85:0.); o+=edge*vec3(3.2,1.05,.15); gl_FragColor=vec4(o,1.); }` });
/** Marks on the floor: 0 a lane of light, 1 a letter in a ring. k runs to 1 as the blow lands. */
const mark = (map) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, map: { value: map }, lane: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'varying vec2 q; uniform float k, lane; uniform sampler2D map; void main(){ vec3 c; if(lane>.5){ float e=smoothstep(.80,.92,abs(q.x))*smoothstep(1.,.96,abs(q.x))+.22*step(abs(q.x),.9)+.5*smoothstep(.10,0.,abs(fract(q.y*6.-k*5.+abs(q.x)*.5)-.5))*step(abs(q.x),.85); c=vec3(1.9,.95,.18)*e*(1.-pow(abs(q.y),8.)); } else { float l=length(q); if(l>1.) discard; float e=smoothstep(.90,.94,l)*smoothstep(1.,.97,l)+.6*smoothstep(.05,0.,abs(l-(1.-k)))+.10; vec4 t=texture2D(map,q*.78*vec2(1.,1.)*.5+.5); c=vec3(1.9,1.05,.22)*(e+t.r*.95*step(max(abs(q.x),abs(q.y)),.78)); } gl_FragColor=vec4(c*(.25+.75*k),1.); }' });
const glyph = (l) => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.font = '700 118px "Times New Roman", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, 64, 70); return new THREE.CanvasTexture(c); };

// ---------------------------------------------------------------- where he is drawn on the page: a curve from his head to his tail
const PAGE = (() => {
  const a = Math.PI - M.turn, F = new THREE.Matrix4().makeRotationY(a).setPosition(0, 0, M.z), n = v3(Math.sin(a), 0, Math.cos(a)), curve = new THREE.CatmullRomCurve3([[0.17, 0.72], [0.30, 0.80], [0.50, 0.845], [0.69, 0.78], [0.755, 0.655], [0.66, 0.545], [0.46, 0.505], [0.295, 0.43], [0.285, 0.315], [0.42, 0.245], [0.62, 0.245], [0.75, 0.315], [0.72, 0.42], [0.60, 0.43]].map(([u, v]) => v3(u * M.w, v * M.h, 0))), all = curve.getLength(), P = [];
  for (let i = 0; i <= 120; i++) { const s = i / 120, p = curve.getPointAt(s), t = curve.getTangentAt(s).negate(); P.push({ s: s * LONG, p: v3(p.x, M.y + p.y, 0).applyMatrix4(F).addScaledVector(n, 0.05), u: v3(t.y, -t.x, 0).multiplyScalar(-1).transformDirection(F) }); } return { list: P, n, long: all };
})();

export class Dragon {
  kind = 'dragon'; intro = false; risen = false; roared = false; landed = false;
  constructor(world) {
    this.world = world; this.c = { ...DRAGON, home: [-M.w / 2, M.z] }; this.group = new THREE.Group(); this.group.name = 'dragon'; this.t = 0; this.shots = []; this.v = Array.from({ length: 12 }, () => v3(0, 0, 0)); this._v = this.v.slice(0, 5); this.dur = { Fly: 1.1 }; this.clock = { Fly: 0 }; this.speed = 0; this.homeYaw = Math.PI; this.heading = Math.PI;
    this.mouth = new THREE.Object3D(); this.mouth.matrixAutoUpdate = false; this.bones = { mouth_socket: this.mouth }; this.head = v3(0, 0, 0); this.dir = v3(0, 0, 0); this.up = v3(0, 1, 0); this.goal = v3(0, 0, 0);
    this.target = { foe: true, boss: true, pos: v3(0, 0, 0), size: this.c.size, hp: this.c.hp, dead: 1e9, awake: false, onHurt: (d, k) => this.hurt(d, k), onStun: (s) => this.stun(s) };
    this.nodes = Array.from({ length: N }, () => ({ p: v3(0, 0, 0), t: v3(0, 0, 1), u: v3(0, 1, 0), n: v3(1, 0, 0) })); this._build(); this._marks(); this.reset(); this._lay();
  }

  // ---------------------------------------------------------------- what the game asks of him
  get position() { return this.head; }
  get awake() { return !['statue', 'dead', 'gone'].includes(this.state); }
  get entering() { return this.intro; }
  get beaten() { return this.state === 'gone'; }
  get fierce() { return this.target.hp < this.c.hp / 2; }
  get K() { return KINDS.gilt; }
  get aloftNow() { return this.awake; }
  _go(s) { this.state = s; this.st = 0; this.done = false; this.n = 0; }

  rise() { if (this.state !== 'statue') return; this.intro = !this.risen; this.risen = true; this.shown = 0; this.waits = this.intro ? 1.5 : 0.4; this._go('peel'); }
  skip() { if (!this.intro) return; this.intro = false; this.waits = 0; this.target.dead = 0; }
  /** After the owl falls he is back on his page, whole. */
  retry() { if (!this.risen || this.beaten || this.state === 'dead') return; this.reset(); this._lay(); }
  clear() { this.risen = true; this.reset(); this.target.dead = 1e9; this.group.visible = false; this._go('gone'); }
  reset() {
    this.intro = false; this.group.visible = true; this.target.hp = this.c.hp; this.target.dead = 1e9; this.target.awake = false; this.pages = this.c.pages; this.sheet = this.c.sheet; for (let i = 0; i < 6; i++) this.u.burnt.value[i] = 0; this.u.die.value = this.u.hurt.value = this.u.glow.value = 0; this.shots.length = 0; for (const m of [...this.seals, this.lane]) m.visible = false; this.falls = 0; this.jaw = 0; this.beat = 0; this.last = ''; this.side = Math.random() < 0.5 ? -1 : 1; this._ink(); this._go('statue');
  }
  /** Drawn on the page: the trail he follows is the curve of the drawing. */
  _ink() { this.trail = PAGE.list.map(({ s, p, u }) => ({ s: -s, p: p.clone(), u: u.clone() })); this.far = 0; this.head.copy(this.trail[0].p); this.up.copy(this.trail[0].u); this.dir.subVectors(this.trail[0].p, this.trail[2].p).normalize(); this.flat = 1; this.floor = 0; this.drop = 0; this.speed = 0; this.page = 1; }

  /** Fire burns a page; everything else is mostly stopped by them. */
  hurt(d, kind) {
    if (!d || this.target.dead > 0 || !this.awake) return; const T = this.target, fire = kind === 'fire' || kind === 'burn' ? 1 : kind === 'both' ? 0.7 : 0; this.u.hurt.value = Math.max(this.u.hurt.value, kind === 'burn' ? 0.25 : 1);
    if (this.pages > 0) { this.sheet -= d * fire; if (this.sheet <= 0) { this.pages--; this.sheet = this.c.sheet; this.lost = this.pages + 1; if (!this.pages && this.state !== 'home') this._down(this.c.bare); } d *= this.c.hide; }
    T.hp -= d; if (T.hp <= 0) { T.hp = 0; T.dead = 1e9; T.awake = false; this.vy = 0; this.lane.visible = false; for (const s of this.seals) s.visible = false; this._go('dead'); }
  }
  _down(time) { this.lie = time; this.vy = 0; this.lane.visible = false; this._go('bare'); }
  stun(s) { if (!this.awake || this.entering || this.target.dead > 0 || ['peel', 'home', 'bare'].includes(this.state)) return false; this._down(s + 1); return true; }

  // ---------------------------------------------------------------- his mind
  /** Turns towards a point and flies on. */
  _steer(dt, goal, speed, turn) {
    this.speed = damp(this.speed, speed, 3, dt); const d = this.v[5].subVectors(goal, this.head); if (d.lengthSq() > 1e-3) { d.normalize(); if (d.dot(this.dir) < -0.95) d.x += 0.4; this.dir.lerp(d, 1 - Math.exp(-turn * dt)).normalize(); }
    this.head.addScaledVector(this.dir, this.speed * dt); const p = this.head, x = p.x - C.x, z = p.z - C.z, l = Math.hypot(x, z), most = D.r - 3; if (this.page < 0.5 && l > most) { p.x = C.x + x / l * most; p.z = C.z + z / l * most; } if (this.page < 0.5 && !this.floor) p.y = Math.max(p.y, 1.0);
  }
  _round(a, r, y) { return this.goal.set(C.x + Math.sin(a) * r, y, C.z + Math.cos(a) * r); }

  update(dt, hero, fx, solids, camera) {
    this.t += dt; this.st += dt; if (this.intro) this.shown += dt; const U = this.u, s = this.state; U.time.value = this.t; U.hurt.value = Math.max(0, U.hurt.value - 5 * dt); U.glow.value = damp(U.glow.value, 0, 2, dt); if (s === 'gone') return; const h = hero.position, alive = !hero.down;
    for (let i = 1; i <= 5; i++) { const b = U.burnt.value; if (i > this.pages && b[i] < 1.1) { if (b[i] === 0) fx.kick = Math.max(fx.kick, 0.3); b[i] = Math.min(1.1, b[i] + dt * 1.1); this._embers(fx, i, 4); } else if (i <= this.pages && b[i] > 0) b[i] = Math.max(0, b[i] - dt * 1.5); }
    if (dt > 0) this._think(dt, { hero, fx, h, alive }); this.target.awake = this.awake && !this.entering && this.state !== 'peel'; this._body(dt); this._shape(); this._seals(dt, hero, fx); Gargoyle.prototype._shots.call(this, dt, hero, fx, solids);
    this.heading = Math.atan2(this.dir.x, this.dir.z); this.flap = this.clock.Fly;
  }

  _think(dt, { hero, fx, h, alive }) {
    const s = this.state, c = this.c, st = this.st, quick = this.fierce ? 1.3 : 1, talk = (k) => { this.jaw = damp(this.jaw, k, 10, dt); }; let flap = 1;
    if (s === 'statue') { this.jaw = 0.05; this.u.glow.value = 0.15 + 0.15 * Math.sin(this.t * 1.6); return; }
    if (s === 'peel') {                                                 // out of the page, head first, up and round the dome
      this.floor = this.drop = 0; if (st < this.waits) { this.u.glow.value = 1.3 * smoothstep(st, 0, this.waits); this.jaw = 0.4 * smoothstep(st, 0, this.waits); if (Math.random() < 0.5) this._glitter(fx, this.head, 2); return; }
      const t = st - this.waits; if (!this.done) { this.done = true; this.speed = 2; fx.kick = Math.max(fx.kick, 0.5); if (!this.intro) this.target.dead = 0; } this.flat = 1 - smoothstep(t, 0.2, 2.2); this.page = 1 - smoothstep(t, 0, 0.8); this._glitter(fx, this.head, 2); talk(t > 2.2 && t < 3.6 ? 1 : 0.2);
      if (t < 1.1) this._steer(dt, this.goal.copy(PAGE.list[0].p).addScaledVector(PAGE.n, 9).setY(7.5), 7.5, 2.2); else { const a = Math.atan2(this.head.x - C.x, this.head.z - C.z) + 0.8 * this.side; this._steer(dt, this._round(a, 8.5, 6.5 + Math.sin(t)), 8.5, 2.4); }
      if (t > 2.4 && this.n < 1) { this.n = 1; this.roared = true; this.u.glow.value = 1.6; fx.kick = Math.max(fx.kick, 1.1); fx.cries.add(this.head.clone(), this.v[6].copy(h).setY(h.y + 1).sub(this.head).normalize(), 0.5, 16, 16, [1.2, 0.8, 0.25]); } if (t > (this.intro ? 4.4 : 1.8)) { this.intro = false; this.target.dead = 0; this._fly(0.6); }
    } else if (s === 'fly') {
      this.flat = damp(this.flat, 0, 3, dt); this.floor = damp(this.floor, 0, 4, dt); if (this.floor < 0.02) this.floor = 0; this.page = 0; this.think -= dt * quick; talk(0.12); const a = Math.atan2(this.head.x - C.x, this.head.z - C.z) + 0.75 * this.side; this._steer(dt, this._round(a, 10 + 2.5 * Math.sin(this.t * 0.6), 4.6 + 1.5 * Math.sin(this.t * 0.9)), 7.5, 2.4);
      if (alive && this.think < 0) { const all = ['swoop', 'spit', 'seals', 'under'].filter((k) => k !== this.last), k = all[Math.floor(Math.random() * all.length)]; this.last = k; this.again = this.fierce && k === 'swoop' ? 1 : 0; this._go(k); }
    } else if (s === 'swoop') {                                          // lines himself up, marks his lane on the floor, and comes down it
      if (this.n === 0) {                                                // away to the wall first, across from the owl
        if (st - dt <= 0 || !this.from) { const a = Math.atan2(this.head.x - C.x, this.head.z - C.z); this.from = this._round(a + 0.5 * this.side, 14.5, 4.2).clone(); } this._steer(dt, this.from, 12, 5); if (this.head.distanceTo(this.from) < 1.6 || st > 2.2) { this.n = 1; this.st = 0; this.run = null; this.windup = this.head.clone(); }
      } else if (this.n === 1) {
        const w = c.swoop.warn / quick; if (!this.run) { const a = this.v[6].copy(h).sub(this.head).setY(0).normalize(), l = 2 * (D.r - 2.5); this.run = { a: this.head.clone().setY(1.25), d: a.clone(), l }; } const r = this.run; if (st < w * 0.55) { r.d.lerp(this.v[6].copy(h).sub(r.a).setY(0).normalize(), 1 - Math.exp(-7 * dt)).normalize(); }
        const q = this.lane; q.visible = true; q.material.uniforms.k.value = smoothstep(st, 0, w); q.position.set(r.a.x + r.d.x * r.l / 2, 0.06, r.a.z + r.d.z * r.l / 2); q.rotation.y = Math.atan2(r.d.x, r.d.z); q.scale.set(c.swoop.wide, 1, r.l / 2); this.u.glow.value = 1.2 * smoothstep(st, 0, w); talk(0.8); flap = 2;
        this._steer(dt, this.goal.copy(r.a).addScaledVector(r.d, -1).setY(3.6 + Math.sin(this.t * 6) * 0.6).addScaledVector(this.v[6].set(r.d.z, 0, -r.d.x), Math.sin(this.t * 4) * 1.5), 3.2, 6); if (st > w) { this.n = 2; this.st = 0; this.bit = false; this.go = 0; this.landed = false; }
      } else {
        const r = this.run; this.go += this.speed * dt; talk(1); flap = 0.4; this._steer(dt, this.goal.copy(r.a).addScaledVector(r.d, this.go + 5).setY(this.go > r.l - 8 ? 5 : 1.2), c.swoop.speed, 9); this.speed = Math.min(c.swoop.speed, this.speed + 60 * dt); this.lane.material.uniforms.k.value = Math.max(0, 1 - st * 2); this._glitter(fx, this.head, 3);
        if (!this.bit) for (let i = 0; i < 22; i += 3) { const p = this.nodes[i].p; if (Math.hypot(h.x - p.x, h.z - p.z) < c.swoop.wide * 0.85 && h.y < c.swoop.high && p.y < 3 && this._strike(hero, fx, c.swoop.damage, () => true, this.v[7].copy(p).addScaledVector(r.d, -2), 'bleed')) { this.bit = true; break; } }
        const out = Math.hypot(this.head.x - C.x, this.head.z - C.z) > D.r - 4.2 && st > 0.35; if (out || this.go > r.l - 4) { this.lane.visible = false; this.from = null; if (this.again > 0) { this.again--; this.state = 'swoop'; this.n = 0; this.st = 0; } else this._fly(1.6); }
      }
    } else if (s === 'spit') {                                           // rears up in front of the owl
      const n = this.fierce ? 5 : 3, each = 0.42 / quick; this._steer(dt, this.goal.copy(h).sub(C).setY(0).normalize().multiplyScalar(-6).add(C).setY(5.2 + Math.sin(this.t * 3) * 0.8).addScaledVector(this.v[6].set(Math.cos(this.t * 2.2), 0, Math.sin(this.t * 2.2)), 2.4), 5, 3); flap = 1.6; this.face = this.v[8].copy(h).setY(h.y + 1).sub(this.head).normalize(); const t0 = 1.0; if (st < t0) { fx.charge('gilt', this.at('mouth_socket', this.v[9]).clone(), st / t0, 0.32); this.u.glow.value = Math.max(this.u.glow.value, st); }
      talk(st < t0 ? 0.6 : 1); if (alive && st > t0 + this.n * each && this.n < n) { this.n++; this._spit(hero); fx.kick = Math.max(fx.kick, 0.25); } if (st > t0 + n * each + 0.5) this._fly(1.4);
    } else if (s === 'seals') {                                          // letters of gold, written on the floor where the owl stands or is about to
      const n = c.seal.count + (this.fierce ? 3 : 0), a = this.t * 0.9 * this.side; this._steer(dt, this._round(a, 5, 8 + Math.sin(this.t * 2)), 8, 3); talk(0.5 + 0.5 * Math.sin(this.t * 9)); this.u.glow.value = Math.max(this.u.glow.value, 0.7);
      if (this.n < n && st > 0.5 + this.n * 0.38 / quick) { const lead = 0.75, q = this.n % 3 === 2 ? 3 : 0, x = h.x + Math.sin(hero.heading) * hero.speed * lead + rand(q), z = h.z + Math.cos(hero.heading) * hero.speed * lead + rand(q); this._seal(x, z); this.n++; } if (st > 0.5 + n * 0.38 / quick + 1.2) this._fly(1.2);
    } else if (s === 'under') {                                          // down onto the floor, where he is a drawing again, and up beneath the owl
      const near = Math.hypot(h.x - this.head.x, h.z - this.head.z);
      if (this.n === 0) { this._steer(dt, this.goal.set(this.head.x + this.dir.x * 4, 0, this.head.z + this.dir.z * 4), 11, 5); talk(0); const r = Math.hypot(this.head.x - C.x, this.head.z - C.z); if (r > D.r - 6) this._steer(dt * 0.5, C, 9, 6); if (this.head.y < 1.6) { this.n = 1; this.st = 0; this.landed = true; fx.kick = Math.max(fx.kick, 0.6); this._glitter(fx, this.head, 40); } }
      else if (this.n === 1) { this.floor = damp(this.floor, 1, 9, dt); this.flat = damp(this.flat, 1, 6, dt); flap = 0; this.goal.copy(h).setY(0.07).addScaledVector(this.v[6].set(Math.cos(this.t * 5), 0, Math.sin(this.t * 5)), 0.8); this.dir.y = 0; this._steer(dt, this.goal, c.rise.speed * quick, 4.5); this.head.y = damp(this.head.y, 0.07, 10, dt); this.u.glow.value = Math.max(this.u.glow.value, 0.5); if ((near < 0.9 && st > 0.9) || st > c.rise.time || !alive) { this.n = 2; this.st = 0; this.spot = this.head.clone(); const m = this.seals[0]; m.t = 0; } }
      else if (this.n === 2) { flap = 0; const m = this.seals[0], w = c.rise.warn; m.visible = true; m.held = true; m.position.set(this.spot.x, 0.09, this.spot.z); m.scale.setScalar(c.rise.radius); m.material.uniforms.k.value = Math.min(1, st / w); this.goal.copy(this.spot).addScaledVector(this.v[6].set(Math.cos(this.t * 9), 0, Math.sin(this.t * 9)), 1.0).setY(0.07); this.dir.y = 0; this._steer(dt, this.goal, 6, 12); this.head.y = 0.07; this.u.glow.value = 1.4; if (st > w) { m.visible = m.held = false; this.n = 3; this.st = 0; this.head.copy(this.spot); this.dir.set(rand(0.2), 1, rand(0.2)).normalize(); this.speed = 17; this.bit = false; fx.kick = Math.max(fx.kick, 0.9); this.landed = true; fx.explode('gilt', this.spot.clone().setY(0.3), 2.2, true, 0); this._glitter(fx, this.spot, 60); } }
      else { this.floor = damp(this.floor, 0, 5, dt); this.flat = damp(this.flat, 0.2, 4, dt); talk(1); this._steer(dt, this.goal.set(this.spot.x, 12, this.spot.z), 15, 2); if (!this.bit && st < 0.35 && Math.hypot(h.x - this.spot.x, h.z - this.spot.z) < c.rise.radius && h.y < c.rise.high) this.bit = this._strike(hero, fx, c.rise.damage, () => true, this.spot); if (this.head.y > 8 || st > 0.8) this._fly(1.8); }
    } else if (s === 'bare') {                                           // without his pages he is only paper
      this.vy -= 13 * dt; const p = this.head; this.speed = damp(this.speed, 0.25, 1.5, dt); p.addScaledVector(this.v[6].copy(this.dir).setY(0), this.speed * dt); const r = Math.hypot(p.x - C.x, p.z - C.z); if (r > D.r - 4) p.addScaledVector(this.v[6].copy(C).sub(p).setY(0).normalize(), (r - D.r + 4)); p.y = Math.max(0.35, p.y + this.vy * dt); if (p.y <= 0.36 && !this.done) { this.done = true; this.landed = true; fx.kick = Math.max(fx.kick, 0.9); this._glitter(fx, p, 50); }
      this.drop = damp(this.drop, 1, 3.2, dt); this.flat = damp(this.flat, 0.7, 3, dt); this.dir.y *= Math.exp(-4 * dt); this.floor = 0; flap = 0.15; talk(0.3 + 0.3 * Math.sin(this.t * 5)); this.u.hurt.value = Math.max(this.u.hurt.value, 0.12 + 0.12 * Math.sin(this.t * 14)); if (st > this.lie) { if (this.pages > 0) this._fly(0.8); else { this.falls++; this._go('home'); } }
    } else if (s === 'home') {                                           // back into the book for new ones
      this.drop = damp(this.drop, 0, 3, dt); this.floor = 0; const L = PAGE.list, e = L.at(-1), pre = this.v[9].copy(e.p).addScaledVector(PAGE.n, 3.0); talk(0.1); flap = 1.5;
      if (this.n === 0) { this._steer(dt, pre.setY(Math.max(e.p.y, 3)), 13, 4.5); if (this.head.distanceTo(pre) < 1.6 || st > 5) { this.n = 1; this.st = 0; this.along = 0; this.page = 1; } }
      else { this.flat = damp(this.flat, 1, 5, dt); this.along = Math.min(LONG, this.along + 15 * dt); const i = clamp(120 - this.along / LONG * 120, 0, 120), a = L[Math.floor(i)], w = this.v[9].copy(a.p); if (this.along < 2) w.lerp(this.head, 0.5); this.dir.lerp(this.v[10].subVectors(w, this.head).normalize(), 0.5).normalize(); this.head.copy(w); this.put = a.u; this.u.glow.value = 0.8; if (this.along >= LONG) { this.put = null; this._ink(); this.pages = c.again; this.sheet = c.sheet; this.waits = 1.3; this.intro = false; this._go('peel'); } }
    } else if (s === 'dead') {                                           // he burns from the tail up, still going the way he was
      this.u.die.value = Math.max(0.001, st / c.end); this.vy -= (this.head.y > 1 ? 4 : 0) * dt; this.speed *= Math.exp(-0.5 * dt); this.floor = damp(this.floor, 0, 5, dt); this.page = 0; talk(1); flap = 0.4; this.dir.y = damp(this.dir.y, 0, 1, dt); this.head.addScaledVector(this.dir, this.speed * dt); this.head.y = Math.max(0.5, this.head.y + this.vy * dt); const x = this.head.x - C.x, z = this.head.z - C.z, l = Math.hypot(x, z); if (l > D.r - 2.5) { this.head.x = C.x + x / l * (D.r - 2.5); this.head.z = C.z + z / l * (D.r - 2.5); } this.drop = damp(this.drop, 0.5, 0.8, dt);
      this._embers(fx, 0, 14); if (st > c.end) { fx.kick = Math.max(fx.kick, 1); this._ash(fx); this.group.visible = false; this._go('gone'); }
    }
    this.flapping = damp(this.flapping ?? 1, flap, 6, dt); this.clock.Fly += dt * (0.25 + 0.85 * this.flapping);
  }
  _fly(wait) { this.think = wait + Math.random() * 0.8; this.from = null; if (Math.random() < 0.4) this.side *= -1; this._go('fly'); }
  /** A letter that bursts a moment later. */
  _seal(x, z) { const m = this.seals.find((q) => !q.visible); if (!m) return; const l = Math.hypot(x - C.x, z - C.z), k = Math.min(1, (D.r - 2) / Math.max(l, 1e-3)); m.visible = true; m.held = false; m.t = 0; m.scale.setScalar(this.c.seal.radius); m.position.set(C.x + (x - C.x) * k, 0.07 + 0.004 * this.seals.indexOf(m), C.z + (z - C.z) * k); }
  _seals(dt, hero, fx) { const c = this.c.seal, h = hero.position; for (const m of this.seals) if (m.visible && !m.held) { m.t += dt; m.material.uniforms.k.value = Math.min(1, m.t / c.warn); if (m.t > c.warn) { m.visible = false; const p = m.position.clone().setY(0.3); fx.explode('gilt', p, c.radius * 0.9, true, 0); for (let i = 0; i < 40 * fx.rich; i++) { const a = Math.random() * TAU, r = Math.random() * c.radius; fx.sparks.add(p.x + Math.cos(a) * r, 0.1, p.z + Math.sin(a) * r, rand(0.6), 5 + Math.random() * 6, rand(0.6), 0.4 + Math.random() * 0.4, 0.09, this.K.hot, this.K.cool, { rise: -9 }); } this._strike(hero, fx, c.damage, () => Math.hypot(h.x - p.x, h.z - p.z) < c.radius && h.y < c.high, p, 'burn'); } } }

  _glitter(fx, p, n) { for (let i = 0; i < n * fx.rich; i++) { const k = n > 10 ? 5 : 1; fx.sparks.add(p.x + rand(0.5), p.y + rand(0.5), p.z + rand(0.5), rand(k), rand(k) * 0.6 + 0.4, rand(k), 0.6 + Math.random() * 0.8, 0.045, this.K.hot, this.K.cool, { drag: 1.5, rise: -1.2 }); } }
  /** Burning paper: from one of his pages, or with 0 from where the fire has got to along his body. */
  _embers(fx, i, n) { const F = [1.75, 0.66, 0.10], d = [0.5, 0.05, 0.01], at = i ? this.v[11].copy(this.nodes[this._seat(i)].p) : this.v[11].copy(this.nodes[clamp(Math.round((1 - this.u.die.value * 1.3) * N), 0, N - 1)].p); for (let j = 0; j < n * fx.rich; j++) fx.sparks.add(at.x + rand(0.8), at.y + rand(0.7), at.z + rand(0.8), rand(1), 0.6 + Math.random() * 1.6, rand(1), 0.6 + Math.random() * 0.8, Math.random() < 0.4 ? 0.22 : 0.06, F, d, { rise: 1.6, drag: 1 }); }
  _ash(fx) { const v = this.v[6].copy(this.dir).multiplyScalar(this.speed), at = this.nodes.filter((_, i) => i % 5 === 0 && i < 34).map((n) => n.p.clone()); fx.puffs.burst(at, [[0.16, 0.13, 0.11], [0.09, 0.07, 0.06], [0.34, 0.22, 0.08]], 1.5, fx.rich, v); this._glitter(fx, this.head, 110); }

  // ---------------------------------------------------------------- his body
  _lay() { this._body(0); this._shape(); }
  /** Lays the trail behind his head, and the body along it. */
  _body(dt) {
    const T = this.trail, h = this.head, w = this.v[0], u = this.up;
    if (dt > 0) {      // which way the drawing stands: upright in the air, flat on the floor, and as it was drawn on a page
      if (this.put) u.lerp(this.put, 0.35); else if (this.state !== 'statue' && !(this.state === 'peel' && this.st < this.waits)) { const k = 1 - Math.exp(-(this.page > 0.5 ? 1.2 : 5) * dt), side = w.crossVectors(this.dir, UP); if (side.lengthSq() < 0.02) side.set(1, 0, 0); side.normalize(); const a = this.floor * Math.PI / 2 + 0.35 * Math.sin(this.t * 0.8) * (1 - this.floor); const want = this.v[1].crossVectors(side, this.dir).normalize().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)); u.lerp(want, k); } u.addScaledVector(this.dir, -u.dot(this.dir)).normalize();
      const d = h.distanceTo(T[0].p); if (d > 0.10) { this.far += d; T.unshift({ s: this.far, p: h.clone(), u: u.clone() }); while (T.length > 60 && T.at(-2).s < this.far - LONG - 1) T.pop(); if (T.length > 700) T.length = 700; }
    }
    const lead = h.distanceTo(T[0].p), live = this.state === 'statue' ? 0 : 1 - this.page, wave = live * (1 - this.floor * 0.4) * (1 - 0.7 * this.drop); let j = 0;
    for (let i = 0; i < N; i++) {
      const n = this.nodes[i], back = i / (N - 1) * LONG, s = this.far + lead - back; if (s >= T[0].s) { const k = lead > 1e-4 ? (s - T[0].s) / lead : 0; n.p.lerpVectors(T[0].p, h, k); n.u.lerpVectors(T[0].u, u, k); } else { while (j < T.length - 2 && T[j + 1].s > s) j++; const a = T[j], b = T[j + 1], k = clamp((a.s - s) / Math.max(1e-5, a.s - b.s), 0, 1); n.p.lerpVectors(a.p, b.p, k); n.u.lerpVectors(a.u, b.u, k); }
      const f = i / N, amp = 0.42 * wave * smoothstep(f, 0.02, 0.3); n.p.addScaledVector(n.u, amp * Math.sin(back * 1.05 - this.t * 4.2)); if (this.drop > 0.01) { const k = smoothstep(this.drop, 0.1 + 0.35 * f, 0.55 + 0.4 * f), low = 0.22 + 0.24 * (1 + Math.sin(back * 1.7 + this.t * 0.9)) * (1 - 0.4 * f); n.p.y = lerp(n.p.y, Math.min(n.p.y, low), k); n.lay = k; } else n.lay = 0;
    }
    for (let i = 0; i < N; i++) { const n = this.nodes[i], a = this.nodes[Math.max(0, i - 1)].p, b = this.nodes[Math.min(N - 1, i + 1)].p; n.t.subVectors(a, b); if (n.t.lengthSq() < 1e-8) n.t.copy(this.dir); n.t.normalize(); if (n.lay) { w.set(n.t.z, 0.35 + 0.3 * Math.sin(i * 0.5 + this.t), -n.t.x).normalize(); n.u.lerp(w, n.lay * 0.85); } n.u.addScaledVector(n.t, -n.u.dot(n.t)).normalize(); n.n.crossVectors(n.t, n.u); }
    const c = this.nodes[13]; this.target.pos.copy(this.state === 'bare' ? this.nodes[6].p : c.p); this.target.pos.y = Math.max(0.6, this.target.pos.y);
  }
  _seat(i) { return [0, 40, 33, 26, 19, 9][i]; }                         // where along him each page hangs; the last to burn is nearest his head

  _build() {
    const uv = [], part = [], idx = []; let n = 0; const map = ([x, y, w, h], a, b) => uv.push((x + 2 + a * (w - 4)) / PX, 1 - (y + 2 + (1 - b) * (h - 4)) / PY), grid = (nu, nv, at, id = 0, along = null) => { const o = n; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { map(at, i / nu, j / nv); part.push(id, along === null ? 1 - i / nu : along); n++; } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = o + j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } return o; };
    this.at0 = { body: grid(N - 1, 2, AT.body), wings: [grid(8, 6, AT.wing, 0, 0.72), grid(8, 6, AT.wing, 0, 0.72)], head: grid(4, 3, AT.head, 0, 1), jaw: grid(4, 2, AT.jaw, 0, 1), legs: [16, 20, 31, 35].map((i) => grid(2, 5, AT.leg, 0, 1 - i / N)), pages: [1, 2, 3, 4, 5].flatMap((q) => Array.from({ length: 4 }, () => grid(3, 4, AT.page, q, 1 - this._seat(q) / N))) };
    const g = this.geo = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 2)); g.setIndex(idx);
    this.u = { map: { value: drawing() }, time: { value: 0 }, flash: this.world.uniforms.flash ?? { value: 0 }, hurt: { value: 0 }, die: { value: 0 }, glow: { value: 0 }, burnt: { value: [0, 0, 0, 0, 0, 0] } }; const m = this.mesh = new THREE.Mesh(g, ink(this.u)); m.frustumCulled = false; this.group.add(m);
  }
  _marks() {
    const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2).rotateY(Math.PI), L = ['A', 'D', 'G', 'M', 'R', 'S', 'B', 'E', 'O', 'T']; this.seals = L.map((l) => { const m = new THREE.Mesh(flat, mark(glyph(l))); m.renderOrder = 3; m.frustumCulled = false; m.visible = false; m.t = 0; this.group.add(m); return m; });
    this.lane = new THREE.Mesh(flat, mark(this.seals[0].material.uniforms.map.value)); this.lane.material.uniforms.lane.value = 1; this.lane.renderOrder = 3; this.lane.frustumCulled = false; this.lane.visible = false; this.group.add(this.lane);
  }

  /** Puts every corner of the drawing in its place. */
  _shape() {
    const A = this.pos.array, G = this.at0, N0 = this.nodes, t = this.t, flat = this.flat, [a, b, c, d] = this.v, put = (i, p) => { A[i * 3] = p.x; A[i * 3 + 1] = p.y; A[i * 3 + 2] = p.z; }, floor = this.floor > 0.5 ? 0.04 : -9;
    const low = (p) => { if (p.y < floor + 0.01) p.y = floor + 0.01; else if (p.y < 0.05) p.y = 0.05; return p; };
    for (let j = 0; j <= 2; j++) for (let i = 0; i < N; i++) { const n = N0[i]; put(G.body + j * N + i, low(a.copy(n.p).addScaledVector(n.u, (j / 2 * 2 - 1) * HALF))); }
    // his head carries on the line of the neck, or turns to the owl
    const n0 = N0[0], T = c.copy(n0.t), U = d.copy(n0.u); if (this.state === 'spit' && this.face) { T.lerp(this.face, 0.75).normalize(); U.addScaledVector(T, -U.dot(T)).normalize(); } const hang = this.jaw * 0.55, HW = 2.5, HH = 2.5; const head = (i, o, x, y) => put(o + i, low(a.copy(n0.p).addScaledVector(T, x).addScaledVector(U, y)));
    for (let j = 0; j <= 3; j++) for (let i = 0; i <= 4; i++) { const x = -0.12 + i / 4 * HW, y = (j / 3 - 0.42) * HH, q = 0.22 * this.jaw; head(j * 5 + i, G.head, x * Math.cos(q) - y * Math.sin(q) * 0.5, y + x * Math.sin(q)); }
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 4; i++) { const x = i / 4 * HW, y = (j / 2 - 1) * 1.0 + 0.36, C1 = Math.cos(hang), S1 = Math.sin(hang); put(G.jaw + j * 5 + i, low(a.copy(n0.p).addScaledVector(T, 0.30 + x * 0.88 * C1 + y * S1).addScaledVector(U, -0.46 + y * C1 - x * S1 * 0.88).addScaledVector(n0.n, 0.012))); }
    this.mouth.matrixWorld.makeTranslation(...a.copy(n0.p).addScaledVector(T, 1.7).addScaledVector(U, -0.25));
    // wings: two sheets on the shoulder that beat; pressed flat, one up and one behind it, or either side of him on the floor
    const S = N0[12], f = this.clock.Fly / this.dur.Fly * TAU, beat = 0.30 + 0.75 * Math.sin(f) * Math.min(1, this.flapping ?? 1), split = Math.max(this.floor, this.drop);
    [1, -1].forEach((q, k) => { const o = G.wings[k], page = q > 0 ? 1.35 : 1.62, ang = lerp(beat, lerp(page, q > 0 ? 1.57 : -1.4, split), clamp(flat, 0, 1)), W = lerp(4.6, 4.0, flat); for (let j = 0; j <= 6; j++) for (let i = 0; i <= 8; i++) { const x = i / 8, y = j / 6, bend = ang - (1 - flat * 0.9) * 0.55 * y * Math.sin(f - 0.9), r = (y * 1.0 - 0.08) * W, sw = -(x - 0.08) * W * 0.92 - (q < 0 ? 0.55 * flat * (1 - split) : 0) + 0.10 * y * W; a.copy(S.p).addScaledVector(S.n, q * Math.cos(bend) * r + (flat > 0.5 ? q * 0.014 : 0)).addScaledVector(S.u, Math.sin(bend) * r + 0.25 * (1 - split)).addScaledVector(S.t, sw + 0.9); if (this.drop > 0.05) a.y = lerp(a.y, Math.min(a.y, 0.12 + 0.3 * y * (1 + Math.sin(x * 5 + t))), this.drop); put(o + j * 9 + i, low(a)); } });
    [16, 20, 31, 35].forEach((at, k) => { const n = N0[at], o = G.legs[k], sw = 0.35 * Math.sin(t * 2.6 + k * 1.7) * (1 - flat) - 0.35 * (1 - flat), q = k % 2 ? 1 : -1; for (let j = 0; j <= 5; j++) for (let i = 0; i <= 2; i++) { const y = -(1 - j / 5) * 1.75, x = (i / 2 - 0.45) * 1.05, z = q * (0.05 + 0.22 * (1 - flat) * (1 - j / 5)); put(o + j * 3 + i, low(a.copy(n.p).addScaledVector(n.u, -0.28 + y * Math.cos(sw) + x * Math.sin(sw) * 0.3).addScaledVector(n.t, x - y * Math.sin(sw)).addScaledVector(n.n, z * (1 - 0.9 * flat)))); } });
    // the loose pages lie over his back like saddle cloths
    let e = 0; for (let g = 1; g <= 5; g++) for (let k = 0; k < 4; k++, e++) { const n = N0[clamp(this._seat(g) + (k >> 1) * 3 - 1, 0, N - 1)], o = G.pages[e], q = k % 2 ? 1 : -1, big = 0.98 - 0.06 * g; for (let j = 0; j <= 4; j++) for (let i = 0; i <= 3; i++) { const y = 1 - j / 4, x = (i / 3 - 0.5) * 1.12 * big, fl = Math.sin(t * 5.2 + g * 1.3 + k + x * 2 - y * 2.2), out = q * (0.05 + (1 - flat * 0.93) * (0.30 * Math.sin(Math.min(1, y * 1.4) * 1.57) + 0.16 * y * fl)), dn = 0.60 - y * 1.30 * big; put(o + j * 4 + i, low(a.copy(n.p).addScaledVector(n.u, dn).addScaledVector(n.t, x + 0.12 * y * (1 - flat) * fl - (1 - flat) * 0.22 * y).addScaledVector(n.n, out + (flat > 0.5 ? q * 0.01 * k : 0)))); } }
    this.pos.needsUpdate = true;
  }

  /** The camera of his entrance: at the page as he stirs, back as he comes out, and up at him as he roars. */
  shot(hero, out) {
    const t = this.shown, p = PAGE.list[0].p, k = smoothstep(t, 0.3, 1.9), b = smoothstep(t, 1.9, 3.6); out.w = smoothstep(t, 0, 0.7) * (1 - smoothstep(t, this.waits + 3.8, this.waits + 4.4));
    out.eye.set(lerp(lerp(-1.5, -2.2, k), 6.5, b), lerp(lerp(5.2, 7.6, k), 2.4, b), lerp(lerp(M.z - 13, M.z - 7.2, k), C.z - 9, b)); out.look.set(-M.w / 2, M.y + M.h * 0.55, M.z).lerp(this.v[7].copy(p), k * (1 - b) * 0.8).lerp(this.v[7].copy(this.nodes[8].p), b); return out;
  }
}
for (const k of ['at', '_strike', '_spit']) Dragon.prototype[k] = Gargoyle.prototype[k];
