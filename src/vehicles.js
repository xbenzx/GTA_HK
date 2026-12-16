import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Merge child meshes sharing the same material inside a group to minimize draw calls. */
function bakeCarGroup(group) {
  const buckets = new Map();
  const toRemove = [];
  for (const child of group.children) {
    if (!child.isMesh || !child.geometry || !child.material || Array.isArray(child.material)) continue;
    child.updateMatrix();
    let b = buckets.get(child.material);
    if (!b) {
      b = { geos: [], shadow: child.castShadow };
      buckets.set(child.material, b);
    }
    if (child.castShadow) b.shadow = true;
    const raw = child.geometry.index ? child.geometry.toNonIndexed() : child.geometry.clone();
    const clean = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'uv']) {
      if (raw.attributes[k]) clean.setAttribute(k, raw.attributes[k]);
    }
    if (!clean.attributes.uv && clean.attributes.position) {
      const count = clean.attributes.position.count;
      clean.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    clean.applyMatrix4(child.matrix);
    b.geos.push(clean);
    toRemove.push(child);
  }
  for (const c of toRemove) {
    group.remove(c);
    c.geometry.dispose();
  }
  for (const [mat, b] of buckets) {
    const merged = mergeGeometries(b.geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = b.shadow;
    m.receiveShadow = true;
    group.add(m);
  }
}

const VEHICLE_SPECS = {
  taxi: {
    name: 'HK RED TAXI (紅的)',
    bodyColor: 0xc81922,
    roofColor: 0xe3e7ed,
    caliperColor: 0xd4af37,
    plateText: 'TAXI 391',
    maxSpeed: 36,
    accel: 24,
    turnSpeed: 2.5,
    w: 1.98,
    h: 1.48,
    d: 4.38
  },
  sports: {
    name: 'NEON GT COUPE',
    bodyColor: 0x0096c7,
    roofColor: 0x0d1321,
    caliperColor: 0xff2a85,
    plateText: 'HK 8821',
    maxSpeed: 48,
    accel: 34,
    turnSpeed: 2.8,
    w: 2.06,
    h: 1.24,
    d: 4.46
  },
  suv: {
    name: 'VICTORIA SUV',
    bodyColor: 0x262b38,
    roofColor: 0x181c26,
    caliperColor: 0xe63946,
    plateText: 'VP 6028',
    maxSpeed: 32,
    accel: 20,
    turnSpeed: 2.2,
    w: 2.16,
    h: 1.82,
    d: 4.66
  },
  police: {
    name: 'HK POLICE (警車)',
    bodyColor: 0xf4f7fb,
    roofColor: 0x0f2d5c,
    caliperColor: 0x38bdf8,
    plateText: 'AM 7742',
    maxSpeed: 42,
    accel: 30,
    turnSpeed: 2.65,
    w: 2.0,
    h: 1.54,
    d: 4.45
  }
};

// --- Cached Procedural Car Textures ---
const texCache = new Map();
function cachedTex(key, fn) {
  if (!texCache.has(key)) texCache.set(key, fn());
  return texCache.get(key);
}

