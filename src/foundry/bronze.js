import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rnd } from '../masonry.js';

/**
 * The molten bronze of the foundry: the rivers of it, what runs out of the walls, and what is poured from above.
 * Whoever stands in a river burns. Lightning sets it: where a bolt comes down a crust forms that bears the owl for a while, then glows, cracks and goes under.
 */
export const LEVEL = 0.07, BANK = 0.28;                                   // how high the bronze stands, and the floors beside it. Above 0.3 an enemy counts as in the air, see gargoyle.js
export const SCALD = { damage: 7, crust: 9, warn: 2.4 };                  // what a touch of it costs, seconds a crust holds, and for how many of them it can be seen to give way
const SKINS = 6, { clamp } = THREE.MathUtils, rand = (a = 1) => (Math.random() * 2 - 1) * a;
export const HOT = [2.2, 0.95, 0.20], COOL = [0.75, 0.14, 0.01];

export const NOISE = 'float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); } float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }';
const f2 = (x) => x.toFixed(2);
/** GLSL: how far a point is from the nearest floor; below zero on one. floors: [x0, x1, z0, z1]. discs: [x, z, r]. */
export const bankOf = (floors, discs) => `float bank(vec2 p){ float d=99.; vec2 q; ${floors.map(([a, b, c, e]) => `q=abs(p-vec2(${f2((a + b) / 2)},${f2((c + e) / 2)}))-vec2(${f2((b - a) / 2)},${f2((e - c) / 2)}); d=min(d,length(max(q,0.))+min(max(q.x,q.y),0.));`).join(' ')} ${discs.map(([x, z, r]) => `d=min(d,length(p-vec2(${f2(x)},${f2(z)}))-${f2(r)});`).join(' ')} return d; }`;

