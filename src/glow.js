import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bannerTexture } from './glass.js';

/** Where the moon stands. The cathedral's; the other levels have their own. */
export const MOON = new THREE.Vector3(0.60, 0.80, -0.12).normalize();

const COMMON = /* glsl */`
  uniform sampler2D panes; uniform float time, flash, dawn; uniform vec3 moonDir; varying vec3 wp;
  float h2(vec2 p){ p=fract(p*vec2(.1031,.1030)+.07); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*13.7); }
  float n2(vec2 x){ vec2 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
  float flick(float id){ return .86+.09*sin(time*7.3+id*3.1)+.07*sin(time*13.1+id*1.7); }`;
const START = /* glsl */`
  vec3 geometryPosition=-vViewPosition, geometryNormal=normal, geometryViewDir=normalize(vViewPosition), geometryClearcoatNormal=vec3(0.);
  IncidentLight directLight;
  #if NUM_POINT_LIGHTS > 0
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) { getPointLightInfo( pointLights[ i ], geometryPosition, directLight ); RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
    #pragma unroll_loop_end
  #endif
  vec3 N=inverseTransformDirection(normal,viewMatrix); float grime=.72+.56*n2(wp.xz*.35+wp.y*.4)*n2(vec2(wp.x+wp.z,wp.y)*1.3+4.)*1.5;
`;
const SHADOW = /* glsl */`
        #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
          DirectionalLightShadow ds=directionalLightShadows[0]; float shade=getShadow(directionalShadowMap[0],ds.shadowMapSize,ds.shadowIntensity,ds.shadowBias,ds.shadowRadius,vDirectionalShadowCoord[0]); lit*=mix(.42,1.,shade);
        #endif
`;

/**
 * Cheap stone: textures, the few moving point lights, and whatever a level's own GLSL says its candles and moon do.
 * light: functions. shade: must declare `vec3 lit`. ground: extra lines for a floor, which add their colour themselves.
 */
