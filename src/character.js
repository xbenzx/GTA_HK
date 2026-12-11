import * as THREE from 'three';

export const OUTFIT_TOPS = [
  { id: 'bomber', name: 'Cropped Jacket', style: 'jacket' },
  { id: 'suit', name: 'Triad Blazer', style: 'suit' },
  { id: 'hoodie', name: 'Street Hoodie', style: 'hoodie' },
  { id: 'hawaiian', name: 'Open Shirt', style: 'shirt' },
  { id: 'vest', name: 'Tactical Vest', style: 'vest' }
];

export const OUTFIT_BOTTOMS = [
  { id: 'cargo', name: 'Cargo Pants', color: 0x262930 },
  { id: 'jeans', name: 'Dark Denim', color: 0x1e293b },
  { id: 'slacks', name: 'Tailored Slacks', color: 0x16181f },
  { id: 'track', name: 'Street Track', color: 0x221b33 }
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

// --- Cached 512x512 High-Resolution Procedural PBR Textures ---
function createHiResFabricBump() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 512, 512);

  // Diagonal twill weave
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 512; x += 2) {
      const twill = ((x + y) % 8 < 4) ? 18 : -16;
      const v = 128 + twill + ((x * 13 + y * 7) % 15) - 7;
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 2, 2);
    }
  }
  // Subtle seam stitching lines
  ctx.strokeStyle = 'rgba(220,220,220,0.45)';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 476, 476);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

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

  // Subtle subsurface warmth & micro-skin variation
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 260);
  grad.addColorStop(0, `rgba(${Math.min(255, r + 14)}, ${Math.max(0, g - 6)}, ${Math.max(0, b - 10)}, 0.25)`);
  grad.addColorStop(1, `rgba(${Math.max(0, r - 18)}, ${Math.max(0, g - 22)}, ${Math.max(0, b - 20)}, 0.22)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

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

  // Fine multi-tone hair strands
  for (let x = 0; x < 512; x += 2) {
    const d = ((x * 37) % 44) - 22;
    ctx.fillStyle = `rgb(${Math.min(255, Math.max(0, r + d))},${Math.min(255, Math.max(0, g + d))},${Math.min(255, Math.max(0, b + d))})`;
    ctx.fillRect(x, 0, 1, 512);
  }
  // Glossy hair highlight band
  const sheen = ctx.createLinearGradient(0, 140, 0, 260);
  sheen.addColorStop(0, 'rgba(255,255,255,0)');
  sheen.addColorStop(0.5, 'rgba(255,245,235,0.18)');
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

  // Subtle stitched leather panels & lace eyelets
  ctx.strokeStyle = '#d1d5db';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 464, 464);

  ctx.fillStyle = '#cbd5e1';
  for (let y = 120; y <= 340; y += 55) {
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

const HI_RES_FABRIC_BUMP = createHiResFabricBump();
const HI_RES_SNEAKER_TEX = createSneakerTexture();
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

// Smooth anatomical LatheGeometry helper from [radius, y] spline points
function createAnatomicalLathe(profilePoints, radialSegments = 32) {
  const pts = profilePoints.map(([r, y]) => new THREE.Vector2(r, y));
  const spline = new THREE.SplineCurve(pts);
  const sampled = spline.getPoints(24);
  return new THREE.LatheGeometry(sampled, radialSegments);
}

export function createCharacterRig(config = {}) {
  const gender = config.gender || 'female';
  const topId = config.top || 'bomber';
  const bottomId = config.bottom || 'cargo';
  const accentColor = config.color ?? 0x2c3038;
  const accessory = config.accessory || 'none';
  const isFem = gender === 'female';
  const skinHex = config.skinTone ?? (isFem ? 0xeec4ad : 0xdfae90);

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const bottomObj = OUTFIT_BOTTOMS.find((b) => b.id === bottomId) || OUTFIT_BOTTOMS[0];

  const skinMat = new THREE.MeshPhysicalMaterial({
    map: getSkinTex(skinHex),
    roughness: 0.48,
    metalness: 0.02,
    clearcoat: 0.08,
    clearcoatRoughness: 0.6,
    sheen: 0.25,
    sheenColor: new THREE.Color(0xffd6c2)
  });

  const jacketMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.62,
    metalness: 0.06,
    bumpMap: HI_RES_FABRIC_BUMP,
    bumpScale: 0.018
  });

  const innerTeeMat = new THREE.MeshStandardMaterial({
    color: 0xeff2f7,
    roughness: 0.72,
    bumpMap: HI_RES_FABRIC_BUMP,
    bumpScale: 0.008
  });

  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.6 });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: bottomObj.color,
    roughness: 0.72,
    metalness: 0.04,
    bumpMap: HI_RES_FABRIC_BUMP,
    bumpScale: 0.022
  });

  const sneakerMat = new THREE.MeshStandardMaterial({
    map: HI_RES_SNEAKER_TEX,
    roughness: 0.42,
    metalness: 0.04
  });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.18, metalness: 0.94 });

  const hairBase = config.hairColor ?? (isFem ? 0x6b5344 : 0x201b18);
  const hairMat = new THREE.MeshPhysicalMaterial({
    map: getHairTex(hairBase),
    roughness: 0.46,
    metalness: 0.08,
    clearcoat: 0.25,
    clearcoatRoughness: 0.45
  });

  const shoulderHalf = isFem ? 0.175 : 0.215;

  // --- 1. High-Res Anatomical Torso (Lathe Spline) ---
  const torsoGroup = new THREE.Group();
  bodyPivot.add(torsoGroup);

  const torsoProfile = isFem
    ? [
        [0.125, 0.96],
        [0.102, 1.08],
        [0.132, 1.24],
        [0.140, 1.35],
        [0.095, 1.43]
      ]
    : [
        [0.138, 0.96],
        [0.134, 1.10],
        [0.162, 1.28],
        [0.172, 1.38],
        [0.105, 1.44]
      ];

  const innerGeo = createAnatomicalLathe(torsoProfile, 36);
  const innerChest = new THREE.Mesh(innerGeo, innerTeeMat);
  innerChest.scale.set(1.2, 1, 0.72);
  innerChest.castShadow = true;
  torsoGroup.add(innerChest);

  // Exposed midriff skin band for cropped jacket female look
  if (topId === 'bomber' && isFem) {
    const midriff = new THREE.Mesh(
      createAnatomicalLathe([[0.124, 0.96], [0.102, 1.07], [0.11, 1.12]], 32),
      skinMat
    );
    midriff.scale.set(1.21, 1, 0.73);
    torsoGroup.add(midriff);
  }

  // Pendant necklace
  const chain = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.0038, 8, 24), silverMat);
  chain.rotation.x = Math.PI / 2 + 0.35;
  chain.position.set(0, 1.40, 0.04);
  torsoGroup.add(chain);
  const pendant = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.005, 16), silverMat);
  pendant.rotation.x = Math.PI / 2;
  pendant.position.set(0, 1.35, 0.106);
  torsoGroup.add(pendant);

  // Layered Open Jacket / Blazer / Hoodie / Vest
  if (topId !== 'hawaiian') {
    const jacketLen = topId === 'bomber' ? 0.30 : 0.42;
    const jacketY = topId === 'bomber' ? 1.26 : 1.20;
    const jacketWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(
        isFem ? 0.148 : 0.18,
        isFem ? 0.125 : 0.15,
        jacketLen,
        32,
        1,
        false,
        Math.PI * 0.36,
        Math.PI * 1.28
      ),
      jacketMat
    );
    jacketWrap.scale.set(1.24, 1, 0.78);
    jacketWrap.rotation.y = Math.PI;
    jacketWrap.position.y = jacketY;
    jacketWrap.castShadow = true;
    torsoGroup.add(jacketWrap);

    for (const sx of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.105, jacketLen, 0.042), jacketMat);
      panel.position.set(sx * 0.095, jacketY, 0.094);
      panel.rotation.y = -sx * 0.2;
      panel.castShadow = true;
      torsoGroup.add(panel);

      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.12, 0.028), jacketMat);
      lapel.position.set(sx * 0.075, 1.41, 0.092);
      lapel.rotation.z = sx * 0.26;
      torsoGroup.add(lapel);

      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.075, 0.016), jacketMat);
      pocket.position.set(sx * 0.098, 1.27, 0.118);
      pocket.rotation.y = -sx * 0.2;
      torsoGroup.add(pocket);

      const snap = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 10), silverMat);
      snap.position.set(sx * 0.098, 1.29, 0.128);
      torsoGroup.add(snap);
    }
  }

  // Smooth anatomical shoulders
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(
      new THREE.SphereGeometry(isFem ? 0.058 : 0.07, 20, 16),
      topId === 'vest' ? skinMat : jacketMat
    );
    sh.position.set(sx * shoulderHalf, 1.39, 0);
    torsoGroup.add(sh);
  }

  // --- 2. Contoured Pelvis, Belt & Buckle ---
  const pelvisGeo = createAnatomicalLathe(
    isFem
      ? [[0.146, 0.78], [0.152, 0.86], [0.126, 0.97]]
      : [[0.142, 0.78], [0.145, 0.86], [0.138, 0.97]],
    32
  );
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.scale.set(1.22, 1, 0.74);
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.036, 28), darkTrimMat);
  belt.scale.set(1.23, 1, 0.76);
  belt.position.y = 0.955;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.038, 0.018), silverMat);
  buckle.position.set(0, 0.955, 0.102);
  bodyPivot.add(buckle);

  // --- 3. High-Res Sculpted Head & Facial Anatomy ---
  const neck = new THREE.Mesh(
    createAnatomicalLathe([[0.054, 1.41], [0.044, 1.47], [0.046, 1.54]], 24),
    skinMat
  );
  bodyPivot.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.59, 0.005);
  bodyPivot.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 36, 28), skinMat);
  cranium.scale.set(0.87, 1.12, 0.96);
  cranium.castShadow = true;
  headGroup.add(cranium);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.074, 24, 18), skinMat);
  jaw.scale.set(0.84, 0.82, 0.88);
  jaw.position.set(0, -0.048, 0.024);
  headGroup.add(jaw);

  // Sculpted cheekbones & nose bridge
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.038, 12), skinMat);
  nose.rotation.x = Math.PI / 2 - 0.35;
  nose.position.set(0, -0.008, 0.104);
  headGroup.add(nose);

  const lipMat = new THREE.MeshPhysicalMaterial({
    color: isFem ? 0xc67376 : 0xb57b72,
    roughness: 0.36,
    clearcoat: 0.35
  });
  const lips = new THREE.Mesh(new THREE.CapsuleGeometry(0.0065, 0.022, 8, 12), lipMat);
  lips.rotation.z = Math.PI / 2;
  lips.position.set(0, -0.042, 0.095);
  headGroup.add(lips);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 12), skinMat);
    ear.scale.set(0.42, 0.9, 0.55);
    ear.position.set(sx * 0.094, -0.008, -0.005);
    headGroup.add(ear);
  }

  // High-detail eyes (sclera + iris + pupil + specular catchlight + lash + brow)
  const scleraMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const irisMat = new THREE.MeshBasicMaterial({ color: 0x3b2a22 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x090b10 });
  for (const ex of [-0.034, 0.034]) {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.015, 16, 12), scleraMat);
    sclera.scale.set(1.22, 0.66, 0.45);
    sclera.position.set(ex, 0.016, 0.092);
    headGroup.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.0088, 14, 10), irisMat);
    iris.position.set(ex, 0.016, 0.0975);
    headGroup.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), pupilMat);
    pupil.position.set(ex, 0.016, 0.100);
    headGroup.add(pupil);

    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0038, 0.026, 6, 8), hairMat);
    brow.rotation.z = Math.PI / 2 - Math.sign(ex) * 0.08;
    brow.position.set(ex, 0.038, 0.093);
    headGroup.add(brow);
  }

  // --- 4. High-Res Layered Hair ---
  if (isFem) {
    const hairBaseCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.111, 32, 24, 0, Math.PI * 2, 0, Math.PI * 0.58),
      hairMat
    );
    hairBaseCap.scale.set(0.91, 1.1, 1.0);
    hairBaseCap.rotation.x = -0.18;
    headGroup.add(hairBaseCap);

    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.056, 24, 20), hairMat);
    bun.scale.set(1.0, 0.92, 1.0);
    bun.position.set(0, 0.145, -0.025);
    bun.castShadow = true;
    headGroup.add(bun);

    for (const sx of [-1, 1]) {
      const bang = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.075, 8, 14), hairMat);
      bang.position.set(sx * 0.055, 0.055, 0.072);
      bang.rotation.z = sx * 0.35;
      bang.rotation.x = 0.25;
      headGroup.add(bang);

      const strand = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.07, 6, 10), hairMat);
      strand.position.set(sx * 0.082, -0.025, 0.035);
      strand.rotation.z = -sx * 0.1;
      headGroup.add(strand);
    }
  } else {
    const hairBaseCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.111, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.52),
      hairMat
    );
    hairBaseCap.scale.set(0.91, 1.1, 1.0);
    hairBaseCap.rotation.x = -0.2;
    headGroup.add(hairBaseCap);

    const topSweep = new THREE.Mesh(new THREE.SphereGeometry(0.058, 18, 14), hairMat);
    topSweep.scale.set(1.25, 0.62, 1.25);
    topSweep.position.set(0, 0.102, 0.035);
    headGroup.add(topSweep);
  }

  // Accessories
  if (accessory === 'shades') {
    const frameMat = new THREE.MeshPhysicalMaterial({ color: 0x090b10, metalness: 0.9, roughness: 0.08, clearcoat: 1 });
    for (const sx of [-0.036, 0.036]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.01, 20), frameMat);
      lens.rotation.x = Math.PI / 2;
      lens.scale.set(1.2, 1, 0.72);
      lens.position.set(sx, 0.016, 0.104);
      headGroup.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.01), frameMat);
    bridge.position.set(0, 0.02, 0.106);
    headGroup.add(bridge);
  } else if (accessory === 'cap') {
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.5), jacketMat);
    crown.position.y = 0.022;
    headGroup.add(crown);
    const visor = new THREE.Mesh(
      new THREE.CylinderGeometry(0.112, 0.12, 0.012, 20, 1, false, -Math.PI * 0.4, Math.PI * 0.8),
      darkTrimMat
    );
    visor.position.set(0, 0.036, 0.052);
    visor.rotation.x = 0.12;
    headGroup.add(visor);
  }

  // --- 5. High-Res Anatomical Arms & Articulated Hands ---
  const sleeveMat = topId === 'vest' || topId === 'hawaiian' ? skinMat : jacketMat;
  const armMatLower = topId === 'bomber' || topId === 'hoodie' || topId === 'suit' ? sleeveMat : skinMat;

  function buildArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * (shoulderHalf + 0.015), 1.38, 0);
    bodyPivot.add(pivot);

    const armGeo = createAnatomicalLathe(
      isFem
        ? [[0.032, -0.48], [0.038, -0.32], [0.042, -0.18], [0.046, 0]]
        : [[0.038, -0.48], [0.046, -0.32], [0.052, -0.18], [0.058, 0]],
      22
    );
    const armMesh = new THREE.Mesh(armGeo, armMatLower);
    armMesh.castShadow = true;
    pivot.add(armMesh);

    if (topId === 'bomber' || topId === 'hoodie') {
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.035, 18), darkTrimMat);
      cuff.position.y = -0.48;
      pivot.add(cuff);
    }

    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.072, 0.062), skinMat);
    palm.position.y = -0.53;
    pivot.add(palm);

    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.026, 6, 8), skinMat);
    thumb.position.set(0, -0.52, 0.038);
    thumb.rotation.x = 0.6;
    pivot.add(thumb);

    return pivot;
  }

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);

  // --- 6. High-Res Tapered Legs, Cargo Pockets & Detailed Sneakers ---
  function buildLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.095, 0.80, 0);
    bodyPivot.add(pivot);

    const legGeo = createAnatomicalLathe(
      isFem
        ? [[0.052, -0.72], [0.056, -0.50], [0.062, -0.34], [0.072, 0]]
        : [[0.058, -0.72], [0.062, -0.50], [0.068, -0.34], [0.078, 0]],
      24
    );
    const legMesh = new THREE.Mesh(legGeo, pantsMat);
    legMesh.castShadow = true;
    pivot.add(legMesh);

    if (bottomId === 'cargo') {
      const cargoPocket = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.13, 0.095), pantsMat);
      cargoPocket.position.set(side * 0.072, -0.26, 0);
      pivot.add(cargoPocket);

      const pButton = new THREE.Mesh(new THREE.SphereGeometry(0.006, 10, 10), silverMat);
      pButton.position.set(side * 0.086, -0.22, 0.02);
      pivot.add(pButton);
    }

    const shoeUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.13, 12, 18), sneakerMat);
    shoeUpper.rotation.x = Math.PI / 2;
    shoeUpper.scale.set(1.06, 1, 0.72);
    shoeUpper.position.set(0, -0.745, 0.045);
    shoeUpper.castShadow = true;
    pivot.add(shoeUpper);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.025, 0.235), soleMat);
    sole.position.set(0, -0.778, 0.045);
    pivot.add(sole);

    return pivot;
  }

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);

  const parts = {
    bodyPivot,
    headGroup,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot
  };

  let walkPhase = 0;

  function animate(dt, state) {
    if (state.knockedOut) {
      bodyPivot.rotation.x = -Math.PI / 2;
      bodyPivot.position.y = 0.2;
      return;
    }

    bodyPivot.rotation.x = 0;
    bodyPivot.position.y = 0;

    if (state.driving) {
      leftLegPivot.rotation.x = -1.2;
      rightLegPivot.rotation.x = -1.2;
      leftArmPivot.rotation.x = -0.9;
      rightArmPivot.rotation.x = -0.9;
      return;
    }

    if (state.speed > 0.2) {
      const freq = state.sprinting ? 14 : 9;
      const amp = state.sprinting ? 0.85 : 0.55;
      walkPhase += dt * freq;
      leftLegPivot.rotation.x = Math.sin(walkPhase) * amp;
      rightLegPivot.rotation.x = -Math.sin(walkPhase) * amp;
      leftArmPivot.rotation.x = -Math.sin(walkPhase) * amp * 0.8;
      rightArmPivot.rotation.x = Math.sin(walkPhase) * amp * 0.8;
      bodyPivot.position.y = Math.abs(Math.sin(walkPhase)) * 0.045;
    } else {
      walkPhase = 0;
      leftLegPivot.rotation.x *= 0.8;
      rightLegPivot.rotation.x *= 0.8;
      leftArmPivot.rotation.x *= 0.8;
      rightArmPivot.rotation.x *= 0.8;
    }

    if (state.attackTimer > 0) {
      const p = Math.sin((state.attackTimer / 0.28) * Math.PI);
      if (state.attackType === 'punchL') {
        leftArmPivot.rotation.x = -1.75 * p;
        torsoGroup.rotation.y = 0.35 * p;
      } else if (state.attackType === 'punchR') {
        rightArmPivot.rotation.x = -1.75 * p;
        torsoGroup.rotation.y = -0.35 * p;
      } else if (state.attackType === 'kick') {
        rightLegPivot.rotation.x = -1.65 * p;
        bodyPivot.rotation.x = -0.18 * p;
      }
    } else {
      torsoGroup.rotation.y *= 0.8;
    }

    if (state.hitTimer > 0) {
      bodyPivot.rotation.x = -0.28;
    }
  }

  return { root, parts, animate };
}
