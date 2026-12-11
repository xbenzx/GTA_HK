import * as THREE from 'three';

const VEHICLE_SPECS = {
  taxi: {
    name: 'HK RED TAXI (紅的)',
    bodyColor: 0xc81d25,
    roofColor: 0xd9dee4,
    maxSpeed: 36,
    accel: 24,
    turnSpeed: 2.5,
    w: 2.0,
    h: 1.5,
    d: 4.3
  },
  sports: {
    name: 'NEON GT COUPE',
    bodyColor: 0x00b4d8,
    roofColor: 0x0b132b,
    maxSpeed: 48,
    accel: 34,
    turnSpeed: 2.8,
    w: 2.05,
    h: 1.25,
    d: 4.4
  },
  suv: {
    name: 'VICTORIA SUV',
    bodyColor: 0x2b2d42,
    roofColor: 0x1d1e2c,
    maxSpeed: 32,
    accel: 20,
    turnSpeed: 2.2,
    w: 2.2,
    h: 1.85,
    d: 4.6
  }
};

function createTaxiSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 48;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('TAXI 的士', 64, 24);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createExtrudedBody(points, width, material) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: 0.06,
    bevelThickness: 0.06
  });
  // Extruded along +Z; rotate so profile X becomes car Z (front +Z) and extrusion depth becomes X
  geo.translate(0, 0, -width / 2);
  geo.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createAlloyWheel(radius = 0.36, width = 0.25) {
  const wheelGroup = new THREE.Group();
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.88, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xd8dee9, roughness: 0.22, metalness: 0.9 });

  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  wheelGroup.add(tire);

  const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.02, 14);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  wheelGroup.add(rim);

  // 5-spoke detail
  for (let i = 0; i < 5; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(width + 0.035, 0.04, radius * 1.1), rimMat);
    spoke.rotation.x = (i * Math.PI) / 5;
    wheelGroup.add(spoke);
  }
  return wheelGroup;
}

