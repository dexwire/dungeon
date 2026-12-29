import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { opening } from '../masonry.js';
import { NOISE, SHARDS } from '../observatory/kit.js';

/**
 * Looking glasses. All the glass on one wall is a single `Pane`, because whatever lies in one plane shows the same picture: the room, drawn a second time from behind the wall, at a smaller size.
 * Only one pane is drawn anew in a frame, the one that has waited longest for its size on the screen. The rest keep the picture they had, which stays in its place as the camera moves.
 * In the light version of the game nothing is drawn twice: the glass is a sheet of cold silver with the lamps in it.
 */
const light = new URLSearchParams(location.search).get('quality'), WIDE = 820, MARKS = 6, HEAL = 7;
export const PLAIN = light ? light === 'low' : matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory ?? 8) < 4;
const { clamp } = THREE.MathUtils, v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4(0, -99, 0, 0));

/** The glass of one opening, as in masonry.js, in the frame F of its wall. d: how deep it sits. */
export function sheet(F, u, w, d = 0.14) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(opening(u, w, 10))), p = g.attributes.position, n = p.count, l = new Float32Array(n * 2), dim = new Float32Array(n * 4), i = g.index.array;
  for (let j = 0; j < n; j++) { l.set([p.getX(j) - u, p.getY(j)], j * 2); dim.set([w.a, w.y, w.spring, w.rise], j * 4); } for (let j = 0; j < i.length; j += 3) [i[j], i[j + 1]] = [i[j + 1], i[j]];
  g.deleteAttribute('uv'); g.deleteAttribute('normal'); g.setAttribute('l', new THREE.BufferAttribute(l, 2)); g.setAttribute('dim', new THREE.BufferAttribute(dim, 4)); return g.translate(0, 0, d).applyMatrix4(F);
}

