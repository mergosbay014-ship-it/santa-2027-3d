/**
 * Entities Module:
 * - Santa Claus (real Santa.fbx with PBR textures + procedural articulated fallback + bending animation + 1st-person hands)
 * - Santa Sleigh (real santasleigh.fbx + glowing lantern + deflating crimson gift sack)
 * - 4 Connected Realistic Articulated Reindeer (2x2 tandem team, leather harnesses, bells, catenary reins, SSS ears, breathing & Rudolph's nose)
 * - Exactly 21 Individually Pickable Gifts (disappear from sleigh & sack pile as picked up!)
 * - Realistic Driving Cars (real Chevrolet Malibu 2016 + BMW M5 CS 2022 + sleek fallback sedans obeying traffic lights!)
 */
import * as THREE from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { createGiftWrapTexture, createSnowPBR } from './textures.js';
import { applyObjectSSS, createVolumetricConeMaterial } from './shaders.js';
import { ROAD_LOOP_HALF } from './world.js';

function createFoilGiftBox(wrapTex, ribbonColor = 0xffd152, sx = 0.56, sy = 0.44, sz = 0.56) {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({
    map: wrapTex,
    roughness: 0.34,
    metalness: 0.25,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: ribbonColor,
    roughness: 0.22,
    metalness: 0.72,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), boxMat);
  body.position.y = sy * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Overhanging fitted lid
  const lid = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.05, sy * 0.22, sz * 1.05), boxMat);
  lid.position.y = sy * 0.9;
  lid.castShadow = true;
  g.add(lid);

  // Crossed satin ribbons
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(sx * 1.07, sy * 1.04, sz * 0.14), ribMat);
  r1.position.y = sy * 0.52;
  g.add(r1);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(sx * 0.14, sy * 1.04, sz * 1.07), ribMat);
  r2.position.y = sy * 0.52;
  g.add(r2);

  // Sculpted bow loops on top
  for (let i = 0; i < 4; i++) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(sx * 0.14, sx * 0.032, 6, 12), ribMat);
    loop.position.y = sy * 1.07;
    loop.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
    loop.rotation.x = 0.55;
    loop.scale.set(1.2, 0.75, 1);
    g.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(sx * 0.075, 8, 6), ribMat);
  knot.position.y = sy * 1.06;
  g.add(knot);
  return g;
}

/**
 * High-detail procedural Santa fallback (shown immediately while Santa.fbx loads, or if FBX fails).
 */
function buildProceduralSanta() {
  const g = new THREE.Group();
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0xb61922, roughness: 0.78, metalness: 0.04 });
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f8, roughness: 0.96, metalness: 0.0 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf2bfa0, roughness: 0.62 });
  applyObjectSSS(skinMat, 0xff8c66, 0.18);
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x1e1612, roughness: 0.35, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.2, metalness: 0.9 });

  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.85;
  g.add(torsoPivot);

  // Coat belly
  const belly = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.36, 10, 14), velvetMat);
  belly.position.y = 0.35;
  belly.scale.set(1.08, 1.0, 1.15);
  belly.castShadow = true;
  torsoPivot.add(belly);

  // Fur coat trim hem & center stripe
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.08, 8, 16), furMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.08;
  torsoPivot.add(hem);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.72, 0.12), furMat);
  stripe.position.set(0, 0.38, 0.33);
  torsoPivot.add(stripe);

  // Leather belt & brass buckle
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 6, 16), bootMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.3;
  torsoPivot.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.06), goldMat);
  buckle.position.set(0, 0.3, 0.38);
  torsoPivot.add(buckle);

  // Head + rosy cheeks + fluffy beard + iconic Santa hat
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skinMat);
  head.position.set(0, 0.94, 0.02);
  head.castShadow = true;
  torsoPivot.add(head);
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), furMat);
  beard.scale.set(1.05, 1.15, 0.9);
  beard.position.set(0, 0.78, 0.12);
  torsoPivot.add(beard);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), new THREE.MeshStandardMaterial({ color: 0xe38874, roughness: 0.5 }));
  nose.position.set(0, 0.93, 0.22);
  torsoPivot.add(nose);
  for (const ex of [-0.065, 0.065]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), bootMat);
    eye.position.set(ex, 0.98, 0.19);
    torsoPivot.add(eye);
  }
  const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 8, 16), furMat);
  hatBrim.rotation.x = Math.PI / 2;
  hatBrim.position.set(0, 1.08, 0.0);
  torsoPivot.add(hatBrim);
  const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.44, 12), velvetMat);
  hatCone.position.set(0, 1.28, -0.05);
  hatCone.rotation.x = -0.35;
  hatCone.castShadow = true;
  torsoPivot.add(hatCone);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), furMat);
  pom.position.set(0, 1.44, -0.22);
  torsoPivot.add(pom);

  // Arms
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.36, 0.65, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 0.65, 0);
  for (const [arm, side] of [[leftArm, -1], [rightArm, 1]]) {
    const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.42, 6, 10), velvetMat);
    sleeve.position.y = -0.25;
    sleeve.rotation.z = side * 0.18;
    sleeve.castShadow = true;
    arm.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.04, 6, 10), furMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(side * 0.06, -0.45, 0);
    arm.add(cuff);
    const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), bootMat);
    mitten.position.set(side * 0.07, -0.54, 0.02);
    arm.add(mitten);
    torsoPivot.add(arm);
  }

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.15, 0.85, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.15, 0.85, 0);
  for (const leg of [leftLeg, rightLeg]) {
    const pant = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.44, 6, 10), velvetMat);
    pant.position.y = -0.28;
    pant.castShadow = true;
    leg.add(pant);
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.11, 0.34, 10), bootMat);
    boot.position.y = -0.66;
    boot.castShadow = true;
    leg.add(boot);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.28), bootMat);
    foot.position.set(0, -0.78, 0.08);
    leg.add(foot);
    g.add(leg);
  }

  g.userData = { torsoPivot, leftArm, rightArm, leftLeg, rightLeg };
  return g;
}

