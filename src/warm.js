import * as THREE from 'three';

// Three.js casts every shadow with one material, and builds it anew whenever a moving, a still and a scattered thing follow each other in an order it has not met. With one for each kind there is nothing left to build.
const SHADE = { skinned: new THREE.MeshDepthMaterial(), scattered: new THREE.MeshDepthMaterial(), still: new THREE.MeshDepthMaterial() };

/**
 * Gets things ready to be drawn before they are first seen. A browser builds a shader, and sends a shape or picture to the graphics card, the first time something is drawn,
 * and the game stands still meanwhile: rubble used to do that at the moment an enemy fell apart. Everything that appears during play has to come through here first.
 */
export class Warmer {
  /** like: the render target the game is drawn into. Shaders differ between that and the screen, so it has to be one of the same kind. */
  constructor(renderer, scene, camera, like) {
    Object.assign(this, { renderer, scene, camera }); this.target = new THREE.WebGLRenderTarget(16, 16, { type: like.texture.type, samples: like.samples });
  }

  _into(fn) { const r = this.renderer, was = r.getRenderTarget(); r.setRenderTarget(this.target); try { return fn(); } finally { r.setRenderTarget(was); } }

  /** Builds the shaders of root, in the background where the browser can, then adds it to the scene and draws it once out of sight, hidden parts and shadows included. */
  async ready(root) {
    root.traverse((o) => { if (o.isMesh && !o.customDepthMaterial && !o.material.alphaToCoverage && !o.material.alphaTest) o.customDepthMaterial = SHADE[o.isSkinnedMesh ? 'skinned' : o.isInstancedMesh ? 'scattered' : 'still']; });
    await this._into(() => this.renderer.compileAsync(root, this.camera, this.scene));
    if (root !== this.scene && !root.parent) this.scene.add(root);
    this._into(() => this._draw(root));
  }

  _draw(root) {
    const undo = [], set = (o, k, v) => { if (o[k] !== v) { undo.push([o, k, o[k]]); o[k] = v; } };
    if (root !== this.scene) for (const o of this.scene.children) if (o !== root && !o.isLight) set(o, 'visible', false);      // the lights stay: how many there are is part of every shader
    root.traverse((o) => { if (o.isLight) return; set(o, 'visible', true); set(o, 'frustumCulled', false); if (o.isSkinnedMesh) set(o, 'castShadow', true); });
    try { this.renderer.render(this.scene, this.camera); } finally { for (const [o, k, v] of undo.reverse()) o[k] = v; }
  }
}
