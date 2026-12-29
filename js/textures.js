/**
 * Procedural PBR Texture & HDRI Sky Factory
 * Generates: Procedural Noise, Normal Maps (Sobel), Roughness Maps,
 * Ambient Occlusion Maps, Albedo/Emissive Maps, and Winter Twilight HDRI Sky.
 */
import * as THREE from 'three';

function hash2(x, y, seed = 1) {
  let n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function tileableNoise(u, v, freq, seed = 1) {
  const x = u * freq;
  const y = v * freq;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % freq) + freq) % freq;
  const ix1 = (ix0 + 1) % freq;
  const iy0 = ((y0 % freq) + freq) % freq;
  const iy1 = (iy0 + 1) % freq;
  const a = hash2(ix0, iy0, seed);
  const b = hash2(ix1, iy0, seed);
  const c = hash2(ix0, iy1, seed);
  const d = hash2(ix1, iy1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

export function fbmTile(u, v, baseFreq = 4, octaves = 4, seed = 1) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileableNoise(u, v, freq, seed + i * 19.3) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function heightToNormalCanvas(heights, size, strength = 2.5) {
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const at = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = at(x - 1, y - 1), tc = at(x, y - 1), tr = at(x + 1, y - 1);
      const ml = at(x - 1, y), mr = at(x + 1, y);
      const bl = at(x - 1, y + 1), bc = at(x, y + 1), br = at(x + 1, y + 1);
      const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
      const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
      let nx = -dx * strength;
      let ny = -dy * strength;
      let nz = 1.0;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= inv; ny *= inv; nz *= inv;
      const i = (y * size + x) * 4;
      d[i] = Math.round((nx * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function finishTex(canvas, isColor = true, repeatX = 1, repeatY = 1, aniso = 8) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = aniso;
  if (isColor) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/**
 * Generates crisp drifted snow PBR maps with subtle sparkle roughness & AO hollows.
 */
export function createSnowPBR(size = 512, repeat = 16) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size), cAO = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d'), ctxA = cAO.getContext('2d');
  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  const iA = ctxA.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Wind-sculpted soft drifts + micro grain
      const drift = fbmTile(u, v + 0.15 * Math.sin(u * Math.PI * 2), 3, 4, 11);
      const med = fbmTile(u, v, 8, 3, 27);
      const fine = hash2(x, y, 91);
      const glint = fine > 0.992 ? 1.0 : 0.0;
      const h = drift * 0.65 + med * 0.28 + fine * 0.07;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      // Subtle blue-white snow shadow tint in troughs
      const shade = 0.88 + h * 0.12;
      iM.data[idx] = Math.min(255, Math.round((230 + glint * 25) * shade));
      iM.data[idx + 1] = Math.min(255, Math.round((238 + glint * 17) * shade));
      iM.data[idx + 2] = Math.min(255, Math.round((250 + glint * 5) * shade));
      iM.data[idx + 3] = 255;

      // Sparkling ice crystals have very low roughness
      const rough = glint ? 18 : Math.round(145 + (1 - h) * 75);
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rough;
      iR.data[idx + 3] = 255;

      // Soft AO inside snow drift troughs
      const ao = Math.round(195 + h * 60);
      iA.data[idx] = iA.data[idx + 1] = iA.data[idx + 2] = ao;
      iA.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  ctxA.putImageData(iA, 0, 0);
  const cNorm = heightToNormalCanvas(heights, size, 3.0);

  return {
    map: finishTex(cMap, true, repeat, repeat),
    normalMap: finishTex(cNorm, false, repeat, repeat),
    roughnessMap: finishTex(cRough, false, repeat, repeat),
    aoMap: finishTex(cAO, false, repeat, repeat),
  };
}

/**
 * Generates wet plowed winter asphalt PBR maps with aggregate & icy glaze patches.
 */
export function createAsphaltPBR(size = 512, repeatX = 1, repeatY = 12) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size), cAO = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d'), ctxA = cAO.getContext('2d');
  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  const iA = ctxA.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const macro = fbmTile(u, v, 4, 4, 42);
      const grain = fbmTile(u, v, 24, 2, 77);
      const speckle = hash2(x, y, 13);
      // Slight tire track smoothness at u=0.25 and u=0.75
      const track = Math.exp(-Math.pow((u - 0.25) * 8, 2)) + Math.exp(-Math.pow((u - 0.75) * 8, 2));
      const slushEdge = Math.pow(Math.max(0, 1 - Math.min(u, 1 - u) * 8.5), 1.8) * (0.65 + 0.5 * macro);
      const h = macro * 0.4 + grain * 0.4 + speckle * 0.2;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const base = 36 + macro * 26 + speckle * 18 - track * 6;
      const slush = Math.min(1, slushEdge * 1.15);
      iM.data[idx] = Math.round(base * (1 - slush) + 205 * slush);
      iM.data[idx + 1] = Math.round((base + 3) * (1 - slush) + 216 * slush);
      iM.data[idx + 2] = Math.round((base + 8) * (1 - slush) + 230 * slush);
      iM.data[idx + 3] = 255;

      // Wet damp tire tracks reflect streetlamps & car headlights!
      const wet = Math.max(0, Math.min(1, track * 0.55 + (macro > 0.58 ? 0.35 : 0)));
      const rough = Math.round(215 - wet * 135 - slush * 25);
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = Math.max(48, rough);
      iR.data[idx + 3] = 255;

      const ao = Math.round(170 + h * 75);
      iA.data[idx] = iA.data[idx + 1] = iA.data[idx + 2] = ao;
      iA.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  ctxA.putImageData(iA, 0, 0);
  const cNorm = heightToNormalCanvas(heights, size, 3.8);

  return {
    map: finishTex(cMap, true, repeatX, repeatY),
    normalMap: finishTex(cNorm, false, repeatX, repeatY),
    roughnessMap: finishTex(cRough, false, repeatX, repeatY),
    aoMap: finishTex(cAO, false, repeatX, repeatY),
  };
}