function createTaxiSignTexture() {
  return cachedTex('taxiSign', () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 96;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 88);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 42px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TAXI 的士', 128, 48);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

function createLicensePlateTexture(text, isRear) {
  return cachedTex(`plate_${text}_${isRear}`, () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    ctx.fillStyle = isRear ? '#facc15' : '#f8fafc';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5;
    ctx.strokeRect(3, 3, 250, 58);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 34);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

function createPoliceLiveryTexture() {
  return cachedTex('policeLivery', () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d');
    const cols = ['#1d4ed8', '#f8fafc', '#dc2626', '#f8fafc'];
    for (let x = 0; x < 8; x++) {
      ctx.fillStyle = cols[x % cols.length];
      ctx.fillRect(x * 32, 0, 32, 32);
      ctx.fillStyle = cols[(x + 2) % cols.length];
      ctx.fillRect(x * 32, 32, 32, 32);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    return tex;
  });
}

function createTireTreadTexture() {
  return cachedTex('tireTread', () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#7a7a7a';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#303030';
    for (let y = 0; y < 128; y += 16) {
      ctx.fillRect(10, y, 36, 7);
      ctx.fillRect(82, y + 6, 36, 7);
      ctx.fillRect(54, y + 2, 20, 10);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 1);
    return tex;
  });
}

function createExtrudedProfile(points, width, material, bevel = 0.05) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel
  });
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createDetailedWheel(radius, width, caliperColor, isLeft) {
  const steerPivot = new THREE.Group();
  const spinGroup = new THREE.Group();
  steerPivot.add(spinGroup);

  const treadTex = createTireTreadTexture();
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x16181d,
    roughness: 0.86,
    metalness: 0.05,
    bumpMap: treadTex,
    bumpScale: 0.018
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2eb,
    roughness: 0.16,
    metalness: 0.94,
    envMapIntensity: 1.5
  });
  const darkAlloyMat = new THREE.MeshStandardMaterial({
    color: 0x222732,
    roughness: 0.3,
    metalness: 0.85
  });
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.9
  });
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.35,
    metalness: 0.4
  });

  // Main tire cylinder
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  spinGroup.add(tire);

  // Rounded tire shoulder rings
  const sideDir = isLeft ? -1 : 1;
  for (const sx of [-1, 1]) {
    const shoulder = new THREE.Mesh(
      new THREE.TorusGeometry(radius - 0.045, 0.048, 10, 28),
      tireMat
    );
    shoulder.rotation.y = Math.PI / 2;
    shoulder.position.x = sx * (width * 0.42);
    spinGroup.add(shoulder);
  }

  // Deep-dish inner rim barrel
  const barrelGeo = new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, width * 0.92, 24, 1, true);
  barrelGeo.rotateZ(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, darkAlloyMat);
  spinGroup.add(barrel);

  // 10-Spoke Y-pattern alloy rim + hub + lug nuts
  const hubGeo = new THREE.CylinderGeometry(radius * 0.19, radius * 0.2, width + 0.03, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, rimMat);
  spinGroup.add(hub);

  const outerX = sideDir * (width * 0.46);
  for (let i = 0; i < 5; i++) {
    const baseAng = (i * Math.PI * 2) / 5;
    for (const off of [-0.18, 0.18]) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.025, radius * 0.56, 0.028), rimMat);
      const ang = baseAng + off;
      spoke.position.set(outerX, Math.sin(ang) * radius * 0.36, Math.cos(ang) * radius * 0.36);
      spoke.rotation.x = -ang;
      spinGroup.add(spoke);
    }
    // Lug nut
    const lug = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.025, 6), rimMat);
    lug.rotation.z = Math.PI / 2;
    lug.position.set(outerX + sideDir * 0.018, Math.sin(baseAng) * 0.042, Math.cos(baseAng) * 0.042);
    spinGroup.add(lug);
  }

  // Brake disc (spins with wheel)
  const discGeo = new THREE.CylinderGeometry(radius * 0.48, radius * 0.48, 0.022, 22);
  discGeo.rotateZ(Math.PI / 2);
  const disc = new THREE.Mesh(discGeo, discMat);
  disc.position.x = sideDir * 0.02;
  spinGroup.add(disc);

  // Brake caliper (stationary on steerPivot so it doesn't spin!)
  const caliper = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.14, 0.09, 2, 0.015), caliperMat);
  caliper.position.set(sideDir * 0.035, 0.03, -radius * 0.38);
  steerPivot.add(caliper);

  bakeCarGroup(spinGroup);
  return { steerPivot, spinGroup };
}

function buildInterior(group, spec, type, trimMat, glassMat) {
  const cabinZ = type === 'sports' ? -0.18 : type === 'suv' ? -0.22 : -0.15;
  const seatY = type === 'sports' ? 0.56 : type === 'suv' ? 0.84 : 0.68;
  const seatMat = new THREE.MeshStandardMaterial({
    color: type === 'sports' ? 0x1b1d24 : 0x2a2d36,
    roughness: 0.72
  });
  const dashGlowMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    emissive: 0x00d4ff,
    emissiveIntensity: 0.85,
    roughness: 0.25
  });

  // Twin bucket seats (driver + passenger)
  for (const sx of [-0.36, 0.36]) {
    const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.12, 0.48, 2, 0.03), seatMat);
    cushion.position.set(sx, seatY, cabinZ);
    group.add(cushion);

    const backrest = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.46, 0.12, 2, 0.03), seatMat);
    backrest.position.set(sx, seatY + 0.24, cabinZ - 0.18);
    backrest.rotation.x = -0.18;
    group.add(backrest);

    const headrest = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.15, 0.09, 2, 0.025), seatMat);
    headrest.position.set(sx, seatY + 0.52, cabinZ - 0.22);
    group.add(headrest);
  }

  // Dashboard + glowing digital infotainment screen
  const dash = new THREE.Mesh(new RoundedBoxGeometry(spec.w * 0.74, 0.22, 0.36, 2, 0.04), trimMat);
  dash.position.set(0, seatY + 0.28, cabinZ + 0.56);
  group.add(dash);

  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.02), dashGlowMat);
  screen.position.set(0.02, seatY + 0.34, cabinZ + 0.39);
  screen.rotation.x = -0.25;
  group.add(screen);

  // Steering wheel (right-hand drive for Hong Kong!)
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 20), trimMat);
  wheelRing.position.set(0.36, seatY + 0.34, cabinZ + 0.32);
  wheelRing.rotation.x = 0.42;
  group.add(wheelRing);

  const hub = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.03), trimMat);
  hub.position.copy(wheelRing.position);
  hub.rotation.x = 0.42;
  group.add(hub);
  void glassMat;
}

