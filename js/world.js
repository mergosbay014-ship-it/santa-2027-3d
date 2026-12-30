/**
 * Expansive Snowy Mountain Village Builder
 * Includes:
 * - Encircling snow-capped mountain ring with rocky granite strata
 * - Plowed asphalt boulevard & outer loop road with crosswalks and 4 working traffic lights
 * - Exactly 21 unique realistic houses (siding/brick/stucco, snow roofs, icicles, chimneys+smoke, glowing windows, porches, wreaths, door plaques)
 * - Decorated realistic Christmas Trees (Archana) beside every house + Grand Square Tree (wind physics sway!)
 * - Frozen Pond outside the village edge with REAL-TIME PLANAR REFLECTION + SSS scratched ice + wooden dock
 * - Dynamic persistent footprints & snowball splat world canvas texture
 * - Streetlamps with volumetric light cones, snowmen, benches, fences & festive street arches
 */
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import {
  createSnowPBR,
  createAsphaltPBR,
  createBrickPBR,
  createWoodSidingPBR,
  createRoofPBR,
  createIcePBR,
  createBarkPBR,
  createRockPBR,
  createWindowTexture,
  createPlaqueTexture,
  createSmokeTexture,
  createGlowSpriteTexture,
  fbmTile,
} from './textures.js';
import { applySnowSSSShader, applyObjectSSS, createVolumetricConeMaterial, createAuroraMaterial } from './shaders.js';

export const POND_CENTER = new THREE.Vector2(106, -12);
export const POND_RX = 34;
export const POND_RZ = 26;
export const ROAD_LOOP_HALF = 56;
export const ROAD_WIDTH = 10.5;
export const FOOTPRINT_SPAN = 260;

/**
 * Deterministic terrain heightfunction shared by physics, props, trees, and terrain mesh.
 */
export function getTerrainHeight(x, z) {
  // Distance from village center
  const d = Math.hypot(x, z);

  // Frozen pond smooth depression
  const px = (x - POND_CENTER.x) / POND_RX;
  const pz = (z - POND_CENTER.y) / POND_RZ;
  const pDist = Math.hypot(px, pz);
  if (pDist < 1.0) {
    return -0.25 * (1 - pDist * pDist);
  }
  const pondEdgeBlend = Math.min(1, Math.max(0, (pDist - 1.0) / 0.35));

  // Keep village core & road loop completely flat for realistic driving & porches
  if (Math.abs(x) < 74 && Math.abs(z) < 74) {
    return 0;
  }

  // Smooth rolling snowdrifts outside village
  let h = 0;
  const outer = Math.max(0, Math.min(1, (d - 74) / 38));
  const roll = (Math.sin(x * 0.042) * Math.cos(z * 0.037) + 0.5 * Math.sin(x * 0.09 + z * 0.07)) * 2.2 + 1.4;
  h += roll * outer * pondEdgeBlend;

  // Towering encircling mountain range ring (starts gently ~140m, peaks ~260m+)
  if (d > 132) {
    const mT = Math.min(1, (d - 132) / 145);
    const ridge1 = Math.abs(Math.sin(x * 0.017 + 0.8) * Math.cos(z * 0.015 - 0.5));
    const ridge2 = Math.abs(Math.sin(x * 0.038 - z * 0.031));
    const angle = Math.atan2(z, x);
    const peakMod = 0.72 + 0.45 * Math.sin(angle * 5.0 + 0.7) + 0.25 * Math.cos(angle * 9.0 - 0.3);
    h += Math.pow(mT, 1.55) * (72 + ridge1 * 68 + ridge2 * 24) * peakMod;
  }
  return h;
}

export function isOnPondIce(x, z) {
  const px = (x - POND_CENTER.x) / (POND_RX - 0.8);
  const pz = (z - POND_CENTER.y) / (POND_RZ - 0.8);
  return px * px + pz * pz <= 1.0;
}

export function isOnRoad(x, z) {
  const hw = ROAD_WIDTH * 0.5 + 0.3;
  // Cross boulevard
  if (Math.abs(x) <= hw && Math.abs(z) <= ROAD_LOOP_HALF + hw) return true;
  if (Math.abs(z) <= hw && Math.abs(x) <= ROAD_LOOP_HALF + hw) return true;
  // Outer loop square
  if (Math.abs(Math.abs(x) - ROAD_LOOP_HALF) <= hw && Math.abs(z) <= ROAD_LOOP_HALF + hw) return true;
  if (Math.abs(Math.abs(z) - ROAD_LOOP_HALF) <= hw && Math.abs(x) <= ROAD_LOOP_HALF + hw) return true;
  // Pond access lane (East road extension toward the frozen pond)
  if (z >= -17 && z <= -7 && x >= ROAD_LOOP_HALF && x <= 78) return true;
  return false;
}