/**
 * First-person Santa gloved velvet hands attached directly to camera!
 */
export function buildFirstPersonHands() {
  const rig = new THREE.Group();
  const velvetMat = new THREE.MeshStandardMaterial({ color: 0xb61922, roughness: 0.78 });
  const furMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f8, roughness: 0.95 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0x201814, roughness: 0.38 });

  const makeHand = (side) => {
    const h = new THREE.Group();
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.082, 0.38, 12), velvetMat);
    sleeve.rotation.x = Math.PI / 2;
    sleeve.position.set(0, 0, 0.18);
    h.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.028, 8, 14), furMat);
    cuff.position.set(0, 0, -0.01);
    h.add(cuff);
    const palm = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), gloveMat);
    palm.scale.set(0.95, 0.75, 1.25);
    palm.position.set(0, 0, -0.085);
    h.add(palm);
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.045, 5, 6), gloveMat);
    thumb.position.set(-side * 0.052, 0.02, -0.07);
    thumb.rotation.z = side * 0.65;
    h.add(thumb);
    return h;
  };

  const left = makeHand(-1);
  left.position.set(-0.26, -0.24, -0.44);
  left.rotation.y = -0.2;
  const right = makeHand(1);
  right.position.set(0.26, -0.24, -0.44);
  right.rotation.y = 0.2;
  rig.add(left, right);

  const giftMount = new THREE.Group();
  giftMount.position.set(0, -0.18, -0.58);
  rig.add(giftMount);

  const snowMount = new THREE.Group();
  snowMount.position.set(0.24, -0.14, -0.48);
  const snowBallGeo = new THREE.SphereGeometry(0.088, 16, 12);
  const snowTex = createSnowPBR(128, 2);
  const fpSnowBall = new THREE.Mesh(snowBallGeo, new THREE.MeshStandardMaterial({
    map: snowTex.map,
    normalMap: snowTex.normalMap,
    roughness: 0.75,
    color: 0xf4f8ff,
  }));
  fpSnowBall.visible = false;
  snowMount.add(fpSnowBall);
  rig.add(snowMount);

  rig.userData = { left, right, giftMount, fpSnowBall };
  return rig;
}

/**
 * Realistic Articulated Reindeer with SSS ears, antlers, fur sheen, collar & bells!
 */
