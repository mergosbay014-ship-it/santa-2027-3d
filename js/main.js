/**
 * Santa 2027 — Main Game Engine
 * Wires: Renderer, HDRI Sky, Soft Shadows, EffectComposer (Bloom + MotionBlur + ColorGrade + OutputPass),
 * World, Entities, Surface-Aware Physics, Persistent Snow Footprints, Ice Sliding,
 * Gift Delivery + Bending Animation + 21/21 Counter + Cookies, Snowball Scoop/Throw/Shatter,
 * Breath Vapor, Chimney Smoke, Magic Dust, 3500 Snowflakes, 2027 Fireworks & Confetti Finale,
 * PC & Auto-Detected Mobile Controls, and Procedural Audio/Music.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { createWinterHDRISky, createGlowSpriteTexture, createSnowPBR } from './textures.js';
import { MotionBlurShader, ColorGradeShader } from './shaders.js';
import { SoundEngine } from './audio.js';
import { buildWorld, getTerrainHeight, isOnPondIce } from './world.js';
import { createEntities, buildFirstPersonHands } from './entities.js';
import { buildAttractions } from './attractions.js';

// === Device Detection (Mobile controls shown ONLY on touch devices!) ===
const isMobile = (
  window.matchMedia('(pointer: coarse)').matches &&
  ('ontouchstart' in window || navigator.maxTouchPoints > 0)
) || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

// === DOM References ===
const canvas = document.getElementById('game-canvas');
const loadBar = document.getElementById('load-bar');
const loadStatus = document.getElementById('load-status');
const loadingScreen = document.getElementById('loading-screen');
const startBtn = document.getElementById('start-btn');
const hud = document.getElementById('hud');
const giftCounterEl = document.getElementById('gift-counter');
const cookieCounterEl = document.getElementById('cookie-counter');
const cookiePill = document.getElementById('cookie-pill');
const heldBadge = document.getElementById('held-badge');
const sleighLeftEl = document.getElementById('sleigh-left');
const camBtn = document.getElementById('cam-btn');
const camLabel = document.getElementById('cam-label');
const qualBtn = document.getElementById('qual-btn');
const qualLabel = document.getElementById('qual-label');
const missionBtn = document.getElementById('mission-btn');
const missionLabel = document.getElementById('mission-label');
const missionTimerPill = document.getElementById('mission-timer-pill');
const missionClockEl = document.getElementById('mission-clock');
const finaleCloseBtn = document.getElementById('finale-close-btn');
const finaleContinueBtn = document.getElementById('finale-continue-btn');
const finaleBadge = document.getElementById('finale-badge');
const finaleTitle = document.getElementById('finale-title');
const finaleDesc = document.getElementById('finale-desc');
const musicBtn = document.getElementById('music-btn');
const helpBtn = document.getElementById('help-btn');
const pcHelp = document.getElementById('pc-help');
const toastEl = document.getElementById('toast');
const cookiePopEl = document.getElementById('cookie-pop');
const surfaceBadge = document.getElementById('surface-badge');
const actionPrompt = document.getElementById('action-prompt');
const promptText = document.getElementById('prompt-text');
const ringFg = document.getElementById('ring-fg');
const guideArrow = document.getElementById('guide-arrow');
const guideText = document.getElementById('guide-text');
const mobileControls = document.getElementById('mobile-controls');
const joyZone = document.getElementById('joystick-zone');
const joyKnob = document.getElementById('joystick-knob');
const touchLookZone = document.getElementById('touch-look-zone');
const mobPickup = document.getElementById('mob-pickup');
const mobPlace = document.getElementById('mob-place');
const mobScoop = document.getElementById('mob-scoop');
const mobThrow = document.getElementById('mob-throw');
const finaleScreen = document.getElementById('finale-screen');
const replayBtn = document.getElementById('replay-btn');

// === Renderer & Scene Setup (Tuned for silky-smooth 60 FPS in browsers!) ===
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: 'high-performance' });
// Default to 'fast' on mobile & 'fast' if GPU appears low-end (so ZERO browser lag out of the box!)
const qualityLevels = ['fast', 'med', 'high'];
const qualityNames = { fast: 'Tez', med: 'O‘rta', high: 'Yuqori' };
let qualityMode = isMobile ? 'fast' : 'med';
try {
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbg) {
    const ren = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    if (/swiftshader|llvmpipe|software|intel.*(hd|uhd|iris)|mali|adreno|powervr/.test(ren)) {
      qualityMode = 'fast';
    }
  }
} catch {}
renderer.setPixelRatio(qualityMode === 'fast' ? 1 : Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = qualityMode === 'fast' ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x1b2e4d, 0.0052);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 900);
scene.add(camera);

// Procedural HDRI Sky + IBL Environment Reflections
const { skyTexture, envMap } = createWinterHDRISky(renderer);
scene.background = skyTexture;
scene.environment = envMap;
scene.environmentIntensity = 0.85;

// First-person Santa Hands attached to camera
const fpHands = buildFirstPersonHands();
fpHands.visible = false;
camera.add(fpHands);

// === Lighting Rig (Moonlight soft shadows + cool winter hemisphere fill) ===
const hemiLight = new THREE.HemisphereLight(0x88b4f0, 0x3b4860, 1.05);
scene.add(hemiLight);

const moonLight = new THREE.DirectionalLight(0xcfe4ff, 1.85);
moonLight.position.set(58, 76, -64);
moonLight.castShadow = true;
moonLight.shadow.mapSize.set(isMobile ? 512 : 1024, isMobile ? 512 : 1024);
moonLight.shadow.camera.near = 10;
moonLight.shadow.camera.far = 200;
const sd = 46;
moonLight.shadow.camera.left = -sd;
moonLight.shadow.camera.right = sd;
moonLight.shadow.camera.top = sd;
moonLight.shadow.camera.bottom = -sd;
moonLight.shadow.bias = -0.0005;
moonLight.shadow.normalBias = 0.03;
scene.add(moonLight);
scene.add(moonLight.target);

// Warm horizon sunset bounce light (alpenglow!)
const rimLight = new THREE.DirectionalLight(0xffb488, 0.55);
rimLight.position.set(-70, 22, 48);
scene.add(rimLight);

// === Post-Processing Pipeline: Half-Res Bloom + Conditional Motion Blur + Color Grade ===
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.max(1, Math.floor(window.innerWidth * 0.5)), Math.max(1, Math.floor(window.innerHeight * 0.5))),
  0.32,
  0.5,
  0.88
);
composer.addPass(bloomPass);
const motionBlurPass = new ShaderPass(MotionBlurShader);
motionBlurPass.enabled = false; // Zero GPU cost unless sprinting/sliding/panning fast!
composer.addPass(motionBlurPass);
const colorGradePass = new ShaderPass(ColorGradeShader);
composer.addPass(colorGradePass);
composer.addPass(new OutputPass());

// === Build World & Entities ===
loadBar.style.width = '40%';
loadStatus.textContent = '21 ta uy, archalar, muzlagan hovuz va tog‘lar qurilmoqda…';
const world = buildWorld(scene);

loadBar.style.width = '72%';
loadStatus.textContent = 'Santa, 4 ta bug‘u, chang‘i va mashinalar yuklanmoqda…';
const entities = createEntities(scene, world, (msg) => {
  loadStatus.textContent = msg;
});
loadBar.style.width = '88%';
loadStatus.textContent = 'Soatli minora, charxpalak, hayvonlar va qor odamlar yuklanmoqda…';
const attractions = buildAttractions(scene, world, (msg) => {
  loadStatus.textContent = msg;
});
loadBar.style.width = '100%';
setTimeout(() => {
  loadStatus.textContent = 'Tayyor! Boshlash uchun tugmani bosing ✨';
}, 350);

const audio = new SoundEngine();

// === Particle Systems ===
// 1. Falling realistic wind-blown snow (tuned crisp & ultra-fast!)
const snowCount = isMobile ? 850 : 1800;
const snowPos = new Float32Array(snowCount * 3);
const snowVel = new Float32Array(snowCount * 3);
for (let i = 0; i < snowCount; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 140;
  snowPos[i * 3 + 1] = Math.random() * 44;
  snowPos[i * 3 + 2] = (Math.random() - 0.5) * 140;
  snowVel[i * 3] = -0.7 + Math.random() * 0.6;
  snowVel[i * 3 + 1] = -1.7 - Math.random() * 1.9;
  snowVel[i * 3 + 2] = 0.5 + Math.random() * 0.8;
}
const snowGeo = new THREE.BufferGeometry();
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
// Load user's REAL realistic snowflake sprite from snow-fx-test.zip (Snow.png)!
const fallbackSnowTex = createGlowSpriteTexture('rgba(255,255,255,0.95)', 'rgba(220,240,255,0)');
const snowFxTex = new THREE.TextureLoader().load('assets/snowfx/Snow.png', (t) => {
  snowParticles.material.map = t;
  snowParticles.material.needsUpdate = true;
});
void snowFxTex;
const snowParticles = new THREE.Points(snowGeo, new THREE.PointsMaterial({
  map: fallbackSnowTex,
  size: 0.44,
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
}));
snowParticles.frustumCulled = false;
scene.add(snowParticles);

// 2. Chimney Smoke Plumes (fixed pool to eliminate GC/material stalls!)
const smokePuffs = [];
const maxSmokePuffs = 34;
const smokeMatShared = new THREE.SpriteMaterial({ map: world.smokeSprite, transparent: true, opacity: 0.34, depthWrite: false });
let smokeTimer = 0;

// 3. Sleigh Magic Dust Motes
const magicCount = 48;
const magicPos = new Float32Array(magicCount * 3);
for (let i = 0; i < magicCount; i++) {
  magicPos[i * 3] = world.sleighSpawnPos.x + (Math.random() - 0.5) * 12;
  magicPos[i * 3 + 1] = 0.5 + Math.random() * 3.8;
  magicPos[i * 3 + 2] = world.sleighSpawnPos.z + (Math.random() - 0.5) * 5;
}
const magicGeo = new THREE.BufferGeometry();
magicGeo.setAttribute('position', new THREE.BufferAttribute(magicPos, 3));
const magicMotes = new THREE.Points(magicGeo, new THREE.PointsMaterial({
  map: createGlowSpriteTexture('rgba(255,228,130,1)', 'rgba(255,190,70,0)'),
  size: 0.32,
  transparent: true,
  opacity: 0.72,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
}));
scene.add(magicMotes);

// 4. Dynamic Burst Pool (snowball shatter debris, footstep snow puffs, ice spray, breath vapor!)
const bursts = [];
const snowPuffGeo = new THREE.DodecahedronGeometry(0.08, 0);
const snowPuffMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.7 });

function spawnSnowBurst(pos, count = 20, speed = 4.6) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(snowPuffGeo, snowPuffMat);
    m.position.copy(pos);
    m.scale.setScalar(0.6 + Math.random() * 1.15);
    const v = new THREE.Vector3(
      (Math.random() - 0.5) * speed * 1.8,
      Math.random() * speed * 1.15 + 1.1,
      (Math.random() - 0.5) * speed * 1.8
    );
    scene.add(m);
    bursts.push({ mesh: m, vel: v, life: 0.6 + Math.random() * 0.55, grav: 12.5, type: 'chunk' });
  }
}

const sharedPuffMat = new THREE.SpriteMaterial({ map: world.smokeSprite, transparent: true, opacity: 0.36, depthWrite: false });
function spawnSoftPuff(pos, color = 0xe8f3ff, scale = 0.35, up = 0.9, life = 0.65) {
  if (bursts.length > 48) return;
  const sp = new THREE.Sprite(sharedPuffMat);
  sp.position.copy(pos);
  sp.scale.setScalar(scale);
  scene.add(sp);
  bursts.push({ mesh: sp, vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, up, (Math.random() - 0.5) * 0.4), life, maxLife: life, grav: -0.2, type: 'puff' });
}

// 5. Fireworks & Confetti (2027 Grand Celebration!)
const fireworks = [];
const confetti = [];
let finaleActive = false;
let fireworkTimer = 0;

function launchFirework() {
  const base = player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 58, 22 + Math.random() * 16, (Math.random() - 0.5) * 58));
  const palette = [0xffd45e, 0xff465a, 0x4ee8ff, 0x7eff98, 0xc07eff, 0xffffff];
  const col = palette[Math.floor(Math.random() * palette.length)];
  const count = 48;
  const positions = new Float32Array(count * 3);
  const vels = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = base.x;
    positions[i * 3 + 1] = base.y;
    positions[i * 3 + 2] = base.z;
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;
    const spd = 7 + Math.random() * 10;
    vels.push(new THREE.Vector3(Math.sin(phi) * Math.cos(theta) * spd, Math.cos(phi) * spd, Math.sin(phi) * Math.sin(theta) * spd));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({
    map: createGlowSpriteTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)'),
    color: col,
    size: 1.5,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  scene.add(pts);
  fireworks.push({ pts, vels, life: 2.0, maxLife: 2.0 });
  audio.playFireworkBoom();
}

function spawnConfettiBurst() {
  const cols = [0xffd45a, 0xff4252, 0x4ce0ff, 0x66ff9e, 0xffffff];
  for (let i = 0; i < 65; i++) {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, 0.32),
      new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide })
    );
    m.position.set(player.pos.x + (Math.random() - 0.5) * 14, 9 + Math.random() * 8, player.pos.z + (Math.random() - 0.5) * 14);
    scene.add(m);
    confetti.push({
      mesh: m,
      vel: new THREE.Vector3((Math.random() - 0.5) * 2.2, -1.6 - Math.random() * 1.4, (Math.random() - 0.5) * 2.2),
      spin: new THREE.Vector3(Math.random() * 5, Math.random() * 5, Math.random() * 5),
      life: 6.5,
    });
  }
}

// === Snowball Projectile Pool ===
const snowballs = [];
const snowballGeo = new THREE.SphereGeometry(0.14, 14, 10);
const sbTex = createSnowPBR(128, 2);
const snowballMat = new THREE.MeshStandardMaterial({ map: sbTex.map, normalMap: sbTex.normalMap, color: 0xf4f9ff, roughness: 0.72 });

// === Game & Player State ===
const player = {
  pos: world.playerSpawnPos.clone(),
  vel: new THREE.Vector3(),
  yaw: 0.34, // Facing right toward Santa's sleigh, 21 gifts & 4 connected reindeer!
  pitch: -0.06,
  thirdPerson: true,
  walkPhase: 0,
  stepAccum: 0,
  leftFootNext: true,
  heldGift: null,      // { id, meshClone, giftRef }
  heldSnowmanHead: null, // snowman object whose head Santa is carrying!
  ridingFerris: false,
  ferrisGondolaIdx: 0,
  holdingSnowball: false,
  scoopProgress: 0,
  placeProgress: 0,
  bending: false,
  bendAnim: 0,
  deliveredCount: 0,
  cookies: 0,
  snowballsThrown: 0,
  startTime: 0,
  breathTimer: 0,
  throwCooldown: 0,
};

// === 7-Minute Mission State ===
let missionActive = false;
let missionTimeLeft = 420; // 7 minutes = 420s
let missionCompleted = false;
let leftMouseDown = false;
let snowmanScatterHold = 0;

let gameStarted = false;
let lastFrameTime = performance.now();
let prevYaw = player.yaw;
let elapsedGame = 0;

// === Input State ===
const keys = {};
let isPointerLocked = false;
let isDraggingLook = false;
let lastMouseX = 0, lastMouseY = 0;
let joyVec = new THREE.Vector2(0, 0);
let joyTouchId = null;
let lookTouchId = null;
let lookLastX = 0, lookLastY = 0;
let mobPlaceHeld = false;
let mobScoopHeld = false;
let touchHoldTimer = null;
let touchMoved = false;

const raycaster = new THREE.Raycaster();
const _ndc = new THREE.Vector2(0, 0);

// === Helpers ===
let toastTimer = null;
function showToast(msg, dur = 2400) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), dur);
}

function showCookiePopup() {
  cookiePopEl.classList.remove('hidden');
  cookiePopEl.style.animation = 'none';
  void cookiePopEl.offsetWidth;
  cookiePopEl.style.animation = '';
  cookiePill.classList.add('bump');
  setTimeout(() => cookiePill.classList.remove('bump'), 320);
  setTimeout(() => cookiePopEl.classList.add('hidden'), 1600);
}

function updateHUD() {
  giftCounterEl.textContent = `${player.deliveredCount}/21`;
  cookieCounterEl.textContent = `${player.cookies}`;
  const rem = entities.gifts.filter((q) => q.available).length;
  sleighLeftEl.textContent = `Chang‘ida: ${rem}`;
  if (player.heldGift) {
    heldBadge.textContent = 'Qo‘lda: 🎁 Sovg‘a';
  } else if (player.holdingSnowball) {
    heldBadge.textContent = 'Qo‘lda: ❄️ Qor';
  } else {
    heldBadge.textContent = 'Qo‘lda: Bo‘sh';
  }
  camLabel.textContent = player.thirdPerson ? '3-shaxs' : '1-shaxs';
  fpHands.userData.fpSnowBall.visible = player.holdingSnowball && !player.heldGift;

  // Mobile contextual buttons
  if (isMobile) {
    const nearGift = !player.heldGift && findNearestPickableGift(6.2) !== null;
    const nearDoor = Boolean(player.heldGift && findNearestUndeliveredHouse(4.6));
    mobPickup.classList.toggle('hidden', !nearGift);
    mobPlace.classList.toggle('hidden', !nearDoor);
    mobThrow.classList.toggle('hidden', !player.holdingSnowball);
    mobScoop.classList.toggle('hidden', Boolean(player.heldGift));
  }
}

function toggleCameraMode() {
  player.thirdPerson = !player.thirdPerson;
  entities.santaRoot.visible = player.thirdPerson;
  fpHands.visible = !player.thirdPerson;
  updateHUD();
  showToast(player.thirdPerson ? '3-shaxs ko‘rinishi' : '1-shaxs ko‘rinishi', 1600);
}

function findNearestPickableGift(maxDist = 6.5) {
  let best = null;
  let bestD = maxDist;
  const wp = new THREE.Vector3();
  for (const g of entities.gifts) {
    if (!g.available) continue;
    g.mesh.getWorldPosition(wp);
    const d = wp.distanceTo(player.pos);
    if (d < bestD) { bestD = d; best = g; }
  }
  return best;
}

function findNearestUndeliveredHouse(maxDist = 4.6) {
  let best = null;
  let bestD = maxDist;
  for (const h of world.houses) {
    if (h.delivered) continue;
    const d = Math.hypot(player.pos.x - h.doorPos.x, player.pos.z - h.doorPos.z);
    if (d < bestD) { bestD = d; best = h; }
  }
  return best;
}

function pickUpGift(giftObj) {
  if (!giftObj || !giftObj.available || player.heldGift) return false;
  // Remove exact clicked gift from the sleigh/sack pile so it NEVER remains there!
  giftObj.available = false;
  giftObj.mesh.visible = false;
  entities.updateSackScale();

  // Clear snowball if held
  player.holdingSnowball = false;
  fpHands.userData.fpSnowBall.visible = false;

  const heldClone3P = entities.makeHeldGiftClone(giftObj);
  heldClone3P.position.set(0, -0.14, 0);
  entities.thirdPersonGiftMount.clear();
  entities.thirdPersonGiftMount.add(heldClone3P);

  const heldClone1P = entities.makeHeldGiftClone(giftObj);
  heldClone1P.scale.setScalar(0.55);
  heldClone1P.position.set(0, -0.08, 0);
  fpHands.userData.giftMount.clear();
  fpHands.userData.giftMount.add(heldClone1P);

  player.heldGift = { giftRef: giftObj, clone3P: heldClone3P, clone1P: heldClone1P };
  audio.playPickupGift();
  showToast('Sovg‘a olindi! Endi uy eshigiga olib boring 🎁');
  updateHUD();
  return true;
}

function deliverGiftToHouse(house) {
  if (!player.heldGift || !house || house.delivered) return;
  house.delivered = true;

  // Place gift neatly beside the house front door!
  const placed = entities.makeHeldGiftClone(player.heldGift.giftRef);
  placed.position.copy(house.doorPos);
  placed.position.y = 0.34;
  placed.rotation.y = house.rot + (Math.random() - 0.5) * 0.4;
  scene.add(placed);
  house.placedGift = placed;

  // Clear hands
  entities.thirdPersonGiftMount.clear();
  fpHands.userData.giftMount.clear();
  player.heldGift = null;
  player.placeProgress = 0;

  // Rewards!
  player.deliveredCount++;
  player.cookies++;
  audio.playDeliverGift();
  spawnSoftPuff(house.doorPos.clone().add(new THREE.Vector3(0, 0.45, 0)), 0xffdf80, 0.65, 1.2, 0.85);
  showCookiePopup();
  updateHUD();

  if (player.deliveredCount >= 21) {
    if (missionActive) missionCompleted = true;
    trigger2027Finale(false);
  }
}

// === Physically Dropped Gifts (can be tossed with R and picked back up!) ===
const droppedGifts = [];

function dropHeldItem() {
  const fwd = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)).normalize();
  if (player.heldGift) {
    const giftRef = player.heldGift.giftRef;
    const mesh = entities.makeHeldGiftClone(giftRef);
    mesh.position.copy(player.pos).addScaledVector(fwd, 0.9);
    mesh.position.y += 1.25;
    mesh.rotation.y = player.yaw;
    const dropIdx = droppedGifts.length;
    mesh.traverse((c) => { if (c.isMesh) c.userData.droppedGiftIdx = dropIdx; });
    scene.add(mesh);
    droppedGifts.push({
      giftRef,
      mesh,
      vel: fwd.clone().multiplyScalar(4.8).add(new THREE.Vector3(0, 2.8, 0)).addScaledVector(player.vel, 0.35),
      angVel: new THREE.Vector3((Math.random() - 0.5) * 3.2, (Math.random() - 0.5) * 2.5, (Math.random() - 0.5) * 3.2),
      active: true,
      settled: false,
    });
    entities.thirdPersonGiftMount.clear();
    fpHands.userData.giftMount.clear();
    player.heldGift = null;
    audio.playDropItem();
    showToast('Sovg‘a tashlandi! Qayta olish uchun ustiga bosing (R) 🎁', 2200);
    updateHUD();
    return true;
  }
  if (player.heldSnowmanHead) {
    const sm = player.heldSnowmanHead;
    sm.headHeld = false;
    sm.headStacked = false;
    sm.vels.head.copy(fwd).multiplyScalar(5.0).add(new THREE.Vector3(0, 3.2, 0)).addScaledVector(player.vel, 0.35);
    sm.angVels.head.set((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 5);
    player.heldSnowmanHead = null;
    audio.playDropItem();
    showToast('Qor odam boshi tashlandi! (R) ⛄', 1800);
    updateHUD();
    return true;
  }
  if (player.holdingSnowball) {
    player.holdingSnowball = false;
    fpHands.userData.fpSnowBall.visible = false;
    const ball = new THREE.Mesh(snowballGeo, snowballMat);
    ball.position.copy(player.pos).addScaledVector(fwd, 0.8);
    ball.position.y += 1.15;
    scene.add(ball);
    snowballs.push({
      mesh: ball,
      vel: fwd.clone().multiplyScalar(4.2).add(new THREE.Vector3(0, 1.5, 0)),
      life: 2.5,
    });
    audio.playDropItem();
    showToast('Qor tashlandi! (R) ❄️', 1500);
    updateHUD();
    return true;
  }
  return false;
}

function tryRaycastCat(clientX, clientY) {
  if (isPointerLocked) {
    _ndc.set(0, 0);
  } else {
    _ndc.x = (clientX / window.innerWidth) * 2 - 1;
    _ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  }
  raycaster.setFromCamera(_ndc, camera);
  const hits = raycaster.intersectObject(attractions.catGroup, true);
  if (hits.length > 0 && hits[0].distance < 7.5) {
    const standing = attractions.toggleCatPose();
    audio.playCatMeow(standing);
    showToast(standing ? '🐱 Mushuk o‘rnidan turdi!' : '🐱 Mushuk o‘tirdi!', 1800);
    return true;
  }
  return false;
}

function tryRaycastGift(clientX, clientY) {
  if (player.heldGift) return false;
  if (isPointerLocked) {
    _ndc.set(0, 0);
  } else {
    _ndc.x = (clientX / window.innerWidth) * 2 - 1;
    _ndc.y = -(clientY / window.innerHeight) * 2 + 1;
  }
  raycaster.setFromCamera(_ndc, camera);
  // Check physically dropped gifts on the ground first!
  const dropMeshes = droppedGifts.filter((d) => d.active).map((d) => d.mesh);
  if (dropMeshes.length > 0) {
    const dh = raycaster.intersectObjects(dropMeshes, true);
    if (dh.length > 0 && dh[0].distance < 7.5) {
      const di = dh[0].object.userData.droppedGiftIdx;
      const dg = droppedGifts[di];
      if (dg && dg.active) {
        dg.active = false;
        scene.remove(dg.mesh);
        dg.giftRef.available = true;
        return pickUpGift(dg.giftRef);
      }
    }
  }
  const availMeshes = [];
  for (const g of entities.gifts) {
    if (g.available) availMeshes.push(g.mesh);
  }
  const hits = raycaster.intersectObjects(availMeshes, true);
  if (hits.length > 0 && hits[0].distance < 10.5) {
    const idx = hits[0].object.userData.giftIndex;
    const target = entities.gifts[idx];
    if (target && target.available) return pickUpGift(target);
  }
  return false;
}

function isLookingAtSnow() {
  return camera.position.y > 0.2 && player.pitch < -0.18;
}

function throwSnowball() {
  if (!player.holdingSnowball || player.heldGift || player.throwCooldown > 0) return;
  player.holdingSnowball = false;
  player.throwCooldown = 0.28;
  fpHands.userData.fpSnowBall.visible = false;
  player.snowballsThrown++;

  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion).normalize();
  dir.y += 0.14;
  dir.normalize();

  const ball = new THREE.Mesh(snowballGeo, snowballMat);
  ball.castShadow = true;
  const start = camera.position.clone().addScaledVector(dir, player.thirdPerson ? 1.4 : 0.65);
  if (player.thirdPerson) start.y = player.pos.y + 1.45;
  ball.position.copy(start);
  scene.add(ball);
  snowballs.push({
    mesh: ball,
    vel: dir.multiplyScalar(22.5).addScaledVector(player.vel, 0.35),
    life: 4.5,
  });
  audio.playSnowThrow();
  updateHUD();
}

function trigger2027Finale(isTimeout = false) {
  finaleActive = !isTimeout;
  missionActive = false;
  missionTimerPill.classList.add('hidden');
  missionBtn.classList.remove('active');
  missionLabel.textContent = 'Missiya';
  document.exitPointerLock?.();

  const mins = String(Math.floor(elapsedGame / 60)).padStart(2, '0');
  const secs = String(Math.floor(elapsedGame % 60)).padStart(2, '0');
  document.getElementById('stat-gifts').textContent = `${player.deliveredCount}/21`;
  document.getElementById('stat-cookies').textContent = `${player.cookies}`;
  document.getElementById('stat-time').textContent = `${mins}:${secs}`;
  document.getElementById('stat-snow').textContent = `${player.snowballsThrown}`;

  if (isTimeout) {
    finaleBadge.textContent = '⏱ VAQT TUGADI';
    finaleTitle.innerHTML = '7 daqiqa tugadi!';
    finaleDesc.textContent = `Siz ${player.deliveredCount}/21 ta uyga sovg‘a yetkazdingiz. X ni bosib o‘ynashni davom eting yoki missiyani qayta boshlang!`;
    finaleScreen.classList.remove('hidden');
    return;
  }

  finaleBadge.textContent = missionCompleted ? '🏆 7 DAQIQALIK MISSIYA BAJARILDI!' : '✦ 2027 ✦';
  finaleTitle.innerHTML = 'Yangi 2027-Yil Bilan<br />Tabriklaymiz!';
  finaleDesc.textContent = missionCompleted
    ? 'Qoyil! Siz 7 daqiqa ichida barcha 21 ta uyga sovg‘alarni yetkazib berdingiz! Yangi 2027-yilingiz muborak va baxtli bo‘lsin!'
    : 'Qorbobo barcha 21 ta uyga sovg‘alarni muvaffaqiyatli yetkazib berdi! Qalbingiz qor kabi pok, uyingiz chiroqlar kabi iliq va yilingiz mo‘jizalarga boy bo‘lsin!';

  audio.playGrand2027Fanfare();
  for (let i = 0; i < 6; i++) setTimeout(launchFirework, i * 380);
  spawnConfettiBurst();
  setTimeout(() => finaleScreen.classList.remove('hidden'), 1100);
}

function resetAllDeliveriesForMission() {
  for (const h of world.houses) {
    h.delivered = false;
    if (h.placedGift) {
      scene.remove(h.placedGift);
      h.placedGift = null;
    }
  }
  for (const dg of droppedGifts) {
    if (dg.active) scene.remove(dg.mesh);
    dg.active = false;
  }
  droppedGifts.length = 0;
  for (const g of entities.gifts) {
    g.available = true;
    g.mesh.visible = true;
  }
  entities.updateSackScale();
  if (player.heldGift) {
    entities.thirdPersonGiftMount.clear();
    fpHands.userData.giftMount.clear();
    player.heldGift = null;
  }
  player.deliveredCount = 0;
  player.cookies = 0;
  player.startTime = performance.now();
  elapsedGame = 0;
  finaleActive = false;
  updateHUD();
}

function startSevenMinuteMission() {
  audio.init();
  if (missionActive) {
    // Cancel active mission cleanly
    missionActive = false;
    missionTimerPill.classList.add('hidden');
    missionBtn.classList.remove('active');
    missionLabel.textContent = 'Missiya';
    showToast('Missiya to‘xtatildi', 1500);
    return;
  }
  resetAllDeliveriesForMission();
  missionActive = true;
  missionCompleted = false;
  missionTimeLeft = 420; // 7:00
  missionTimerPill.classList.remove('hidden', 'urgent');
  missionBtn.classList.add('active');
  missionLabel.textContent = '07:00';
  finaleScreen.classList.add('hidden');
  showToast('🎯 Missiya: 7 daqiqa ichida barcha 21 ta uyga sovg‘alarni yetkazing!', 4200);
}

// === Event Listeners ===
startBtn.addEventListener('click', () => {
  audio.init();
  loadingScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  if (isMobile) {
    mobileControls.classList.remove('hidden');
    document.querySelectorAll('.pc-only').forEach((el) => el.classList.add('hidden'));
  } else {
    mobileControls.classList.add('hidden');
    canvas.requestPointerLock?.();
  }
  player.startTime = performance.now();
  gameStarted = true;
  updateHUD();
  showToast('Chang‘i oldidagi sovg‘aga bosib oling! 🎅', 3600);
});

replayBtn.addEventListener('click', () => {
  window.location.reload();
});
missionBtn.addEventListener('click', startSevenMinuteMission);
const closeFinaleModal = () => {
  finaleScreen.classList.add('hidden');
  finaleActive = false;
  showToast('O‘yin davom etmoqda! Qishloqni bemalol aylanishingiz mumkin 🎄', 2200);
};
finaleCloseBtn.addEventListener('click', closeFinaleModal);
finaleContinueBtn.addEventListener('click', closeFinaleModal);

camBtn.addEventListener('click', () => { audio.init(); toggleCameraMode(); });

function applyQualityMode(mode, notify = true) {
  qualityMode = mode;
  qualLabel.textContent = qualityNames[mode];
  const w = window.innerWidth, h = window.innerHeight;
  if (mode === 'fast') {
    renderer.setPixelRatio(1.0);
    renderer.shadowMap.enabled = false;
    bloomPass.enabled = false;
    motionBlurPass.enabled = false;
    colorGradePass.enabled = false;
    world.setReflectorEnabled?.(false);
  } else if (mode === 'med') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    bloomPass.enabled = true;
    colorGradePass.enabled = true;
    world.setReflectorEnabled?.(true);
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    bloomPass.enabled = true;
    colorGradePass.enabled = true;
    world.setReflectorEnabled?.(true);
    entities.loadHighPolySanta?.();
  }
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
  if (notify) showToast(`Grafika sifati: ${qualityNames[mode]} ⚡`, 1600);
}
applyQualityMode(qualityMode, false);

qualBtn.addEventListener('click', () => {
  const idx = (qualityLevels.indexOf(qualityMode) + 1) % qualityLevels.length;
  applyQualityMode(qualityLevels[idx], true);
});

musicBtn.addEventListener('click', () => {
  audio.init();
  const on = audio.toggleMusic();
  musicBtn.textContent = on ? '🔊' : '🔇';
});
helpBtn.addEventListener('click', () => pcHelp.classList.toggle('hidden'));

// Keyboard (WASD, Shift, E, F, Ctrl+N / N, M, H)
window.addEventListener('keydown', (e) => {
  const code = e.code;
  if (code === 'KeyN' && (e.ctrlKey || !e.metaKey)) {
    e.preventDefault();
    if (gameStarted && !e.repeat) toggleCameraMode();
    return;
  }
  if (code === 'KeyQ' && !e.repeat) {
    const idx = (qualityLevels.indexOf(qualityMode) + 1) % qualityLevels.length;
    applyQualityMode(qualityLevels[idx], true);
    return;
  }
  if (code === 'KeyM' && !e.repeat) {
    const on = audio.toggleMusic();
    musicBtn.textContent = on ? '🔊' : '🔇';
    return;
  }
  if (code === 'KeyH' && !e.repeat && !isMobile) {
    pcHelp.classList.toggle('hidden');
    return;
  }
  if (code === 'KeyV' && !e.repeat && gameStarted) {
    toggleCameraMode();
    return;
  }
  if (code === 'KeyR' && !e.repeat && gameStarted) {
    dropHeldItem();
    return;
  }
  if (code === 'KeyE' && !e.repeat && gameStarted) {
    // 1. Toggle Ferris wheel ride when riding or near boarding platform!
    if (player.ridingFerris) {
      player.ridingFerris = false;
      player.pos.copy(attractions.ferrisBoardPos);
      player.pos.y = 0.2;
      showToast('Charxpalakdan tushdingiz!', 1600);
      return;
    }
    const dFerris = Math.hypot(player.pos.x - attractions.ferrisBoardPos.x, player.pos.z - attractions.ferrisBoardPos.z);
    if (dFerris < 6.2 && !player.heldGift && !player.heldSnowmanHead) {
      player.ridingFerris = true;
      player.ferrisGondolaIdx = 0;
      showToast('Charxpalakdasiz! Tushish uchun yana E bosing 🎡', 2600);
      return;
    }
    // 2. Place carried snowman head onto stacked body!
    if (player.heldSnowmanHead) {
      const sm = player.heldSnowmanHead;
      if (sm.middleStacked && Math.hypot(player.pos.x - sm.bottom.position.x, player.pos.z - sm.bottom.position.z) < 4.2) {
        sm.headHeld = false;
        sm.headStacked = true;
        sm.scattered = false;
        sm.completedPulse = 1.0;
        player.heldSnowmanHead = null;
        audio.playDeliverGift();
        spawnSnowBurst(sm.head.position.clone(), 16, 3.2);
        showToast('Qor odam qayta yig‘ildi! ⛄✨', 2600);
        return;
      }
    }
  }
  keys[code] = true;
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

// Pointer lock & Mouse Look (PC)
document.addEventListener('pointerlockchange', () => {
  isPointerLocked = document.pointerLockElement === canvas;
});

canvas.addEventListener('mousedown', (e) => {
  if (!gameStarted || isMobile) return;
  audio.init();
  if (e.button === 0) {
    leftMouseDown = true;
    // Priority 1: left-click directly on a gift (sleigh or dropped on ground)!
    if (tryRaycastGift(e.clientX, e.clientY)) return;
    // Priority 1.5: left-click directly on the stationary Cat to stand up / sit down!
    if (tryRaycastCat(e.clientX, e.clientY)) return;
    // Priority 2: Place carried snowman head OR pick up loose snowman head!
    if (player.heldSnowmanHead) {
      const sm = player.heldSnowmanHead;
      if (sm.middleStacked && Math.hypot(player.pos.x - sm.bottom.position.x, player.pos.z - sm.bottom.position.z) < 4.8) {
        sm.headHeld = false;
        sm.headStacked = true;
        sm.scattered = false;
        sm.completedPulse = 1.0;
        player.heldSnowmanHead = null;
        audio.playDeliverGift();
        spawnSnowBurst(sm.head.position.clone(), 16, 3.2);
        showToast('Qor odam qayta yig‘ildi! ⛄✨', 2600);
        return;
      }
    } else if (!player.heldGift) {
      // Pick up a loose snowman head by clicking it!
      for (const sm of attractions.snowmen) {
        if (!sm.headStacked && !sm.headHeld && player.pos.distanceTo(sm.head.position) < 4.2) {
          sm.headHeld = true;
          player.heldSnowmanHead = sm;
          audio.playSnowScoop();
          showToast('Bosh qismi olindi! Tana ustiga olib borib bosing yoki E bosing ⛄', 2600);
          return;
        }
      }
    }
    // Priority 3: throw snowball if holding one!
    if (player.holdingSnowball && !player.heldGift) {
      throwSnowball();
      return;
    }
    // Otherwise lock pointer (or allow drag)
    if (!isPointerLocked) {
      canvas.requestPointerLock?.();
      isDraggingLook = true;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    }
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) leftMouseDown = false;
  snowmanScatterHold = 0;
  isDraggingLook = false;
});

window.addEventListener('mousemove', (e) => {
  if (!gameStarted || isMobile) return;
  let dx = 0, dy = 0;
  if (isPointerLocked) {
    dx = e.movementX || 0;
    dy = e.movementY || 0;
  } else if (isDraggingLook) {
    dx = e.clientX - lastMouseX;
    dy = e.clientY - lastMouseY;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
  } else {
    return;
  }
  const sens = 0.0023;
  player.yaw -= dx * sens;
  player.pitch = THREE.MathUtils.clamp(player.pitch - dy * sens, -1.15, 0.95);
});

// === Mobile Touch Controls (Joystick + Look Drag + Direct Tap Gift/Snow + Action Buttons) ===
if (isMobile) {
  joyZone.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    updateJoy(t);
  }, { passive: false });
  joyZone.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) updateJoy(t);
    }
  }, { passive: false });
  const endJoy = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        joyTouchId = null;
        joyVec.set(0, 0);
        joyKnob.style.transform = 'translate(0, 0)';
      }
    }
  };
  joyZone.addEventListener('touchend', endJoy);
  joyZone.addEventListener('touchcancel', endJoy);

  function updateJoy(t) {
    const rect = joyZone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = 42;
    let dx = t.clientX - cx;
    let dy = t.clientY - cy;
    const len = Math.hypot(dx, dy);
    if (len > maxR) { dx = (dx / len) * maxR; dy = (dy / len) * maxR; }
    joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    joyVec.set(dx / maxR, -dy / maxR);
  }

  touchLookZone.addEventListener('touchstart', (e) => {
    audio.init();
    const t = e.changedTouches[0];
    // Allow direct tap on a gift or Cat on mobile too!
    if (tryRaycastGift(t.clientX, t.clientY)) return;
    if (tryRaycastCat(t.clientX, t.clientY)) return;
    lookTouchId = t.identifier;
    lookLastX = t.clientX;
    lookLastY = t.clientY;
    touchMoved = false;
    // Hold directly on screen to scoop snow OR throw snowball on mobile!
    clearTimeout(touchHoldTimer);
    touchHoldTimer = setTimeout(() => {
      if (!touchMoved && gameStarted) {
        if (player.holdingSnowball && !player.heldGift) {
          throwSnowball();
        } else if (!player.heldGift) {
          mobScoopHeld = true;
        }
      }
    }, 280);
  }, { passive: true });
  touchLookZone.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        const dx = t.clientX - lookLastX;
        const dy = t.clientY - lookLastY;
        if (Math.hypot(dx, dy) > 8) {
          touchMoved = true;
          clearTimeout(touchHoldTimer);
        }
        lookLastX = t.clientX;
        lookLastY = t.clientY;
        player.yaw -= dx * 0.0052;
        player.pitch = THREE.MathUtils.clamp(player.pitch - dy * 0.0046, -1.05, 0.85);
      }
    }
  }, { passive: true });
  const endLook = (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === lookTouchId) {
        lookTouchId = null;
        clearTimeout(touchHoldTimer);
        mobScoopHeld = false;
      }
    }
  };
  touchLookZone.addEventListener('touchend', endLook);
  touchLookZone.addEventListener('touchcancel', endLook);

  mobPickup.addEventListener('click', () => {
    audio.init();
    const g = findNearestPickableGift(6.5);
    if (g) pickUpGift(g);
  });
  mobPlace.addEventListener('touchstart', (e) => { e.preventDefault(); mobPlaceHeld = true; }, { passive: false });
  mobPlace.addEventListener('touchend', () => { mobPlaceHeld = false; });
  mobScoop.addEventListener('touchstart', (e) => { e.preventDefault(); mobScoopHeld = true; }, { passive: false });
  mobScoop.addEventListener('touchend', () => { mobScoopHeld = false; });
  mobThrow.addEventListener('click', () => { audio.init(); throwSnowball(); });
}

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
});

// === Main Simulation & Render Loop ===
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _wish = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();

function resolveCollisions(pos) {
  // Keep inside vast mountain basin
  const maxR = 148;
  const dist = Math.hypot(pos.x, pos.z);
  if (dist > maxR) {
    pos.x = (pos.x / dist) * maxR;
    pos.z = (pos.z / dist) * maxR;
  }
  const pRad = 0.55;
  for (const c of world.colliders) {
    const dx = pos.x - c.x;
    const dz = pos.z - c.z;
    const minD = c.r + pRad;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD * minD && d2 > 0.0001) {
      const d = Math.sqrt(d2);
      pos.x = c.x + (dx / d) * minD;
      pos.z = c.z + (dz / d) * minD;
    }
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  const time = now * 0.001;

  // World, Attractions (Big Ben, Ferris Wheel, Animals, Cat, Snowmen), Traffic Lights & Cars always animate!
  const trafficState = world.getTrafficState(time);
  world.updateWorld(time, dt, Boolean(player.heldGift), player.pos);
  entities.updateEntities(time, dt, trafficState);
  attractions.updateAttractions(time, dt);

  if (gameStarted) {
    if (!finaleActive) elapsedGame = (now - player.startTime) / 1000;
    if (player.throwCooldown > 0) player.throwCooldown -= dt;

    // 7-Minute Mission Countdown Update
    if (missionActive) {
      missionTimeLeft = Math.max(0, missionTimeLeft - dt);
      const mm = String(Math.floor(missionTimeLeft / 60)).padStart(2, '0');
      const ss = String(Math.floor(missionTimeLeft % 60)).padStart(2, '0');
      missionClockEl.textContent = `${mm}:${ss}`;
      missionLabel.textContent = `${mm}:${ss}`;
      missionTimerPill.classList.toggle('urgent', missionTimeLeft <= 60);
      if (missionTimeLeft <= 0) {
        trigger2027Finale(true);
      }
    }

    // If riding the Ferris Wheel, seat Santa smoothly inside gondola cabin!
    if (player.ridingFerris) {
      const gondola = attractions.gondolas[player.ferrisGondolaIdx];
      const gp = new THREE.Vector3();
      gondola.getWorldPosition(gp);
      player.pos.set(gp.x, gp.y - 1.55, gp.z);
      entities.santaRoot.position.copy(player.pos);
      entities.santaRoot.rotation.y = player.yaw + Math.PI;
      if (player.thirdPerson) {
        entities.santaRoot.visible = true;
        fpHands.visible = false;
        const dist = 5.6;
        _camTarget.set(player.pos.x, player.pos.y + 1.4, player.pos.z);
        _camDesired.set(
          _camTarget.x + Math.sin(player.yaw) * Math.cos(player.pitch) * dist,
          _camTarget.y - Math.sin(player.pitch) * dist + 0.6,
          _camTarget.z + Math.cos(player.yaw) * Math.cos(player.pitch) * dist
        );
        camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
        camera.lookAt(_camTarget);
      } else {
        entities.santaRoot.visible = false;
        fpHands.visible = false;
        camera.position.set(player.pos.x, player.pos.y + 1.68, player.pos.z);
        camera.rotation.order = 'YXZ';
        camera.rotation.y = player.yaw;
        camera.rotation.x = player.pitch;
        camera.rotation.z = 0;
      }
      actionPrompt.classList.remove('hidden');
      promptText.textContent = '🎡 Charxpalak — E: Tushish';
      ringFg.style.strokeDashoffset = '0';
      if (qualityMode === 'fast') renderer.render(scene, camera);
      else composer.render();
      return;
    }

    // 1. Movement Input
    let moveF = 0, moveR = 0;
    if (keys.KeyW || keys.ArrowUp) moveF += 1;
    if (keys.KeyS || keys.ArrowDown) moveF -= 1;
    if (keys.KeyD || keys.ArrowRight) moveR += 1;
    if (keys.KeyA || keys.ArrowLeft) moveR -= 1;
    if (isMobile) {
      moveF += joyVec.y;
      moveR += joyVec.x;
    }
    const inputLen = Math.hypot(moveF, moveR);
    if (inputLen > 1) { moveF /= inputLen; moveR /= inputLen; }

    _fwd.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
    _right.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    _wish.set(0, 0, 0).addScaledVector(_fwd, moveF).addScaledVector(_right, moveR);

    const surface = world.getSurfaceType(player.pos.x, player.pos.z);
    const onIce = surface === 'ice';
    surfaceBadge.classList.toggle('hidden', !onIce);

    // 2. Surface-Aware Realistic Physics (low-friction gliding/sliding on Frozen Pond!)
    const sprint = keys.ShiftLeft || keys.ShiftRight;
    const maxSpeed = onIce ? (sprint ? 10.6 : 8.2) : (sprint ? 7.6 : 4.8);
    const targetVx = _wish.x * maxSpeed;
    const targetVz = _wish.z * maxSpeed;
    const grip = onIce ? (inputLen > 0.05 ? 1.45 : 0.62) : (player.bending ? 12.0 : 9.2);
    player.vel.x = THREE.MathUtils.damp(player.vel.x, targetVx, grip, dt);
    player.vel.z = THREE.MathUtils.damp(player.vel.z, targetVz, grip, dt);

    player.pos.x += player.vel.x * dt;
    player.pos.z += player.vel.z * dt;
    resolveCollisions(player.pos);
    const groundY = onIce ? 0.032 : getTerrainHeight(player.pos.x, player.pos.z);
    player.pos.y = THREE.MathUtils.damp(player.pos.y, groundY, 14, dt);

    const speed = Math.hypot(player.vel.x, player.vel.z);
    audio.updateIceSlide(speed, onIce);

    // 3. Surface Footsteps, Persistent Snow Footprints & Ice Spray
    if (speed > 0.45 && !player.bending) {
      player.walkPhase += dt * speed * (onIce ? 0.65 : 1.55);
      player.stepAccum += speed * dt;
      const stride = onIce ? 2.6 : 1.42;
      if (player.stepAccum >= stride) {
        player.stepAccum = 0;
        audio.playFootstep(surface, speed / 7.5);
        if (surface === 'snow') {
          const lat = player.leftFootNext ? -0.17 : 0.17;
          const fx = player.pos.x + Math.cos(player.yaw) * lat;
          const fz = player.pos.z - Math.sin(player.yaw) * lat;
          world.stampFootprint(fx, fz, -player.yaw, player.leftFootNext);
          spawnSoftPuff(new THREE.Vector3(fx, player.pos.y + 0.08, fz), 0xe8f3ff, 0.28, 0.55, 0.42);
          player.leftFootNext = !player.leftFootNext;
        } else if (onIce) {
          spawnSoftPuff(new THREE.Vector3(player.pos.x, player.pos.y + 0.08, player.pos.z), 0xd4f2ff, 0.26, 0.45, 0.35);
        }
      }
    }

    // Cold winter breath vapor puff from Santa!
    player.breathTimer += dt;
    if (player.breathTimer > 2.6) {
      player.breathTimer = 0;
      const mouth = player.pos.clone().add(new THREE.Vector3(-Math.sin(player.yaw) * 0.32, 1.62, -Math.cos(player.yaw) * 0.32));
      spawnSoftPuff(mouth, 0xeaf4ff, 0.24, 0.32, 1.2);
    }

    // 4. Interaction Prompts: Deliver Gift (Hold E), Snowman Scatter/Roll/Rebuild, Ferris Wheel, Scoop Snow (Hold F)
    const nearHouse = player.heldGift ? findNearestUndeliveredHouse(4.6) : null;
    const holdE = Boolean(keys.KeyE || mobPlaceHeld);
    const holdF = Boolean(keys.KeyF || mobScoopHeld);

    // Snowman Head Carry position synced directly to Santa's hands!
    if (player.heldSnowmanHead) {
      const hPos = player.pos.clone().add(new THREE.Vector3(-Math.sin(player.yaw) * 0.72, 1.32, -Math.cos(player.yaw) * 0.72));
      player.heldSnowmanHead.head.position.lerp(hPos, 1 - Math.exp(-16 * dt));
      player.heldSnowmanHead.head.rotation.set(0, player.yaw + Math.PI, 0);
    }

    let showPrompt = false;
    let ringFrac = 0;

    // Check Ferris Wheel proximity prompt
    const dFerris = Math.hypot(player.pos.x - attractions.ferrisBoardPos.x, player.pos.z - attractions.ferrisBoardPos.z);
    // Check Snowman scatter (Hold Left Click on assembled snowman) & Rolling (Hold E + WASD on bottom/middle!)
    let handledSnowmanPrompt = false;
    for (const sm of attractions.snowmen) {
      const dBot = Math.hypot(player.pos.x - sm.bottom.position.x, player.pos.z - sm.bottom.position.z);
      const dMid = Math.hypot(player.pos.x - sm.middle.position.x, player.pos.z - sm.middle.position.z);
      const dHead = Math.hypot(player.pos.x - sm.head.position.x, player.pos.z - sm.head.position.z);

      // Hold Left Mouse near assembled snowman to POP/SCATTER parts!
      if (!player.heldGift && !player.heldSnowmanHead && (sm.middleStacked || sm.headStacked) && dBot < 3.8) {
        if (leftMouseDown && !player.holdingSnowball) {
          snowmanScatterHold += dt;
          showPrompt = true;
          promptText.textContent = 'Qor odamni sochish…';
          ringFrac = Math.min(1, snowmanScatterHold / 0.55);
          handledSnowmanPrompt = true;
          if (snowmanScatterHold >= 0.55) {
            snowmanScatterHold = 0;
            attractions.scatterSnowman(sm);
            spawnSnowBurst(sm.middle.position.clone(), 28, 5.2);
            audio.playSnowHit();
            showToast('Qor odam sochildi! E + WASD bilan dumalatib qayta yig‘ing ⛄', 3200);
          }
          break;
        } else if (!showPrompt && !nearHouse) {
          showPrompt = true;
          promptText.textContent = 'Chap tugmani ushlab: Qor odamni sochish';
          handledSnowmanPrompt = true;
        }
      }

      // Roll loose BOTTOM or MIDDLE snowball with Hold E + WASD!
      if (!player.heldGift && !player.heldSnowmanHead && !handledSnowmanPrompt) {
        if (!sm.middleStacked && dMid < 2.2) {
          showPrompt = true;
          promptText.textContent = 'E + WASD: O‘rta qismni yumalatish';
          handledSnowmanPrompt = true;
          if (holdE && inputLen > 0.05) {
            sm.vels.middle.x = _wish.x * 3.8;
            sm.vels.middle.z = _wish.z * 3.8;
            sm.middle.position.x += _wish.x * 3.1 * dt;
            sm.middle.position.z += _wish.z * 3.1 * dt;
            sm.middle.rotation.x += _wish.z * 3.1 * dt / sm.middleR;
            sm.middle.rotation.z -= _wish.x * 3.1 * dt / sm.middleR;
            // Auto-stack onto bottom snowball when close!
            if (Math.hypot(sm.middle.position.x - sm.bottom.position.x, sm.middle.position.z - sm.bottom.position.z) < 1.38) {
              sm.middleStacked = true;
              sm.vels.middle.set(0, 0, 0);
              spawnSnowBurst(sm.bottom.position.clone().add(new THREE.Vector3(0, 0.85, 0)), 14, 2.8);
              audio.playSnowScoop();
              showToast('O‘rta qism o‘rnashdi! Endi boshini olib keling ⛄', 2600);
            }
          }
          break;
        }
        if (dBot < 2.3 && !sm.headStacked) {
          showPrompt = true;
          promptText.textContent = 'E + WASD: Tagini yumalatish';
          handledSnowmanPrompt = true;
          if (holdE && inputLen > 0.05) {
            sm.vels.bottom.x = _wish.x * 2.6;
            sm.vels.bottom.z = _wish.z * 2.6;
          }
          break;
        }
        if (!sm.headStacked && !sm.headHeld && dHead < 2.4) {
          showPrompt = true;
          promptText.textContent = 'Chap tugma: Boshini ko‘tarish';
          handledSnowmanPrompt = true;
          break;
        }
      }
      if (player.heldSnowmanHead === sm && sm.middleStacked && dBot < 4.2) {
        showPrompt = true;
        promptText.textContent = 'Chap tugma / E: Boshini qo‘yish';
        handledSnowmanPrompt = true;
        break;
      }
    }

    if (nearHouse && player.heldGift) {
      showPrompt = true;
      promptText.textContent = isMobile ? `Uy #${nearHouse.id}: Qo‘yish uchun ushlab turing` : `Uy #${nearHouse.id}: E ni bosib turing`;
      if (holdE) {
        player.bending = true;
        player.placeProgress = Math.min(1, player.placeProgress + dt / 0.95);
        ringFrac = player.placeProgress;
        if (player.placeProgress >= 1) {
          deliverGiftToHouse(nearHouse);
          player.bending = false;
        }
      } else {
        player.bending = false;
        player.placeProgress = Math.max(0, player.placeProgress - dt * 2.5);
        ringFrac = player.placeProgress;
      }
    } else if (!handledSnowmanPrompt && Math.hypot(player.pos.x - attractions.catGroup.position.x, player.pos.z - attractions.catGroup.position.z) < 3.6) {
      showPrompt = true;
      promptText.textContent = attractions.catState.sitting
        ? '🐱 Chap tugma: Mushukni turg‘izish'
        : '🐱 Chap tugma: Mushukni o‘tirg‘izish';
    } else if (!handledSnowmanPrompt && dFerris < 6.2 && !player.heldGift && !player.heldSnowmanHead) {
      showPrompt = true;
      promptText.textContent = '🎡 E — Charxpalakka chiqish';
    } else if (!handledSnowmanPrompt) {
      player.bending = false;
      player.placeProgress = Math.max(0, player.placeProgress - dt * 2.5);

      if (!player.heldGift && !player.holdingSnowball && holdF && (surface === 'snow' || isLookingAtSnow() || isMobile)) {
        showPrompt = true;
        promptText.textContent = 'Qor olinmoqda…';
        player.scoopProgress = Math.min(1, player.scoopProgress + dt / 0.62);
        ringFrac = player.scoopProgress;
        if (player.scoopProgress >= 1) {
          player.holdingSnowball = true;
          player.scoopProgress = 0;
          audio.playSnowScoop();
          spawnSnowBurst(player.pos.clone().add(new THREE.Vector3(-Math.sin(player.yaw) * 0.7, 0.25, -Math.cos(player.yaw) * 0.7)), 8, 2.2);
          showToast('Qor olindi! Otish uchun chap tugmani bosing ❄️', 2200);
          updateHUD();
        }
      } else {
        player.scoopProgress = Math.max(0, player.scoopProgress - dt * 3);
      }
    }

    actionPrompt.classList.toggle('hidden', !showPrompt);
    ringFg.style.strokeDashoffset = String(169.6 * (1 - ringFrac));

    // 5. Realistic Santa Character & Bending-Down Animation
    player.bendAnim = THREE.MathUtils.damp(player.bendAnim, player.bending ? 1 : 0, 8, dt);
    entities.santaRoot.position.copy(player.pos);
    entities.santaRoot.rotation.y = player.yaw + Math.PI; // FBX & procedural face +Z locally

    const proc = entities.procSanta.userData;
    const walkAmp = Math.min(1, speed / 5.5) * (onIce ? 0.2 : 1.0);
    if (entities.procSanta.visible && proc.torsoPivot) {
      proc.leftLeg.rotation.x = Math.sin(player.walkPhase) * 0.52 * walkAmp;
      proc.rightLeg.rotation.x = -Math.sin(player.walkPhase) * 0.52 * walkAmp;
      proc.torsoPivot.rotation.x = player.bendAnim * 0.92 + walkAmp * 0.06;
      proc.torsoPivot.position.y = 0.85 - player.bendAnim * 0.22 + Math.abs(Math.sin(player.walkPhase)) * 0.045 * walkAmp;
      if (player.heldGift) {
        proc.leftArm.rotation.x = -1.15;
        proc.rightArm.rotation.x = -1.15;
      } else {
        proc.leftArm.rotation.x = -Math.sin(player.walkPhase) * 0.42 * walkAmp;
        proc.rightArm.rotation.x = Math.sin(player.walkPhase) * 0.42 * walkAmp;
      }
    } else if (entities.getFbxSanta()) {
      const fbx = entities.getFbxSanta();
      fbx.rotation.x = player.bendAnim * 0.72;
      fbx.position.y = Math.abs(Math.sin(player.walkPhase)) * 0.055 * walkAmp;
    }
    entities.thirdPersonGiftMount.position.set(0, 1.05 - player.bendAnim * 0.68, 0.56 + player.bendAnim * 0.34);

    // 6. Camera Rig (1st-person ↔ 3rd-person + smooth bob & bend dip!)
    const bobY = Math.sin(player.walkPhase * 2) * 0.032 * walkAmp;
    const bobX = Math.cos(player.walkPhase) * 0.02 * walkAmp;
    if (player.thirdPerson) {
      const dist = 4.6;
      _camTarget.set(player.pos.x, player.pos.y + 1.62 - player.bendAnim * 0.35, player.pos.z);
      _camDesired.set(
        _camTarget.x + Math.sin(player.yaw) * Math.cos(player.pitch) * dist,
        Math.max(getTerrainHeight(_camTarget.x, _camTarget.z) + 0.6, _camTarget.y - Math.sin(player.pitch) * dist + 0.55),
        _camTarget.z + Math.cos(player.yaw) * Math.cos(player.pitch) * dist
      );
      camera.position.lerp(_camDesired, 1 - Math.exp(-12 * dt));
      camera.lookAt(_camTarget);
      fpHands.visible = false;
      entities.santaRoot.visible = true;
    } else {
      camera.position.set(
        player.pos.x + Math.cos(player.yaw) * bobX,
        player.pos.y + 1.68 + bobY - player.bendAnim * 0.68,
        player.pos.z - Math.sin(player.yaw) * bobX
      );
      camera.rotation.order = 'YXZ';
      camera.rotation.y = player.yaw;
      camera.rotation.x = player.pitch - player.bendAnim * 0.35;
      camera.rotation.z = 0;
      fpHands.visible = true;
      fpHands.position.y = -0.02 * Math.sin(player.walkPhase * 2) * walkAmp - player.bendAnim * 0.25;
      fpHands.userData.giftMount.position.set(0, -0.18 - player.bendAnim * 0.22, -0.58 - player.bendAnim * 0.14);
      entities.santaRoot.visible = false;
    }

    // Move soft shadow frustum centered around player for razor-sharp shadows everywhere!
    moonLight.position.set(player.pos.x + 58, 76, player.pos.z - 64);
    moonLight.target.position.set(player.pos.x, 0, player.pos.z);
    moonLight.target.updateMatrixWorld();

    // Guide Compass Arrow -> nearest undelivered house (if holding gift) OR back to sleigh!
    let guideTarget = null;
    if (player.heldGift) {
      let bestH = null, bd = Infinity;
      for (const h of world.houses) {
        if (h.delivered) continue;
        const d = player.pos.distanceTo(h.doorPos);
        if (d < bd) { bd = d; bestH = h; }
      }
      if (bestH) {
        guideTarget = bestH.doorPos;
        guideText.textContent = `Uy #${bestH.id} — ${Math.round(bd)} m`;
      }
    } else if (player.deliveredCount < 21) {
      guideTarget = world.sleighSpawnPos;
      const bd = player.pos.distanceTo(world.sleighSpawnPos);
      guideText.textContent = bd < 6 ? 'Sovg‘aga chap tugma bilan bosing' : `Chang‘iga — ${Math.round(bd)} m`;
    } else {
      guideText.textContent = '2027-Yil bilan tabriklaymiz! 🎉';
    }
    if (guideTarget) {
      const targetAng = Math.atan2(player.pos.x - guideTarget.x, player.pos.z - guideTarget.z);
      const rel = targetAng - player.yaw;
      guideArrow.style.transform = `rotate(${-THREE.MathUtils.radToDeg(rel)}deg)`;
    }

    // Refresh mobile buttons gently
    if (isMobile) updateHUD();

    // Motion Blur strength (enabled ONLY when fast motion occurs = 0 GPU cost when walking!)
    const yawRate = Math.abs(player.yaw - prevYaw) / dt;
    prevYaw = player.yaw;
    const blurAmt = qualityMode === 'fast' ? 0 : Math.min(0.028, Math.max(0, (speed - 7.0) * 0.002 + yawRate * 0.003));
    motionBlurPass.enabled = blurAmt > 0.0018;
    if (motionBlurPass.enabled) {
      motionBlurPass.uniforms.uStrength.value = blurAmt;
      motionBlurPass.uniforms.uDirection.value.set(Math.min(1, yawRate * 0.25), 0);
    }
  } else {
    // Cinematic orbiting preview around Santa's Sleigh, 4 Reindeer & Grand Tree on welcome screen!
    const a = time * 0.14;
    camera.position.set(world.sleighSpawnPos.x + Math.cos(a) * 16.5 - 3, 5.2 + Math.sin(a * 0.7) * 1.1, world.sleighSpawnPos.z + Math.sin(a) * 13.5);
    camera.lookAt(world.sleighSpawnPos.x - 4.2, 1.8, world.sleighSpawnPos.z + 1.5);
    motionBlurPass.enabled = false;
  }

  // === Update Falling Snowflakes (wraps seamlessly around player!) ===
  const spAttr = snowGeo.attributes.position;
  for (let i = 0; i < snowCount; i++) {
    let x = spAttr.getX(i) + (snowVel[i * 3] + Math.sin(time * 0.5 + i) * 0.45) * dt;
    let y = spAttr.getY(i) + snowVel[i * 3 + 1] * dt;
    let z = spAttr.getZ(i) + (snowVel[i * 3 + 2] + Math.cos(time * 0.4 + i) * 0.4) * dt;
    if (y < 0) y += 44;
    if (x - player.pos.x > 70) x -= 140;
    if (x - player.pos.x < -70) x += 140;
    if (z - player.pos.z > 70) z -= 140;
    if (z - player.pos.z < -70) z += 140;
    spAttr.setXYZ(i, x, y, z);
  }
  spAttr.needsUpdate = true;

  // === Update Chimney Smoke Plumes (shared material = 0 GC stalls!) ===
  smokeTimer += dt;
  if (smokeTimer > 0.45 && smokePuffs.length < maxSmokePuffs) {
    smokeTimer = 0;
    const em = world.smokeEmitters[Math.floor(Math.random() * world.smokeEmitters.length)];
    if (em) {
      const sp = new THREE.Sprite(smokeMatShared);
      sp.position.copy(em);
      sp.scale.setScalar(0.8);
      scene.add(sp);
      smokePuffs.push({ sp, life: 3.8, maxLife: 3.8 });
    }
  }
  for (let i = smokePuffs.length - 1; i >= 0; i--) {
    const p = smokePuffs[i];
    p.life -= dt;
    if (p.life <= 0) { scene.remove(p.sp); smokePuffs.splice(i, 1); continue; }
    p.sp.position.y += 1.45 * dt;
    p.sp.position.x += 0.55 * dt;
    const prog = 1 - p.life / p.maxLife;
    p.sp.scale.setScalar(0.8 + prog * 2.9);
  }

  // === Update Sleigh Magic Dust Motes ===
  const mp = magicGeo.attributes.position;
  for (let i = 0; i < magicCount; i++) {
    let my = mp.getY(i) + (0.35 + (i % 3) * 0.12) * dt;
    if (my > 4.6) my = 0.5;
    mp.setY(i, my);
  }
  mp.needsUpdate = true;

  // === Update Physically Dropped Gifts (gravity + bounce + snow rest!) ===
  for (const dg of droppedGifts) {
    if (!dg.active || dg.settled) continue;
    dg.vel.y -= 14.5 * dt;
    dg.mesh.position.addScaledVector(dg.vel, dt);
    const gh = isOnPondIce(dg.mesh.position.x, dg.mesh.position.z)
      ? 0.04
      : getTerrainHeight(dg.mesh.position.x, dg.mesh.position.z);
    if (dg.mesh.position.y <= gh) {
      dg.mesh.position.y = gh;
      if (Math.abs(dg.vel.y) > 1.2) {
        dg.vel.y *= -0.28;
        dg.vel.x *= 0.55;
        dg.vel.z *= 0.55;
        audio.playDropItem();
        spawnSoftPuff(dg.mesh.position.clone().add(new THREE.Vector3(0, 0.12, 0)), 0xe8f3ff, 0.4, 0.6, 0.45);
      } else {
        dg.vel.set(0, 0, 0);
        dg.mesh.rotation.x = 0;
        dg.mesh.rotation.z = 0;
        dg.settled = true;
      }
    } else {
      dg.mesh.rotation.x += dg.angVel.x * dt;
      dg.mesh.rotation.y += dg.angVel.y * dt;
      dg.mesh.rotation.z += dg.angVel.z * dt;
    }
  }

  // === Update Snowballs & Real Shatter Physics ===
  for (let i = snowballs.length - 1; i >= 0; i--) {
    const sb = snowballs[i];
    sb.life -= dt;
    sb.vel.y -= 14.2 * dt;
    sb.mesh.position.addScaledVector(sb.vel, dt);
    const gh = isOnPondIce(sb.mesh.position.x, sb.mesh.position.z) ? 0.05 : getTerrainHeight(sb.mesh.position.x, sb.mesh.position.z);
    let hit = sb.mesh.position.y <= gh + 0.12;
    if (!hit) {
      // Check collision against houses, trees, cars, sleigh!
      for (const c of world.colliders) {
        if (Math.hypot(sb.mesh.position.x - c.x, sb.mesh.position.z - c.z) < c.r + 0.15 && sb.mesh.position.y < 6.0) {
          hit = true;
          break;
        }
      }
    }
    if (hit || sb.life <= 0) {
      if (hit) {
        spawnSnowBurst(sb.mesh.position, 22, 5.2);
        spawnSoftPuff(sb.mesh.position, 0xffffff, 0.9, 0.8, 0.55);
        world.stampSnowSplat(sb.mesh.position.x, sb.mesh.position.z, 0.9);
        audio.playSnowHit();
      }
      scene.remove(sb.mesh);
      snowballs.splice(i, 1);
    }
  }

  // === Update Burst Debris & Soft Puffs ===
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= dt;
    if (b.life <= 0) {
      scene.remove(b.mesh);
      bursts.splice(i, 1);
      continue;
    }
    b.vel.y -= b.grav * dt;
    b.mesh.position.addScaledVector(b.vel, dt);
    if (b.type === 'chunk') {
      b.mesh.rotation.x += dt * 7;
      b.mesh.rotation.y += dt * 5;
      if (b.mesh.position.y < 0.05) { b.mesh.position.y = 0.05; b.vel.multiplyScalar(0.3); }
    } else {
      b.mesh.scale.addScalar(dt * 0.5);
    }
  }

  // === Update 2027 Finale Fireworks & Confetti ===
  if (finaleActive) {
    fireworkTimer += dt;
    if (fireworkTimer > 1.25) { fireworkTimer = 0; launchFirework(); }
  }
  for (let i = fireworks.length - 1; i >= 0; i--) {
    const fw = fireworks[i];
    fw.life -= dt;
    if (fw.life <= 0) { scene.remove(fw.pts); fireworks.splice(i, 1); continue; }
    const fp = fw.pts.geometry.attributes.position;
    for (let k = 0; k < fw.vels.length; k++) {
      fw.vels[k].y -= 4.5 * dt;
      fw.vels[k].multiplyScalar(0.985);
      fp.setXYZ(k, fp.getX(k) + fw.vels[k].x * dt, fp.getY(k) + fw.vels[k].y * dt, fp.getZ(k) + fw.vels[k].z * dt);
    }
    fp.needsUpdate = true;
    fw.pts.material.opacity = fw.life / fw.maxLife;
  }
  for (let i = confetti.length - 1; i >= 0; i--) {
    const cf = confetti[i];
    cf.life -= dt;
    if (cf.life <= 0 || cf.mesh.position.y < 0.05) { scene.remove(cf.mesh); confetti.splice(i, 1); continue; }
    cf.mesh.position.addScaledVector(cf.vel, dt);
    cf.mesh.position.x += Math.sin(time * 3 + i) * dt * 0.7;
    cf.mesh.rotation.x += cf.spin.x * dt;
    cf.mesh.rotation.y += cf.spin.y * dt;
  }

  colorGradePass.uniforms.uTime.value = time;
  if (qualityMode === 'fast') {
    // Ultra-fast direct render path (no post-processing passes = 4x higher FPS!)
    renderer.render(scene, camera);
  } else {
    composer.render();
  }

  // Auto-FPS protection: smoothly drops quality tier if a device runs sluggishly!
  if (gameStarted) {
    fpsFrames++;
    fpsAccum += dt;
    if (fpsAccum >= 1.8) {
      const avgFps = fpsFrames / fpsAccum;
      fpsFrames = 0;
      fpsAccum = 0;
      qualLabel.textContent = `${qualityNames[qualityMode]} · ${Math.round(avgFps)}`;
      if (avgFps < 34 && qualityMode !== 'fast') {
        const next = qualityMode === 'high' ? 'med' : 'fast';
        applyQualityMode(next, false);
        showToast(`Silliq o‘yin uchun sifat avtomatik ${qualityNames[next]} ga tushirildi ⚡`, 2400);
      }
    }
  }
}

let fpsFrames = 0;
let fpsAccum = 0;
requestAnimationFrame(animate);
