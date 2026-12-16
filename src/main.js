import * as THREE from 'three';
import { buildHongKongCity } from './city.js';
import {
  OUTFIT_TOPS,
  OUTFIT_BOTTOMS,
  OUTFIT_COLORS,
  ACCESSORIES,
  MODEL_STYLES,
  createCharacterRig
} from './character.js';
import { createVehicleManager } from './vehicles.js';
import { createNPCManager } from './npcs.js';
import { createMinimap } from './minimap.js';
import { createAtmosphere } from './atmosphere.js';

// --- Scene & Renderer Setup ---
const container = document.getElementById('game-container');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.35, 1400);

// Physically-Based Sky, PMREM Environment IBL & Texel-Snapped Shadows
const atmosphere = createAtmosphere(renderer, scene, camera);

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
const hudFps = document.getElementById('hud-fps');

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
const city = await buildHongKongCity(scene, pushFeed);
atmosphere.state.onChange = (st) => {
  city.applyLighting(st);
};
city.applyLighting(atmosphere.state);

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
  modelStyle: 'custom',
  top: 'bomber',
  bottom: 'cargo',
  color: OUTFIT_COLORS[0].hex,
  accessory: 'none'
};

const heroPlaza = city.mainBuildingPlaza || { x: -240.7, z: 343.0, rotY: Math.PI + 0.19 };
const playerState = {
  mode: 'creator', // 'creator' | 'playing' | 'wasted'
  pos: new THREE.Vector3(heroPlaza.x, city.getGroundHeight(heroPlaza.x, heroPlaza.z), heroPlaza.z),
  rotY: heroPlaza.rotY,
  hp: 100,
  maxHp: 100,
  cash: 1500,
  wanted: 0,
  wantedDecayTimer: 0,
  vehicle: null,
  moveSpeed: 0,
  attackTimer: 0,
  attackCooldown: 0,
  attackType: 'punchR',
  comboToggle: false,
  hitTimer: 0,
  camYaw: Math.PI * 1.43,
  camPitch: 0.06,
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
  const styleContainer = document.getElementById('style-options');
  if (styleContainer) {
    styleContainer.innerHTML = '';
    for (const s of MODEL_STYLES) {
      const btn = document.createElement('button');
      btn.className = `pill-btn ${playerConfig.modelStyle === s.id ? 'active' : ''}`;
      btn.textContent = s.name;
      btn.onclick = () => {
        playerConfig.modelStyle = s.id;
        renderCreatorOptions();
        rebuildPlayerRig();
      };
      styleContainer.appendChild(btn);
    }
  }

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
  city.resolveCircleCollision(playerState.pos, 0.5);
  playerState.pos.y = city.getGroundHeight(playerState.pos.x, playerState.pos.z);
  renderer.shadowMap.needsUpdate = true;
  playerRig.root.visible = true;
  playerRig.root.position.copy(playerState.pos);
  playerRig.root.rotation.y = playerState.rotY;
  playerState.camYaw = playerState.rotY + Math.PI;
  playerState.camPitch = 0.0;
  camera.position.set(
    playerState.pos.x + Math.sin(playerState.camYaw) * 7.8,
    playerState.pos.y + 1.9,
    playerState.pos.z + Math.cos(playerState.camYaw) * 7.8
  );
  camera.lookAt(playerState.pos.x, playerState.pos.y + 2.35, playerState.pos.z);
  updateHUD();
  atmosphere.update(playerState.pos);
  lastShadowPos.copy(playerState.pos);
  renderer.shadowMap.needsUpdate = true;
  pushFeed('Welcome to HK Shue Yan University & Braemar Hill (北角寶馬山樹仁大學)!');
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
  atmosphere.setPreset(preset);
  renderer.shadowMap.needsUpdate = true;
}

document.querySelectorAll('[data-sky]').forEach((btn) => {
  btn.onclick = () => {
    setSkyPreset(btn.dataset.sky);
    pushFeed(`Sky set to ${btn.textContent.trim()}`);
  };
});

const TELEPORTS = {
  shueyan: { x: heroPlaza.x, z: heroPlaza.z, rotY: heroPlaza.rotY, label: 'HK Shue Yan Main Building (香港樹仁大學教學行政大樓)' },
  peak: { x: 12, z: 666, label: 'Braemar Hill Scenic Peak Trail (寶馬山山徑)' },
  choisaiwoo: { x: 188, z: 256, label: 'Choi Sai Woo Park (賽西湖公園)' },
  cloudview: { x: 34, z: 282, label: 'Cloud View Rd & Braemar Hill (雲景道)' }
};

