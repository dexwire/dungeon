import * as THREE from 'three';

const N = 420, rand = (a = 1) => (Math.random() * 2 - 1) * a;

/** Soft puffs of smoke, for enemies that vanish. The graphics card moves them: here they are only let go. */
export class Puffs {
  constructor(scene, px) {
    this.i = 0; this.t = { value: 0 }; this.still = new THREE.Vector3(); const g = this.geo = new THREE.BufferGeometry(); this.a = {};
    for (const [k, n] of [['position', 3], ['drift', 3], ['carry', 3], ['tone', 3], ['life', 4]]) { this.a[k] = new THREE.BufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]); }      // life: born, how long, size, seed
    for (let i = 0; i < N; i++) this.a.life.setXYZW(i, -99, 1, 0, 0);
    this.mesh = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: this.t, px },
      vertexShader: `attribute vec3 drift,carry,tone; attribute vec4 life; uniform float t,px; varying vec3 c; varying vec2 q; void main(){ float a=t-life.x, k=a/life.y; if(k<0.||k>=1.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; }
        vec3 p=position+drift*(1.-exp(-4.5*a))/4.5; p+=carry*(1.-exp(-2.2*a))/2.2; p.y=max(p.y+.45*a*a,min(position.y,.3*life.z)); c=tone; q=vec2(k,life.w); vec4 m=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=min(420.,life.z*(1.-.62*exp(-9.*a))*(1.+.35*k)*px*145./max(.3,-m.z)); }`,
      // a lumpy ball, lit from above, that wears thin from the edge inwards
      fragmentShader: `varying vec3 c; varying vec2 q; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p), f=p-i; f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y); }
        void main(){ vec2 u=(gl_PointCoord-.5)*2.; float r=length(u); vec2 w=u*1.9+q.y*37.+vec2(0.,q.x*.7); float lump=n(w)*.6+n(w*2.3+9.)*.3+n(w*5.1)*.1, body=1.-r*r-.62*(1.-lump), o=smoothstep(q.x*.38,q.x*.38+.34,body)*(1.-q.x*q.x)*smoothstep(1.,.8,r); if(o<.01) discard;
        float light=.55+.45*clamp(-u.y*.6+(lump-.5)*2.2+.25,-1.,1.); gl_FragColor=vec4(c*light*(1.+.9*exp(-q.x*14.)),o*.70); }`,
    })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh);
  }

  /** v: its own push, soon spent. carry: the motion of the body it came from, which lasts longer. */
  add(x, y, z, vx, vy, vz, life, size, tone, carry = this.still, share = 1) {
    const i = this.i = (this.i + 1) % N, a = this.a; a.position.setXYZ(i, x, y, z); a.drift.setXYZ(i, vx, vy, vz); a.carry.setXYZ(i, carry.x * share, carry.y * share, carry.z * share); a.tone.setXYZ(i, ...tone); a.life.setXYZW(i, this.t.value, life, size, Math.random()); this.fresh = true;
  }

  /** points: where the body is, so the cloud starts in its shape. tones: colours to pick from. big: about the size of the body, 1 for something as tall as the owl. vel: how the body was moving, which the smoke goes on with. */
  burst(points, tones, big, rich = 1, vel = this.still) {
    const c = points.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(points.length), n = Math.round(Math.min(110, 26 + 34 * big) * (0.5 + 0.5 * rich));
    for (let i = 0; i < n; i++) {
      const p = i % 3 ? points[i % points.length] : points[Math.floor(Math.random() * points.length)].clone().lerp(c, 0.3 + 0.6 * Math.random()), j = 0.16 * big, x = p.x + rand(j), y = Math.max(0.1 + 0.28 * big, p.y + rand(j)), z = p.z + rand(j), k = 2.6 + Math.random() * 2.4, a = Math.random() * 6.283;
      this.add(x, y, z, (x - c.x) * k + Math.cos(a) * 1.4 * big, (y - c.y) * k * 0.8 + 0.7 * big, (z - c.z) * k + Math.sin(a) * 1.4 * big, 0.55 + Math.random() * 0.75, (0.55 + Math.random() * 0.55) * (0.45 + 0.55 * big), tones[Math.floor(Math.random() * tones.length)], vel, 0.7 + 0.5 * Math.random());
    }
  }

  update(dt) { this.t.value += dt; if (!this.fresh) return; this.fresh = false; for (const a of Object.values(this.a)) a.needsUpdate = true; }
  clear() { for (let i = 0; i < N; i++) this.a.life.setX(i, -99); this.fresh = true; }
}

/** A lion's roar on its way: bent sheets of air running out in a cone. Only the look of it; whoever roars works out who is hit. */
export class Cries {
  constructor(scene, count = 9) {
    const cap = new THREE.SphereGeometry(1, 36, 10, 0, Math.PI * 2, 0, 1).rotateX(Math.PI / 2);      // opens along +z, one radian to each side
    this.pool = Array.from({ length: count }, () => {
      const m = new THREE.Mesh(cap, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, wide: { value: 0.6 }, tint: { value: new THREE.Vector3(1, 1, 1) } },
        vertexShader: 'varying float w; varying vec3 n,v; uniform float wide; void main(){ vec3 p=position; float a=acos(clamp(p.z,-1.,1.)); w=a; float s=a*wide; vec2 d=a>.001?normalize(p.xy):vec2(0.); p=vec3(d*sin(s),cos(s)); vec4 m=modelViewMatrix*vec4(p,1.); n=normalize(normalMatrix*p); v=normalize(-m.xyz); gl_Position=projectionMatrix*m; }',
        fragmentShader: 'varying float w; varying vec3 n,v; uniform float k; uniform vec3 tint; void main(){ float rib=pow(.5+.5*sin(w*26.-k*30.),3.), edge=smoothstep(.72,.95,w)*smoothstep(1.,.97,w), graze=pow(1.-abs(dot(normalize(n),normalize(v))),1.5); gl_FragColor=vec4(tint*(rib*.22+edge*.75)*(.35+graze)*k*smoothstep(1.,.96,w),1.); }' }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 4; scene.add(m); return m;
    });
    this.live = []; this._t = new THREE.Vector3();
  }

  /** at, dir: where it starts and which way. half: the angle to each side. far: how far it carries. */
  add(at, dir, half, speed, far, tint) {
    for (let i = 0; i < 3; i++) { const m = this.pool.find((q) => !this.live.some((l) => l.m === q)); if (!m) return; m.position.copy(at); m.lookAt(this._t.copy(at).add(dir)); m.material.uniforms.wide.value = half; m.material.uniforms.tint.value.set(...tint); this.live.push({ m, r: 0.3, wait: i * 0.09, speed, far, last: i }); }
  }

  update(dt) {
    if (!this.live.length) return;
    for (const l of this.live) { if ((l.wait -= dt) > 0) continue; l.r += l.speed * dt; l.m.visible = l.r < l.far; l.m.scale.setScalar(l.r); const q = l.r / l.far; l.m.material.uniforms.k.value = (1 - q * q) * (1 - 0.28 * l.last); }
    this.live = this.live.filter((l) => l.r < l.far);
  }
  clear() { for (const l of this.live) l.m.visible = false; this.live.length = 0; }
}