export function buildWorld(scene) {
  // === 1. Shared Procedural PBR Material Library (Fast 256px maps for silky 60 FPS!) ===
  const snowTex = createSnowPBR(256, 26);
  const snowRoofTex = createSnowPBR(256, 3);
  const asphaltTex = createAsphaltPBR(256, 1, 14);
  const asphaltCrossTex = createAsphaltPBR(256, 1, 14);
  const barkTex = createBarkPBR(128);
  const rockTex = createRockPBR(256, 14);
  const iceTex = createIcePBR(256, 5);
  const smokeSprite = createSmokeTexture();
  const glowSprite = createGlowSpriteTexture('rgba(255,244,210,1)', 'rgba(255,190,110,0)');

  const houseStyles = [
    { wall: createWoodSidingPBR('#73422d', 256, 2.5, 1.5), roof: createRoofPBR('#2a313d', 256, 3, 2), trim: 0xebe5dc },
    { wall: createBrickPBR('#874232', '#612b1f', 256, 2.5, 1.6), roof: createRoofPBR('#323742', 256, 3, 2), trim: 0xf0ece3 },
    { wall: createWoodSidingPBR('#394c59', 256, 2.5, 1.5), roof: createRoofPBR('#2b2f38', 256, 3, 2), trim: 0xf2f0eb },
    { wall: createWoodSidingPBR('#8e7f68', 256, 2.5, 1.5), roof: createRoofPBR('#3b322f', 256, 3, 2), trim: 0xebe4d8 },
    { wall: createBrickPBR('#6d4c3d', '#4f3529', 256, 2.5, 1.6), roof: createRoofPBR('#2d3944', 256, 3, 2), trim: 0xf2ede4 },
  ];
  const windowMats = [0, 1, 2].map((i) => {
    const tex = createWindowTexture(i);
    return new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffbb66),
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.25,
    });
  });

  // Dynamic Footprint & Snowball Splat Canvas (512px = 4x faster GPU upload!)
  const fpCanvas = document.createElement('canvas');
  fpCanvas.width = 512;
  fpCanvas.height = 512;
  const fpCtx = fpCanvas.getContext('2d');
  fpCtx.fillStyle = '#000000';
  fpCtx.fillRect(0, 0, 512, 512);
  const footprintTex = new THREE.CanvasTexture(fpCanvas);
  footprintTex.wrapS = THREE.ClampToEdgeWrapping;
  footprintTex.wrapT = THREE.ClampToEdgeWrapping;
  footprintTex.needsUpdate = true;

  const snowMaterials = [];
  const snowGroundMat = new THREE.MeshStandardMaterial({
    map: snowTex.map,
    normalMap: snowTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: snowTex.roughnessMap,
    aoMap: snowTex.aoMap,
    aoMapIntensity: 0.65,
    color: 0xf3f7ff,
    roughness: 0.72,
    metalness: 0.04,
  });
  applySnowSSSShader(snowGroundMat, { sssColor: 0x62aaff, sssStrength: 0.48, sparkleStrength: 1.0, footprintTex, worldSpan: FOOTPRINT_SPAN });
  snowMaterials.push(snowGroundMat);

  const snowCapMat = new THREE.MeshStandardMaterial({
    map: snowRoofTex.map,
    normalMap: snowRoofTex.normalMap,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: snowRoofTex.roughnessMap,
    color: 0xf6f9ff,
    roughness: 0.68,
    metalness: 0.05,
  });
  applySnowSSSShader(snowCapMat, { sssColor: 0x72b6ff, sssStrength: 0.45, sparkleStrength: 0.85 });
  snowMaterials.push(snowCapMat);

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    normalMap: barkTex.normalMap,
    roughnessMap: barkTex.roughnessMap,
    roughness: 0.94,
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0x1d422d,
    roughness: 0.86,
    metalness: 0.02,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: createWoodSidingPBR('#4c3323', 256, 2, 1).map,
    normalMap: createWoodSidingPBR('#4c3323', 256, 2, 1).normalMap,
    roughness: 0.84,
  });
  const metalDarkMat = new THREE.MeshStandardMaterial({
    color: 0x1f252d,
    roughness: 0.36,
    metalness: 0.82,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffc857,
    emissive: 0xffa622,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.92,
  });
  const volumetricMats = [];
  const animatedTrees = [];
  const smokeEmitters = [];
  const colliders = [];
  const porchZones = [];

  // === 2. Expansive Terrain + Encircling Snow-Capped Mountains ===
  const terrainSize = 680;
  const terrainSegs = 88;
  const tGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs);
  tGeo.rotateX(-Math.PI / 2);
  const posAttr = tGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    posAttr.setY(i, getTerrainHeight(x, z));
  }
  tGeo.computeVertexNormals();
  tGeo.setAttribute('uv2', tGeo.attributes.uv);

  const terrain = new THREE.Mesh(tGeo, snowGroundMat);
  terrain.receiveShadow = true;
  terrain.name = 'snow_terrain';
  scene.add(terrain);

  // Towering rocky peak accents blended into mountain ring (so slopes show granite strata!)
  const rockMat = new THREE.MeshStandardMaterial({
    map: rockTex.map,
    normalMap: rockTex.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: rockTex.roughnessMap,
    aoMap: rockTex.aoMap,
    color: 0x7f8ca0,
    roughness: 0.88,
  });
  const peakCount = 28;
  for (let i = 0; i < peakCount; i++) {
    const ang = (i / peakCount) * Math.PI * 2 + (Math.sin(i * 3.7) * 0.08);
    const rad = 210 + (i % 3) * 32 + Math.sin(i * 2.1) * 18;
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    const h = 68 + (Math.sin(i * 1.9) * 0.5 + 0.5) * 78;
    const r = 46 + (Math.cos(i * 2.7) * 0.5 + 0.5) * 34;
    const pGeo = new THREE.ConeGeometry(r, h, 9, 4);
    const pp = pGeo.attributes.position;
    for (let k = 0; k < pp.count; k++) {
      const vx = pp.getX(k), vy = pp.getY(k), vz = pp.getZ(k);
      const jitter = 0.84 + fbmTile(vx * 0.02 + 0.5, vz * 0.02 + 0.5, 4, 2, i + 5) * 0.32;
      pp.setX(k, vx * jitter);
      pp.setZ(k, vz * jitter);
      if (vy > h * 0.2) pp.setY(k, vy + (jitter - 1) * 14);
    }
    pGeo.computeVertexNormals();
    const peak = new THREE.Mesh(pGeo, rockMat);
    peak.position.set(px, h * 0.42, pz);
    peak.rotation.y = ang;
    scene.add(peak);

    // Thick snow cap mantle draping down each mountain summit
    const capGeo = new THREE.ConeGeometry(r * 0.66, h * 0.52, 9, 2);
    const cp = capGeo.attributes.position;
    for (let k = 0; k < cp.count; k++) {
      const vx = cp.getX(k), vz = cp.getZ(k);
      const j = 0.88 + fbmTile(vx * 0.03 + 0.5, vz * 0.03 + 0.5, 4, 2, i + 9) * 0.24;
      cp.setX(k, vx * j); cp.setZ(k, vz * j);
    }
    capGeo.computeVertexNormals();
    const cap = new THREE.Mesh(capGeo, snowCapMat);
    cap.position.set(px, h * 0.72, pz);
    cap.rotation.y = ang;
    scene.add(cap);
  }

  // Animated Aurora Borealis sky curtains
  const auroraGroup = new THREE.Group();
  const auroraMat = createAuroraMaterial();
  for (let i = 0; i < 3; i++) {
    const ag = new THREE.PlaneGeometry(420, 88, 64, 8);
    const aMesh = new THREE.Mesh(ag, auroraMat);
    aMesh.position.set(-40 + i * 75, 118 + i * 16, -240 - i * 24);
    aMesh.rotation.y = -0.25 + i * 0.22;
    auroraGroup.add(aMesh);
  }
  scene.add(auroraGroup);

  // === 3. Frozen Pond with REAL-TIME PLANAR REFLECTION + SSS Ice ===
  const pondShape = new THREE.EllipseCurve(0, 0, POND_RX, POND_RZ, 0, Math.PI * 2, false, 0);
  const pondPts = pondShape.getPoints(48);
  const pondGeom = new THREE.ShapeGeometry(new THREE.Shape(pondPts));

  // Real-time planar mirror reflector beneath translucent ice (distance-culled for 60 FPS!)
  const reflector = new Reflector(pondGeom, {
    clipBias: 0.004,
    textureWidth: 256,
    textureHeight: 256,
    color: 0x9ec0df,
  });
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.set(POND_CENTER.x, 0.015, POND_CENTER.y);
  scene.add(reflector);

  // Scratched frosted translucent ice surface on top of reflector
  const iceMat = new THREE.MeshPhysicalMaterial({
    map: iceTex.map,
    normalMap: iceTex.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: iceTex.roughnessMap,
    alphaMap: iceTex.alphaMap,
    transparent: true,
    opacity: 0.72,
    color: 0xc2e6ff,
    roughness: 0.09,
    metalness: 0.05,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
    reflectivity: 0.95,
  });
  applyObjectSSS(iceMat, 0x3ec8ff, 0.22);
  const iceOverlay = new THREE.Mesh(pondGeom.clone(), iceMat);
  iceOverlay.rotation.x = -Math.PI / 2;
  iceOverlay.position.set(POND_CENTER.x, 0.032, POND_CENTER.y);
  iceOverlay.receiveShadow = true;
  iceOverlay.name = 'frozen_pond_ice';
  scene.add(iceOverlay);

  // Snow bank boulders edging the frozen pond
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    const rx = POND_RX + 1.2 + Math.sin(i * 3.1) * 1.4;
    const rz = POND_RZ + 1.2 + Math.cos(i * 2.7) * 1.4;
    const bx = POND_CENTER.x + Math.cos(a) * rx;
    const bz = POND_CENTER.y + Math.sin(a) * rz;
    if (Math.abs(bx - (POND_CENTER.x - POND_RX)) < 7 && Math.abs(bz - POND_CENTER.y) < 5) continue; // Keep dock clear
    const bank = new THREE.Mesh(new THREE.DodecahedronGeometry(1.6 + (i % 3) * 0.7, 1), i % 3 === 0 ? rockMat : snowCapMat);
    bank.scale.set(1.5, 0.48, 1.3);
    bank.position.set(bx, 0.14, bz);
    bank.rotation.y = a;
    bank.castShadow = true;
    bank.receiveShadow = true;
    scene.add(bank);
  }

  // Wooden lakeside dock entering the frozen pond
  const dock = new THREE.Group();
  dock.position.set(POND_CENTER.x - POND_RX - 2.2, 0, POND_CENTER.y);
  for (let p = 0; p < 9; p++) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 4.4), darkWoodMat);
    plank.position.set(p * 0.78, 0.14, 0);
    plank.receiveShadow = true;
    plank.castShadow = true;
    dock.add(plank);
  }
  for (const px of [0.2, 3.2, 6.2]) {
    for (const pz of [-2.0, 2.0]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.3, 8), darkWoodMat);
      post.position.set(px, 0.55, pz);
      post.castShadow = true;
      dock.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), snowCapMat);
      cap.scale.set(1, 0.45, 1);
      cap.position.set(px, 1.22, pz);
      dock.add(cap);
    }
  }
  scene.add(dock);
  porchZones.push({ minX: dock.position.x - 0.5, maxX: dock.position.x + 6.8, minZ: dock.position.z - 2.2, maxZ: dock.position.z + 2.2 });

  // Warm lantern sign "MUZLAGAN HOVUZ"
  const pondSign = new THREE.Group();
  pondSign.position.set(74, 0, -6.0);
  const sPost = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.8, 8), darkWoodMat);
  sPost.position.y = 1.4;
  pondSign.add(sPost);
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 256; signCanvas.height = 96;
  const sctx = signCanvas.getContext('2d');
  sctx.fillStyle = '#241b16'; sctx.fillRect(0, 0, 256, 96);
  sctx.strokeStyle = '#9cd9ff'; sctx.lineWidth = 6; sctx.strokeRect(4, 4, 248, 88);
  sctx.fillStyle = '#e8f6ff'; sctx.font = 'bold 26px sans-serif'; sctx.textAlign = 'center';
  sctx.fillText('MUZLAGAN HOVUZ', 128, 42);
  sctx.fillStyle = '#9cd9ff'; sctx.font = '18px sans-serif';
  sctx.fillText('→ Sirpanish maydoni', 128, 72);
  const signTex = new THREE.CanvasTexture(signCanvas);
  signTex.colorSpace = THREE.SRGBColorSpace;
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.9, 0.12),
    new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0x62b4ff, emissiveIntensity: 0.25, roughness: 0.5 })
  );
  signBoard.position.y = 2.4;
  signBoard.rotation.y = Math.PI / 2;
  pondSign.add(signBoard);
  scene.add(pondSign);

  // === 4. Plowed Asphalt Roads, Markings, Crosswalks & Sidewalks ===
  const roadMatNS = new THREE.MeshStandardMaterial({
    map: asphaltTex.map,
    normalMap: asphaltTex.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: asphaltTex.roughnessMap,
    aoMap: asphaltTex.aoMap,
    roughness: 0.72,
    metalness: 0.08,
  });
  const roadMatEW = new THREE.MeshStandardMaterial({
    map: asphaltCrossTex.map,
    normalMap: asphaltCrossTex.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: asphaltCrossTex.roughnessMap,
    aoMap: asphaltCrossTex.aoMap,
    roughness: 0.72,
    metalness: 0.08,
  });

  function addRoadStrip(w, l, x, z, y, rotY = 0) {
    const g = new THREE.PlaneGeometry(w, l);
    g.setAttribute('uv2', g.attributes.uv);
    const m = new THREE.Mesh(g, rotY === 0 ? roadMatNS : roadMatEW);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = rotY;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
  }

  // Main Cross Boulevard + Outer Square Loop
  const span = ROAD_LOOP_HALF * 2 + ROAD_WIDTH;
  addRoadStrip(ROAD_WIDTH, span, 0, 0, 0.025, 0);
  addRoadStrip(ROAD_WIDTH, span, 0, 0, 0.026, Math.PI / 2);
  addRoadStrip(ROAD_WIDTH, span, -ROAD_LOOP_HALF, 0, 0.024, 0);
  addRoadStrip(ROAD_WIDTH, span, ROAD_LOOP_HALF, 0, 0.024, 0);
  addRoadStrip(ROAD_WIDTH, span, 0, -ROAD_LOOP_HALF, 0.024, Math.PI / 2);
  addRoadStrip(ROAD_WIDTH, span, 0, ROAD_LOOP_HALF, 0.024, Math.PI / 2);
  // Access path toward frozen pond
  addRoadStrip(8.5, 22, 67, -12, 0.022, Math.PI / 2);

  // Dashed lane lines & crisp white crosswalk stripes (batched as InstancedMesh = 2 draw calls!)
  const lineWhiteMat = new THREE.MeshBasicMaterial({ color: 0xe8edf5 });
  const lineYellowMat = new THREE.MeshBasicMaterial({ color: 0xe5b94c });
  const _mat4 = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _scl = new THREE.Vector3(1, 1, 1);
  const _pos = new THREE.Vector3();

  const crosswalkTransforms = [];
  function pushCrosswalk(x, z, vertical = true) {
    for (let i = -3.6; i <= 3.6; i += 1.2) {
      crosswalkTransforms.push({ x: x + (vertical ? i : 0), z: z + (vertical ? 0 : i), ry: vertical ? 0 : Math.PI / 2 });
    }
  }
  pushCrosswalk(0, -7.2, true);
  pushCrosswalk(0, 7.2, true);
  pushCrosswalk(-7.2, 0, false);
  pushCrosswalk(7.2, 0, false);
  const cwGeo = new THREE.PlaneGeometry(0.55, 2.8);
  cwGeo.rotateX(-Math.PI / 2);
  const cwInst = new THREE.InstancedMesh(cwGeo, lineWhiteMat, crosswalkTransforms.length);
  crosswalkTransforms.forEach((t, idx) => {
    _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.ry);
    _pos.set(t.x, 0.036, t.z);
    _mat4.compose(_pos, _q, _scl);
    cwInst.setMatrixAt(idx, _mat4);
  });
  cwInst.instanceMatrix.needsUpdate = true;
  scene.add(cwInst);

  const dashTransforms = [];
  for (let p = -46; p <= 46; p += 7.5) {
    if (Math.abs(p) < 10) continue;
    for (const side of [-ROAD_LOOP_HALF, 0, ROAD_LOOP_HALF]) {
      dashTransforms.push({ x: side, z: p, ry: 0 });
      dashTransforms.push({ x: p, z: side, ry: Math.PI / 2 });
    }
  }
  const dashGeo = new THREE.PlaneGeometry(0.18, 3.2);
  dashGeo.rotateX(-Math.PI / 2);
  const dashInst = new THREE.InstancedMesh(dashGeo, lineYellowMat, dashTransforms.length);
  dashTransforms.forEach((t, idx) => {
    _q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), t.ry);
    _pos.set(t.x, 0.034, t.z);
    _mat4.compose(_pos, _q, _scl);
    dashInst.setMatrixAt(idx, _mat4);
  });
  dashInst.instanceMatrix.needsUpdate = true;
  scene.add(dashInst);

  // Plowed central town square plaza (cobblestone disc around Grand Christmas Tree & Sleigh spawn!)
  const plazaDisc = new THREE.Mesh(
    new THREE.CircleGeometry(15.5, 48),
    new THREE.MeshStandardMaterial({
      color: 0x626c7b,
      normalMap: asphaltTex.normalMap,
      roughnessMap: asphaltTex.roughnessMap,
      roughness: 0.78,
    })
  );
  plazaDisc.rotation.x = -Math.PI / 2;
  plazaDisc.position.set(-22, 0.03, -22);
  plazaDisc.receiveShadow = true;
  scene.add(plazaDisc);

  // === 5. Working 3D Traffic Lights at Main Intersection ===
  const trafficLights = [];
  function createTrafficLight(x, z, facingYaw, axis) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = facingYaw;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5.4, 10), metalDarkMat);
    pole.position.y = 2.7;
    pole.castShadow = true;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.2), metalDarkMat);
    arm.position.set(0, 5.1, 1.0);
    g.add(arm);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.28, 0.36), metalDarkMat);
    box.position.set(0, 4.75, 1.85);
    box.castShadow = true;
    g.add(box);

    const makeLens = (col, y) => {
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.1,
        roughness: 0.2,
      });
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.135, 16), mat);
      m.position.set(0, y, 2.04);
      g.add(m);
      return mat;
    };
    const redMat = makeLens(0xff2b2b, 5.12);
    const yellowMat = makeLens(0xffb82b, 4.75);
    const greenMat = makeLens(0x28ff7a, 4.38);

    // Subtle volumetric cone glow from active lens
    const glowMat = createVolumetricConeMaterial(0x28ff7a, 0.18);
    volumetricMats.push(glowMat);
    const glow = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.6, 12, 1, true), glowMat);
    glow.rotation.x = Math.PI / 2;
    glow.position.set(0, 4.75, 3.35);
    g.add(glow);

    scene.add(g);
    const obj = { axis, redMat, yellowMat, greenMat, glowMat, state: 'red', group: g };
    trafficLights.push(obj);
    return obj;
  }

  // 4 corners of central intersection (0, 0)
  createTrafficLight(6.5, 6.5, Math.PI, 'NS');
  createTrafficLight(-6.5, -6.5, 0, 'NS');
  createTrafficLight(-6.5, 6.5, Math.PI / 2, 'EW');
  createTrafficLight(6.5, -6.5, -Math.PI / 2, 'EW');

  // === 6. Streetlamps with Volumetric Light Cones ===
  function createStreetLamp(x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.85, 8), metalDarkMat);
    base.position.y = 0.42;
    g.add(base);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 4.8, 8), metalDarkMat);
    pole.position.y = 3.1;
    pole.castShadow = true;
    g.add(pole);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.35, 6), metalDarkMat);
    cap.position.y = 5.95;
    g.add(cap);
    const snowCap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.2, 6), snowCapMat);
    snowCap.position.y = 6.08;
    g.add(snowCap);
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff3cf,
      emissive: 0xffc668,
      emissiveIntensity: 3.4,
      roughness: 0.1,
    });
    const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.16, 0.46, 6), bulbMat);
    bulb.position.y = 5.56;
    g.add(bulb);

    // Volumetric light cone pouring onto snow!
    const vcMat = createVolumetricConeMaterial(0xffd280, 0.24);
    volumetricMats.push(vcMat);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.8, 5.5, 16, 1, true), vcMat);
    cone.position.y = 2.72;
    g.add(cone);

    // Festive wreath tied mid-pole
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 12), pineMat);
    wreath.position.set(0, 3.6, 0.14);
    g.add(wreath);
    const bow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshStandardMaterial({ color: 0xcc2428, roughness: 0.5 }));
    bow.position.set(0, 3.9, 0.19);
    g.add(bow);

    scene.add(g);
    colliders.push({ x, z, r: 0.35 });
    return g;
  }

  // Place streetlamps cleanly along main boulevard, town square, and pond edge
  const lampCoords = [
    [-7.2, -20], [7.2, -20], [-7.2, -38], [7.2, -38],
    [-7.2, 20], [7.2, 20], [-7.2, 38], [7.2, 38],
    [-20, -7.2], [-38, -7.2], [20, 7.2], [38, 7.2],
    [20, -7.2], [38, -7.2], [-20, 7.2], [-38, 7.2],
    // Town square & sleigh plaza lights
    [-33, -13], [-12, -33], [-32, -31],
    // Pond cozy lights
    [76, -18], [76, -5], [96, 14], [120, -37],
  ];
  const warmLightPositions = [];
  for (const [lx, lz] of lampCoords) {
    createStreetLamp(lx, lz);
    warmLightPositions.push(new THREE.Vector3(lx, 5.4, lz));
  }
  // Real point lights budgeted tightly for silky 60 FPS on PC + Mobile!
  const keyPointLights = [
    { pos: [-22, 6.2, -22], col: 0xffd088, int: 46, dist: 46 }, // Sleigh plaza & Grand Tree
    { pos: [0, 6.2, 0], col: 0xffe0aa, int: 38, dist: 42 },     // Central intersection
    { pos: [76, 5.2, -12], col: 0xffcf88, int: 34, dist: 38 },  // Pond dock
  ];
  for (const pl of keyPointLights) {
    const p = new THREE.PointLight(pl.col, pl.int, pl.dist, 1.35);
    p.position.set(...pl.pos);
    scene.add(p);
  }

  // Shared geometries & materials for ultra-fast tree ornaments & fairy bulbs (huge draw-call win!)
  const sharedOrnGeo = new THREE.SphereGeometry(0.11, 7, 6);
  const sharedGrandOrnGeo = new THREE.SphereGeometry(0.19, 8, 7);
  const sharedBulbGeo = new THREE.SphereGeometry(0.068, 5, 4);
  const sharedGrandBulbGeo = new THREE.SphereGeometry(0.11, 6, 5);
  const sharedHouseBulbGeo = new THREE.SphereGeometry(0.06, 5, 4);
  const sharedIcicleMat = new THREE.MeshStandardMaterial({ color: 0xdff2ff, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.78 });
  const sharedOrnMats = [0xff2e44, 0xffd046, 0x3ec8ff, 0xf2f4f8, 0xff7b29, 0xb86bff].map(
    (col) => new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.18, roughness: 0.18, metalness: 0.82 })
  );
  const sharedBulbMats = [0xffd268, 0xff5a5a, 0x62e2ff].map((col) => new THREE.MeshBasicMaterial({ color: col }));
  const sharedHouseBulbMats = [0xffd268, 0xff6258].map((col) => new THREE.MeshBasicMaterial({ color: col }));
  const sharedStarMat = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb82e, emissiveIntensity: 2.3, roughness: 0.14, metalness: 0.9 });
  const sharedStarGeo = new THREE.OctahedronGeometry(0.32, 0);
  const sharedGrandStarGeo = new THREE.OctahedronGeometry(0.58, 0);
  const sharedChimneyMat = new THREE.MeshStandardMaterial({ map: houseStyles[1].wall.map, normalMap: houseStyles[1].wall.normalMap, roughness: 0.9 });

  // Fast lightweight distant forest pine builder (2-3 tiers, zero ornaments, zero shadow cost!)
  const forestTrunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 1.9, 6);
  const forestTierGeos = [
    new THREE.ConeGeometry(2.1, 2.5, 7),
    new THREE.ConeGeometry(1.55, 2.2, 7),
    new THREE.ConeGeometry(1.0, 1.8, 7),
  ];
  const forestSnowGeos = [
    new THREE.ConeGeometry(1.75, 0.9, 7),
    new THREE.ConeGeometry(1.25, 0.8, 7),
  ];
  function createFastForestPine(x, z, scale = 1.0) {
    const g = new THREE.Group();
    g.position.set(x, getTerrainHeight(x, z), z);
    g.scale.setScalar(scale);
    const tr = new THREE.Mesh(forestTrunkGeo, barkMat); tr.position.y = 0.95; g.add(tr);
    const t0 = new THREE.Mesh(forestTierGeos[0], pineMat); t0.position.y = 2.6; g.add(t0);
    const s0 = new THREE.Mesh(forestSnowGeos[0], snowCapMat); s0.position.y = 3.55; g.add(s0);
    const t1 = new THREE.Mesh(forestTierGeos[1], pineMat); t1.position.y = 4.2; g.add(t1);
    const s1 = new THREE.Mesh(forestSnowGeos[1], snowCapMat); s1.position.y = 4.95; g.add(s1);
    const t2 = new THREE.Mesh(forestTierGeos[2], pineMat); t2.position.y = 5.55; g.add(t2);
    scene.add(g);
    colliders.push({ x, z, r: 0.72 * scale });
  }

  // === 7. Realistic Decorated Christmas Trees (Archana) ===
  function createRealisticPineTree(x, z, scale = 1.0, decorated = true, isGrand = false) {
    const g = new THREE.Group();
    const gy = getTerrainHeight(x, z);
    g.position.set(x, gy, z);
    g.scale.setScalar(scale);

    // Tapered rough bark trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 1.9, 7), barkMat);
    trunk.position.y = 0.95;
    trunk.castShadow = isGrand;
    g.add(trunk);

    const swayPivot = new THREE.Group();
    swayPivot.position.y = 1.0;
    g.add(swayPivot);

    // Multi-tier drooping serrated pine boughs (NOT plain cones!)
    const tiers = isGrand ? 7 : 4;
    const baseR = isGrand ? 3.5 : 2.05;
    const tierGap = isGrand ? 1.68 : 1.25;

    for (let t = 0; t < tiers; t++) {
      const frac = t / (tiers - 1);
      const rad = baseR * (1 - frac * 0.72);
      const h = (isGrand ? 2.8 : 2.05) * (1 - frac * 0.32);
      const segs = isGrand ? 10 : 8;
      const geo = new THREE.ConeGeometry(rad, h, segs, 2);
      const gp = geo.attributes.position;
      for (let i = 0; i < gp.count; i++) {
        const vx = gp.getX(i), vy = gp.getY(i), vz = gp.getZ(i);
        const rXZ = Math.hypot(vx, vz);
        if (rXZ > 0.15 && vy < 0) {
          const ang = Math.atan2(vz, vx);
          const notch = 0.72 + 0.34 * Math.abs(Math.sin(ang * 6.0 + t * 1.1));
          gp.setX(i, vx * notch);
          gp.setZ(i, vz * notch);
          gp.setY(i, vy - 0.18 * notch);
        }
      }
      geo.computeVertexNormals();
      const bough = new THREE.Mesh(geo, pineMat);
      bough.position.y = 1.1 + t * tierGap;
      bough.rotation.y = t * 0.52;
      bough.castShadow = isGrand || t === 0;
      bough.receiveShadow = true;
      swayPivot.add(bough);

      // Soft snow blanket clinging to upper side of each pine tier
      const sGeo = new THREE.ConeGeometry(rad * 0.84, h * 0.44, segs, 1);
      const snowLayer = new THREE.Mesh(sGeo, snowCapMat);
      snowLayer.position.y = 1.1 + t * tierGap + h * 0.28;
      snowLayer.rotation.y = t * 0.52;
      swayPivot.add(snowLayer);

      // Decorations: glossy metallic baubles & glowing garland fairy lights (shared materials!)
      if (decorated) {
        const count = Math.max(3, Math.round((isGrand ? 9 : 4) * (1 - frac * 0.4)));
        for (let b = 0; b < count; b++) {
          const ba = (b / count) * Math.PI * 2 + t * 0.7;
          const br = rad * 0.83;
          const by = 1.1 + t * tierGap - h * 0.34 + (b % 2) * 0.18;
          if (b % 2 === 0 || isGrand) {
            const ball = new THREE.Mesh(isGrand ? sharedGrandOrnGeo : sharedOrnGeo, sharedOrnMats[(b + t) % sharedOrnMats.length]);
            ball.position.set(Math.cos(ba) * br, by, Math.sin(ba) * br);
            swayPivot.add(ball);
          }
          const bulb = new THREE.Mesh(isGrand ? sharedGrandBulbGeo : sharedBulbGeo, sharedBulbMats[(b + t) % sharedBulbMats.length]);
          bulb.position.set(Math.cos(ba + 0.25) * (br * 0.96), by + 0.14, Math.sin(ba + 0.25) * (br * 0.96));
          swayPivot.add(bulb);
        }
      }
    }

    // Golden radiant star topper on decorated Archana!
    if (decorated) {
      const topY = 1.1 + (tiers - 1) * tierGap + (isGrand ? 1.35 : 0.95);
      const star = new THREE.Mesh(isGrand ? sharedGrandStarGeo : sharedStarGeo, sharedStarMat);
      star.scale.set(1, 1.3, 0.35);
      star.position.y = topY;
      swayPivot.add(star);
    }

    scene.add(g);
    animatedTrees.push({ pivot: swayPivot, phase: x * 0.37 + z * 0.23, amp: isGrand ? 0.015 : 0.032 });
    colliders.push({ x, z, r: isGrand ? 1.8 : 0.75 * scale });
    return g;
  }

  // Grand Central Town Square Christmas Tree (right beside the Big Ben Clock Tower at (-24, -20)!)
  createRealisticPineTree(-14, -20, 1.15, true, true);

  // === 8. Exactly 21 Unique Realistic Houses + Outdoor Archana Beside Each ===
  const houses = [];
  const houseSpecs = [
    // NE block (4 houses)
    [16, -22, Math.PI], [29, -22, Math.PI], [41, -22, Math.PI], [22, -39, 0],
    // NW / North of Town Square (4 houses)
    [-20, -42, 0], [-36, -42, 0], [-40, -24, Math.PI / 2], [38, -39, 0],
    // SW block (5 houses)
    [-20, 20, 0], [-36, 20, 0], [-20, 38, Math.PI], [-36, 38, Math.PI], [-42, 18, Math.PI / 2],
    // SE block (4 houses)
    [18, 20, 0], [34, 20, 0], [18, 39, Math.PI], [34, 39, Math.PI],
    // Outer Scenic North/West/South Rim (4 houses) — total 4+4+5+4+4 = 21!
    [-18, -70, 0], [18, -70, 0], [-18, 70, Math.PI], [18, 70, Math.PI],
  ];

  // Wait: verify [-42, 18] doesn't collide with [-36, 20]! Let's adjust to crisp, wide-spaced 21 lots!
  const cleanHouseLots = [
    // Inner NE Quadrant (4)
    { x: 18, z: -18, rot: Math.PI },
    { x: 35, z: -18, rot: Math.PI },
    { x: 18, z: -40, rot: 0 },
    { x: 35, z: -40, rot: 0 },
    // Inner SE Quadrant (4)
    { x: 18, z: 18, rot: Math.PI },
    { x: 35, z: 18, rot: Math.PI },
    { x: 18, z: 40, rot: 0 },
    { x: 35, z: 40, rot: 0 },
    // Inner SW Quadrant (4)
    { x: -18, z: 18, rot: Math.PI },
    { x: -35, z: 18, rot: Math.PI },
    { x: -18, z: 40, rot: 0 },
    { x: -35, z: 40, rot: 0 },
    // Outer North Rim facing road (3)
    { x: -34, z: -72, rot: 0 },
    { x: -14, z: -72, rot: 0 },
    { x: 24, z: -72, rot: 0 },
    // Outer South Rim facing road (3)
    { x: -34, z: 72, rot: Math.PI },
    { x: -14, z: 72, rot: Math.PI },
    { x: 24, z: 72, rot: Math.PI },
    // Outer West Rim facing road (3)
    { x: -72, z: -32, rot: Math.PI / 2 },
    { x: -72, z: -14, rot: Math.PI / 2 },
    { x: -72, z: 26, rot: Math.PI / 2 },
  ];

  function buildHouse(lot, index) {
    const num = index + 1;
    const style = houseStyles[index % houseStyles.length];
    const w = 7.4 + (index % 3) * 0.7;
    const d = 6.2 + ((index + 1) % 2) * 0.6;
    const wallH = 3.8 + (index % 2) * 0.55;
    const g = new THREE.Group();
    g.position.set(lot.x, 0, lot.z);
    g.rotation.y = lot.rot;

    // Stone foundation
    const foundMat = new THREE.MeshStandardMaterial({ color: 0x52565e, roughness: 0.92, normalMap: rockTex.normalMap });
    const found = new THREE.Mesh(new THREE.BoxGeometry(w + 0.35, 0.55, d + 0.35), foundMat);
    found.position.y = 0.275;
    found.castShadow = true;
    found.receiveShadow = true;
    g.add(found);

    // Main walls with PBR siding/brick normal, roughness & AO maps
    const wallGeo = new THREE.BoxGeometry(w, wallH, d);
    wallGeo.setAttribute('uv2', wallGeo.attributes.uv);
    const wallMat = new THREE.MeshStandardMaterial({
      map: style.wall.map,
      normalMap: style.wall.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: style.wall.roughnessMap,
      aoMap: style.wall.aoMap,
      aoMapIntensity: 0.55,
      roughness: 0.85,
    });
    const walls = new THREE.Mesh(wallGeo, wallMat);
    walls.position.y = 0.55 + wallH * 0.5;
    walls.castShadow = true;
    walls.receiveShadow = true;
    g.add(walls);

    // Crisp corner trim boards
    const trimMat = new THREE.MeshStandardMaterial({ color: style.trim, roughness: 0.72 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const board = new THREE.Mesh(new THREE.BoxGeometry(0.24, wallH + 0.05, 0.24), trimMat);
        board.position.set(sx * (w * 0.5 - 0.04), 0.55 + wallH * 0.5, sz * (d * 0.5 - 0.04));
        g.add(board);
      }
    }

    // Real gabled overhanging pitched roof (ExtrudeGeometry triangle!) + thick snow blanket
    const roofH = 2.6 + (index % 3) * 0.28;
    const ovX = 0.65, ovZ = 0.65;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-(w * 0.5 + ovX), 0);
    gableShape.lineTo(0, roofH);
    gableShape.lineTo(w * 0.5 + ovX, 0);
    gableShape.closePath();

    const roofMat = new THREE.MeshStandardMaterial({
      map: style.roof.map,
      normalMap: style.roof.normalMap,
      roughnessMap: style.roof.roughnessMap,
      aoMap: style.roof.aoMap,
      roughness: 0.82,
    });
    // Gable wall filler inside triangle
    const fillShape = new THREE.Shape();
    fillShape.moveTo(-w * 0.5, 0);
    fillShape.lineTo(0, roofH - 0.2);
    fillShape.lineTo(w * 0.5, 0);
    fillShape.closePath();
    const gableFill = new THREE.Mesh(
      new THREE.ExtrudeGeometry(fillShape, { depth: d, bevelEnabled: false }),
      wallMat
    );
    gableFill.position.set(0, 0.55 + wallH, -d * 0.5);
    gableFill.castShadow = true;
    g.add(gableFill);

    // Overhanging roof shell + snow sheet
    const slopeLen = Math.hypot(w * 0.5 + ovX, roofH) + 0.15;
    const slopeAng = Math.atan2(roofH, w * 0.5 + ovX);
    for (const side of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.18, d + ovZ * 2), roofMat);
      panel.position.set(side * (w * 0.5 + ovX) * 0.5, 0.55 + wallH + roofH * 0.5, 0);
      panel.rotation.z = -side * slopeAng;
      panel.castShadow = true;
      panel.receiveShadow = true;
      g.add(panel);

      // Thick sculpted snow blanket covering each roof slope!
      const sPanel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 1.02, 0.24, d + ovZ * 2.02), snowCapMat);
      sPanel.position.set(side * (w * 0.5 + ovX) * 0.5, 0.55 + wallH + roofH * 0.5 + 0.17, 0);
      sPanel.rotation.z = -side * slopeAng;
      sPanel.receiveShadow = true;
      g.add(sPanel);
    }

    // Hanging translucent icicles along roof eaves (NO expensive transmission pass!)
    for (let ix = -w * 0.4; ix <= w * 0.4; ix += 1.45) {
      const len = 0.28 + Math.abs(Math.sin(ix * 4.1 + index)) * 0.34;
      const ic = new THREE.Mesh(new THREE.ConeGeometry(0.055, len, 4), sharedIcicleMat);
      ic.rotation.x = Math.PI;
      ic.position.set(ix, 0.55 + wallH - len * 0.5 + 0.05, d * 0.5 + ovZ - 0.15);
      g.add(ic);
    }

    // Warm festive roofline fairy light string across the front eave (shared geometry + material!)
    for (let lx = -w * 0.48; lx <= w * 0.48; lx += 1.05) {
      const bulb = new THREE.Mesh(sharedHouseBulbGeo, sharedHouseBulbMats[Math.abs(Math.round(lx)) % 2]);
      bulb.position.set(lx, 0.55 + wallH - 0.08, d * 0.5 + ovZ - 0.06);
      g.add(bulb);
    }

    // Brick chimney emitting cozy drifting smoke!
    const chimX = w * 0.26 * (index % 2 === 0 ? 1 : -1);
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.92, 2.2, 0.92), sharedChimneyMat);
    chim.position.set(chimX, 0.55 + wallH + roofH * 0.72, -0.8);
    chim.castShadow = true;
    g.add(chim);
    const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.18, 1.12), snowCapMat);
    chimCap.position.set(chimX, 0.55 + wallH + roofH * 0.72 + 1.12, -0.8);
    g.add(chimCap);

    const chimWorldPos = new THREE.Vector3(chimX, 0.55 + wallH + roofH * 0.72 + 1.25, -0.8);
    chimWorldPos.applyAxisAngle(new THREE.Vector3(0, 1, 0), lot.rot);
    chimWorldPos.add(new THREE.Vector3(lot.x, 0, lot.z));
    smokeEmitters.push(chimWorldPos);

    // Warm glowing recessed windows (front, sides, attic!)
    const wMat = windowMats[index % windowMats.length];
    function addWindow(wx, wy, wz, ry = 0, ww = 1.22, wh = 1.38) {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = ry;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.2, wh + 0.2, 0.12), trimMat);
      wg.add(frame);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), wMat);
      pane.position.z = 0.068;
      wg.add(pane);
      // Snow ledge on windowsill
      const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.26, 0.12, 0.24), snowCapMat);
      sill.position.set(0, -wh * 0.5 - 0.06, 0.08);
      wg.add(sill);
      g.add(wg);
    }
    const winY = 0.55 + wallH * 0.54;
    addWindow(-w * 0.28, winY, d * 0.5 + 0.02, 0);
    addWindow(w * 0.28, winY, d * 0.5 + 0.02, 0);
    addWindow(-w * 0.26, winY, -d * 0.5 - 0.02, Math.PI);
    addWindow(w * 0.26, winY, -d * 0.5 - 0.02, Math.PI);
    addWindow(-w * 0.5 - 0.02, winY, 0, -Math.PI / 2);
    addWindow(w * 0.5 + 0.02, winY, 0, Math.PI / 2);
    // Cozy attic window above front door
    addWindow(0, 0.55 + wallH + roofH * 0.42, d * 0.5 + 0.02, 0, 0.9, 0.95);

    // Front Porch with wooden planks, steps, columns, canopy, wreath & warm lamp!
    const porchD = 2.1;
    const porchW = 3.2;
    const porchZ = d * 0.5 + porchD * 0.5;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.34, porchD), darkWoodMat);
    deck.position.set(0, 0.17, porchZ);
    deck.receiveShadow = true;
    deck.castShadow = true;
    g.add(deck);
    // Step down to snowy path
    const step = new THREE.Mesh(new THREE.BoxGeometry(porchW * 0.72, 0.16, 0.55), darkWoodMat);
    step.position.set(0, 0.08, porchZ + porchD * 0.5 + 0.22);
    step.receiveShadow = true;
    g.add(step);
    // Porch posts + canopy
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.55, 0.16), trimMat);
      p.position.set(sx * (porchW * 0.46), 1.48, porchZ + porchD * 0.44);
      p.castShadow = true;
      g.add(p);
    }
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.35, 0.18, porchD + 0.3), roofMat);
    canopy.position.set(0, 2.8, porchZ + 0.05);
    canopy.rotation.x = 0.14;
    canopy.castShadow = true;
    g.add(canopy);
    const canopySnow = new THREE.Mesh(new THREE.BoxGeometry(porchW + 0.35, 0.2, porchD + 0.3), snowCapMat);
    canopySnow.position.set(0, 2.95, porchZ + 0.05);
    canopySnow.rotation.x = 0.14;
    g.add(canopySnow);

    // Recessed wooden front door + brass knob + Christmas wreath + house number plaque!
    const doorMat = new THREE.MeshStandardMaterial({ color: index % 2 === 0 ? 0x5c2018 : 0x263f32, roughness: 0.65 });
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.38, 0.16), trimMat);
    doorFrame.position.set(0, 1.52, d * 0.5 + 0.04);
    g.add(doorFrame);
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.18, 2.22, 0.12), doorMat);
    door.position.set(0, 1.46, d * 0.5 + 0.09);
    g.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), goldMat);
    knob.position.set(0.42, 1.38, d * 0.5 + 0.19);
    g.add(knob);
    const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.075, 6, 12), pineMat);
    wreath.position.set(0, 1.98, d * 0.5 + 0.18);
    g.add(wreath);
    const wBow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), new THREE.MeshStandardMaterial({ color: 0xd1262e, roughness: 0.45 }));
    wBow.position.set(0, 2.26, d * 0.5 + 0.21);
    g.add(wBow);

    // Glowing House Number Plaque (1..21)
    const plaqueTex = createPlaqueTexture(num);
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.5),
      new THREE.MeshStandardMaterial({ map: plaqueTex, emissiveMap: plaqueTex, emissive: 0xffd278, emissiveIntensity: 0.85, roughness: 0.35 })
    );
    plaque.position.set(-1.12, 2.02, d * 0.5 + 0.14);
    g.add(plaque);

    // Warm Porch Lamp + gentle volumetric cone
    const lampBulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffe6aa }));
    lampBulb.position.set(0.95, 2.15, d * 0.5 + 0.26);
    g.add(lampBulb);
    const porchConeMat = createVolumetricConeMaterial(0xffd080, 0.16);
    volumetricMats.push(porchConeMat);
    const porchCone = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.1, 12, 1, true), porchConeMat);
    porchCone.position.set(0.95, 1.1, d * 0.5 + 0.26);
    g.add(porchCone);

    // Target delivery ring on porch (visible softly when undelivered!)
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffd666,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.78, 28), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(-0.35, 0.365, porchZ - 0.1);
    g.add(ring);

    // Checkmark/glow beacon sprite above undelivered house
    const beacon = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowSprite, color: 0xffd97a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    beacon.scale.set(2.8, 2.8, 1);
    beacon.position.set(0, 0.55 + wallH + roofH + 2.2, 0);
    g.add(beacon);

    scene.add(g);

    // World-space door delivery point & porch wood zone
    const doorOffset = new THREE.Vector3(-0.35, 0.34, porchZ - 0.05).applyAxisAngle(new THREE.Vector3(0, 1, 0), lot.rot);
    const doorPos = new THREE.Vector3(lot.x, 0, lot.z).add(doorOffset);
    const frontApproach = new THREE.Vector3(0, 0, porchZ + 1.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), lot.rot).add(new THREE.Vector3(lot.x, 0, lot.z));

    // Porch wood footstep zone (rough AABB)
    const pCenter = new THREE.Vector3(0, 0, porchZ).applyAxisAngle(new THREE.Vector3(0, 1, 0), lot.rot).add(new THREE.Vector3(lot.x, 0, lot.z));
    porchZones.push({ minX: pCenter.x - 1.9, maxX: pCenter.x + 1.9, minZ: pCenter.z - 1.4, maxZ: pCenter.z + 1.4 });

    // Solid building collider (leaves wooden porch wide open so Santa steps onto porch!)
    colliders.push({ x: lot.x, z: lot.z, r: Math.min(w, d) * 0.5 + 0.25 });

    // Decorated outdoor Christmas Tree (Archana!) right beside each house!
    const treeSide = index % 2 === 0 ? 1 : -1;
    const treeOffset = new THREE.Vector3(treeSide * (w * 0.5 + 2.3), 0, d * 0.25).applyAxisAngle(new THREE.Vector3(0, 1, 0), lot.rot);
    createRealisticPineTree(lot.x + treeOffset.x, lot.z + treeOffset.z, 0.72 + (index % 3) * 0.1, true, false);

    houses.push({
      id: num,
      group: g,
      pos: new THREE.Vector3(lot.x, 0, lot.z),
      rot: lot.rot,
      doorPos,
      frontApproach,
      ring,
      ringMat,
      beacon,
      delivered: false,
      placedGift: null,
    });
  }

  cleanHouseLots.forEach((lot, i) => buildHouse(lot, i));

  // === 9. Scenic Forest Pines Around Village Perimeter (InstancedMesh: 384 -> 6 draw calls!) ===
  const rng = (i) => {
    const s = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    return s - Math.floor(s);
  };
  const forestSpots = [];
  for (let i = 0; i < 64; i++) {
    const ang = rng(i * 3.1) * Math.PI * 2;
    const rad = 82 + rng(i * 7.3) * 86;
    const tx = Math.cos(ang) * rad;
    const tz = Math.sin(ang) * rad;
    if (isOnPondIce(tx, tz) || Math.hypot((tx - POND_CENTER.x) / (POND_RX + 6), (tz - POND_CENTER.y) / (POND_RZ + 6)) < 1.0) continue;
    if (Math.abs(tx) < 78 && Math.abs(tz) < 78) continue;
    const s = 0.85 + rng(i * 5.9) * 0.9;
    forestSpots.push({ x: tx, y: getTerrainHeight(tx, tz), z: tz, s });
    colliders.push({ x: tx, z: tz, r: 0.72 * s });
  }
  if (forestSpots.length > 0) {
    const makeForestLayer = (geo, mat, yOff) => {
      const inst = new THREE.InstancedMesh(geo, mat, forestSpots.length);
      const dummy = new THREE.Object3D();
      forestSpots.forEach((f, idx) => {
        dummy.position.set(f.x, f.y + yOff * f.s, f.z);
        dummy.scale.setScalar(f.s);
        dummy.rotation.y = (idx * 1.7) % (Math.PI * 2);
        dummy.updateMatrix();
        inst.setMatrixAt(idx, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      inst.frustumCulled = false;
      scene.add(inst);
    };
    makeForestLayer(forestTrunkGeo, barkMat, 0.95);
    makeForestLayer(forestTierGeos[0], pineMat, 2.6);
    makeForestLayer(forestSnowGeos[0], snowCapMat, 3.55);
    makeForestLayer(forestTierGeos[1], pineMat, 4.2);
    makeForestLayer(forestSnowGeos[1], snowCapMat, 4.95);
    makeForestLayer(forestTierGeos[2], pineMat, 5.55);
  }
  // Extra cozy decorated pines around the frozen pond shore
  const pondPines = [
    [94, 21, 1.05], [116, 19, 0.92], [132, 12, 1.1], [142, -10, 1.15],
    [138, -28, 0.95], [122, -41, 1.2], [96, -42, 0.9], [80, -34, 1.0],
  ];
  for (const [px, pz, ps] of pondPines) createRealisticPineTree(px, pz, ps, true, false);

  // === 10. Realistic Snowmen & Cozy Park Benches ===
  function createSnowman(x, z, rotY = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const sMat = snowCapMat;
    const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 12), sMat); b1.position.y = 0.52; b1.castShadow = true; g.add(b1);
    const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), sMat); b2.position.y = 1.32; b2.castShadow = true; g.add(b2);
    const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), sMat); b3.position.y = 1.92; b3.castShadow = true; g.add(b3);
    // Red knitted scarf
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xb82028, roughness: 0.95 });
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 6, 14), scarfMat);
    scarf.rotation.x = Math.PI / 2; scarf.position.y = 1.66; g.add(scarf);
    // Carrot nose
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.34, 8), new THREE.MeshStandardMaterial({ color: 0xed6a1c, roughness: 0.65 }));
    nose.rotation.x = Math.PI / 2; nose.position.set(0, 1.92, 0.38); g.add(nose);
    // Coal eyes & buttons
    const coal = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9 });
    for (const ex of [-0.11, 0.11]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), coal);
      eye.position.set(ex, 2.0, 0.27); g.add(eye);
    }
    for (let k = 0; k < 3; k++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), coal);
      btn.position.set(0, 1.48 - k * 0.2, 0.42); g.add(btn);
    }
    // Top hat
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x1e1e26, roughness: 0.85 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 14), hatMat);
    brim.position.y = 2.18; g.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.38, 14), hatMat);
    crown.position.y = 2.38; crown.castShadow = true; g.add(crown);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.07, 14), scarfMat);
    band.position.y = 2.25; g.add(band);
    // Twig arms
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.85, 5), barkMat);
      arm.position.set(sx * 0.65, 1.48, 0);
      arm.rotation.z = sx * 1.1;
      g.add(arm);
    }
    scene.add(g);
    colliders.push({ x, z, r: 0.65 });
  }
  // Keep town square snowmen in attractions.js (interactive scatter + rebuild!)
  createSnowman(-28, 28, 0.6);

  // Festive town archway across main road
  const arch = new THREE.Group();
  arch.position.set(0, 0, -14);
  for (const sx of [-5.8, 5.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 6.2, 10), metalDarkMat);
    col.position.set(sx, 3.1, 0);
    col.castShadow = true;
    arch.add(col);
  }
  const spanBar = new THREE.Mesh(new THREE.TorusGeometry(5.8, 0.28, 8, 28, Math.PI), pineMat);
  spanBar.position.y = 5.4;
  spanBar.scale.set(1, 0.32, 1);
  arch.add(spanBar);
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * Math.PI;
    const bx = Math.cos(a) * 5.8;
    const by = 5.4 + Math.sin(a) * 1.86;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 6, 6),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffd268 : 0xff5a5a })
    );
    bulb.position.set(bx, by - 0.16, 0.16);
    arch.add(bulb);
  }
  scene.add(arch);

  // Stamp helper for persistent snow footprints & snowball splats!
  function stampFootprint(wx, wz, yaw, isLeft = true) {
    const u = wx / FOOTPRINT_SPAN + 0.5;
    const v = wz / FOOTPRINT_SPAN + 0.5;
    if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return;
    const cx = u * fpCanvas.width;
    const cy = v * fpCanvas.height;
    fpCtx.save();
    fpCtx.translate(cx, cy);
    fpCtx.rotate(yaw);
    // Raised bright snow rim (green channel)
    fpCtx.fillStyle = 'rgba(0, 170, 0, 0.72)';
    fpCtx.beginPath();
    fpCtx.ellipse(0, 0, 2.3, 3.6, 0, 0, Math.PI * 2);
    fpCtx.fill();
    // Recessed cool boot imprint (red channel)
    fpCtx.fillStyle = 'rgba(235, 0, 0, 0.9)';
    fpCtx.beginPath();
    fpCtx.ellipse(0, 0.15, 1.45, 2.55, 0, 0, Math.PI * 2);
    fpCtx.fill();
    fpCtx.restore();
    footprintTex.needsUpdate = true;
  }

  function stampSnowSplat(wx, wz, radius = 0.8) {
    const u = wx / FOOTPRINT_SPAN + 0.5;
    const v = wz / FOOTPRINT_SPAN + 0.5;
    if (u < 0.02 || u > 0.98 || v < 0.02 || v > 0.98) return;
    const cx = u * fpCanvas.width;
    const cy = v * fpCanvas.height;
    const rPx = (radius / FOOTPRINT_SPAN) * fpCanvas.width;
    const g = fpCtx.createRadialGradient(cx, cy, rPx * 0.15, cx, cy, rPx * 1.4);
    g.addColorStop(0, 'rgba(60, 240, 0, 0.9)');
    g.addColorStop(0.55, 'rgba(110, 180, 0, 0.55)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    fpCtx.fillStyle = g;
    fpCtx.beginPath();
    fpCtx.arc(cx, cy, rPx * 1.4, 0, Math.PI * 2);
    fpCtx.fill();
    footprintTex.needsUpdate = true;
  }

  let reflectorAllowed = true;
  function setReflectorEnabled(enabled) {
    reflectorAllowed = enabled;
    if (!enabled) reflector.visible = false;
  }

  let fadeAccum = 0;
  function updateWorld(time, dt, hasGift, playerPos = null) {
    // Distance-cull expensive planar Reflector so scene isn't rendered TWICE when away or in Fast mode!
    if (!reflectorAllowed) {
      reflector.visible = false;
    } else if (playerPos) {
      const dPond = Math.hypot(playerPos.x - POND_CENTER.x, playerPos.z - POND_CENTER.y);
      reflector.visible = dPond < 64;
    }

    // Update snow SSS twinkle uniform
    for (const m of snowMaterials) {
      if (m.userData.uTime) m.userData.uTime.value = time;
    }
    auroraMat.uniforms.uTime.value = time;
    for (const vm of volumetricMats) vm.uniforms.uTime.value = time;

    // Gentle wind sway on all realistic pine trees (Archana!)
    for (const t of animatedTrees) {
      t.pivot.rotation.z = Math.sin(time * 1.15 + t.phase) * t.amp + Math.sin(time * 2.4 + t.phase) * (t.amp * 0.35);
      t.pivot.rotation.x = Math.cos(time * 0.9 + t.phase * 1.3) * (t.amp * 0.6);
    }

    // Pulse delivery ring & beacon subtly when player holds a gift
    for (const h of houses) {
      if (h.delivered) {
        h.ring.visible = false;
        h.beacon.visible = false;
      } else {
        h.ring.visible = true;
        const pulse = 0.45 + 0.3 * Math.sin(time * 3.8 + h.id);
        h.ringMat.opacity = hasGift ? pulse + 0.25 : 0.22;
        h.ring.scale.setScalar(hasGift ? 1.0 + 0.08 * Math.sin(time * 4.5 + h.id) : 0.92);
        h.beacon.visible = hasGift;
        h.beacon.material.opacity = 0.3 + 0.25 * Math.sin(time * 2.5 + h.id);
      }
    }

    // Slowly fade oldest footprints under fresh falling snow (throttled for 0 stalls!)
    fadeAccum += dt;
    if (fadeAccum > 4.5) {
      fadeAccum = 0;
      fpCtx.fillStyle = 'rgba(0,0,0,0.02)';
      fpCtx.fillRect(0, 0, fpCanvas.width, fpCanvas.height);
      footprintTex.needsUpdate = true;
    }
  }

  // Traffic Light cycle controller (NS green 12s -> yellow 2.5s -> EW green 12s -> yellow 2.5s)
  function getTrafficState(time) {
    const cycle = 29.0;
    const t = time % cycle;
    const nsState = t < 12 ? 'green' : t < 14.5 ? 'yellow' : 'red';
    const ewState = t < 14.5 ? 'red' : t < 26.5 ? 'green' : 'yellow';
    for (const tl of trafficLights) {
      const s = tl.axis === 'NS' ? nsState : ewState;
      if (tl.state !== s) {
        tl.state = s;
        tl.redMat.emissiveIntensity = s === 'red' ? 3.2 : 0.08;
        tl.yellowMat.emissiveIntensity = s === 'yellow' ? 3.0 : 0.08;
        tl.greenMat.emissiveIntensity = s === 'green' ? 3.2 : 0.08;
        tl.glowMat.uniforms.uColor.value.setHex(
          s === 'red' ? 0xff2b2b : s === 'yellow' ? 0xffb82b : 0x28ff7a
        );
      }
    }
    return { ns: nsState, ew: ewState };
  }

  function getSurfaceType(x, z) {
    if (isOnPondIce(x, z)) return 'ice';
    for (const p of porchZones) {
      if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ) return 'wood';
    }
    if (isOnRoad(x, z)) return 'road';
    return 'snow';
  }

  return {
    houses,
    colliders,
    smokeEmitters,
    smokeSprite,
    glowSprite,
    snowCapMat,
    footprintTex,
    stampFootprint,
    stampSnowSplat,
    updateWorld,
    setReflectorEnabled,
    getTrafficState,
    getSurfaceType,
    sleighSpawnPos: new THREE.Vector3(-19.5, 0, -34.5),
    playerSpawnPos: new THREE.Vector3(-17.8, 0, -30.2),
  };
}
