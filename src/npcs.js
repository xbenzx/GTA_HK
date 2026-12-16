import * as THREE from 'three';
import { createCharacterRig, OUTFIT_COLORS } from './character.js';

function lerpYaw(current, target, rate, dt) {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(1, dt * rate);
}

export function createNPCManager(scene, city, onFeed) {
  const npcs = [];
  const hitEffects = [];

  function spawnNPC(role, x, z) {
    const isFemale = Math.random() > 0.5;
    let config;
    if (role === 'gang') {
      config = {
        gender: isFemale ? 'female' : 'male',
        modelStyle: Math.random() > 0.5 ? 'xbot' : 'custom',
        top: 'suit',
        bottom: 'slacks',
        color: 0x9b1b30,
        accessory: 'shades'
      };
    } else if (role === 'police') {
      config = {
        gender: 'male',
        modelStyle: 'soldier',
        top: 'vest',
        bottom: 'cargo',
        color: 0x1d4ed8,
        accessory: 'cap'
      };
    } else {
      const randColor = OUTFIT_COLORS[Math.floor(Math.random() * OUTFIT_COLORS.length)].hex;
      const tops = ['bomber', 'hoodie', 'hawaiian', 'suit', 'vest'];
      const bottoms = ['cargo', 'jeans', 'slacks', 'track'];
      config = {
        gender: isFemale ? 'female' : 'male',
        modelStyle: isFemale && Math.random() > 0.65 ? 'michelle' : 'custom',
        top: tops[Math.floor(Math.random() * tops.length)],
        bottom: bottoms[Math.floor(Math.random() * bottoms.length)],
        color: randColor,
        accessory: Math.random() > 0.6 ? (Math.random() > 0.5 ? 'shades' : 'cap') : 'none'
      };
    }

    const rig = createCharacterRig(config);
    rig.root.position.set(x, 0, z);
    scene.add(rig.root);

    // Floating health bar above NPC (visible when damaged or hostile)
    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.12),
      new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide })
    );
    hpBg.position.set(0, 2.05, 0);
    hpBg.visible = false;
    rig.root.add(hpBg);

    const hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(0.86, 0.08),
      new THREE.MeshBasicMaterial({ color: role === 'police' ? 0x38bdf8 : 0xff2a85, side: THREE.DoubleSide })
    );
    hpFill.position.set(0, 0, 0.01);
    hpBg.add(hpFill);

    const maxHp = role === 'police' ? 120 : role === 'gang' ? 100 : 60;
    const npc = {
      role,
      rig,
      hpBg,
      hpFill,
      hp: maxHp,
      maxHp,
      hostile: role === 'gang',
      fleeing: false,
      knockedOut: false,
      respawnTimer: 0,
      wanderAngle: Math.random() * Math.PI * 2,
      wanderTimer: 2 + Math.random() * 4,
      attackCooldown: 0,
      attackTimer: 0,
      attackType: 'punchR',
      hitTimer: 0,
      vel: new THREE.Vector3()
    };

    npcs.push(npc);
    return npc;
  }

  // Spawn initial pedestrians & Triad gangsters around Shue Yan Main Building, Braemar Hill & Choi Sai Woo
  const sidewalkSpots = [
    [-233, 339], [-249, 341], [-212, 336], [-186, 339],
    [-165, 348], [-275, 368], [-70, 488], [-45, 465],
    [-92, 578], [-162, 622], [10, 668], [38, 280],
    [98, 240], [188, 256], [-125, 250], [-285, 210]
  ];

  sidewalkSpots.forEach(([sx, sz], idx) => {
    const role = idx >= 6 && idx % 4 === 2 ? 'gang' : 'civilian';
    const npc = spawnNPC(role, sx, sz);
    resolveCollisions(npc.rig.root.position);
  });

  function spawnHitSpark(pos, color = 0xffd166) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 6, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    mesh.position.set(pos.x, pos.y + 1.2, pos.z);
    scene.add(mesh);
    hitEffects.push({ mesh, life: 0.25 });
  }

  function resolveCollisions(pos) {
    if (city.resolveCircleCollision) {
      city.resolveCircleCollision(pos, 0.45);
    } else {
      pos.x = THREE.MathUtils.clamp(pos.x, city.bounds.minX + 2, city.bounds.maxX - 2);
      pos.z = THREE.MathUtils.clamp(pos.z, city.bounds.minZ + 2, city.bounds.maxZ - 2);
    }
    if (city.getGroundHeight) {
      pos.y = city.getGroundHeight(pos.x, pos.z, pos.y);
    }
  }

  function playerAttack(playerPos, playerRotY, damage, knockbackPower) {
    const fwd = new THREE.Vector3(Math.sin(playerRotY), 0, Math.cos(playerRotY));
    let hits = 0;
    let cashEarned = 0;
    let wantedIncrease = 0;

    for (const npc of npcs) {
      if (npc.knockedOut) continue;
      const toNpc = new THREE.Vector3().subVectors(npc.rig.root.position, playerPos);
      toNpc.y = 0;
      const dist = toNpc.length();
      if (dist > 2.8) continue;

      const dir = toNpc.clone().normalize();
      const dot = fwd.dot(dir);
      if (dist > 1.1 && dot < 0.2) continue;

      // Hit!
      hits++;
      npc.hp -= damage;
      npc.hitTimer = 0.22;
      npc.vel.addScaledVector(dir.lengthSq() > 0 ? dir : fwd, knockbackPower);
      spawnHitSpark(npc.rig.root.position, 0xff2a85);

      if (npc.role === 'civilian') {
        npc.fleeing = true;
        wantedIncrease = Math.max(wantedIncrease, 1);
      } else {
        npc.hostile = true;
        if (npc.role === 'police') wantedIncrease = Math.max(wantedIncrease, 1);
      }

      if (npc.hp <= 0) {
        npc.hp = 0;
        npc.knockedOut = true;
        npc.respawnTimer = 14;
        npc.hpBg.visible = false;
        const reward = npc.role === 'gang' ? 350 : npc.role === 'police' ? 500 : 150;
        cashEarned += reward;
        onFeed(`Knocked out ${npc.role.toUpperCase()} (+HK$ ${reward})`);
      }
    }

    return { hits, cashEarned, wantedIncrease };
  }

  function ensurePoliceCount(wantedLevel, playerPos) {
    const activePolice = npcs.filter((n) => n.role === 'police' && !n.knockedOut).length;
    const desired = Math.min(4, wantedLevel);
    if (activePolice < desired) {
      const angle = Math.random() * Math.PI * 2;
      const sx = THREE.MathUtils.clamp(playerPos.x + Math.cos(angle) * 32, city.bounds.minX + 6, city.bounds.maxX - 6);
      const sz = THREE.MathUtils.clamp(playerPos.z + Math.sin(angle) * 32, city.bounds.minZ + 6, city.bounds.maxZ - 6);
      const cop = spawnNPC('police', sx, sz);
      resolveCollisions(cop.rig.root.position);
      cop.hostile = true;
      onFeed('HK Police dispatched!');
    }
  }

  function update(dt, playerPos, playerVehicle, wantedLevel, camera, onPlayerDamaged, onVehicleHitNpc) {
    if (wantedLevel > 0) {
      ensurePoliceCount(wantedLevel, playerPos);
    }

    // Update hit sparks
    for (let i = hitEffects.length - 1; i >= 0; i--) {
      const fx = hitEffects[i];
      fx.life -= dt;
      fx.mesh.scale.addScalar(dt * 4);
      fx.mesh.material.opacity = Math.max(0, fx.life * 3.5);
      if (fx.life <= 0) {
        scene.remove(fx.mesh);
        hitEffects.splice(i, 1);
      }
    }

    for (const npc of npcs) {
      const pos = npc.rig.root.position;

      if (npc.knockedOut) {
        npc.respawnTimer -= dt;
        npc.rig.animate(dt, { knockedOut: true });
        if (npc.respawnTimer <= 0) {
          // Respawn away from player
          if (npc.role === 'police' && wantedLevel === 0) {
            scene.remove(npc.rig.root);
            npc.removeMe = true;
            continue;
          }
          npc.knockedOut = false;
          npc.hp = npc.maxHp;
          npc.fleeing = false;
          npc.hostile = npc.role === 'gang' || (npc.role === 'police' && wantedLevel > 0);
          const spot = sidewalkSpots[(Math.random() * sidewalkSpots.length) | 0];
          pos.set(
            spot[0] + (Math.random() - 0.5) * 16,
            0,
            spot[1] + (Math.random() - 0.5) * 16
          );
          resolveCollisions(pos);
        }
        continue;
      }

      // Apply knockback velocity
      if (npc.vel.lengthSq() > 0.01) {
        pos.addScaledVector(npc.vel, dt);
        npc.vel.multiplyScalar(Math.pow(0.02, dt));
      }

      // Check vehicle collision against NPC
      if (playerVehicle && Math.abs(playerVehicle.speed) > 7) {
        const dCar = pos.distanceTo(playerVehicle.mesh.position);
        if (dCar < 2.5) {
          npc.hp = 0;
          npc.knockedOut = true;
          npc.respawnTimer = 14;
          npc.hpBg.visible = false;
          spawnHitSpark(pos, 0xff2a85);
          onVehicleHitNpc(npc);
          continue;
        }
      }

      // AI Movement & Combat
      const toPlayer = new THREE.Vector3().subVectors(playerPos, pos);
      toPlayer.y = 0;
      const distToPlayer = toPlayer.length();

      let moveSpeed = 0;
      let sprinting = false;

      if (npc.role === 'police' && wantedLevel === 0) {
        npc.hostile = false;
      }

      if (npc.fleeing && distToPlayer < 26) {
        const away = toPlayer.clone().normalize().negate();
        pos.addScaledVector(away, 5.8 * dt);
        npc.rig.root.rotation.y = lerpYaw(npc.rig.root.rotation.y, Math.atan2(away.x, away.z), 10, dt);
        moveSpeed = 5.8;
        sprinting = true;
      } else if (npc.hostile && (distToPlayer < 12 || npc.hp < npc.maxHp || wantedLevel > 0) && distToPlayer < 32 && !playerVehicle) {
        if (distToPlayer > 1.75) {
          const dir = toPlayer.clone().normalize();
          const chaseSpeed = npc.role === 'police' ? 5.6 : 4.8;
          pos.addScaledVector(dir, chaseSpeed * dt);
          npc.rig.root.rotation.y = lerpYaw(npc.rig.root.rotation.y, Math.atan2(dir.x, dir.z), 10, dt);
          moveSpeed = chaseSpeed;
          sprinting = npc.role === 'police';
        } else {
          npc.rig.root.rotation.y = lerpYaw(npc.rig.root.rotation.y, Math.atan2(toPlayer.x, toPlayer.z), 12, dt);
          if (npc.attackCooldown <= 0) {
            npc.attackCooldown = 1.05;
            npc.attackTimer = 0.28;
            npc.attackType = Math.random() > 0.5 ? 'punchL' : 'punchR';
            onPlayerDamaged(npc.role === 'police' ? 12 : 9);
            spawnHitSpark(playerPos, 0xff4d6d);
          }
        }
      } else {
        // Casual sidewalk wander
        npc.wanderTimer -= dt;
        if (npc.wanderTimer <= 0) {
          npc.wanderTimer = 2.5 + Math.random() * 4;
          npc.wanderAngle += (Math.random() - 0.5) * 2.2;
        }
        const dirX = Math.sin(npc.wanderAngle);
        const dirZ = Math.cos(npc.wanderAngle);
        pos.x += dirX * 2.1 * dt;
        pos.z += dirZ * 2.1 * dt;
        npc.rig.root.rotation.y = lerpYaw(npc.rig.root.rotation.y, npc.wanderAngle, 7, dt);
        moveSpeed = 2.1;
      }

      resolveCollisions(pos);

      // Update timers & floating HP bar
      npc.attackCooldown = Math.max(0, npc.attackCooldown - dt);
      npc.attackTimer = Math.max(0, npc.attackTimer - dt);
      npc.hitTimer = Math.max(0, npc.hitTimer - dt);

      if (npc.hp < npc.maxHp) {
        npc.hpBg.visible = true;
        npc.hpBg.lookAt(camera.position);
        const ratio = Math.max(0.01, npc.hp / npc.maxHp);
        npc.hpFill.scale.x = ratio;
        npc.hpFill.position.x = -0.43 * (1 - ratio);
      }

      npc.rig.animate(dt, {
        speed: moveSpeed,
        sprinting,
        attackType: npc.attackType,
        attackTimer: npc.attackTimer,
        hitTimer: npc.hitTimer,
        knockedOut: false,
        driving: false
      });
    }

    // Clean up dismissed police
    for (let i = npcs.length - 1; i >= 0; i--) {
      if (npcs[i].removeMe) npcs.splice(i, 1);
    }
  }

  return { npcs, playerAttack, update };
}
