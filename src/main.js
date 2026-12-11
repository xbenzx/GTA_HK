import * as THREE from 'three';
import { buildHongKongCity } from './city.js';
import {
  OUTFIT_TOPS,
  OUTFIT_BOTTOMS,
  OUTFIT_COLORS,
  ACCESSORIES,
  createCharacterRig
} from './character.js';
import { createVehicleManager } from './vehicles.js';
import { createNPCManager } from './npcs.js';
import { createMinimap } from './minimap.js';

// --- Scene & Renderer Setup ---
const container = document.getElementById('game-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdbe4f0);
scene.fog = new THREE.FogExp2(0xdbe4f0, 0.0014);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.2, 950);

// Sky Dome (Clean Architectural Daylight Sky)
function createSkyDome() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#b5c9e8');
  grad.addColorStop(0.38, '#d4e0f0');
  grad.addColorStop(0.55, '#eaf0f8');
  grad.addColorStop(1.0, '#cfd8e6');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  const skyTex = new THREE.CanvasTexture(canvas);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const skyGeo = new THREE.SphereGeometry(520, 32, 24);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    side: THREE.BackSide,
    fog: false
  });
  return new THREE.Mesh(skyGeo, skyMat);
}
scene.add(createSkyDome());

// Subtle Sun Disc
const sunDisc = new THREE.Mesh(
  new THREE.SphereGeometry(16, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })
);
sunDisc.position.set(210, 165, -240);
scene.add(sunDisc);

// Crisp Architectural Daylight Lighting
const ambientLight = new THREE.AmbientLight(0xf1f5f9, 0.85);
scene.add(ambientLight);

const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0xcbd5e1, 1.35);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff9f0, 1.85);
sunLight.position.set(110, 150, 80);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 360;
const d = 140;
sunLight.shadow.camera.left = -d;
sunLight.shadow.camera.right = d;
sunLight.shadow.camera.top = d;
sunLight.shadow.camera.bottom = -d;
scene.add(sunLight);

// --- HUD Elements ---
const creatorOverlay = document.getElementById('creator-overlay');
const hud = document.getElementById('hud');
const wastedOverlay = document.getElementById('wasted-overlay');
const hudDistrict = document.getElementById('hud-district');
const hudCash = document.getElementById('hud-cash');
const hudHealthFill = document.getElementById('hud-health-fill');
const hudWanted = document.getElementById('hud-wanted');
const hudVehicle = document.getElementById('hud-vehicle');
const hudVehicleName = document.getElementById('hud-vehicle-name');
const hudSpeed = document.getElementById('hud-speed');
const hudPrompt = document.getElementById('hud-prompt');
const hudFeed = document.getElementById('hud-feed');

function pushFeed(text) {
  if (!hudFeed) return;
  const item = document.createElement('div');
  item.className = 'feed-item';
  item.textContent = text;
  hudFeed.prepend(item);
  while (hudFeed.children.length > 4) {
    hudFeed.lastElementChild.remove();
  }
  setTimeout(() => item.remove(), 4200);
}

// --- Build World, Vehicles, NPCs, Minimap ---
const city = buildHongKongCity(scene, pushFeed);
const vehicleMgr = createVehicleManager(scene, city);
const minimap = createMinimap(document.getElementById('minimap-canvas'), city);

const npcMgr = createNPCManager(scene, city, pushFeed);

// --- Web Audio Synth for Horn & Punch ---
let audioCtx = null;
function playBeep(freq, dur, type = 'sine', gainVal = 0.08) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch {
    // Ignore audio errors if blocked
  }
}

// --- Player State & Character Customization ---
const playerConfig = {
  gender: 'male',
  top: 'bomber',
  bottom: 'cargo',
  color: OUTFIT_COLORS[0].hex,
  accessory: 'none'
};

const playerState = {
  mode: 'creator', // 'creator' | 'playing' | 'wasted'
  pos: new THREE.Vector3(0, 0, -35),
  rotY: Math.PI,
  hp: 100,
  maxHp: 100,
  cash: 1500,
  wanted: 0,
  wantedDecayTimer: 0,
  vehicle: null,
  attackTimer: 0,
  attackCooldown: 0,
  attackType: 'punchR',
  comboToggle: false,
  hitTimer: 0,
  camYaw: Math.PI,
  camPitch: 0.28,
  previewRotY: 0.35
};

