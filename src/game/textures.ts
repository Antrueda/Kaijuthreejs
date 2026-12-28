import * as THREE from 'three';

export interface PBRTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function hash2D(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

/** Multi-octave fractal Brownian motion procedural noise [0..1] */
export function fbm2D(x: number, y: number, seed: number, octaves = 4): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1.0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * smoothNoise(x * freq, y * freq, seed + i * 17.3);
    norm += amp;
    freq *= 2.02;
    amp *= 0.5;
  }
  return value / norm;
}

function heightToNormalTexture(
  heightData: Float32Array,
  size: number,
  strength: number,
  maxAniso: number,
  repeat = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const sample = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightData[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hD = sample(x, y - 1);
      const hU = sample(x, y + 1);
      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

function buildRoughnessTexture(
  roughData: Float32Array,
  size: number,
  maxAniso: number,
  repeat = 1
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(roughData[i] * 255)));
    d[i * 4] = v;
    d[i * 4 + 1] = v;
    d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  return tex;
}

export function createArenaFloorPBR(
  biome: 'city' | 'beach' | 'mountains' | 'farm' | 'volcano' | 'harbor',
  maxAniso: number
): PBRTextureSet {
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  const height = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  const img = ctx.createImageData(size, size);

  if (biome === 'city' || biome === 'harbor') {
    const isHarbor = biome === 'harbor';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const n = fbm2D(x * 0.035, y * 0.035, isHarbor ? 21 : 3, 4);
        const micro = fbm2D(x * 0.18, y * 0.18, isHarbor ? 33 : 9, 2);
        const seam = x % 64 < 3 || y % 64 < 3 ? -0.45 : 0;
        const puddle = n > (isHarbor ? 0.58 : 0.67) ? 0.3 : 0;
        height[i] = n * 0.55 + micro * 0.25 + seam;
        rough[i] = seam < 0 ? 0.95 : puddle > 0 ? 0.18 : 0.68 + micro * 0.24;
        const shade = Math.round((isHarbor ? 30 : 42) + n * 28 + micro * 12 + seam * 38 - puddle * 14);
        img.data[i * 4] = isHarbor ? shade - 2 : shade;
        img.data[i * 4 + 1] = isHarbor ? shade + 10 : shade + 6;
        img.data[i * 4 + 2] = isHarbor ? shade + 24 : shade + 14;
        img.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    if (isHarbor) {
      ctx.save();
      ctx.translate(size / 2, size / 2);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, 102, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.42)';
      ctx.lineWidth = 4;
      ctx.strokeRect(-190, -190, 380, 380);
      ctx.restore();
    }
  } else if (biome === 'volcano') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const n = fbm2D(x * 0.032, y * 0.032, 41, 4);
        const micro = fbm2D(x * 0.15, y * 0.15, 57, 2);
        const vein = Math.abs(fbm2D(x * 0.055, y * 0.055, 73, 3) - 0.5) < 0.022 ? 1.0 : 0.0;
        height[i] = n * 0.6 + micro * 0.25 - vein * 0.35;
        rough[i] = vein > 0 ? 0.28 : 0.8 + micro * 0.16;
        if (vein > 0) {
          img.data[i * 4] = 245;
          img.data[i * 4 + 1] = Math.round(92 + micro * 85);
          img.data[i * 4 + 2] = 24;
        } else {
          const s = Math.round(28 + n * 28 + micro * 10);
          img.data[i * 4] = s + 10;
          img.data[i * 4 + 1] = s;
          img.data[i * 4 + 2] = s - 2;
        }
        img.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  if (biome === 'city') {
    // Arena ring + road markings
    ctx.save();
    ctx.translate(size / 2, size / 2);
    ctx.strokeStyle = 'rgba(245, 166, 35, 0.62)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(226, 234, 244, 0.28)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 165, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const b = 16;
    ctx.fillStyle = '#d98a1c';
    ctx.fillRect(0, 0, size, b);
    ctx.fillRect(0, size - b, size, b);
    ctx.fillRect(0, 0, b, size);
    ctx.fillRect(size - b, 0, b, size);
    ctx.fillStyle = '#1b2028';
    for (let i = -size; i < size * 2; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 12, 0);
      ctx.lineTo(i + 4, b);
      ctx.lineTo(i - 8, b);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(i, size - b);
      ctx.lineTo(i + 12, size - b);
      ctx.lineTo(i + 4, size);
      ctx.lineTo(i - 8, size);
      ctx.closePath();
      ctx.fill();
    }
  } else if (biome === 'beach') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const warp = fbm2D(x * 0.025, y * 0.025, 11, 3) * 3.8;
        const ripple = Math.sin(y * 0.16 + warp) * 0.5 + 0.5;
        const grain = fbm2D(x * 0.25, y * 0.25, 22, 2);
        const wetEdge = Math.max(0, 1 - Math.min(x, size - x, y, size - y) / 56);
        height[i] = ripple * 0.55 + grain * 0.35;
        rough[i] = wetEdge > 0.22 ? 0.22 + grain * 0.14 : 0.78 + grain * 0.18;
        const base = 0.84 + ripple * 0.1 + (grain - 0.5) * 0.1 - wetEdge * 0.28;
        img.data[i * 4] = Math.round(234 * base);
        img.data[i * 4 + 1] = Math.round(202 * base);
        img.data[i * 4 + 2] = Math.round(142 * base);
        img.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (biome === 'mountains') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const n = fbm2D(x * 0.032, y * 0.032, 31, 4);
        const crag = fbm2D(x * 0.12, y * 0.12, 47, 3);
        const snowPatch = THREE.MathUtils.smoothstep(n * 0.75 + crag * 0.38, 0.56, 0.68);
        height[i] = n * 0.6 + crag * 0.4;
        rough[i] = THREE.MathUtils.lerp(0.88, 0.56, snowPatch);
        const r = THREE.MathUtils.lerp(78 + crag * 42, 232 + crag * 18, snowPatch);
        const g = THREE.MathUtils.lerp(84 + crag * 42, 239 + crag * 14, snowPatch);
        const b = THREE.MathUtils.lerp(96 + crag * 44, 248, snowPatch);
        img.data[i * 4] = Math.round(r);
        img.data[i * 4 + 1] = Math.round(g);
        img.data[i * 4 + 2] = Math.round(b);
        img.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  } else if (biome === 'farm') {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const inField = Math.abs(x - size / 2) > 102 && Math.abs(y - size / 2) > 66;
        const n = fbm2D(x * 0.035, y * 0.035, 61, 4);
        const micro = fbm2D(x * 0.2, y * 0.2, 79, 2);
        const furrow = inField ? Math.sin(x * 0.34 + n * 1.1) * 0.5 + 0.5 : 0;
        height[i] = inField ? furrow * 0.68 + micro * 0.26 : n * 0.55 + micro * 0.3;
        rough[i] = 0.84 + micro * 0.14;
        if (inField) {
          img.data[i * 4] = Math.round(84 + furrow * 38 + micro * 16);
          img.data[i * 4 + 1] = Math.round(62 + furrow * 28 + micro * 12);
          img.data[i * 4 + 2] = Math.round(38 + furrow * 18 + micro * 8);
        } else {
          img.data[i * 4] = Math.round(66 + n * 34 + micro * 16);
          img.data[i * 4 + 1] = Math.round(112 + n * 38 + micro * 20);
          img.data[i * 4 + 2] = Math.round(46 + n * 16 + micro * 10);
        }
        img.data[i * 4 + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAniso;

  const normalMap = heightToNormalTexture(height, size, biome === 'beach' ? 4.2 : 5.4, maxAniso, 1);
  const roughnessMap = buildRoughnessTexture(rough, size, maxAniso, 1);
  return { map, normalMap, roughnessMap };
}

export function createBuildingNormalTexture(maxAniso: number, damageLevel: 0 | 1 | 2): THREE.CanvasTexture {
  const size = 256;
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const baseNoise = fbm2D(x * 0.08, y * 0.08, 101 + damageLevel * 33, 3);
      const panel = x % 42 < 3 || y % 22 < 3 ? -0.35 : 0;
      const crack =
        damageLevel >= 1 && Math.abs((x - 128) + Math.sin(y * 0.09) * 38) < (damageLevel === 2 ? 7 : 3.5)
          ? -0.8
          : 0;
      height[i] = baseNoise * 0.45 + panel + crack;
    }
  }
  return heightToNormalTexture(height, size, 4.5 + damageLevel * 1.5, maxAniso, 1);
}