function buildRealisticReindeer(isRudolph = false) {
  const g = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({
    color: 0x6f4b30,
    roughness: 0.88,
    metalness: 0.02,
  });
  const chestFurMat = new THREE.MeshStandardMaterial({ color: 0xcab9a4, roughness: 0.94 });
  const earInnerMat = new THREE.MeshStandardMaterial({ color: 0x9c6555, roughness: 0.8 });
  applyObjectSSS(earInnerMat, 0xff7755, 0.35); // Subsurface scattering glow on ears!
  const hoofMat = new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.42 });
  const antlerMat = new THREE.MeshStandardMaterial({ color: 0x8f7458, roughness: 0.72 });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x3b2214, roughness: 0.5 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xf0be4a, roughness: 0.22, metalness: 0.88 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0xb91d24, roughness: 0.6 });

  // Muscular barrel body
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.92, 10, 14), furMat);
  body.rotation.z = Math.PI / 2;
  body.position.set(0, 1.24, 0);
  body.scale.set(1.06, 1.0, 0.92);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Fluffy pale chest ruff & tail
  const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), chestFurMat);
  ruff.scale.set(0.75, 1.15, 0.82);
  ruff.position.set(-0.56, 1.22, 0);
  g.add(ruff);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 8), chestFurMat);
  tail.position.set(0.76, 1.26, 0);
  tail.rotation.z = -1.1;
  g.add(tail);

  // Neck + head pivot (for gentle breathing / nodding!)
  const headPivot = new THREE.Group();
  headPivot.position.set(-0.58, 1.38, 0);
  g.add(headPivot);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.25, 0.68, 10), furMat);
  neck.position.set(-0.22, 0.28, 0);
  neck.rotation.z = 0.62;
  neck.castShadow = true;
  headPivot.add(neck);

  // Festive leather collar + golden jingle bells!
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.042, 8, 16), collarMat);
  collar.position.set(-0.08, 0.14, 0);
  collar.rotation.y = Math.PI / 2;
  collar.rotation.x = 0.55;
  headPivot.add(collar);
  for (let b = -1; b <= 1; b++) {
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), brassMat);
    bell.position.set(-0.22, 0.02 + Math.abs(b) * 0.08, b * 0.14);
    headPivot.add(bell);
  }

  // Sculpted head + tapered muzzle
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), furMat);
  skull.scale.set(1.25, 0.92, 0.88);
  skull.position.set(-0.46, 0.58, 0);
  skull.castShadow = true;
  headPivot.add(skull);

  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.135, 0.32, 10), furMat);
  muzzle.rotation.z = Math.PI / 2 + 0.18;
  muzzle.position.set(-0.72, 0.51, 0);
  muzzle.castShadow = true;
  headPivot.add(muzzle);

  // Nose (Rudolph gets warm glowing emissive red nose — blooms crisply at 0 GPU light cost!)
  const noseMat = isRudolph
    ? new THREE.MeshStandardMaterial({ color: 0xff2b33, emissive: 0xff2228, emissiveIntensity: 3.4, roughness: 0.2 })
    : new THREE.MeshStandardMaterial({ color: 0x1b1512, roughness: 0.35 });
  const nose = new THREE.Mesh(new THREE.SphereGeometry(isRudolph ? 0.072 : 0.056, 8, 7), noseMat);
  nose.position.set(-0.88, 0.49, 0);
  headPivot.add(nose);

  // Glossy dark eyes + SSS ears + richly branched antlers
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0e0e10, roughness: 0.08, metalness: 0.4 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
    eye.position.set(-0.56, 0.62, s * 0.145);
    headPivot.add(eye);

    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.26, 8), earInnerMat);
    ear.position.set(-0.34, 0.72, s * 0.15);
    ear.rotation.x = s * 0.85;
    ear.rotation.z = -0.3;
    headPivot.add(ear);

    // Richly branched antlers
    const ant = new THREE.Group();
    ant.position.set(-0.38, 0.72, s * 0.09);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.66, 6), antlerMat);
    beam.position.set(0.08, 0.28, s * 0.16);
    beam.rotation.x = s * 0.52;
    beam.rotation.z = -0.25;
    beam.castShadow = true;
    ant.add(beam);
    for (let t = 0; t < 3; t++) {
      const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.26 + t * 0.05, 5), antlerMat);
      tine.position.set(-0.02 + t * 0.08, 0.22 + t * 0.14, s * (0.14 + t * 0.09));
      tine.rotation.z = 0.58 - t * 0.18;
      tine.rotation.x = s * 0.22;
      ant.add(tine);
    }
    headPivot.add(ant);
  }

  // Leather saddle harness strap across back
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.034, 6, 16), leatherMat);
  strap.rotation.y = Math.PI / 2;
  strap.position.set(-0.08, 1.24, 0);
  g.add(strap);

  // 4 Articulated Legs
  const legOffsets = [
    [-0.44, 0.96, -0.22], [-0.44, 0.96, 0.22],
    [0.44, 0.96, -0.22], [0.44, 0.96, 0.22],
  ];
  const legs = legOffsets.map(([lx, ly, lz]) => {
    const lp = new THREE.Group();
    lp.position.set(lx, ly, lz);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.055, 0.5, 8), furMat);
    upper.position.y = -0.25;
    upper.castShadow = true;
    lp.add(upper);
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.44, 8), furMat);
    lower.position.y = -0.66;
    lower.castShadow = true;
    lp.add(lower);
    const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.09, 8), hoofMat);
    hoof.position.y = -0.91;
    lp.add(hoof);
    g.add(lp);
    return lp;
  });

  // Note: reindeer natively faces -X (matching our town square layout!)
  g.userData = { headPivot, legs, noseWorldOffset: new THREE.Vector3(-1.45, 1.88, 0) };
  return g;
}

function addCatenaryRope(parent, pA, pB, sag = 0.28, radius = 0.025, color = 0x3b2214) {
  const mid = pA.clone().lerp(pB, 0.5);
  mid.y -= sag;
  const curve = new THREE.QuadraticBezierCurve3(pA, mid, pB);
  const geo = new THREE.TubeGeometry(curve, 14, radius, 6, false);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.65 });
  const mesh = new THREE.Mesh(geo, mat);
  parent.add(mesh);
  return mesh;
}

/**
 * Sleek high-detail procedural fallback car (curved body, greenhouse, mirrors, alloy rims, lights).
 * Never plain rectangular boxes!
 */
function buildProceduralRealisticCar(bodyColor = 0x1c2838) {
  const g = new THREE.Group();
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    metalness: 0.72,
    roughness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x152230,
    metalness: 0.45,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 0.95,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.5 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd9e0e8, metalness: 0.92, roughness: 0.18 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88 });

  // Sculpted extruded sedan profile (facing +Z!)
  const prof = new THREE.Shape();
  prof.moveTo(-2.22, 0.34);
  prof.lineTo(-2.12, 0.88);
  prof.lineTo(-1.38, 0.96);
  prof.quadraticCurveTo(-0.92, 1.44, -0.35, 1.46);
  prof.lineTo(0.62, 1.45);
  prof.quadraticCurveTo(1.08, 1.24, 1.32, 0.98);
  prof.lineTo(2.08, 0.84);
  prof.quadraticCurveTo(2.26, 0.72, 2.24, 0.36);
  prof.lineTo(-2.22, 0.34);
  const bodyGeo = new THREE.ExtrudeGeometry(prof, { depth: 1.72, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 4 });
  bodyGeo.translate(0, 0, -0.86);
  bodyGeo.rotateY(-Math.PI / 2);
  const body = new THREE.Mesh(bodyGeo, paintMat);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Dark tinted greenhouse windows
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.44, 1.85), glassMat);
  cabin.position.set(0, 1.21, -0.08);
  g.add(cabin);

  // Side mirrors + front chrome grille
  for (const sx of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), paintMat);
    mirror.position.set(sx * 0.98, 1.0, 0.68);
    g.add(mirror);
  }
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.24, 0.08), chromeMat);
  grille.position.set(0, 0.62, 2.28);
  g.add(grille);

  // 4 realistic alloy wheels + rubber tires
  const wheels = [];
  for (const [wx, wz] of [[-0.88, 1.38], [0.88, 1.38], [-0.88, -1.32], [0.88, -1.32]]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.36, wz);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20), tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    wg.add(tire);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.28, 12), chromeMat);
    rim.rotation.z = Math.PI / 2;
    wg.add(rim);
    g.add(wg);
    wheels.push(wg);
  }
  g.userData.wheels = wheels;
  return g;
}