export function litStone(shared, textures, { key, light, shade, ground = null }) {
  const m = new THREE.MeshLambertMaterial({ ...textures, vertexColors: !ground, side: THREE.FrontSide }); m.normalScale.setScalar(0.5);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}${light}`).replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', '')
      .replace('#include <lights_fragment_begin>', START + shade + (ground ? SHADOW + ground : 'reflectedLight.indirectDiffuse+=diffuseColor.rgb*lit*grime;'));
  };
  m.customProgramCacheKey = () => `${key}-${ground ? 'floor' : 'wall'}`; return m;
}

/** Stained glass. panes: [{ geo, F: wall frame, region of the picture, d: how deep it sits, glow }]. rose: a uniform that dims or lifts the rose windows alone. */
export function glassMesh(panes, shared, rose = { value: 1 }) {
  const list = panes.map(({ geo, F, region: [a, b, c, e], d, glow }) => {
    const g = geo, uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, a + uv.getX(i) * (c - a), b + uv.getY(i) * (e - b)); g.translate(0, 0, d).applyMatrix4(F); g.setAttribute('glow', new THREE.Float32BufferAttribute(new Array(uv.count).fill(glow), 1)); return g;
  });
  return new THREE.Mesh(mergeGeometries(list), new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { panes: shared.panes, flash: shared.flash, dawn: shared.dawn, rose },
    vertexShader: 'attribute float glow; varying vec2 u; varying float g, far; void main(){ u=uv; g=glow; vec4 m=viewMatrix*vec4(position,1.); far=length(m.xyz); gl_Position=projectionMatrix*m; }',
    fragmentShader: 'uniform sampler2D panes; uniform float flash, rose, dawn; varying vec2 u; varying float g, far; void main(){ vec3 c=texture2D(panes,u).rgb; c=c*g*(1.9+flash*4.)+c*c*flash*2.; if(u.x>.5) c*=rose; c*=1.+dawn*vec3(1.1,.75,.35); gl_FragColor=vec4(mix(vec3(.030,.036,.070),c,exp(-far*.008)),1.); }' }));
}

/** Swaying banners. spots: [x, z, side the wall is on, top], top being the height of the rod. */
export function bannerMesh(spots, material) {
  const list = spots.map(([x, z, s, top]) => new THREE.PlaneGeometry(1.9, 7.6, 4, 12).translate(0, top - 3.8, 0).applyMatrix4(new THREE.Matrix4().makeRotationY(-s * Math.PI / 2).setPosition(x, 0, z)));
  const m = material({ map: bannerTexture() }), g = mergeGeometries(list), base = m.onBeforeCompile, key = m.customProgramCacheKey(); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1.7), 3)); m.alphaTest = 0.5; m.side = THREE.DoubleSide;
  m.onBeforeCompile = (s) => { base(s); s.vertexShader = s.vertexShader.replace('varying vec3 wp;', 'varying vec3 wp; uniform float time;').replace('#include <begin_vertex>\n', '#include <begin_vertex>\nfloat loose=(1.-uv.y); transformed.x+=-sign(position.x)*(.10+loose*(.16+.16*sin(time*1.1+position.z+loose*4.)));\n'); }; m.customProgramCacheKey = () => `${key}-banner`;
  const rods = mergeGeometries(spots.map(([x, z, s, top]) => new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6).rotateX(Math.PI / 2).translate(x - s * 0.1, top, z)));
  return [new THREE.Mesh(g, m), new THREE.Mesh(rods, new THREE.MeshBasicMaterial({ color: 0x3a2a12 }))];
}

/** Every flame of a level in one draw. flames: [x, y, z, size, hue], hue being 0 for fire, 1 violet, 2 jade. px follows the screen height. */
export function flameMesh(flames, shared, px) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(flames.flatMap(([x, y, z]) => [x, y, z]), 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(flames.map((f) => f[3]), 1)); g.setAttribute('violet', new THREE.Float32BufferAttribute(flames.map((f) => f[4] ?? 0), 1));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: shared.time, px },
    vertexShader: 'attribute float size, violet; uniform float time,px; varying float f, v; void main(){ v=violet; vec4 m=viewMatrix*vec4(position,1.); f=.8+.2*sin(time*11.+position.x*31.+position.z*17.)*sin(time*7.+position.y*23.); gl_Position=projectionMatrix*m; gl_PointSize=min(260.,px*58.*size/max(.3,-m.z)); }',
    fragmentShader: 'varying float f, v; void main(){ vec2 p=(gl_PointCoord-.5)*2.; float y=-p.y; float halo=pow(max(0.,1.-length(p)),2.2)*.30; vec2 q=vec2(p.x*(5.2+3.*max(0.,y)*2.),(y-.05)*(y>0.05?2.7/f:4.6)); float core=smoothstep(1.,.25,length(q)); gl_FragColor=vec4(((v>1.5?vec3(.20,1.25,.62):mix(vec3(1.6,.60,.16),vec3(.75,.28,1.7),v))*halo+(v>1.5?vec3(.85,2.5,1.55):mix(vec3(2.6,1.55,.55),vec3(1.5,.75,2.6),v))*core)*f,1.); }' }));
  m.renderOrder = 3; m.frustumCulled = false; return m;
}

/** Shafts of light hanging in the dust. beams: [{ a, b: ends of the opening, dir: towards the light, len, c: colour }]. level: a uniform for how bright they are. */
export function beamMesh(beams, shared, level = { value: 1 }) {
  const pos = [], uv = [], col = [], nor = [], idx = [], side = new THREE.Vector3();
  for (const { a, b, dir, len, c } of beams) { const n = pos.length / 3; side.subVectors(b, a).cross(dir).normalize(); for (const [p, u] of [[a, 0], [b, 1]]) for (const v of [0, 1]) { pos.push(p.x - dir.x * len * v, p.y - dir.y * len * v, p.z - dir.z * len * v); uv.push(u, v); col.push(...c); nor.push(side.x, side.y, side.z); } idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  // along its edges a graphics card can sample a beam slightly outside itself, so u is held to 0..1: a root of anything below zero is not a number, and draws as a black line
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: shared.time, flash: shared.flash, dawn: shared.dawn, level },
    vertexShader: 'attribute vec3 color; varying vec3 c, w, n; varying vec2 u; void main(){ c=color; n=normal; u=uv; w=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 c, w, n; varying vec2 u; uniform float time, flash, level, dawn; void main(){ vec3 v=w-cameraPosition; float x=clamp(u.x,0.,1.), y=clamp(u.y,0.,1.), d=max(length(v),.01), face=abs(dot(n,v/d)); float s=.86+.14*sin(x*17.+sin(x*31.)*1.1+time*.08); float a=pow(max(0.,sin(x*3.14159)),1.7)*s*mix(1.,.12,y)*smoothstep(0.,.06,y)*smoothstep(.05,.6,face)*smoothstep(1.5,9.,d)*(1.-smoothstep(.8,1.,y)); gl_FragColor=vec4(mix(c,dot(c,vec3(.6))*vec3(2.6,1.55,.62),dawn)*a*level*(.16+flash*.5),1.); }' }));
  m.renderOrder = 2; m.frustumCulled = false; return m;
}
