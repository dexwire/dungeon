import * as THREE from 'three';

const MAX = 9000;
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** All live bolts share one additive, camera-facing ribbon mesh that is rebuilt every frame. */
export class Lightning {
  constructor(scene) {
    const g = this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 3); this.side = new Float32Array(MAX);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('side', new THREE.BufferAttribute(this.side, 1).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'attribute vec3 color; attribute float side; varying vec3 c; varying float s; void main(){ c=color; s=side; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 c; varying float s; void main(){ float a=abs(s); float core=smoothstep(.26,.05,a); float halo=pow(max(0.,1.-a),3.)*.42; gl_FragColor=vec4(c*halo*2.2+(c*.45+vec3(.75))*core*2.6*max(c.r,max(c.g,c.b)),1.); }',
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
    this.n = 0;
    this._p = Array.from({ length: 65 }, () => new THREE.Vector3());
  }

  begin(camera) { this.n = 0; this.eye = camera.position; }

  _quad(a, b, wa, wb, r, g, bl, sa, sb) {
    if (this.n + 6 > MAX) return;
    const P = this.pos, C = this.col, S = this.side;
    const put = (v, s, w, sg) => {
      const i = this.n++;
      P[i * 3] = v.x + s.x * w * sg; P[i * 3 + 1] = v.y + s.y * w * sg; P[i * 3 + 2] = v.z + s.z * w * sg;
      C[i * 3] = r; C[i * 3 + 1] = g; C[i * 3 + 2] = bl; S[i] = sg;
    };
    put(a, sa, wa, -1); put(a, sa, wa, 1); put(b, sb, wb, 1);
    put(a, sa, wa, -1); put(b, sb, wb, 1); put(b, sb, wb, -1);
  }

  /** Jagged arc from a to b. seed fixes its shape; change the seed to make it crackle. */
  bolt(a, b, { color, width = 0.012, jag = 0.16, depth = 5, seed = 0, power = 1, forks = 2, sag = null, taper = 0.25 }) {
    const n = 1 << depth, P = this._p, len = a.distanceTo(b);
    P[0].copy(a); P[n].copy(b);
    let id = seed * 57.3;
    for (let step = n, amp = len * jag; step > 1; step >>= 1, amp *= 0.54) {
      for (let i = 0; i < n; i += step) {
        const m = P[i + step / 2].addVectors(P[i], P[i + step]).multiplyScalar(0.5);
        m.x += (hash(id++) - 0.5) * 2 * amp; m.y += (hash(id++) - 0.5) * 2 * amp; m.z += (hash(id++) - 0.5) * 2 * amp;
        if (sag && step === n) m.add(sag);
      }
    }
    const pts = P.slice(0, n + 1).map((p) => p.clone());
    const sides = pts.map((p, i) => {
      const t = new THREE.Vector3().subVectors(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)]);
      return t.cross(new THREE.Vector3().subVectors(this.eye, p)).normalize();
    });
    const [r, g, bl] = color;
    for (let i = 0; i < n; i++) {
      const w = (k) => width * 4 * (1 - (1 - taper) * (k / n)) * (0.75 + 0.5 * hash(seed + k * 3.1));
      this._quad(pts[i], pts[i + 1], w(i), w(i + 1), r * power, g * power, bl * power, sides[i], sides[i + 1]);
    }
    for (let f = 0; f < forks; f++) {
      const i = 1 + Math.floor(hash(seed * 3.7 + f * 9.1) * (n - 2));
      const d = new THREE.Vector3().subVectors(b, a).multiplyScalar(0.18 + 0.25 * hash(seed + f * 5.3));
      const l = d.length();
      d.x += (hash(seed + f * 2.3) - 0.5) * l * 2; d.y += (hash(seed + f * 7.9) - 0.5) * l * 2; d.z += (hash(seed + f * 4.1) - 0.5) * l * 2;
      this.bolt(pts[i], d.add(pts[i]), { color, width: width * 0.55, jag: jag * 1.2, depth: Math.max(2, depth - 1), seed: seed + 13.7 * (f + 1), power: power * 0.75, forks: 0, taper: 0.1 });
    }
  }

  end() {
    this.geo.setDrawRange(0, this.n);
    for (const k of ['position', 'color', 'side']) {
      const at = this.geo.attributes[k];
      at.clearUpdateRanges(); at.addUpdateRange(0, this.n * at.itemSize); at.needsUpdate = true;
    }
  }
}
