import * as THREE from 'three';

/**
 * The dark of the ossuary. Nothing in it shines by itself: what can be seen is lit by the owl's own fire and lightning, by whatever burns among his enemies, and by the lamps he has set alight on the way.
 * Everyone who gives light hands it to DARK each frame; the stone, the gold and the enemies all ask it how bright they are.
 */
export const GLOWS = 8, REACH = 30;                                       // how many lights that move there can be at a time, and how far they carry
export const HUES = { fire: [1.0, 0.50, 0.17], bolt: [0.30, 0.62, 1.25], both: [0.72, 0.30, 1.30] };
const PALM = { L: [1.5, 3.4, HUES.fire], R: [1.35, 3.2, HUES.bolt] };      // the owl's hands: how bright at rest, how much more with a full charge, and the colour

const damp = (a, b) => a + (b - a) * 0.12;

class Dark {
  constructor() { this.glow = { value: Array.from({ length: GLOWS }, () => new THREE.Vector4(0, -99, 0, 0)) }; this.hue = { value: Array.from({ length: GLOWS }, () => new THREE.Vector3()) }; this.guests = []; this.room = null; this._v = new THREE.Vector3(); this._d = new THREE.Vector3(); }

  /** at, colour, how bright: for this frame only. */
  shine(at, hue, w) { if (w > 0.02) this.guests.push([at.x, at.y, at.z, hue, w]); }

  /** Once a frame from the room the owl is in. */
  update(hero, fx, room) {
    this.room = room; const G = this.glow.value, H = this.hue.value, a = hero.aim, b = hero.burst && !hero.burst.fired ? hero.burst : null, la = hero.launch && !hero.launch.fired ? hero.launch.power : 0, sw = hero.swoop && !hero.swoop.hit ? 0.3 + 0.7 * hero.swoop.power : 0, p = hero.position, low = hero.down ? 0.4 : 1;
    ['L', 'R'].forEach((s, i) => { const [rest, more, hue] = PALM[s], full = Math.max(a[s].held || a[s].pending ? a[s].draw : 0, b && (b.kind === 'both' || (b.kind === 'fire') === (s === 'L')) ? 0.3 + 0.7 * b.power : 0, la, sw); hero.at(`cast_socket_${s}`, this._v); G[i].set(this._v.x, Math.max(this._v.y, p.y + 0.5) + 0.25, this._v.z, (rest + more * full) * low * (0.94 + 0.06 * Math.sin(fx.t * (13 + i * 4)) * Math.sin(fx.t * 7.3))); H[i].set(...hue); });
    fx.lights.forEach((l, i) => { G[2 + i].set(l.position.x, l.position.y, l.position.z, Math.min(10, l.intensity * 0.36)); H[2 + i].set(l.color.r, l.color.g, l.color.b); });      // whatever flies, bursts or burns
    const near = this.guests.map((g) => [g[4] / (1 + 0.02 * ((g[0] - p.x) ** 2 + (g[2] - p.z) ** 2)), g]).sort((x, y) => y[0] - x[0]); for (let i = 5; i < GLOWS; i++) { const g = near[i - 5]?.[1]; if (g) { G[i].set(g[0], g[1], g[2], g[4]); H[i].set(...g[3]); } else G[i].w = 0; } this.guests.length = 0;
    // in a scene the camera is far from the owl's hands, so a lantern goes ahead of it
    const film = this.eye && document.body.classList.contains('film'); this.film = damp(this.film ?? 0, film ? 1 : 0); if (this.film > 0.02 && this.eye) { this._d.set(0, 0, -1).applyQuaternion(this.eye.quaternion); const e = this.eye.position; G[7].set(e.x + this._d.x * 1.2, Math.max(1.2, e.y + 1.3), e.z + this._d.z * 1.2, this.film * (room.key === 'shrine' ? 7 : 8)); H[7].set(1.0, 0.62, 0.32); }
  }

  /** How bright it is at a point, as a colour. */
  at(p, out) {
    out.set(0.10, 0.11, 0.15); const add = (x, y, z, w, r, g, b, fall, reach) => { const l = (x - p.x) ** 2 + (y - p.y) ** 2 + (z - p.z) ** 2, far = 1 - l / (reach * reach); if (far <= 0 || w <= 0) return; const e = w * far * far / (1 + fall * l) * 0.62; out.x += r * e; out.y += g * e; out.z += b * e; };
    this.glow.value.forEach((g, i) => { const h = this.hue.value[i]; add(g.x, g.y, g.z, g.w, h.x, h.y, h.z, 0.12, REACH); }); for (const l of this.room?.lights ?? []) add(l.x, l.y, l.z, l.now, ...l.hue, 0.15, 17);
    out.x = Math.min(1.05, out.x); out.y = Math.min(1.05, out.y); out.z = Math.min(1.1, out.z); return out;
  }
}
export const DARK = new Dark();