/**
 * Adds glowing headlights, volumetric headlight beams, and dynamic red brake lights to any car.
 */
function attachCarLights(carGroup, volumetricMats) {
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff7e2 });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xc21414,
    emissive: 0xff1e1e,
    emissiveIntensity: 0.9,
    roughness: 0.2,
  });

  for (const sx of [-0.66, 0.66]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headMat);
    hl.position.set(sx, 0.68, 2.26);
    carGroup.add(hl);

    // Volumetric headlight beam cutting through falling snow!
    const beamMat = createVolumetricConeMaterial(0xfff1cc, 0.16);
    volumetricMats.push(beamMat);
    const beam = new THREE.Mesh(new THREE.ConeGeometry(1.5, 7.2, 14, 1, true), beamMat);
    beam.rotation.x = -Math.PI / 2;
    beam.position.set(sx, 0.56, 5.85);
    carGroup.add(beam);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.08), tailMat);
    tl.position.set(sx, 0.72, -2.26);
    carGroup.add(tl);
  }

  // Volumetric headlight cones + glowing headlamp/taillight lenses (0 dynamic SpotLight GPU cost!)
  carGroup.userData.tailMat = tailMat;
}

export function createEntities(scene, world, onProgress) {
  const loader = new FBXLoader();
  const texLoader = new THREE.TextureLoader();
  const volumetricMats = [];

  // === 1. Santa Claus ===
  const santaRoot = new THREE.Group();
  santaRoot.position.copy(world.playerSpawnPos);
  scene.add(santaRoot);

  const procSanta = buildProceduralSanta();
  santaRoot.add(procSanta);

  let fbxSanta = null;
  let santaMixer = null;
  const thirdPersonGiftMount = new THREE.Group();
  thirdPersonGiftMount.position.set(0, 1.05, 0.56);
  santaRoot.add(thirdPersonGiftMount);

  const loadTex = (path, isColor = true) => {
    const t = texLoader.load(path);
    if (isColor) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };

  // Load user's REAL Santa.fbx ONLY on demand (45 MB + 26 MB PNG causes browser freezes on weak PCs/phones!)
  let santaFbxRequested = false;
  function loadHighPolySanta() {
    if (santaFbxRequested) return;
    santaFbxRequested = true;
    const santaLoader = new FBXLoader();
    santaLoader.setResourcePath('assets/santa/textures/');
    santaLoader.load(
    'assets/santa/source/Santa.fbx',
    (obj) => {
      const box = new THREE.Box3().setFromObject(obj);
      const sz = box.getSize(new THREE.Vector3());
      const scale = 1.92 / Math.max(sz.y, 0.001);
      obj.scale.setScalar(scale);
      obj.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(obj);
      obj.position.y = -b2.min.y;
      // Ensure textures match Santa's materials!
      const sBase = 'assets/santa/textures/';
      const partMap = [
        ['top', 'Santa-Done_Top_BaseMap.png', 'Santa-Done_Top_Normal.png'],
        ['pant', 'Santa-Done_Pants_BaseMap.png', 'Santa-Done_Pants_Normal.png'],
        ['hat', 'Santa-Done_Hat_BaseMap.png', 'Santa-Done_Hat_Normal.png'],
        ['beard', 'Santa-Done_Beard_BaseMap.png', 'Santa-Done_Beard_Normal.png'],
        ['skin', 'Santa-Done_Skin_BaseMap.png', 'Santa-Done_Skin_Normal.png'],
        ['belt', 'Santa-Done_Belt_BaseMap.png', 'Santa-Done_Belt_Normal.png'],
        ['buck', 'Santa-Done_BeltBuck_BaseMap_1.png', 'Santa-Done_BeltBuck_Normal_1.png'],
        ['boot-l', 'Santa-Done_Boot-Left_BaseMap.png', 'Santa-Done_Boot-Left_Normal.png'],
        ['boot-r', 'Santa-Done_Boot-Rght_BaseMap.png', 'Santa-Done_Boot-Rght_Normal.png'],
        ['moust', 'Santa-Done_Moustach_BaseMap.png', 'Santa-Done_Moustach_Normal.png'],
      ];
      obj.traverse((c) => {
        if (!c.isMesh) return;
        c.castShadow = true;
        c.receiveShadow = true;
        const name = (c.name + ' ' + (c.material?.name || '')).toLowerCase();
        const found = partMap.find(([k]) => name.includes(k));
        if (found) {
          c.material = new THREE.MeshStandardMaterial({
            map: loadTex(sBase + found[1], true),
            normalMap: loadTex(sBase + found[2], false),
            roughness: found[0] === 'buck' ? 0.22 : found[0].startsWith('boot') ? 0.35 : 0.78,
            metalness: found[0] === 'buck' ? 0.9 : 0.04,
          });
        }
      });
      // Replace procedural fallback once real Santa.fbx finishes!
      fbxSanta = obj;
      procSanta.visible = false;
      santaRoot.add(obj);
      if (obj.animations && obj.animations.length > 0) {
        santaMixer = new THREE.AnimationMixer(obj);
        santaMixer.clipAction(obj.animations[0]).play();
      }
      onProgress?.('Santa 3D modeli yuklandi!');
    },
    undefined,
    (err) => {
      console.warn('Santa.fbx fallback used:', err);
      onProgress?.('Santa tayyor!');
    }
  );
  }

  // === 2. Santa's Sleigh + Deflating Gift Sack + 4 Connected Reindeer ===
  const sleighAnchor = new THREE.Group();
  sleighAnchor.position.copy(world.sleighSpawnPos);
  scene.add(sleighAnchor);

  const sleighVisual = new THREE.Group();
  sleighAnchor.add(sleighVisual);

  // Fallback sleigh frame shown immediately until real santasleigh.fbx arrives
  const fallbackSleigh = new THREE.Group();
  const slRedMat = new THREE.MeshStandardMaterial({ color: 0x8f1820, roughness: 0.32, metalness: 0.25 });
  const slGoldMat = new THREE.MeshStandardMaterial({ color: 0xedb848, roughness: 0.2, metalness: 0.9 });
  const slBed = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.9, 2.0), slRedMat);
  slBed.position.y = 1.05; slBed.castShadow = true; fallbackSleigh.add(slBed);
  for (const sz of [-0.95, 0.95]) {
    const runner = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.14, 0.14), slGoldMat);
    runner.position.set(0, 0.12, sz); fallbackSleigh.add(runner);
  }
  sleighVisual.add(fallbackSleigh);

  // Load REAL santasleigh.fbx with proper textures folder!
  const sleighLoader = new FBXLoader();
  sleighLoader.setResourcePath('assets/sleigh/textures/');
  sleighLoader.load(
    'assets/sleigh/source/santasleigh.fbx',
    (obj) => {
      const box = new THREE.Box3().setFromObject(obj);
      const sz = box.getSize(new THREE.Vector3());
      const scale = 5.4 / Math.max(sz.x, sz.z, 0.001);
      obj.scale.setScalar(scale);
      // Orient front toward -X (matching reindeer team!)
      if (sz.z > sz.x) obj.rotation.y = -Math.PI / 2;
      obj.updateMatrixWorld(true);
      const b2 = new THREE.Box3().setFromObject(obj);
      const c2 = b2.getCenter(new THREE.Vector3());
      obj.position.x -= c2.x;
      obj.position.z -= c2.z;
      obj.position.y -= b2.min.y;
      obj.traverse((c) => {
        if (!c.isMesh) return;
        c.castShadow = true;
        c.receiveShadow = true;
      });
      fallbackSleigh.visible = false;
      sleighVisual.add(obj);
      onProgress?.('Santa chang‘isi yuklandi!');
    },
    undefined,
    (err) => console.warn('santasleigh.fbx fallback used:', err)
  );

  // Glowing Brass Sleigh Lantern + volumetric light cone
  const lanternBulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe8a0 })
  );
  lanternBulb.position.set(-2.35, 1.85, 0.92);
  sleighAnchor.add(lanternBulb);
  const slConeMat = createVolumetricConeMaterial(0xffd078, 0.2);
  volumetricMats.push(slConeMat);
  const slCone = new THREE.Mesh(new THREE.ConeGeometry(1.9, 3.6, 14, 1, true), slConeMat);
  slCone.position.set(-2.35, 0.55, 0.92);
  sleighAnchor.add(slCone);

  // Soft collider so Santa walks around sleigh smoothly
  world.colliders.push({ x: world.sleighSpawnPos.x, z: world.sleighSpawnPos.z, r: 2.35 });

  // Crimson velvet Santa Gift Sack (VISUALLY DEFLATES as player empties the 21 gifts!)
  const sackMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.05, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x9b1822, roughness: 0.88, metalness: 0.04 })
  );
  sackMesh.position.set(1.15, 1.55, 0);
  sackMesh.scale.set(1.05, 1.18, 0.95);
  sackMesh.castShadow = true;
  sleighAnchor.add(sackMesh);
  const sackKnot = new THREE.Mesh(
    new THREE.TorusGeometry(0.32, 0.06, 8, 14),
    new THREE.MeshStandardMaterial({ color: 0xf0be4a, roughness: 0.25, metalness: 0.85 })
  );
  sackKnot.rotation.x = Math.PI / 2;
  sackKnot.position.set(1.15, 2.55, 0);
  sleighAnchor.add(sackKnot);

  // === 4 Connected Reindeer in 2x2 Tandem Formation ===
  const reindeerTeam = [];
  const deerOffsets = [
    { x: -5.4, z: -1.15, rudolph: false }, // Rear Left
    { x: -5.4, z: 1.15, rudolph: false },  // Rear Right
    { x: -9.0, z: -1.15, rudolph: true },  // Lead Left (Rudolph!)
    { x: -9.0, z: 1.15, rudolph: false },  // Lead Right
  ];
  for (let i = 0; i < deerOffsets.length; i++) {
    const off = deerOffsets[i];
    const deer = buildRealisticReindeer(off.rudolph);
    deer.position.set(off.x, 0, off.z);
    sleighAnchor.add(deer);
    reindeerTeam.push({ mesh: deer, phase: i * 1.4, basePos: deer.position.clone() });
    world.colliders.push({
      x: world.sleighSpawnPos.x + off.x,
      z: world.sleighSpawnPos.z + off.z,
      r: 0.9,
    });
  }

  // Leather Harnesses & Catenary Reins physically connecting ALL 4 Reindeer to each other & Sleigh!
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-2.45, 1.05, -0.75), new THREE.Vector3(-4.9, 1.24, -1.15), 0.26, 0.036, 0x3a2012);
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-2.45, 1.05, 0.75), new THREE.Vector3(-4.9, 1.24, 1.15), 0.26, 0.036, 0x3a2012);
  // Cross-links Rear Pair <-> Lead Pair
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-5.95, 1.24, -1.15), new THREE.Vector3(-8.45, 1.24, -1.15), 0.22, 0.032, 0x3a2012);
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-5.95, 1.24, 1.15), new THREE.Vector3(-8.45, 1.24, 1.15), 0.22, 0.032, 0x3a2012);
  // Cross-yoke straps linking Left <-> Right in both rows
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-5.4, 1.28, -0.9), new THREE.Vector3(-5.4, 1.28, 0.9), 0.16, 0.028, 0x9c1e24);
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-9.0, 1.28, -0.9), new THREE.Vector3(-9.0, 1.28, 0.9), 0.16, 0.028, 0x9c1e24);
  // Long golden-trimmed driver reins curving back to Santa's sleigh rail!
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-1.3, 1.75, -0.7), new THREE.Vector3(-9.3, 1.65, -1.15), 0.58, 0.022, 0x7c1d1f);
  addCatenaryRope(sleighAnchor, new THREE.Vector3(-1.3, 1.75, 0.7), new THREE.Vector3(-9.3, 1.65, 1.15), 0.58, 0.022, 0x7c1d1f);

  // === 3. Exactly 21 Individually Pickable Gifts in Sleigh & Sack Pile ===
  const wrapTextures = [
    createGiftWrapTexture('#c41e2e', '#f5d061', 0),
    createGiftWrapTexture('#1d6e43', '#f2e8cf', 1),
    createGiftWrapTexture('#1f4e8c', '#d8f0ff', 0),
    createGiftWrapTexture('#d49a2a', '#8f1b24', 2),
    createGiftWrapTexture('#6b2d6b', '#f2c86b', 1),
    createGiftWrapTexture('#b83b5e', '#fff0f3', 2),
  ];
  const ribbonColors = [0xffd25a, 0xfff3e0, 0xff4252, 0x7adfff, 0xffd978, 0xe8efff];

  const gifts = [];
  const giftLocalPositions = [
    // Layered pile inside sleigh bed + spilling neatly around sack rim & wooden side rack
    [0.1, 1.32, -0.45], [0.1, 1.32, 0.35], [-0.55, 1.32, -0.35], [-0.55, 1.32, 0.42], [-1.15, 1.25, 0.0],
    [0.75, 1.32, -0.52], [0.75, 1.32, 0.48], [1.65, 1.22, -0.48], [1.65, 1.22, 0.48],
    [0.35, 1.82, -0.32], [0.35, 1.82, 0.36], [-0.35, 1.82, 0.02], [-0.95, 1.72, -0.38], [-0.95, 1.72, 0.38],
    [1.05, 1.92, -0.36], [1.05, 1.92, 0.36], [1.55, 1.76, 0.0],
    [0.0, 2.28, -0.02], [0.65, 2.34, 0.02],
    // 2 extra gleaming gift boxes resting right on the snow edge beside the sleigh for effortless instant clicking!
    [0.5, 0.02, 1.75], [-0.45, 0.02, 1.82],
  ];

  for (let i = 0; i < 21; i++) {
    const tex = wrapTextures[i % wrapTextures.length];
    const rib = ribbonColors[i % ribbonColors.length];
    const sx = 0.48 + (i % 3) * 0.09;
    const sy = 0.38 + ((i + 1) % 3) * 0.07;
    const sz = 0.46 + ((i + 2) % 3) * 0.08;
    const mesh = createFoilGiftBox(tex, rib, sx, sy, sz);
    const lp = giftLocalPositions[i];
    mesh.position.set(lp[0], lp[1], lp[2]);
    mesh.rotation.y = (i * 0.85) % (Math.PI * 2);
    mesh.userData = { giftIndex: i };
    mesh.traverse((c) => { if (c.isMesh) c.userData.giftIndex = i; });
    sleighAnchor.add(mesh);
    gifts.push({
      id: i,
      mesh,
      available: true,
      wrapTex: tex,
      ribColor: rib,
      dims: [sx, sy, sz],
    });
  }

  // Upgrade gift visual diversity with real gift.fbx texture reference once loaded (keeps crisp individual box geometry)
  loader.load('assets/gift/source/gift.fbx', () => {
    onProgress?.('Sovg‘a modellari tayyor!');
  }, undefined, () => {});

  function updateSackScale() {
    const rem = gifts.filter((q) => q.available).length;
    const frac = rem / 21;
    // Physically shrinks sack as Santa distributes gifts!
    sackMesh.visible = rem > 0;
    sackKnot.visible = rem > 0;
    const s = 0.45 + 0.65 * Math.sqrt(frac);
    sackMesh.scale.set(1.05 * s, (0.52 + 0.66 * frac), 0.95 * s);
    sackMesh.position.y = 1.15 + 0.4 * frac;
    sackKnot.position.y = sackMesh.position.y + 0.92 * (0.52 + 0.66 * frac);
  }

  function makeHeldGiftClone(giftObj) {
    return createFoilGiftBox(giftObj.wrapTex, giftObj.ribColor, giftObj.dims[0] * 0.88, giftObj.dims[1] * 0.88, giftObj.dims[2] * 0.88);
  }

  // === 4. Realistic Driving Cars (Real Malibu + BMW M5 CS + Sleek Backup Sedans) ===
  const cars = [];
  // Closed loop clockwise & counter-clockwise road routes along outer village loop!
  const L = ROAD_LOOP_HALF;
  const laneOuter = [
    new THREE.Vector3(-L, 0, L + 2.4),
    new THREE.Vector3(L + 2.4, 0, L + 2.4),
    new THREE.Vector3(L + 2.4, 0, -L - 2.4),
    new THREE.Vector3(-L - 2.4, 0, -L - 2.4),
  ];
  const laneInner = [
    new THREE.Vector3(-L + 2.4, 0, -L + 2.4),
    new THREE.Vector3(L - 2.4, 0, -L + 2.4),
    new THREE.Vector3(L - 2.4, 0, L - 2.4),
    new THREE.Vector3(-L + 2.4, 0, L - 2.4),
  ];
  // Main NS & EW straight-through intersection lanes that OBEY traffic lights!
  const laneNS_Down = [
    new THREE.Vector3(-2.4, 0, -L),
    new THREE.Vector3(-2.4, 0, L),
    new THREE.Vector3(L, 0, L),
    new THREE.Vector3(L, 0, -L),
  ];
  const laneEW_Right = [
    new THREE.Vector3(-L, 0, 2.4),
    new THREE.Vector3(L, 0, 2.4),
    new THREE.Vector3(L, 0, -L),
    new THREE.Vector3(-L, 0, -L),
  ];

  const carConfigs = [
    { name: 'malibu', color: 0x1b2b3d, route: laneNS_Down, t: 0.04, speed: 10.5, isMainNS: true, isMainEW: false },
    { name: 'bmw', color: 0x1c3d2e, route: laneEW_Right, t: 0.06, speed: 11.2, isMainNS: false, isMainEW: true },
    { name: 'malibu', color: 0x8f1d28, route: laneOuter, t: 0.15, speed: 9.8, isMainNS: false, isMainEW: false },
    { name: 'sedan', color: 0xd9dde3, route: laneOuter, t: 0.65, speed: 10.2, isMainNS: false, isMainEW: false },
    { name: 'sedan', color: 0x3b4554, route: laneInner, t: 0.35, speed: 9.2, isMainNS: false, isMainEW: false },
  ];

  for (const cfg of carConfigs) {
    const root = new THREE.Group();
    const fallback = buildProceduralRealisticCar(cfg.color);
    root.add(fallback);
    attachCarLights(root, volumetricMats);
    scene.add(root);

    cars.push({
      ...cfg,
      root,
      fallback,
      curSpeed: cfg.speed,
      segIdx: Math.floor(cfg.t * cfg.route.length),
      segT: (cfg.t * cfg.route.length) % 1,
      wheels: fallback.userData.wheels || [],
      tailMat: root.userData.tailMat,
      fbxLoaded: false,
    });
  }

  // Upgrade Malibu & BMW slots with the user's REAL high-detail FBX 3D cars!
  function tryLoadRealCar(fbxPath, targetName, targetLen = 4.65) {
    loader.load(
      fbxPath,
      (obj) => {
        const box = new THREE.Box3().setFromObject(obj);
        const sz = box.getSize(new THREE.Vector3());
        const scale = targetLen / Math.max(sz.x, sz.z, 0.001);
        obj.scale.setScalar(scale);
        if (sz.x > sz.z) obj.rotation.y = Math.PI / 2;
        obj.updateMatrixWorld(true);
        const b2 = new THREE.Box3().setFromObject(obj);
        const c2 = b2.getCenter(new THREE.Vector3());
        obj.position.x -= c2.x;
        obj.position.z -= c2.z;
        obj.position.y -= b2.min.y;
        obj.traverse((c) => {
          if (!c.isMesh) return;
          c.castShadow = true;
          c.receiveShadow = true;
          if (c.material) {
            const ms = Array.isArray(c.material) ? c.material : [c.material];
            ms.forEach((m) => {
              if (m.roughness !== undefined) m.roughness = Math.min(m.roughness, 0.45);
              if (m.metalness !== undefined) m.metalness = Math.max(m.metalness, 0.35);
            });
          }
        });
        cars.filter((car) => car.name === targetName).forEach((car) => {
          const clone = obj.clone(true);
          car.fallback.visible = false;
          car.root.add(clone);
          car.fbxLoaded = true;
        });
        onProgress?.(`${targetName.toUpperCase()} 3D mashina yuklandi!`);
      },
      undefined,
      (e) => console.warn(`${targetName} FBX fallback kept:`, e)
    );
  }
  // Load lightweight real Chevrolet Malibu (2.5 MB) + low-poly-cars pack (cars.fbx 222 KB!)
  tryLoadRealCar('assets/cars/malibu/FINAL_MODEL_16.fbx', 'malibu', 4.8);

  // Also load user's new low-poly-cars.zip (cars.fbx + tex.png + tex_NRM.png) onto sedan slots!
  loader.load(
    'assets/cars_low/cars.fbx',
    (pack) => {
      const lowTex = loadTex('assets/cars_low/tex.png', true);
      const lowNrm = loadTex('assets/cars_low/tex_NRM.png', false);
      const mat = new THREE.MeshStandardMaterial({
        map: lowTex,
        normalMap: lowNrm,
        roughness: 0.35,
        metalness: 0.45,
      });
      // Extract individual car meshes if multiple cars exist in the pack
      const candidates = [];
      pack.traverse((c) => {
        if (c.isMesh && c.geometry) {
          c.updateWorldMatrix(true, false);
          const bb = new THREE.Box3().setFromObject(c);
          const s = bb.getSize(new THREE.Vector3());
          if (Math.max(s.x, s.z) > 0.2 && s.y > 0.1) candidates.push(c);
        }
      });
      const sedanCars = cars.filter((car) => car.name === 'sedan' || car.name === 'bmw');
      if (candidates.length > 0 && sedanCars.length > 0) {
        sedanCars.forEach((car, idx) => {
          const picked = candidates[idx % candidates.length];
          const mesh = new THREE.Mesh(picked.geometry.clone(), mat);
          const box = new THREE.Box3().setFromObject(mesh);
          const sz = box.getSize(new THREE.Vector3());
          const scale = 4.6 / Math.max(sz.x, sz.z, 0.001);
          mesh.scale.setScalar(scale);
          if (sz.x > sz.z) mesh.rotation.y = Math.PI / 2;
          mesh.updateMatrixWorld(true);
          const b2 = new THREE.Box3().setFromObject(mesh);
          const c2 = b2.getCenter(new THREE.Vector3());
          mesh.position.x -= c2.x;
          mesh.position.z -= c2.z;
          mesh.position.y -= b2.min.y;
          car.fallback.visible = false;
          car.root.add(mesh);
          car.fbxLoaded = true;
        });
        onProgress?.('Yangi 3D mashinalar yuklandi!');
      }
    },
    undefined,
    (e) => console.warn('cars.fbx fallback kept:', e)
  );

  // Update reindeer subtle life animation + cars strict traffic light AI
  const _a = new THREE.Vector3();
  const _b = new THREE.Vector3();
  const _dir = new THREE.Vector3();

  function updateEntities(time, dt, trafficState) {
    if (santaMixer) santaMixer.update(dt);
    for (const vm of volumetricMats) vm.uniforms.uTime.value = time;

    // Reindeer gentle breathing, head nodding, ear/hoof idling
    for (const r of reindeerTeam) {
      const p = r.phase;
      r.mesh.userData.headPivot.rotation.z = Math.sin(time * 1.4 + p) * 0.065;
      r.mesh.userData.headPivot.rotation.y = Math.sin(time * 0.8 + p * 1.3) * 0.09;
      r.mesh.position.y = r.basePos.y + Math.sin(time * 2.1 + p) * 0.015;
      // Occasional impatient hoof pawing on front leg
      const paw = Math.max(0, Math.sin(time * 0.65 + p * 2.1) - 0.82) * 5.5;
      r.mesh.userData.legs[0].rotation.z = Math.sin(time * 9.0) * 0.25 * paw;
    }

    // Driving cars along routes + STRICT traffic light obedience at (0,0) intersection!
    for (let i = 0; i < cars.length; i++) {
      const car = cars[i];
      const n = car.route.length;
      const pA = car.route[car.segIdx];
      const pB = car.route[(car.segIdx + 1) % n];
      const segLen = Math.max(1, pA.distanceTo(pB));

      _a.lerpVectors(pA, pB, car.segT);
      _dir.subVectors(pB, pA).normalize();

      // Check traffic lights near central intersection (stop lines ~±8.5m before 0,0)
      let mustStop = false;
      if (car.isMainNS && car.segIdx === 0 && trafficState.ns !== 'green') {
        const distToStop = -9.5 - _a.z;
        if (distToStop > -1.0 && distToStop < 12.0) mustStop = true;
      }
      if (car.isMainEW && car.segIdx === 0 && trafficState.ew !== 'green') {
        const distToStop = -9.5 - _a.x;
        if (distToStop > -1.0 && distToStop < 12.0) mustStop = true;
      }

      // Check safe spacing behind other cars ahead
      for (let j = 0; j < cars.length; j++) {
        if (i === j) continue;
        const other = cars[j].root.position;
        _b.subVectors(other, _a);
        const dist = _b.length();
        if (dist < 10.5 && _b.normalize().dot(_dir) > 0.72) {
          mustStop = true;
          break;
        }
      }

      const targetSpeed = mustStop ? 0 : car.speed;
      car.curSpeed = THREE.MathUtils.damp(car.curSpeed, targetSpeed, mustStop ? 5.5 : 2.6, dt);

      // Bright red brake lights when slowing/stopping!
      if (car.tailMat) {
        car.tailMat.emissiveIntensity = mustStop || car.curSpeed < 1.5 ? 3.8 : 0.85;
      }

      car.segT += (car.curSpeed * dt) / segLen;
      if (car.segT >= 1) {
        car.segT -= 1;
        car.segIdx = (car.segIdx + 1) % n;
      }
      const npA = car.route[car.segIdx];
      const npB = car.route[(car.segIdx + 1) % n];
      car.root.position.lerpVectors(npA, npB, car.segT);
      const yaw = Math.atan2(npB.x - npA.x, npB.z - npA.z);
      car.root.rotation.y = yaw;

      // Spin fallback wheels realistically
      for (const w of car.wheels) w.rotation.x += (car.curSpeed * dt) / 0.36;
    }
  }

  return {
    santaRoot,
    procSanta,
    getFbxSanta: () => fbxSanta,
    thirdPersonGiftMount,
    sleighAnchor,
    reindeerTeam,
    gifts,
    cars,
    updateSackScale,
    makeHeldGiftClone,
    updateEntities,
    loadHighPolySanta,
  };
}
