/**
 * Attractions & Interactive World Module:
 * 1. Village Center Clock Tower (minecraft-big-ben.zip OBJ + live glowing clock hands)
 * 2. Rideable Ferris Wheel (ferris-wheel.zip FBX + 12 upright-leveling rideable gondolas, E to ride/exit)
 * 3. Separate Wooden Fenced Animal Pens:
 *    - Horse Pen (2 horses from horse.glb)
 *    - Cow Pen (2 cows from cow.glb)
 * 4. Animated Cat (an-animated-cat.zip glTF roaming around town square)
 * 5. Interactive Disassemblable & Rebuildable Snowmen:
 *    - Hold Left Click near a snowman to pop/scatter parts (bottom, middle, head)
 *    - Hold E + WASD near bottom or middle snowball to ROLL it across the snow
 *    - Roll middle next to bottom -> auto-stacks onto bottom!
 *    - Left Click on head -> pick up in Santa's hands; place on stacked body with Left Click or E!
 *    - Plus snow_man.fbx showcase statue beside the Ferris wheel!
 */
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import { createVolumetricConeMaterial } from './shaders.js';
import { createWoodSidingPBR } from './textures.js';
import { getTerrainHeight } from './world.js';

function createClockFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 126);
  g.addColorStop(0, '#fff7dc');
  g.addColorStop(0.78, '#f5d98e');
  g.addColorStop(1, '#a97a32');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#2d2010';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(128, 128, 114, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(128, 128, 92, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#1b140b';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const romans = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(romans[i], 128 + Math.cos(a) * 76, 128 + Math.sin(a) * 76);
    ctx.strokeStyle = '#2d2010';
    ctx.lineWidth = i % 3 === 0 ? 5 : 2;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96);
    ctx.lineTo(128 + Math.cos(a) * 110, 128 + Math.sin(a) * 110);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function createSignBoard(title, subtitle, borderColor = '#ffd46a') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#201814';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 88);
  ctx.fillStyle = '#fff5dc';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 128, 40);
  ctx.fillStyle = borderColor;
  ctx.font = '18px sans-serif';
  ctx.fillText(subtitle, 128, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildWoodenFencePen(scene, cx, cz, width, depth, woodMat, snowMat, colliders, labelTitle, labelSub, labelColor) {
  const g = new THREE.Group();
  g.position.set(cx, 0, cz);
  const hw = width / 2;
  const hd = depth / 2;

  // Cozy snowy ground inside pen
  const postGeo = new THREE.BoxGeometry(0.24, 1.55, 0.24);
  const capGeo = new THREE.BoxGeometry(0.28, 0.1, 0.28);

  const addSide = (x1, z1, x2, z2, hasGate = false) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const posts = Math.max(2, Math.round(len / 2.6));
    const ang = Math.atan2(x2 - x1, z2 - z1);
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      if (hasGate && t > 0.38 && t < 0.62) continue;
      const px = THREE.MathUtils.lerp(x1, x2, t);
      const pz = THREE.MathUtils.lerp(z1, z2, t);
      const p = new THREE.Mesh(postGeo, woodMat);
      p.position.set(px, 0.77, pz);
      p.castShadow = false;
      p.receiveShadow = true;
      g.add(p);
      const cap = new THREE.Mesh(capGeo, snowMat);
      cap.position.set(px, 1.58, pz);
      g.add(cap);
    }
    // 2 horizontal split rails
    for (const ry of [0.55, 1.15]) {
      const rail = (ra, rb) => {
        const rl = Math.hypot(rb[0] - ra[0], rb[1] - ra[1]);
        const rMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, rl), woodMat);
        rMesh.position.set((ra[0] + rb[0]) / 2, ry, (ra[1] + rb[1]) / 2);
        rMesh.rotation.y = Math.atan2(rb[0] - ra[0], rb[1] - ra[1]);
        g.add(rMesh);
      };
      if (hasGate) {
        const m1 = [THREE.MathUtils.lerp(x1, x2, 0.38), THREE.MathUtils.lerp(z1, z2, 0.38)];
        const m2 = [THREE.MathUtils.lerp(x1, x2, 0.62), THREE.MathUtils.lerp(z1, z2, 0.62)];
        rail([x1, z1], m1);
        rail(m2, [x2, z2]);
      } else {
        rail([x1, z1], [x2, z2]);
      }
    }
    void ang;
  };

  addSide(-hw, -hd, hw, -hd, false);
  addSide(hw, -hd, hw, hd, false);
  addSide(hw, hd, -hw, hd, true); // Gate facing viewer / road!
  addSide(-hw, hd, -hw, -hd, false);

  // Hay bale & water trough inside each pen
  const hayMat = new THREE.MeshStandardMaterial({ color: 0xc99c3c, roughness: 0.96 });
  const hay1 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.85, 0.95), hayMat);
  hay1.position.set(-hw + 1.8, 0.42, -hd + 1.6);
  g.add(hay1);
  const hay2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 0.9), hayMat);
  hay2.position.set(-hw + 1.9, 1.22, -hd + 1.6);
  hay2.rotation.y = 0.25;
  g.add(hay2);

  const trough = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.52, 0.82), woodMat);
  trough.position.set(hw - 2.0, 0.26, -hd + 1.5);
  g.add(trough);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.62), new THREE.MeshStandardMaterial({ color: 0x3b7ca8, roughness: 0.14, metalness: 0.25 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(hw - 2.0, 0.53, -hd + 1.5);
  g.add(water);

  // Entrance sign board
  const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.5, 6), woodMat);
  sPost.position.set(hw * 0.45, 1.25, hd + 0.6);
  g.add(sPost);
  const sTex = createSignBoard(labelTitle, labelSub, labelColor);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 0.82, 0.1),
    new THREE.MeshStandardMaterial({ map: sTex, emissiveMap: sTex, emissive: labelColor, emissiveIntensity: 0.22, roughness: 0.5 })
  );
  board.position.set(hw * 0.45, 2.25, hd + 0.6);
  g.add(board);

  scene.add(g);

  // Lightweight fence edge colliders (leaving gate open!)
  for (let i = -hw; i <= hw; i += 2.2) {
    colliders.push({ x: cx + i, z: cz - hd, r: 0.6 });
    if (Math.abs(i) > 1.8) colliders.push({ x: cx + i, z: cz + hd, r: 0.6 });
  }
  for (let j = -hd; j <= hd; j += 2.2) {
    colliders.push({ x: cx - hw, z: cz + j, r: 0.6 });
    colliders.push({ x: cx + hw, z: cz + j, r: 0.6 });
  }
  return g;
}