document.querySelectorAll('[data-tp]').forEach((btn) => {
  btn.onclick = () => {
    const dest = TELEPORTS[btn.dataset.tp];
    if (!dest) return;
    if (playerState.vehicle) toggleVehicle();
    playerState.pos.set(dest.x, city.getGroundHeight(dest.x, dest.z), dest.z);
    city.resolveCircleCollision(playerState.pos, 0.5);
    playerState.pos.y = city.getGroundHeight(playerState.pos.x, playerState.pos.z);
    if (dest.rotY !== undefined) {
      playerState.rotY = dest.rotY;
      playerState.camYaw = dest.rotY + Math.PI;
      playerState.camPitch = 0.0;
      camera.position.set(
        playerState.pos.x + Math.sin(playerState.camYaw) * 7.8,
        playerState.pos.y + 1.9,
        playerState.pos.z + Math.cos(playerState.camYaw) * 7.8
      );
      camera.lookAt(playerState.pos.x, playerState.pos.y + 2.35, playerState.pos.z);
    }
    playerRig.root.position.copy(playerState.pos);
    playerRig.root.rotation.y = playerState.rotY;
    atmosphere.update(playerState.pos);
    lastShadowPos.copy(playerState.pos);
    renderer.shadowMap.needsUpdate = true;
    phoneMenu.classList.add('hidden');
    pushFeed(`Arrived at ${dest.label}`);
  };
});

document.getElementById('btn-respawn').onclick = () => {
  playerState.hp = playerState.maxHp;
  playerState.wanted = 0;
  playerState.vehicle = null;
  playerState.pos.set(heroPlaza.x, city.getGroundHeight(heroPlaza.x, heroPlaza.z), heroPlaza.z);
  city.resolveCircleCollision(playerState.pos, 0.5);
  playerState.pos.y = city.getGroundHeight(playerState.pos.x, playerState.pos.z);
  playerState.rotY = heroPlaza.rotY;
  playerState.camYaw = playerState.rotY + Math.PI;
  playerRig.root.visible = true;
  playerRig.root.position.copy(playerState.pos);
  playerRig.root.rotation.y = playerState.rotY;
  atmosphere.update(playerState.pos);
  lastShadowPos.copy(playerState.pos);
  renderer.shadowMap.needsUpdate = true;
  wastedOverlay.classList.add('hidden');
  playerState.mode = 'playing';
  updateHUD();
  pushFeed('Respawned outside HK Shue Yan Main Building.');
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
  playerState.attackCooldown = kind === 'kick' ? 0.48 : 0.36;
  playerState.attackTimer = kind === 'kick' ? 0.42 : 0.34;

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
  city.resolveCircleCollision(pos, 0.5);
}