export function createBuildingFacadeTexture(
  maxAniso: number,
  damageLevel: 0 | 1 | 2,
  variant: 'skyscraper' | 'glass_block' | 'lighthouse' | 'barn' | 'silo' | 'rock' | 'wood'
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 512);

  if (variant === 'lighthouse') {
    for (let y = 0; y < 512; y += 64) {
      ctx.fillStyle = (y / 64) % 2 === 0 ? '#dc2626' : '#f1f5f9';
      ctx.fillRect(0, y, 256, 64);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 650; i++) {
      ctx.fillRect(Math.random() * 256, Math.random() * 512, 3, 2);
    }
  } else if (variant === 'barn') {
    ctx.fillStyle = '#9b2226';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = 'rgba(30, 8, 8, 0.25)';
    for (let x = 0; x < 256; x += 24) ctx.fillRect(x, 0, 3, 512);
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 10;
    ctx.strokeRect(18, 220, 220, 260);
    ctx.beginPath();
    ctx.moveTo(18, 220);
    ctx.lineTo(238, 480);
    ctx.moveTo(238, 220);
    ctx.lineTo(18, 480);
    ctx.stroke();
  } else if (variant === 'silo') {
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#94a3b8');
    grad.addColorStop(0.5, '#e2e8f0');
    grad.addColorStop(1, '#64748b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = 'rgba(30, 41, 59, 0.35)';
    for (let y = 0; y < 512; y += 36) ctx.fillRect(0, y, 256, 4);
  } else if (variant === 'rock') {
    ctx.fillStyle = '#5c6672';
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 0; y < 512; y += 8) {
      const shade = 70 + Math.floor(fbm2D(1.5, y * 0.08, 12, 3) * 58);
      ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 10})`;
      ctx.fillRect(0, y, 256, 8);
    }
    ctx.fillStyle = 'rgba(235, 244, 255, 0.58)';
    ctx.fillRect(0, 0, 256, 58);
  } else if (variant === 'wood') {
    ctx.fillStyle = '#8b5e3c';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = 'rgba(40, 22, 10, 0.3)';
    for (let y = 0; y < 512; y += 26) ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = '#2d3748';
    ctx.fillRect(36, 140, 72, 92);
    ctx.fillRect(148, 140, 72, 92);
    ctx.fillStyle = '#ffcf75';
    ctx.fillRect(42, 146, 60, 80);
    ctx.fillRect(154, 146, 60, 80);
  } else {
    ctx.fillStyle = variant === 'glass_block' ? '#2c4866' : '#4a586a';
    ctx.fillRect(0, 0, 256, 512);
    ctx.fillStyle = 'rgba(18, 24, 34, 0.42)';
    ctx.fillRect(0, 0, 14, 512);
    ctx.fillRect(242, 0, 14, 512);
    ctx.fillRect(122, 0, 12, 512);
    const cols = 6;
    const rows = 12;
    const padX = 20;
    const gapX = 12;
    const cellW = (256 - padX * 2 - gapX * (cols - 1)) / cols;
    const cellH = 26;
    const startY = 24;
    const stepY = 38;
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = 'rgba(220, 232, 244, 0.1)';
      ctx.fillRect(0, startY + r * stepY + cellH + 2, 256, 4);
      for (let c = 0; c < cols; c++) {
        const x = padX + c * (cellW + gapX);
        const y = startY + r * stepY;
        const lit = Math.sin(r * 13.7 + c * 9.3 + damageLevel * 2.4);
        if (damageLevel >= 1 && lit > 0.35) ctx.fillStyle = '#14161b';
        else if (lit > 0.32) ctx.fillStyle = '#ffcf7d';
        else if (lit < -0.45) ctx.fillStyle = '#68a6cc';
        else ctx.fillStyle = variant === 'glass_block' ? '#3d698f' : '#263445';
        ctx.fillRect(x, y, cellW, cellH);
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        ctx.fillRect(x, y, cellW * 0.32, cellH);
      }
    }
  }

  if (damageLevel >= 1) {
    ctx.strokeStyle = 'rgba(10, 10, 14, 0.92)';
    ctx.lineWidth = damageLevel === 2 ? 6 : 4;
    ctx.beginPath();
    ctx.moveTo(35, 90);
    ctx.lineTo(95, 195);
    ctx.lineTo(72, 285);
    ctx.lineTo(155, 360);
    ctx.lineTo(122, 465);
    ctx.stroke();

    ctx.lineWidth = damageLevel === 2 ? 4 : 2.5;
    ctx.beginPath();
    ctx.moveTo(95, 195);
    ctx.lineTo(195, 220);
    ctx.moveTo(155, 360);
    ctx.lineTo(225, 395);
    ctx.stroke();

    if (damageLevel === 2) {
      ctx.beginPath();
      ctx.moveTo(190, 60);
      ctx.lineTo(130, 160);
      ctx.lineTo(175, 265);
      ctx.lineTo(42, 390);
      ctx.stroke();
      ctx.fillStyle = 'rgba(8, 8, 12, 0.58)';
      ctx.beginPath();
      ctx.arc(82, 210, 26, 0, Math.PI * 2);
      ctx.arc(165, 355, 32, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createHazardTexture(maxAniso: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.fillStyle = '#c8311b';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#252930';
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillRect(0, 228, 256, 28);
  ctx.fillStyle = '#f5b31a';
  ctx.fillRect(0, 100, 256, 56);
  ctx.fillStyle = '#1d1f24';
  for (let x = -64; x < 320; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 100);
    ctx.lineTo(x + 20, 100);
    ctx.lineTo(x + 4, 156);
    ctx.lineTo(x - 16, 156);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(6, 10, 16, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 10, 16, 0.34)');
  grad.addColorStop(1, 'rgba(6, 10, 16, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyGradientTexture(
  biome: 'city' | 'beach' | 'mountains' | 'farm' | 'volcano' | 'harbor'
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(32, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  if (biome === 'beach') {
    grad.addColorStop(0.0, '#1f6fb2');
    grad.addColorStop(0.45, '#58b4e3');
    grad.addColorStop(0.74, '#b8e8f9');
    grad.addColorStop(1.0, '#e8e0cf');
  } else if (biome === 'mountains') {
    grad.addColorStop(0.0, '#2a4c78');
    grad.addColorStop(0.4, '#6b94bd');
    grad.addColorStop(0.72, '#c8d9e8');
    grad.addColorStop(1.0, '#e8eef5');
  } else if (biome === 'farm') {
    grad.addColorStop(0.0, '#366899');
    grad.addColorStop(0.4, '#88b4cc');
    grad.addColorStop(0.7, '#e8cc99');
    grad.addColorStop(1.0, '#d9b578');
  } else if (biome === 'volcano') {
    grad.addColorStop(0.0, '#1a0a0a');
    grad.addColorStop(0.38, '#4a1810');
    grad.addColorStop(0.68, '#a63414');
    grad.addColorStop(0.88, '#e86a24');
    grad.addColorStop(1.0, '#33110c');
  } else if (biome === 'harbor') {
    grad.addColorStop(0.0, '#040914');
    grad.addColorStop(0.42, '#0c1f3a');
    grad.addColorStop(0.72, '#163b5c');
    grad.addColorStop(0.9, '#1f5e78');
    grad.addColorStop(1.0, '#071422');
  } else {
    grad.addColorStop(0.0, '#122033');
    grad.addColorStop(0.32, '#243c56');
    grad.addColorStop(0.56, '#58697c');
    grad.addColorStop(0.72, '#c07f54');
    grad.addColorStop(0.84, '#d99858');
    grad.addColorStop(1.0, '#3a4654');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 512);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Multi-lobe soft volumetric smoke puff texture (128x128) with warm-lit top lobe
 * and shaded bottom lobe for realistic building collapses, explosions, and fire plumes.
 */
export function createSoftSmokeTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  const lobes: Array<[number, number, number, string, string]> = [
    [64, 68, 44, 'rgba(130,136,146,0.52)', 'rgba(100,106,116,0.0)'],
    [48, 60, 34, 'rgba(175,180,188,0.48)', 'rgba(140,145,155,0.0)'],
    [80, 62, 32, 'rgba(165,170,178,0.46)', 'rgba(130,135,145,0.0)'],
    [62, 46, 36, 'rgba(220,224,230,0.52)', 'rgba(180,186,196,0.0)'],
    [70, 50, 26, 'rgba(242,244,248,0.42)', 'rgba(200,206,214,0.0)'],
    [54, 78, 28, 'rgba(110,115,124,0.40)', 'rgba(80,84,92,0.0)'],
  ];

  for (const [cx, cy, r, c0, c1] of lobes) {
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, c0);
    g.addColorStop(0.55, c0.replace(/0\.\d+\)$/, '0.24)'));
    g.addColorStop(1, c1);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Bright soft radial glow texture for species-themed sparks, plasma orbs, and spores.
 */
export function createSoftGlowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.22, 'rgba(255,255,255,0.82)');
  g.addColorStop(0.52, 'rgba(255,255,255,0.28)');
  g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Radial fracture crack decal texture stamped permanently onto the arena floor
 * after heavy slams and building collapses.
 */
export function createCrackDecalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const g = ctx.createRadialGradient(128, 128, 6, 128, 128, 108);
  g.addColorStop(0, 'rgba(12, 14, 18, 0.72)');
  g.addColorStop(0.45, 'rgba(20, 22, 28, 0.34)');
  g.addColorStop(1, 'rgba(20, 22, 28, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  ctx.strokeStyle = 'rgba(8, 10, 14, 0.9)';
  ctx.lineCap = 'round';
  const branches = 9;
  for (let b = 0; b < branches; b++) {
    let ang = (b / branches) * Math.PI * 2 + (b % 2) * 0.25;
    let x = 128;
    let y = 128;
    ctx.lineWidth = 4.2 - (b % 3) * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      const len = 16 + ((b * 7 + s * 13) % 14);
      ang += Math.sin(b * 3.1 + s * 2.3) * 0.32;
      x += Math.cos(ang) * len;
      y += Math.sin(ang) * len;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Charred radial scorch mark decal stamped onto the arena floor after explosions
 * and fiery/ultimate impacts.
 */
export function createScorchDecalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 118);
  g.addColorStop(0.0, 'rgba(10, 8, 8, 0.88)');
  g.addColorStop(0.32, 'rgba(38, 18, 10, 0.62)');
  g.addColorStop(0.62, 'rgba(24, 20, 18, 0.28)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