function createCarMesh(type) {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.taxi;
  const group = new THREE.Group();
  const halfD = spec.d / 2;
  const halfW = spec.w / 2;
  const wheelRadius = type === 'suv' ? 0.39 : 0.34;
  const wheelZ = halfD - 0.74;

  const bodyMat = new THREE.MeshStandardMaterial({
    color: spec.bodyColor,
    roughness: 0.16,
    metalness: 0.65,
    envMapIntensity: 1.25
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: spec.roofColor,
    roughness: 0.2,
    metalness: 0.55,
    envMapIntensity: 1.15
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f1d2d,
    roughness: 0.08,
    metalness: 0.85,
    transparent: true,
    opacity: 0.72,
    envMapIntensity: 1.35
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x151820, roughness: 0.55, metalness: 0.3 });
  const wellMat = new THREE.MeshStandardMaterial({ color: 0x0b0c10, roughness: 0.92 });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe8edf3,
    roughness: 0.12,
    metalness: 0.96,
    envMapIntensity: 1.6
  });

  // 1. Central Underbody Chassis (narrower than wheels so wheels nest inside recessed wheel wells)
  const underbody = new THREE.Mesh(
    new RoundedBoxGeometry(spec.w - 0.58, 0.34, spec.d - 0.35, 3, 0.05),
    wellMat
  );
  underbody.position.set(0, 0.42, 0);
  group.add(underbody);

  // 2. Sculpted Multi-Point Aerodynamic Lower Body Profile
  let lowerProfile;
  let hoodY;
  let roofY;
  let cabinFrontZ;
  let cabinRearZ;
  let roofFrontZ;
  let roofRearZ;

  if (type === 'sports') {
    hoodY = 0.74;
    roofY = 1.24;
    cabinFrontZ = 0.78;
    cabinRearZ = -1.38;
    roofFrontZ = 0.18;
    roofRearZ = -0.85;
    lowerProfile = [
      [-halfD + 0.04, 0.32],
      [halfD - 0.16, 0.30],
      [halfD, 0.48],
      [halfD - 0.1, 0.66],
      [halfD - 0.55, 0.76],
      [0.82, 0.84],
      [-1.35, 0.88],
      [-halfD, 0.86],
      [-halfD - 0.02, 0.52]
    ];
  } else if (type === 'suv') {
    hoodY = 1.02;
    roofY = 1.76;
    cabinFrontZ = 0.98;
    cabinRearZ = -halfD + 0.14;
    roofFrontZ = 0.56;
    roofRearZ = -halfD + 0.24;
    lowerProfile = [
      [-halfD + 0.05, 0.40],
      [halfD - 0.06, 0.38],
      [halfD, 0.72],
      [halfD - 0.1, 0.98],
      [1.04, 1.06],
      [-halfD + 0.1, 1.06],
      [-halfD, 0.62]
    ];
  } else {
    // HK Red Taxi / HK Police Sedan
    hoodY = 0.84;
    roofY = 1.48;
    cabinFrontZ = 1.0;
    cabinRearZ = -1.48;
    roofFrontZ = 0.45;
    roofRearZ = -0.98;
    lowerProfile = [
      [-halfD + 0.04, 0.34],
      [halfD - 0.08, 0.32],
      [halfD, 0.62],
      [halfD - 0.12, 0.78],
      [1.06, 0.88],
      [-1.46, 0.92],
      [-halfD + 0.06, 0.88],
      [-halfD, 0.52]
    ];
  }

  // Main upper body beltline shell (tucked slightly inward at wheel arches)
  const mainBody = createExtrudedProfile(lowerProfile, spec.w - 0.18, bodyMat, 0.07);
  group.add(mainBody);

  // Sculpted Hood Power-Dome & Front Fender Bulges
  const hoodCrease = new THREE.Mesh(
    new RoundedBoxGeometry(spec.w * 0.54, 0.08, 1.05, 3, 0.03),
    bodyMat
  );
  hoodCrease.position.set(0, hoodY + 0.02, cabinFrontZ + 0.52);
  hoodCrease.rotation.x = 0.08;
  group.add(hoodCrease);

  // Side Rocker Skirts (between front and rear wheels)
  const skirtLen = wheelZ * 2 - wheelRadius * 2.25;
  for (const sx of [-1, 1]) {
    const skirt = new THREE.Mesh(
      new RoundedBoxGeometry(0.14, 0.16, skirtLen, 2, 0.03),
      type === 'sports' ? trimMat : bodyMat
    );
    skirt.position.set(sx * (halfW - 0.06), 0.34, 0);
    group.add(skirt);

    // Door panel contour + chrome/dark door handles
    const beltStrip = new THREE.Mesh(
      new THREE.BoxGeometry(0.035, 0.06, skirtLen * 0.96),
      type === 'police'
        ? new THREE.MeshStandardMaterial({ map: createPoliceLiveryTexture(), roughness: 0.35 })
        : type === 'taxi'
          ? chromeMat
          : trimMat
    );
    beltStrip.position.set(sx * (halfW - 0.015), hoodY - 0.14, 0);
    group.add(beltStrip);

    for (const hz of [0.16, -0.58]) {
      const handle = new THREE.Mesh(
        new RoundedBoxGeometry(0.04, 0.035, 0.16, 2, 0.01),
        type === 'taxi' ? chromeMat : trimMat
      );
      handle.position.set(sx * (halfW - 0.01), hoodY - 0.03, hz);
      group.add(handle);
    }
  }

  // 3. Recessed Wheel Wells & Flared Fender Arches
  for (const sx of [-1, 1]) {
    for (const wz of [wheelZ, -wheelZ]) {
      // Dark interior wheel arch tub
      const wellGeo = new THREE.CylinderGeometry(wheelRadius + 0.09, wheelRadius + 0.09, 0.32, 20, 1, false, 0, Math.PI);
      wellGeo.rotateZ(Math.PI / 2);
      const well = new THREE.Mesh(wellGeo, wellMat);
      well.position.set(sx * (halfW - 0.16), wheelRadius + 0.01, wz);
      group.add(well);

      // Sculpted body-colored flared fender arch
      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(wheelRadius + 0.085, 0.058, 10, 22, Math.PI),
        type === 'suv' ? trimMat : bodyMat
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(sx * (halfW - 0.025), wheelRadius + 0.02, wz);
      arch.castShadow = true;
      group.add(arch);
    }
  }

  // 4. Transparent Glass Cabin + Roof + A/B/C Pillars + Visible Interior
  buildInterior(group, spec, type, trimMat, glassMat);

  const beltY = hoodY + 0.02;
  const glassMesh = createExtrudedProfile(
    [
      [cabinRearZ + 0.08, beltY],
      [cabinFrontZ - 0.06, beltY],
      [roofFrontZ - 0.04, roofY - 0.05],
      [roofRearZ + 0.04, roofY - 0.05]
    ],
    spec.w * 0.78,
    glassMat,
    0.03
  );
  glassMesh.castShadow = false;
  group.add(glassMesh);

  // Solid Roof Panel
  const roofLen = roofFrontZ - roofRearZ;
  const roofMesh = new THREE.Mesh(
    new RoundedBoxGeometry(spec.w * 0.78, 0.08, roofLen + 0.08, 3, 0.03),
    roofMat
  );
  roofMesh.position.set(0, roofY - 0.02, (roofFrontZ + roofRearZ) / 2);
  roofMesh.castShadow = true;
  group.add(roofMesh);

  // A, B, C Pillars (left & right) for authentic car framing
  const pillarH = roofY - beltY;
  for (const sx of [-1, 1]) {
    const px = sx * (spec.w * 0.39);
    // A-pillar (sloped windshield frame)
    const aLen = Math.hypot(cabinFrontZ - roofFrontZ, pillarH);
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, aLen, 0.08), roofMat);
    aPillar.position.set(px, (beltY + roofY) / 2 - 0.01, (cabinFrontZ + roofFrontZ) / 2);
    aPillar.rotation.x = -Math.atan2(cabinFrontZ - roofFrontZ, pillarH);
    group.add(aPillar);

    // B-pillar (vertical center door pillar)
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.065, pillarH * 0.94, 0.11), trimMat);
    bPillar.position.set(px, (beltY + roofY) / 2 - 0.02, (roofFrontZ + roofRearZ) * 0.45);
    group.add(bPillar);

    // C-pillar (rear sloped pillar)
    const cLen = Math.hypot(roofRearZ - cabinRearZ, pillarH);
    const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.075, cLen, 0.12), roofMat);
    cPillar.position.set(px, (beltY + roofY) / 2 - 0.01, (roofRearZ + cabinRearZ) / 2);
    cPillar.rotation.x = Math.atan2(roofRearZ - cabinRearZ, pillarH);
    group.add(cPillar);

    // Aerodynamic Side Mirrors on A-pillar stalks
    const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.035, 0.05), trimMat);
    stalk.position.set(sx * (halfW - 0.02), beltY + 0.04, cabinFrontZ - 0.25);
    group.add(stalk);

    const mirrorCap = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.1, 0.12, 2, 0.03), bodyMat);
    mirrorCap.position.set(sx * (halfW + 0.07), beltY + 0.07, cabinFrontZ - 0.27);
    mirrorCap.castShadow = true;
    group.add(mirrorCap);
  }

  // 5. Front Grille, Lower Air Dam Splitter, Rear Diffuser & Chrome Exhausts
  const grilleW = spec.w * 0.52;
  const grilleY = type === 'suv' ? 0.68 : 0.52;
  const grilleFrame = new THREE.Mesh(new RoundedBoxGeometry(grilleW, 0.24, 0.08, 2, 0.02), trimMat);
  grilleFrame.position.set(0, grilleY, halfD + 0.02);
  group.add(grilleFrame);

  // Chrome grille slats
  for (let s = -1; s <= 1; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(grilleW * 0.92, 0.018, 0.09), chromeMat);
    slat.position.set(0, grilleY + s * 0.06, halfD + 0.03);
    group.add(slat);
  }

  // Front & rear sculpted bumpers + lower splitter / diffuser
  const frontLip = new THREE.Mesh(new RoundedBoxGeometry(spec.w * 0.96, 0.1, 0.2, 2, 0.025), trimMat);
  frontLip.position.set(0, 0.30, halfD + 0.01);
  group.add(frontLip);

  const rearDiffuser = new THREE.Mesh(new RoundedBoxGeometry(spec.w * 0.94, 0.16, 0.18, 2, 0.03), trimMat);
  rearDiffuser.position.set(0, 0.34, -halfD - 0.01);
  group.add(rearDiffuser);

  // Diffuser fins
  for (const fx of [-0.36, -0.12, 0.12, 0.36]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.22), trimMat);
    fin.position.set(fx, 0.31, -halfD - 0.02);
    group.add(fin);
  }

  // Chrome dual/quad exhaust tips
  const exhaustXs = type === 'sports' ? [-0.58, -0.44, 0.44, 0.58] : [-0.52, 0.52];
  for (const ex of exhaustXs) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.18, 12), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.31, -halfD - 0.07);
    group.add(pipe);
  }

  // 6. Authentic Texted Hong Kong License Plates (White front, Yellow rear)
  const frontPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.12, 0.025),
    new THREE.MeshBasicMaterial({ map: createLicensePlateTexture(spec.plateText, false) })
  );
  frontPlate.position.set(0, 0.38, halfD + 0.085);
  group.add(frontPlate);

  const rearPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.12, 0.025),
    new THREE.MeshBasicMaterial({ map: createLicensePlateTexture(spec.plateText, true) })
  );
  rearPlate.position.set(0, 0.49, -halfD - 0.085);
  group.add(rearPlate);

  // 7. Multi-Element LED Headlights & Tail Light Bars (Bloom-ready)
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xfff3d1,
    emissiveIntensity: 2.0,
    roughness: 0.15
  });
  const drlMat = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 1.8,
    roughness: 0.2
  });
  for (const sx of [-1, 1]) {
    const housing = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.15, 0.1, 2, 0.02), trimMat);
    housing.position.set(sx * (halfW * 0.68), grilleY + 0.08, halfD - 0.01);
    group.add(housing);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.08, 12), headMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(sx * (halfW * 0.66), grilleY + 0.09, halfD + 0.02);
    group.add(lens);

    const drl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.04), drlMat);
    drl.position.set(sx * (halfW * 0.68), grilleY + 0.025, halfD + 0.04);
    group.add(drl);
  }

  const tailLights = [];
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0x991122,
    emissive: 0xff2a4b,
    emissiveIntensity: 1.0,
    roughness: 0.2
  });
  for (const sx of [-1, 1]) {
    const tHousing = new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.14, 0.08, 2, 0.02), trimMat);
    tHousing.position.set(sx * (halfW * 0.65), hoodY - 0.12, -halfD - 0.01);
    group.add(tHousing);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.09, 0.05), tailMat);
    tl.position.set(sx * (halfW * 0.65), hoodY - 0.12, -halfD - 0.035);
    group.add(tl);
  }

  // 8. Vehicle-Specific Signature Details
  if (type === 'taxi') {
    const signTex = createTaxiSignTexture();
    const signBox = new THREE.Mesh(
      new RoundedBoxGeometry(0.78, 0.23, 0.30, 2, 0.04),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissiveMap: signTex,
        emissive: 0xffd166,
        emissiveIntensity: 0.75,
        roughness: 0.3
      })
    );
    signBox.position.set(0, roofY + 0.12, 0.08);
    group.add(signBox);
  } else if (type === 'sports') {
    // Swan-neck carbon GT wing + side aero vents + neon underglow
    const wing = new THREE.Mesh(new RoundedBoxGeometry(spec.w * 0.96, 0.055, 0.34, 2, 0.015), trimMat);
    wing.position.set(0, 1.12, -halfD + 0.22);
    wing.rotation.x = 0.08;
    wing.castShadow = true;
    group.add(wing);
    for (const sx of [-0.52, 0.52]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.14), trimMat);
      strut.position.set(sx, 0.98, -halfD + 0.22);
      group.add(strut);
    }
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.w * 0.96, spec.d * 0.86),
      new THREE.MeshBasicMaterial({ color: 0xff2a85, transparent: true, opacity: 0.42, side: THREE.DoubleSide })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.06;
    group.add(glow);
  } else if (type === 'suv') {
    // Roof rails + panoramic glass sunroof
    for (const sx of [-0.62, 0.62]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.07, 1.85, 2, 0.02), chromeMat);
      rail.position.set(sx, roofY + 0.04, -0.35);
      group.add(rail);
    }
    const sunroof = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.025, 1.1), glassMat);
    sunroof.position.set(0, roofY + 0.025, -0.3);
    group.add(sunroof);
  } else if (type === 'police') {
    // Glowing red/blue police lightbar
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.24), trimMat);
    barBase.position.set(0, roofY + 0.04, 0.05);
    group.add(barBase);
    const bluePod = new THREE.Mesh(
      new RoundedBoxGeometry(0.45, 0.12, 0.22, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 2.2 })
    );
    bluePod.position.set(-0.28, roofY + 0.11, 0.05);
    group.add(bluePod);
    const redPod = new THREE.Mesh(
      new RoundedBoxGeometry(0.45, 0.12, 0.22, 2, 0.03),
      new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xef4444, emissiveIntensity: 2.2 })
    );
    redPod.position.set(0.28, roofY + 0.11, 0.05);
    group.add(redPod);
  }

  // Merge static chassis meshes per material before attaching wheel pivots
  bakeCarGroup(group);
  const mergedTail = group.children.find((c) => c.isMesh && c.material === tailMat);
  if (mergedTail) tailLights.push(mergedTail);

  // 9. High-Detail Alloy Wheels + Front Steering Pivots
  const wheels = [];
  const frontSteerPivots = [];
  const wx = halfW - 0.11;
  const wheelCoords = [
    [-wx, wheelZ, true, true],
    [wx, wheelZ, false, true],
    [-wx, -wheelZ, true, false],
    [wx, -wheelZ, false, false]
  ];
  for (const [x, z, isLeft, isFront] of wheelCoords) {
    const { steerPivot, spinGroup } = createDetailedWheel(wheelRadius, 0.25, spec.caliperColor, isLeft);
    steerPivot.position.set(x, wheelRadius, z);
    group.add(steerPivot);
    wheels.push(spinGroup);
    if (isFront) frontSteerPivots.push(steerPivot);
  }

  return { group, wheels, frontSteerPivots, tailLights, spec };
}