function updateHUD() {
  hudCash.textContent = `HK$ ${playerState.cash.toLocaleString()}`;
  hudHealthFill.style.width = `${Math.max(0, (playerState.hp / playerState.maxHp) * 100)}%`;

  const stars = hudWanted.querySelectorAll('.star');
  stars.forEach((el, idx) => {
    el.classList.toggle('active', idx < playerState.wanted);
  });

  // Real Braemar Hill & Shue Yan GPS District Badges
  const px = playerState.pos.x;
  const pz = playerState.pos.z;
  if (pz < 155) hudDistrict.textContent = 'TIN HAU TEMPLE RD • 天后廟道';
  else if (pz >= 595) hudDistrict.textContent = 'BRAEMAR PEAK TRAIL • 寶馬山山徑';
  else if (px >= -335 && px <= -75 && pz >= 285 && pz <= 425) hudDistrict.textContent = 'SHUE YAN UNIV • 香港樹仁大學';
  else if (px < -310 && pz >= 380) hudDistrict.textContent = 'EVELYN TOWERS • 雲景台';
  else if (px >= 45 && pz >= 180) hudDistrict.textContent = 'CHOI SAI WOO • 賽西湖公園';
  else if (pz < 290 && px < 45) hudDistrict.textContent = 'CLOUD VIEW RD • 雲景道';
  else hudDistrict.textContent = 'BRAEMAR HILL • 寶馬山慧翠道';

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
let fpsFrames = 0;
let fpsLastTime = performance.now();

let frameIdx = 0;
const lastShadowPos = new THREE.Vector3(1e9, 1e9, 1e9);

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  if (document.hidden) return;
  const elapsed = clock.elapsedTime;
  frameIdx++;

  fpsFrames++;
  const now = performance.now();
  if (now - fpsLastTime >= 500) {
    const fps = Math.round((fpsFrames * 1000) / (now - fpsLastTime));
    if (hudFps) hudFps.textContent = `${fps} FPS`;
    fpsFrames = 0;
    fpsLastTime = now;
  }

  city.update(dt, elapsed);

  if (playerState.mode === 'creator') {
    // Keep cinematic city skyline visible behind glass panel
    playerRig.root.visible = false;
    const baseH = city.getGroundHeight(playerState.pos.x, playerState.pos.z, 0);
    camera.position.set(playerState.pos.x - 25, baseH + 38, playerState.pos.z + 55);
    camera.lookAt(playerState.pos.x + 8, baseH + 10, playerState.pos.z - 20);
    atmosphere.update(playerState.pos);
    renderer.render(scene, camera);

    // Render crisp 3D character preview inside the creator preview box
    const pw = previewCanvas.clientWidth || 320;
    const ph = previewCanvas.clientHeight || 320;
    if (previewCanvas.width !== pw || previewCanvas.height !== ph) {
      previewRenderer.setSize(pw, ph, false);
      previewCamera.aspect = pw / ph;
      previewCamera.updateProjectionMatrix();
    }
    if (scene.environment && previewScene.environment !== scene.environment) {
      previewScene.environment = scene.environment;
      previewScene.environmentIntensity = 0.85;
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
      // Smooth on-foot movement & turning relative to camera yaw
      const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const moveZ = (input.backward ? 1 : 0) - (input.forward ? 1 : 0);

      const hasMove = moveX !== 0 || moveZ !== 0;
      const targetSpeed = hasMove ? (input.sprint ? 10.5 : 6.2) : 0;
      playerState.moveSpeed = THREE.MathUtils.damp(playerState.moveSpeed, targetSpeed, hasMove ? 14 : 18, dt);

      if (hasMove) {
        const targetAngle = Math.atan2(moveX, moveZ) + playerState.camYaw;
        let angleDiff = targetAngle - playerState.rotY;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        playerState.rotY += angleDiff * Math.min(1, dt * 12);
      }

      if (playerState.moveSpeed > 0.15) {
        const stepAngle = hasMove ? Math.atan2(moveX, moveZ) + playerState.camYaw : playerState.rotY;
        playerState.pos.x += Math.sin(stepAngle) * playerState.moveSpeed * dt;
        playerState.pos.z += Math.cos(stepAngle) * playerState.moveSpeed * dt;
        resolvePlayerBuildings(playerState.pos);
      }

      playerState.attackCooldown = Math.max(0, playerState.attackCooldown - dt);
      playerState.attackTimer = Math.max(0, playerState.attackTimer - dt);
      playerState.hitTimer = Math.max(0, playerState.hitTimer - dt);
      playerState.pos.y = city.getGroundHeight(playerState.pos.x, playerState.pos.z, playerState.pos.y);

      playerRig.root.position.copy(playerState.pos);
      playerRig.root.rotation.y = playerState.rotY;
      playerRig.animate(dt, {
        speed: playerState.moveSpeed,
        sprinting: input.sprint && playerState.moveSpeed > 7.2,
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

    // Chase Camera
    const camDist = playerState.vehicle ? 10.2 + Math.abs(playerState.vehicle.speed) * 0.08 : 7.8;
    const camHeight = playerState.vehicle ? 3.8 : 1.9;
    const desiredCamPos = new THREE.Vector3(
      playerState.pos.x + Math.sin(playerState.camYaw) * camDist,
      playerState.pos.y + camHeight + Math.sin(playerState.camPitch) * 2.5,
      playerState.pos.z + Math.cos(playerState.camYaw) * camDist
    );
    const camGroundY = city.getGroundHeight(desiredCamPos.x, desiredCamPos.z, playerState.pos.y);
    desiredCamPos.y = Math.max(desiredCamPos.y, camGroundY + 1.55);
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 8));
    camera.position.y = Math.max(camera.position.y, city.getGroundHeight(camera.position.x, camera.position.z, playerState.pos.y) + 1.45);
    camera.lookAt(playerState.pos.x, playerState.pos.y + (playerState.vehicle ? 1.55 : 2.35), playerState.pos.z);

    if (frameIdx % 2 === 0) {
      updateHUD();
      minimap.render(playerState.pos, playerState.rotY, vehicleMgr.vehicles, npcMgr.npcs);
      atmosphere.update(playerState.pos);
    }
    if (frameIdx % 4 === 0 && lastShadowPos.distanceToSquared(playerState.pos) > 4.0) {
      renderer.shadowMap.needsUpdate = true;
      lastShadowPos.copy(playerState.pos);
    }
  }

  renderer.render(scene, camera);
}

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});

animate();
