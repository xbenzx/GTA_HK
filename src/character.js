import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fabricSet, rng } from './textures.js';

function bakeGroupByMaterial(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  const toRemove = [];
  const invRoot = new THREE.Matrix4().copy(group.matrixWorld).invert();

  for (const child of group.children) {
    if (!child.isMesh || !child.geometry || !child.material || Array.isArray(child.material)) continue;
    toRemove.push(child);
    let g = child.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') g.deleteAttribute(key);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    }
    const rel = new THREE.Matrix4().multiplyMatrices(invRoot, child.matrixWorld);
    g.applyMatrix4(rel);
    const mat = child.material;
    if (!buckets.has(mat)) buckets.set(mat, { geos: [], shadow: child.castShadow });
    const b = buckets.get(mat);
    b.geos.push(g);
    if (child.castShadow) b.shadow = true;
  }

  for (const c of toRemove) {
    group.remove(c);
    c.geometry.dispose();
  }
  for (const [mat, b] of buckets.entries()) {
    const merged = mergeGeometries(b.geos, false);
    if (merged) {
      const m = new THREE.Mesh(merged, mat);
      m.castShadow = b.shadow;
      m.receiveShadow = true;
      group.add(m);
    }
  }
}

export const OUTFIT_TOPS = [
  { id: 'bomber', name: 'Leather Bomber', fabric: 'leather' },
  { id: 'suit', name: 'Triad Blazer', fabric: 'wool' },
  { id: 'hoodie', name: 'Knit Hoodie', fabric: 'knit' },
  { id: 'hawaiian', name: 'Open Shirt', fabric: 'cotton' },
  { id: 'vest', name: 'Tactical Vest', fabric: 'ripstop' }
];

export const OUTFIT_BOTTOMS = [
  { id: 'cargo', name: 'Cargo Pants', color: 0x2a2e36, fabric: 'ripstop' },
  { id: 'jeans', name: 'Dark Denim', color: 0x1e2b3e, fabric: 'denim' },
  { id: 'slacks', name: 'Tailored Slacks', color: 0x191c24, fabric: 'wool' },
  { id: 'track', name: 'Street Track', color: 0x261e38, fabric: 'cotton' }
];

export const OUTFIT_COLORS = [
  { id: 'charcoal', hex: 0x2c3038, css: '#2c3038' },
  { id: 'pink', hex: 0xff2a85, css: '#ff2a85' },
  { id: 'cyan', hex: 0x00b4d8, css: '#00b4d8' },
  { id: 'olive', hex: 0x4a5d46, css: '#4a5d46' },
  { id: 'crimson', hex: 0xb81d33, css: '#b81d33' },
  { id: 'sand', hex: 0xc2a882, css: '#c2a882' },
  { id: 'ivory', hex: 0xe9ecef, css: '#e9ecef' }
];

export const ACCESSORIES = [
  { id: 'none', name: 'None' },
  { id: 'shades', name: 'Sunglasses' },
  { id: 'cap', name: 'Street Cap' }
];

export const MODEL_STYLES = [
  { id: 'custom', name: 'High-Poly Street' },
  { id: 'michelle', name: 'HD Michelle' },
  { id: 'xbot', name: 'HD Agent' },
  { id: 'soldier', name: 'HD Tactical' }
];