/**
 * Generates weathered winter brick PBR maps (for houses & chimneys).
 */
export function createBrickPBR(colorA = '#7b3c2c', colorB = '#5d2b20', size = 512, repeatX = 2, repeatY = 2) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size), cAO = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d'), ctxA = cAO.getContext('2d');
  const colA = new THREE.Color(colorA), colB = new THREE.Color(colorB), mortar = new THREE.Color('#aeb2b8');
  const rows = 12, cols = 6;

  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  const iA = ctxA.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const rv = (v * rows) - row;
    const offset = (row % 2) * 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cu = (u * cols + offset) % cols;
      const col = Math.floor(cu);
      const ru = cu - col;
      const isMortar = rv < 0.1 || ru < 0.045;
      const n = fbmTile(u, v, 10, 3, 55);
      const bRand = hash2(col, row, 17);
      const h = isMortar ? 0.15 + n * 0.1 : 0.72 + n * 0.25 + (bRand - 0.5) * 0.08;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const c = isMortar ? mortar : colA.clone().lerp(colB, bRand * 0.9);
      const frost = !isMortar && n > 0.7 ? (n - 0.7) * 0.45 : 0;
      iM.data[idx] = Math.round(((c.r * (0.85 + n * 0.3)) * (1 - frost) + 0.9 * frost) * 255);
      iM.data[idx + 1] = Math.round(((c.g * (0.85 + n * 0.3)) * (1 - frost) + 0.93 * frost) * 255);
      iM.data[idx + 2] = Math.round(((c.b * (0.85 + n * 0.3)) * (1 - frost) + 0.98 * frost) * 255);
      iM.data[idx + 3] = 255;

      const rough = isMortar ? 240 : Math.round(180 + n * 55);
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rough;
      iR.data[idx + 3] = 255;

      const ao = isMortar ? 135 : Math.round(215 + n * 40);
      iA.data[idx] = iA.data[idx + 1] = iA.data[idx + 2] = ao;
      iA.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  ctxA.putImageData(iA, 0, 0);
  const cNorm = heightToNormalCanvas(heights, size, 4.2);

  return {
    map: finishTex(cMap, true, repeatX, repeatY),
    normalMap: finishTex(cNorm, false, repeatX, repeatY),
    roughnessMap: finishTex(cRough, false, repeatX, repeatY),
    aoMap: finishTex(cAO, false, repeatX, repeatY),
  };
}