/** GLSL for it. n: how many lamps the room has. */
export const lightOf = (n, { low = '.017,.018,.026', high = '.022,.026,.040' } = {}) => /* glsl */`
  uniform vec4 lamp[${n}]; uniform vec3 wick[${n}]; uniform vec4 glow[${GLOWS}]; uniform vec3 hue[${GLOWS}];
  vec3 lamps(vec3 p, vec3 n){ vec3 e=vec3(0.); for(int i=0;i<${n};i++){ if(lamp[i].w<=0.) continue; vec3 d=lamp[i].xyz-p; float l=dot(d,d); if(l<289.){ float far=1.-l/289.; e+=wick[i]*(max(0.,dot(n,d)*inversesqrt(l+.01)*.66+.34)*lamp[i].w*far*far/(1.+.15*l)*flick(float(i)*1.7)); } } return e; }
  vec3 owl(vec3 p, vec3 n){ vec3 e=vec3(0.); for(int i=0;i<${GLOWS};i++){ if(glow[i].w<=0.) continue; vec3 d=glow[i].xyz-p; float l=dot(d,d); if(l<${(REACH * REACH).toFixed(1)}){ float far=1.-l/${(REACH * REACH).toFixed(1)}; e+=hue[i]*(max(0.,dot(n,d)*inversesqrt(l+.02)*.80+.20)*glow[i].w*far*far/(1.+.12*l)); } } return e; }
  vec3 gloom(vec3 p, vec3 n){ return mix(vec3(${low}),vec3(${high}),clamp(p.y*.08,0.,1.))*(.75+.4*n.y); }`;
export const SHADE = 'vec3 lit=gloom(wp,N)+lamps(wp,N)+owl(wp,N);';
/** What of all that is mirrored along a ray from wp. sharp: how polished. */
export const mirrored = (n, sharp) => /* glsl */`for(int i=0;i<${n};i++){ if(lamp[i].w<=0.) continue; vec3 d=lamp[i].xyz-wp; float l=length(d); if(l<17.) see+=wick[i]*min(1.4,lamp[i].w*.5)*pow(max(0.,dot(R,d)/l),${sharp})*(1.-l/17.)*2.4; } for(int i=0;i<${GLOWS};i++){ if(glow[i].w<=0.) continue; vec3 d=glow[i].xyz-wp; float l=length(d); if(l<${REACH}.) see+=hue[i]*min(2.,glow[i].w*.4)*pow(max(0.,dot(R,d)/l),${sharp})*(1.-l/${REACH}.)*2.; }`;

/** Lets a material of someone who lives here sink into the dark, and show the fire it is burnt with. u.seen: from DARK.at; u.char: 0..1, how far its bones are burnt; u.near: how closely its pieces fall, for those that go to pieces. */
export function shaded(m, u) {
  const base = m.onBeforeCompile, key = m.customProgramCacheKey(); m.customProgramCacheKey = () => `${key} dark`;
  m.onBeforeCompile = (s) => {
    base(s); Object.assign(s.uniforms, { seen: u.seen, char_: u.char, near_: u.near, now_: u.now });
    s.vertexShader = `uniform float near_; varying vec3 own_;\n${s.vertexShader}`.replace('#include <project_vertex>', 'own_=position;\n#include <project_vertex>').replace('m.xz+=v.xz*(t+slide*.5)*.8;', 'm.xz=mix(m.xz,heart.xz,(1.-near_)*.6*min(1.,t*2.))+v.xz*(t+slide*.5)*.8*near_;');
    s.fragmentShader = `uniform vec3 seen; uniform float char_, now_; varying vec3 own_; float hx(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float nx(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(hx(i),hx(i+vec3(1,0,0)),f.x),mix(hx(i+vec3(0,1,0)),hx(i+vec3(1,1,0)),f.x),f.y),mix(mix(hx(i+vec3(0,0,1)),hx(i+vec3(1,0,1)),f.x),mix(hx(i+vec3(0,1,1)),hx(i+vec3(1,1,1)),f.x),f.y),f.z); }\n${s.fragmentShader}`
      .replace('#include <opaque_fragment>', `outgoingLight*=seen; if(char_>0.){ float a=nx(own_*9.+vec3(0.,-now_*1.6,0.))*.6+nx(own_*23.)*.4, k=smoothstep(a-.12,a+.12,char_*1.25), rim=k*(1.-smoothstep(a+.10,a+.45,char_*1.25)); outgoingLight=mix(outgoingLight,vec3(.010,.008,.007),k)+vec3(2.6,.72,.08)*rim+vec3(1.1,.18,.01)*k*pow(a,3.)*2.; }\n#include <opaque_fragment>`);
  };
}
