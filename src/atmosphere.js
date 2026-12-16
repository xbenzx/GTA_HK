import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';

// Physically based sky + image based lighting + sun/moon + stars + shadows.
const PRESETS = {
  golden: {
    elevation: 32, azimuth: 138, turbidity: 2.8, rayleigh: 1.05, mieCoeff: 0.0045, mieG: 0.85,
    exposure: 0.92, sunColor: 0xfff1d6, sunIntensity: 3.6,
    hemiSky: 0x99ccff, hemiGround: 0x4d653a, hemiIntensity: 1.05,
    fog: 0xd0e2f0, fogDensity: 0.00072, night: 0, env: 1.0
  },
  noon: {
    elevation: 58, azimuth: 150, turbidity: 2.2, rayleigh: 0.95, mieCoeff: 0.0038, mieG: 0.82,
    exposure: 0.82, sunColor: 0xfff8ee, sunIntensity: 3.9,
    hemiSky: 0xb2d8ff, hemiGround: 0x5c7246, hemiIntensity: 1.1,
    fog: 0xc8def0, fogDensity: 0.00062, night: 0, env: 1.0
  },
  night: {
    elevation: -7, azimuth: 150, turbidity: 9, rayleigh: 0.45, mieCoeff: 0.004, mieG: 0.75,
    exposure: 1.25, sunColor: 0x8fb4ff, sunIntensity: 1.0, lightElevation: 38, lightAzimuth: 205,
    hemiSky: 0x455c99, hemiGround: 0x1a2033, hemiIntensity: 0.35,
    fog: 0x0b1226, fogDensity: 0.0014, night: 1, env: 0.42
  }
};

function createSunHaloTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 2, 128, 128, 128);
  g.addColorStop(0, 'rgba(255, 252, 240, 1.0)');
  g.addColorStop(0.14, 'rgba(255, 236, 190, 0.75)');
  g.addColorStop(0.4, 'rgba(255, 210, 140, 0.22)');
  g.addColorStop(1, 'rgba(255, 190, 110, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createAtmosphere(renderer, scene, camera) {
  const sky = new Sky();
  sky.scale.setScalar(450000);
  scene.add(sky);
  const su = sky.material.uniforms;

  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 1.2;
  const SHADOW_EXTENT = 40;
  sun.shadow.camera.left = -SHADOW_EXTENT;
  sun.shadow.camera.right = SHADOW_EXTENT;
  sun.shadow.camera.top = SHADOW_EXTENT;
  sun.shadow.camera.bottom = -SHADOW_EXTENT;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 700;
  scene.add(sun);
  scene.add(sun.target);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.5);
  scene.add(hemi);

  scene.fog = new THREE.FogExp2(0xc7b7a4, 0.001);

  // Stars (night only)
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(1800 * 3);
  for (let i = 0; i < 1800; i++) {
    const u = Math.random() * 2 - 1;
    const a = Math.random() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const y = Math.abs(u) * 0.95 + 0.05;
    starPos[i * 3] = Math.cos(a) * s * 1800;
    starPos[i * 3 + 1] = y * 1800;
    starPos[i * 3 + 2] = Math.sin(a) * s * 1800;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xffffff, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  // Additive solar glow halo for crisp sunlit atmosphere (1 draw call)
  const sunHaloMat = new THREE.SpriteMaterial({
    map: createSunHaloTexture(),
    color: 0xfff2d6,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    fog: false
  });
  const sunHalo = new THREE.Sprite(sunHaloMat);
  sunHalo.scale.set(190, 190, 1);
  sunHalo.frustumCulled = false;
  scene.add(sunHalo);

  const pmrem = new THREE.PMREMGenerator(renderer);
  let envTarget = null;

  const state = {
    preset: 'golden',
    night: 0,
    sunDir: new THREE.Vector3(0, 1, 0),
    lightDir: new THREE.Vector3(0, 1, 0),
    sunColor: new THREE.Color(0xffffff),
    onChange: null
  };

  function dirFrom(elevation, azimuth, out) {
    const phi = THREE.MathUtils.degToRad(90 - elevation);
    const theta = THREE.MathUtils.degToRad(azimuth);
    return out.setFromSphericalCoords(1, phi, theta);
  }

  function setPreset(name) {
    const p = PRESETS[name] || PRESETS.golden;
    state.preset = name in PRESETS ? name : 'golden';
    state.night = p.night;

    dirFrom(p.elevation, p.azimuth, state.sunDir);
    su.turbidity.value = p.turbidity;
    su.rayleigh.value = p.rayleigh;
    su.mieCoefficient.value = p.mieCoeff;
    su.mieDirectionalG.value = p.mieG;
    su.sunPosition.value.copy(state.sunDir);

    if (p.lightElevation !== undefined) dirFrom(p.lightElevation, p.lightAzimuth, state.lightDir);
    else state.lightDir.copy(state.sunDir);

    state.sunColor.set(p.sunColor);
    sun.color.set(p.sunColor);
    sun.intensity = p.sunIntensity;
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemiIntensity;

    scene.fog.color.set(p.fog);
    scene.fog.density = p.fogDensity;
    renderer.toneMappingExposure = p.exposure;
    scene.environmentIntensity = p.env;
    starMat.opacity = p.night ? 0.9 : 0;
    sunHalo.visible = !p.night;
    sunHaloMat.opacity = p.elevation > 45 ? 0.58 : 0.78;

    if (envTarget) envTarget.dispose();
    envTarget = pmrem.fromScene(sky);
    scene.environment = envTarget.texture;

    if (state.onChange) state.onChange(state);
  }

  const WORLD_UP = new THREE.Vector3(0, 1, 0);
  const lightBasisRight = new THREE.Vector3();
  const lightBasisUp = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  /** Keep the shadow frustum centred on the player with texel snapping (no shimmer). */
  function update(center) {
    stars.position.copy(camera.position);
    if (sunHalo.visible) {
      sunHalo.position.copy(camera.position).addScaledVector(state.sunDir, 1050);
    }
    const dir = state.lightDir;
    const texel = (SHADOW_EXTENT * 2) / sun.shadow.mapSize.x;
    lightBasisRight.crossVectors(WORLD_UP, dir).normalize();
    lightBasisUp.crossVectors(dir, lightBasisRight).normalize();
    const a = center.dot(lightBasisRight);
    const b = center.dot(lightBasisUp);
    const ra = Math.round(a / texel) * texel;
    const rb = Math.round(b / texel) * texel;
    tmp.copy(center).addScaledVector(lightBasisRight, ra - a).addScaledVector(lightBasisUp, rb - b);
    sun.target.position.copy(tmp);
    sun.position.copy(tmp).addScaledVector(dir, 320);
    sun.target.updateMatrixWorld();
  }

  function setShadowQuality(size) {
    if (sun.shadow.mapSize.x === size) return;
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
  }

  setPreset('golden');

  return { sky, sun, hemi, state, setPreset, update, setShadowQuality, presets: Object.keys(PRESETS) };
}