// ---------------------------------------------------------------------------
// High-resolution cached textures (skin, hair, sneaker, floral open shirt)
// ---------------------------------------------------------------------------
function createHiResSkinTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const col = new THREE.Color(baseHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 512);

  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 260);
  grad.addColorStop(0, `rgba(${Math.min(255, r + 18)},${Math.max(0, g + 2)},${Math.max(0, b - 4)},0.32)`);
  grad.addColorStop(1, `rgba(${Math.max(0, r - 22)},${Math.max(0, g - 26)},${Math.max(0, b - 24)},0.25)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const rnd = rng(baseHex & 0xffff);
  for (let i = 0; i < 4200; i++) {
    const v = rnd() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},0.022)`;
    ctx.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHiResHairTexture(baseHex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  const col = new THREE.Color(baseHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);
  ctx.fillStyle = `rgb(${r},${g},${b})`;
  ctx.fillRect(0, 0, 512, 512);

  for (let x = 0; x < 512; x += 2) {
    const d = ((x * 37) % 44) - 22;
    ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r + d))},${Math.min(255, Math.max(0, g + d))},${Math.min(255, Math.max(0, b + d))})`;
    ctx.fillRect(x, 0, 1, 512);
  }
  const sheen = ctx.createLinearGradient(0, 140, 0, 260);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,245,235,0.22)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 140, 512, 120);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createSneakerTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f3f5f8';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 464);

  // Subtle side athletic swoosh stripe
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(40, 360, 432, 26);

  ctx.fillStyle = '#94a3b8';
  for (let y = 120; y <= 320; y += 50) {
    ctx.beginPath();
    ctx.arc(210, y, 8, 0, Math.PI * 2);
    ctx.arc(302, y, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(210, y);
    ctx.lineTo(302, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTropicalShirtTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8edf2';
  ctx.fillRect(0, 0, 512, 512);
  const r = rng(904);
  for (let i = 0; i < 42; i++) {
    const cx = r() * 512;
    const cy = r() * 512;
    const rad = 18 + r() * 24;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(r() * Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(20,30,45,0.28)';
    for (let p = 0; p < 5; p++) {
      ctx.rotate((Math.PI * 2) / 5);
      ctx.beginPath();
      ctx.ellipse(rad * 0.5, 0, rad * 0.45, rad * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

const HI_RES_SNEAKER_TEX = createSneakerTexture();
const TROPICAL_SHIRT_TEX = createTropicalShirtTexture();
const SKIN_TEX_CACHE = new Map();
const HAIR_TEX_CACHE = new Map();

function getSkinTex(hex) {
  if (!SKIN_TEX_CACHE.has(hex)) SKIN_TEX_CACHE.set(hex, createHiResSkinTexture(hex));
  return SKIN_TEX_CACHE.get(hex);
}
function getHairTex(hex) {
  if (!HAIR_TEX_CACHE.has(hex)) HAIR_TEX_CACHE.set(hex, createHiResHairTexture(hex));
  return HAIR_TEX_CACHE.get(hex);
}

function createAnatomicalLathe(profilePoints, radialSegments = 40, curveSteps = 30) {
  const pts = profilePoints.map(([r, y]) => new THREE.Vector2(r, y));
  const spline = new THREE.SplineCurve(pts);
  return new THREE.LatheGeometry(spline.getPoints(curveSteps), radialSegments);
}

// ---------------------------------------------------------------------------
// Shared Modular Accessories & Outfit Details (works on BOTH Custom & GLB)
// ---------------------------------------------------------------------------
function buildSunglassesGroup() {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0b0e14, metalness: 0.88, roughness: 0.16 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x050912,
    metalness: 0.92,
    roughness: 0.06,
    envMapIntensity: 1.5
  });

  for (const sx of [-1, 1]) {
    const rim = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.032, 0.014, 3, 0.008), frameMat);
    rim.position.set(sx * 0.036, 0, 0);
    g.add(rim);

    const lens = new THREE.Mesh(new RoundedBoxGeometry(0.048, 0.025, 0.015, 2, 0.006), lensMat);
    lens.position.set(sx * 0.036, 0, 0.002);
    g.add(lens);

    const temple = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.007, 0.105), frameMat);
    temple.position.set(sx * 0.064, 0.004, -0.052);
    g.add(temple);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.01), frameMat);
  bridge.position.set(0, 0.007, 0.003);
  g.add(bridge);
  return g;
}

function buildStreetCapGroup(capMat, brimMat) {
  const g = new THREE.Group();
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.114, 32, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
    capMat
  );
  crown.scale.set(0.94, 0.96, 1.04);
  g.add(crown);

  const button = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), brimMat);
  button.position.set(0, 0.109, 0);
  g.add(button);

  const visor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.108, 0.118, 0.011, 28, 1, false, -Math.PI * 0.42, Math.PI * 0.84),
    brimMat
  );
  visor.position.set(0, 0.012, 0.054);
  visor.rotation.x = 0.14;
  g.add(visor);
  return g;
}

function buildTopDetailOverlay(topId, jacketMat, trimMat, silverMat, shirtMat, scale = 1) {
  const g = new THREE.Group();
  if (topId === 'vest') {
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.24 * scale, 0.25, 0.22, 3, 0.025), jacketMat);
    g.add(plate);
    for (const sx of [-0.072 * scale, 0, 0.072 * scale]) {
      const pouch = new THREE.Mesh(new RoundedBoxGeometry(0.055, 0.088, 0.036, 2, 0.008), trimMat);
      pouch.position.set(sx, -0.045, 0.112);
      g.add(pouch);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.008), silverMat);
      clasp.position.set(sx, -0.02, 0.132);
      g.add(clasp);
    }
    for (const sx of [-0.085 * scale, 0.085 * scale]) {
      const strap = new THREE.Mesh(new RoundedBoxGeometry(0.042, 0.05, 0.19, 2, 0.01), trimMat);
      strap.position.set(sx, 0.135, 0);
      g.add(strap);
    }
  } else if (topId === 'hoodie') {
    const cowl = new THREE.Mesh(new THREE.TorusGeometry(0.105 * scale, 0.034, 14, 28), jacketMat);
    cowl.rotation.x = Math.PI / 2 - 0.34;
    cowl.position.set(0, 0.145, -0.02);
    g.add(cowl);
    const backHood = new THREE.Mesh(new RoundedBoxGeometry(0.18 * scale, 0.11, 0.09, 3, 0.03), jacketMat);
    backHood.position.set(0, 0.115, -0.095);
    backHood.rotation.x = 0.25;
    g.add(backHood);
    for (const sx of [-0.028, 0.028]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), trimMat);
      cord.position.set(sx, 0.06, 0.118);
      g.add(cord);
      const aglet = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.018, 8), silverMat);
      aglet.position.set(sx, -0.012, 0.118);
      g.add(aglet);
    }
  } else if (topId === 'suit') {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.20, 0.014), trimMat);
    tie.position.set(0, 0.01, 0.108);
    g.add(tie);
    const tiePin = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.007, 0.018), silverMat);
    tiePin.position.set(0, 0.03, 0.112);
    g.add(tiePin);
    for (const sx of [-1, 1]) {
      const lapel = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.21, 0.024, 2, 0.008), jacketMat);
      lapel.position.set(sx * 0.055 * scale, 0.045, 0.102);
      lapel.rotation.z = sx * 0.22;
      lapel.rotation.y = -sx * 0.14;
      g.add(lapel);
    }
  } else if (topId === 'hawaiian') {
    for (const sx of [-1, 1]) {
      const collar = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.09, 0.022, 2, 0.006), shirtMat || jacketMat);
      collar.position.set(sx * 0.052 * scale, 0.125, 0.092);
      collar.rotation.z = sx * 0.45;
      collar.rotation.x = 0.28;
      g.add(collar);
    }
  } else {
    // Bomber ribbed collar + central metallic zipper strip
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.088 * scale, 0.022, 12, 24, Math.PI * 1.45), trimMat);
    collar.rotation.x = Math.PI / 2 + 0.15;
    collar.rotation.z = -Math.PI * 0.725;
    collar.position.set(0, 0.155, -0.005);
    g.add(collar);
    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.28, 0.012), silverMat);
    zip.position.set(0, -0.005, 0.106);
    g.add(zip);
  }
  return g;
}

// ---------------------------------------------------------------------------
// Cached GLB loader + Skin-Weight Garment Mask + Mixamo Clip Retargeting
// ---------------------------------------------------------------------------
const gltfLoader = new GLTFLoader();
const glbCache = new Map();

function normalizeMixamoBone(name) {
  return name.replace(/^mixamorig[:_]?/i, '').toLowerCase();
}

function tagGlbGarmentMasks(root) {
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh || !mesh.geometry || !mesh.skeleton) return;
    const geo = mesh.geometry;
    const pos = geo.attributes.position;
    const si = geo.attributes.skinIndex;
    const sw = geo.attributes.skinWeight;
    if (!pos || !si || !sw) return;

    const bones = mesh.skeleton.bones;
    const maskArr = new Float32Array(pos.count * 2);

    for (let i = 0; i < pos.count; i++) {
      let topW = 0;
      let botW = 0;
      let excW = 0;

      for (let k = 0; k < 4; k++) {
        const w = sw.getComponent(i, k);
        if (w <= 0.001) continue;
        const b = bones[si.getComponent(i, k)];
        if (!b) continue;
        const bn = normalizeMixamoBone(b.name);
        if (bn.includes('head') || bn.includes('neck') || bn.includes('hand') || bn.includes('thumb') || bn.includes('index') || bn.includes('middle') || bn.includes('ring') || bn.includes('pinky') || bn.includes('foot') || bn.includes('toe')) {
          excW += w;
        } else if (bn.includes('upleg') || bn === 'leftleg' || bn === 'rightleg' || bn === 'hips') {
          botW += w;
        } else if (bn.includes('spine') || bn.includes('shoulder') || bn.includes('arm') || bn.includes('forearm')) {
          topW += w;
        }
      }

      if (excW > 0.35) {
        topW = 0;
        botW = 0;
      }
      maskArr[i * 2] = Math.min(1, topW);
      maskArr[i * 2 + 1] = Math.min(1, botW);
    }

    geo.setAttribute('aGarmentMask', new THREE.BufferAttribute(maskArr, 2));
  });
}

function loadGlb(name) {
  if (!glbCache.has(name)) {
    glbCache.set(
      name,
      new Promise((resolve, reject) => {
        gltfLoader.load(
          `./assets/hd/${name}.glb`,
          (gltf) => {
            const root = gltf.scene;
            root.updateMatrixWorld(true);
            const box = new THREE.Box3().setFromObject(root);
            const size = new THREE.Vector3();
            box.getSize(size);
            const targetH = name === 'Michelle' ? 1.68 : 1.78;
            const s = size.y > 0.01 ? targetH / size.y : 1;
            root.scale.multiplyScalar(s);
            root.updateMatrixWorld(true);

            const nbox = new THREE.Box3().setFromObject(root);
            const ctr = new THREE.Vector3();
            nbox.getCenter(ctr);
            root.position.x -= ctr.x;
            root.position.z -= ctr.z;
            root.position.y -= nbox.min.y;
            root.updateMatrixWorld(true);

            root.traverse((c) => {
              if (c.isMesh) {
                c.castShadow = true;
                c.receiveShadow = true;
                c.frustumCulled = false;
                if (c.material && c.material.map) c.material.map.colorSpace = THREE.SRGBColorSpace;
              } else if (c.isBone && name !== 'Xbot') {
                // Strip Mixamo colons so PropertyBinding resolves every animation track reliably
                c.name = `mixamorig_${normalizeMixamoBone(c.name)}`;
              }
            });

            tagGlbGarmentMasks(root);
            resolve({ scene: root, animations: gltf.animations || [] });
          },
          undefined,
          (err) => reject(err)
        );
      })
    );
  }
  return glbCache.get(name);
}

// Preload all rigged GLBs at startup
loadGlb('Soldier').catch(() => {});
loadGlb('Xbot').catch(() => {});
loadGlb('Michelle').catch(() => {});

function findClip(clips, names) {
  for (const n of names) {
    const c = clips.find((k) => k.name.toLowerCase() === n.toLowerCase());
    if (c) return c;
  }
  return null;
}

const retargetCache = new Map();

function retargetMixamoClip(targetRoot, sourceRoot, clip) {
  if (!clip || !clip.duration) return null;

  targetRoot.updateMatrixWorld(true);
  sourceRoot.updateMatrixWorld(true);

  const srcByNorm = new Map();
  const srcRestWorldInv = new Map();
  sourceRoot.traverse((o) => {
    if (!o.isBone) return;
    const norm = normalizeMixamoBone(o.name);
    if (!srcByNorm.has(norm)) {
      srcByNorm.set(norm, o);
      srcRestWorldInv.set(norm, o.getWorldQuaternion(new THREE.Quaternion()).invert());
    }
  });

  const tgtBones = [];
  const tgtRestWorld = new Map();
  targetRoot.traverse((o) => {
    if (!o.isBone) return;
    const norm = normalizeMixamoBone(o.name);
    if (srcByNorm.has(norm)) {
      tgtBones.push({ bone: o, norm });
      tgtRestWorld.set(norm, o.getWorldQuaternion(new THREE.Quaternion()));
    }
  });
  if (tgtBones.length === 0) return null;

  const numSteps = Math.max(8, Math.round(clip.duration * 30));
  const times = new Float32Array(numSteps + 1);
  const trackMap = new Map();
  for (const { bone } of tgtBones) {
    trackMap.set(bone.name, new Float32Array((numSteps + 1) * 4));
  }

  const srcMixer = new THREE.AnimationMixer(sourceRoot);
  const srcAct = srcMixer.clipAction(clip);
  srcAct.play();

  const wSrc = new THREE.Quaternion();
  const qDeltaWorld = new THREE.Quaternion();
  const wTgtDesired = new THREE.Quaternion();
  const wParent = new THREE.Quaternion();
  const qLocal = new THREE.Quaternion();
  const computedWorld = new Map();

  for (let f = 0; f <= numSteps; f++) {
    const t = (f / numSteps) * clip.duration;
    times[f] = t;
    srcMixer.setTime(t);
    sourceRoot.updateMatrixWorld(true);
    computedWorld.clear();

    for (const { bone, norm } of tgtBones) {
      const srcBone = srcByNorm.get(norm);
      srcBone.getWorldQuaternion(wSrc);
      qDeltaWorld.multiplyQuaternions(wSrc, srcRestWorldInv.get(norm));
      wTgtDesired.multiplyQuaternions(qDeltaWorld, tgtRestWorld.get(norm)).normalize();
      computedWorld.set(bone, wTgtDesired.clone());

      const parentCached = computedWorld.get(bone.parent);
      if (parentCached) {
        wParent.copy(parentCached);
      } else if (bone.parent) {
        bone.parent.getWorldQuaternion(wParent);
      } else {
        wParent.identity();
      }

      qLocal.copy(wParent).invert().multiply(wTgtDesired).normalize();

      const arr = trackMap.get(bone.name);
      const off = f * 4;
      if (f > 0) {
        const dot =
          arr[off - 4] * qLocal.x +
          arr[off - 3] * qLocal.y +
          arr[off - 2] * qLocal.z +
          arr[off - 1] * qLocal.w;
        if (dot < 0) {
          qLocal.x = -qLocal.x;
          qLocal.y = -qLocal.y;
          qLocal.z = -qLocal.z;
          qLocal.w = -qLocal.w;
        }
      }
      arr[off] = qLocal.x;
      arr[off + 1] = qLocal.y;
      arr[off + 2] = qLocal.z;
      arr[off + 3] = qLocal.w;
    }
  }

  srcMixer.stopAllAction();

  const tracks = [];
  for (const [boneName, values] of trackMap.entries()) {
    tracks.push(new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values));
  }
  return tracks.length > 0 ? new THREE.AnimationClip(clip.name, clip.duration, tracks) : null;
}

function getRetargetedClips(targetGlb, asset, xbotAsset) {
  if (!retargetCache.has(targetGlb)) {
    const tmpTarget = SkeletonUtils.clone(asset.scene);
    if (targetGlb === 'Soldier') tmpTarget.rotation.y = Math.PI;
    tmpTarget.updateMatrixWorld(true);
    const tmpSource = SkeletonUtils.clone(xbotAsset.scene);
    tmpSource.updateMatrixWorld(true);
    retargetCache.set(targetGlb, {
      idle: retargetMixamoClip(tmpTarget, tmpSource, findClip(xbotAsset.animations, ['idle'])),
      walk: retargetMixamoClip(tmpTarget, tmpSource, findClip(xbotAsset.animations, ['walk'])),
      run: retargetMixamoClip(tmpTarget, tmpSource, findClip(xbotAsset.animations, ['run']))
    });
  }
  return retargetCache.get(targetGlb);
}

function customizeGlbMaterial(mat, modelMode, topColorHex, botColorHex, topId, isVisor = false) {
  const cMat = mat.clone();
  if (isVisor) {
    cMat.color.setHex(topColorHex);
    cMat.metalness = 0.92;
    cMat.roughness = 0.14;
    cMat.emissive = new THREE.Color(topColorHex);
    cMat.emissiveIntensity = 0.35;
    return cMat;
  }

  const patternIdx =
    topId === 'suit' ? 1.0 :
    topId === 'hoodie' ? 2.0 :
    topId === 'hawaiian' ? 3.0 :
    topId === 'vest' ? 4.0 : 0.0;

  if (modelMode === 2) {
    cMat.roughness = topId === 'bomber' ? 0.28 : topId === 'vest' ? 0.55 : 0.42;
    cMat.metalness = topId === 'bomber' ? 0.48 : 0.32;
  }

  const topCol = new THREE.Color(topColorHex);
  const botCol = new THREE.Color(botColorHex);

  cMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTopColor = { value: topCol };
    shader.uniforms.uBotColor = { value: botCol };
    shader.uniforms.uModelMode = { value: modelMode };
    shader.uniforms.uPattern = { value: patternIdx };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aGarmentMask;\nvarying vec2 vGarmentMask;\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGarmentMask = aGarmentMask;\nvObjPos = position;');

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGarmentMask;\nvarying vec3 vObjPos;\nuniform vec3 uTopColor;\nuniform vec3 uBotColor;\nuniform float uModelMode;\nuniform float uPattern;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          float pat = 1.0;
          if (uPattern > 0.5 && uPattern < 1.5) {
            pat = 0.88 + 0.12 * step(0.65, fract(vObjPos.x * 16.0));
          } else if (uPattern >= 1.5 && uPattern < 2.5) {
            pat = 0.90 + 0.10 * sin(vObjPos.y * 55.0) * sin(vObjPos.x * 55.0);
          } else if (uPattern >= 2.5 && uPattern < 3.5) {
            pat = 0.82 + 0.24 * sin(vObjPos.x * 14.0 + vObjPos.y * 10.0) * cos(vObjPos.z * 14.0);
          } else if (uPattern >= 3.5) {
            pat = 0.86 + 0.14 * step(0.45, fract(vObjPos.y * 12.0));
          }

          if (uModelMode < 0.5) {
            // Michelle: preserve brown skin/face/hair & sneakers; recolor neutral crop top + yellow pants
            float mx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
            float mn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float chroma = mx - mn;
            float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            bool isSkin = (diffuseColor.r > diffuseColor.b + 0.085) && (diffuseColor.r > diffuseColor.g) && (diffuseColor.b < 0.36) && (diffuseColor.g < 0.42);
            if (!isSkin && vGarmentMask.x > 0.45 && chroma < 0.16 && luma > 0.05) {
              float shade = clamp(luma * 1.45 + 0.25, 0.28, 1.15);
              diffuseColor.rgb = mix(diffuseColor.rgb, uTopColor * shade * pat, 0.88);
            } else if (!isSkin && vGarmentMask.y > 0.45 && ((diffuseColor.r + diffuseColor.g) * 0.5 - diffuseColor.b > 0.14 || chroma < 0.14) && luma > 0.08) {
              float shade = clamp(luma * 1.05 + 0.28, 0.32, 1.08);
              diffuseColor.rgb = mix(diffuseColor.rgb, uBotColor * shade, 0.92);
            }
          } else if (uModelMode < 1.5) {
            // Soldier: preserve dark straps & pouches while tinting armor + trousers cleanly
            float luma = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
            float maskW = smoothstep(0.06, 0.24, luma);
            float shade = clamp(luma * 1.45 + 0.25, 0.28, 1.18);
            if (vGarmentMask.x > 0.45) {
              diffuseColor.rgb = mix(diffuseColor.rgb, uTopColor * shade * pat, 0.86 * maskW);
            } else if (vGarmentMask.y > 0.45) {
              diffuseColor.rgb = mix(diffuseColor.rgb, uBotColor * shade, 0.86 * maskW);
            }
          } else {
            // Xbot plates: independent top + bottom coloring with fabric shading
            float topW = vGarmentMask.x;
            float botW = vGarmentMask.y;
            float sumW = topW + botW;
            if (sumW > 0.1) {
              vec3 cMix = (uTopColor * pat * topW + uBotColor * botW) / sumW;
              diffuseColor.rgb = cMix * 0.92;
            } else {
              diffuseColor.rgb = uTopColor * pat * 0.85;
            }
          }
        }`
      );
  };
  cMat.needsUpdate = true;
  return cMat;
}