/**
 * Generates Nordic painted horizontal timber siding PBR maps.
 */
export function createWoodSidingPBR(baseHex = '#6c4932', size = 512, repeatX = 2, repeatY = 2) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size), cAO = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d'), ctxA = cAO.getContext('2d');
  const col = new THREE.Color(baseHex);
  const planks = 10;

  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  const iA = ctxA.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const p = Math.floor(v * planks);
    const pv = (v * planks) - p;
    const seam = pv < 0.08;
    const pVar = (hash2(p, 2, 33) - 0.5) * 0.16;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const grain = fbmTile(u * 0.6, v * 5.0 + p * 0.37, 8, 3, 61);
      const slope = Math.min(1, pv * 1.15);
      const h = seam ? 0.1 : 0.45 + slope * 0.4 + grain * 0.15;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const lum = seam ? 0.42 : (0.82 + grain * 0.25 + pVar);
      iM.data[idx] = Math.min(255, Math.round(col.r * lum * 255));
      iM.data[idx + 1] = Math.min(255, Math.round(col.g * lum * 255));
      iM.data[idx + 2] = Math.min(255, Math.round(col.b * lum * 255));
      iM.data[idx + 3] = 255;

      const rough = Math.round(165 + grain * 60 + (seam ? 50 : 0));
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = Math.min(255, rough);
      iR.data[idx + 3] = 255;

      const ao = seam ? 115 : Math.round(180 + slope * 70);
      iA.data[idx] = iA.data[idx + 1] = iA.data[idx + 2] = ao;
      iA.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  ctxA.putImageData(iA, 0, 0);
  const cNorm = heightToNormalCanvas(heights, size, 4.0);

  return {
    map: finishTex(cMap, true, repeatX, repeatY),
    normalMap: finishTex(cNorm, false, repeatX, repeatY),
    roughnessMap: finishTex(cRough, false, repeatX, repeatY),
    aoMap: finishTex(cAO, false, repeatX, repeatY),
  };
}

/**
 * Generates slate roof shingles PBR maps with subtle frost dust.
 */
export function createRoofPBR(baseHex = '#333b49', size = 512, repeatX = 3, repeatY = 2) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size), cAO = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d'), ctxA = cAO.getContext('2d');
  const col = new THREE.Color(baseHex);
  const rows = 10, cols = 10;
  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  const iA = ctxA.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = Math.floor(v * rows);
    const rv = (v * rows) - row;
    const offset = (row % 2) * 0.5;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const cu = (u * cols + offset) % cols;
      const cc = Math.floor(cu);
      const ru = cu - cc;
      const gap = rv < 0.08 || ru < 0.04;
      const n = fbmTile(u, v, 8, 3, 88);
      const sRand = (hash2(cc, row, 21) - 0.5) * 0.14;
      const h = gap ? 0.15 : 0.45 + rv * 0.35 + n * 0.2;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const frost = Math.max(0, (n - 0.52) * 1.4) * (gap ? 0.9 : 0.45);
      const lum = gap ? 0.5 : 0.92 + sRand + n * 0.2;
      iM.data[idx] = Math.min(255, Math.round((col.r * lum * (1 - frost) + 0.88 * frost) * 255));
      iM.data[idx + 1] = Math.min(255, Math.round((col.g * lum * (1 - frost) + 0.92 * frost) * 255));
      iM.data[idx + 2] = Math.min(255, Math.round((col.b * lum * (1 - frost) + 0.97 * frost) * 255));
      iM.data[idx + 3] = 255;

      const rough = Math.round(135 + n * 85 - frost * 40);
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = Math.max(60, rough);
      iR.data[idx + 3] = 255;

      const ao = gap ? 120 : Math.round(180 + rv * 70);
      iA.data[idx] = iA.data[idx + 1] = iA.data[idx + 2] = ao;
      iA.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  ctxA.putImageData(iA, 0, 0);
  const cNorm = heightToNormalCanvas(heights, size, 4.5);

  return {
    map: finishTex(cMap, true, repeatX, repeatY),
    normalMap: finishTex(cNorm, false, repeatX, repeatY),
    roughnessMap: finishTex(cRough, false, repeatX, repeatY),
    aoMap: finishTex(cAO, false, repeatX, repeatY),
  };
}