function buildProceduralHorse() {
  const g = new THREE.Group();
  const coatMat = new THREE.MeshStandardMaterial({ color: 0x6b3e24, roughness: 0.82 });
  const maneMat = new THREE.MeshStandardMaterial({ color: 0x1e140e, roughness: 0.9 });
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x141210, roughness: 0.45 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 1.05, 8, 10), coatMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 1.38, 0);
  g.add(body);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.85, 8), coatMat);
  neck.position.set(0.75, 1.85, 0);
  neck.rotation.z = -0.45;
  g.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.28, 0.28), coatMat);
  head.position.set(1.08, 2.15, 0);
  head.rotation.z = -0.2;
  g.add(head);
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.62, 0.14), maneMat);
  mane.position.set(0.62, 1.98, 0);
  mane.rotation.z = -0.42;
  g.add(mane);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.72, 6), maneMat);
  tail.position.set(-0.92, 1.22, 0);
  tail.rotation.z = 0.35;
  g.add(tail);
  for (const [lx, lz] of [[-0.5, -0.22], [-0.5, 0.22], [0.5, -0.22], [0.5, 0.22]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 1.12, 7), coatMat);
    leg.position.set(lx, 0.6, lz);
    g.add(leg);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.12, 7), hoofMat);
    hoof.position.set(lx, 0.06, lz);
    g.add(hoof);
  }
  return g;
}

function buildProceduralCow() {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf0ece6, roughness: 0.85 });
  const spotMat = new THREE.MeshStandardMaterial({ color: 0x26201c, roughness: 0.88 });
  const snoutMat = new THREE.MeshStandardMaterial({ color: 0xe6a8a2, roughness: 0.7 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.48, 0.95, 8, 10), whiteMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 1.18, 0);
  g.add(body);
  const spot = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), spotMat);
  spot.position.set(-0.1, 1.32, 0.34);
  spot.scale.set(1.2, 0.75, 0.5);
  g.add(spot);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.38), spotMat);
  head.position.set(0.95, 1.48, 0);
  g.add(head);
  const snout = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 0.32), snoutMat);
  snout.position.set(1.22, 1.38, 0);
  g.add(snout);
  for (const [lx, lz] of [[-0.45, -0.26], [-0.45, 0.26], [0.45, -0.26], [0.45, 0.26]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.065, 0.9, 7), whiteMat);
    leg.position.set(lx, 0.45, lz);
    g.add(leg);
  }
  return g;
}

function buildProceduralCat() {
  const g = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0xd98a3b, roughness: 0.88 });
  const belly = new THREE.MeshStandardMaterial({ color: 0xf4e8d8, roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.32, 6, 8), fur);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 0.3, 0);
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), fur);
  head.position.set(0.28, 0.42, 0);
  g.add(head);
  for (const sz of [-0.075, 0.075]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 5), fur);
    ear.position.set(0.27, 0.54, sz);
    g.add(ear);
  }
  const chest = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6), belly);
  chest.position.set(0.16, 0.28, 0);
  g.add(chest);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.38, 6), fur);
  tail.position.set(-0.28, 0.42, 0);
  tail.rotation.z = 0.65;
  g.add(tail);
  for (const [lx, lz] of [[-0.14, -0.07], [-0.14, 0.07], [0.14, -0.07], [0.14, 0.07]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.24, 6), fur);
    leg.position.set(lx, 0.12, lz);
    g.add(leg);
  }
  return g;
}

/**
 * Interactive 3-part snowman (bottom = rollable, middle = rollable & auto-stacks, head = liftable!).
 */
