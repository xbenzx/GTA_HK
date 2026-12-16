import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  asphaltSet, pavementSet, facadeSet, shueYanFacadeSet, floraAtlas, hillsideGrassSet,
  FACADE_COUNT, FACADE_RES_COUNT, FACADE_TILE_W, FACADE_TILE_H,
  toTexture, makeCanvas, rng
} from './textures.js';

function normalizeGeo(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const clean = new THREE.BufferGeometry();
  const count = g.attributes.position.count;
  clean.setAttribute('position', g.attributes.position);
  if (g.attributes.normal) {
    clean.setAttribute('normal', g.attributes.normal);
  } else {
    clean.computeVertexNormals();
  }
  if (g.attributes.uv) {
    clean.setAttribute('uv', g.attributes.uv);
  } else {
    clean.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (g.attributes.color) {
    clean.setAttribute('color', g.attributes.color);
  }
  return clean;
}

function mergeSafe(list) {
  if (!list.length) return null;
  const hasColor = list.some((g) => !!g.attributes.color);
  const norm = list.map((g) => {
    const c = normalizeGeo(g);
    if (hasColor && !c.attributes.color) {
      const n = c.attributes.position.count;
      const arr = new Float32Array(n * 3).fill(1);
      c.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    }
    return c;
  });
  return mergeGeometries(norm, false);
}

function colorize(geo, hex) {
  const c = new THREE.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function placed(geo, x, y, z, ry = 0, rx = 0, rz = 0) {
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
  geo.applyMatrix4(m);
  return geo;
}

function instanced(geo, mat, items, { shadow = false, receive = true } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const o = new THREE.Object3D();
  const c = new THREE.Color();
  items.forEach((it, i) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    o.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (it.color !== undefined) m.setColorAt(i, c.set(it.color));
  });
  m.count = items.length;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = shadow;
  m.receiveShadow = receive;
  m.computeBoundingSphere();
  return m;
}

// Subdivide long road segments so sloped Braemar Hill ribbons follow terrain seamlessly
function subdividePolyline(pts, maxSegLen = 5.5) {
  if (!pts || pts.length < 2) return pts || [];
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dist = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(dist / maxSegLen));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

// Build terrain-conforming road/trail ribbon with downward side curb skirts & record exact deck heights
function buildSlopedRibbonGeometry(rawPts, width, heightFn, yClear = 0.11, skirtDepth = 0.9, surfaceList = null) {
  const pts = subdividePolyline(rawPts, 5.5);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  const half = width / 2;
  const skirtHalf = half + 0.45;
  let distAcc = 0;
  let prevX = 0, prevZ = 0, prevY = 0;

  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    let dx = 0;
    let dz = 0;
    if (i < pts.length - 1) { dx += pts[i + 1][0] - x; dz += pts[i + 1][1] - z; }
    if (i > 0) { dx += x - pts[i - 1][0]; dz += z - pts[i - 1][1]; }
    const len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len;
    const nz = dx / len;

    if (i > 0) distAcc += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);

    const lx = x - nx * half, lz = z - nz * half;
    const rx = x + nx * half, rz = z + nz * half;
    const yL = heightFn(lx, lz);
    const yC = heightFn(x, z);
    const yR = heightFn(rx, rz);
    const roadY = Math.max(yL, yC, yR) + yClear;

    if (surfaceList && i > 0) {
      const pad = half + 0.45;
      surfaceList.push({
        ax: prevX, az: prevZ, ay: prevY,
        bx: x, bz: z, by: roadY,
        halfW: half,
        minX: Math.min(prevX, x) - pad, maxX: Math.max(prevX, x) + pad,
        minZ: Math.min(prevZ, z) - pad, maxZ: Math.max(prevZ, z) + pad
      });
    }
    prevX = x; prevZ = z; prevY = roadY;

    const olx = x - nx * skirtHalf, olz = z - nz * skirtHalf;
    const orx = x + nx * skirtHalf, orz = z + nz * skirtHalf;

    // 4 verts per station: [0] outer-left skirt bottom, [1] left edge, [2] right edge, [3] outer-right skirt bottom
    positions.push(
      olx, Math.min(yL, roadY) - skirtDepth, olz,
      lx, roadY, lz,
      rx, roadY, rz,
      orx, Math.min(yR, roadY) - skirtDepth, orz
    );
    normals.push(-nx, 0.35, -nz, 0, 1, 0, 0, 1, 0, nx, 0.35, nz);
    const vCoord = distAcc / 5.5;
    uvs.push(0, vCoord, 0.08, vCoord, width / 5.5, vCoord, width / 5.5 + 0.08, vCoord);

    if (i < pts.length - 1) {
      const b = i * 4;
      const n = (i + 1) * 4;
      indices.push(b + 0, b + 1, n + 0, b + 1, n + 1, n + 0);
      indices.push(b + 1, b + 2, n + 1, b + 2, n + 2, n + 1);
      indices.push(b + 2, b + 3, n + 2, b + 3, n + 3, n + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildSlopedPolygonGeo(pts, heightFn, yOff = 0.08, uvScale = 12) {
  const shape = new THREE.Shape();
  shape.moveTo(pts[0][0], -pts[0][1]);
  for (let i = 1; i < pts.length; i++) shape.lineTo(pts[i][0], -pts[i][1]);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i);
    const pz = pos.getZ(i);
    pos.setY(i, heightFn(px, pz) + yOff);
    uv.setXY(i, px / uvScale, pz / uvScale);
  }
  geo.computeVertexNormals();
  return geo;
}

function boxUV(geo, w, h, d, mx, my) {
  const uv = geo.attributes.uv;
  const faces = [
    [d / mx, h / my], [d / mx, h / my],
    [w / mx, d / my], [w / mx, d / my],
    [w / mx, h / my], [w / mx, h / my]
  ];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * faces[f][0], uv.getY(i) * faces[f][1]);
    }
  }
  return geo;
}

function fitBuildingOBB(pts) {
  if (!pts || pts.length < 3) return null;
  let bestLen = 0;
  let ux = 1, uz = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len > bestLen) {
      bestLen = len;
      ux = dx / len;
      uz = dz / len;
    }
  }
  if (bestLen < 0.5) return null;
  const vx = -uz, vz = ux;
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [px, pz] of pts) {
    const u = px * ux + pz * uz;
    const v = px * vx + pz * vz;
    if (u < minU) minU = u; if (u > maxU) maxU = u;
    if (v < minV) minV = v; if (v > maxV) maxV = v;
  }
  const w = maxU - minU, d = maxV - minV;
  if (w < 4.5 || d < 4.5) return null;
  const cu = (minU + maxU) / 2, cv = (minV + maxV) / 2;
  const cx = cu * ux + cv * vx;
  const cz = cu * uz + cv * vz;
  const ry = Math.atan2(-uz, ux);
  const hw = w / 2, hd = d / 2;
  const ring = [
    [cx - hw * ux - hd * vx, cz - hw * uz - hd * vz],
    [cx + hw * ux - hd * vx, cz + hw * uz - hd * vz],
    [cx + hw * ux + hd * vx, cz + hw * uz + hd * vz],
    [cx - hw * ux + hd * vx, cz - hw * uz + hd * vz]
  ];
  return { cx, cz, w, d, ry, ux, uz, vx, vz, ring };
}

// ---------------------------------------------------------------------------
// Geometry Builders for Realistic Instanced Flora (Trees, Palms, Bushes, Grass)
// ---------------------------------------------------------------------------
function createTreeTrunkGeo() {
  const parts = [];
  const main = new THREE.CylinderGeometry(0.16, 0.34, 4.1, 6, 3);
  const pos = main.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = (y + 2.05) / 4.1;
    pos.setX(i, pos.getX(i) + Math.sin(t * 2.1) * 0.14);
  }
  main.computeVertexNormals();
  parts.push(placed(main, 0, 2.05, 0));

  for (let b = 0; b < 3; b++) {
    const a = (b * Math.PI * 2) / 3 + 0.4;
    const br = new THREE.CylinderGeometry(0.065, 0.14, 2.4, 5);
    br.translate(0, 1.2, 0);
    br.rotateZ(-0.62);
    br.rotateY(a);
    br.translate(0, 3.05, 0);
    parts.push(br);
  }
  return mergeSafe(parts);
}