/**
 * Generates scratched translucent frozen pond ice PBR maps with deep cracks.
 */
export function createIcePBR(size = 512, repeat = 4) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size), cAlpha = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d'), ctxAl = cAlpha.getContext('2d');
  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  const iAl = ctxAl.createImageData(size, size);

  // Random crack segments
  const cracks = [];
  for (let i = 0; i < 28; i++) {
    const x1 = hash2(i, 1, 7) * size;
    const y1 = hash2(i, 2, 7) * size;
    const ang = hash2(i, 3, 7) * Math.PI * 2;
    const len = 55 + hash2(i, 4, 7) * 140;
    cracks.push({ x1, y1, x2: x1 + Math.cos(ang) * len, y2: y1 + Math.sin(ang) * len });
  }

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const frost = fbmTile(u, v, 5, 4, 131);
      const micro = fbmTile(u, v, 18, 2, 151);
      const h = frost * 0.65 + micro * 0.35;
      heights[y * size + x] = h;

      const idx = (y * size + x) * 4;
      const iceR = Math.round(135 + frost * 80);
      const iceG = Math.round(182 + frost * 60);
      const iceB = Math.round(218 + frost * 35);
      iM.data[idx] = iceR;
      iM.data[idx + 1] = iceG;
      iM.data[idx + 2] = iceB;
      iM.data[idx + 3] = 255;

      // Very smooth glassy core with frosty rough patches
      const rough = Math.round(18 + Math.pow(frost, 1.8) * 155);
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rough;
      iR.data[idx + 3] = 255;

      // Transparency lets planar reflector shine vividly beneath
      const alpha = Math.round(68 + Math.pow(frost, 1.4) * 110);
      iAl.data[idx] = iAl.data[idx + 1] = iAl.data[idx + 2] = alpha;
      iAl.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  ctxAl.putImageData(iAl, 0, 0);

  // Paint crisp white internal fracture lines
  const drawCracks = (ctx, stroke, width) => {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    for (const c of cracks) {
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.quadraticCurveTo(
        (c.x1 + c.x2) * 0.5 + (Math.sin(c.x1) * 14),
        (c.y1 + c.y2) * 0.5 + (Math.cos(c.y1) * 14),
        c.x2, c.y2
      );
      ctx.stroke();
    }
  };
  drawCracks(ctxM, 'rgba(235,248,255,0.68)', 1.6);
  drawCracks(ctxR, 'rgba(220,220,220,0.85)', 2.4);
  drawCracks(ctxAl, 'rgba(245,245,245,0.75)', 2.0);

  // Subtle skate scratches
  ctxR.strokeStyle = 'rgba(180,180,180,0.35)';
  ctxR.lineWidth = 0.8;
  for (let i = 0; i < 45; i++) {
    const cx = hash2(i, 9, 44) * size;
    const cy = hash2(i, 8, 44) * size;
    const rad = 25 + hash2(i, 7, 44) * 80;
    const a0 = hash2(i, 6, 44) * Math.PI * 2;
    ctxR.beginPath();
    ctxR.arc(cx, cy, rad, a0, a0 + 0.7);
    ctxR.stroke();
  }

  const cNorm = heightToNormalCanvas(heights, size, 2.2);
  return {
    map: finishTex(cMap, true, repeat, repeat),
    normalMap: finishTex(cNorm, false, repeat, repeat),
    roughnessMap: finishTex(cRough, false, repeat, repeat),
    alphaMap: finishTex(cAlpha, false, repeat, repeat),
  };
}

/**
 * Generates pine bark PBR maps.
 */
