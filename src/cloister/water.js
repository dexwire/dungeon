import * as THREE from 'three';
import { BLUE } from '../effects.js';

/**
 * The water that stands in the cloister, and the lightning that runs across it.
 * It shows the room upside down: the scene is drawn a second time from below, at half the size, unless the game runs in its light version. Whoever wades in it leaves rings.
 * Lightning that lands in it spreads: the owl's own carries on to every enemy standing in the water, and the storm's hurts whoever is in it, the owl too. Dry stone, a jump or a pair of wings keep out of the way.
 */
export const LEVEL = 0.13;                                                // how high the water stands above the floor
export const STORM = { damage: 12, foes: 3, speed: 15, warn: 1.6, keep: 0.6 };      // what a strike does to the owl and to enemies, metres a second the current runs, seconds of warning, and the share of the owl's own lightning that spreads
const SHOCKS = 4, RINGS = 14, { clamp, smoothstep } = THREE.MathUtils, light = new URLSearchParams(location.search).get('quality');
const PLAIN = light ? light === 'low' : matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8) < 4;
const v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, 0)), rand = (a = 1) => (Math.random() * 2 - 1) * a;

export class Water {
  /** geo: flat, in the room's own coordinates. wet(x, z): whether there is water at a point. deep: 0 for a clear puddle, 1 for black water. open: from how high lightning comes down. */
  constructor(geo, shared, { wet, deep = 0.6, open = 40, moon = 1 }) {
    this.wet = wet; this.open = open; this.t = 0; this.shocks = []; this.omens = []; this.drops = []; this.seen = new WeakSet(); this.pick = null; this.wait = 5; this.stride = 0; this.busy = false;
    this.u = { time: shared.time, flash: shared.flash, moonDir: shared.moonDir, shock: { value: v4(SHOCKS) }, omen: { value: v4(2) }, ring: { value: v4(RINGS) }, mirror: { value: null }, look: { value: new THREE.Matrix4() }, real: { value: PLAIN ? 0 : 1 }, deep: { value: deep }, moonlit: { value: moon }, charge: { value: 0 } };
    const m = this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'uniform mat4 look; varying vec3 w; varying vec4 s; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; s=look*p; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */`uniform float time, flash, real, deep, moonlit, charge; uniform vec3 moonDir; uniform vec4 shock[${SHOCKS}], omen[2], ring[${RINGS}]; uniform sampler2D mirror; varying vec3 w; varying vec4 s;
        float h(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); }
        float n(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        float vein(vec2 p, float t){ float a=n(p*.9+vec2(t*.7,-t*.4)), b=n(p*2.3-vec2(t*.9,t*.5)+a*3.); return pow(1.-abs(2.*b-1.),9.)+.7*pow(1.-abs(2.*n(p*1.1+a*2.4+t*.3)-1.),14.); }
        void main(){
          vec3 V=cameraPosition-w; float far=length(V); V/=far; vec2 p=w.xz; float e=.12, calm=1./(1.+far*.05);
          float a=n(p*1.3+time*.16)+.5*n(p*3.1-time*.23), ax=n((p+vec2(e,0.))*1.3+time*.16)+.5*n((p+vec2(e,0.))*3.1-time*.23), az=n((p+vec2(0.,e))*1.3+time*.16)+.5*n((p+vec2(0.,e))*3.1-time*.23);
          vec2 g=vec2(ax-a,az-a)/e*.055*calm; float crest=0.;
          for(int i=0;i<${RINGS};i++){ vec4 r=ring[i]; if(r.w<=0.) continue; vec2 d=p-r.xy; float l=length(d)+1e-3, x=l-r.z, k=r.w*exp(-x*x*9.)/(1.+r.z*.5); g+=d/l*k*cos(x*13.)*.55; crest+=k*max(0.,cos(x*13.)); }
          vec3 N=normalize(vec3(-g.x,1.,-g.y)); float c=max(0.,dot(N,V)), f=.10+.90*pow(1.-c,3.2); vec3 R=reflect(-V,N); R.y=abs(R.y);
          vec3 sky=mix(vec3(.035,.075,.110),vec3(.010,.026,.045),smoothstep(0.,.6,R.y))*(1.+flash*3.), seen=sky; if(real>.5){ vec2 q=s.xy/s.w+N.xz*vec2(.55,.8)*(.10+.2*calm); seen=min(texture2D(mirror,clamp(q,.002,.998)).rgb,vec3(6.)); }
          float shine=pow(max(0.,dot(R,moonDir)),420.)*9.+pow(max(0.,dot(R,moonDir)),40.)*.30; vec3 col=seen*f*vec3(.86,.97,1.)+vec3(.62,.82,1.)*shine*moonlit*(real>.5?.55:1.)+vec3(.25,.45,.55)*crest*.35;
          float body=mix(.30,.86,deep)*mix(1.,.72,c); vec3 murk=vec3(.004,.020,.026)*(1.+flash*4.); col+=murk*body;
          // the current: veins of light that run out behind a bright front
          float z=0., front=0.; for(int i=0;i<${SHOCKS};i++){ vec4 q=shock[i]; if(q.w<=0.) continue; float d=q.z-length(p-q.xy); if(d>0.){ z+=q.w*exp(-d*.30); front+=q.w*exp(-d*2.4); } }
          float warn=0., edge=0.; for(int i=0;i<2;i++){ vec4 q=omen[i]; if(q.w<=0.) continue; float l=length(p-q.xy)/q.z; if(l<1.){ warn+=q.w*(.35+.65*smoothstep(1.,0.,l)); float px=.10/q.z; edge+=q.w*(smoothstep(1.-2.*px-.01,1.-px,l)*smoothstep(1.,1.-px*.4,l)+.7*smoothstep(px*1.6,0.,abs(l-(1.-q.w)))); } }
          float v=(z+warn*.55+charge)>.004?vein(p*1.25,floor(time*13.)*.37):0.; col+=vec3(.32,.92,1.9)*(v*(z*2.6+warn*.9+charge)+front*(.35+n(p*6.+time*9.)))+vec3(.08,.26,.62)*(z*.5+warn*.18+charge*.2)+vec3(.45,1.05,1.7)*edge*.85;
          float out_=smoothstep(42.,76.,far); gl_FragColor=vec4(mix(col,vec3(.045,.085,.115),out_),max(out_,clamp(body+f*(1.-body),0.,1.))); }` }));
    m.renderOrder = 1; m.frustumCulled = true; geo.computeBoundingSphere(); if (!PLAIN) this._mirror(m);
  }

  /** Draws the room from under the water, just before the water itself. */
  _mirror(m) {
    const to = this.target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }), eye = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), size = new THREE.Vector2(), at = new THREE.Vector3(), aim = new THREE.Vector3(), q = new THREE.Vector4(), turn = new THREE.Matrix4(); this.u.mirror.value = to.texture;
    m.onBeforeRender = (renderer, scene, camera) => {
      if (this.busy || !m.visible) return; const was = renderer.getRenderTarget(); was ? size.set(was.width, was.height) : renderer.getDrawingBufferSize(size); const k = Math.min(0.5, 900 / size.x), w = Math.max(16, Math.round(size.x * k)), h = Math.max(16, Math.round(size.y * k)); if (to.width !== w || to.height !== h) to.setSize(w, h);
      at.setFromMatrixPosition(camera.matrixWorld); if (at.y <= LEVEL + 0.01) return; aim.set(0, 0, -1).applyQuaternion(camera.quaternion).add(at); at.y = 2 * LEVEL - at.y; aim.y = 2 * LEVEL - aim.y;
      eye.position.copy(at); eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion); eye.up.y *= -1; eye.lookAt(aim); eye.near = camera.near; eye.far = camera.far; eye.updateMatrixWorld(); eye.projectionMatrix.copy(camera.projectionMatrix);
      this.u.look.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      // what lies below the surface is cut away by tilting the near end of the view into it
      plane.set(at.set(0, 1, 0), -LEVEL + 0.02).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = eye.projectionMatrix.elements; q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; eye.projectionMatrixInverse.copy(turn.copy(eye.projectionMatrix).invert());
      const hid = this.hide.filter((o) => o?.visible), dots = this.points, shadows = renderer.shadowMap.autoUpdate, sizes = dots.map((d) => d.value); this.busy = true; m.visible = false; for (const o of hid) o.visible = false; dots.forEach((d) => { d.value *= k; }); renderer.shadowMap.autoUpdate = false;
      try { renderer.setRenderTarget(to); renderer.state.buffers.depth.setMask(true); if (!renderer.autoClear) renderer.clear(); renderer.render(scene, eye); } finally { renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = shadows; dots.forEach((d, i) => { d.value = sizes[i]; }); for (const o of hid) o.visible = true; m.visible = true; this.busy = false; if (camera.viewport) renderer.state.viewport(camera.viewport); }
    };
  }
  hide = []; points = [];                                                 // not to be seen in the water; and uniforms that say how big points are drawn, which depends on the size of the picture

  /** A ring that runs out from a point; k: how high. */
  drop(x, z, k = 0.5) { if (this.wet(x, z)) { this.drops.push({ x, z, r: 0.05, k, t: 0 }); if (this.drops.length > RINGS) this.drops.shift(); } }
  splash(fx, x, z, k = 1, n = 26) {
    this.drop(x, z, Math.min(1.4, 0.7 * k)); for (let i = 0; i < n * k * fx.rich; i++) { const a = Math.random() * 6.283, v = (0.6 + Math.random() * 1.6) * k; fx.sparks.add(x + Math.cos(a) * 0.25 * k, LEVEL + 0.05, z + Math.sin(a) * 0.25 * k, Math.cos(a) * v, (1.6 + Math.random() * 3) * Math.sqrt(k), Math.sin(a) * v, 0.4 + Math.random() * 0.45, i % 5 ? 0.05 : 0.16 * k, [0.34, 0.60, 0.72], [0.05, 0.14, 0.20], { rise: -10, drag: 0.8 }); }
  }

  /** The current runs out from a point as far as `far`. own: the owl's, which leaves him alone. skip: who the bolt itself has already hit. */
  run(x, z, far, damage, { own = false, skip = null, foes = damage } = {}) { if (this.shocks.length >= SHOCKS) this.shocks.shift(); this.shocks.push({ x, z, r: 0.3, far, damage, own, foes, hit: new Set(skip), fade: 1, struck: false }); }
  /** Lightning is about to come down here: the water stirs as far as it will reach. then: called as it lands. */
  warn(x, z, far, { time = STORM.warn, damage = STORM.damage, foes = STORM.foes, bolt = true, then = null } = {}) { if (this.omens.length < 2) this.omens.push({ x, z, far, t: 0, time, damage, foes, bolt, then }); }
  clear() { this.shocks.length = this.omens.length = 0; }

  /** storm: () => [x, z, how far] for its next strike, or null for none. */
  update(dt, hero, fx, play, storm) {
    this.t += dt; const h = hero.position, wading = hero.grounded && h.y < 0.2 && this.wet(h.x, h.z), at = (x, z, y = LEVEL) => new THREE.Vector3(x, y, z); if (!this.hide.length) this.hide.push(fx.reticle.mesh); if (!this.points.includes(fx.sparks.px)) this.points.push(fx.sparks.px);
    // feet
    if (wading) { this.stride += Math.abs(hero.speed) * dt + (hero.dash ? 9 * dt : 0); if (this.stride > 1.05) { this.stride = 0; this.side = -(this.side ?? 1); this.drop(h.x + Math.cos(hero.heading) * 0.16 * this.side, h.z - Math.sin(hero.heading) * 0.16 * this.side, 0.28 + 0.07 * Math.abs(hero.speed)); play('splash', h, { gain: 0.16 + 0.05 * Math.abs(hero.speed), rate: 1.5, wet: 0.2, gap: 0.12 }); } if (this.dry) { this.splash(fx, h.x, h.z, 0.6 + (hero.landed ?? 0)); play('splash', h, { gain: 0.7, rate: 1.1 }); } }
    else if (h.y < 2.2 && h.y > 0.3 && !hero.grounded && this.wet(h.x, h.z) && (this.fan = (this.fan ?? 0) - dt) < 0) { this.fan = 0.35; this.drop(h.x, h.z, 0.3); }      // his wings stir it as he skims over
    this.dry = !wading && !hero.grounded;
    // the owl's lightning, wherever it touches the water
    for (const b of fx.blasts) if (b.kind === 'bolt' && !this.seen.has(b)) {
      this.seen.add(b); if (b.r < 0.8 || b.p.y > 2.6 || !this.wet(b.p.x, b.p.z)) continue; const near = fx.targets.filter((t) => t.pos.distanceTo(b.p) < b.r + 0.4 + t.size), d = b.big ? 2 + (b.r - 4.2) : 1 + Math.max(0, b.r - 1.1) * 0.95; this.run(b.p.x, b.p.z, Math.min(14, 6 + b.r * 1.3), Math.max(0.5, d * STORM.keep), { own: true, skip: near }); this.splash(fx, b.p.x, b.p.z, Math.min(2, 0.5 + b.r * 0.3)); play('shock', b.p, { gain: b.big ? 1 : 0.55, rate: b.big ? 0.9 : 1.2 });
    }
    for (const b of fx.blasts) if (b.kind !== 'bolt' && !this.seen.has(b)) { this.seen.add(b); if (b.p.y < 2 && this.wet(b.p.x, b.p.z)) { this.drop(b.p.x, b.p.z, Math.min(1.3, 0.4 + b.r * 0.2)); if (b.kind === 'fire') this._steam(fx, b.p, b.r); } }
    // the storm's
    if (storm && !hero.down) { this.wait -= dt; if (this.wait < 0) { const s = storm(h, hero); this.wait = 5.5 + Math.random() * 4; if (s) this.warn(s[0], s[1], s[2]); } }
    for (const o of this.omens) {
      o.t += dt; const k = o.t / o.time; if (Math.random() < 0.3 + k * 0.5) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * o.far * 0.8, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; if (this.wet(x, z)) fx.bolts.bolt(at(x, z), at(x + rand(1.6), z + rand(1.6), LEVEL + 0.25 * k), { color: BLUE, width: 0.007, jag: 0.35, depth: 4, seed: Math.random() * 900, power: 0.5 + k, forks: 1 }); }
      if (!o.told) { o.told = true; play('hiss', at(o.x, o.z), { gain: 0.9, rate: 0.6, wet: 0.6 }); }
      if (k >= 1) { o.done = true; this.run(o.x, o.z, o.far, o.damage, { foes: o.foes }); this.splash(fx, o.x, o.z, 2.2, 40); fx.kick = Math.max(fx.kick, 0.9); if (o.bolt) { this.bolt = { x: o.x, z: o.z, t: 0, seed: Math.random() * 900 }; play('smite', at(o.x, o.z), { gain: 0.9, wet: 0.6 }); } play('shock', at(o.x, o.z), { gain: 1.3, rate: 0.8, wet: 0.5 }); o.then?.(); }
    }
    this.omens = this.omens.filter((o) => !o.done);
    if (this.bolt) { const b = this.bolt; b.t += dt; const f = 1 - b.t / 0.55; if (f <= 0) this.bolt = null; else for (let i = 0; i < 3; i++) fx.bolts.bolt(at(b.x + Math.sin(i * 2.1 + b.seed) * 3, b.z + Math.cos(i * 1.7 + b.seed) * 3, this.open), at(b.x + (i ? rand(0.6) : 0), b.z + (i ? rand(0.6) : 0)), { color: BLUE, width: i ? 0.03 : 0.09, jag: 0.04, depth: 6, seed: b.seed + i * 37 + Math.floor(b.t * 14), power: 1.9 * f, forks: i ? 2 : 4, taper: 0.9 }); }
    for (const s of this.shocks) {
      const was = s.r; if (s.r < s.far) s.r += STORM.speed * dt; else s.fade -= dt * 2.6; if (s.r >= s.far) continue;
      for (let i = 0; i < 5; i++) { const a = Math.random() * 6.283, b = a + 0.5 + rand(0.3), q = [s.x + Math.cos(a) * s.r, s.z + Math.sin(a) * s.r], w = [s.x + Math.cos(b) * s.r, s.z + Math.sin(b) * s.r]; if (this.wet(...q) && this.wet(...w)) fx.bolts.bolt(at(...q), at(...w, LEVEL + 0.35 * Math.random()), { color: BLUE, width: 0.014, jag: 0.22, depth: 4, seed: Math.random() * 900, power: 1.5, forks: 1 }); }
      const inside = (p, r = 0) => { const d = Math.hypot(p.x - s.x, p.z - s.z); return d < s.r + r + 0.3 && d > was - 1.2; };
      for (const t of fx.targets) if (t.dead <= 0 && t.awake && !s.hit.has(t) && t.pos.y < 2.4 + (t.boss ? 0.6 : 0) && inside(t.pos, t.size * 0.5) && this.wet(t.pos.x, t.pos.z)) { s.hit.add(t); if (s.foes) { fx.explode('bolt', t.pos, 0.5, false, 0); fx._hurt(t, s.foes, 'bolt', { force: 0 }); } }
      if (!s.own && !s.struck && wading && inside(h)) { if (hero.hurt(s.damage, at(s.x, s.z))) { s.struck = true; fx.explode('bolt', at(h.x, h.z, h.y + 0.5), 0.7, false, 0); } else s.struck = !!hero.dash; }
    }
    this.shocks = this.shocks.filter((s) => s.fade > 0);
    for (const d of this.drops) { d.t += dt; d.r += 1.9 * dt; } this.drops = this.drops.filter((d) => d.t < 2.2);
    const U = this.u; U.shock.value.forEach((q, i) => { const s = this.shocks[i]; s ? q.set(s.x, s.z, s.r, clamp(s.fade, 0, 1) * (s.own ? 0.55 : 1)) : q.set(0, 0, 0, 0); }); U.omen.value.forEach((q, i) => { const o = this.omens[i]; o ? q.set(o.x, o.z, o.far, clamp(o.t / o.time, 0.02, 1)) : q.set(0, 0, 0, 0); }); U.ring.value.forEach((q, i) => { const d = this.drops[i]; d ? q.set(d.x, d.z, d.r, d.k * (1 - smoothstep(d.t, 0.8, 2.2))) : q.set(0, 0, 0, 0); });
  }
  _steam(fx, p, r) { for (let i = 0; i < 10 * r * fx.rich; i++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r; fx.sparks.add(p.x + Math.cos(a) * q, LEVEL + 0.1, p.z + Math.sin(a) * q, rand(0.4), 0.8 + Math.random() * 1.4, rand(0.4), 0.9 + Math.random() * 0.8, 0.5, [0.28, 0.32, 0.36], [0.06, 0.08, 0.10], { drag: 1.2, rise: 0.8, grow: 1.6 }); } }
}