function createCarMesh(type) {
  const spec = VEHICLE_SPECS[type] || VEHICLE_SPECS.taxi;
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: spec.bodyColor,
    roughness: 0.24,
    metalness: 0.55,
    clearcoat: 0.85,
    clearcoatRoughness: 0.12
  });
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: spec.roofColor,
    roughness: 0.28,
    metalness: 0.5,
    clearcoat: 0.75
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x0b1622,
    roughness: 0.08,
    metalness: 0.92,
    clearcoat: 1.0
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x161820, roughness: 0.6, metalness: 0.3 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 });

  // Sculpted side profile (Z, Y) for lower chassis + cabin
  const halfD = spec.d / 2;
  let lowerProfile;
  let cabinProfile;
  if (type === 'sports') {
    lowerProfile = [
      [-halfD, 0.34], [halfD - 0.15, 0.32], [halfD, 0.58], [halfD - 0.5, 0.78],
      [0.85, 0.85], [-1.3, 0.88], [-halfD, 0.86]
    ];
    cabinProfile = [
      [-1.35, 0.84], [0.9, 0.84], [0.35, 1.24], [-0.75, 1.24]
    ];
  } else if (type === 'suv') {
    lowerProfile = [
      [-halfD, 0.42], [halfD, 0.42], [halfD, 0.96], [1.05, 1.05],
      [-halfD, 1.05]
    ];
    cabinProfile = [
      [-halfD + 0.18, 1.02], [1.02, 1.02], [0.58, 1.72], [-halfD + 0.28, 1.72]
    ];
  } else {
    // HK Red Taxi / Sedan
    lowerProfile = [
      [-halfD, 0.34], [halfD, 0.34], [halfD, 0.74], [1.1, 0.88],
      [-1.4, 0.92], [-halfD, 0.86]
    ];
    cabinProfile = [
      [-1.45, 0.88], [1.05, 0.88], [0.48, 1.46], [-0.92, 1.46]
    ];
  }

  const lowerBody = createExtrudedBody(lowerProfile, spec.w - 0.12, bodyMat);
  group.add(lowerBody);

  const cabinBody = createExtrudedBody(cabinProfile, spec.w * 0.82, roofMat);
  group.add(cabinBody);

  // Tinted glass wrap around cabin
  const glassMesh = createExtrudedBody(
    cabinProfile.map(([z, y], idx) => [z * 0.94, idx < 2 ? y + 0.04 : y - 0.06]),
    spec.w * 0.85,
    glassMat
  );
  group.add(glassMesh);

  // Front grille & bumpers
  const grille = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.52, 0.24, 0.08), trimMat);
  grille.position.set(0, 0.54, halfD + 0.05);
  group.add(grille);

  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.04, 0.16, 0.16), trimMat);
  frontBumper.position.set(0, 0.38, halfD + 0.02);
  group.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(spec.w + 0.04, 0.18, 0.16), trimMat);
  rearBumper.position.set(0, 0.4, -halfD - 0.02);
  group.add(rearBumper);

  // Side mirrors
  for (const sx of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.12), bodyMat);
    mirror.position.set(sx * (spec.w * 0.5 + 0.06), 0.96, 0.65);
    group.add(mirror);
  }

  // Dual exhaust pipes
  for (const ex of [-0.48, 0.48]) {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 10), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, 0.34, -halfD - 0.06);
    group.add(pipe);
  }

  // Authentic Hong Kong License Plates (White front, Yellow rear)
  const frontPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.12, 0.03),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  frontPlate.position.set(0, 0.4, halfD + 0.1);
  group.add(frontPlate);

  const rearPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.12, 0.03),
    new THREE.MeshBasicMaterial({ color: 0xffd166 })
  );
  rearPlate.position.set(0, 0.44, -halfD - 0.1);
  group.add(rearPlate);

  // HK Taxi glowing roof sign
  if (type === 'taxi') {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.22, 0.3),
      new THREE.MeshBasicMaterial({ map: createTaxiSignTexture() })
    );
    sign.position.set(0, 1.58, 0.05);
    group.add(sign);
  }

  // Sports car rear wing & neon underglow
  if (type === 'sports') {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(spec.w * 0.92, 0.06, 0.3), trimMat);
    wing.position.set(0, 1.08, -halfD + 0.25);
    group.add(wing);
    for (const sx of [-0.55, 0.55]) {
      const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.12), trimMat);
      strut.position.set(sx, 0.96, -halfD + 0.25);
      group.add(strut);
    }

    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(spec.w * 0.95, spec.d * 0.85),
      new THREE.MeshBasicMaterial({ color: 0xff2a85, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.07;
    group.add(glow);
  }

  // Headlights (front is +Z)
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
  for (const sx of [-spec.w * 0.36, spec.w * 0.36]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), headMat);
    hl.position.set(sx, 0.62, halfD + 0.04);
    group.add(hl);
  }

  // LED Tail lights (rear is -Z)
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xff2a4b });
  const tailLights = [];
  for (const sx of [-spec.w * 0.34, spec.w * 0.34]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), tailMat.clone());
    tl.position.set(sx, 0.68, -halfD - 0.04);
    group.add(tl);
    tailLights.push(tl);
  }

  // Detailed Alloy Wheels
  const wheels = [];
  const wx = spec.w / 2 - 0.04;
  const wz = spec.d / 2 - 0.72;
  for (const [x, z] of [[-wx, wz], [wx, wz], [-wx, -wz], [wx, -wz]]) {
    const w = createAlloyWheel(type === 'suv' ? 0.4 : 0.35, 0.26);
    w.position.set(x, type === 'suv' ? 0.4 : 0.35, z);
    group.add(w);
    wheels.push(w);
  }

  return { group, wheels, tailLights, spec };
}