// --- Dedicated Crisp 3D Character Preview Canvas ---
const previewCanvas = document.getElementById('preview-canvas');
const previewRenderer = new THREE.WebGLRenderer({ canvas: previewCanvas, antialias: true, alpha: true });
previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
previewRenderer.toneMappingExposure = 1.35;

const previewScene = new THREE.Scene();
const previewCamera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
previewCamera.position.set(0, 1.05, 2.85);
previewCamera.lookAt(0, 0.92, 0);

previewScene.add(new THREE.AmbientLight(0xffffff, 0.9));
const prevKeyLight = new THREE.DirectionalLight(0xffe8cc, 2.0);
prevKeyLight.position.set(2.5, 4, 3);
previewScene.add(prevKeyLight);
const prevRimLight = new THREE.DirectionalLight(0x00f0ff, 1.1);
prevRimLight.position.set(-2.5, 2, -2);
previewScene.add(prevRimLight);

let playerRig = null;
let previewRig = null;
function rebuildPlayerRig() {
  const savedPos = playerRig ? playerRig.root.position.clone() : playerState.pos.clone();
  const savedRot = playerRig ? playerRig.root.rotation.y : playerState.rotY;
  if (playerRig) scene.remove(playerRig.root);
  playerRig = createCharacterRig(playerConfig);
  playerRig.root.position.copy(savedPos);
  playerRig.root.rotation.y = savedRot;
  scene.add(playerRig.root);

  if (previewRig) previewScene.remove(previewRig.root);
  previewRig = createCharacterRig(playerConfig);
  previewRig.root.position.set(0, 0, 0);
  previewRig.root.rotation.y = playerState.previewRotY;
  previewScene.add(previewRig.root);
}
rebuildPlayerRig();

// --- Populate Character Creator UI ---
function renderCreatorOptions() {
  const topContainer = document.getElementById('top-options');
  topContainer.innerHTML = '';
  for (const t of OUTFIT_TOPS) {
    const btn = document.createElement('button');
    btn.className = `pill-btn ${playerConfig.top === t.id ? 'active' : ''}`;
    btn.textContent = t.name;
    btn.onclick = () => {
      playerConfig.top = t.id;
      renderCreatorOptions();
      rebuildPlayerRig();
    };
    topContainer.appendChild(btn);
  }

  const botContainer = document.getElementById('bottom-options');
  botContainer.innerHTML = '';
  for (const b of OUTFIT_BOTTOMS) {
    const btn = document.createElement('button');
    btn.className = `pill-btn ${playerConfig.bottom === b.id ? 'active' : ''}`;
    btn.textContent = b.name;
    btn.onclick = () => {
      playerConfig.bottom = b.id;
      renderCreatorOptions();
      rebuildPlayerRig();
    };
    botContainer.appendChild(btn);
  }

  const colContainer = document.getElementById('color-options');
  colContainer.innerHTML = '';
  for (const c of OUTFIT_COLORS) {
    const sw = document.createElement('button');
    sw.className = `color-swatch ${playerConfig.color === c.hex ? 'active' : ''}`;
    sw.style.background = c.css;
    sw.onclick = () => {
      playerConfig.color = c.hex;
      renderCreatorOptions();
      rebuildPlayerRig();
    };
    colContainer.appendChild(sw);
  }

  const accContainer = document.getElementById('acc-options');
  accContainer.innerHTML = '';
  for (const a of ACCESSORIES) {
    const btn = document.createElement('button');
    btn.className = `pill-btn ${playerConfig.accessory === a.id ? 'active' : ''}`;
    btn.textContent = a.name;
    btn.onclick = () => {
      playerConfig.accessory = a.id;
      renderCreatorOptions();
      rebuildPlayerRig();
    };
    accContainer.appendChild(btn);
  }
}
renderCreatorOptions();

document.getElementById('btn-gender-male').onclick = () => {
  playerConfig.gender = 'male';
  document.getElementById('btn-gender-male').classList.add('active');
  document.getElementById('btn-gender-female').classList.remove('active');
  rebuildPlayerRig();
};

document.getElementById('btn-gender-female').onclick = () => {
  playerConfig.gender = 'female';
  document.getElementById('btn-gender-female').classList.add('active');
  document.getElementById('btn-gender-male').classList.remove('active');
  rebuildPlayerRig();
};