export function createVehicleManager(scene, city) {
  const vehicles = [];

  function spawnVehicle(type, x, z, rotY = 0, isTraffic = false, wayIdx = -1) {
    const { group, wheels, frontSteerPivots, tailLights, spec } = createCarMesh(type);
    const groundY = city.getGroundHeight ? city.getGroundHeight(x, z) : 0;
    group.rotation.order = 'YXZ';
    group.position.set(x, groundY, z);
    group.rotation.y = rotY;
    scene.add(group);

    const ways = city.drivableWays || [];
    const way = wayIdx >= 0 && ways[wayIdx] ? ways[wayIdx] : null;

    const v = {
      id: vehicles.length + 1,
      type,
      spec,
      mesh: group,
      wheels,
      frontSteerPivots,
      tailLights,
      speed: 0,
      steerAngle: 0,
      isTraffic,
      hasDriver: isTraffic,
      occupiedByPlayer: false,
      wayPts: way ? way.pts : null,
      wayPtIdx: 1,
      wayDir: 1,
      radius: 2.3
    };
    vehicles.push(v);
    return v;
  }

  // Starter parked vehicles around HK Shue Yan University Main Building & Braemar Hill
  // Wai Tsui Crescent road centerline beside Shue Yan Main Building entrance
  spawnVehicle('taxi', -222.5, 340.1, 1.50, false);
  spawnVehicle('sports', -264, 354.5, 2.38, false);
  // Wai Tsui Crescent / Braemar Hill Road junction (SUV ready for hillside trails!)
  spawnVehicle('suv', -62, 486, -Math.PI * 0.35, false);
  // Cloud View Rd / Braemar Hill Rd / Choi Sai Woo Park
  spawnVehicle('police', 34, 282, -Math.PI * 0.28, false);
  spawnVehicle('taxi', 94, 236, Math.PI * 0.25, false);

  // Real-road traffic vehicles cruising along Braemar Hill & Shue Yan streets
  const ways = city.drivableWays || [];
  const types = ['taxi', 'sports', 'suv', 'police'];
  let spawnedTraffic = 0;
  for (let wi = 0; wi < ways.length && spawnedTraffic < 8; wi += Math.max(1, Math.floor(ways.length / 8))) {
    const w = ways[wi];
    if (!w || w.pts.length < 2) continue;
    const p0 = w.pts[0];
    const p1 = w.pts[1];
    if (p0[0] < -440 || p0[0] > 400 || p0[1] < 105 || p0[1] > 690) continue;
    const rot = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
    spawnVehicle(types[spawnedTraffic % types.length], p0[0], p0[1], rot, true, wi);
    spawnedTraffic++;
  }

  function resolveBuildingCollision(v) {
    if (city.resolveCircleCollision && city.resolveCircleCollision(v.mesh.position, 1.9)) {
      v.speed *= -0.35;
    }
  }

  function update(dt, playerVehicle, input) {
    for (const v of vehicles) {
      let targetSteerVis = 0;

      if (v === playerVehicle) {
        const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
        const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
        const handbrake = input.handbrake;
        targetSteerVis = steer * 0.42;

        if (throttle > 0) {
          v.speed += v.spec.accel * dt;
        } else if (throttle < 0) {
          v.speed -= v.spec.accel * 1.15 * dt;
        } else {
          v.speed *= Math.pow(0.28, dt);
        }

        if (handbrake) {
          v.speed *= Math.pow(0.08, dt);
        }

        v.speed = THREE.MathUtils.clamp(v.speed, -v.spec.maxSpeed * 0.4, v.spec.maxSpeed);

        const speedFactor = Math.min(1, Math.abs(v.speed) / 6);
        const dirSign = v.speed >= -0.2 ? 1 : -1;
        const turnMult = handbrake ? 1.45 : 1.0;
        v.mesh.rotation.y += steer * v.spec.turnSpeed * speedFactor * dirSign * turnMult * dt;

        const fwdX = Math.sin(v.mesh.rotation.y);
        const fwdZ = Math.cos(v.mesh.rotation.y);
        v.mesh.position.x += fwdX * v.speed * dt;
        v.mesh.position.z += fwdZ * v.speed * dt;

        const braking = throttle < 0 || handbrake;
        for (const tl of v.tailLights) {
          tl.material.emissiveIntensity = braking ? 3.2 : 0.95;
        }

        resolveBuildingCollision(v);
      } else if (v.isTraffic && v.hasDriver) {
        const targetSpeed = 11;
        v.speed = THREE.MathUtils.lerp(v.speed, targetSpeed, dt * 2);

        if (v.wayPts && v.wayPts.length >= 2) {
          const tgt = v.wayPts[v.wayPtIdx];
          const dx = tgt[0] - v.mesh.position.x;
          const dz = tgt[1] - v.mesh.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 3.5) {
            v.wayPtIdx += v.wayDir;
            if (v.wayPtIdx >= v.wayPts.length) {
              v.wayDir = -1;
              v.wayPtIdx = Math.max(0, v.wayPts.length - 2);
            } else if (v.wayPtIdx < 0) {
              v.wayDir = 1;
              v.wayPtIdx = Math.min(v.wayPts.length - 1, 1);
            }
          } else {
            const desiredRot = Math.atan2(dx, dz);
            let diff = desiredRot - v.mesh.rotation.y;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            v.mesh.rotation.y += diff * Math.min(1, dt * 4.5);
            targetSteerVis = THREE.MathUtils.clamp(diff, -0.35, 0.35);
          }
        }

        const fwdX = Math.sin(v.mesh.rotation.y);
        const fwdZ = Math.cos(v.mesh.rotation.y);
        v.mesh.position.x += fwdX * v.speed * dt;
        v.mesh.position.z += fwdZ * v.speed * dt;
        resolveBuildingCollision(v);
      } else {
        v.speed *= Math.pow(0.15, dt);
        if (Math.abs(v.speed) > 0.1) {
          v.mesh.position.x += Math.sin(v.mesh.rotation.y) * v.speed * dt;
          v.mesh.position.z += Math.cos(v.mesh.rotation.y) * v.speed * dt;
          resolveBuildingCollision(v);
        }
      }

      if (city.getGroundHeight) {
        const px = v.mesh.position.x;
        const pz = v.mesh.position.z;
        const py = city.getGroundHeight(px, pz);

        // Smooth 3D hillside pitch & roll orientation on Braemar Hill slopes
        const ry = v.mesh.rotation.y;
        const fx = Math.sin(ry), fz = Math.cos(ry);
        const rx = fz, rz = -fx;
        const hFwd = city.getGroundHeight(px + fx * 1.6, pz + fz * 1.6);
        const hRear = city.getGroundHeight(px - fx * 1.6, pz - fz * 1.6);
        const hLeft = city.getGroundHeight(px + rx * 0.9, pz + rz * 0.9);
        const hRight = city.getGroundHeight(px - rx * 0.9, pz - rz * 0.9);
        // Crest-safe wheel contact height so tires never dip into convex slopes or road decks
        v.mesh.position.y = Math.max(py, (hFwd + hRear) * 0.5, (hLeft + hRight) * 0.5) + 0.03;
        const targetPitch = -Math.atan2(hFwd - hRear, 3.2);
        const targetRoll = Math.atan2(hLeft - hRight, 1.8);
        const blend = Math.min(1, dt * 12);
        v.mesh.rotation.x = THREE.MathUtils.lerp(v.mesh.rotation.x, targetPitch, blend);
        v.mesh.rotation.z = THREE.MathUtils.lerp(v.mesh.rotation.z, targetRoll, blend);
      }

      // Smooth front wheel steering & wheel spin
      v.steerAngle = THREE.MathUtils.lerp(v.steerAngle, targetSteerVis, Math.min(1, dt * 10));
      for (const sp of v.frontSteerPivots) {
        sp.rotation.y = v.steerAngle;
      }
      for (const w of v.wheels) {
        w.rotation.x += v.speed * dt * 1.4;
      }
    }

    for (let i = 0; i < vehicles.length; i++) {
      for (let j = i + 1; j < vehicles.length; j++) {
        const a = vehicles[i];
        const b = vehicles[j];
        const dx = b.mesh.position.x - a.mesh.position.x;
        const dz = b.mesh.position.z - a.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        const minDist = 3.6;
        if (dist > 0.001 && dist < minDist) {
          const push = (minDist - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.mesh.position.x -= nx * push;
          a.mesh.position.z -= nz * push;
          b.mesh.position.x += nx * push;
          b.mesh.position.z += nz * push;
          a.speed *= 0.6;
          b.speed *= 0.6;
        }
      }
    }
  }

  function findNearestVehicle(pos, maxDist = 5.0) {
    let best = null;
    let bestDist = maxDist;
    for (const v of vehicles) {
      const d = pos.distanceTo(v.mesh.position);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }
    return best;
  }

  return { vehicles, spawnVehicle, update, findNearestVehicle };
}