export function createVehicleManager(scene, city) {
  const vehicles = [];

  function spawnVehicle(type, x, z, rotY = 0, isTraffic = false) {
    const { group, wheels, tailLights, spec } = createCarMesh(type);
    group.position.set(x, 0, z);
    group.rotation.y = rotY;
    scene.add(group);

    const v = {
      id: vehicles.length + 1,
      type,
      spec,
      mesh: group,
      wheels,
      tailLights,
      speed: 0,
      steerAngle: 0,
      isTraffic,
      hasDriver: isTraffic,
      occupiedByPlayer: false,
      trafficDir: new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY)),
      radius: 2.3
    };
    vehicles.push(v);
    return v;
  }

  // Starter parked vehicles right near Central spawn (0, -35)
  spawnVehicle('taxi', -4, -27, Math.PI / 2, false);
  spawnVehicle('sports', 10, -31, -Math.PI / 2, false);
  spawnVehicle('suv', -66, -25, 0, false);
  spawnVehicle('taxi', 66, 30, Math.PI, false);
  spawnVehicle('sports', 4, 41, Math.PI / 2, false);

  // Moving traffic vehicles along avenues
  const trafficSpawns = [
    ['taxi', -70, -80, 0],
    ['suv', 70, 80, Math.PI],
    ['taxi', -100, -35, Math.PI / 2],
    ['sports', 100, -35, -Math.PI / 2],
    ['taxi', 0, 75, 0],
    ['suv', 140, -60, Math.PI],
    ['taxi', -140, 60, 0]
  ];
  for (const [t, x, z, r] of trafficSpawns) {
    spawnVehicle(t, x, z, r, true);
  }

  function resolveBuildingCollision(v) {
    const p = v.mesh.position;
    const r = 1.9;
    for (const b of city.colliders) {
      if (p.x + r > b.minX && p.x - r < b.maxX && p.z + r > b.minZ && p.z - r < b.maxZ) {
        const dxLeft = Math.abs(p.x + r - b.minX);
        const dxRight = Math.abs(b.maxX - (p.x - r));
        const dzTop = Math.abs(p.z + r - b.minZ);
        const dzBot = Math.abs(b.maxZ - (p.z - r));
        const m = Math.min(dxLeft, dxRight, dzTop, dzBot);
        if (m === dxLeft) p.x = b.minX - r;
        else if (m === dxRight) p.x = b.maxX + r;
        else if (m === dzTop) p.z = b.minZ - r;
        else p.z = b.maxZ + r;
        v.speed *= -0.35;
      }
    }
    // Clamp to Hong Kong Island playable bounds
    if (p.x < city.bounds.minX) { p.x = city.bounds.minX; v.speed *= -0.3; }
    if (p.x > city.bounds.maxX) { p.x = city.bounds.maxX; v.speed *= -0.3; }
    if (p.z < city.bounds.minZ) { p.z = city.bounds.minZ; v.speed *= -0.3; }
    if (p.z > city.bounds.maxZ) { p.z = city.bounds.maxZ; v.speed *= -0.3; }
  }

  function update(dt, playerVehicle, input) {
    for (const v of vehicles) {
      if (v === playerVehicle) {
        // Player-controlled driving physics
        const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
        const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);
        const handbrake = input.handbrake;

        if (throttle > 0) {
          v.speed += v.spec.accel * dt;
        } else if (throttle < 0) {
          v.speed -= v.spec.accel * 1.15 * dt;
        } else {
          // Natural drag
          v.speed *= Math.pow(0.28, dt);
        }

        if (handbrake) {
          v.speed *= Math.pow(0.08, dt);
        }

        v.speed = THREE.MathUtils.clamp(v.speed, -v.spec.maxSpeed * 0.4, v.spec.maxSpeed);

        // Steering scales with speed
        const speedFactor = Math.min(1, Math.abs(v.speed) / 6);
        const dirSign = v.speed >= -0.2 ? 1 : -1;
        const turnMult = handbrake ? 1.45 : 1.0;
        v.mesh.rotation.y += steer * v.spec.turnSpeed * speedFactor * dirSign * turnMult * dt;

        // Move forward along local +Z
        const fwdX = Math.sin(v.mesh.rotation.y);
        const fwdZ = Math.cos(v.mesh.rotation.y);
        v.mesh.position.x += fwdX * v.speed * dt;
        v.mesh.position.z += fwdZ * v.speed * dt;

        // Brake light intensity
        const braking = throttle < 0 || handbrake;
        for (const tl of v.tailLights) {
          tl.material.color.setHex(braking ? 0xff4d6d : 0x801020);
        }

        resolveBuildingCollision(v);
      } else if (v.isTraffic && v.hasDriver) {
        // Simple traffic lane cruise
        const targetSpeed = 12;
        v.speed = THREE.MathUtils.lerp(v.speed, targetSpeed, dt * 2);

        const fwdX = Math.sin(v.mesh.rotation.y);
        const fwdZ = Math.cos(v.mesh.rotation.y);
        v.mesh.position.x += fwdX * v.speed * dt;
        v.mesh.position.z += fwdZ * v.speed * dt;

        // Wrap / U-turn at city edges
        const p = v.mesh.position;
        if (
          p.x < city.bounds.minX + 6 ||
          p.x > city.bounds.maxX - 6 ||
          p.z < city.bounds.minZ + 6 ||
          p.z > city.bounds.maxZ - 6
        ) {
          v.mesh.rotation.y += Math.PI;
          p.x = THREE.MathUtils.clamp(p.x, city.bounds.minX + 8, city.bounds.maxX - 8);
          p.z = THREE.MathUtils.clamp(p.z, city.bounds.minZ + 8, city.bounds.maxZ - 8);
        }

        resolveBuildingCollision(v);
      } else {
        // Parked / coasting empty vehicle
        v.speed *= Math.pow(0.15, dt);
        if (Math.abs(v.speed) > 0.1) {
          v.mesh.position.x += Math.sin(v.mesh.rotation.y) * v.speed * dt;
          v.mesh.position.z += Math.cos(v.mesh.rotation.y) * v.speed * dt;
          resolveBuildingCollision(v);
        }
      }

      // Snap vehicle to 3D terrain / road elevation
      if (city.getGroundHeight) {
        v.mesh.position.y = city.getGroundHeight(v.mesh.position.x, v.mesh.position.z, v.mesh.position.y);
      }

      // Spin wheels visually
      for (const w of v.wheels) {
        w.rotation.x += v.speed * dt * 1.4;
      }
    }

    // Car-to-car simple elastic bump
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
