import * as THREE from 'three';

// ---------------------------------------------------------------------------
// Procedural texture toolkit: seeded RNG, tileable fBm noise, height->normal,
// and ready-made PBR texture sets (asphalt, pavement, facades, fabrics, brick).
// Everything is generated once and cached, then shared / cloned.
// ---------------------------------------------------------------------------

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function toTexture(canvas, { srgb = false, repeat = [1, 1], wrap = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = aniso;
  return t;
}

/** Tileable fractal value-noise field in [0,1]. */
export function noiseField(size, seed, baseFreq = 4, octaves = 4, persistence = 0.5) {
  const r = rng(seed);
  const out = new Float32Array(size * size);
  let amp = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const f = baseFreq * (1 << o);
    const lat = new Float32Array(f * f);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * f;
      const y0 = Math.floor(fy);
      const ty = fy - y0;
      const sy = ty * ty * (3 - 2 * ty);
      const ya = (y0 % f) * f;
      const yb = ((y0 + 1) % f) * f;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * f;
        const x0 = Math.floor(fx);
        const tx = fx - x0;
        const sx = tx * tx * (3 - 2 * tx);
        const xa = x0 % f;
        const xb = (x0 + 1) % f;
        const a = lat[ya + xa];
        const b = lat[ya + xb];
        const c = lat[yb + xa];
        const d = lat[yb + xb];
        const v = a + (b - a) * sx + (c + (d - c) * sx - (a + (b - a) * sx)) * sy;
        out[y * size + x] += v * amp;
      }
    }
    total += amp;
    amp *= persistence;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Paint a Float32 field to a canvas using a colour function v -> [r,g,b]. */