function createTreeCrownGeo(cardScale = 1) {
  // 5 intersecting arched canopy planes give full 3D leaf silhouette from ground & sky
  const specs = [
    { x: 0, y: 5.5, z: 0, ry: 0.2, rx: 0.1, w: 5.0, h: 4.5 },
    { x: 0, y: 5.5, z: 0, ry: 1.77, rx: -0.1, w: 5.0, h: 4.5 },
    { x: 0.85, y: 4.85, z: 0.65, ry: 0.9, rx: 0.38, w: 4.1, h: 3.7 },
    { x: -0.95, y: 4.9, z: -0.45, ry: 2.35, rx: 0.34, w: 4.0, h: 3.6 },
    { x: 0.1, y: 6.15, z: -0.1, ry: 0.7, rx: 1.38, w: 4.6, h: 4.6 }
  ];
  const parts = [];
  for (const s of specs) {
    const g = new THREE.PlaneGeometry(s.w * cardScale, s.h * cardScale, 2, 2);
    const p = g.attributes.position;
    const cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i);
      const py = p.getY(i);
      const r = Math.hypot(px / (s.w * 0.5), py / (s.h * 0.5));
      // Slight dome bulge & internal core self-shading for natural sunlit volume
      p.setZ(i, (1 - Math.min(1, r * 0.65)) * 0.55);
      const shade = 0.62 + (py / (s.h * cardScale) + 0.5) * 0.38;
      cols[i * 3] = shade;
      cols[i * 3 + 1] = shade;
      cols[i * 3 + 2] = shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    parts.push(placed(g, s.x * cardScale, s.y * cardScale, s.z * cardScale, s.ry, s.rx));
  }
  return mergeSafe(parts);
}

function createPalmGeo() {
  const trunkSeg = new THREE.CylinderGeometry(0.14, 0.28, 7.6, 7, 8);
  const pos = trunkSeg.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + 3.8) / 7.6;
    pos.setX(i, pos.getX(i) + t * t * 0.65);
  }
  trunkSeg.computeVertexNormals();
  trunkSeg.translate(0, 3.8, 0);

  const fronds = [];
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI * 2) / 8 + (i % 2) * 0.14;
    const f = new THREE.PlaneGeometry(1.5, 3.6, 1, 5);
    f.translate(0, 1.8, 0);
    const fp = f.attributes.position;
    for (let k = 0; k < fp.count; k++) {
      const fy = fp.getY(k);
      const t = fy / 3.6;
      // Arch outward and droop tip realistically
      fp.setZ(k, fp.getZ(k) + t * 1.9);
      fp.setY(k, Math.sin(t * Math.PI * 0.72) * 1.5 - t * t * 0.85);
    }
    f.computeVertexNormals();
    f.rotateY(ang);
    f.translate(0.65, 7.35, 0);
    fronds.push(f);
  }
  return { trunkGeo: trunkSeg, frondGeo: mergeSafe(fronds) };
}

function createCrossClumpGeo(w, h, count = 3) {
  const parts = [];
  for (let i = 0; i < count; i++) {
    const p = new THREE.PlaneGeometry(w, h, 1, 1);
    p.translate(0, h * 0.46, 0);
    p.rotateY((i * Math.PI) / count);
    parts.push(p);
  }
  return mergeSafe(parts);
}