export function createBarkPBR(size = 256) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d');
  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const groove = fbmTile(u * 2.5, v * 0.5, 6, 4, 211);
      heights[y * size + x] = groove;
      const idx = (y * size + x) * 4;
      iM.data[idx] = Math.round(48 + groove * 52);
      iM.data[idx + 1] = Math.round(32 + groove * 34);
      iM.data[idx + 2] = Math.round(24 + groove * 22);
      iM.data[idx + 3] = 255;
      const r = Math.round(205 + (1 - groove) * 45);
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = r;
      iR.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  return {
    map: finishTex(cMap, true, 1, 2),
    normalMap: finishTex(heightToNormalCanvas(heights, size, 4.5), false, 1, 2),
    roughnessMap: finishTex(cRough, false, 1, 2),
  };
}

/**
 * Generates festive mountain granite rock PBR maps.
 */
export function createRockPBR(size = 512, repeat = 6) {
  const heights = new Float32Array(size * size);
  const cMap = makeCanvas(size), cRough = makeCanvas(size), cAO = makeCanvas(size);
  const ctxM = cMap.getContext('2d'), ctxR = cRough.getContext('2d'), ctxA = cAO.getContext('2d');
  const iM = ctxM.createImageData(size, size);
  const iR = ctxR.createImageData(size, size);
  const iA = ctxA.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const strata = fbmTile(u, v * 2.2, 5, 4, 303);
      const sharp = Math.abs(fbmTile(u, v, 9, 3, 307) - 0.5) * 2;
      const h = strata * 0.65 + (1 - sharp) * 0.35;
      heights[y * size + x] = h;
      const idx = (y * size + x) * 4;
      const base = 58 + h * 75;
      iM.data[idx] = Math.round(base * 0.94);
      iM.data[idx + 1] = Math.round(base * 0.98);
      iM.data[idx + 2] = Math.round(base * 1.12);
      iM.data[idx + 3] = 255;
      const rough = Math.round(180 + (1 - h) * 65);
      iR.data[idx] = iR.data[idx + 1] = iR.data[idx + 2] = rough;
      iR.data[idx + 3] = 255;
      const ao = Math.round(145 + h * 105);
      iA.data[idx] = iA.data[idx + 1] = iA.data[idx + 2] = ao;
      iA.data[idx + 3] = 255;
    }
  }
  ctxM.putImageData(iM, 0, 0);
  ctxR.putImageData(iR, 0, 0);
  ctxA.putImageData(iA, 0, 0);
  return {
    map: finishTex(cMap, true, repeat, repeat),
    normalMap: finishTex(heightToNormalCanvas(heights, size, 5.2), false, repeat, repeat),
    roughnessMap: finishTex(cRough, false, repeat, repeat),
    aoMap: finishTex(cAO, false, repeat, repeat),
  };
}

/**
 * Generates warm glowing multi-pane house window texture (subtle interior depth).
 */