export class Bronze {
  /** bounds: [x0, x1, z0, z1] of the sheet. bank: see bankOf. wet(x, z): whether there is bronze at a point. flow: GLSL for the way it runs at p, about 1 long. */
  constructor(shared, solids, { bounds: [x0, x1, z0, z1], bank, wet, flow = 'vec2(0.,-1.)' }) {
    this.solids = solids; this.wet = wet; this.skins = []; this.seen = new WeakSet(); this.pop = 1; this.sore = 0;
    this.u = { time: shared.time, flash: shared.flash, skin: { value: Array.from({ length: SKINS }, () => new THREE.Vector4()) } };
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, LEVEL, (z0 + z1) / 2);
    this.mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: 'varying vec3 w; void main(){ w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
      fragmentShader: /* glsl */`varying vec3 w; uniform float time, flash; uniform vec4 skin[${SKINS}]; ${NOISE} ${bank}
        // heat of the surface and how much crust drifts on it, for one stretch of the current
        vec2 melt(vec2 q){ vec2 k=vec2(n2(q*.8),n2(q*.8+7.))*1.6; float a=n2(q*.55+k)*.6+n2(q*1.7+k*1.4)*.28+n2(q*4.6)*.12, vein=1.-abs(2.*n2(q*1.25+k*1.7)-1.); return vec2(a,vein); }
        void main(){
          vec2 p=w.xz, F=${flow}; vec3 V=cameraPosition-w; float far=length(V); V/=far; float e=bank(p), slow=.35+.65*smoothstep(0.,1.6,e);
          float t=time*.16, a=fract(t), b=fract(t+.5); vec2 A=melt(p-F*slow*(a-.5)*3.6+floor(t)*3.7), B=melt(p-F*slow*(b-.5)*3.6+floor(t+.5)*3.7+19.), m=mix(A,B,abs(2.*a-1.));      // two pictures that drift and take turns, so the current may turn corners
          float crust=smoothstep(.42,.58,m.x+.18*exp(-e*1.5)-.05*sin(time*.4+p.x*.3)), crack=pow(m.y,7.), heat=clamp(1.15-m.x*1.1+.25*crack,0.,1.);
          vec3 liquid=mix(vec3(.72,.055,.002),vec3(1.75,.40,.030),clamp(heat*heat*1.25,0.,1.)), plate=vec3(.055,.018,.010)*(.6+.9*n2(p*7.))+vec3(1.4,.22,.012)*crack*.8; vec3 c=mix(liquid,plate,crust*.90);
          c+=vec3(.95,.30,.04)*exp(-abs(e-.05)*9.)*(.5+.5*n2(p*3.+time));      // it is brightest where it rubs against the stone
          for(int i=0;i<${SKINS};i++){ vec4 s=skin[i]; if(s.w<=0.) continue; vec2 d=p-s.xy; float l=length(d)+.28*(n2(d*2.3+s.xy)-.5), in_=smoothstep(s.z,s.z-.12,l); if(l>s.z+1.) continue; float v=pow(1.-abs(2.*n2(d*1.6+s.yx+n2(d*3.)*.7)-1.),10.), young=smoothstep(.86,1.,s.w), old=smoothstep(.28,0.,s.w);
            vec3 set=vec3(.13,.085,.055)*(.55+.8*n2(d*5.))+vec3(.05,.10,.17)*pow(1.-V.y,2.)+vec3(.35,.95,1.9)*v*young*2.+vec3(2.2,.65,.08)*(v*(.25+1.6*old)+old*old*(.4+.3*sin(time*14.))); c=mix(c,set,in_); c+=vec3(2.,.7,.12)*exp(-abs(l-s.z)*7.)*.7*(1.-in_*.6)*min(1.,s.w*6.); }
          c+=vec3(.025,.04,.07)*pow(1.-V.y,4.)*(1.+flash*4.); gl_FragColor=vec4(mix(c,vec3(.10,.045,.035),smoothstep(38.,76.,far)*.8),1.); }` }));
  }

  /** Lightning lets it set round a point, r metres wide. */
  set(x, z, r) {
    if (!this.wet(x, z)) return; const old = this.skins.find((s) => Math.hypot(s.x - x, s.z - z) < 1); if (old) { old.t = Math.min(old.t, 0.1); old.r = old.w.r = Math.max(old.r, r); return; }
    if (this.skins.length >= SKINS) this._sink(this.skins[0]); this.skins.push({ x, z, r, t: 0, w: this.solids.wheel(x, z, r, 0, 0.2) });
  }
  _sink(s) { this.skins = this.skins.filter((q) => q !== s); const W = this.solids.wheels, i = W.indexOf(s.w); if (i >= 0) W.splice(i, 1); }
  clear() { for (const s of [...this.skins]) this._sink(s); }

  splash(fx, x, z, k = 1, y = LEVEL) { for (let i = 0; i < 26 * k * fx.rich; i++) { const a = Math.random() * 6.283, v = (0.5 + Math.random() * 1.7) * Math.sqrt(k); fx.sparks.add(x + Math.cos(a) * 0.2 * k, y + 0.05, z + Math.sin(a) * 0.2 * k, Math.cos(a) * v, (1.8 + Math.random() * 3.4) * Math.sqrt(k), Math.sin(a) * v, 0.45 + Math.random() * 0.6, i % 4 ? 0.06 : 0.15, HOT, COOL, { rise: -9, drag: 0.7 }); } }

  update(dt, hero, fx, play) {
    const h = hero.position; this.sore -= dt;
    for (const b of fx.blasts) if (!this.seen.has(b)) { this.seen.add(b); if (b.p.y > 2.4 || !this.wet(b.p.x, b.p.z)) continue; if (b.kind === 'bolt' || b.pure) { if (b.r > 0.8) { this.set(b.p.x, b.p.z, clamp(1.1 + b.r * 0.42, 1.5, 3.4)); play('forgeQuench', b.p, { gain: 0.8, rate: 1 + rand(0.1) }); } } else if (b.big || b.r > 1) this.splash(fx, b.p.x, b.p.z, Math.min(2, b.r * 0.5)); }
    for (const s of [...this.skins]) { s.t += dt; if (s.t > SCALD.crust) { this._sink(s); this.splash(fx, s.x, s.z, 1.4); play('forgeBlub', new THREE.Vector3(s.x, LEVEL, s.z), { gain: 1 }); } }
    if (hero.grounded && !hero.down && h.y < 0.15 && this.wet(h.x, h.z) && this.sore < 0 && !hero.dash) {
      const from = new THREE.Vector3(h.x - Math.sin(hero.heading), 0, h.z - Math.cos(hero.heading)); if (hero.hurt(SCALD.damage, from)) { hero.knock.multiplyScalar(0.4); hero.afflict('burn'); this.sore = 0.8; this.splash(fx, h.x, h.z, 1.3); play('forgeQuench', h, { gain: 0.9, rate: 1.2 }); }
    }
    if ((this.pop -= dt) < 0) { this.pop = 0.25 + Math.random() * 0.9; const a = Math.random() * 6.283, r = 2 + Math.random() * 10, x = h.x + Math.cos(a) * r, z = h.z + Math.sin(a) * r; if (this.wet(x, z)) { this.splash(fx, x, z, 0.35); play('forgeBlub', new THREE.Vector3(x, LEVEL, z), { gain: 0.35, rate: 0.9 + 0.3 * Math.random(), wet: 0.6 }); } }
    this.u.skin.value.forEach((q, i) => { const s = this.skins[i]; s ? q.set(s.x, s.z, s.r * Math.min(1, 0.3 + s.t * 4), clamp(1 - s.t / SCALD.crust, 0.001, 1)) : q.set(0, 0, 0, 0); });
  }
}