function openWardrobe() {
  if (playerState.vehicle) toggleVehicle();
  playerState.mode = 'creator';
  creatorOverlay.classList.remove('hidden');
  hud.classList.add('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}

function enterGame() {
  playerState.mode = 'playing';
  creatorOverlay.classList.add('hidden');
  hud.classList.remove('hidden');
  playerRig.root.visible = true;
  playerRig.root.position.copy(playerState.pos);
  playerRig.root.rotation.y = playerState.rotY;
  pushFeed('Welcome to North Point & Braemar Hill (北角寶馬山)!');
}

document.getElementById('btn-start-game').onclick = enterGame;
document.getElementById('btn-wardrobe').onclick = openWardrobe;

// --- Phone Menu, UI Theme Switcher, Car Spawner & Sky Presets ---
const phoneMenu = document.getElementById('phone-menu');
const hudCompass = document.getElementById('hud-compass');

function togglePhone() {
  if (playerState.mode !== 'playing') return;
  phoneMenu.classList.toggle('hidden');
}

document.getElementById('btn-phone').onclick = togglePhone;
document.getElementById('btn-close-phone').onclick = () => phoneMenu.classList.add('hidden');
document.getElementById('btn-phone-wardrobe').onclick = () => {
  phoneMenu.classList.add('hidden');
  openWardrobe();
};

document.querySelectorAll('[data-theme]').forEach((btn) => {
  btn.onclick = () => {
    const theme = btn.dataset.theme;
    document.body.dataset.theme = theme;
    document.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('active', b === btn));
    pushFeed(`UI Theme applied: ${btn.textContent}`);
  };
});

document.querySelectorAll('[data-spawn]').forEach((btn) => {
  btn.onclick = () => {
    const type = btn.dataset.spawn;
    const spawnPos = new THREE.Vector3(
      playerState.pos.x + Math.sin(playerState.rotY + 0.5) * 5.5,
      0,
      playerState.pos.z + Math.cos(playerState.rotY + 0.5) * 5.5
    );
    const car = vehicleMgr.spawnVehicle(type, spawnPos.x, spawnPos.z, playerState.rotY, false);
    pushFeed(`Delivered ${car.spec.name} nearby!`);
    phoneMenu.classList.add('hidden');
  };
});

function setSkyPreset(preset) {
  if (preset === 'noon') {
    scene.background.setHex(0x6fb7ff);
    scene.fog.color.setHex(0x8ec5fc);
    scene.fog.density = 0.0016;
    ambientLight.intensity = 0.9;
    hemiLight.intensity = 2.0;
    sunLight.color.setHex(0xffffff);
    sunLight.intensity = 2.8;
    renderer.toneMappingExposure = 1.55;
  } else if (preset === 'night') {
    scene.background.setHex(0x0b1024);
    scene.fog.color.setHex(0x131936);
    scene.fog.density = 0.0032;
    ambientLight.intensity = 0.45;
    hemiLight.intensity = 1.05;
    sunLight.color.setHex(0x7cc6fe);
    sunLight.intensity = 1.2;
    renderer.toneMappingExposure = 1.25;
  } else {
    scene.background.setHex(0x5a7bbd);
    scene.fog.color.setHex(0x6f84b8);
    scene.fog.density = 0.0022;
    ambientLight.intensity = 0.65;
    hemiLight.intensity = 1.65;
    sunLight.color.setHex(0xffe4bd);
    sunLight.intensity = 2.4;
    renderer.toneMappingExposure = 1.45;
  }
}

document.querySelectorAll('[data-sky]').forEach((btn) => {
  btn.onclick = () => {
    setSkyPreset(btn.dataset.sky);
    pushFeed(`Sky set to ${btn.textContent.trim()}`);
  };
});

document.getElementById('btn-respawn').onclick = () => {
  playerState.hp = playerState.maxHp;
  playerState.wanted = 0;
  playerState.vehicle = null;
  playerState.pos.set(0, 0, -35);
  playerRig.root.visible = true;
  playerRig.root.position.copy(playerState.pos);
  wastedOverlay.classList.add('hidden');
  playerState.mode = 'playing';
  updateHUD();
  pushFeed('Respawned at Queen\'s Road Central.');
};

// --- Input Handling ---
const keys = {};
let isDraggingPreview = false;
let lastMouseX = 0;

window.addEventListener('keydown', (e) => {
  const code = e.code;
  keys[code] = true;

  if (playerState.mode !== 'playing') return;

  if (code === 'KeyF' || code === 'KeyE') {
    toggleVehicle();
  } else if (code === 'KeyC') {
    openWardrobe();
  } else if (code === 'KeyP') {
    togglePhone();
  } else if (code === 'KeyJ') {
    triggerMelee('punch');
  } else if (code === 'KeyK') {
    triggerMelee('kick');
  } else if (code === 'KeyH' && playerState.vehicle) {
    playBeep(380, 0.18, 'sawtooth', 0.1);
    setTimeout(() => playBeep(440, 0.22, 'sawtooth', 0.1), 100);
  }
});

window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

renderer.domElement.addEventListener('mousedown', (e) => {
  if (playerState.mode !== 'playing') return;
  if (e.button === 0) triggerMelee('punch');
  else if (e.button === 2) triggerMelee('kick');
});

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('mousedown', (e) => {
  if (playerState.mode === 'creator') {
    isDraggingPreview = true;
    lastMouseX = e.clientX;
  }
});

window.addEventListener('mouseup', () => {
  isDraggingPreview = false;
});

window.addEventListener('mousemove', (e) => {
  if (playerState.mode === 'creator' && isDraggingPreview) {
    const dx = e.clientX - lastMouseX;
    lastMouseX = e.clientX;
    playerState.previewRotY += dx * 0.012;
  } else if (playerState.mode === 'playing' && (e.buttons === 1 || document.pointerLockElement === renderer.domElement)) {
    playerState.camYaw -= e.movementX * 0.004;
    playerState.camPitch = THREE.MathUtils.clamp(playerState.camPitch + e.movementY * 0.003, 0.08, 0.75);
  }
});

function toggleVehicle() {
  if (playerState.vehicle) {
    // Exit vehicle onto driver side
    const v = playerState.vehicle;
    const exitOffset = new THREE.Vector3(
      Math.cos(v.mesh.rotation.y) * 2.4,
      0,
      -Math.sin(v.mesh.rotation.y) * 2.4
    );
    playerState.pos.copy(v.mesh.position).add(exitOffset);
    playerState.pos.y = 0;
    playerRig.root.position.copy(playerState.pos);
    playerRig.root.visible = true;
    v.occupiedByPlayer = false;
    playerState.vehicle = null;
    pushFeed(`Exited ${v.spec.name}`);
  } else {
    const nearest = vehicleMgr.findNearestVehicle(playerState.pos, 5.2);
    if (nearest) {
      if (nearest.isTraffic && nearest.hasDriver) {
        nearest.hasDriver = false;
        nearest.isTraffic = false;
        addWanted(1);
        pushFeed(`Hijacked ${nearest.spec.name}!`);
      } else {
        pushFeed(`Entered ${nearest.spec.name}`);
      }
      nearest.occupiedByPlayer = true;
      playerState.vehicle = nearest;
      playerRig.root.visible = false;
      playerState.camYaw = nearest.mesh.rotation.y + Math.PI;
    }
  }
}

function triggerMelee(kind) {
  if (playerState.vehicle || playerState.attackCooldown > 0) return;
  playerState.attackCooldown = kind === 'kick' ? 0.42 : 0.28;
  playerState.attackTimer = 0.28;

  if (kind === 'kick') {
    playerState.attackType = 'kick';
  } else {
    playerState.comboToggle = !playerState.comboToggle;
    playerState.attackType = playerState.comboToggle ? 'punchL' : 'punchR';
  }

  playBeep(kind === 'kick' ? 110 : 150, 0.08, 'triangle', 0.1);

  const dmg = kind === 'kick' ? 45 : 26;
  const kb = kind === 'kick' ? 11 : 6;
  const res = npcMgr.playerAttack(playerState.pos, playerState.rotY, dmg, kb);

  if (res.hits > 0) {
    playBeep(90, 0.1, 'square', 0.12);
    playerState.cash += res.cashEarned;
    if (res.wantedIncrease > 0) addWanted(res.wantedIncrease);
  }
}

function addWanted(amount) {
  playerState.wanted = Math.min(5, playerState.wanted + amount);
  playerState.wantedDecayTimer = 18;
}

function resolvePlayerBuildings(pos) {
  const r = 0.5;
  for (const b of city.colliders) {
    if (pos.x + r > b.minX && pos.x - r < b.maxX && pos.z + r > b.minZ && pos.z - r < b.maxZ) {
      const dxL = Math.abs(pos.x + r - b.minX);
      const dxR = Math.abs(b.maxX - (pos.x - r));
      const dzT = Math.abs(pos.z + r - b.minZ);
      const dzB = Math.abs(b.maxZ - (pos.z - r));
      const m = Math.min(dxL, dxR, dzT, dzB);
      if (m === dxL) pos.x = b.minX - r;
      else if (m === dxR) pos.x = b.maxX + r;
      else if (m === dzT) pos.z = b.minZ - r;
      else pos.z = b.maxZ + r;
    }
  }
  pos.x = THREE.MathUtils.clamp(pos.x, city.bounds.minX + 2, city.bounds.maxX - 2);
  pos.z = THREE.MathUtils.clamp(pos.z, city.bounds.minZ + 2, city.bounds.maxZ - 2);
}

function updateHUD() {
  hudCash.textContent = `HK$ ${playerState.cash.toLocaleString()}`;
  hudHealthFill.style.width = `${Math.max(0, (playerState.hp / playerState.maxHp) * 100)}%`;

  const stars = hudWanted.querySelectorAll('.star');
  stars.forEach((el, idx) => {
    el.classList.toggle('active', idx < playerState.wanted);
  });

  // District badge based on player coordinates (North Point & Braemar Hill)
  const px = playerState.pos.x;
  const pz = playerState.pos.z;
  if (pz < -112) hudDistrict.textContent = 'NORTH POINT PIER • 北角碼頭';
  else if (pz > 40 && px > 10) hudDistrict.textContent = 'CHOI SAI WOO • 賽西湖公園';
  else if (pz > 40) hudDistrict.textContent = 'BRAEMAR HILL • 寶馬山';
  else if (px < -20) hudDistrict.textContent = 'CHUN YEUNG ST • 春秧街';
  else hudDistrict.textContent = 'KING\'S ROAD • 北角英皇道';

  // Compass heading for Tactical Pro theme
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const deg = (((-playerState.rotY + Math.PI) * 180) / Math.PI % 360 + 360) % 360;
  hudCompass.textContent = `${dirs[Math.round(deg / 45) % 8]} • ${Math.round(deg)}°`;

  if (playerState.vehicle) {
    hudVehicle.classList.remove('hidden');
    hudVehicleName.textContent = playerState.vehicle.spec.name;
    hudSpeed.textContent = Math.round(Math.abs(playerState.vehicle.speed) * 3.2);
    hudPrompt.classList.add('hidden');
  } else {
    hudVehicle.classList.add('hidden');
    const nearCar = vehicleMgr.findNearestVehicle(playerState.pos, 5.2);
    if (nearCar) {
      hudPrompt.textContent = `Press [F] to Drive ${nearCar.spec.name}`;
      hudPrompt.classList.remove('hidden');
    } else {
      hudPrompt.classList.add('hidden');
    }
  }
}

// --- Main Loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  const elapsed = clock.elapsedTime;

  city.update(dt, elapsed);

  if (playerState.mode === 'creator') {
    // Keep background city visible behind glass panel without duplicate blurry character
    playerRig.root.visible = false;
    const baseH = city.getGroundHeight(playerState.pos.x, playerState.pos.z, 0);
    camera.position.set(playerState.pos.x - 25, baseH + 38, playerState.pos.z + 55);
    camera.lookAt(playerState.pos.x + 8, baseH + 10, playerState.pos.z - 20);
    renderer.render(scene, camera);

    // Render crisp 3D character preview inside the creator preview box
    const pw = previewCanvas.clientWidth || 320;
    const ph = previewCanvas.clientHeight || 320;
    if (previewCanvas.width !== pw || previewCanvas.height !== ph) {
      previewRenderer.setSize(pw, ph, false);
      previewCamera.aspect = pw / ph;
      previewCamera.updateProjectionMatrix();
    }
    if (previewRig) {
      previewRig.root.rotation.y = playerState.previewRotY;
      previewRig.animate(dt, { speed: 0 });
    }
    previewRenderer.render(previewScene, previewCamera);
    return;
  }

  if (playerState.mode === 'playing') {
    // Wanted star decay
    if (playerState.wanted > 0) {
      playerState.wantedDecayTimer -= dt;
      if (playerState.wantedDecayTimer <= 0) {
        playerState.wanted--;
        playerState.wantedDecayTimer = 16;
      }
    }

    const input = {
      forward: keys['KeyW'] || keys['ArrowUp'],
      backward: keys['KeyS'] || keys['ArrowDown'],
      left: keys['KeyA'] || keys['ArrowLeft'],
      right: keys['KeyD'] || keys['ArrowRight'],
      sprint: keys['ShiftLeft'] || keys['ShiftRight'],
      handbrake: keys['Space']
    };

    // Update vehicles
    vehicleMgr.update(dt, playerState.vehicle, input);

    if (playerState.vehicle) {
      playerState.pos.copy(playerState.vehicle.mesh.position);
      playerState.rotY = playerState.vehicle.mesh.rotation.y;

      // Smoothly align camera behind car
      const targetYaw = playerState.vehicle.mesh.rotation.y + Math.PI;
      let diff = targetYaw - playerState.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerState.camYaw += diff * Math.min(1, dt * 3.2);
    } else {
      // On-foot movement relative to camera yaw
      const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const moveZ = (input.backward ? 1 : 0) - (input.forward ? 1 : 0);

      let speed = 0;
      if (moveX !== 0 || moveZ !== 0) {
        const moveAngle = Math.atan2(moveX, moveZ) + playerState.camYaw;
        const moveSpeed = input.sprint ? 10.5 : 6.2;
        speed = moveSpeed;
        playerState.pos.x += Math.sin(moveAngle) * moveSpeed * dt;
        playerState.pos.z += Math.cos(moveAngle) * moveSpeed * dt;
        playerState.rotY = moveAngle;
        resolvePlayerBuildings(playerState.pos);
      }

      playerState.attackCooldown = Math.max(0, playerState.attackCooldown - dt);
      playerState.attackTimer = Math.max(0, playerState.attackTimer - dt);
      playerState.hitTimer = Math.max(0, playerState.hitTimer - dt);
      playerState.pos.y = city.getGroundHeight(playerState.pos.x, playerState.pos.z, playerState.pos.y);

      playerRig.root.position.copy(playerState.pos);
      playerRig.root.rotation.y = playerState.rotY;
      playerRig.animate(dt, {
        speed,
        sprinting: input.sprint,
        attackType: playerState.attackType,
        attackTimer: playerState.attackTimer,
        hitTimer: playerState.hitTimer,
        knockedOut: false,
        driving: false
      });
    }

    // Update NPCs
    npcMgr.update(
      dt,
      playerState.pos,
      playerState.vehicle,
      playerState.wanted,
      camera,
      (dmg) => {
        playerState.hp -= dmg;
        playerState.hitTimer = 0.2;
        if (playerState.hp <= 0) {
          playerState.hp = 0;
          playerState.mode = 'wasted';
          wastedOverlay.classList.remove('hidden');
        }
      },
      (npc) => {
        addWanted(1);
        playerState.cash += 100;
        pushFeed(`Ran down ${npc.role.toUpperCase()}! Wanted level up!`);
      }
    );

    // Chase Camera (keep above 3D terrain so it never clips into hillside slopes)
    const camDist = playerState.vehicle ? 10.5 + Math.abs(playerState.vehicle.speed) * 0.08 : 6.2;
    const camHeight = playerState.vehicle ? 4.2 : 2.6;
    const desiredCamPos = new THREE.Vector3(
      playerState.pos.x + Math.sin(playerState.camYaw) * camDist,
      playerState.pos.y + camHeight + Math.sin(playerState.camPitch) * 2.5,
      playerState.pos.z + Math.cos(playerState.camYaw) * camDist
    );
    const camGroundY = city.getGroundHeight(desiredCamPos.x, desiredCamPos.z, playerState.pos.y);
    desiredCamPos.y = Math.max(desiredCamPos.y, camGroundY + 2.0);
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 8));
    camera.position.y = Math.max(camera.position.y, city.getGroundHeight(camera.position.x, camera.position.z, playerState.pos.y) + 1.6);
    camera.lookAt(playerState.pos.x, playerState.pos.y + 1.4, playerState.pos.z);

    updateHUD();
    minimap.render(playerState.pos, playerState.rotY, vehicleMgr.vehicles, npcMgr.npcs);
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