/** Attach an accessory or garment overlay onto a GLB bone using exact bind-pose world coordinates. */
function mountWorldAlignedToBone(bone, cloneRoot, attachment, worldPos, extraEulerX = 0) {
  if (!bone || !attachment) return;
  cloneRoot.updateMatrixWorld(true);
  const localPos = bone.worldToLocal(worldPos.clone());
  const qBone = new THREE.Quaternion();
  bone.getWorldQuaternion(qBone);
  const qRoot = new THREE.Quaternion();
  cloneRoot.getWorldQuaternion(qRoot);
  const relQuat = qBone.invert().multiply(qRoot);
  const sBone = new THREE.Vector3();
  bone.getWorldScale(sBone);

  const holder = new THREE.Group();
  holder.position.copy(localPos);
  holder.quaternion.copy(relQuat);
  holder.scale.set(
    1 / Math.max(0.002, Math.abs(sBone.x)),
    1 / Math.max(0.002, Math.abs(sBone.y)),
    1 / Math.max(0.002, Math.abs(sBone.z))
  );
  if (extraEulerX) attachment.rotation.x = extraEulerX;
  holder.add(attachment);
  bone.add(holder);
}

const _tmpV1 = new THREE.Vector3();
const _tmpQ1 = new THREE.Quaternion();
const _tmpQ2 = new THREE.Quaternion();
const _tmpQ3 = new THREE.Quaternion();