export function fieldToCanvas(field, size, fn) {
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < field.length; i++) {
    const [r, g, b] = fn(field[i], i);
    img.data[i * 4] = r;
    img.data[i * 4 + 1] = g;
    img.data[i * 4 + 2] = b;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Convert a grayscale height canvas to a tangent-space normal map canvas. */
export function heightToNormalCanvas(heightCanvas, strength = 2.0) {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const src = heightCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = makeCanvas(w, h);
  const octx = out.getContext('2d');
  const img = octx.createImageData(w, h);
  const hAt = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (hAt(x + 1, y) - hAt(x - 1, y)) * strength;
      const dy = (hAt(x, y + 1) - hAt(x, y - 1)) * strength;
      let nx = -dx;
      let ny = dy;
      let nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l;
      ny /= l;
      nz /= l;
      const i = (y * w + x) * 4;
      img.data[i] = (nx * 0.5 + 0.5) * 255;
      img.data[i + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[i + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

const cache = new Map();
function cached(key, fn) {
  if (!cache.has(key)) cache.set(key, fn());
  return cache.get(key);
}

// ---------------------------------------------------------------------------
// ROAD & GROUND
// ---------------------------------------------------------------------------
export function asphaltSet() {
  return cached('asphalt', () => {
    const S = 512;
    const n1 = noiseField(S, 11, 8, 5, 0.55);
    const n2 = noiseField(S, 12, 3, 3, 0.5);
    const r = rng(77);
    const albedo = fieldToCanvas(n1, S, (v, i) => {
      const g = 52 + v * 40 + (n2[i] - 0.5) * 18;
      return [g, g + 1, g + 3];
    });
    const actx = albedo.getContext('2d');
    // aggregate speckles
    for (let i = 0; i < 2600; i++) {
      const v = 70 + r() * 90;
      actx.fillStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.4})`;
      actx.fillRect(r() * S, r() * S, 1 + r() * 1.6, 1 + r() * 1.6);
    }
    // hairline cracks
    actx.strokeStyle = 'rgba(15,15,18,0.55)';
    actx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      let x = r() * S;
      let y = r() * S;
      actx.beginPath();
      actx.moveTo(x, y);
      for (let k = 0; k < 14; k++) {
        x += (r() - 0.5) * 38;
        y += (r() - 0.3) * 30;
        actx.lineTo(x, y);
      }
      actx.stroke();
    }
    const height = fieldToCanvas(n1, S, (v) => {
      const g = 90 + v * 150;
      return [g, g, g];
    });
    const rough = fieldToCanvas(n2, S, (v) => {
      // G = roughness (0.55..0.95), B = metalness 0
      return [0, 140 + v * 100, 0];
    });
    return {
      albedo: toTexture(albedo, { srgb: true }),
      normal: toTexture(heightToNormalCanvas(height, 3.2)),
      rough: toTexture(rough)
    };
  });
}

export function pavementSet() {
  return cached('pavement', () => {
    const S = 512;
    const tiles = 4;
    const t = S / tiles;
    const n = noiseField(S, 31, 10, 4, 0.55);
    const r = rng(5);
    const albedo = makeCanvas(S, S);
    const a = albedo.getContext('2d');
    const height = makeCanvas(S, S);
    const h = height.getContext('2d');
    h.fillStyle = '#c0c0c0';
    h.fillRect(0, 0, S, S);
    for (let ty = 0; ty < tiles; ty++) {
      for (let tx = 0; tx < tiles; tx++) {
        const base = 132 + r() * 26;
        a.fillStyle = `rgb(${base},${base + 2},${base + 6})`;
        a.fillRect(tx * t, ty * t, t, t);
      }
    }
    const img = a.getImageData(0, 0, S, S);
    for (let i = 0; i < n.length; i++) {
      const d = (n[i] - 0.5) * 34;
      img.data[i * 4] += d;
      img.data[i * 4 + 1] += d;
      img.data[i * 4 + 2] += d;
    }
    a.putImageData(img, 0, 0);
    a.strokeStyle = 'rgba(40,44,52,0.85)';
    a.lineWidth = 5;
    h.strokeStyle = '#303030';
    h.lineWidth = 7;
    for (let i = 0; i <= tiles; i++) {
      a.beginPath();
      a.moveTo(i * t, 0);
      a.lineTo(i * t, S);
      a.moveTo(0, i * t);
      a.lineTo(S, i * t);
      a.stroke();
      h.beginPath();
      h.moveTo(i * t, 0);
      h.lineTo(i * t, S);
      h.moveTo(0, i * t);
      h.lineTo(S, i * t);
      h.stroke();
    }
    // tactile paving dots strip
    return {
      albedo: toTexture(albedo, { srgb: true }),
      normal: toTexture(heightToNormalCanvas(height, 3.5))
    };
  });
}

export function brickSet(tint = '#a8503c') {
  return cached('brick' + tint, () => {
    const W = 512;
    const H = 512;
    const rows = 16;
    const cols = 8;
    const bh = H / rows;
    const bw = W / cols;
    const r = rng(91);
    const albedo = makeCanvas(W, H);
    const a = albedo.getContext('2d');
    const height = makeCanvas(W, H);
    const h = height.getContext('2d');
    a.fillStyle = '#6b6560';
    a.fillRect(0, 0, W, H);
    h.fillStyle = '#202020';
    h.fillRect(0, 0, W, H);
    const base = new THREE.Color(tint);
    for (let y = 0; y < rows; y++) {
      const off = y % 2 ? bw / 2 : 0;
      for (let x = -1; x < cols + 1; x++) {
        const k = 0.78 + r() * 0.42;
        a.fillStyle = `rgb(${Math.min(255, base.r * 255 * k)},${Math.min(255, base.g * 255 * k)},${Math.min(255, base.b * 255 * k)})`;
        a.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
        const hv = 170 + r() * 70;
        h.fillStyle = `rgb(${hv},${hv},${hv})`;
        h.fillRect(x * bw + off + 2, y * bh + 2, bw - 4, bh - 4);
      }
    }
    return {
      albedo: toTexture(albedo, { srgb: true }),
      normal: toTexture(heightToNormalCanvas(height, 4.5))
    };
  });
}

// ---------------------------------------------------------------------------
// FABRICS (grayscale albedo modulation + normal), tinted by material.color
// ---------------------------------------------------------------------------
export function fabricSet(kind) {
  return cached('fabric' + kind, () => {
    const S = 256;
    const albedo = makeCanvas(S, S);
    const a = albedo.getContext('2d');
    const height = makeCanvas(S, S);
    const h = height.getContext('2d');
    const r = rng(kind.length * 17 + kind.charCodeAt(0));
    a.fillStyle = '#d8d8d8';
    a.fillRect(0, 0, S, S);
    h.fillStyle = '#808080';
    h.fillRect(0, 0, S, S);
    const px = (ctx, x, y, w, hh, v) => {
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, w, hh);
    };
    if (kind === 'denim') {
      for (let y = 0; y < S; y += 2) {
        for (let x = 0; x < S; x += 2) {
          const tw = (x + y) % 8 < 4 ? 1 : 0;
          px(h, x, y, 2, 2, 110 + tw * 70 + r() * 14);
          px(a, x, y, 2, 2, 196 + tw * 24 + r() * 16);
        }
      }
    } else if (kind === 'ripstop') {
      for (let y = 0; y < S; y += 2) {
        for (let x = 0; x < S; x += 2) {
          const grid = x % 32 < 2 || y % 32 < 2 ? 1 : 0;
          px(h, x, y, 2, 2, 120 + grid * 60 + r() * 22);
          px(a, x, y, 2, 2, 206 - grid * 18 + r() * 12);
        }
      }
    } else if (kind === 'leather') {
      const n = noiseField(S, 61, 32, 3, 0.6);
      for (let i = 0; i < n.length; i++) {
        const x = i % S;
        const y = (i / S) | 0;
        const v = n[i];
        px(h, x, y, 1, 1, 70 + v * 140);
        px(a, x, y, 1, 1, 205 + (v - 0.5) * 36);
      }
    } else if (kind === 'knit') {
      for (let y = 0; y < S; y += 6) {
        for (let x = 0; x < S; x += 4) {
          const off = (y / 6) % 2 ? 2 : 0;
          px(h, x + off, y, 3, 6, 170 + r() * 40);
          px(h, x + off + 3, y, 1, 6, 70);
          px(a, x + off, y, 3, 6, 214 + r() * 20);
        }
      }
    } else if (kind === 'wool') {
      for (let y = 0; y < S; y += 2) {
        for (let x = 0; x < S; x += 2) {
          const pin = x % 48 < 2 ? 18 : 0;
          px(h, x, y, 2, 2, 126 + r() * 30);
          px(a, x, y, 2, 2, 214 - pin + r() * 14);
        }
      }
    } else {
      // plain cotton weave
      for (let y = 0; y < S; y += 2) {
        for (let x = 0; x < S; x += 2) {
          const wv = (x / 2 + y / 2) % 2;
          px(h, x, y, 2, 2, 120 + wv * 36 + r() * 12);
          px(a, x, y, 2, 2, 216 + wv * 10 + r() * 12);
        }
      }
    }
    return {
      albedo: toTexture(albedo, { srgb: true }),
      normal: toTexture(heightToNormalCanvas(height, kind === 'knit' ? 3 : 2.2))
    };
  });
}

// ---------------------------------------------------------------------------
// BUILDING FACADES  (tile = 4 columns x 10 floors, repeat per building)
// ---------------------------------------------------------------------------
export const FACADE_TILE_W = 12; // metres covered by one tile horizontally
export const FACADE_TILE_H = 32; // metres covered by one tile vertically

function paintResidential(seed, wallHex) {
  const W = 512;
  const H = 1024;
  const cols = 4;
  const floors = 10;
  const cw = W / cols;
  const fh = H / floors;
  const r = rng(seed);
  const alb = makeCanvas(W, H);
  const emi = makeCanvas(W, H);
  const rgh = makeCanvas(W, H);
  const hgt = makeCanvas(W, H);
  const A = alb.getContext('2d');
  const E = emi.getContext('2d');
  const R = rgh.getContext('2d');
  const Hh = hgt.getContext('2d');

  A.fillStyle = wallHex;
  A.fillRect(0, 0, W, H);
  E.fillStyle = '#000';
  E.fillRect(0, 0, W, H);
  R.fillStyle = 'rgb(0,232,6)';
  R.fillRect(0, 0, W, H);
  Hh.fillStyle = '#808080';
  Hh.fillRect(0, 0, W, H);

  // weathering streaks
  for (let i = 0; i < 60; i++) {
    const x = r() * W;
    const g = A.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(40,36,30,0)');
    g.addColorStop(0.5, `rgba(40,36,30,${0.03 + r() * 0.07})`);
    g.addColorStop(1, 'rgba(40,36,30,0)');
    A.fillStyle = g;
    A.fillRect(x, 0, 2 + r() * 6, H);
  }
  // grain
  for (let i = 0; i < 9000; i++) {
    const v = r() > 0.5 ? 255 : 0;
    A.fillStyle = `rgba(${v},${v},${v},0.035)`;
    A.fillRect(r() * W, r() * H, 1.5, 1.5);
  }

  const curtains = ['#e9d8c0', '#cfe0d6', '#f0c9c9', '#d5dbef', '#f3ecc4'];
  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    // slab ledge
    A.fillStyle = 'rgba(0,0,0,0.22)';
    A.fillRect(0, y0, W, 5);
    A.fillStyle = 'rgba(255,255,255,0.18)';
    A.fillRect(0, y0 + 5, W, 3);
    Hh.fillStyle = '#bcbcbc';
    Hh.fillRect(0, y0, W, 10);
    R.fillStyle = 'rgb(0,200,6)';
    R.fillRect(0, y0, W, 10);

    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const wx = x0 + 20;
      const wy = y0 + 22;
      const ww = cw - 40;
      const wh = fh * 0.52;

      // aluminium frame
      A.fillStyle = '#b8bec6';
      A.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      Hh.fillStyle = '#9a9a9a';
      Hh.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      R.fillStyle = 'rgb(0,90,235)';
      R.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);

      // glass
      const g = A.createLinearGradient(0, wy, 0, wy + wh);
      g.addColorStop(0, '#7b95b3');
      g.addColorStop(1, '#2e3c50');
      A.fillStyle = g;
      A.fillRect(wx, wy, ww, wh);
      A.fillStyle = 'rgba(255,255,255,0.16)';
      A.beginPath();
      A.moveTo(wx + ww * 0.1, wy + wh);
      A.lineTo(wx + ww * 0.45, wy);
      A.lineTo(wx + ww * 0.62, wy);
      A.lineTo(wx + ww * 0.27, wy + wh);
      A.closePath();
      A.fill();
      Hh.fillStyle = '#505050';
      Hh.fillRect(wx, wy, ww, wh);
      R.fillStyle = 'rgb(0,28,205)';
      R.fillRect(wx, wy, ww, wh);

      // sliding pane mullion
      A.fillStyle = '#b8bec6';
      A.fillRect(wx + ww / 2 - 1.5, wy, 3, wh);

      // curtain / blind
      if (r() < 0.38) {
        A.fillStyle = curtains[(r() * curtains.length) | 0];
        A.globalAlpha = 0.85;
        const cwid = ww * (0.35 + r() * 0.6);
        A.fillRect(wx, wy, cwid, wh);
        A.globalAlpha = 1;
        R.fillStyle = 'rgb(0,200,6)';
        R.fillRect(wx, wy, cwid, wh);
      }

      // lit window (night)
      if (r() < 0.42) {
        const warm = r() < 0.75;
        const base = warm ? [255, 196 + r() * 40, 120 + r() * 50] : [190, 225, 255];
        E.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
        E.globalAlpha = 0.55 + r() * 0.45;
        E.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        E.globalAlpha = 1;
      }

      // air-conditioner unit
      if (r() < 0.55) {
        const ax = wx + r() * (ww - 44);
        const ay = wy + wh + 8;
        A.fillStyle = '#e8eaed';
        A.fillRect(ax, ay, 44, 22);
        A.fillStyle = '#9aa1aa';
        for (let k = 0; k < 5; k++) A.fillRect(ax + 4, ay + 4 + k * 3.4, 36, 1.4);
        Hh.fillStyle = '#d8d8d8';
        Hh.fillRect(ax, ay, 44, 22);
        R.fillStyle = 'rgb(0,120,40)';
        R.fillRect(ax, ay, 44, 22);
      }
    }
  }

  return { alb, emi, rgh, hgt };
}

function paintGlass(seed, tintHex) {
  const W = 512;
  const H = 1024;
  const floors = 10;
  const fh = H / floors;
  const cols = 8;
  const cw = W / cols;
  const r = rng(seed);
  const alb = makeCanvas(W, H);
  const emi = makeCanvas(W, H);
  const rgh = makeCanvas(W, H);
  const hgt = makeCanvas(W, H);
  const A = alb.getContext('2d');
  const E = emi.getContext('2d');
  const R = rgh.getContext('2d');
  const Hh = hgt.getContext('2d');
  const tint = new THREE.Color(tintHex);
  A.fillStyle = '#1a222d';
  A.fillRect(0, 0, W, H);
  E.fillStyle = '#000';
  E.fillRect(0, 0, W, H);
  R.fillStyle = 'rgb(0,60,170)';
  R.fillRect(0, 0, W, H);
  Hh.fillStyle = '#707070';
  Hh.fillRect(0, 0, W, H);

  for (let f = 0; f < floors; f++) {
    const y0 = f * fh;
    const litFloor = r() < 0.5;
    for (let c = 0; c < cols; c++) {
      const x0 = c * cw;
      const g = A.createLinearGradient(x0, y0, x0 + cw, y0 + fh);
      const k = 0.7 + r() * 0.5;
      g.addColorStop(0, `rgb(${tint.r * 255 * k},${tint.g * 255 * k},${tint.b * 255 * k})`);
      g.addColorStop(1, `rgb(${tint.r * 120 * k},${tint.g * 140 * k},${tint.b * 160 * k})`);
      A.fillStyle = g;
      A.fillRect(x0 + 2, y0 + 2, cw - 4, fh * 0.72);
      // spandrel panel
      A.fillStyle = '#2b333f';
      A.fillRect(x0 + 2, y0 + fh * 0.74, cw - 4, fh * 0.24);
      R.fillStyle = 'rgb(0,150,120)';
      R.fillRect(x0 + 2, y0 + fh * 0.74, cw - 4, fh * 0.24);
      if (litFloor && r() < 0.8) {
        E.fillStyle = `rgba(${210 + r() * 45},${225 + r() * 30},255,${0.45 + r() * 0.5})`;
        E.fillRect(x0 + 3, y0 + 3, cw - 6, fh * 0.7);
      }
    }
    // horizontal mullion
    A.fillStyle = '#8e99a8';
    A.fillRect(0, y0, W, 3);
    R.fillStyle = 'rgb(0,70,235)';
    R.fillRect(0, y0, W, 3);
    Hh.fillStyle = '#b0b0b0';
    Hh.fillRect(0, y0, W, 5);
  }
  for (let c = 0; c <= cols; c++) {
    A.fillStyle = '#8e99a8';
    A.fillRect(c * cw - 1.5, 0, 3, H);
    R.fillStyle = 'rgb(0,70,235)';
    R.fillRect(c * cw - 1.5, 0, 3, H);
    Hh.fillStyle = '#b0b0b0';
    Hh.fillRect(c * cw - 2, 0, 4, H);
  }
  return { alb, emi, rgh, hgt };
}

const FACADE_DEFS = [
  { key: 'res0', kind: 'res', wall: '#d9cdb8', seed: 101 },
  { key: 'res1', kind: 'res', wall: '#c9d6d2', seed: 102 },
  { key: 'res2', kind: 'res', wall: '#e5d3c3', seed: 103 },
  { key: 'res3', kind: 'res', wall: '#bfc9da', seed: 104 },
  { key: 'glass0', kind: 'glass', wall: '#6d8fb0', seed: 201 },
  { key: 'glass1', kind: 'glass', wall: '#5f8f92', seed: 202 }
];
export const FACADE_COUNT = FACADE_DEFS.length;
export const FACADE_RES_COUNT = 4;

export function facadeSet(index) {
  const def = FACADE_DEFS[index % FACADE_DEFS.length];
  return cached('facade' + def.key, () => {
    const painted = def.kind === 'res' ? paintResidential(def.seed, def.wall) : paintGlass(def.seed, def.wall);
    return {
      kind: def.kind,
      albedo: toTexture(painted.alb, { srgb: true, aniso: 8 }),
      emissive: toTexture(painted.emi, { srgb: true }),
      rough: toTexture(painted.rgh),
      normal: toTexture(heightToNormalCanvas(painted.hgt, def.kind === 'res' ? 3.0 : 2.0))
    };
  });
}

// ---------------------------------------------------------------------------
// SHOPFRONT STRIPS (Hong Kong signage)  – 1024x128 repeating horizontally
// ---------------------------------------------------------------------------
const SHOP_NAMES = [
  ['茶餐廳', '#a41e22', '#ffe08a'],
  ['藥房', '#1b6b3a', '#ffffff'],
  ['便利店', '#0a4d9c', '#fff6a8'],
  ['麵家', '#c8741a', '#fff'],
  ['銀行', '#b3121f', '#ffd166'],
  ['酒家', '#6b1b1b', '#ffcf4d'],
  ['美容', '#a03a7c', '#ffe6f5'],
  ['電器', '#134a8a', '#ffffff'],
  ['超級市場', '#1d7a3d', '#fff2a0'],
  ['理髮', '#2a2f3a', '#ff6a6a']
];

export function shopfrontSet(variant) {
  return cached('shop' + variant, () => {
    const W = 1024;
    const H = 128;
    const r = rng(300 + variant * 13);
    const alb = makeCanvas(W, H);
    const emi = makeCanvas(W, H);
    const A = alb.getContext('2d');
    const E = emi.getContext('2d');
    A.fillStyle = '#2a2d33';
    A.fillRect(0, 0, W, H);
    E.fillStyle = '#000';
    E.fillRect(0, 0, W, H);
    const shops = 4;
    const sw = W / shops;
    for (let s = 0; s < shops; s++) {
      const [name, bg, fg] = SHOP_NAMES[(variant * 3 + s * 2 + ((r() * 3) | 0)) % SHOP_NAMES.length];
      const x0 = s * sw;
      // glass storefront
      const g = A.createLinearGradient(0, 40, 0, H);
      g.addColorStop(0, '#9fb7c9');
      g.addColorStop(1, '#3a4a5a');
      A.fillStyle = g;
      A.fillRect(x0 + 10, 38, sw - 20, H - 40);
      E.fillStyle = 'rgba(255,230,180,0.65)';
      E.fillRect(x0 + 14, 42, sw - 28, H - 48);
      // inside shelves silhouette
      A.fillStyle = 'rgba(30,24,20,0.45)';
      for (let k = 0; k < 4; k++) A.fillRect(x0 + 20 + k * 58, 60 + (k % 2) * 8, 40, 50);
      // mullions
      A.fillStyle = '#222';
      A.fillRect(x0 + sw / 2 - 2, 38, 4, H - 40);
      // sign board
      A.fillStyle = bg;
      A.fillRect(x0 + 8, 4, sw - 16, 32);
      E.fillStyle = bg;
      E.fillRect(x0 + 8, 4, sw - 16, 32);
      A.fillStyle = fg;
      E.fillStyle = fg;
      A.font = 'bold 24px "Microsoft YaHei","PingFang HK",sans-serif';
      E.font = A.font;
      A.textAlign = 'center';
      E.textAlign = 'center';
      A.textBaseline = 'middle';
      E.textBaseline = 'middle';
      A.fillText(name, x0 + sw / 2, 21);
      E.fillText(name, x0 + sw / 2, 21);
    }
    return {
      albedo: toTexture(alb, { srgb: true }),
      emissive: toTexture(E.canvas, { srgb: true })
    };
  });
}

// ---------------------------------------------------------------------------
// Clouds (alpha)
// ---------------------------------------------------------------------------
export function cloudTexture() {
  return cached('cloud', () => {
    const S = 512;
    const n = noiseField(S, 4242, 3, 6, 0.55);
    const c = makeCanvas(S, S);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(S, S);
    for (let i = 0; i < n.length; i++) {
      const v = Math.max(0, (n[i] - 0.5) * 2.6);
      const a = Math.min(1, v * v * 1.4);
      img.data[i * 4] = 255;
      img.data[i * 4 + 1] = 255;
      img.data[i * 4 + 2] = 255;
      img.data[i * 4 + 3] = a * 255;
    }
    ctx.putImageData(img, 0, 0);
    return toTexture(c, { srgb: true, repeat: [3, 3] });
  });
}

// ---------------------------------------------------------------------------
// Realistic Braemar Hill Flora & Terrain Textures (alpha-cutout instancing)
// ---------------------------------------------------------------------------
function paintLeafCluster(ctx, S, randFn, { blossomOnly = false } = {}) {
  if (!blossomOnly) {
    // Organic woody twigs radiating outward from base
    ctx.strokeStyle = '#3b2b1d';
    ctx.lineCap = 'round';
    for (let t = 0; t < 16; t++) {
      const ang = -Math.PI / 2 + (randFn() - 0.5) * 2.2;
      const len = S * (0.28 + randFn() * 0.34);
      const sx = S * 0.5 + (randFn() - 0.5) * S * 0.16;
      const sy = S * 0.64;
      ctx.lineWidth = 2.5 + randFn() * 3.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx + Math.cos(ang) * len * 0.5 + (randFn() - 0.5) * 24,
        sy + Math.sin(ang) * len * 0.5,
        sx + Math.cos(ang) * len,
        sy + Math.sin(ang) * len
      );
      ctx.stroke();
    }

    // 3 layers of pointed oval HK banyan/acacia leaves (vibrant sunlit greens for bright instance tinting)
    const leafColors = [
      ['#366b32', '#447d3b', '#508e42'],
      ['#52943e', '#65aa48', '#78bd52'],
      ['#84c956', '#9cd864', '#b4e474']
    ];
    for (let layer = 0; layer < 3; layer++) {
      const count = layer === 0 ? 150 : layer === 1 ? 185 : 130;
      const palette = leafColors[layer];
      for (let i = 0; i < count; i++) {
        const a = randFn() * Math.PI * 2;
        const rMax = layer === 0 ? 0.32 : layer === 1 ? 0.42 : 0.46;
        const dist = Math.pow(randFn(), layer === 2 ? 0.45 : 0.72) * S * rMax;
        const cx = S * 0.5 + Math.cos(a) * dist;
        const cy = S * 0.5 + Math.sin(a) * dist * 0.92 - layer * 6;
        const lw = S * (0.042 + randFn() * 0.036);
        const lh = lw * (0.48 + randFn() * 0.18);
        const rot = a + (randFn() - 0.5) * 1.1;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = palette[(randFn() * palette.length) | 0];
        ctx.beginPath();
        ctx.moveTo(-lw, 0);
        ctx.quadraticCurveTo(0, -lh, lw, 0);
        ctx.quadraticCurveTo(0, lh, -lw, 0);
        ctx.fill();
        if (layer >= 1 && randFn() > 0.45) {
          ctx.strokeStyle = 'rgba(255,255,220,0.16)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-lw * 0.75, 0);
          ctx.lineTo(lw * 0.75, 0);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    return;
  }

  // Neutral-white / cream petal clusters so InstancedMesh.setColorAt tints blossoms naturally
  for (let i = 0; i < 110; i++) {
    const a = randFn() * Math.PI * 2;
    const dist = Math.pow(randFn(), 0.55) * S * 0.43;
    const cx = S * 0.5 + Math.cos(a) * dist;
    const cy = S * 0.5 + Math.sin(a) * dist * 0.9;
    const petals = 5;
    const pr = 5.5 + randFn() * 6.5;
    const baseRot = randFn() * Math.PI;
    for (let p = 0; p < petals; p++) {
      const pa = baseRot + (p * Math.PI * 2) / petals;
      ctx.save();
      ctx.translate(cx + Math.cos(pa) * pr * 0.55, cy + Math.sin(pa) * pr * 0.55);
      ctx.rotate(pa);
      ctx.fillStyle = randFn() > 0.3 ? 'rgba(255,252,250,0.98)' : 'rgba(244,238,242,0.95)';
      ctx.beginPath();
      ctx.ellipse(0, 0, pr * 0.58, pr * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#ffd85c';
    ctx.beginPath();
    ctx.arc(cx, cy, pr * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function floraAtlas() {
  return cached('floraAtlas', () => {
    const r1 = rng(7001);
    const leafCanvas = makeCanvas(512, 512);
    paintLeafCluster(leafCanvas.getContext('2d'), 512, r1, { blossomOnly: false });
    const leafTex = toTexture(leafCanvas, { srgb: true, wrap: false, aniso: 4 });

    const r2 = rng(7002);
    const blossomCanvas = makeCanvas(512, 512);
    paintLeafCluster(blossomCanvas.getContext('2d'), 512, r2, { blossomOnly: true });
    const blossomTex = toTexture(blossomCanvas, { srgb: true, wrap: false, aniso: 4 });

    // Alpha-cutout curving meadow grass blades (256x256)
    const r3 = rng(7003);
    const grassCanvas = makeCanvas(256, 256);
    const gctx = grassCanvas.getContext('2d');
    for (let i = 0; i < 46; i++) {
      const bx = 26 + r3() * 204;
      const bw = 4 + r3() * 6;
      const h = 115 + r3() * 125;
      const lean = (r3() - 0.5) * 78;
      const gr = gctx.createLinearGradient(bx, 256, bx + lean, 256 - h);
      gr.addColorStop(0, '#2c4f21');
      gr.addColorStop(0.55, '#4e8332');
      gr.addColorStop(1, r3() > 0.35 ? '#7db546' : '#a6c453');
      gctx.fillStyle = gr;
      gctx.beginPath();
      gctx.moveTo(bx - bw, 256);
      gctx.quadraticCurveTo(bx + lean * 0.35 - bw * 0.5, 256 - h * 0.55, bx + lean, 256 - h);
      gctx.quadraticCurveTo(bx + lean * 0.35 + bw * 0.5, 256 - h * 0.55, bx + bw, 256);
      gctx.closePath();
      gctx.fill();
    }
    const grassTex = toTexture(grassCanvas, { srgb: true, wrap: false, aniso: 4 });

    // Alpha-cutout wildflower + tall grass tuft (256x256)
    const r4 = rng(7004);
    const flowerCanvas = makeCanvas(256, 256);
    const fctx = flowerCanvas.getContext('2d');
    fctx.drawImage(grassCanvas, 0, 0);
    for (let i = 0; i < 18; i++) {
      const fx = 34 + r4() * 188;
      const fy = 42 + r4() * 115;
      fctx.strokeStyle = '#3e6e2b';
      fctx.lineWidth = 2.2;
      fctx.beginPath();
      fctx.moveTo(fx + (r4() - 0.5) * 18, 256);
      fctx.quadraticCurveTo(fx, (fy + 256) * 0.5, fx, fy);
      fctx.stroke();

      const fr = 5 + r4() * 4.5;
      for (let p = 0; p < 5; p++) {
        const pa = (p * Math.PI * 2) / 5 + r4();
        fctx.fillStyle = '#fffaf5';
        fctx.beginPath();
        fctx.arc(fx + Math.cos(pa) * fr * 0.6, fy + Math.sin(pa) * fr * 0.6, fr * 0.48, 0, Math.PI * 2);
        fctx.fill();
      }
      fctx.fillStyle = '#facc15';
      fctx.beginPath();
      fctx.arc(fx, fy, fr * 0.34, 0, Math.PI * 2);
      fctx.fill();
    }
    const flowerTex = toTexture(flowerCanvas, { srgb: true, wrap: false, aniso: 4 });

    // Serrated pinnate palm frond texture (256x512)
    const r5 = rng(7005);
    const palmCanvas = makeCanvas(256, 512);
    const pctx = palmCanvas.getContext('2d');
    pctx.strokeStyle = '#4e6b27';
    pctx.lineWidth = 7;
    pctx.beginPath();
    pctx.moveTo(128, 510);
    pctx.quadraticCurveTo(128, 240, 128, 18);
    pctx.stroke();
    for (let y = 30; y < 485; y += 13) {
      const t = 1 - Math.abs((y - 245) / 235);
      const span = 24 + t * 98;
      for (const side of [-1, 1]) {
        const gr = pctx.createLinearGradient(128, y, 128 + side * span, y - 22);
        gr.addColorStop(0, '#366022');
        gr.addColorStop(1, r5() > 0.3 ? '#6ca83b' : '#85bc46');
        pctx.fillStyle = gr;
        pctx.beginPath();
        pctx.moveTo(128, y);
        pctx.quadraticCurveTo(128 + side * span * 0.55, y - 16, 128 + side * span, y + 6);
        pctx.quadraticCurveTo(128 + side * span * 0.55, y - 6, 128, y + 5);
        pctx.fill();
      }
    }
    const palmTex = toTexture(palmCanvas, { srgb: true, wrap: false, aniso: 4 });

    return { leafTex, blossomTex, grassTex, flowerTex, palmTex };
  });
}

export function hillsideGrassSet() {
  return cached('hillsideGrass', () => {
    const S = 512;
    const base = noiseField(S, 811, 8, 5, 0.55);
    const fine = noiseField(S, 812, 32, 3, 0.5);
    const alb = fieldToCanvas(base, S, (v, i) => {
      const f = fine[i];
      const r = 74 + v * 36 + (f - 0.5) * 26;
      const g = 108 + v * 46 + (f - 0.5) * 32;
      const b = 52 + v * 22 + (f - 0.5) * 16;
      return [r, g, b];
    });
    const ctx = alb.getContext('2d');
    const r = rng(813);
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = r() > 0.45 ? 'rgba(42,74,28,0.28)' : 'rgba(148,184,82,0.24)';
      const x = r() * S;
      const y = r() * S;
      ctx.fillRect(x, y, 2, 4 + r() * 4);
    }
    return {
      albedo: toTexture(alb, { srgb: true, repeat: [140, 105], aniso: 4 })
    };
  });
}

// ---------------------------------------------------------------------------
// HK Shue Yan University Authentic Orange & White Ceramic Academic Facade
// ---------------------------------------------------------------------------
export function shueYanFacadeSet() {
  return cached('shueYanFacade', () => {
    const W = 512, H = 512;
    const alb = makeCanvas(W, H);
    const emi = makeCanvas(W, H);
    const A = alb.getContext('2d');
    const E = emi.getContext('2d');
    const r = rng(9081);

    // Crisp off-white architectural concrete / ceramic cladding
    A.fillStyle = '#f2ede3';
    A.fillRect(0, 0, W, H);
    E.fillStyle = '#000';
    E.fillRect(0, 0, W, H);

    // Subtle mosaic tile grid lines
    A.strokeStyle = 'rgba(130, 120, 108, 0.14)';
    A.lineWidth = 1;
    for (let x = 0; x < W; x += 16) {
      A.beginPath(); A.moveTo(x, 0); A.lineTo(x, H); A.stroke();
    }
    for (let y = 0; y < H; y += 16) {
      A.beginPath(); A.moveTo(0, y); A.lineTo(W, y); A.stroke();
    }

    const floors = 4;
    const bays = 4;
    const fh = H / floors;
    const bw = W / bays;

    for (let f = 0; f < floors; f++) {
      const y0 = f * fh;
      // Signature HKSYU terracotta-orange spandrel band under windows
      A.fillStyle = '#d45d27';
      A.fillRect(0, y0 + fh - 30, W, 24);
      A.fillStyle = '#a84418';
      A.fillRect(0, y0 + fh - 6, W, 6);
      // White architectural concrete drip sill
      A.fillStyle = '#faf7f2';
      A.fillRect(0, y0 + 2, W, 6);

      for (let b = 0; b < bays; b++) {
        const x0 = b * bw;
        const wx = x0 + 12;
        const wy = y0 + 18;
        const ww = bw - 24;
        const wh = fh - 52;

        // Deep architectural recess shadow & dark bronze frame
        A.fillStyle = '#252b34';
        A.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);

        const grad = A.createLinearGradient(wx, wy, wx + ww, wy + wh);
        grad.addColorStop(0, '#7294b0');
        grad.addColorStop(0.55, '#466178');
        grad.addColorStop(1, '#2f4254');
        A.fillStyle = grad;
        A.fillRect(wx, wy, ww, wh);

        // Interior venetian blinds / lit classroom ceiling suggestion
        if (r() > 0.38) {
          A.fillStyle = 'rgba(235, 228, 210, 0.25)';
          A.fillRect(wx + 2, wy + 2, ww - 4, wh * 0.42);
        }
        if (r() > 0.35) {
          E.fillStyle = r() > 0.5 ? 'rgba(255, 232, 180, 0.72)' : 'rgba(220, 240, 255, 0.55)';
          E.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
        }

        // Crisp center aluminum/bronze mullions & transom
        A.fillStyle = '#2a303a';
        A.fillRect(wx + ww * 0.5 - 1.5, wy, 3, wh);
        A.fillRect(wx, wy + wh * 0.34, ww, 2.5);
      }
    }

    return {
      albedo: toTexture(alb, { srgb: true }),
      emissive: toTexture(emi, { srgb: true })
    };
  });
}