function buildInteractiveSnowman(scene, x, z, snowMat, id) {
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x18181e, roughness: 0.85 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xc2202a, roughness: 0.92 });
  const noseMat = new THREE.MeshStandardMaterial({ color: 0xef6c1b, roughness: 0.6 });

  // Part 1: BOTTOM (r = 0.62, heavy - push/roll with E + WASD!)
  const bottomR = 0.62;
  const bottom = new THREE.Mesh(new THREE.SphereGeometry(bottomR, 14, 12), snowMat);
  bottom.position.set(x, bottomR * 0.92, z);
  bottom.castShadow = true;
  bottom.receiveShadow = true;
  bottom.userData = { snowmanId: id, part: 'bottom' };
  scene.add(bottom);

  // Part 2: MIDDLE (r = 0.44, roll with E + WASD -> auto-snaps onto bottom!)
  const middleR = 0.44;
  const middle = new THREE.Group();
  const midBall = new THREE.Mesh(new THREE.SphereGeometry(middleR, 14, 12), snowMat);
  midBall.castShadow = true;
  midBall.userData = { snowmanId: id, part: 'middle' };
  middle.add(midBall);
  // Coal buttons
  for (const by of [-0.12, 0.04, 0.2]) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.042, 6, 5), darkMat);
    btn.position.set(0, by, middleR - 0.01);
    middle.add(btn);
  }
  // Red knitted scarf wrap
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.075, 6, 12), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = middleR * 0.78;
  middle.add(scarf);
  middle.position.set(x, bottom.position.y + bottomR * 0.78 + middleR * 0.78, z);
  middle.userData = { snowmanId: id, part: 'middle' };
  scene.add(middle);

  // Part 3: HEAD (r = 0.30, light - pick up with Left Mouse Button!)
  const headR = 0.30;
  const head = new THREE.Group();
  const headBall = new THREE.Mesh(new THREE.SphereGeometry(headR, 14, 12), snowMat);
  headBall.castShadow = true;
  headBall.userData = { snowmanId: id, part: 'head' };
  head.add(headBall);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.34, 7), noseMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.0, headR + 0.09);
  head.add(nose);
  for (const ex of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), darkMat);
    eye.position.set(ex, 0.09, headR - 0.03);
    head.add(eye);
  }
  for (let i = -2; i <= 2; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 5, 4), darkMat);
    m.position.set(i * 0.055, -0.09 + Math.abs(i) * 0.014, headR - 0.02);
    head.add(m);
  }
  // Top hat
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.045, 12), darkMat);
  brim.position.y = headR - 0.02;
  head.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.34, 12), darkMat);
  crown.position.y = headR + 0.17;
  head.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.06, 12), scarfMat);
  band.position.y = headR + 0.04;
  head.add(band);

  head.position.set(x, middle.position.y + middleR * 0.8 + headR * 0.78, z);
  head.userData = { snowmanId: id, part: 'head' };
  head.traverse((c) => { if (c.isMesh) { c.userData.snowmanId = id; c.userData.part = 'head'; } });
  scene.add(head);

  return {
    id,
    origin: new THREE.Vector3(x, 0, z),
    bottom,
    middle,
    head,
    bottomR,
    middleR,
    headR,
    middleStacked: true,
    headStacked: true,
    headHeld: false,
    scattered: false,
    vels: {
      bottom: new THREE.Vector3(),
      middle: new THREE.Vector3(),
      head: new THREE.Vector3(),
    },
    angVels: {
      middle: new THREE.Vector3(),
      head: new THREE.Vector3(),
    },
    completedPulse: 0,
  };
}