function rotateBoneWorld(bone, refRoot, worldAxis, angleRad) {
  if (!bone || !bone.parent || Math.abs(angleRad) < 1e-4) return;
  bone.parent.updateMatrixWorld(true);
  const ax = _tmpV1.copy(worldAxis).transformDirection(refRoot.matrixWorld).normalize();
  _tmpQ1.setFromAxisAngle(ax, angleRad);
  bone.parent.getWorldQuaternion(_tmpQ2);
  _tmpQ3.copy(_tmpQ2).invert().multiply(_tmpQ1).multiply(_tmpQ2);
  bone.quaternion.premultiply(_tmpQ3);
}

// ---------------------------------------------------------------------------
// Character Rig Factory (High-Poly Jointed Streetwear + Fixed & Customizable GLBs)
// ---------------------------------------------------------------------------
export function createCharacterRig(config = {}) {
  const gender = config.gender || 'female';
  const topId = config.top || 'bomber';
  const bottomId = config.bottom || 'cargo';
  const accentColor = config.color ?? 0x2c3038;
  const accessory = config.accessory || 'none';
  const modelStyle = config.modelStyle || 'custom';
  const isFem = gender === 'female';
  const skinHex = config.skinTone ?? (isFem ? 0xeec4ad : 0xdfae90);

  const topObj = OUTFIT_TOPS.find((t) => t.id === topId) || OUTFIT_TOPS[0];
  const bottomObj = OUTFIT_BOTTOMS.find((b) => b.id === bottomId) || OUTFIT_BOTTOMS[0];
  const topFab = fabricSet(topObj.fabric);
  const botFab = fabricSet(bottomObj.fabric);
  const teeFab = fabricSet('cotton');

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const customGroup = new THREE.Group();
  bodyPivot.add(customGroup);

  const glbGroup = new THREE.Group();
  bodyPivot.add(glbGroup);

  let mixer = null;
  let actions = null;
  let activeAction = null;
  let glbBones = null;
  let glbDriveBlend = 0;

  const targetGlb =
    modelStyle === 'soldier' ? 'Soldier' :
    modelStyle === 'xbot' ? 'Xbot' :
    modelStyle === 'michelle' ? 'Michelle' :
    null;

  if (targetGlb) {
    // Wait cleanly for GLB so cached models never flash low-poly placeholder frames
    customGroup.visible = false;
    Promise.all([
      loadGlb(targetGlb),
      loadGlb('Xbot')
    ])
      .then(([asset, xbotAsset]) => {
        const clone = SkeletonUtils.clone(asset.scene);

        // Apply gender silhouette scaling across GLBs so Kai/Mei toggle works everywhere
        if (targetGlb !== 'Michelle') {
          const gScaleY = isFem ? 0.945 : 1.015;
          const gScaleXZ = isFem ? 0.91 : 1.02;
          clone.scale.multiply(new THREE.Vector3(gScaleXZ, gScaleY, gScaleXZ));
        } else if (!isFem) {
          clone.scale.multiply(new THREE.Vector3(1.06, 1.04, 1.05));
        }

        // Rotate Soldier 180 deg BEFORE world-matrix measurement and retargeting so forward = +Z
        if (targetGlb === 'Soldier') {
          clone.rotation.y = Math.PI;
        }
        clone.updateMatrixWorld(true);

        const modelMode = targetGlb === 'Michelle' ? 0.0 : targetGlb === 'Soldier' ? 1.0 : 2.0;

        // Apply custom clothing shader + material styling on EVERY GLB mesh
        clone.traverse((c) => {
          if (c.isMesh && c.material) {
            const matName = (c.material.name || '').toLowerCase();
            if (targetGlb === 'Xbot' && matName.includes('joints')) {
              c.material = c.material.clone();
              c.material.color.setHex(0x161922);
              c.material.roughness = 0.34;
              c.material.metalness = 0.85;
            } else {
              const isVisor = targetGlb === 'Soldier' && matName.includes('visor');
              c.material = customizeGlbMaterial(
                c.material,
                modelMode,
                accentColor,
                bottomObj.color,
                topId,
                isVisor
              );
            }
          }
        });

        // Locate standard Mixamo bones on the cloned skeleton
        const bones = {};
        clone.traverse((o) => {
          if (!o.isBone) return;
          o.userData.restQuat = o.quaternion.clone();
          const n = normalizeMixamoBone(o.name);
          if (n === 'hips') bones.hips = o;
          else if (n === 'spine') bones.spine = o;
          else if (n === 'spine1') bones.spine1 = o;
          else if (n === 'spine2') bones.spine2 = o;
          else if (n === 'neck') bones.neck = o;
          else if (n === 'head') bones.head = o;
          else if (n === 'headtop_end') bones.headTop = o;
          else if (n === 'leftarm') bones.lArm = o;
          else if (n === 'leftforearm') bones.lForeArm = o;
          else if (n === 'rightarm') bones.rArm = o;
          else if (n === 'rightforearm') bones.rForeArm = o;
          else if (n === 'leftupleg') bones.lUpLeg = o;
          else if (n === 'leftleg') bones.lLeg = o;
          else if (n === 'rightupleg') bones.rUpLeg = o;
          else if (n === 'rightleg') bones.rLeg = o;
        });
        glbBones = bones;

        // Attach modular 3D accessories & garment overlays in exact bind pose
        const modTopMat = new THREE.MeshStandardMaterial({
          color: accentColor,
          map: topId === 'hawaiian' ? TROPICAL_SHIRT_TEX : topFab.albedo,
          normalMap: topFab.normal,
          roughness: topObj.fabric === 'leather' ? 0.36 : 0.72,
          metalness: topObj.fabric === 'leather' ? 0.16 : 0.05
        });
        const modTrimMat = new THREE.MeshStandardMaterial({ color: 0x161922, roughness: 0.55, metalness: 0.25 });
        const modSilverMat = new THREE.MeshStandardMaterial({ color: 0xdbe2eb, roughness: 0.18, metalness: 0.92 });
        const modPantsMat = new THREE.MeshStandardMaterial({
          color: bottomObj.color,
          map: botFab.albedo,
          normalMap: botFab.normal,
          roughness: 0.75
        });

        if (bones.head) {
          const pHead = new THREE.Vector3();
          bones.head.getWorldPosition(pHead);
          const pTop = new THREE.Vector3(pHead.x, pHead.y + 0.22, pHead.z);
          if (bones.headTop) bones.headTop.getWorldPosition(pTop);
          const hSpan = Math.max(0.16, pTop.y - pHead.y);

          if (accessory === 'shades') {
            const shades = buildSunglassesGroup();
            const zFwd = targetGlb === 'Soldier' ? 0.118 : 0.098;
            shades.scale.setScalar(targetGlb === 'Soldier' ? 1.14 : 1.0);
            mountWorldAlignedToBone(
              bones.head,
              clone,
              shades,
              new THREE.Vector3(pHead.x, pHead.y + hSpan * 0.44, pHead.z + zFwd)
            );
          } else if (accessory === 'cap') {
            const cap = buildStreetCapGroup(modTopMat, modTrimMat);
            cap.scale.setScalar(targetGlb === 'Soldier' ? 1.18 : 1.02);
            mountWorldAlignedToBone(
              bones.head,
              clone,
              cap,
              new THREE.Vector3(pHead.x, pHead.y + hSpan * 0.58, pHead.z + 0.015)
            );
          }
        }

        if (bones.spine2) {
          const pSp = new THREE.Vector3();
          bones.spine2.getWorldPosition(pSp);
          const overlay = buildTopDetailOverlay(
            topId,
            modTopMat,
            modTrimMat,
            modSilverMat,
            modTopMat,
            targetGlb === 'Michelle' ? 0.88 : 1.05
          );
          // For Xbot & Michelle add distinctive chest details; Soldier keeps sleek silhouette for vest/collar
          if (targetGlb !== 'Soldier' || topId === 'vest' || topId === 'hoodie' || topId === 'suit') {
            mountWorldAlignedToBone(
              bones.spine2,
              clone,
              overlay,
              new THREE.Vector3(pSp.x, pSp.y + 0.02, pSp.z + (targetGlb === 'Soldier' ? 0.032 : 0.008))
            );
          }
        }

        if ((bottomId === 'cargo' || bottomId === 'track') && bones.lUpLeg && bones.rUpLeg) {
          for (const [legBone, sx] of [[bones.lUpLeg, 1], [bones.rUpLeg, -1]]) {
            const pLeg = new THREE.Vector3();
            legBone.getWorldPosition(pLeg);
            if (bottomId === 'cargo') {
              const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.034, 0.14, 0.105, 2, 0.008), modPantsMat);
              mountWorldAlignedToBone(legBone, clone, pocket, new THREE.Vector3(pLeg.x + sx * 0.072, pLeg.y - 0.18, pLeg.z));
            } else {
              const stripe = new THREE.Mesh(
                new THREE.BoxGeometry(0.014, 0.32, 0.022),
                new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.45 })
              );
              mountWorldAlignedToBone(legBone, clone, stripe, new THREE.Vector3(pLeg.x + sx * 0.068, pLeg.y - 0.18, pLeg.z));
            }
          }
        }

        // Retarget smooth unarmed Mixamo idle/walk/run onto Michelle & Soldier cleanly
        mixer = new THREE.AnimationMixer(clone);
        let idleClip = null;
        let walkClip = null;
        let runClip = null;

        if (targetGlb === 'Xbot') {
          idleClip = findClip(asset.animations, ['idle']);
          walkClip = findClip(asset.animations, ['walk']);
          runClip = findClip(asset.animations, ['run']);
        } else if (xbotAsset) {
          const cachedClips = getRetargetedClips(targetGlb, asset, xbotAsset);
          idleClip = cachedClips.idle;
          walkClip = cachedClips.walk;
          runClip = cachedClips.run;
        }

        // Safety fallbacks if any clip was missing (never pick TPose)
        if (!idleClip) idleClip = findClip(asset.animations, ['Idle', 'idle', 'SambaDance']);
        if (!walkClip) walkClip = findClip(asset.animations, ['Walk', 'walk']) || idleClip;
        if (!runClip) runClip = findClip(asset.animations, ['Run', 'run']) || walkClip;

        actions = {
          idle: idleClip ? mixer.clipAction(idleClip) : null,
          walk: walkClip ? mixer.clipAction(walkClip) : null,
          run: runClip ? mixer.clipAction(runClip) : null
        };
        if (actions.idle) {
          actions.idle.play();
          activeAction = actions.idle;
        }
        glbGroup.add(clone);
      })
      .catch((err) => {
        console.error('[GTA_HK GLB Rig Error]', targetGlb, err);
        customGroup.visible = true;
      });
  }

  // -------------------------------------------------------------------------
  // High-Poly Multi-Joint Articulated Streetwear Character
  // -------------------------------------------------------------------------
  const skinMat = new THREE.MeshStandardMaterial({
    map: getSkinTex(skinHex),
    roughness: 0.50,
    metalness: 0.02,
    envMapIntensity: 0.25
  });

  const isHawaiian = topId === 'hawaiian';
  const jacketMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    map: isHawaiian ? TROPICAL_SHIRT_TEX : topFab.albedo,
    normalMap: topFab.normal,
    roughness: topObj.fabric === 'leather' ? 0.38 : 0.74,
    metalness: topObj.fabric === 'leather' ? 0.14 : 0.04,
    envMapIntensity: topObj.fabric === 'leather' ? 0.45 : 0.2
  });

  const innerTeeMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    map: teeFab.albedo,
    normalMap: teeFab.normal,
    roughness: 0.78
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.56, metalness: 0.12 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: bottomObj.color,
    map: botFab.albedo,
    normalMap: botFab.normal,
    roughness: 0.74,
    metalness: 0.04
  });

  const sneakerMat = new THREE.MeshStandardMaterial({
    map: HI_RES_SNEAKER_TEX,
    roughness: 0.36,
    metalness: 0.06
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.52 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.16, metalness: 0.94 });

  const hairBase = config.hairColor ?? (isFem ? 0x5c4436 : 0x1f1a17);
  const hairMat = new THREE.MeshStandardMaterial({
    map: getHairTex(hairBase),
    roughness: 0.42,
    metalness: 0.08,
    envMapIntensity: 0.35
  });

  const hipHalf = isFem ? 0.102 : 0.098;
  const shoulderHalf = isFem ? 0.172 : 0.212;
  const hipY = 0.86;
  const waistY = 0.96;

  // 1. Pelvis & Sculpted Waistband
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, hipY, 0);
  customGroup.add(pelvisGroup);

  const pelvisGeo = createAnatomicalLathe(
    isFem
      ? [[0.148, -0.09], [0.158, -0.02], [0.146, 0.05], [0.126, 0.12]]
      : [[0.142, -0.09], [0.148, -0.02], [0.144, 0.05], [0.136, 0.12]],
    40,
    24
  );
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.scale.set(1.22, 1, 0.76);
  pelvis.castShadow = true;
  pelvisGroup.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.130, 0.132, 0.036, 36), darkTrimMat);
  belt.scale.set(1.23, 1, 0.78);
  belt.position.y = 0.098;
  pelvisGroup.add(belt);

  const buckle = new THREE.Mesh(new RoundedBoxGeometry(0.046, 0.04, 0.018, 2, 0.005), silverMat);
  buckle.position.set(0, 0.098, 0.105);
  pelvisGroup.add(buckle);

  // 2. Articulated Waist / Spine -> Sculpted Chest & Outerwear
  const waistPivot = new THREE.Group();
  waistPivot.position.set(0, waistY, 0);
  customGroup.add(waistPivot);

  const torsoGroup = new THREE.Group();
  waistPivot.add(torsoGroup);

  const torsoProfile = isFem
    ? [[0.122, -0.01], [0.098, 0.11], [0.134, 0.27], [0.142, 0.38], [0.088, 0.46]]
    : [[0.135, -0.01], [0.132, 0.13], [0.165, 0.30], [0.176, 0.40], [0.102, 0.47]];

  const innerChest = new THREE.Mesh(createAnatomicalLathe(torsoProfile, 44, 30), innerTeeMat);
  innerChest.scale.set(1.20, 1, 0.73);
  innerChest.castShadow = true;
  torsoGroup.add(innerChest);

  if (topId === 'bomber' && isFem) {
    const midriff = new THREE.Mesh(
      createAnatomicalLathe([[0.123, -0.01], [0.100, 0.10], [0.108, 0.16]], 36, 16),
      skinMat
    );
    midriff.scale.set(1.21, 1, 0.74);
    torsoGroup.add(midriff);
  }

  // Cuban chain necklace
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0042, 10, 28), silverMat);
  chain.rotation.x = Math.PI / 2 + 0.35;
  chain.position.set(0, 0.435, 0.04);
  torsoGroup.add(chain);
  const pendant = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.005, 18), silverMat);
  pendant.rotation.x = Math.PI / 2;
  pendant.position.set(0, 0.385, 0.106);
  torsoGroup.add(pendant);

  // Tailored outer shell contoured via spline lathe cleanly up to collarbone
  const jMinY = topId === 'bomber' && isFem ? 0.15 : 0.02;
  const jMaxY = 0.46;
  const outerProfile = isFem
    ? [[0.132, jMinY], [0.114, 0.14], [0.146, 0.28], [0.150, 0.39], [0.095, jMaxY]]
    : [[0.146, jMinY], [0.142, 0.15], [0.175, 0.31], [0.184, 0.40], [0.108, jMaxY]];

  if (topId === 'hoodie') {
    const hoodieShell = new THREE.Mesh(createAnatomicalLathe(outerProfile, 44, 28), jacketMat);
    hoodieShell.scale.set(1.22, 1, 0.77);
    hoodieShell.castShadow = true;
    torsoGroup.add(hoodieShell);

    const kPocket = new THREE.Mesh(new RoundedBoxGeometry(0.20, 0.11, 0.032, 3, 0.01), jacketMat);
    kPocket.position.set(0, 0.11, 0.116);
    torsoGroup.add(kPocket);
  } else {
    const openAngle = topId === 'hawaiian' ? Math.PI * 0.24 : Math.PI * 0.14;
    const shellPts = outerProfile.map(([r, y]) => new THREE.Vector2(r, y));
    const shellSpline = new THREE.SplineCurve(shellPts).getPoints(26);
    const jacketWrap = new THREE.Mesh(
      new THREE.LatheGeometry(shellSpline, 40, openAngle, Math.PI * 2 - openAngle * 2),
      jacketMat
    );
    jacketWrap.scale.set(1.22, 1, 0.77);
    jacketWrap.castShadow = true;
    torsoGroup.add(jacketWrap);

    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(
        new RoundedBoxGeometry(0.082, jMaxY - jMinY - 0.04, 0.034, 3, 0.01),
        jacketMat
      );
      panel.position.set(sx * 0.088, (jMinY + jMaxY) * 0.5 - 0.01, 0.096);
      panel.rotation.y = -sx * 0.22;
      panel.castShadow = true;
      torsoGroup.add(panel);
    }
  }

  // Modular 3D garment details on chest (blazer lapels+tie, hoodie cowl+cords, tactical pouches, bomber collar)
  const chestDetail = buildTopDetailOverlay(topId, jacketMat, darkTrimMat, silverMat, jacketMat, isFem ? 0.92 : 1.04);
  chestDetail.position.set(0, 0.28, 0.01);
  torsoGroup.add(chestDetail);

  // Smooth anatomical deltoid caps tucked naturally at shoulders
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(
      new THREE.SphereGeometry(isFem ? 0.048 : 0.058, 24, 18),
      topId === 'vest' ? skinMat : jacketMat
    );
    sh.scale.set(0.92, 0.86, 0.88);
    sh.position.set(sx * (shoulderHalf - 0.012), 0.398, 0);
    torsoGroup.add(sh);
  }

  // 3. Articulated Neck & Sculpted High-Poly Head
  const neck = new THREE.Mesh(
    createAnatomicalLathe([[0.056, 0.44], [0.044, 0.50], [0.045, 0.57]], 28, 16),
    skinMat
  );
  torsoGroup.add(neck);

  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 0.51, 0);
  torsoGroup.add(neckPivot);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.11, 0.005);
  neckPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.106, 44, 34), skinMat);
  cranium.scale.set(0.86, 1.12, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 30, 22), skinMat);
  jaw.scale.set(isFem ? 0.78 : 0.88, 0.84, 0.88);
  jaw.position.set(0, -0.050, 0.024);
  headGroup.add(jaw);

  // Subtle cheekbone sculpting
  for (const sx of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.028, 18, 14), skinMat);
    cheek.scale.set(0.95, 0.75, 0.85);
    cheek.position.set(sx * 0.052, -0.008, 0.068);
    headGroup.add(cheek);

    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.006, 8, 16), skinMat);
    ear.rotation.y = Math.PI / 2;
    ear.scale.set(1, 1.35, 0.7);
    ear.position.set(sx * 0.092, -0.008, -0.005);
    headGroup.add(ear);
  }

  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.026, 8, 14), skinMat);
  nose.rotation.x = -0.35;
  nose.position.set(0, -0.006, 0.102);
  headGroup.add(nose);

  const lipMat = new THREE.MeshStandardMaterial({ color: isFem ? 0xc46b70 : 0xb3776e, roughness: 0.34 });
  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0052, 0.021, 8, 14), lipMat);
  upperLip.rotation.z = Math.PI / 2;
  upperLip.position.set(0, -0.039, 0.095);
  headGroup.add(upperLip);
  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0058, 0.018, 8, 14), lipMat);
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.position.set(0, -0.047, 0.093);
  headGroup.add(lowerLip);

  const scleraMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.15 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.25 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });
  for (const ex of [-0.034, 0.034]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.015, 18, 14), scleraMat);
    sclera.scale.set(1.22, 0.64, 0.45);
    sclera.position.set(ex, 0.016, 0.092);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 16, 12), irisMat);
    iris.position.set(ex, 0.016, 0.0975);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0044, 12, 10), pupilMat);
    pupil.position.set(ex, 0.016, 0.100);
    headGroup.add(pupil);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0038, 0.026, 6, 10), hairMat);
    brow.rotation.z = Math.PI / 2 - Math.sign(ex) * 0.08;
    brow.position.set(ex, 0.038, 0.093);
    headGroup.add(brow);
  }

  // Stylized multi-lock hair
  if (isFem) {
    const hairBaseCap = new THREE.Mesh(new THREE.SphereGeometry(0.111, 36, 26, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
    hairBaseCap.scale.set(0.91, 1.1, 1.0);
    hairBaseCap.rotation.x = -0.18;
    headGroup.add(hairBaseCap);

    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 26, 20), hairMat);
    bun.position.set(0, 0.145, -0.025);
    bun.castShadow = true;
    headGroup.add(bun);

    for (const sx of [-1, 1]) {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.078, 10, 16), hairMat);
      bang.position.set(sx * 0.055, 0.055, 0.072);
      bang.rotation.z = sx * 0.35;
      bang.rotation.x = 0.25;
      headGroup.add(bang);

      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.075, 8, 12), hairMat);
      strand.position.set(sx * 0.082, -0.025, 0.035);
      strand.rotation.z = -sx * 0.1;
      headGroup.add(strand);
    }
  } else {
    const hairBaseCap = new THREE.Mesh(new THREE.SphereGeometry(0.111, 34, 24, 0, Math.PI * 2, 0, Math.PI * 0.52), hairMat);
    hairBaseCap.scale.set(0.91, 1.1, 1.0);
    hairBaseCap.rotation.x = -0.2;
    headGroup.add(hairBaseCap);

    for (let i = -2; i <= 2; i++) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.055, 8, 12), hairMat);
      lock.position.set(i * 0.022, 0.105, 0.03 + (2 - Math.abs(i)) * 0.012);
      lock.rotation.x = 0.85;
      lock.rotation.z = -i * 0.08;
      headGroup.add(lock);
    }
  }

  if (accessory === 'shades') {
    const shades = buildSunglassesGroup();
    shades.position.set(0, 0.016, 0.104);
    headGroup.add(shades);
  } else if (accessory === 'cap') {
    const cap = buildStreetCapGroup(jacketMat, darkTrimMat);
    cap.position.set(0, 0.026, 0.005);
    headGroup.add(cap);
  }

  // 4. Two-Segment Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Sculpted Hand)
  const sleeveMat = topId === 'vest' || topId === 'hawaiian' ? skinMat : jacketMat;
  const forearmMat = topId === 'bomber' || topId === 'hoodie' || topId === 'suit' ? sleeveMat : skinMat;

  function buildArticulatedArm(side) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * (shoulderHalf + 0.008), 0.398, 0);
    torsoGroup.add(shoulderPivot);

    const upperArmGroup = new THREE.Group();
    shoulderPivot.add(upperArmGroup);

    const upperGeo = createAnatomicalLathe(
      isFem
        ? [[0.035, -0.26], [0.039, -0.18], [0.045, -0.09], [0.047, 0]]
        : [[0.042, -0.26], [0.048, -0.18], [0.056, -0.09], [0.059, 0]],
      28,
      20
    );
    const upperMesh = new THREE.Mesh(upperGeo, sleeveMat);
    upperMesh.castShadow = true;
    upperArmGroup.add(upperMesh);

    if (topId === 'hawaiian') {
      const sleeveCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.049, 0.026, 22), jacketMat);
      sleeveCuff.position.y = -0.14;
      upperArmGroup.add(sleeveCuff);
    }

    const elbowCap = new THREE.Mesh(
      new THREE.SphereGeometry(isFem ? 0.035 : 0.041, 18, 14),
      forearmMat
    );
    elbowCap.position.y = -0.255;
    upperArmGroup.add(elbowCap);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.255, 0);
    shoulderPivot.add(elbowPivot);

    const forearmGroup = new THREE.Group();
    elbowPivot.add(forearmGroup);

    const foreGeo = createAnatomicalLathe(
      isFem
        ? [[0.027, -0.23], [0.032, -0.15], [0.037, -0.07], [0.035, 0]]
        : [[0.032, -0.23], [0.039, -0.15], [0.045, -0.07], [0.041, 0]],
      26,
      18
    );
    const foreMesh = new THREE.Mesh(foreGeo, forearmMat);
    foreMesh.castShadow = true;
    forearmGroup.add(foreMesh);

    if (topId === 'bomber' || topId === 'hoodie' || topId === 'suit') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.033, 0.032, 20), darkTrimMat);
      cuff.position.y = -0.22;
      forearmGroup.add(cuff);
    }

    // Sculpted ergonomic palm + curled fingers + thumb
    const palm = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.068, 0.058, 2, 0.01), skinMat);
    palm.position.set(0, -0.268, 0.004);
    forearmGroup.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.028, 6, 10), skinMat);
    thumb.position.set(-side * 0.012, -0.260, 0.035);
    thumb.rotation.x = 0.55;
    forearmGroup.add(thumb);

    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.0058, 0.032, 6, 8), skinMat);
      finger.position.set(side * 0.006, -0.312, 0.021 - f * 0.014);
      finger.rotation.z = -side * 0.16;
      forearmGroup.add(finger);
    }

    return { shoulderPivot, upperArmGroup, elbowPivot, forearmGroup };
  }

  const leftArm = buildArticulatedArm(-1);
  const rightArm = buildArticulatedArm(1);

  // 5. Two-Segment Articulated Legs (Hip -> Thigh -> Knee -> Shin -> Ankle -> Detailed Sneaker)
  function buildArticulatedLeg(side) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * hipHalf, hipY, 0);
    customGroup.add(hipPivot);

    const thighGroup = new THREE.Group();
    hipPivot.add(thighGroup);

    const thighGeo = createAnatomicalLathe(
      isFem
        ? [[0.057, -0.40], [0.066, -0.28], [0.079, -0.14], [0.083, 0]]
        : [[0.062, -0.40], [0.072, -0.28], [0.086, -0.14], [0.090, 0]],
      32,
      20
    );
    const thighMesh = new THREE.Mesh(thighGeo, pantsMat);
    thighMesh.castShadow = true;
    thighGroup.add(thighMesh);

    if (bottomId === 'cargo') {
      const cargoPocket = new THREE.Mesh(new RoundedBoxGeometry(0.026, 0.13, 0.098, 2, 0.007), pantsMat);
      cargoPocket.position.set(side * 0.074, -0.21, 0);
      thighGroup.add(cargoPocket);
      const flap = new THREE.Mesh(new RoundedBoxGeometry(0.030, 0.034, 0.10, 2, 0.005), darkTrimMat);
      flap.position.set(side * 0.075, -0.155, 0);
      thighGroup.add(flap);
      const pButton = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 10), silverMat);
      pButton.position.set(side * 0.091, -0.165, 0.02);
      thighGroup.add(pButton);
    } else if (bottomId === 'track') {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.36, 0.024), jacketMat);
      stripe.position.set(side * 0.074, -0.20, 0);
      thighGroup.add(stripe);
    }

    const kneeCap = new THREE.Mesh(
      new THREE.SphereGeometry(isFem ? 0.056 : 0.061, 20, 16),
      pantsMat
    );
    kneeCap.position.y = -0.40;
    thighGroup.add(kneeCap);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.40, 0);
    hipPivot.add(kneePivot);

    const shinGroup = new THREE.Group();
    kneePivot.add(shinGroup);

    const shinGeo = createAnatomicalLathe(
      isFem
        ? [[0.044, -0.37], [0.051, -0.24], [0.058, -0.11], [0.056, 0]]
        : [[0.049, -0.37], [0.057, -0.24], [0.065, -0.11], [0.061, 0]],
      30,
      18
    );
    const shinMesh = new THREE.Mesh(shinGeo, pantsMat);
    shinMesh.castShadow = true;
    shinGroup.add(shinMesh);

    if (bottomId === 'track') {
      const stripeShin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.34, 0.022), jacketMat);
      stripeShin.position.set(side * 0.053, -0.18, 0);
      shinGroup.add(stripeShin);
    } else if (bottomId === 'jeans') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.051, 0.051, 0.026, 24), innerTeeMat);
      cuff.position.y = -0.36;
      shinGroup.add(cuff);
    }

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.38, 0);
    kneePivot.add(anklePivot);

    const footGroup = new THREE.Group();
    anklePivot.add(footGroup);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.045, 22), darkTrimMat);
    collar.position.set(0, -0.012, 0);
    footGroup.add(collar);

    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.135, 14, 22), sneakerMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.scale.set(1.08, 1, 0.72);
    shoeUpper.position.set(0, -0.042, 0.048);
    shoeUpper.castShadow = true;
    footGroup.add(shoeUpper);

    const tongue = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.042, 0.025, 2, 0.008), sneakerMat);
    tongue.position.set(0, -0.012, 0.055);
    tongue.rotation.x = -0.35;
    footGroup.add(tongue);

    const sole = new THREE.Mesh(new RoundedBoxGeometry(0.104, 0.026, 0.242, 3, 0.008), soleMat);
    sole.position.set(0, -0.072, 0.048);
    footGroup.add(sole);

    return { hipPivot, thighGroup, kneePivot, shinGroup, anklePivot, footGroup };
  }

  const leftLeg = buildArticulatedLeg(-1);
  const rightLeg = buildArticulatedLeg(1);

  // Bake each rigid anatomical segment separately so draw calls stay ultra-low while EVERY joint moves freely
  bakeGroupByMaterial(pelvisGroup);
  bakeGroupByMaterial(torsoGroup);
  bakeGroupByMaterial(headGroup);
  bakeGroupByMaterial(leftArm.upperArmGroup);
  bakeGroupByMaterial(leftArm.forearmGroup);
  bakeGroupByMaterial(rightArm.upperArmGroup);
  bakeGroupByMaterial(rightArm.forearmGroup);
  bakeGroupByMaterial(leftLeg.thighGroup);
  bakeGroupByMaterial(leftLeg.shinGroup);
  bakeGroupByMaterial(leftLeg.footGroup);
  bakeGroupByMaterial(rightLeg.thighGroup);
  bakeGroupByMaterial(rightLeg.shinGroup);
  bakeGroupByMaterial(rightLeg.footGroup);

  const parts = {
    bodyPivot,
    pelvisGroup,
    waistPivot,
    neckPivot,
    headGroup,
    leftArmPivot: leftArm.shoulderPivot,
    rightArmPivot: rightArm.shoulderPivot,
    leftElbowPivot: leftArm.elbowPivot,
    rightElbowPivot: rightArm.elbowPivot,
    leftLegPivot: leftLeg.hipPivot,
    rightLegPivot: rightLeg.hipPivot,
    leftKneePivot: leftLeg.kneePivot,
    rightKneePivot: rightLeg.kneePivot,
    leftAnklePivot: leftLeg.anklePivot,
    rightAnklePivot: rightLeg.anklePivot
  };

  let walkPhase = 0;
  let idleTime = Math.random() * 10;
  let punchSmooth = 0;
  let kickSmooth = 0;

  function crossfadeTo(nextAction, duration = 0.18) {
    if (!nextAction || nextAction === activeAction) return;
    nextAction.reset().play();
    if (activeAction) activeAction.crossFadeTo(nextAction, duration, true);
    activeAction = nextAction;
  }

  const WORLD_X = new THREE.Vector3(1, 0, 0);
  const WORLD_Y = new THREE.Vector3(0, 1, 0);

  function attackCurve(st) {
    const dur = st.attackType === 'kick' ? 0.42 : 0.34;
    return Math.sin(Math.min(1, st.attackTimer / dur) * Math.PI);
  }

  function animate(dt, state) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    idleTime += safeDt;

    if (state.knockedOut) {
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, -Math.PI / 2, 12, safeDt);
      bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, 0.2, 12, safeDt);
      return;
    }

    // GLB Rig Animation & Seamless Bone Overlays
    if (mixer && actions) {
      const targetBodyPitch = state.hitTimer > 0 ? -0.22 : 0;
      bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, targetBodyPitch, 14, safeDt);

      glbDriveBlend = THREE.MathUtils.damp(glbDriveBlend, state.driving ? 1 : 0, 12, safeDt);

      if (state.driving) {
        if (actions.idle) {
          crossfadeTo(actions.idle, 0.12);
          actions.idle.timeScale = 0.5;
        }
        bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, -0.28, 12, safeDt);
      } else {
        bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, 0, 12, safeDt);
        if (state.speed > 7.2 && actions.run) {
          actions.run.timeScale = THREE.MathUtils.clamp(state.speed / 6.5, 0.85, 1.5);
          crossfadeTo(actions.run, 0.18);
        } else if (state.speed > 0.2 && actions.walk) {
          actions.walk.timeScale = THREE.MathUtils.clamp(state.speed / 2.2, 0.78, 1.85);
          crossfadeTo(actions.walk, 0.16);
        } else if (actions.idle) {
          actions.idle.timeScale = 1.0;
          crossfadeTo(actions.idle, 0.22);
        }
      }

      if (glbBones) {
        for (const k in glbBones) {
          const b = glbBones[k];
          if (b && b.userData.restQuat) b.quaternion.copy(b.userData.restQuat);
        }
      }
      mixer.update(safeDt);

      if (glbBones && (glbDriveBlend > 0.02 || state.attackTimer > 0)) {
        bodyPivot.updateMatrixWorld(true);
        if (glbDriveBlend > 0.02) {
          const b = glbDriveBlend;
          rotateBoneWorld(glbBones.lUpLeg, bodyPivot, WORLD_X, -1.32 * b);
          rotateBoneWorld(glbBones.rUpLeg, bodyPivot, WORLD_X, -1.32 * b);
          rotateBoneWorld(glbBones.lLeg, bodyPivot, WORLD_X, 1.25 * b);
          rotateBoneWorld(glbBones.rLeg, bodyPivot, WORLD_X, 1.25 * b);
          rotateBoneWorld(glbBones.lArm, bodyPivot, WORLD_X, -0.82 * b);
          rotateBoneWorld(glbBones.rArm, bodyPivot, WORLD_X, -0.82 * b);
          rotateBoneWorld(glbBones.lForeArm, bodyPivot, WORLD_X, -0.58 * b);
          rotateBoneWorld(glbBones.rForeArm, bodyPivot, WORLD_X, -0.58 * b);
        }

        if (state.attackTimer > 0) {
          const p = attackCurve(state);
          if (state.attackType === 'kick') {
            rotateBoneWorld(glbBones.spine, bodyPivot, WORLD_X, -0.22 * p);
            rotateBoneWorld(glbBones.rUpLeg, bodyPivot, WORLD_X, -1.42 * p);
            rotateBoneWorld(glbBones.rLeg, bodyPivot, WORLD_X, 0.25 * (1 - p) * p);
          } else if (state.attackType === 'punchL') {
            rotateBoneWorld(glbBones.spine, bodyPivot, WORLD_Y, -0.45 * p);
            rotateBoneWorld(glbBones.lArm, bodyPivot, WORLD_X, -1.48 * p);
            rotateBoneWorld(glbBones.rArm, bodyPivot, WORLD_X, -0.65 * p);
            rotateBoneWorld(glbBones.rForeArm, bodyPivot, WORLD_X, -1.1 * p);
          } else {
            rotateBoneWorld(glbBones.spine, bodyPivot, WORLD_Y, 0.45 * p);
            rotateBoneWorld(glbBones.rArm, bodyPivot, WORLD_X, -1.48 * p);
            rotateBoneWorld(glbBones.lArm, bodyPivot, WORLD_X, -0.65 * p);
            rotateBoneWorld(glbBones.lForeArm, bodyPivot, WORLD_X, -1.1 * p);
          }
        }
      }
      return;
    }

    // Articulated Multi-Joint Procedural Animation (smoothly damped across all states)
    const hitTilt = state.hitTimer > 0 ? -0.26 : 0;
    const isMoving = state.speed > 0.2;
    const isSprint = Boolean(state.sprinting || state.speed > 7.5);

    if (isMoving && !state.driving) {
      const freq = THREE.MathUtils.clamp((state.speed || 4) * 1.45, 5.5, 14.5);
      walkPhase += safeDt * freq;
    }

    const sPhase = Math.sin(walkPhase);
    const cPhase = Math.cos(walkPhase);
    const legAmp = isSprint ? 0.80 : 0.50;
    const armAmp = isSprint ? 0.88 : 0.48;

    let tBodyY = 0;
    let tBodyRotX = hitTilt;
    let tWaistRotX = Math.sin(idleTime * 2.2) * 0.015;
    let tWaistRotY = 0;
    let tNeckRotY = Math.sin(idleTime * 0.7) * 0.07;
    let tNeckRotX = Math.sin(idleTime * 1.3) * 0.025;

    let tLSh = 0.05 * Math.sin(idleTime * 1.6);
    let tRSh = -0.05 * Math.sin(idleTime * 1.6);
    let tLElb = -0.24;
    let tRElb = -0.24;
    let tLHip = 0.03;
    let tRHip = -0.02;
    let tLKnee = 0.06;
    let tRKnee = 0.06;
    let tLAnk = 0;
    let tRAnk = 0;

    if (state.driving) {
      tBodyY = -0.26;
      tWaistRotX = 0.06;
      tLHip = -1.35;
      tRHip = -1.35;
      tLKnee = 1.28;
      tRKnee = 1.28;
      tLAnk = -0.18;
      tRAnk = -0.18;
      tLSh = -0.82;
      tRSh = -0.82;
      tLElb = -0.62;
      tRElb = -0.62;
    } else if (isMoving) {
      tBodyY = Math.abs(sPhase) * (isSprint ? 0.062 : 0.036);
      tWaistRotX = isSprint ? 0.24 : 0.07;
      tWaistRotY = sPhase * (isSprint ? 0.16 : 0.09);
      tNeckRotY = -tWaistRotY * 0.6;
      tNeckRotX = -tWaistRotX * 0.65;

      // Legs: hip swing + anatomical knee bend during swing phase + ankle push-off
      tLHip = sPhase * legAmp;
      tRHip = -sPhase * legAmp;
      tLKnee = Math.max(0.06, Math.sin(walkPhase + 0.85) * (isSprint ? 1.35 : 0.88));
      tRKnee = Math.max(0.06, Math.sin(walkPhase + Math.PI + 0.85) * (isSprint ? 1.35 : 0.88));
      tLAnk = -cPhase * (isSprint ? 0.34 : 0.22);
      tRAnk = cPhase * (isSprint ? 0.34 : 0.22);

      // Arms: opposite leg counter-swing with natural elbow flexion
      tLSh = -sPhase * armAmp;
      tRSh = sPhase * armAmp;
      const baseElb = isSprint ? -1.18 : -0.45;
      tLElb = baseElb - Math.max(0, -sPhase) * (isSprint ? 0.35 : 0.28);
      tRElb = baseElb - Math.max(0, sPhase) * (isSprint ? 0.35 : 0.28);
    }

    // Combat overlay
    punchSmooth = THREE.MathUtils.damp(punchSmooth, state.attackTimer > 0 && state.attackType !== 'kick' ? 1 : 0, 22, safeDt);
    kickSmooth = THREE.MathUtils.damp(kickSmooth, state.attackTimer > 0 && state.attackType === 'kick' ? 1 : 0, 22, safeDt);

    if (state.attackTimer > 0) {
      const p = attackCurve(state);
      if (state.attackType === 'punchL') {
        tLSh = THREE.MathUtils.lerp(tLSh, -1.55, p);
        tLElb = THREE.MathUtils.lerp(tLElb, -0.10, p);
        tRSh = THREE.MathUtils.lerp(tRSh, -0.78, p);
        tRElb = THREE.MathUtils.lerp(tRElb, -1.45, p);
        tWaistRotY = 0.45 * p;
      } else if (state.attackType === 'punchR') {
        tRSh = THREE.MathUtils.lerp(tRSh, -1.55, p);
        tRElb = THREE.MathUtils.lerp(tRElb, -0.10, p);
        tLSh = THREE.MathUtils.lerp(tLSh, -0.78, p);
        tLElb = THREE.MathUtils.lerp(tLElb, -1.45, p);
        tWaistRotY = -0.45 * p;
      } else if (state.attackType === 'kick') {
        tBodyRotX = -0.24 * p;
        tRHip = THREE.MathUtils.lerp(tRHip, -1.52, p);
        tRKnee = THREE.MathUtils.lerp(tRKnee, 0.08, p);
        tRAnk = 0.25 * p;
        tLHip = 0.14 * p;
        tLKnee = 0.20 * p;
        tLSh = -0.68 * p;
        tRSh = -0.58 * p;
        tLElb = -1.25 * p;
        tRElb = -1.25 * p;
      }
    }

    const rate = state.attackTimer > 0 ? 22 : 12;
    bodyPivot.position.y = THREE.MathUtils.damp(bodyPivot.position.y, tBodyY, rate, safeDt);
    bodyPivot.rotation.x = THREE.MathUtils.damp(bodyPivot.rotation.x, tBodyRotX, rate, safeDt);
    waistPivot.rotation.x = THREE.MathUtils.damp(waistPivot.rotation.x, tWaistRotX, rate, safeDt);
    waistPivot.rotation.y = THREE.MathUtils.damp(waistPivot.rotation.y, tWaistRotY, rate, safeDt);
    torsoGroup.scale.y = 1 + Math.sin(idleTime * 2.4) * 0.008;
    neckPivot.rotation.y = THREE.MathUtils.damp(neckPivot.rotation.y, tNeckRotY, 8, safeDt);
    neckPivot.rotation.x = THREE.MathUtils.damp(neckPivot.rotation.x, tNeckRotX, 8, safeDt);

    leftArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(leftArm.shoulderPivot.rotation.x, tLSh, rate, safeDt);
    rightArm.shoulderPivot.rotation.x = THREE.MathUtils.damp(rightArm.shoulderPivot.rotation.x, tRSh, rate, safeDt);
    leftArm.elbowPivot.rotation.x = THREE.MathUtils.damp(leftArm.elbowPivot.rotation.x, tLElb, rate, safeDt);
    rightArm.elbowPivot.rotation.x = THREE.MathUtils.damp(rightArm.elbowPivot.rotation.x, tRElb, rate, safeDt);

    leftLeg.hipPivot.rotation.x = THREE.MathUtils.damp(leftLeg.hipPivot.rotation.x, tLHip, rate, safeDt);
    rightLeg.hipPivot.rotation.x = THREE.MathUtils.damp(rightLeg.hipPivot.rotation.x, tRHip, rate, safeDt);
    leftLeg.kneePivot.rotation.x = THREE.MathUtils.damp(leftLeg.kneePivot.rotation.x, tLKnee, rate, safeDt);
    rightLeg.kneePivot.rotation.x = THREE.MathUtils.damp(rightLeg.kneePivot.rotation.x, tRKnee, rate, safeDt);
    leftLeg.anklePivot.rotation.x = THREE.MathUtils.damp(leftLeg.anklePivot.rotation.x, tLAnk, rate, safeDt);
    rightLeg.anklePivot.rotation.x = THREE.MathUtils.damp(rightLeg.anklePivot.rotation.x, tRAnk, rate, safeDt);
  }

  return { root, parts, animate };
}