// ---------------------------------------------------------------- bronze that falls
const FALL = /* glsl */`float x=u.x*q.x, y=u.y*q.y, s=n2(vec2(x*5.+q.w*9.,y*.55-time*3.1*q.z))*.6+n2(vec2(x*15.+q.w,y*1.1-time*4.6*q.z))*.4, edge=smoothstep(0.,.14,u.x)*smoothstep(1.,.86,u.x); vec3 c=mix(vec3(.95,.10,.004),vec3(2.0,.62,.07),smoothstep(.25,.75,s+.22*(1.-u.y)));`;
/** Curtains of it. falls: [{ a, b: ends of the lip, h: how far down, out: how far it is thrown }]. */
export function fallMesh(falls, shared) {
  const pos = [], uv = [], k = [], idx = [], N = 8; falls.forEach(({ a, b, h, out = { x: 0, z: 0 }, speed = 1 }, n) => { const o = pos.length / 3, wide = a.distanceTo(b); for (let j = 0; j <= N; j++) for (const [p, u] of [[a, 0], [b, 1]]) { const t = j / N; pos.push(p.x + out.x * Math.sqrt(t), p.y - h * t * (0.35 + 0.65 * t), p.z + out.z * Math.sqrt(t)); uv.push(u, t); k.push(wide, h, speed, n * 0.37); } for (let j = 0; j < N; j++) { const q = o + j * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 4)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: { time: shared.time }, vertexShader: 'attribute vec4 k; varying vec2 u; varying vec4 q; void main(){ u=uv; q=k; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; varying vec4 q; uniform float time; ${NOISE} void main(){ ${FALL} float a=edge*smoothstep(.10+.32*u.y,.30+.36*u.y,s+.22); if(a<.02) discard; gl_FragColor=vec4(c,a); }` })); m.renderOrder = 1; m.frustumCulled = false; return m;
}

/** Anything that is full of it or red hot: the surface of a ladle, the channels of a mould, the mouth of a furnace. list: [[geometry, how hot, 0..1]]. */
export function hotMesh(list, shared, extra = {}) {
  const g = mergeGeometries(list.map(([geo, heat]) => { const q = geo.index ? geo.toNonIndexed() : geo, n = q.attributes.position.count, o = new THREE.BufferGeometry(); o.setAttribute('position', q.attributes.position); o.setAttribute('normal', q.attributes.normal); o.setAttribute('heat', new THREE.Float32BufferAttribute(new Float32Array(n).fill(heat), 1)); return o; }));
  return new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: shared.time, up: { value: 1 }, ...extra }, vertexShader: 'attribute float heat; varying float k; varying vec3 w, n, v; void main(){ k=heat; vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; vec4 m=viewMatrix*p; v=-m.xyz; n=normalMatrix*normal; gl_Position=projectionMatrix*m; }',
    fragmentShader: `varying float k; varying vec3 w, n, v; uniform float time, up; ${NOISE} void main(){ vec2 p=vec2(w.x+w.y*.6,w.z-w.y*.8); float a=n2(p*1.6+time*.12)*.6+n2(p*4.7-time*.2)*.4, vein=pow(1.-abs(2.*n2(p*2.1+a)-1.),5.), H=k*(.72+.28*sin(time*.7+w.x))*up, f=.65+.35*abs(dot(normalize(n),normalize(v))); vec3 c=mix(vec3(.10,.028,.016),mix(vec3(.85,.08,.003),vec3(1.9,.52,.05),clamp(H*1.2-a*.55,0.,1.)),smoothstep(.25,.75,H+vein*.4-a*.35)); gl_FragColor=vec4(c*f,1.); }` }));
}