class Pane {
  constructor(glass, geos, at, normal, { floor = false, weight = 1 } = {}) {
    const { shared, lamps } = glass, g = geos.length > 1 ? mergeGeometries(geos) : geos[0]; this.glass = glass; this.at = at.clone(); this.normal = normal.clone().normalize(); this.weight = weight; this.age = 99; this.seen = false; this.floor = floor; g.computeBoundingSphere(); g.computeBoundingBox();
    this.u = { time: shared.time, flash: shared.flash, dawn: shared.dawn, dim: shared.dim, lamp: shared.lamp, mark: glass.marks, pulse: glass.pulses, nested: glass.nested, mirror: { value: null }, look: { value: new THREE.Matrix4() }, real: { value: 0 }, face: { value: this.normal }, dark: { value: 0 } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: floor, depthWrite: !floor,
      vertexShader: 'attribute vec2 l; attribute vec4 dim; uniform mat4 look; varying vec3 w; varying vec4 s, o; varying vec2 q; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; q=l; o=dim; s=look*p; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */`uniform float time, flash, dawn, dim, real, nested, dark; uniform vec3 face; uniform vec4 lamp[${lamps}], mark[${MARKS}], pulse[${MARKS}]; uniform sampler2D mirror; varying vec3 w; varying vec4 s, o; varying vec2 q; ${NOISE} ${SHARDS}
        void main(){
          vec3 V=normalize(w-cameraPosition), n=face; vec2 p=${floor ? 'w.xz' : 'vec2(w.x+w.z,w.y)'}, bend=(vec2(n2(p*.9),n2(p*.9+7.))-.5)*${floor ? '.012' : '.006'}; float line=0., glare=0., black=0.;
          for(int i=0;i<${MARKS};i++){ vec4 k=mark[i]; if(k.w<=0.) continue; float d=length(w-k.xyz), r=.55+1.5*k.w; if(d>r) continue; float in_=(1.-smoothstep(r*.35,r,d))*min(1.,k.w*2.); vec2 c=p*(1.6+1.4*in_)+k.xy; vec2 e=shards(c), id=floor(c); bend+=(vec2(h2(id+floor(e*9.)),h2(id+3.))-.5)*.11*in_; line=max(line,(1.-smoothstep(.012,.035,e.x))*in_); float a=atan(dot(w-k.xyz,normalize(cross(n,vec3(.01,1.,.02)))),dot(w-k.xyz,vec3(0.,1.,0.))); line=max(line,smoothstep(.10,.0,abs(fract(a*1.75+n2(vec2(d*3.,k.x))*.5)-.5)*d*1.2)*in_*.9); glare+=exp(-d*d*9.)*smoothstep(.75,1.,k.w)*1.4; }
          for(int i=0;i<${MARKS};i++){ vec4 k=pulse[i]; if(k.w<=0.) continue; float d=length(w-k.xyz), t=1.-k.w, x=d-t*2.6; float a=k.w*exp(-x*x*3.5); bend+=normalize(p-${floor ? 'k.xz' : 'vec2(k.x+k.z,k.y)'}+.001)*sin(d*9.-time*10.)*.045*a; glare+=a*.30*max(0.,sin(d*9.-time*10.)); black=max(black,exp(-d*d*1.8)*k.w*.55); }
          vec3 R=reflect(V,n); vec3 seen=mix(vec3(.020,.024,.045),vec3(.055,.062,.105),smoothstep(-.3,.7,R.y+n2(p*.35)*.3)); if(real<.5||nested>.5) for(int i=0;i<${lamps};i++){ vec3 d=lamp[i].xyz-w; float l=length(d), k=dot(R,d)/l; if(k>.86&&l<42.) seen+=(lamp[i].w>0.?vec3(1.9,1.05,.45):vec3(.45,.75,1.8))*min(1.6,abs(lamp[i].w)*.3)*(pow(k,90.+l*l)*.9+(k-.86)*.30); }
          if(real>.5&&nested<.5){ vec2 t=s.xy/s.w+bend; seen=min(texture2D(mirror,clamp(t,.002,.998)).rgb,vec3(6.)); }
          ${floor ? /* glsl */`
          float fres=.10+.62*pow(1.-max(0.,-V.y),3.), scuff=smoothstep(.30,.72,n2(w.xz*.33+2.)*.55+n2(w.xz*1.5)*.3+n2(w.xz*7.)*.15); float a=clamp(fres*(1.-.72*scuff),0.,.9); gl_FragColor=vec4(seen*vec3(.92,.94,1.05)+vec3(.8,.9,1.2)*(line*.4+glare),max(a,line*.5));` : /* glsl */`
          float top=o.w<.01?o.z:o.z+sqrt(max(0.,o.x*o.x-q.x*q.x))*o.w/o.x, e=min(min(o.x-abs(q.x),q.y-o.y),(top-q.y)*.8);
          float f=n2(p*2.4)*.5+n2(p*6.+n2(p*3.)*3.)*.3+n2(p*21.)*.2, fern=pow(1.-abs(2.*n2(vec2(p.x*6.+n2(p*4.)*2.,p.y*2.2))-1.),6.), hoar=clamp(smoothstep(.62,.0,e-f*.42)+fern*.10*smoothstep(1.6,.2,e)+exp(-(q.y-o.y)*1.6)*f*.7,0.,1.), age=smoothstep(.60,.86,n2(p*1.1+4.)*.6+n2(p*4.7)*.4);
          vec3 c=seen*mix(vec3(.80,.86,.99),vec3(1.,.90,.80),dawn*.6)*(1.-.45*age)+vec3(.006,.008,.018); c*=1.-black; c=mix(c,c*.25,dark); c=mix(c,mix(vec3(.17,.21,.34),vec3(.75,.50,.40),dawn)*(.45+.8*f)*(1.+flash),hoar*.80); float bevel=smoothstep(.020,.0,abs(e-.20)); c+=bevel*vec3(.10,.12,.19)*(.4+seen*3.);
          c=mix(c,vec3(.01,.012,.02),line*.55)+vec3(.75,.88,1.25)*(line*line*.22+glare); gl_FragColor=vec4(c*(1.-.7*dim),1.);`} }` }));
    m.matrixAutoUpdate = false; m.renderOrder = floor ? 1 : 0; if (!PLAIN) this._draws(m);
  }

  _draws(m) {
    const eye = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), clip = new THREE.Vector4(), size = new THREE.Vector2(), at = new THREE.Vector3(), aim = new THREE.Vector3(), q = new THREE.Vector4(), turn = new THREE.Matrix4(), G = this.glass, N = this.normal, off = (p) => p.addScaledVector(N, -2 * (p.dot(N) - this.at.dot(N)));
    m.onBeforeRender = (renderer, scene, camera) => {
      if (G.nested.value || !m.visible) return; at.setFromMatrixPosition(camera.matrixWorld); const far = at.dot(N) - this.at.dot(N); if (far < 0.02) return; this.seen = true; this.near = m.geometry.boundingBox.distanceToPoint(at); if (!this.due) return; for (const p of G.panes) p.due = false; this.age = 0;
      const was = renderer.getRenderTarget(); was ? size.set(was.width, was.height) : renderer.getDrawingBufferSize(size); const k = Math.min(0.6, WIDE / size.x), w = Math.max(16, Math.round(size.x * k)), h = Math.max(16, Math.round(size.y * k)), to = this.target ??= new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType }); if (to.width !== w || to.height !== h) to.setSize(w, h); this.u.mirror.value = to.texture;
      aim.set(0, 0, -1).applyQuaternion(camera.quaternion).add(at); off(at); off(aim); eye.position.copy(at); eye.up.set(0, 1, 0).applyQuaternion(camera.quaternion); eye.up.addScaledVector(N, -2 * eye.up.dot(N)); eye.lookAt(aim); eye.near = camera.near; eye.far = camera.far; eye.updateMatrixWorld(); eye.projectionMatrix.copy(camera.projectionMatrix);
      this.u.look.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
      // what lies behind the glass is cut away by tilting the near end of the view into it
      plane.set(N, -this.at.dot(N) - 0.015).applyMatrix4(eye.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const P = eye.projectionMatrix.elements; q.set((Math.sign(clip.x) + P[8]) / P[0], (Math.sign(clip.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); clip.multiplyScalar(2 / clip.dot(q)); P[2] = clip.x; P[6] = clip.y; P[10] = clip.z + 1; P[14] = clip.w; eye.projectionMatrixInverse.copy(turn.copy(eye.projectionMatrix).invert());
      const back = G.dress(this), dots = G.points, sizes = dots.map((d) => d.value), shadows = renderer.shadowMap.autoUpdate; G.nested.value = 1; m.visible = false; dots.forEach((d) => { d.value *= k; }); renderer.shadowMap.autoUpdate = false;
      try { renderer.setRenderTarget(to); renderer.state.buffers.depth.setMask(true); if (!renderer.autoClear) renderer.clear(); renderer.render(scene, eye); this.u.real.value = 1; } finally { renderer.setRenderTarget(was); renderer.shadowMap.autoUpdate = shadows; dots.forEach((d, i) => { d.value = sizes[i]; }); G.nested.value = 0; m.visible = true; back(); if (camera.viewport) renderer.state.viewport(camera.viewport); }
    };
  }
}

/** The mirrors of a room. */
export class Glass {
  constructor(shared, lamps) { this.shared = shared; this.lamps = lamps; this.panes = []; this.marks = { value: v4(MARKS) }; this.pulses = { value: v4(MARKS) }; this.nested = { value: 0 }; this.points = []; this.hide = []; this.spots = []; this.guise = null; this.i = this.j = 0; }

  add(geos, at, normal, how) { const p = new Pane(this, geos, at, normal, how); this.panes.push(p); return p; }
  /** A place something can come out of: `at` its middle on the glass, `n` out into the room, `a` how far it reaches to either side, y0 and y1 its foot and head. */
  spot(F, u, w, pane = null) { const n = new THREE.Vector3(0, 0, -1).transformDirection(F), s = { at: new THREE.Vector3(u, (w.y + w.spring) / 2, 0.1).applyMatrix4(F), n, side: new THREE.Vector3(n.z, 0, -n.x), a: w.a, y0: w.y, y1: w.spring + w.rise * 0.6, pane }; this.spots.push(s); return s; }

  /** Hides what casts no reflection, and shows what only the glass can see. Returns how to put it all back. */
  dress(pane) { const undo = []; const set = (o, on) => { if (o && o.visible !== on) { undo.push([o, o.visible]); o.visible = on; } }; for (const o of this.hide) set(o, false); this.guise?.(pane, set); return () => { for (const [o, v] of undo.reverse()) o.visible = v; }; }

  /** Glass that has been struck at p. */
  crack(p, k = 1) { const m = this.marks.value, near = m.find((v) => v.w > 0.05 && Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) < 0.7); (near ?? m[this.i = (this.i + 1) % MARKS]).set(p.x, p.y, p.z, k); }
  /** Something moves in it at p. */
  ripple(p) { this.pulses.value[this.j = (this.j + 1) % MARKS].set(p.x, p.y, p.z, 1); }
  /** The nearest glass a missile at p has reached, if any. */
  hit(p, r = 0.35) { return this.panes.find((g) => { if (g.floor || !g.mesh.visible) return false; const d = p.dot(g.normal) - g.at.dot(g.normal); return d < r && d > -0.6 && g.mesh.geometry.boundingBox.distanceToPoint(p) < r; }); }

  update(dt) {
    for (const v of this.marks.value) if (v.w > 0) v.w = Math.max(0, v.w - dt / HEAL); for (const v of this.pulses.value) if (v.w > 0) v.w = Math.max(0, v.w - dt / 1.1); if (PLAIN) return;
    let best = null, most = -1; for (const p of this.panes) { p.age++; p.due = false; if (!p.seen) continue; const k = p.age * p.weight * (p.u.real.value ? 1 / (1 + p.near * 0.12) : 50); if (k > most) { most = k; best = p; } p.seen = false; } if (best) best.due = true; else for (const p of this.panes) p.due = true;      // nothing known yet: whichever comes first
  }
}