export function createWindowTexture(warmHue = 0) {
  const c = makeCanvas(256);
  const ctx = c.getContext('2d');
  // Warm interior gradient
  const grad = ctx.createRadialGradient(128, 160, 12, 128, 128, 175);
  if (warmHue === 0) {
    grad.addColorStop(0, '#fff2c2');
    grad.addColorStop(0.55, '#f2a442');
    grad.addColorStop(1, '#582e12');
  } else if (warmHue === 1) {
    grad.addColorStop(0, '#fff6dc');
    grad.addColorStop(0.5, '#e89030');
    grad.addColorStop(1, '#4c2511');
  } else {
    grad.addColorStop(0, '#ffe8b8');
    grad.addColorStop(0.55, '#c97832');
    grad.addColorStop(1, '#32201c');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle curtain silhouettes at left/right edges
  ctx.fillStyle = 'rgba(40,20,14,0.42)';
  ctx.fillRect(0, 0, 42, 256);
  ctx.fillRect(214, 0, 42, 256);

  // Tiny warm tree silhouette hint in lower corner
  ctx.fillStyle = 'rgba(30,42,24,0.35)';
  ctx.beginPath();
  ctx.moveTo(128, 118);
  ctx.lineTo(86, 256);
  ctx.lineTo(170, 256);
  ctx.closePath();
  ctx.fill();
  // Tiny bokeh dots on tree
  const dots = [[128,150,'#ffe17a'],[112,185,'#ff6652'],[142,190,'#7ae8ff'],[120,220,'#ffd27a'],[148,225,'#ff8266']];
  for (const [dx, dy, col] of dots) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(dx, dy, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Frosted snow corners on outer glass
  ctx.fillStyle = 'rgba(225,240,255,0.28)';
  ctx.beginPath(); ctx.moveTo(0, 256); ctx.lineTo(0, 195); ctx.lineTo(68, 256); ctx.fill();
  ctx.beginPath(); ctx.moveTo(256, 256); ctx.lineTo(256, 195); ctx.lineTo(188, 256); ctx.fill();

  // Mullions
  ctx.fillStyle = '#2d201a';
  ctx.fillRect(121, 0, 14, 256);
  ctx.fillRect(0, 121, 256, 14);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Generates decorative gift wrapping foil textures.
 */
export function createGiftWrapTexture(bg, accent, pattern = 0) {
  const c = makeCanvas(256);
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = accent;
  ctx.strokeStyle = accent;

  if (pattern === 0) {
    // Snowflakes
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 6; j++) {
        const cx = (i + (j % 2) * 0.5) * 44;
        const cy = j * 44 + 18;
        ctx.lineWidth = 2;
        for (let a = 0; a < 3; a++) {
          const ang = (a * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(cx - Math.cos(ang) * 9, cy - Math.sin(ang) * 9);
          ctx.lineTo(cx + Math.cos(ang) * 9, cy + Math.sin(ang) * 9);
          ctx.stroke();
        }
      }
    }
  } else if (pattern === 1) {
    // Diagonal metallic stripes
    ctx.lineWidth = 10;
    for (let i = -256; i < 512; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();
    }
  } else {
    // Gold polka dots & stars
    for (let i = 0; i < 8; i++) {
      for (let j = 0; j < 8; j++) {
        const cx = (i + (j % 2) * 0.5) * 34;
        const cy = j * 34 + 10;
        ctx.beginPath();
        ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Soft glowing particle sprite texture (for snow bokeh, magic dust, firework sparks).
 */
export function createGlowSpriteTexture(core = '#ffffff', edge = 'rgba(200,225,255,0)') {
  const c = makeCanvas(128);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, core);
  g.addColorStop(0.28, core);
  g.addColorStop(0.62, 'rgba(220,238,255,0.28)');
  g.addColorStop(1, edge);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

/**
 * Soft smoke puff sprite texture.
 */
export function createSmokeTexture() {
  const c = makeCanvas(128);
  const ctx = c.getContext('2d');
  for (let i = 0; i < 7; i++) {
    const ox = 48 + Math.sin(i * 1.9) * 18;
    const oy = 48 + Math.cos(i * 2.3) * 18;
    const r = 34 + (i % 3) * 10;
    const g = ctx.createRadialGradient(ox, oy, 2, ox, oy, r);
    g.addColorStop(0, 'rgba(218,225,238,0.45)');
    g.addColorStop(0.6, 'rgba(195,205,222,0.18)');
    g.addColorStop(1, 'rgba(180,195,215,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}

/**
 * House number plaque texture (1..21).
 */
export function createPlaqueTexture(num) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 128, 96);
  g.addColorStop(0, '#30241c');
  g.addColorStop(1, '#1b140f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = '#e6b85c';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 118, 86);
  ctx.fillStyle = '#ffe194';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(num), 64, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Generates Procedural Winter Twilight HDRI-like Equirectangular Sky texture
 * for PMREMGenerator environment reflections & skybox backdrop!
 */
export function createWinterHDRISky(renderer) {
  const w = 1024, h = 512;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');

  // Deep alpine twilight gradient: indigo zenith -> teal-blue mid -> warm violet-amber horizon
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0.0, '#071124');
  sky.addColorStop(0.22, '#0d2040');
  sky.addColorStop(0.39, '#1c3b64');
  sky.addColorStop(0.47, '#3c5a84');
  sky.addColorStop(0.51, '#6f6c8e');
  sky.addColorStop(0.545, '#c48673');
  sky.addColorStop(0.58, '#4a556e');
  sky.addColorStop(0.75, '#1d293e');
  sky.addColorStop(1.0, '#0e1624');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Warm sunset alpenglow band on the western horizon
  const glow = ctx.createRadialGradient(w * 0.28, h * 0.52, 8, w * 0.28, h * 0.52, 260);
  glow.addColorStop(0, 'rgba(255,198,135,0.65)');
  glow.addColorStop(0.45, 'rgba(218,125,108,0.28)');
  glow.addColorStop(1, 'rgba(218,125,108,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  // Subtle aurora bands high in the northern sky
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 4; i++) {
    const ag = ctx.createLinearGradient(0, h * 0.08, 0, h * 0.34);
    ag.addColorStop(0, 'rgba(40,255,190,0)');
    ag.addColorStop(0.45, i % 2 === 0 ? 'rgba(62,240,185,0.16)' : 'rgba(130,120,255,0.12)');
    ag.addColorStop(1, 'rgba(40,200,255,0)');
    ctx.fillStyle = ag;
    ctx.beginPath();
    ctx.moveTo(w * (0.1 + i * 0.19), h * 0.08);
    ctx.bezierCurveTo(
      w * (0.2 + i * 0.19), h * 0.18,
      w * (0.3 + i * 0.18), h * 0.22,
      w * (0.45 + i * 0.16), h * 0.34
    );
    ctx.lineTo(w * (0.35 + i * 0.16), h * 0.34);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Twinkling crisp stars in upper hemisphere
  for (let i = 0; i < 620; i++) {
    const sx = hash2(i, 1, 901) * w;
    const sy = Math.pow(hash2(i, 2, 901), 1.35) * h * 0.48;
    const sr = 0.5 + Math.pow(hash2(i, 3, 901), 3) * 2.1;
    const alpha = 0.35 + hash2(i, 4, 901) * 0.65;
    ctx.fillStyle = i % 9 === 0 ? `rgba(255,232,195,${alpha})` : `rgba(218,236,255,${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  // Luminous full moon + halo
  const mx = w * 0.69, my = h * 0.23;
  const mh = ctx.createRadialGradient(mx, my, 8, mx, my, 115);
  mh.addColorStop(0, 'rgba(255,250,235,0.95)');
  mh.addColorStop(0.16, 'rgba(225,238,255,0.5)');
  mh.addColorStop(0.5, 'rgba(130,175,235,0.16)');
  mh.addColorStop(1, 'rgba(100,145,215,0)');
  ctx.fillStyle = mh;
  ctx.beginPath();
  ctx.arc(mx, my, 115, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff9ea';
  ctx.beginPath();
  ctx.arc(mx, my, 18, 0, Math.PI * 2);
  ctx.fill();

  const equirect = new THREE.CanvasTexture(c);
  equirect.mapping = THREE.EquirectangularReflectionMapping;
  equirect.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRT = pmrem.fromEquirectangular(equirect);
  pmrem.dispose();

  return { skyTexture: equirect, envMap: envRT.texture, envRT };
}

/**
 * Generates golden chocolate chip cookie icon texture (for floating 3D cookie pop!).
 */
export function createCookieTexture() {
  const c = makeCanvas(256);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(118, 110, 12, 128, 128, 124);
  g.addColorStop(0, '#e3a552');
  g.addColorStop(0.7, '#b87129');
  g.addColorStop(1, '#6f3b14');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(128, 128, 122, 0, Math.PI * 2);
  ctx.fill();
  // Chips
  ctx.fillStyle = '#2d180e';
  const chips = [[85,82,13],[155,74,11],[125,126,15],[76,156,12],[170,152,14],[118,186,11],[146,110,9]];
  for (const [cx, cy, r] of chips) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