/** Sparks that rise from the rivers wherever the owl is. */
export function emberMesh(count, high, shared, px, centre) {
  const s = []; for (let i = 0; i < count; i++) s.push(rnd(i, 1), rnd(i, 2), rnd(i, 3), rnd(i, 4)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(s, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: shared.time, px, centre }, vertexShader: `attribute vec4 seed; uniform float time, px; uniform vec3 centre; varying float f; void main(){ float sp=.5+1.1*seed.w, y=mod(seed.y*${f2(high)}+time*sp,${f2(high)}), k=y/${f2(high)}; vec3 c=vec3(seed.x*34.+sin(time*.7*sp+seed.z*40.)*.8*(.4+k),y,seed.z*34.+cos(time*.6*sp+seed.x*40.)*.8*(.4+k)); c.xz=mod(c.xz-centre.xz+17.,34.)-17.+centre.xz; vec4 m=viewMatrix*vec4(c,1.); f=(1.-k)*(1.-k)*smoothstep(0.,.03,k)*(.55+.45*sin(time*9.*sp+seed.x*60.))*smoothstep(17.,12.,length(c.xz-centre.xz)); gl_Position=projectionMatrix*m; gl_PointSize=min(26.,px*(2.2+3.4*seed.w*seed.w)/max(.5,-m.z)*2.4); }`,
    fragmentShader: 'varying float f; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(vec3(2.3,.80,.16)*pow(max(0.,1.-r),1.6)*f*1.6,1.); }' })); m.frustumCulled = false; m.renderOrder = 3; return m;
}