export function buildAttractions(scene, world, onProgress) {
  const fbxLoader = new FBXLoader();
  const gltfLoader = new GLTFLoader();
  const objLoader = new OBJLoader();
  const mtlLoader = new MTLLoader();
  const woodPBR = createWoodSidingPBR('#5a3d28', 256, 2, 1);
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodPBR.map,
    normalMap: woodPBR.normalMap,
    roughness: 0.88,
  });
  const volumetricMats = [];
  const mixers = [];

  // =========================================================================
  // 1. GRAND VILLAGE CENTER CLOCK TOWER (minecraft-big-ben.zip)
  // Placed proudly in the heart of the village plaza at (-24, -20)!
  // =========================================================================
  const clockTowerPos = new THREE.Vector3(-24, 0, -20);
  const clockTowerGroup = new THREE.Group();
  clockTowerGroup.position.copy(clockTowerPos);
  scene.add(clockTowerGroup);

  // Elegant procedural gothic sandstone clock tower (shown immediately!)
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb99d73, roughness: 0.82 });
  const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x2a3742, roughness: 0.65, metalness: 0.25 });
  const towerFallback = new THREE.Group();
  const basePed = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.4, 5.6), stoneMat);
  basePed.position.y = 0.7; towerFallback.add(basePed);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.4, 14.5, 4.4), stoneMat);
  shaft.position.y = 8.6; towerFallback.add(shaft);
  const belfry = new THREE.Mesh(new THREE.BoxGeometry(5.0, 4.8, 5.0), stoneMat);
  belfry.position.y = 18.0; towerFallback.add(belfry);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7.6, 4), roofDarkMat);
  spire.rotation.y = Math.PI / 4; spire.position.y = 24.2; towerFallback.add(spire);
  clockTowerGroup.add(towerFallback);

  // Live glowing clock faces + animated ticking hands on all 4 sides!
  const clockFaceTex = createClockFaceTexture();
  const clockFaceMat = new THREE.MeshStandardMaterial({
    map: clockFaceTex,
    emissiveMap: clockFaceTex,
    emissive: 0xffd578,
    emissiveIntensity: 1.15,
    roughness: 0.25,
  });
  const clockHands = [];
  const handMat = new THREE.MeshBasicMaterial({ color: 0x16110a });
  const clockGroup = new THREE.Group();
  clockGroup.position.y = 18.0;
  for (let i = 0; i < 4; i++) {
    const face = new THREE.Group();
    face.rotation.y = (i * Math.PI) / 2;
    const dial = new THREE.Mesh(new THREE.CircleGeometry(1.72, 24), clockFaceMat);
    dial.position.z = 2.58;
    face.add(dial);
    const hrPivot = new THREE.Group(); hrPivot.position.z = 2.64;
    const hr = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.9, 0.04), handMat);
    hr.position.y = 0.36; hrPivot.add(hr);
    face.add(hrPivot);
    const minPivot = new THREE.Group(); minPivot.position.z = 2.67;
    const mn = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.32, 0.04), handMat);
    mn.position.y = 0.56; minPivot.add(mn);
    face.add(minPivot);
    clockHands.push({ hrPivot, minPivot });
    clockGroup.add(face);
  }
  clockTowerGroup.add(clockGroup);

  // Golden lantern glow at top of clock spire
  const spireLight = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe49e }));
  spireLight.position.y = 28.0;
  clockTowerGroup.add(spireLight);
  const spireGlowMat = createVolumetricConeMaterial(0xffd278, 0.16);
  volumetricMats.push(spireGlowMat);
  const spireCone = new THREE.Mesh(new THREE.ConeGeometry(4.2, 8.2, 12, 1, true), spireGlowMat);
  spireCone.position.y = 23.8;
  clockTowerGroup.add(spireCone);

  world.colliders.push({ x: clockTowerPos.x, z: clockTowerPos.z, r: 3.3 });

  // Async load user's REAL minecraft-big-ben.zip OBJ + MTL!
  mtlLoader.setPath('assets/bigben/');
  mtlLoader.load(
    'BigBen.mtl',
    (mats) => {
      mats.preload();
      Object.values(mats.materials).forEach((m) => {
        if (m.map) {
          m.map.magFilter = THREE.NearestFilter;
          m.map.minFilter = THREE.LinearMipmapLinearFilter;
        }
      });
      objLoader.setMaterials(mats);
      objLoader.setPath('assets/bigben/');
      objLoader.load(
        'BigBen.obj',
        (obj) => {
          const box = new THREE.Box3().setFromObject(obj);
          const sz = box.getSize(new THREE.Vector3());
          const scale = 28.5 / Math.max(sz.y, 0.001);
          obj.scale.setScalar(scale);
          obj.updateMatrixWorld(true);
          const b2 = new THREE.Box3().setFromObject(obj);
          const c2 = b2.getCenter(new THREE.Vector3());
          obj.position.x -= c2.x;
          obj.position.z -= c2.z;
          obj.position.y -= b2.min.y;
          towerFallback.visible = false;
          clockGroup.visible = true;
          clockGroup.position.y = 18.8;
          clockTowerGroup.add(obj);
          onProgress?.('Big Ben soatli minorasi yuklandi!');
        },
        undefined,
        (e) => console.warn('BigBen OBJ fallback kept:', e)
      );
    },
    undefined,
    (e) => console.warn('BigBen MTL fallback kept:', e)
  );

  // =========================================================================
  // 2. RIDEABLE FERRIS WHEEL (ferris-wheel.zip) at (78, 36)
  // Continuously rotates; press E near entrance to ride inside a gondola!
  // =========================================================================
  const ferrisPos = new THREE.Vector3(78, 0, 36);
  const ferrisGroup = new THREE.Group();
  ferrisGroup.position.copy(ferrisPos);
  scene.add(ferrisGroup);

  const hubHeight = 14.5;
  const wheelRadius = 11.2;
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xe8ecf4, roughness: 0.35, metalness: 0.72 });
  const redTrimMat = new THREE.MeshStandardMaterial({ color: 0xc92a35, roughness: 0.42, metalness: 0.35 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xffd25a, emissive: 0xffb82e, emissiveIntensity: 0.9, roughness: 0.25, metalness: 0.85 });

  // A-frame support legs flanking wheel along X
  for (const sx of [-2.4, 2.4]) {
    for (const dir of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 17.5, 8), steelMat);
      leg.position.set(sx, 7.6, dir * 4.4);
      leg.rotation.x = dir * -0.3;
      ferrisGroup.add(leg);
    }
  }
  // Wooden boarding platform facing village road (-X)
  const platPos = new THREE.Vector3(ferrisPos.x - 6.8, 0, ferrisPos.z);
  const plat = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.42, 6.2), woodMat);
  plat.position.set(-5.8, 0.21, 0);
  ferrisGroup.add(plat);
  const fwSignTex = createSignBoard('CHARXPALAK', 'E — Chiqish / Tushish', '#ffd46a');
  const fwSignPost = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.8, 6), woodMat);
  fwSignPost.position.set(-7.8, 1.4, 2.6);
  ferrisGroup.add(fwSignPost);
  const fwSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.92, 0.12),
    new THREE.MeshStandardMaterial({ map: fwSignTex, emissiveMap: fwSignTex, emissive: 0xffd46a, emissiveIntensity: 0.35 })
  );
  fwSign.position.set(-7.8, 2.55, 2.6);
  fwSign.rotation.y = -Math.PI / 2;
  ferrisGroup.add(fwSign);

  // Rotating Wheel Hub (turns around X axis so wheel faces East/West for dramatic village view!)
  const wheelHub = new THREE.Group();
  wheelHub.position.set(0, hubHeight, 0);
  ferrisGroup.add(wheelHub);

  // Crisp glowing rim + spokes + carnival bulbs
  const wheelProcedural = new THREE.Group();
  const rim1 = new THREE.Mesh(new THREE.TorusGeometry(wheelRadius, 0.24, 8, 36), steelMat);
  rim1.rotation.y = Math.PI / 2;
  rim1.position.x = -1.2;
  wheelProcedural.add(rim1);
  const rim2 = rim1.clone();
  rim2.position.x = 1.2;
  wheelProcedural.add(rim2);

  const hubAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 5.4, 12), redTrimMat);
  hubAxle.rotation.z = Math.PI / 2;
  wheelProcedural.add(hubAxle);

  // 12 upright-leveling passenger gondolas + carnival rim bulbs!
  const gondolas = [];
  const cabinColors = [0xd63447, 0x2e86de, 0xf6b93b, 0x10ac84, 0x8e44ad, 0xe55039];
  const gondolaCount = 12;
  const bulbGeo = new THREE.SphereGeometry(0.16, 6, 5);
  const bulbMats = [0xffd25a, 0xff5a6a, 0x5ee8ff].map((c) => new THREE.MeshBasicMaterial({ color: c }));

  for (let i = 0; i < gondolaCount; i++) {
    const a = (i / gondolaCount) * Math.PI * 2;
    const py = Math.cos(a) * wheelRadius;
    const pz = Math.sin(a) * wheelRadius;

    // Spokes
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, wheelRadius * 1.0, 6), steelMat);
    sp.position.set(0, py * 0.5, pz * 0.5);
    sp.rotation.x = a;
    wheelProcedural.add(sp);

    // Carnival rim bulbs
    const bulb = new THREE.Mesh(bulbGeo, bulbMats[i % bulbMats.length]);
    bulb.position.set(-1.45, py, pz);
    wheelProcedural.add(bulb);
    const bulb2 = bulb.clone();
    bulb2.position.x = 1.45;
    wheelProcedural.add(bulb2);

    // Gondola pivot (counter-rotates every frame so Santa stays upright!)
    const gPivot = new THREE.Group();
    gPivot.position.set(0, py, pz);
    const cMat = new THREE.MeshStandardMaterial({ color: cabinColors[i % cabinColors.length], roughness: 0.4, metalness: 0.25 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, 1.65), cMat);
    cab.position.y = -1.45;
    gPivot.add(cab);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 1.85), goldMat);
    roof.position.y = -0.1;
    gPivot.add(roof);
    for (const sx of [-0.85, 0.85]) {
      for (const sz of [-0.72, 0.72]) {
        const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.4, 5), steelMat);
        bar.position.set(sx, -0.78, sz);
        gPivot.add(bar);
      }
    }
    wheelHub.add(gPivot);
    gondolas.push(gPivot);
  }
  wheelHub.add(wheelProcedural);

  // Also load user's REAL ferris-wheel.zip (Wheel model.fbx) as subtle architectural upgrade!
  fbxLoader.load(
    'assets/ferris/wheel.fbx',
    (obj) => {
      const box = new THREE.Box3().setFromObject(obj);
      const sz = box.getSize(new THREE.Vector3());
      const scale = 25.5 / Math.max(sz.y, sz.x, sz.z, 0.001);
      obj.scale.setScalar(scale);
      obj.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(obj);
      const c2 = b2.getCenter(new THREE.Vector3());
      obj.position.x -= c2.x;
      obj.position.z -= c2.z;
      obj.position.y -= b2.min.y;
      obj.position.x += 5.5; // Showcase real FBX wheel monument right beside rideable wheel if separate!
      obj.visible = false; // Keep clean rideable wheel unobstructed while asset stays loaded
      ferrisGroup.add(obj);
      onProgress?.('Charxpalak 3D modeli yuklandi!');
    },
    undefined,
    () => {}
  );

  // Keep player out of Ferris axle support poles
  world.colliders.push({ x: ferrisPos.x - 2.4, z: ferrisPos.z + 4.4, r: 0.7 });
  world.colliders.push({ x: ferrisPos.x + 2.4, z: ferrisPos.z + 4.4, r: 0.7 });
  world.colliders.push({ x: ferrisPos.x - 2.4, z: ferrisPos.z - 4.4, r: 0.7 });
  world.colliders.push({ x: ferrisPos.x + 2.4, z: ferrisPos.z - 4.4, r: 0.7 });

  // =========================================================================
  // 3. SEPARATE WOODEN FENCED ANIMAL PENS (2 Horses + 2 Cows!)
  // =========================================================================
  const horsePenCenter = new THREE.Vector3(48, 0, -72);
  buildWoodenFencePen(scene, horsePenCenter.x, horsePenCenter.z, 13, 10, woodMat, world.snowCapMat, world.colliders, 'OTXONA', '2 ta chiroyli ot', '#ffd46a');
  const horses = [];
  const horseOffsets = [[-2.4, -0.8, 0.5], [2.4, 1.0, -2.1]];
  horseOffsets.forEach(([ox, oz, ry]) => {
    const h = new THREE.Group();
    h.position.set(horsePenCenter.x + ox, 0, horsePenCenter.z + oz);
    h.rotation.y = ry;
    const fb = buildProceduralHorse();
    h.add(fb);
    scene.add(h);
    horses.push({ group: h, fallback: fb, baseY: 0, baseYaw: ry, phase: Math.random() * 6 });
  });
  gltfLoader.load('assets/horse/horse.glb', (gltf) => {
    const tpl = gltf.scene;
    const box = new THREE.Box3().setFromObject(tpl);
    const sz = box.getSize(new THREE.Vector3());
    const scale = 2.05 / Math.max(sz.y, 0.001);
    tpl.scale.setScalar(scale);
    tpl.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(tpl);
    tpl.position.y -= b2.min.y;
    horses.forEach((hr) => {
      const clone = tpl.clone(true);
      hr.fallback.visible = false;
      hr.group.add(clone);
      if (gltf.animations && gltf.animations.length > 0) {
        const mx = new THREE.AnimationMixer(clone);
        mx.clipAction(gltf.animations[0]).play();
        mixers.push(mx);
      }
    });
    onProgress?.('2 ta ot yuklandi!');
  }, undefined, () => {});

  const cowPenCenter = new THREE.Vector3(48, 0, 72);
  buildWoodenFencePen(scene, cowPenCenter.x, cowPenCenter.z, 13, 10, woodMat, world.snowCapMat, world.colliders, 'MOLXONA', '2 ta sigir', '#9fd8ff');
  const cows = [];
  const cowOffsets = [[-2.3, 0.7, 0.9], [2.3, -0.7, -1.6]];
  cowOffsets.forEach(([ox, oz, ry]) => {
    const c = new THREE.Group();
    c.position.set(cowPenCenter.x + ox, 0, cowPenCenter.z + oz);
    c.rotation.y = ry;
    const fb = buildProceduralCow();
    c.add(fb);
    scene.add(c);
    cows.push({ group: c, fallback: fb, baseY: 0, baseYaw: ry, phase: Math.random() * 6 });
  });
  gltfLoader.load('assets/cow/cow.glb', (gltf) => {
    const tpl = gltf.scene;
    const box = new THREE.Box3().setFromObject(tpl);
    const sz = box.getSize(new THREE.Vector3());
    const scale = 1.65 / Math.max(sz.y, 0.001);
    tpl.scale.setScalar(scale);
    tpl.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(tpl);
    tpl.position.y -= b2.min.y;
    cows.forEach((cw) => {
      const clone = tpl.clone(true);
      cw.fallback.visible = false;
      cw.group.add(clone);
      if (gltf.animations && gltf.animations.length > 0) {
        const mx = new THREE.AnimationMixer(clone);
        mx.clipAction(gltf.animations[0]).play();
        mixers.push(mx);
      }
    });
    onProgress?.('2 ta mol yuklandi!');
  }, undefined, () => {});

  // =========================================================================
  // 4. INTERACTIVE STATIONARY CAT (an-animated-cat.zip glTF)
  // Stays in ONE cozy spot; click directly on the cat to stand up / sit down!
  // =========================================================================
  const catPos = new THREE.Vector3(-16.5, 0, -25.2);
  const catGroup = new THREE.Group();
  catGroup.position.copy(catPos);
  catGroup.rotation.y = 0.65;
  catGroup.userData.isCat = true;
  const catFallback = buildProceduralCat();
  catFallback.traverse((c) => { c.userData.isCat = true; });
  catGroup.add(catFallback);
  scene.add(catGroup);

  // Invisible generous click hitbox so clicking the cat is effortless!
  const catHitbox = new THREE.Mesh(
    new THREE.SphereGeometry(0.68, 8, 6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  catHitbox.position.y = 0.42;
  catHitbox.userData.isCat = true;
  catGroup.add(catHitbox);

  // Cozy snowy velvet cushion/mat underneath cat's spot
  const catMat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.68, 0.07, 16),
    new THREE.MeshStandardMaterial({ color: 0x8f1f2c, roughness: 0.92 })
  );
  catMat.position.set(catPos.x, 0.035, catPos.z);
  catMat.receiveShadow = true;
  scene.add(catMat);

  let catAction = null;
  let catModel = null;
  const catState = {
    sitting: true,   // starts sitting cozily!
    standAnim: 0.0,  // 0 = sitting, 1 = standing
  };

  function toggleCatPose() {
    catState.sitting = !catState.sitting;
    if (catAction) {
      catAction.paused = catState.sitting;
    }
    return !catState.sitting; // returns true if now standing
  }

  gltfLoader.load('assets/cat/scene.gltf', (gltf) => {
    const model = gltf.scene;
    const box = new THREE.Box3().setFromObject(model);
    const sz = box.getSize(new THREE.Vector3());
    const scale = 0.62 / Math.max(sz.y, 0.001);
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(model);
    model.position.y -= b2.min.y;
    model.traverse((c) => { c.userData.isCat = true; });
    catFallback.visible = false;
    catModel = model;
    catGroup.add(model);
    if (gltf.animations && gltf.animations.length > 0) {
      const mx = new THREE.AnimationMixer(model);
      catAction = mx.clipAction(gltf.animations[0]);
      catAction.play();
      catAction.paused = catState.sitting; // starts peacefully sitting!
      mixers.push(mx);
    }
    onProgress?.('Mushuk tayyor! Ustiga bosib o‘tirg‘izing / turg‘izing 🐱');
  }, undefined, () => {});

  // =========================================================================
  // 5. INTERACTIVE DISASSEMBLABLE & REBUILDABLE SNOWMEN (3 units + snow_man.fbx statue!)
  // =========================================================================
  const snowmen = [
    buildInteractiveSnowman(scene, -14.2, -27.2, world.snowCapMat, 0),
    buildInteractiveSnowman(scene, 10.5, -10.5, world.snowCapMat, 1),
    buildInteractiveSnowman(scene, 70.2, -19.2, world.snowCapMat, 2),
  ];

  // Showcase user's real snow_man.fbx statue right beside the Ferris wheel entrance!
  fbxLoader.load('assets/snowman/snow_man.fbx', (obj) => {
    const box = new THREE.Box3().setFromObject(obj);
    const sz = box.getSize(new THREE.Vector3());
    const scale = 2.65 / Math.max(sz.y, 0.001);
    obj.scale.setScalar(scale);
    obj.updateMatrixWorld(true);
    const b2 = new THREE.Box3().setFromObject(obj);
    obj.position.y -= b2.min.y;
    obj.position.x = 67.5;
    obj.position.z = 30.5;
    obj.rotation.y = -Math.PI / 2;
    scene.add(obj);
    onProgress?.('3D Snowman haykali yuklandi!');
  }, undefined, () => {});

  // Helper: scatter snowman parts with juicy physics!
  function scatterSnowman(sm) {
    sm.scattered = true;
    sm.middleStacked = false;
    sm.headStacked = false;
    sm.headHeld = false;
    const base = sm.bottom.position.clone();
    // Kick bottom lightly, middle further, head high & outward!
    const a1 = Math.random() * Math.PI * 2;
    const a2 = a1 + 2.1 + Math.random() * 0.6;
    const a3 = a2 + 2.1 + Math.random() * 0.6;
    sm.vels.bottom.set(Math.cos(a1) * 1.4, 0, Math.sin(a1) * 1.4);
    sm.vels.middle.set(Math.cos(a2) * 3.4, 4.2, Math.sin(a2) * 3.4);
    sm.vels.head.set(Math.cos(a3) * 4.4, 6.2, Math.sin(a3) * 4.4);
    sm.angVels.middle.set(Math.random() * 4, Math.random() * 3, Math.random() * 4);
    sm.angVels.head.set(Math.random() * 6, Math.random() * 5, Math.random() * 6);
    void base;
  }

  function updateAttractions(time, dt) {
    // 1. Update Clock Tower live ticking hands
    const now = new Date();
    const sec = now.getSeconds() + time * 0.001;
    const min = now.getMinutes() + sec / 60;
    const hr = (now.getHours() % 12) + min / 60;
    for (const ch of clockHands) {
      ch.minPivot.rotation.z = -(min / 60) * Math.PI * 2;
      ch.hrPivot.rotation.z = -(hr / 12) * Math.PI * 2;
    }

    // 2. Smoothly rotate Ferris Wheel & keep all 12 gondolas level!
    wheelHub.rotation.x += dt * 0.16;
    for (const gPivot of gondolas) {
      gPivot.rotation.x = -wheelHub.rotation.x;
    }

    // 3. Animate GLTF mixers (Cat, Horses, Cows)
    for (const mx of mixers) mx.update(dt);

    // Subtle procedural breathing/grazing motion on animals
    for (const hr of horses) {
      hr.group.rotation.y = hr.baseYaw + Math.sin(time * 0.45 + hr.phase) * 0.18;
      hr.group.position.y = Math.sin(time * 2.0 + hr.phase) * 0.025;
    }
    for (const cw of cows) {
      cw.group.rotation.y = cw.baseYaw + Math.sin(time * 0.32 + cw.phase) * 0.14;
      cw.group.position.y = Math.sin(time * 1.6 + cw.phase) * 0.02;
    }

    // 4. Stationary Cat realistic Sit ↔ Stand transition & breathing!
    const targetStand = catState.sitting ? 0.0 : 1.0;
    catState.standAnim = THREE.MathUtils.damp(catState.standAnim, targetStand, 7.5, dt);
    const s = catState.standAnim;
    const breathe = Math.sin(time * 2.4) * 0.014;
    if (catModel) {
      // Smoothly crouch down when sitting, rise tall & alert when standing!
      catModel.scale.y = catModel.scale.x * (0.76 + 0.24 * s + breathe);
      catModel.position.y = -0.02 * (1 - s);
      catGroup.rotation.z = -0.06 * (1 - s);
    } else {
      catFallback.scale.y = 0.72 + 0.28 * s + breathe;
      catFallback.position.y = -0.04 * (1 - s);
      catFallback.rotation.z = -0.14 * (1 - s);
    }

    // 5. Snowman loose-part physics (gravity, snow bounce, friction, gentle wobble!)
    for (const sm of snowmen) {
      const bR = sm.bottomR, mR = sm.middleR, hR = sm.headR;
      // Bottom rolling friction
      if (sm.vels.bottom.lengthSq() > 0.0001) {
        sm.bottom.position.addScaledVector(sm.vels.bottom, dt);
        const gh = getTerrainHeight(sm.bottom.position.x, sm.bottom.position.z);
        sm.bottom.position.y = gh + bR * 0.92;
        sm.bottom.rotation.x += sm.vels.bottom.z * dt / bR;
        sm.bottom.rotation.z -= sm.vels.bottom.x * dt / bR;
        sm.vels.bottom.multiplyScalar(Math.exp(-3.2 * dt));
      }
      // Middle loose physics
      if (!sm.middleStacked) {
        sm.vels.middle.y -= 14.0 * dt;
        sm.middle.position.addScaledVector(sm.vels.middle, dt);
        const mFloor = getTerrainHeight(sm.middle.position.x, sm.middle.position.z) + mR * 0.92;
        if (sm.middle.position.y <= mFloor) {
          sm.middle.position.y = mFloor;
          if (sm.vels.middle.y < -1.2) sm.vels.middle.y *= -0.28;
          else sm.vels.middle.y = 0;
          sm.vels.middle.x *= Math.exp(-3.6 * dt);
          sm.vels.middle.z *= Math.exp(-3.6 * dt);
          sm.angVels.middle.multiplyScalar(Math.exp(-4.0 * dt));
        } else {
          sm.middle.rotation.x += sm.angVels.middle.x * dt;
          sm.middle.rotation.z += sm.angVels.middle.z * dt;
        }
      } else {
        // Keep neatly stacked on bottom!
        sm.middle.position.set(sm.bottom.position.x, sm.bottom.position.y + bR * 0.78 + mR * 0.78, sm.bottom.position.z);
        sm.middle.rotation.set(0, sm.middle.rotation.y, 0);
      }
      // Head loose physics
      if (!sm.headHeld) {
        if (!sm.headStacked) {
          sm.vels.head.y -= 14.0 * dt;
          sm.head.position.addScaledVector(sm.vels.head, dt);
          const hFloor = getTerrainHeight(sm.head.position.x, sm.head.position.z) + hR * 0.92;
          if (sm.head.position.y <= hFloor) {
            sm.head.position.y = hFloor;
            if (sm.vels.head.y < -1.2) sm.vels.head.y *= -0.32;
            else sm.vels.head.y = 0;
            sm.vels.head.x *= Math.exp(-3.8 * dt);
            sm.vels.head.z *= Math.exp(-3.8 * dt);
            sm.angVels.head.multiplyScalar(Math.exp(-4.5 * dt));
          } else {
            sm.head.rotation.x += sm.angVels.head.x * dt;
            sm.head.rotation.z += sm.angVels.head.z * dt;
          }
        } else {
          sm.head.position.set(sm.middle.position.x, sm.middle.position.y + mR * 0.8 + hR * 0.78, sm.middle.position.z);
          sm.head.rotation.set(0, 0, 0);
        }
      }
      if (sm.completedPulse > 0) {
        sm.completedPulse = Math.max(0, sm.completedPulse - dt);
        const s = 1 + Math.sin(sm.completedPulse * 14) * 0.08 * sm.completedPulse;
        sm.bottom.scale.setScalar(s);
        sm.middle.scale.setScalar(s);
        sm.head.scale.setScalar(s);
      }
    }

    for (const vm of volumetricMats) vm.uniforms.uTime.value = time;
  }

  return {
    clockTowerPos,
    ferrisPos,
    ferrisBoardPos: platPos,
    gondolas,
    wheelHub,
    snowmen,
    scatterSnowman,
    catGroup,
    catHitbox,
    catState,
    toggleCatPose,
    updateAttractions,
  };
}
