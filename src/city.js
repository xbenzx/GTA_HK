import * as THREE from 'three';

const SIGN_LABELS = [
  { text: '英皇道 KING\'S RD', bg: '#162436', fg: '#00f0ff', border: '#00f0ff' },
  { text: '春秧街 CHUN YEUNG', bg: '#260914', fg: '#ffd166', border: '#ff2a85' },
  { text: '北角碼頭 NP PIER', bg: '#082026', fg: '#5ef38c', border: '#2eb896' },
  { text: '新光戲院 SUNBEAM', bg: '#300912', fg: '#ffd166', border: '#ff4d6d' },
  { text: '樹仁大學 HKSYU', bg: '#2b120c', fg: '#ffe599', border: '#ff8552' },
  { text: '賽西湖 CHOI SAI WOO', bg: '#0b2239', fg: '#7ee8fa', border: '#38bdf8' }
];

function createSignTexture(entry) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = entry.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = entry.border;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, canvas.width - 8, canvas.height - 8);

  ctx.font = 'bold 24px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = entry.fg;
  ctx.fillText(entry.text, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBuildingFacadeTexture(baseHex, litHex) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 256);

  const cols = 6;
  const rows = 16;
  const padX = 5;
  const padY = 4;
  const winW = (128 - padX * (cols + 1)) / cols;
  const winH = (256 - padY * (rows + 1)) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const lit = (r * 7 + c * 11) % 5 !== 0;
      ctx.fillStyle = lit ? litHex : '#1b2436';
      ctx.fillRect(padX + c * (winW + padX), padY + r * (winH + padY), winW, winH);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildHongKongCity(scene, onStatus) {
  const cityGroup = new THREE.Group();
  scene.add(cityGroup);

  const colliders = [];
  const buildingsForMinimap = [];

  const roadCentersX = [-140, -70, 0, 70, 140];
  const roadCentersZ = [-105, -35, 35, 105];
  const roadWidth = 16;
  const bounds = { minX: -176, maxX: 176, minZ: -136, maxZ: 136 };

  // Flat, drivable ground base
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.9 });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 320), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  cityGroup.add(ground);

  // Paved asphalt roads with crisp dashed lane markings
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x262b36, roughness: 0.85 });
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });

  for (const rx of roadCentersX) {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(roadWidth, 290), roadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(rx, 0.02, 0);
    rMesh.receiveShadow = true;
    cityGroup.add(rMesh);

    for (let z = -130; z <= 130; z += 10) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 4.4), lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(rx, 0.03, z);
      cityGroup.add(dash);
    }
  }

  for (const rz of roadCentersZ) {
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(370, roadWidth), roadMat);
    rMesh.rotation.x = -Math.PI / 2;
    rMesh.position.set(0, 0.025, rz);
    rMesh.receiveShadow = true;
    cityGroup.add(rMesh);

    for (let x = -165; x <= 165; x += 10) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.32), lineMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(x, 0.035, rz);
      cityGroup.add(dash);
    }
  }

  // King's Road (英皇道, z = -35) Hong Kong Tramway tracks
  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.3 });
  for (const offset of [-1.2, 1.2]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(360, 0.06, 0.16), railMat);
    rail.position.set(0, 0.04, -35 + offset);
    cityGroup.add(rail);
  }

  const facadeMats = [
    new THREE.MeshStandardMaterial({ map: createBuildingFacadeTexture('#cbd5e1', '#7dd3fc'), roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ map: createBuildingFacadeTexture('#e2e8f0', '#fde68a'), roughness: 0.55 }),
    new THREE.MeshStandardMaterial({ map: createBuildingFacadeTexture('#94a3b8', '#bae6fd'), roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ map: createBuildingFacadeTexture('#cbd5e1', '#a7f3d0'), roughness: 0.55 })
  ];
  const sidewalkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.9 });
  const whiteArchMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 });
  const brickCampusMat = new THREE.MeshStandardMaterial({ color: 0xa64b3b, roughness: 0.65 });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 });
  const tealMat = new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.45 });
  const darkGlassMat = new THREE.MeshPhysicalMaterial({ color: 0x162233, roughness: 0.12, metalness: 0.85 });
  const poolMat = new THREE.MeshPhysicalMaterial({ color: 0x38bdf8, roughness: 0.12, metalness: 0.25 });
  const signMaterials = SIGN_LABELS.map((e) => new THREE.MeshBasicMaterial({ map: createSignTexture(e) }));

  // Trees
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.8, flatShading: true });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.9 });
  function addTree(x, z) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 2.4, 6), trunkMat);
    trunk.position.set(x, 1.2, z);
    trunk.castShadow = true;
    cityGroup.add(trunk);

    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6, 0), leafMat);
    crown.position.set(x, 3.2, z);
    crown.castShadow = true;
    cityGroup.add(crown);
  }

  const blockRangesX = [[-130, -80], [-60, -10], [10, 60], [80, 130]];
  const blockRangesZ = [[-95, -45], [-25, 25], [45, 95]];

  for (let bx = 0; bx < blockRangesX.length; bx++) {
    for (let bz = 0; bz < blockRangesZ.length; bz++) {
      const [x0, x1] = blockRangesX[bx];
      const [z0, z1] = blockRangesZ[bz];
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      const bw = x1 - x0;
      const bd = z1 - z0;

      // Flat sidewalk pad (0.2m high — completely smooth & playable)
      const pad = new THREE.Mesh(new THREE.BoxGeometry(bw + 4, 0.2, bd + 4), sidewalkMat);
      pad.position.set(cx, 0.1, cz);
      pad.receiveShadow = true;
      cityGroup.add(pad);

      // Sunbeam Theatre (新光戲院) at (-35, -70)
      if (bx === 1 && bz === 0) {
        const main = new THREE.Mesh(new THREE.BoxGeometry(26, 22, 24), whiteArchMat);
        main.position.set(cx, 11.2, cz);
        main.castShadow = true;
        cityGroup.add(main);
        const marquee = new THREE.Mesh(new THREE.BoxGeometry(20, 3.2, 4.5), crimsonMat);
        marquee.position.set(cx, 5.2, cz + 13.5);
        cityGroup.add(marquee);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(12, 2.8, 0.5), signMaterials[3]);
        sign.position.set(cx, 5.4, cz + 15.9);
        cityGroup.add(sign);
        colliders.push({ minX: cx - 13, maxX: cx + 13, minZ: cz - 12, maxZ: cz + 12, height: 22 });
        buildingsForMinimap.push({ x: cx, z: cz, w: 26, d: 24 });
        addTree(cx - 18, cz + 14);
        continue;
      }

      // Harbour Grand North Point at (35, -70)
      if (bx === 2 && bz === 0) {
        for (const ox of [-9, 9]) {
          const tower = new THREE.Mesh(new THREE.BoxGeometry(13, 64, 16), facadeMats[0]);
          tower.position.set(cx + ox, 32.2, cz);
          tower.castShadow = true;
          cityGroup.add(tower);
        }
        colliders.push({ minX: cx - 16, maxX: cx + 16, minZ: cz - 8, maxZ: cz + 8, height: 64 });
        buildingsForMinimap.push({ x: cx, z: cz, w: 32, d: 16 });
        addTree(cx - 17, cz + 15);
        continue;
      }

      // Hong Kong Shue Yan University (樹仁大學) at (-35, 70)
      if (bx === 1 && bz === 2) {
        const lawn = new THREE.Mesh(new THREE.BoxGeometry(bw - 2, 0.22, bd - 2), grassMat);
        lawn.position.set(cx, 0.12, cz);
        cityGroup.add(lawn);

        const tower = new THREE.Mesh(new THREE.BoxGeometry(22, 34, 14), brickCampusMat);
        tower.position.set(cx - 4, 17.2, cz - 4);
        tower.castShadow = true;
        cityGroup.add(tower);

        const wing = new THREE.Mesh(new THREE.BoxGeometry(26, 14, 12), whiteArchMat);
        wing.position.set(cx + 4, 7.2, cz + 8);
        wing.castShadow = true;
        cityGroup.add(wing);

        const uniSign = new THREE.Mesh(new THREE.BoxGeometry(12, 2.8, 0.5), signMaterials[4]);
        uniSign.position.set(cx + 4, 15.6, cz + 14.3);
        cityGroup.add(uniSign);

        colliders.push({ minX: cx - 15, maxX: cx + 17, minZ: cz - 11, maxZ: cz + 14, height: 34 });
        buildingsForMinimap.push({ x: cx, z: cz, w: 32, d: 25 });
        addTree(cx - 18, cz + 14);
        addTree(cx + 18, cz - 14);
        continue;
      }

      // Choi Sai Woo Park (賽西湖公園) at (35, 70)
      if (bx === 2 && bz === 2) {
        const lawn = new THREE.Mesh(new THREE.BoxGeometry(bw - 2, 0.22, bd - 2), grassMat);
        lawn.position.set(cx, 0.12, cz);
        cityGroup.add(lawn);
        const lake = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 0.2, 24), poolMat);
        lake.scale.set(1.3, 1, 0.9);
        lake.position.set(cx, 0.2, cz);
        cityGroup.add(lake);
        for (const [tx, tz] of [[-16, 12], [16, 12], [16, -12], [-12, -16]]) {
          addTree(cx + tx, cz + tz);
        }
        continue;
      }

      // Standard North Point / Braemar Hill buildings
      const subCount = 2;
      const subW = (bw - 6) / subCount;
      for (let sx = 0; sx < subCount; sx++) {
        for (let sz = 0; sz < subCount; sz++) {
          const px = x0 + 4 + sx * (subW + 2) + subW / 2;
          const pz = z0 + 4 + sz * ((bd - 6) / subCount + 2) + (bd - 6) / (subCount * 2);
          const w = subW - 2;
          const d = (bd - 8) / subCount - 2;
          const h = 18 + ((bx * 7 + bz * 13 + sx * 5 + sz * 11) % 30);

          const bMesh = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            facadeMats[(bx + bz + sx + sz) % facadeMats.length]
          );
          bMesh.position.set(px, h / 2 + 0.2, pz);
          bMesh.castShadow = true;
          bMesh.receiveShadow = true;
          cityGroup.add(bMesh);

          colliders.push({ minX: px - w / 2, maxX: px + w / 2, minZ: pz - d / 2, maxZ: pz + d / 2, height: h });
          buildingsForMinimap.push({ x: px, z: pz, w, d });

          if ((sx + sz + bx) % 2 === 0) {
            const signMat = signMaterials[(bx * 3 + bz * 5 + sx + sz) % signMaterials.length];
            const sign = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.4, 6.4), signMat);
            const sideDir = sx === 0 ? -1 : 1;
            sign.position.set(px + sideDir * (w / 2 + 1.8), 5.8, pz);
            cityGroup.add(sign);
          }
        }
      }
      addTree(x0 + 3, z0 + 3);
    }
  }

  // Streetlamps & zebra crosswalks
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff3b0 });
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  for (const rx of roadCentersX) {
    for (const rz of roadCentersZ) {
      for (const [ox, oz] of [[9.2, 9.2], [-9.2, -9.2]]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 6.2, 8), poleMat);
        pole.position.set(rx + ox, 3.1, rz + oz);
        cityGroup.add(pole);

        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), bulbMat);
        lamp.position.set(rx + ox, 6.3, rz + oz);
        cityGroup.add(lamp);
      }

      for (let s = -5; s <= 5; s += 2) {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 3.2), zebraMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(rx + s, 0.04, rz + 9.6);
        cityGroup.add(stripe);
      }
    }
  }

  // North Point Waterfront: Island Eastern Corridor + Ferry Pier + Victoria Harbour
  const promenade = new THREE.Mesh(new THREE.BoxGeometry(390, 0.5, 22), sidewalkMat);
  promenade.position.set(0, 0.25, -134);
  cityGroup.add(promenade);

  const viaduct = new THREE.Mesh(new THREE.BoxGeometry(390, 1.0, 9.5), whiteArchMat);
  viaduct.position.set(0, 7.0, -124);
  cityGroup.add(viaduct);
  for (let vx = -160; vx <= 160; vx += 32) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 7.0, 10), whiteArchMat);
    col.position.set(vx, 3.5, -124);
    cityGroup.add(col);
  }

  const ferryPier = new THREE.Mesh(new THREE.BoxGeometry(28, 0.8, 34), whiteArchMat);
  ferryPier.position.set(0, 0.4, -158);
  cityGroup.add(ferryPier);
  const ferryRoof = new THREE.Mesh(new THREE.BoxGeometry(24, 0.7, 26), tealMat);
  ferryRoof.position.set(0, 5.4, -158);
  cityGroup.add(ferryRoof);

  const harbour = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 260),
    new THREE.MeshPhysicalMaterial({ color: 0x0f4c75, roughness: 0.2, metalness: 0.35 })
  );
  harbour.rotation.x = -Math.PI / 2;
  harbour.position.set(0, -0.3, -270);
  cityGroup.add(harbour);

  // Braemar Hill Green Mountains (South)
  const peakMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.9, flatShading: true });
  for (const [px, pz, h, r] of [[-125, 195, 76, 95], [-25, 205, 96, 110], [70, 198, 84, 92], [155, 200, 72, 85]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), peakMat);
    cone.position.set(px, h / 2 - 2, pz);
    cityGroup.add(cone);
  }

  // Hong Kong "Ding Ding" Tram on King's Road (z = -35)
  const tram = new THREE.Group();
  const tramLower = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.9, 2.2), tealMat);
  tramLower.position.y = 1.15;
  tram.add(tramLower);
  const tramUpper = new THREE.Mesh(new THREE.BoxGeometry(8.4, 1.8, 2.1), whiteArchMat);
  tramUpper.position.y = 3.0;
  tram.add(tramUpper);
  const tramWin = new THREE.Mesh(new THREE.BoxGeometry(7.6, 1.0, 2.24), darkGlassMat);
  tramWin.position.y = 3.05;
  tram.add(tramWin);
  tram.position.set(-120, 0.1, -35);
  cityGroup.add(tram);

  if (onStatus) onStatus('North Point & Braemar Hill ready!');

  return {
    group: cityGroup,
    colliders,
    buildingsForMinimap,
    roadCentersX,
    roadCentersZ,
    roadWidth,
    bounds,
    getGroundHeight() {
      return 0;
    },
    update(dt, elapsed) {
      tram.position.x += 14 * dt;
      if (tram.position.x > 165) tram.position.x = -165;
      harbour.position.y = -0.3 + Math.sin(elapsed * 1.4) * 0.06;
    }
  };
}