// ---------------------------------------------------------------- ladles that are emptied over someone's head
const SPLASH = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
/** n at most at a time. A mark on the floor says where it will come down, and what has come down stays hot for a while. */
export class Pours {
  constructor(group, n) {
    this.list = Array.from({ length: n }, () => {
      const mark = new THREE.Mesh(SPLASH, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { time: { value: 0 }, warn: { value: 0 }, hot: { value: 0 } }, vertexShader: 'varying vec2 q; varying vec2 w; void main(){ q=position.xz; vec4 p=modelMatrix*vec4(position,1.); w=p.xz; gl_Position=projectionMatrix*viewMatrix*p; }',
        fragmentShader: `varying vec2 q, w; uniform float time, warn, hot; ${NOISE} void main(){ float l=length(q), a=atan(q.x,q.y); if(l>1.) discard; vec4 o=vec4(0.); if(warn>0.){ float e=smoothstep(.86,.93,l)*smoothstep(1.,.96,l)+.55*smoothstep(.05,0.,abs(l-(1.-warn)))+.12+.30*smoothstep(.62,.66,l)*smoothstep(.80,.76,l)*step(.5,fract(a*1.9099+time*.3)); o=vec4(vec3(2.2,.62,.08)*e*(.4+.6*warn),e*.25); }
          if(hot>0.){ float r=l+.22*(n2(w*2.4)-.5)+.10*(n2(w*6.)-.5), k=smoothstep(.98,.80,r)*smoothstep(0.,.25,hot), c=n2(w*2.+time*.2)*.6+n2(w*5.)*.4, v=pow(1.-abs(2.*n2(w*2.6+c)-1.),5.); vec3 m=mix(vec3(.10,.035,.02)+vec3(1.9,.5,.05)*v,mix(vec3(.85,.08,.003),vec3(1.9,.50,.045),1.-c),smoothstep(.2,.9,hot*1.3-c*.4)); o=mix(o,vec4(m,1.),k); } gl_FragColor=o; }` }));
      const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true).translate(0, -0.5, 0), col = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, uniforms: { time: { value: 0 }, from: { value: 0 }, to: { value: 0 }, tall: { value: 10 } }, vertexShader: 'varying vec2 u; varying vec3 n, v; void main(){ u=vec2(uv.x,-position.y); float k=mix(.55,1.,pow(u.y,.5)); vec4 m=modelViewMatrix*vec4(position.x*k,position.y,position.z*k,1.); n=normalMatrix*normal; v=-m.xyz; gl_Position=projectionMatrix*m; }',
        fragmentShader: `varying vec2 u; varying vec3 n, v; uniform float time, from, to, tall; ${NOISE} void main(){ if(u.y<from||u.y>to) discard; float a=u.x*6.283, s=n2(vec2(cos(a)*3.+5.,u.y*tall*.6-time*9.)+sin(a)*2.)*.6+n2(vec2(sin(a)*7.+9.,u.y*tall*1.4-time*13.))*.4, f=abs(dot(normalize(n),normalize(v))); vec3 c=mix(vec3(1.0,.12,.006),vec3(2.1,.70,.09),smoothstep(.2,.7,s*.6+f*.5)); gl_FragColor=vec4(c,smoothstep(0.,.35,f+s*.3)); }` }));
      for (const m of [mark, col]) { m.frustumCulled = false; m.visible = false; m.renderOrder = 2; group.add(m); m.userData.moves = true; } return { mark, col, on: false };
    });
  }
  /** r: how wide. top: from how high. warn: seconds the mark shows first. stay: how long the pool burns whoever stands in it. */
  call(x, z, { r = 1.6, top = 12, warn = 1.5, time = 0.9, stay = 2.6, damage = 13, y = BANK, column = true } = {}) { const o = this.list.find((q) => !q.on); if (!o) return null; Object.assign(o, { on: true, x, z, r, top, warn, time, stay, damage, y, column, t: 0, hit: false, fell: false, sore: 0 }); o.mark.position.set(x, y + 0.03, z); o.mark.scale.setScalar(r * 1.15); o.col.position.set(x, top, z); o.col.scale.set(r * 0.55, top - y, r * 0.55); o.col.material.uniforms.tall.value = top - y; return o; }
  clear() { for (const o of this.list) o.on = o.mark.visible = o.col.visible = false; }
  update(dt, hero, fx, play, strike = (d, at) => hero.hurt(d, at)) {
    const h = hero.position; for (const o of this.list) {
      if (!o.on) continue; o.t += dt; const t = o.t - o.warn, m = o.mark.material.uniforms, c = o.col.material.uniforms, at = o.mark.position, d = Math.hypot(h.x - o.x, h.z - o.z); m.time.value = c.time.value = (m.time.value + dt) % 600; o.mark.visible = true; m.warn.value = t < 0 ? clamp(o.t / o.warn, 0.02, 1) : 0; m.hot.value = t < 0 ? 0 : clamp(1 - Math.max(0, t - o.time) / o.stay, 0.001, 1);
      const drop = 0.16; o.col.visible = o.column && t > -drop && t < o.time + 0.25; c.to.value = clamp((t + drop) / drop, 0, 1); c.from.value = clamp((t - o.time) / 0.25, 0, 1); if (o.column && t < 0 && Math.random() < 0.3) fx.sparks.add(o.x + rand(0.2), o.top, o.z + rand(0.2), 0, -6, 0, 1, 0.07, HOT, COOL, { rise: -9, drag: 0.1 });
      if (t >= 0 && !o.fell) { o.fell = true; fx.explode('gilt', at.clone().setY(o.y + 0.3), o.r * 0.9, false, 0); fx.kick = Math.max(fx.kick, 0.35); play('forgePour', at, { gain: 1, rate: 0.95 + 0.15 * Math.random() }); }
      if (t >= 0 && t < o.time) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.283, v = 1.5 + Math.random() * 2.5; fx.sparks.add(o.x + Math.cos(a) * o.r * 0.5, o.y + 0.1, o.z + Math.sin(a) * o.r * 0.5, Math.cos(a) * v, 1.5 + Math.random() * 3, Math.sin(a) * v, 0.5, 0.08, HOT, COOL, { rise: -9 }); }
      if (t >= 0 && t < o.time && !o.hit && d < o.r && h.y < o.top) { if (strike(o.damage, at)) { o.hit = true; hero.afflict('burn'); if (h.y > 1) hero.plummet(); } else if (hero.dash) o.hit = true; }
      if (t >= o.time * 0.5 && t < o.time + o.stay * 0.7 && (o.sore -= dt) < 0 && d < o.r * 0.95 && h.y < o.y + 0.25 && hero.grounded && !hero.dash && hero.hurt(4, at)) { hero.knock.multiplyScalar(0.3); hero.afflict('burn'); o.sore = 0.8; }
      if (t > o.time + o.stay) o.on = o.mark.visible = o.col.visible = false;
    }
  }
}