function applyWindSway(mat, uWindTime, swayScale = 0.22) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uWindTime;
    shader.vertexShader = `uniform float uWindTime;\n` + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float wFactor = max(0.0, transformed.y);
       #ifdef USE_INSTANCING
         float wPhase = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.41;
       #else
         float wPhase = 0.0;
       #endif
       transformed.x += sin(uWindTime * 1.8 + wPhase + transformed.y * 1.3) * ${swayScale.toFixed(3)} * wFactor;`
    );
  };
  mat.customProgramCacheKey = () => `wind_${swayScale.toFixed(3)}`;
  return mat;
}

// ---------------------------------------------------------------------------
// Dedicated Braemar Hill & HK Shue Yan University City Builder (北角寶馬山樹仁大學一帶)
// ---------------------------------------------------------------------------
export async function buildHongKongCity(scene, onStatus) {
  const cityGroup = new THREE.Group();
  scene.add(cityGroup);

  if (onStatus) onStatus('Loading Braemar Hill & Shue Yan map...');
  const mapRes = await fetch('./assets/hk_braemar_map.json');
  const mapData = await mapRes.json();

  const colliders = [];
  const buildingsForMinimap = [];
  const roadSegments = [];
  const drivableWays = [];
  const parkPolygons = [];
  const emissiveMats = [];
  const trailPolygons = [];

  // Focused playable Braemar Hill / Shue Yan / Choi Sai Woo bounds (山坡可行)
  const bounds = { minX: -460, maxX: 420, minZ: 95, maxZ: 740 };
  const center = { x: -120, z: 390 };
  const rand = rng(20261215);
  const uWindTime = { value: 0 };

  const trackEmissive = (mat, day, night, nightMap = null) => {
    emissiveMats.push({ mat, day, night, nightMap });
    mat.emissiveIntensity = day;
    return mat;
  };

  // --- 1. Continuous Walkable & Drivable Braemar Hill Terrain Height Function ---
  const POND_X = 231.1;
  const POND_Z = 265.1;

  function rawHillHeight(x, z) {
    const nz = Math.max(0, (z - 75) / 675);
    let h = 56 * Math.pow(nz, 1.3);
    const eastRidge = THREE.MathUtils.smoothstep(x, -20, 360) * THREE.MathUtils.smoothstep(z, 350, 740);
    const southPeak = THREE.MathUtils.smoothstep(z, 470, 745);
    h += eastRidge * 18;
    h += southPeak * (Math.sin(x * 0.011 + 0.6) * 5.2 + Math.cos(z * 0.014) * 3.4 + 7.5);
    h += Math.sin(x * 0.016 - 0.3) * Math.cos(z * 0.013 + 0.4) * (1.2 + nz * 2.6);
    return Math.max(0, h);
  }

  const POND_Y = rawHillHeight(POND_X, POND_Z);
  const surfaceSegments = [];

  function rawTerrainHeight(x, z) {
    let h = rawHillHeight(x, z);
    const pd = Math.hypot(x - POND_X, z - POND_Z);
    if (pd < 42) {
      const t = THREE.MathUtils.smoothstep(pd, 14, 42);
      h = POND_Y * (1 - t) + h * t;
    }
    return h;
  }

  // Terrain Mesh covering all of Braemar Hill & walkable hillside trails
  const terrainW = 1080;
  const terrainD = 800;
  const terrainSegX = 136;
  const terrainSegZ = 100;
  const terrainX0 = -20 - terrainW / 2;
  const terrainZ0 = 420 - terrainD / 2;
  const cellW = terrainW / terrainSegX;
  const cellD = terrainD / terrainSegZ;
  const strideX = terrainSegX + 1;
  const heightGrid = new Float32Array(strideX * (terrainSegZ + 1));

  const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainD, terrainSegX, terrainSegZ);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(-20, 0, 420);
  {
    const p = terrainGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const hy = rawTerrainHeight(p.getX(i), p.getZ(i));
      p.setY(i, hy);
      heightGrid[i] = hy;
    }
    terrainGeo.computeVertexNormals();
    const nrm = terrainGeo.attributes.normal;
    const cols = new Float32Array(p.count * 3);
    const cMeadow = new THREE.Color(0xffffff);
    const cRich = new THREE.Color(0x9fc47d);
    const cRock = new THREE.Color(0xb6aa96);
    const tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const slope = 1 - nrm.getY(i);
      const y = p.getY(i);
      tmp.copy(cMeadow).lerp(cRich, Math.min(1, y / 60) * 0.35);
      tmp.lerp(cRock, THREE.MathUtils.clamp((slope - 0.085) * 4.2, 0, 0.72));
      cols[i * 3] = tmp.r;
      cols[i * 3 + 1] = tmp.g;
      cols[i * 3 + 2] = tmp.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }

  // Exact barycentric triangle height matching PlaneGeometry (zero foot/tire clipping on slopes)
  function sampleTerrainMesh(x, z) {
    const gx = (x - terrainX0) / cellW;
    const gz = (z - terrainZ0) / cellD;
    if (gx < 0 || gx >= terrainSegX || gz < 0 || gz >= terrainSegZ) return rawTerrainHeight(x, z);
    const ix = gx | 0;
    const iz = gz | 0;
    const u = gx - ix;
    const v = gz - iz;
    const i00 = iz * strideX + ix;
    const h00 = heightGrid[i00];
    const h10 = heightGrid[i00 + 1];
    const h01 = heightGrid[i00 + strideX];
    const h11 = heightGrid[i00 + strideX + 1];
    if (u + v <= 1) return h00 + u * (h10 - h00) + v * (h01 - h00);
    return h11 + (1 - u) * (h01 - h11) + (1 - v) * (h10 - h11);
  }

  function getGroundHeight(x, z) {
    let y = sampleTerrainMesh(x, z);
    for (let i = 0; i < surfaceSegments.length; i++) {
      const s = surfaceSegments[i];
      if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
      const abx = s.bx - s.ax, abz = s.bz - s.az;
      const lenSq = abx * abx + abz * abz;
      const t = lenSq > 1e-6 ? THREE.MathUtils.clamp(((x - s.ax) * abx + (z - s.az) * abz) / lenSq, 0, 1) : 0;
      const dx = x - (s.ax + abx * t);
      const dz = z - (s.az + abz * t);
      const dSq = dx * dx + dz * dz;
      const lim = s.halfW + 0.4;
      if (dSq <= lim * lim) {
        const deckY = s.ay + (s.by - s.ay) * t;
        const d = Math.sqrt(dSq);
        if (d <= s.halfW) {
          if (deckY > y) y = deckY;
        } else {
          const blend = 1 - (d - s.halfW) / 0.4;
          const slopedY = y + (deckY - y) * blend;
          if (slopedY > y) y = slopedY;
        }
      }
    }
    return y;
  }
  const turfTex = hillsideGrassSet().albedo;
  const terrainMat = new THREE.MeshStandardMaterial({
    map: turfTex,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0,
    envMapIntensity: 0
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  cityGroup.add(terrainMesh);

  // Subtle distant Victoria Harbour vista north down-slope (single ultra-cheap water quad + skyline silhouettes)
  const northSlope = new THREE.Mesh(
    placed(new THREE.PlaneGeometry(1800, 420), 0, -0.6, -180, 0, -Math.PI / 2 + 0.015),
    new THREE.MeshStandardMaterial({ color: 0x456038, roughness: 0.96, envMapIntensity: 0 })
  );
  cityGroup.add(northSlope);

  const waterNormals = new THREE.TextureLoader().load('./assets/hd/waternormals.jpg', (t) => {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(30, 18);
  });
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0e5478,
    roughness: 0.14,
    metalness: 0.4,
    normalMap: waterNormals,
    normalScale: new THREE.Vector2(0.65, 0.65),
    envMapIntensity: 1.35
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3600, 1600), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, -4.5, -1160);
  cityGroup.add(water);

  // --- 2. Braemar Hill Roads, Walkable Hillside Trails & Choi Sai Woo Park ---
  const asp = asphaltSet();
  const roadMat = new THREE.MeshStandardMaterial({
    map: asp.albedo,
    roughness: 0.9,
    metalness: 0,
    envMapIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1
  });

  const groundRoadGeos = [];
  const paintGeos = [];
  const lampPositions = [];
  const roadPolylineList = [];

  const dashBase = new THREE.PlaneGeometry(0.2, 3.0);
  dashBase.rotateX(-Math.PI / 2);

  for (const r of mapData.roads || []) {
    if (!r.pts || r.pts.length < 2) continue;
    const width =
      r.kind === 'tertiary' || r.kind === 'tertiary_link' ? 10.2 :
      r.kind === 'unclassified' ? 8.8 :
      7.4;

    groundRoadGeos.push(buildSlopedRibbonGeometry(r.pts, width, rawTerrainHeight, 0.12, 1.0, surfaceSegments));
    roadSegments.push({ pts: r.pts, width, name: r.name, en: r.en, kind: r.kind });
    roadPolylineList.push({ pts: r.pts, halfW: width * 0.5 + 0.7 });

    if (r.pts.length >= 2) {
      drivableWays.push({ pts: r.pts, name: r.name, kind: r.kind });
    }

    // Center lane dashes tilted accurately with road deck elevation
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x0, z0] = r.pts[i];
      const [x1, z1] = r.pts[i + 1];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      if (segLen < 2) continue;
      const ang = Math.atan2(x1 - x0, z1 - z0);
      const y0 = getGroundHeight(x0, z0);
      const y1 = getGroundHeight(x1, z1);
      const slopePitch = -Math.atan2(y1 - y0, segLen);
      const colHex = r.en && r.en.includes('Braemar') ? 0xf5d04a : 0xf4f4ec;

      const steps = Math.floor(segLen / 7.5);
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / Math.max(1, steps);
        const lx = x0 + (x1 - x0) * t;
        const lz = z0 + (z1 - z0) * t;
        const ly = getGroundHeight(lx, lz) + 0.04;
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(lx, ly, lz),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(slopePitch, ang, 0, 'YXZ')),
          new THREE.Vector3(1, 1, 1)
        );
        const dg = colorize(dashBase.clone(), colHex);
        dg.applyMatrix4(m);
        paintGeos.push(dg);
      }

      if (segLen > 14 && i % 2 === 0 && (r.kind === 'tertiary' || r.kind === 'residential')) {
        const nx = -(z1 - z0) / segLen;
        const nz = (x1 - x0) / segLen;
        const lx = (x0 + x1) / 2 + nx * (width / 2 + 0.85);
        const lz = (z0 + z1) / 2 + nz * (width / 2 + 0.85);
        lampPositions.push({
          x: lx,
          y: getGroundHeight(lx, lz),
          z: lz,
          ry: Math.atan2(-nx, -nz)
        });
      }
    }
  }

  // Walkable Braemar Hill Country Hiking Trails & Shue Yan Campus Garden Walkways (山坡可行路徑)
  const braemarTrails = [
    [[-154, 636], [-115, 646], [-62, 658], [12, 672], [85, 656], [148, 618], [186, 560], [198, 492], [160, 424]],
    [[-210, 496], [-212, 435], [-210, 365], [-206, 338]],
    [[-108, 418], [-112, 376], [-138, 350], [-185, 342]],
    [[34, 282], [95, 255], [165, 248], [206, 260]]
  ];
  const trailGeos = [];
  for (const tr of braemarTrails) {
    trailGeos.push(buildSlopedRibbonGeometry(tr, 3.2, rawTerrainHeight, 0.08, 0.45, surfaceSegments));
    trailPolygons.push(tr);
    roadPolylineList.push({ pts: tr, halfW: 1.9 });
  }
  const trailMat = new THREE.MeshStandardMaterial({
    color: 0xc2ab87,
    roughness: 0.95,
    metalness: 0,
    envMapIntensity: 0
  });
  if (trailGeos.length) {
    const tMesh = new THREE.Mesh(mergeSafe(trailGeos), trailMat);
    tMesh.receiveShadow = true;
    cityGroup.add(tMesh);
  }

  if (groundRoadGeos.length) {
    const roadMesh = new THREE.Mesh(mergeSafe(groundRoadGeos), roadMat);
    roadMesh.receiveShadow = true;
    cityGroup.add(roadMesh);
  }
  if (paintGeos.length) {
    const pMesh = new THREE.Mesh(
      mergeSafe(paintGeos),
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, envMapIntensity: 0, polygonOffset: true, polygonOffsetFactor: -2 })
    );
    pMesh.receiveShadow = true;
    cityGroup.add(pMesh);
  }

  // Choi Sai Woo Pond (level inside park hollow)
  const pondMat = new THREE.MeshStandardMaterial({
    color: 0x1a728c, roughness: 0.1, metalness: 0.38, envMapIntensity: 1.35
  });
  for (const wat of mapData.waters || []) {
    if (wat.pts.length < 3) continue;
    const wMesh = new THREE.Mesh(buildSlopedPolygonGeo(wat.pts, () => POND_Y, 0.08, 12), pondMat);
    cityGroup.add(wMesh);
  }

  // Park Lawns & Sports Courts (Braemar Hill Playground, Choi Sai Woo, Service Reservoirs)
  const pav = pavementSet();
  const parkMat = new THREE.MeshStandardMaterial({
    map: turfTex, color: 0x7cb854, roughness: 0.92, envMapIntensity: 0
  });
  const parkGeos = [];
  for (const pk of mapData.parks || []) {
    if (pk.pts.length < 3) continue;
    parkPolygons.push(pk.pts);
    parkGeos.push(buildSlopedPolygonGeo(pk.pts, sampleTerrainMesh, 0.06, 16));
  }
  if (parkGeos.length) {
    const pm = new THREE.Mesh(mergeSafe(parkGeos), parkMat);
    pm.receiveShadow = true;
    cityGroup.add(pm);
  }

  // --- 3. Real 134 Braemar Hill & HK Shue Yan University Buildings (Sloped Podium Foundations) ---
  const facadeMats = [];
  for (let i = 0; i < FACADE_COUNT; i++) {
    const s = facadeSet(i);
    const isGlass = s.kind === 'glass';
    const m = new THREE.MeshStandardMaterial({
      map: s.albedo,
      roughness: isGlass ? 0.28 : 0.86,
      metalness: isGlass ? 0.55 : 0.02,
      emissive: 0xffffff,
      envMapIntensity: 0
    });
    trackEmissive(m, 0.0, 1.4, s.emissive);
    facadeMats.push(m);
  }
  // Dedicated Hong Kong Shue Yan University orange & white tiled academic facade
  const sySet = shueYanFacadeSet();
  const campusMat = new THREE.MeshStandardMaterial({
    map: sySet.albedo,
    roughness: 0.72,
    metalness: 0.04,
    emissive: 0xffffff,
    envMapIntensity: 0
  });
  trackEmissive(campusMat, 0.0, 1.15, sySet.emissive);
  facadeMats.push(campusMat);
  const CAMPUS_MAT_IDX = facadeMats.length - 1;

  const wallBuckets = facadeMats.map(() => []);
  const podiumGeos = [];
  const roofGeos = [];
  const tankItems = [];
  const acItems = [];
  const obbColliders = [];
  let mainBuildingPlaza = { x: -240.7, z: 343.0, rotY: Math.PI + 0.19, taxiX: -224, taxiZ: 340.5, taxiRotY: -1.48 };

  const isCampusBuilding = (b) =>
    b.kind === 'university' ||
    b.kind === 'college' ||
    b.kind === 'school' ||
    /Academic|Library|Lady Lily|Research|Low Block|Amenities/i.test(b.en || '');

  const candidateBuildings = (mapData.buildings || [])
    .map((b) => ({ b, obb: fitBuildingOBB(b.pts), isCampus: isCampusBuilding(b) }))
    .filter((item) => {
      if (!item.obb) return false;
      const { cx, cz } = item.obb;
      return cx >= -520 && cx <= 480 && cz >= 60 && cz <= 700;
    })
    .sort((a, b) => (Number(b.isCampus) - Number(a.isCampus)) || (b.b.h - a.b.h));

  const placedCenters = [];
  for (const { b, obb, isCampus } of candidateBuildings) {
    const { cx, cz, w, d, ry, ring } = obb;

    let overlaps = false;
    for (const prev of placedCenters) {
      const dist = Math.hypot(cx - prev.cx, cz - prev.cz);
      if (dist < Math.min(w, d, prev.w, prev.d) * 0.55) {
        overlaps = true;
        break;
      }
    }
    if (overlaps) continue;
    placedCenters.push({ cx, cz, w, d });

    // Custom architectural hero landmark for HK Shue Yan University Academic Main Building
    if (b.en === 'Academic Main Building') {
      const heroInfo = buildShueYanMainBuilding(
        cityGroup, obb, sampleTerrainMesh, getGroundHeight, surfaceSegments, campusMat, emissiveMats
      );
      colliders.push(heroInfo.collider);
      obbColliders.push(heroInfo.collider);
      mainBuildingPlaza = heroInfo.plaza;
      buildingsForMinimap.push({
        ring,
        minX: heroInfo.collider.minX,
        maxX: heroInfo.collider.maxX,
        minZ: heroInfo.collider.minZ,
        maxZ: heroInfo.collider.maxZ
      });
      continue;
    }

    // Sample all 4 corners + center on terrain grid so sloped buildings sit firmly into Braemar Hill
    let yMin = sampleTerrainMesh(cx, cz);
    let yMax = yMin;
    for (const [rx, rz] of ring) {
      const gy = sampleTerrainMesh(rx, rz);
      if (gy < yMin) yMin = gy;
      if (gy > yMax) yMax = gy;
    }
    const baseY = yMax + 0.25;
    const podiumBot = yMin - 3.0;
    const podiumH = baseY - podiumBot;
    podiumGeos.push(placed(new THREE.BoxGeometry(w + 0.4, podiumH, d + 0.4), cx, podiumBot + podiumH / 2, cz, ry));

    let h = b.h;
    if (h === 24) h = 18 + ((Math.abs(Math.floor(cx * 3 + cz * 7))) % 24);

    const isGlassTower = !isCampus && (h > 85 || b.kind === 'commercial' || b.kind === 'office');
    const facadeIdx = isCampus
      ? CAMPUS_MAT_IDX
      : isGlassTower
        ? FACADE_RES_COUNT + ((Math.abs(Math.floor(cx)) + Math.abs(Math.floor(cz))) % 2)
        : (Math.abs(Math.floor(cx * 3 + cz * 5)) % FACADE_RES_COUNT);

    const boxGeo = boxUV(new THREE.BoxGeometry(w, h, d), w, h, d, FACADE_TILE_W, FACADE_TILE_H);
    wallBuckets[facadeIdx].push(placed(boxGeo, cx, baseY + h / 2, cz, ry));
    roofGeos.push(placed(new THREE.BoxGeometry(w + 0.45, 0.45, d + 0.45), cx, baseY + h + 0.12, cz, ry));

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const [px, pz] of ring) {
      if (px < minX) minX = px; if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
    }
    const colEntry = { minX, maxX, minZ, maxZ, ring, height: h };
    colliders.push(colEntry);
    obbColliders.push(colEntry);
    buildingsForMinimap.push({ ring, minX, maxX, minZ, maxZ });

    if (h > 20 && w > 10 && d > 10) {
      if (rand() < 0.42) tankItems.push({ x: cx, y: baseY + h + 1.4, z: cz, sx: 0.9, sy: 0.9, sz: 0.9 });
      if (rand() < 0.55) acItems.push({ x: cx + (rand() - 0.5) * 3, y: baseY + h + 0.75, z: cz + (rand() - 0.5) * 3, ry });
    }
  }

  wallBuckets.forEach((list, idx) => {
    if (!list.length) return;
    const m = new THREE.Mesh(mergeSafe(list), facadeMats[idx]);
    m.castShadow = true;
    m.receiveShadow = true;
    cityGroup.add(m);
  });

  if (podiumGeos.length) {
    const pMat = new THREE.MeshStandardMaterial({ map: pav.albedo, color: 0xbcb8b0, roughness: 0.92, envMapIntensity: 0 });
    const pm = new THREE.Mesh(mergeSafe(podiumGeos), pMat);
    pm.castShadow = false;
    pm.receiveShadow = true;
    cityGroup.add(pm);
  }

  if (roofGeos.length) {
    const roofMesh = new THREE.Mesh(mergeSafe(roofGeos), new THREE.MeshStandardMaterial({ color: 0x767b82, roughness: 0.92, envMapIntensity: 0 }));
    roofMesh.receiveShadow = true;
    cityGroup.add(roofMesh);
  }

  // Shue Yan Research Complex & Braemar Hill Lookout Signboards (Main Building carries its own facade signage)
  addLandmarkSign(cityGroup, -104, 382, getGroundHeight(-104, 382), 8.6, '研究院綜合大樓', 'SHUE YAN RESEARCH COMPLEX', '#7b1a1f', '#fdf6e4', emissiveMats, 0.9, 0.45);
  addLandmarkSign(cityGroup, 12, 672, getGroundHeight(12, 672), 4.0, '寶馬山自然山徑', 'BRAEMAR HILL SCENIC PEAK', '#14532d', '#fef3c7', emissiveMats, 0.55, 0.1);

  // Braemar Hill Lookout Viewing Deck & Wooden Balustrade (Walkable Peak Spot)
  const lookY = getGroundHeight(12, 672);
  const deck = new THREE.Mesh(
    placed(new THREE.BoxGeometry(10.5, 0.35, 6.2), 12, lookY + 0.14, 672, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x8b6a4b, roughness: 0.88, envMapIntensity: 0 })
  );
  deck.receiveShadow = true;
  cityGroup.add(deck);

  // Streetlamps along Braemar Hill roads + rooftop tanks/ACs
  const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.13, 6.4, 6);
  const lampArmGeo = placed(new THREE.BoxGeometry(0.12, 0.09, 1.6), 0, 3.1, 0.78);
  const lampHeadGeo = placed(new THREE.BoxGeometry(0.28, 0.09, 0.65), 0, 3.04, 1.45);
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: 0x4d5560, metalness: 0.7, roughness: 0.45, envMapIntensity: 0 });
  const lampHeadMat = trackEmissive(new THREE.MeshStandardMaterial({ color: 0x222, emissive: 0xfff0c4, roughness: 0.4, envMapIntensity: 0 }), 0.3, 8);
  if (lampPositions.length) {
    const clippedLamps = lampPositions.slice(0, 140);
    cityGroup.add(instanced(lampPoleGeo, lampPoleMat, clippedLamps.map((l) => ({ x: l.x, y: l.y + 3.2, z: l.z })), { shadow: false }));
    cityGroup.add(instanced(lampArmGeo, lampPoleMat, clippedLamps.map((l) => ({ x: l.x, y: l.y + 3.2, z: l.z, ry: l.ry })), { shadow: false }));
    cityGroup.add(instanced(lampHeadGeo, lampHeadMat, clippedLamps.map((l) => ({ x: l.x, y: l.y + 3.2, z: l.z, ry: l.ry })), { shadow: false }));
  }
  if (tankItems.length) {
    const tankGeo = mergeSafe([
      placed(new THREE.CylinderGeometry(1.3, 1.3, 2.0, 10), 0, 0, 0),
      placed(new THREE.ConeGeometry(1.4, 0.55, 10), 0, 1.25, 0)
    ]);
    cityGroup.add(instanced(tankGeo, new THREE.MeshStandardMaterial({ color: 0x3f6f8f, roughness: 0.55, metalness: 0.45, envMapIntensity: 0 }), tankItems, { shadow: false }));
  }
  if (acItems.length) {
    cityGroup.add(instanced(new THREE.BoxGeometry(1.5, 0.95, 0.95), new THREE.MeshStandardMaterial({ color: 0xc9ccd1, roughness: 0.6, envMapIntensity: 0 }), acItems, { shadow: false }));
  }

  // --- 4. Helper to keep Flora Strictly Off Streets & Out of Buildings ---
  function pointInRing(px, pz, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], zi = ring[i][1];
      const xj = ring[j][0], zj = ring[j][1];
      const intersect = (zi > pz) !== (zj > pz) && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-9) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function isOccupied(x, z, pad = 2.0) {
    // Check Choi Sai Woo pond
    if (Math.hypot(x - POND_X, z - POND_Z) < 16.5 + pad) return true;
    // Keep Shue Yan Main Building entrance stairs and forecourt stone plaza free of random grass
    if (x >= -278 && x <= -214 && z >= 324 && z <= 346) return true;
    // Check buildings
    for (const c of obbColliders) {
      if (x + pad < c.minX || x - pad > c.maxX || z + pad < c.minZ || z - pad > c.maxZ) continue;
      if (pointInRing(x, z, c.ring)) return true;
      for (let i = 0; i < c.ring.length; i++) {
        const ax = c.ring[i][0], az = c.ring[i][1];
        const bx = c.ring[(i + 1) % c.ring.length][0], bz = c.ring[(i + 1) % c.ring.length][1];
        const abx = bx - ax, abz = bz - az;
        const lenSq = abx * abx + abz * abz;
        const t = lenSq > 1e-6 ? THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / lenSq, 0, 1) : 0;
        if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < pad) return true;
      }
    }
    // Check roads & trails
    for (const r of roadPolylineList) {
      const rPad = r.halfW + pad * 0.45;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const ax = r.pts[i][0], az = r.pts[i][1];
        const bx = r.pts[i + 1][0], bz = r.pts[i + 1][1];
        const abx = bx - ax, abz = bz - az;
        const lenSq = abx * abx + abz * abz;
        const t = lenSq > 1e-6 ? THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / lenSq, 0, 1) : 0;
        if (Math.hypot(x - (ax + abx * t), z - (az + abz * t)) < rPad) return true;
      }
    }
    return false;
  }

  // --- 5. Realistic Subtropical Braemar Hill Flora (Alpha-Cutout Instancing + Wind Sway) ---
  const flora = floraAtlas();

  const treeLeafMat = applyWindSway(new THREE.MeshStandardMaterial({
    map: flora.leafTex,
    alphaTest: 0.42,
    vertexColors: true,
    roughness: 0.82,
    metalness: 0,
    envMapIntensity: 0,
    side: THREE.DoubleSide
  }), uWindTime, 0.032);

  // Separate material WITHOUT vertexColors for shrubs (shrubGeo has no vertex color attr)
  const shrubLeafMat = applyWindSway(new THREE.MeshStandardMaterial({
    map: flora.leafTex,
    alphaTest: 0.4,
    roughness: 0.82,
    metalness: 0,
    envMapIntensity: 0,
    side: THREE.DoubleSide
  }), uWindTime, 0.05);

  const barkMat = new THREE.MeshStandardMaterial({
    color: 0x54402e, roughness: 0.96, metalness: 0, envMapIntensity: 0
  });

  const blossomMat = applyWindSway(new THREE.MeshStandardMaterial({
    map: flora.blossomTex,
    alphaTest: 0.42,
    roughness: 0.72,
    metalness: 0,
    envMapIntensity: 0,
    side: THREE.DoubleSide
  }), uWindTime, 0.035);

  const palmFrondMat = applyWindSway(new THREE.MeshStandardMaterial({
    map: flora.palmTex,
    alphaTest: 0.38,
    roughness: 0.76,
    metalness: 0,
    envMapIntensity: 0,
    side: THREE.DoubleSide
  }), uWindTime, 0.045);

  const grassMat = applyWindSway(new THREE.MeshStandardMaterial({
    map: flora.grassTex,
    alphaTest: 0.36,
    roughness: 0.85,
    metalness: 0,
    envMapIntensity: 0,
    side: THREE.DoubleSide
  }), uWindTime, 0.16);

  const flowerTuftMat = applyWindSway(new THREE.MeshStandardMaterial({
    map: flora.flowerTex,
    alphaTest: 0.36,
    roughness: 0.8,
    metalness: 0,
    envMapIntensity: 0,
    side: THREE.DoubleSide
  }), uWindTime, 0.18);

  const treeTrunkGeo = createTreeTrunkGeo();
  const treeCrownGeo = createTreeCrownGeo(1.0);
  const shrubGeo = createCrossClumpGeo(2.3, 1.7, 3);
  const shrubBloomGeo = createCrossClumpGeo(2.4, 1.78, 3);
  const grassGeo = createCrossClumpGeo(1.75, 0.92, 3);
  const flowerGeo = createCrossClumpGeo(1.65, 0.98, 3);
  const { trunkGeo: palmTrunkGeo, frondGeo: palmFrondGeo } = createPalmGeo();

  const nearTrees = [];
  const farTrees = [];
  const bauhiniaTrees = [];
  const palmItems = [];
  const shrubItems = [];
  const shrubBloomItems = [];
  const grassItems = [];
  const flowerItems = [];

  const BLOSSOM_HEXES = [0xf472b6, 0xff5a9e, 0xfb7185, 0xfbbf24, 0xf87171, 0xfef08a];
  const GRASS_TINTS = [0xb6e87a, 0xa2dc6a, 0xc6ef88, 0x94d15e, 0xd1eb80];
  const FLOWER_TINTS = [0xffffff, 0xffe4ec, 0xfef9c3, 0xfce7f3, 0xe0f2fe];

  // 5a. Avenue trees lining Shue Yan campus & Wai Tsui Crescent + Braemar Hill Rd
  for (const r of roadPolylineList) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const a = r.pts[i], b = r.pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 12) continue;
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      const steps = Math.max(1, Math.floor(len / 18));
      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const side = (i + s) % 2 === 0 ? 1 : -1;
        const tx = a[0] + (b[0] - a[0]) * t + nx * side * (r.halfW + 1.4);
        const tz = a[1] + (b[1] - a[1]) * t + nz * side * (r.halfW + 1.4);
        if (tx < -470 || tx > 440 || tz < 90 || tz > 740) continue;
        if (isOccupied(tx, tz, 1.5)) continue;
        const ty = getGroundHeight(tx, tz);
        const sc = 0.85 + rand() * 0.45;
        const tint = new THREE.Color().setHSL(0.25 + rand() * 0.07, 0.28, 0.78 + rand() * 0.2).getHex();
        if (rand() < 0.26) {
          bauhiniaTrees.push({
            x: tx, y: ty - 0.15, z: tz, ry: rand() * 6.28, sx: sc, sy: sc, sz: sc,
            color: tint,
            bloomColor: BLOSSOM_HEXES[(rand() * BLOSSOM_HEXES.length) | 0]
          });
        } else if (rand() < 0.2 && tz < 520) {
          palmItems.push({ x: tx, y: ty - 0.1, z: tz, ry: rand() * 6.28, sx: 0.9, sy: 0.85 + rand() * 0.35, sz: 0.9 });
        } else {
          nearTrees.push({ x: tx, y: ty - 0.15, z: tz, ry: rand() * 6.28, sx: sc, sy: sc * (0.95 + rand() * 0.25), sz: sc, color: tint });
        }
      }
    }
  }

  // 5b. Hillside Banyan Forest across Braemar Hill Slopes & Choi Sai Woo Park
  for (let i = 0; i < 650 && farTrees.length + nearTrees.length < 340; i++) {
    const x = -460 + rand() * 900;
    const z = 110 + rand() * 635;
    if (isOccupied(x, z, 2.2)) continue;
    const y = getGroundHeight(x, z);
    const isNearCampus = x > -340 && x < 240 && z > 240 && z < 560;
    const sc = (isNearCampus ? 0.9 : 1.05) + rand() * 0.65;
    const item = {
      x, y: y - 0.25, z, ry: rand() * 6.28,
      sx: sc, sy: sc * (0.9 + rand() * 0.32), sz: sc,
      color: new THREE.Color().setHSL(0.24 + rand() * 0.08, 0.3, 0.76 + rand() * 0.22).getHex()
    };
    if (isNearCampus && nearTrees.length < 110) {
      if (rand() < 0.18) {
        bauhiniaTrees.push({ ...item, bloomColor: BLOSSOM_HEXES[(rand() * BLOSSOM_HEXES.length) | 0] });
      } else {
        nearTrees.push(item);
      }
    } else {
      farTrees.push(item);
    }
  }

  // 5c. Flowering Bougainvillea / Hibiscus Shrubs along Shue Yan, Trails & Choi Sai Woo
  for (let i = 0; i < 650 && shrubItems.length < 260; i++) {
    const zone = i < 120 ? 0 : i < 240 ? 1 : 2;
    const x = zone === 0 ? -310 + rand() * 260 : zone === 1 ? -190 + rand() * 380 : -450 + rand() * 880;
    const z = zone === 0 ? 330 + rand() * 170 : zone === 1 ? 520 + rand() * 175 : 120 + rand() * 620;
    if (isOccupied(x, z, 0.7)) continue;
    const y = getGroundHeight(x, z);
    const sc = 0.75 + rand() * 0.6;
    const ry = rand() * 6.28;
    shrubItems.push({
      x, y: y - 0.08, z, ry, sx: sc, sy: sc, sz: sc,
      color: new THREE.Color().setHSL(0.26 + rand() * 0.06, 0.28, 0.8 + rand() * 0.2).getHex()
    });
    if (rand() < 0.78) {
      shrubBloomItems.push({
        x, y: y - 0.04, z, ry: ry + 0.35, sx: sc, sy: sc, sz: sc,
        color: BLOSSOM_HEXES[(rand() * BLOSSOM_HEXES.length) | 0]
      });
    }
  }

  // 5d. Rich Hillside Sunlit Meadow Grass & Wildflowers focused on Shue Yan, Peak Trail & Choi Sai Woo
  for (let i = 0; i < 3400 && grassItems.length + flowerItems.length < 1850; i++) {
    let x, z;
    if (i < 1100) {
      // Shue Yan campus & Wai Tsui Crescent green embankments
      x = -320 + rand() * 270;
      z = 330 + rand() * 200;
    } else if (i < 2200) {
      // Braemar Peak Trail & walkable grassy ridges
      x = -200 + rand() * 410;
      z = 520 + rand() * 185;
    } else {
      // Choi Sai Woo Park & wider Braemar Hill hillside
      x = -460 + rand() * 910;
      z = 110 + rand() * 630;
    }
    if (isOccupied(x, z, 0.35)) continue;
    const y = getGroundHeight(x, z);
    const sc = 0.8 + rand() * 0.85;
    const ry = rand() * 6.28;
    if (rand() < 0.3 && flowerItems.length < 560) {
      flowerItems.push({
        x, y: y - 0.05, z, ry, sx: sc, sy: sc, sz: sc,
        color: FLOWER_TINTS[(rand() * FLOWER_TINTS.length) | 0]
      });
    } else {
      grassItems.push({
        x, y: y - 0.05, z, ry, sx: sc, sy: sc * (0.85 + rand() * 0.4), sz: sc,
        color: GRASS_TINTS[(rand() * GRASS_TINTS.length) | 0]
      });
    }
  }

  if (nearTrees.length) {
    cityGroup.add(instanced(treeCrownGeo, treeLeafMat, nearTrees, { shadow: true, receive: true }));
    cityGroup.add(instanced(treeTrunkGeo, barkMat, nearTrees.map((t) => ({ x: t.x, y: t.y, z: t.z, ry: t.ry, sx: t.sx, sy: t.sy, sz: t.sz })), { shadow: false }));
  }
  if (farTrees.length) {
    cityGroup.add(instanced(treeCrownGeo, treeLeafMat, farTrees, { shadow: false, receive: true }));
    cityGroup.add(instanced(treeTrunkGeo, barkMat, farTrees.map((t) => ({ x: t.x, y: t.y, z: t.z, ry: t.ry, sx: t.sx, sy: t.sy, sz: t.sz })), { shadow: false }));
  }
  if (bauhiniaTrees.length) {
    cityGroup.add(instanced(treeCrownGeo, treeLeafMat, bauhiniaTrees, { shadow: true, receive: true }));
    cityGroup.add(instanced(treeCrownGeo, blossomMat, bauhiniaTrees.map((t) => ({ ...t, color: t.bloomColor, sx: t.sx * 1.03, sy: t.sy * 1.03, sz: t.sz * 1.03 })), { shadow: false, receive: true }));
    cityGroup.add(instanced(treeTrunkGeo, barkMat, bauhiniaTrees.map((t) => ({ x: t.x, y: t.y, z: t.z, ry: t.ry, sx: t.sx, sy: t.sy, sz: t.sz })), { shadow: false }));
  }
  if (palmItems.length) {
    cityGroup.add(instanced(palmTrunkGeo, barkMat, palmItems, { shadow: false }));
    cityGroup.add(instanced(palmFrondGeo, palmFrondMat, palmItems, { shadow: true }));
  }
  if (shrubItems.length) {
    cityGroup.add(instanced(shrubGeo, shrubLeafMat, shrubItems, { shadow: false, receive: true }));
  }
  if (shrubBloomItems.length) {
    cityGroup.add(instanced(shrubBloomGeo, blossomMat, shrubBloomItems, { shadow: false, receive: true }));
  }
  if (grassItems.length) {
    cityGroup.add(instanced(grassGeo, grassMat, grassItems, { shadow: false, receive: true }));
  }
  if (flowerItems.length) {
    cityGroup.add(instanced(flowerGeo, flowerTuftMat, flowerItems, { shadow: false, receive: true }));
  }

  // --- 6. Fast Exact 2D OBB Collision Helper ---
  function resolveCircleCollision(pos, r) {
    let hit = false;
    for (const c of colliders) {
      if (pos.x + r < c.minX || pos.x - r > c.maxX || pos.z + r < c.minZ || pos.z - r > c.maxZ) continue;
      const ring = c.ring;
      if (!ring) continue;

      let bestDistSq = Infinity;
      let bestCx = pos.x, bestCz = pos.z;
      for (let i = 0; i < ring.length; i++) {
        const ax = ring[i][0], az = ring[i][1];
        const bx = ring[(i + 1) % ring.length][0], bz = ring[(i + 1) % ring.length][1];
        const abx = bx - ax, abz = bz - az;
        const lenSq = abx * abx + abz * abz;
        const t = lenSq > 1e-6 ? THREE.MathUtils.clamp(((pos.x - ax) * abx + (pos.z - az) * abz) / lenSq, 0, 1) : 0;
        const cx = ax + abx * t, cz = az + abz * t;
        const dSq = (pos.x - cx) * (pos.x - cx) + (pos.z - cz) * (pos.z - cz);
        if (dSq < bestDistSq) { bestDistSq = dSq; bestCx = cx; bestCz = cz; }
      }

      const inside = pointInRing(pos.x, pos.z, ring);
      if (inside || bestDistSq < r * r) {
        const dist = Math.sqrt(bestDistSq) || 0.001;
        let nx = (pos.x - bestCx) / dist, nz = (pos.z - bestCz) / dist;
        if (inside) { nx = -nx; nz = -nz; }
        const push = inside ? dist + r : r - dist;
        pos.x += nx * push;
        pos.z += nz * push;
        hit = true;
      }
    }

    if (pos.x < bounds.minX) { pos.x = bounds.minX; hit = true; }
    if (pos.x > bounds.maxX) { pos.x = bounds.maxX; hit = true; }
    if (pos.z < bounds.minZ) { pos.z = bounds.minZ; hit = true; }
    if (pos.z > bounds.maxZ) { pos.z = bounds.maxZ; hit = true; }
    return hit;
  }

  function applyLighting(st) {
    waterMat.color.set(st.night ? 0x051424 : 0x0e5478);
    waterMat.envMapIntensity = st.night ? 0.55 : 1.35;
    const n = st.night;
    for (const e of emissiveMats) {
      e.mat.emissiveIntensity = THREE.MathUtils.lerp(e.day, e.night, n);
      if (e.nightMap) {
        const wantMap = n > 0 ? e.nightMap : null;
        if (e.mat.emissiveMap !== wantMap) {
          e.mat.emissiveMap = wantMap;
          e.mat.needsUpdate = true;
        }
      }
    }
  }

  // Freeze static transform matrices across Braemar Hill city meshes for zero scene-graph traversal cost
  cityGroup.traverse((o) => {
    if (o.isMesh || o.isInstancedMesh) {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    }
  });

  if (onStatus) onStatus('Braemar Hill & Shue Yan campus ready!');

  return {
    group: cityGroup,
    colliders,
    buildingsForMinimap,
    roadSegments,
    drivableWays,
    parkPolygons,
    trailPolygons,
    bounds,
    center,
    mainBuildingPlaza,
    water,
    applyLighting,
    resolveCircleCollision,
    getGroundHeight,
    update(dt, elapsed = 0) {
      uWindTime.value = elapsed;
      waterNormals.offset.x += dt * 0.014;
      waterNormals.offset.y += dt * 0.008;
    }
  };
}

function addLandmarkSign(parent, x, z, groundY, lift, zh, en, bg, fg, emissiveMats, scale = 1.0, rotY = 0) {
  const c = makeCanvas(1024, 224);
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 1024, 224);
  g.strokeStyle = fg;
  g.lineWidth = 10;
  g.strokeRect(8, 8, 1008, 208);
  g.fillStyle = fg;
  g.font = 'bold 96px "Microsoft YaHei","PingFang HK",sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(zh, 512, 92);
  g.font = 'bold 36px sans-serif';
  g.fillText(en, 512, 174);

  const tex = toTexture(c, { srgb: true, wrap: false });
  const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, roughness: 0.45, envMapIntensity: 0 });
  emissiveMats.push({ mat, day: 0.25, night: 1.8 });
  const grp = new THREE.Group();
  grp.position.set(x, groundY, z);
  grp.rotation.y = rotY;
  const w = 14 * scale;
  const h = 3.1 * scale;
  const sign = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.35), mat);
  sign.position.set(0, lift, 0);
  grp.add(sign);

  const postMat = new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.6, metalness: 0.6, envMapIntensity: 0 });
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.16 * scale, lift, 6), postMat);
    post.position.set(sx * (w * 0.44), lift * 0.5, 0);
    grp.add(post);
  }
  parent.add(grp);
}

/**
 * Custom architectural landmark model for Hong Kong Shue Yan University Academic Main Building
 * (香港樹仁大學 教學行政大樓) with orange/white facade, colonnade portico, monumental entrance stairs,
 * sunshade ledges, core towers, glazed lobby doors, and prominent facade signage.
 */
function buildShueYanMainBuilding(parent, obb, sampleTerrainMesh, getGroundHeight, surfaceSegments, campusMat, emissiveMats) {
  let { cx, cz, w, d, ry, ux, uz, vx, vz } = obb;
  // Ensure local +Z (vx, vz) ALWAYS faces South toward Wai Tsui Crescent (never backwards into hill)
  if (vz < 0) {
    ux = -ux; uz = -uz;
    vx = -vx; vz = -vz;
    ry = Math.atan2(-uz, ux);
  }

  let yMin = sampleTerrainMesh(cx, cz);
  let yMax = yMin;
  for (const [rx, rz] of obb.ring) {
    const gy = sampleTerrainMesh(rx, rz);
    if (gy < yMin) yMin = gy;
    if (gy > yMax) yMax = gy;
  }

  const wingW = Math.min(w, 54);
  const wingD = Math.max(15, d * 0.62);
  const rearD = Math.max(10, d * 0.44);
  const mainH = 22.0;
  const wallZ = d * 0.5 - 2.6;
  const frontWallCenterZ = wallZ - wingD * 0.5;
  const stairW = 14.4;
  const steps = 5;
  const stepRun = 0.85;
  const plazaLocalZ = wallZ + 2.4 + steps * stepRun + 2.2;

  // Anchor plaza terrace cleanly flush/above adjacent Wai Tsui Crescent curb so forecourt meets asphalt smoothly
  const frontX = cx + vx * plazaLocalZ;
  const frontZ = cz + vz * plazaLocalZ;
  const streetY = Math.max(
    getGroundHeight(frontX, frontZ),
    getGroundHeight(frontX + vx * 2.8, frontZ + vz * 2.8)
  ) + 0.06;
  const baseY = Math.max(yMax + 0.35, streetY + 1.15);
  const podiumBot = Math.min(yMin, streetY) - 3.0;

  const grp = new THREE.Group();
  grp.position.set(cx, baseY, cz);
  grp.rotation.y = ry;

  const whiteGeos = [];
  const orangeGeos = [];
  const stoneGeos = [];
  const darkMetalGeos = [];
  const glassGeos = [];
  const campusWingGeos = [];

  // 1. Podium & Welcoming Stone Forecourt + Monumental 5-Step University Staircase (+Z toward Wai Tsui Crescent)
  const podH = baseY - podiumBot;
  stoneGeos.push(placed(new THREE.BoxGeometry(wingW + 2.4, podH, d + 4.4), 0, -podH / 2, -0.4));
  // Flush granite courtyard entrance apron meeting Wai Tsui Crescent street edge
  const apronY = streetY - baseY;
  stoneGeos.push(placed(new THREE.BoxGeometry(stairW + 12, 0.5, 6.2), 0, apronY - 0.25, wallZ + 2.4 + steps * stepRun + 2.4));

  const stepRise = Math.max(0.18, (baseY - streetY) / steps);
  for (let s = 0; s < steps; s++) {
    const stepH = baseY - streetY - s * stepRise + 0.4;
    const sy = -(baseY - streetY) + stepH * 0.5 - 0.4;
    const sz = wallZ + 2.2 + (s + 0.5) * stepRun;
    stoneGeos.push(placed(new THREE.BoxGeometry(stairW, stepH, stepRun + 0.1), 0, sy, sz));
  }
  // Flanking planter retaining cheeks & left/right bronze handrails (center clear for walking)
  for (const sx of [-1, 1]) {
    stoneGeos.push(placed(new THREE.BoxGeometry(1.0, 1.35, steps * stepRun + 0.6), sx * (stairW * 0.5 + 0.5), -0.35, wallZ + 2.2 + steps * stepRun * 0.5));
    orangeGeos.push(placed(new THREE.BoxGeometry(wingW * 0.34, 0.75, 2.2), sx * (stairW * 0.5 + wingW * 0.2), 0.37, wallZ + 3.0));
  }
  for (const hx of [-stairW * 0.5 + 0.22, stairW * 0.5 - 0.22]) {
    const stairLen = Math.hypot(steps * stepRun, baseY - streetY);
    const stairAng = Math.atan2(baseY - streetY, steps * stepRun);
    darkMetalGeos.push(placed(new THREE.BoxGeometry(0.08, 0.08, stairLen), hx, -(baseY - streetY) * 0.5 + 0.85, wallZ + 2.2 + steps * stepRun * 0.5, 0, stairAng));
  }

  // Record walkable staircase ramp & stone forecourt apron in city surfaceSegments
  const stepTopWorld = [cx + vx * (wallZ + 2.0), cz + vz * (wallZ + 2.0)];
  const stepBotWorld = [cx + vx * (wallZ + 2.4 + steps * stepRun), cz + vz * (wallZ + 2.4 + steps * stepRun)];
  const apronEndWorld = [cx + vx * (plazaLocalZ + 3.2), cz + vz * (plazaLocalZ + 3.2)];
  const rampPad = stairW * 0.5 + 0.5;
  surfaceSegments.push({
    ax: stepTopWorld[0], az: stepTopWorld[1], ay: baseY,
    bx: stepBotWorld[0], bz: stepBotWorld[1], by: streetY,
    halfW: stairW * 0.5,
    minX: Math.min(stepTopWorld[0], stepBotWorld[0]) - rampPad,
    maxX: Math.max(stepTopWorld[0], stepBotWorld[0]) + rampPad,
    minZ: Math.min(stepTopWorld[1], stepBotWorld[1]) - rampPad,
    maxZ: Math.max(stepTopWorld[1], stepBotWorld[1]) + rampPad
  });
  surfaceSegments.push({
    ax: stepBotWorld[0], az: stepBotWorld[1], ay: streetY,
    bx: apronEndWorld[0], bz: apronEndWorld[1], by: streetY,
    halfW: stairW * 0.5 + 6,
    minX: Math.min(stepBotWorld[0], apronEndWorld[0]) - (rampPad + 6),
    maxX: Math.max(stepBotWorld[0], apronEndWorld[0]) + (rampPad + 6),
    minZ: Math.min(stepBotWorld[1], apronEndWorld[1]) - (rampPad + 6),
    maxZ: Math.max(stepBotWorld[1], apronEndWorld[1]) + (rampPad + 6)
  });

  // 2. Main East-West Academic Building Volume & North Wing (Shue Yan Orange-White Facade)
  const upperH = mainH - 4.4;
  campusWingGeos.push(placed(
    boxUV(new THREE.BoxGeometry(wingW, upperH, wingD), wingW, upperH, wingD, 14, 14),
    0, 4.4 + upperH / 2, frontWallCenterZ
  ));
  // Recessed North Hillside Wing (matches real L/T OSM footprint)
  campusWingGeos.push(placed(
    boxUV(new THREE.BoxGeometry(wingW * 0.62, mainH + 2.5, rearD), wingW * 0.62, mainH + 2.5, rearD, 14, 14),
    -wingW * 0.14, (mainH + 2.5) / 2, frontWallCenterZ - wingD * 0.45
  ));

  // Recessed ground-floor academic facade behind colonnade + central glazed lobby
  const colonnadeD = 2.6;
  campusWingGeos.push(placed(
    boxUV(new THREE.BoxGeometry(wingW - 0.6, 4.4, wingD - colonnadeD), wingW - 0.6, 4.4, wingD - colonnadeD, 14, 14),
    0, 2.2, frontWallCenterZ - colonnadeD * 0.5
  ));
  // Main Entrance Glazed Atrium Doors + Framing
  glassGeos.push(placed(new THREE.BoxGeometry(11.6, 4.0, 0.35), 0, 2.05, wallZ - colonnadeD + 0.25));
  for (let gx = -5.6; gx <= 5.6; gx += 1.4) {
    darkMetalGeos.push(placed(new THREE.BoxGeometry(0.12, 4.1, 0.45), gx, 2.05, wallZ - colonnadeD + 0.28));
  }
  darkMetalGeos.push(placed(new THREE.BoxGeometry(12.0, 0.22, 0.5), 0, 4.05, wallZ - colonnadeD + 0.28));

  // 3. Open Colonnade Arcade Columns (10 crisp white pillars along Wai Tsui facade)
  const colCount = 10;
  for (let i = 0; i < colCount; i++) {
    const colX = -wingW * 0.46 + (i / (colCount - 1)) * (wingW * 0.92);
    // Keep wide clear opening at center staircase
    const isPortalCol = Math.abs(colX) < 8.5;
    whiteGeos.push(placed(new THREE.BoxGeometry(isPortalCol ? 0.85 : 0.72, 4.6, isPortalCol ? 0.85 : 0.72), colX, 2.3, wallZ - 0.2));
    orangeGeos.push(placed(new THREE.BoxGeometry(0.92, 0.35, 0.92), colX, 0.18, wallZ - 0.2));
  }

  // 4. Grand Projecting Double-Height Entrance Portico Canopy over Stairs
  const porticoW = 16.4;
  const porticoD = 4.6;
  whiteGeos.push(placed(new THREE.BoxGeometry(porticoW, 1.4, porticoD), 0, 5.2, wallZ + porticoD * 0.35));
  orangeGeos.push(placed(new THREE.BoxGeometry(porticoW + 0.25, 0.45, porticoD + 0.25), 0, 5.95, wallZ + porticoD * 0.35));
  for (const px of [-7.2, 7.2]) {
    whiteGeos.push(placed(new THREE.BoxGeometry(0.95, 4.8, 0.95), px, 2.4, wallZ + 2.2));
  }

  // 5. Horizontal Architectural Sunshade Ledges (brise-soleil) & Terracotta-Orange Vertical Core Towers
  for (let fl = 1; fl <= 4; fl++) {
    const fy = 4.5 + fl * 4.2;
    whiteGeos.push(placed(new THREE.BoxGeometry(wingW + 0.65, 0.32, wingD + 0.55), 0, fy, frontWallCenterZ));
  }
  // Vertical terracotta-orange stairwell & architectural fin piers flanking entrance
  for (const fx of [-wingW * 0.46, -12.8, 12.8, wingW * 0.46]) {
    orangeGeos.push(placed(new THREE.BoxGeometry(2.6, mainH - 0.5, 1.3), fx, mainH * 0.5, wallZ - 0.15));
  }

  // 6. Roofline Terracotta-Orange Cornice, Penthouse & Twin Flagpoles
  whiteGeos.push(placed(new THREE.BoxGeometry(wingW + 1.1, 0.95, wingD + 1.0), 0, mainH + 0.4, frontWallCenterZ));
  orangeGeos.push(placed(new THREE.BoxGeometry(wingW + 1.25, 0.42, wingD + 1.15), 0, mainH + 1.05, frontWallCenterZ));
  whiteGeos.push(placed(new THREE.BoxGeometry(16, 3.6, 8), -4, mainH + 2.8, frontWallCenterZ - 1.5));
  orangeGeos.push(placed(new THREE.BoxGeometry(16.4, 0.5, 8.4), -4, mainH + 4.7, frontWallCenterZ - 1.5));
  for (const fpx of [-6.4, 6.4]) {
    darkMetalGeos.push(placed(new THREE.CylinderGeometry(0.055, 0.075, 2.7, 6), fpx, 7.3, wallZ + 2.6));
    orangeGeos.push(placed(new THREE.BoxGeometry(1.3, 0.8, 0.05), fpx + 0.7, 8.15, wallZ + 2.6));
  }

  // Materialize merged batches (only ~6 draw calls for the whole detailed Main Building!)
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.76, metalness: 0.03, envMapIntensity: 0 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xd45d27, roughness: 0.68, metalness: 0.05, envMapIntensity: 0 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc9c3b8, roughness: 0.9, envMapIntensity: 0 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x262c34, roughness: 0.35, metalness: 0.75, envMapIntensity: 0.4 });
  const lobbyGlassMat = new THREE.MeshStandardMaterial({
    color: 0x3b5870, roughness: 0.12, metalness: 0.75, emissive: 0xffe4b5, envMapIntensity: 0.8
  });
  emissiveMats.push({ mat: lobbyGlassMat, day: 0.08, night: 0.9 });

  const batches = [
    [campusWingGeos, campusMat, true],
    [whiteGeos, whiteMat, true],
    [orangeGeos, orangeMat, true],
    [stoneGeos, stoneMat, false],
    [darkMetalGeos, metalMat, false],
    [glassGeos, lobbyGlassMat, false]
  ];
  for (const [list, mat, cast] of batches) {
    if (!list.length) continue;
    const m = new THREE.Mesh(mergeSafe(list), mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    grp.add(m);
  }

  // 7. Prominent Facade Signage Mounted Directly on the Main Portico & Upper Fascia
  const addFacadePlaque = (zh, en, pw, ph, py, pz, bg, fg) => {
    const c = makeCanvas(1024, 192);
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 1024, 192);
    g.strokeStyle = fg;
    g.lineWidth = 8;
    g.strokeRect(8, 8, 1008, 176);
    g.fillStyle = fg;
    g.font = 'bold 84px "Microsoft YaHei","PingFang HK",sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(zh, 512, 76);
    g.font = 'bold 34px sans-serif';
    g.fillText(en, 512, 146);
    const tex = toTexture(c, { srgb: true, wrap: false });
    const mat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, roughness: 0.4, envMapIntensity: 0 });
    emissiveMats.push({ mat, day: 0.2, night: 1.5 });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.22), mat);
    sign.position.set(0, py, pz);
    grp.add(sign);
  };

  // Large University Crest Banner on Canopy + Building Name Plaque crowning the Portico
  addFacadePlaque('香港樹仁大學', 'HONG KONG SHUE YAN UNIVERSITY', 13.6, 1.45, 5.15, wallZ + 4.02, '#7b1a1f', '#fdf5e2');
  addFacadePlaque('教學行政大樓', 'ACADEMIC MAIN BUILDING', 10.6, 1.05, 6.6, wallZ + 4.02, '#1e293b', '#fde68a');

  parent.add(grp);

  // Build OBB collider tightly around solid structure (leaving exterior stairs & terrace walkable!)
  const hw = wingW * 0.5;
  const colZFront = wallZ - 0.6;
  const colZBack = frontWallCenterZ - wingD * 0.5 - 3.5;
  const ring = [
    [cx - hw * ux + colZBack * vx, cz - hw * uz + colZBack * vz],
    [cx + hw * ux + colZBack * vx, cz + hw * uz + colZBack * vz],
    [cx + hw * ux + colZFront * vx, cz + hw * uz + colZFront * vz],
    [cx - hw * ux + colZFront * vx, cz - hw * uz + colZFront * vz]
  ];
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [px, pz] of ring) {
    if (px < minX) minX = px; if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz; if (pz > maxZ) maxZ = pz;
  }
  return {
    collider: { minX, maxX, minZ, maxZ, ring, height: mainH },
    plaza: {
      x: cx + vx * plazaLocalZ,
      z: cz + vz * plazaLocalZ,
      rotY: Math.atan2(-vx, -vz),
      taxiX: cx + ux * 16.5 + vx * (plazaLocalZ + 1.2),
      taxiZ: cz + uz * 16.5 + vz * (plazaLocalZ + 1.2),
      taxiRotY: Math.atan2(-ux, -uz)
    }
  };
}
