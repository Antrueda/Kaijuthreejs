import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const PYRO_GLB = resolve(ROOT, 'public/assets/kaiju/pyroclast/pyroclast_stage11f_11i4_flexible.glb');

// ---------------------------------------------------------------------------
// Minimal deterministic PNG encoder (RGBA) using Node zlib
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePngRGBA(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Deterministic noise & PBR texture helpers
// ---------------------------------------------------------------------------
function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y, period, seed) {
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const fx = x - x0, fy = y - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const wrap = (n) => ((n % period) + period) % period;
  const a = hash2(wrap(x0), wrap(y0), seed);
  const b = hash2(wrap(x0 + 1), wrap(y0), seed);
  const c = hash2(wrap(x0), wrap(y0 + 1), seed);
  const d = hash2(wrap(x0 + 1), wrap(y0 + 1), seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(u, v, basePeriod, octaves, seed) {
  let sum = 0, amp = 0.5, norm = 0, p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(u * p, v * p, p, seed + i * 17) * amp;
    norm += amp; amp *= 0.5; p *= 2;
  }
  return sum / norm;
}

function clampByte(x) { return Math.max(0, Math.min(255, Math.round(x))); }

function heightToNormalRGBA(heights, size, strength) {
  const out = Buffer.alloc(size * size * 4);
  const at = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx, ny = -dy, nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const idx = (y * size + x) * 4;
      out[idx] = clampByte((nx * inv * 0.5 + 0.5) * 255);
      out[idx + 1] = clampByte((ny * inv * 0.5 + 0.5) * 255);
      out[idx + 2] = clampByte((nz * inv * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

function grayToRGBA(vals, size) {
  const out = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const b = clampByte(vals[i] * 255);
    out[i * 4] = b; out[i * 4 + 1] = b; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
  }
  return out;
}

function packMR(roughVals, metalVals, size) {
  const out = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    out[i * 4] = 255;
    out[i * 4 + 1] = clampByte(roughVals[i] * 255); // G = roughness
    out[i * 4 + 2] = clampByte(metalVals[i] * 255); // B = metalness
    out[i * 4 + 3] = 255;
  }
  return out;
}

function writeTexSet(texDir, files) {
  mkdirSync(texDir, { recursive: true });
  for (const [k, buf] of Object.entries(files)) {
    if (k.endsWith('_mr')) continue;
    writeFileSync(resolve(texDir, `${k}.png`), buf);
  }
  return files;
}

// ---------------------------------------------------------------------------
// Quaternion math helpers for unique species-specific animation baking
// ---------------------------------------------------------------------------
function normalizeQuat(q) {
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

function quatMul(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return normalizeQuat([
    ax * bw + aw * bx + ay * bz - az * by,
    ay * bw + aw * by + az * bx - ax * bz,
    az * bw + aw * bz + ax * by - ay * bx,
    aw * bw - ax * bx - ay * by - az * bz,
  ]);
}

function eulerXYZToQuat(rx, ry, rz) {
  const c1 = Math.cos(rx * 0.5), s1 = Math.sin(rx * 0.5);
  const c2 = Math.cos(ry * 0.5), s2 = Math.sin(ry * 0.5);
  const c3 = Math.cos(rz * 0.5), s3 = Math.sin(rz * 0.5);
  return normalizeQuat([
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ]);
}

function slerpQuat(a, b, t) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (dot < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; dot = -dot; }
  if (dot > 0.9995) {
    return normalizeQuat([
      a[0] + (bx - a[0]) * t, a[1] + (by - a[1]) * t,
      a[2] + (bz - a[2]) * t, a[3] + (bw - a[3]) * t,
    ]);
  }
  const theta = Math.acos(Math.max(-1, Math.min(1, dot)));
  const s = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / s;
  const wb = Math.sin(t * theta) / s;
  return normalizeQuat([
    a[0] * wa + bx * wb, a[1] * wa + by * wb,
    a[2] * wa + bz * wb, a[3] * wa + bw * wb,
  ]);
}

// ---------------------------------------------------------------------------
// PBR Texture Generators (all 5 Stage 13 species)
// ---------------------------------------------------------------------------
function generateMechaKongTextures(texDir) {
  const size = 512;
  const armorAlbedo = Buffer.alloc(size * size * 4);
  const armorEmissive = Buffer.alloc(size * size * 4);
  const armorHeight = new Float32Array(size * size);
  const armorRough = new Float32Array(size * size);
  const armorMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const brush = fbm(u, v * 10, 16, 4, 11) * 0.55 + 0.45 * smoothNoise(u * 36, v * 3, 36, 3);
      const grime = fbm(u, v, 10, 5, 29);
      const speck = smoothNoise(u * 64, v * 64, 64, 43) > 0.88 ? 1 : 0;
      const pu = (u * 4) % 1, pv = (v * 4) % 1;
      const edgeDist = Math.min(pu, 1 - pu, pv, 1 - pv);
      const seam = edgeDist < 0.026 ? 1 : 0;
      const bevel = edgeDist < 0.068 ? (0.068 - edgeDist) / 0.068 : 0;
      const rx = Math.min(Math.abs(pu - 0.095), Math.abs(pu - 0.905));
      const ry = Math.min(Math.abs(pv - 0.095), Math.abs(pv - 0.905));
      const rivetDist = Math.hypot(rx, ry);
      const rivet = rivetDist < 0.024 ? (1 - rivetDist / 0.024) : 0;
      const crackMask = Math.abs(fbm(u * 3.5, v * 3.5, 14, 4, 81) - 0.5);
      const crack = crackMask < 0.016 ? (1 - crackMask / 0.016) : 0;
      const scratchMask = smoothNoise(u * 42 + v * 8, v * 16, 42, 53);
      const scratch = scratchMask > 0.84 ? (scratchMask - 0.84) / 0.16 : 0;
      const glow = ((Math.abs(pv) < 0.014 || Math.abs(pv - 1) < 0.014) && Math.sin(u * Math.PI * 10) > 0.3 && Math.floor(v * 4) % 2 === 0)
        ? 0.9
        : crack * (smoothNoise(u * 12, v * 12, 12, 101) > 0.58 ? 0.65 : 0);
      const idx = y * size + x;
      armorHeight[idx] = 0.58 + brush * 0.16 - seam * 0.52 - bevel * 0.14 + rivet * 0.42 + scratch * 0.08 - crack * 0.25;
      armorRough[idx] = Math.max(0.14, Math.min(0.68, 0.24 + grime * 0.20 + seam * 0.34 - scratch * 0.14 - rivet * 0.08 + speck * 0.1));
      armorMetal[idx] = Math.max(0.42, Math.min(0.98, 0.91 - grime * 0.16 - seam * 0.38 + scratch * 0.09));
      const baseTone = 78 + brush * 34 + scratch * 46 + rivet * 32 - grime * 22 - seam * 46 - speck * 16;
      armorAlbedo[idx * 4] = clampByte(baseTone * 0.88 + glow * 26);
      armorAlbedo[idx * 4 + 1] = clampByte(baseTone * 0.98 + glow * 130);
      armorAlbedo[idx * 4 + 2] = clampByte(Math.min(255, baseTone * 1.14 + glow * 185));
      armorAlbedo[idx * 4 + 3] = 255;
      armorEmissive[idx * 4] = clampByte(glow * 30);
      armorEmissive[idx * 4 + 1] = clampByte(glow * 210);
      armorEmissive[idx * 4 + 2] = clampByte(Math.min(255, glow * 255));
      armorEmissive[idx * 4 + 3] = 255;
    }
  }
  const cAlbedo = Buffer.alloc(size * size * 4);
  const cHeight = new Float32Array(size * size);
  const cRough = new Float32Array(size * size);
  const cMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const rib = Math.sin(v * Math.PI * 28) * 0.5 + 0.5;
      const weave = ((Math.floor(u * 24) + Math.floor(v * 24)) & 1)
        ? Math.sin((u + v) * Math.PI * 48) * 0.5 + 0.5
        : Math.sin((u - v) * Math.PI * 48) * 0.5 + 0.5;
      const wear = fbm(u, v, 10, 4, 71);
      const idx = y * size + x;
      cHeight[idx] = 0.34 + rib * 0.24 + weave * 0.22 + wear * 0.14;
      cRough[idx] = Math.max(0.30, Math.min(0.82, 0.52 - weave * 0.12 + wear * 0.18));
      cMetal[idx] = Math.max(0.42, Math.min(0.86, 0.68 + weave * 0.12 - wear * 0.1));
      const tone = 24 + rib * 12 + weave * 18 + wear * 14;
      cAlbedo[idx * 4] = clampByte(tone * 0.88);
      cAlbedo[idx * 4 + 1] = clampByte(tone * 0.98);
      cAlbedo[idx * 4 + 2] = clampByte(tone * 1.18);
      cAlbedo[idx * 4 + 3] = 255;
    }
  }
  return writeTexSet(texDir, {
    gunmetal_basecolor: encodePngRGBA(size, size, armorAlbedo),
    gunmetal_normal: encodePngRGBA(size, size, heightToNormalRGBA(armorHeight, size, 5.4)),
    gunmetal_roughness: encodePngRGBA(size, size, grayToRGBA(armorRough, size)),
    gunmetal_mr: encodePngRGBA(size, size, packMR(armorRough, armorMetal, size)),
    gunmetal_emissive: encodePngRGBA(size, size, armorEmissive),
    chassis_basecolor: encodePngRGBA(size, size, cAlbedo),
    chassis_normal: encodePngRGBA(size, size, heightToNormalRGBA(cHeight, size, 4.8)),
    chassis_roughness: encodePngRGBA(size, size, grayToRGBA(cRough, size)),
    chassis_mr: encodePngRGBA(size, size, packMR(cRough, cMetal, size)),
  });
}

function generateFrostYetiTextures(texDir) {
  const size = 512;
  const furAlbedo = Buffer.alloc(size * size * 4);
  const furHeight = new Float32Array(size * size);
  const furRough = new Float32Array(size * size);
  const furMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const wave = Math.sin(v * Math.PI * 8 + fbm(u, v, 6, 3, 7) * 2.6) * 0.036;
      const strand = fbm((u + wave) * 3.4, v * 0.45, 32, 4, 19);
      const fine = smoothNoise((u + wave) * 140, v * 20, 140, 41);
      const clump = fbm(u, v, 8, 4, 61);
      const shadowRoot = Math.max(0, 1 - clump * 1.45);
      const frostTip = Math.max(0, (strand * 0.58 + fine * 0.42 - 0.46) * 2.4);
      const idx = y * size + x;
      const h = clump * 0.34 + strand * 0.46 + fine * 0.2;
      furHeight[idx] = h;
      furRough[idx] = Math.max(0.62, Math.min(0.98, 0.94 - frostTip * 0.28));
      furMetal[idx] = Math.max(0.0, Math.min(0.12, 0.02 + frostTip * 0.08));
      // Shaggy alpine blue-grey underfur to bright snowy-white frosted tips (matches portrait)
      const depth = Math.max(0, Math.min(1, 0.22 + h * 0.80 + frostTip * 0.22 - shadowRoot * 0.25));
      furAlbedo[idx * 4] = clampByte(72 + depth * 170);
      furAlbedo[idx * 4 + 1] = clampByte(98 + depth * 150);
      furAlbedo[idx * 4 + 2] = clampByte(132 + depth * 123);
      furAlbedo[idx * 4 + 3] = 255;
    }
  }
  const hideAlbedo = Buffer.alloc(size * size * 4);
  const hideHeight = new Float32Array(size * size);
  const hideRough = new Float32Array(size * size);
  const hideMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const wrinkle = Math.abs(Math.sin(v * Math.PI * 12 + fbm(u, v, 8, 3, 23) * 3.0));
      const grain = fbm(u * 4, v * 4, 16, 4, 37);
      const frost = Math.max(0, (fbm(u, v, 8, 3, 59) - 0.62) * 2.5);
      const idx = y * size + x;
      hideHeight[idx] = wrinkle * 0.55 + grain * 0.45;
      hideRough[idx] = Math.max(0.45, Math.min(0.95, 0.82 - frost * 0.22 + wrinkle * 0.08));
      hideMetal[idx] = 0.05 + frost * 0.1;
      hideAlbedo[idx * 4] = clampByte(42 + wrinkle * 26 + grain * 20 + frost * 120);
      hideAlbedo[idx * 4 + 1] = clampByte(54 + wrinkle * 32 + grain * 24 + frost * 135);
      hideAlbedo[idx * 4 + 2] = clampByte(70 + wrinkle * 38 + grain * 28 + frost * 150);
      hideAlbedo[idx * 4 + 3] = 255;
    }
  }
  const iceAlbedo = Buffer.alloc(size * size * 4);
  const iceEmissive = Buffer.alloc(size * size * 4);
  const iceHeight = new Float32Array(size * size);
  const iceRough = new Float32Array(size * size);
  const iceMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const facet = Math.abs(fbm(u, v, 10, 4, 83) * 2 - 1);
      const vein = Math.pow(Math.max(0, 1 - Math.abs(smoothNoise(u * 14, v * 14, 14, 97) - 0.5) * 9.5), 2);
      const spark = smoothNoise(u * 40, v * 40, 40, 109) > 0.88 ? 1 : 0;
      const idx = y * size + x;
      iceHeight[idx] = facet * 0.65 + vein * 0.35;
      iceRough[idx] = Math.max(0.05, Math.min(0.32, 0.08 + facet * 0.16 + vein * 0.06 - spark * 0.06));
      iceMetal[idx] = Math.max(0.24, Math.min(0.62, 0.38 + spark * 0.22));
      iceAlbedo[idx * 4] = clampByte(48 + facet * 84 + vein * 112 + spark * 40);
      iceAlbedo[idx * 4 + 1] = clampByte(188 + facet * 52 + vein * 42);
      iceAlbedo[idx * 4 + 2] = clampByte(242 + facet * 13);
      iceAlbedo[idx * 4 + 3] = 255;
      const glow = 0.42 + vein * 0.58 + spark * 0.45;
      iceEmissive[idx * 4] = clampByte(Math.min(255, glow * 32));
      iceEmissive[idx * 4 + 1] = clampByte(Math.min(255, glow * 212));
      iceEmissive[idx * 4 + 2] = clampByte(Math.min(255, glow * 255));
      iceEmissive[idx * 4 + 3] = 255;
    }
  }
  return writeTexSet(texDir, {
    fur_basecolor: encodePngRGBA(size, size, furAlbedo),
    fur_normal: encodePngRGBA(size, size, heightToNormalRGBA(furHeight, size, 6.4)),
    fur_roughness: encodePngRGBA(size, size, grayToRGBA(furRough, size)),
    fur_mr: encodePngRGBA(size, size, packMR(furRough, furMetal, size)),
    hide_basecolor: encodePngRGBA(size, size, hideAlbedo),
    hide_normal: encodePngRGBA(size, size, heightToNormalRGBA(hideHeight, size, 5.2)),
    hide_roughness: encodePngRGBA(size, size, grayToRGBA(hideRough, size)),
    hide_mr: encodePngRGBA(size, size, packMR(hideRough, hideMetal, size)),
    ice_basecolor: encodePngRGBA(size, size, iceAlbedo),
    ice_normal: encodePngRGBA(size, size, heightToNormalRGBA(iceHeight, size, 6.6)),
    ice_roughness: encodePngRGBA(size, size, grayToRGBA(iceRough, size)),
    ice_mr: encodePngRGBA(size, size, packMR(iceRough, iceMetal, size)),
    ice_emissive: encodePngRGBA(size, size, iceEmissive),
  });
}

function generateBrambleTitanTextures(texDir) {
  const size = 512;
  const barkAlbedo = Buffer.alloc(size * size * 4);
  const barkEmissive = Buffer.alloc(size * size * 4);
  const barkHeight = new Float32Array(size * size);
  const barkRough = new Float32Array(size * size);
  const barkMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const warp = fbm(u, v, 8, 4, 13) * 0.085;
      const groove = Math.abs(Math.sin((u + warp) * Math.PI * 16));
      const plateGap = Math.max(0, 1 - Math.abs(Math.sin((v + warp * 0.6) * Math.PI * 6)) * 5.0);
      const ridge = fbm((u + warp) * 3.5, v * 0.9, 16, 4, 27);
      const mossPatch = Math.max(0, (fbm(u, v, 8, 4, 45) - 0.50) * 2.6);
      const crevice = Math.max(0, (0.28 - groove) / 0.28) + plateGap * 0.7;
      const emeraldVein = crevice > 0.75 && smoothNoise(u * 14, v * 14, 14, 113) > 0.62 ? Math.min(1, crevice - 0.45) : 0;
      const idx = y * size + x;
      barkHeight[idx] = Math.max(0, groove * 0.60 + ridge * 0.38 - plateGap * 0.42);
      barkRough[idx] = Math.max(0.70, Math.min(0.99, 0.94 - mossPatch * 0.08 - emeraldVein * 0.28 + (1 - groove) * 0.05));
      barkMetal[idx] = 0.04;
      // Rich dark weathered oak bark plates + olive moss crevices + mint-emerald sap cracks
      const br = 68 + groove * 52 + ridge * 26 - plateGap * 40;
      const bg = 54 + groove * 42 + ridge * 22 - plateGap * 30;
      const bb = 38 + groove * 28 + ridge * 16 - plateGap * 22;
      barkAlbedo[idx * 4] = clampByte(br * (1 - mossPatch) + 58 * mossPatch + emeraldVein * 32);
      barkAlbedo[idx * 4 + 1] = clampByte(bg * (1 - mossPatch) + 124 * mossPatch + emeraldVein * 190);
      barkAlbedo[idx * 4 + 2] = clampByte(bb * (1 - mossPatch) + 46 * mossPatch + emeraldVein * 110);
      barkAlbedo[idx * 4 + 3] = 255;
      barkEmissive[idx * 4] = clampByte(emeraldVein * 48);
      barkEmissive[idx * 4 + 1] = clampByte(emeraldVein * 240);
      barkEmissive[idx * 4 + 2] = clampByte(emeraldVein * 145);
      barkEmissive[idx * 4 + 3] = 255;
    }
  }
  const mossAlbedo = Buffer.alloc(size * size * 4);
  const mossEmissive = Buffer.alloc(size * size * 4);
  const mossHeight = new Float32Array(size * size);
  const mossRough = new Float32Array(size * size);
  const mossMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const tuft = fbm(u, v, 18, 4, 67);
      const cell = smoothNoise(u * 20, v * 20, 20, 89);
      const sporeDot = cell > 0.78 ? Math.pow((cell - 0.78) / 0.22, 0.75) : 0;
      const idx = y * size + x;
      mossHeight[idx] = tuft * 0.75 + sporeDot * 0.35;
      mossRough[idx] = Math.max(0.45, Math.min(0.96, 0.90 - sporeDot * 0.42));
      mossMetal[idx] = 0.05;
      mossAlbedo[idx * 4] = clampByte(42 + tuft * 54 + sporeDot * 66);
      mossAlbedo[idx * 4 + 1] = clampByte(90 + tuft * 76 + sporeDot * 165);
      mossAlbedo[idx * 4 + 2] = clampByte(34 + tuft * 34 + sporeDot * 128);
      mossAlbedo[idx * 4 + 3] = 255;
      mossEmissive[idx * 4] = clampByte(sporeDot * 52);
      mossEmissive[idx * 4 + 1] = clampByte(sporeDot * 245);
      mossEmissive[idx * 4 + 2] = clampByte(sporeDot * 155);
      mossEmissive[idx * 4 + 3] = 255;
    }
  }
  return writeTexSet(texDir, {
    bark_basecolor: encodePngRGBA(size, size, barkAlbedo),
    bark_normal: encodePngRGBA(size, size, heightToNormalRGBA(barkHeight, size, 7.2)),
    bark_roughness: encodePngRGBA(size, size, grayToRGBA(barkRough, size)),
    bark_mr: encodePngRGBA(size, size, packMR(barkRough, barkMetal, size)),
    bark_emissive: encodePngRGBA(size, size, barkEmissive),
    moss_basecolor: encodePngRGBA(size, size, mossAlbedo),
    moss_normal: encodePngRGBA(size, size, heightToNormalRGBA(mossHeight, size, 5.4)),
    moss_roughness: encodePngRGBA(size, size, grayToRGBA(mossRough, size)),
    moss_mr: encodePngRGBA(size, size, packMR(mossRough, mossMetal, size)),
    moss_emissive: encodePngRGBA(size, size, mossEmissive),
  });
}

function generateCyberDrakeTextures(texDir) {
  const size = 512;
  const tiAlbedo = Buffer.alloc(size * size * 4);
  const tiEmissive = Buffer.alloc(size * size * 4);
  const tiHeight = new Float32Array(size * size);
  const tiRough = new Float32Array(size * size);
  const tiMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const brush = fbm(u * 4, v, 14, 4, 15);
      const pu = (u * 6) % 1, pv = (v * 6) % 1;
      const diag = Math.abs(pu - 0.5) * 0.72 + Math.abs(pv - 0.5);
      const seam = diag > 0.62 || pu < 0.024 || pv < 0.024 ? 1 : 0;
      const vent = (pu > 0.36 && pu < 0.64 && pv > 0.14 && pv < 0.24) ? 1 : 0;
      const glow = vent || (diag > 0.66 && Math.sin((u + v) * Math.PI * 12) > 0.25) ? 1 : 0;
      const idx = y * size + x;
      tiHeight[idx] = 0.64 + brush * 0.12 - seam * 0.44 - vent * 0.35;
      tiRough[idx] = Math.max(0.08, Math.min(0.42, 0.14 + brush * 0.10 + seam * 0.22));
      tiMetal[idx] = Math.max(0.55, Math.min(0.99, 0.92 - seam * 0.30));
      // Crisp pearl-white / titanium plates matching concept art
      const tone = 216 + brush * 34 - seam * 138 - vent * 120;
      tiAlbedo[idx * 4] = clampByte(Math.min(255, tone * 0.94));
      tiAlbedo[idx * 4 + 1] = clampByte(Math.min(255, tone * 0.99 + glow * 45));
      tiAlbedo[idx * 4 + 2] = clampByte(Math.min(255, tone * 1.05 + glow * 65));
      tiAlbedo[idx * 4 + 3] = 255;
      tiEmissive[idx * 4] = clampByte(glow * 20);
      tiEmissive[idx * 4 + 1] = clampByte(glow * 240);
      tiEmissive[idx * 4 + 2] = clampByte(glow * 255);
      tiEmissive[idx * 4 + 3] = 255;
    }
  }
  const wingAlbedo = Buffer.alloc(size * size * 4);
  const wingEmissive = Buffer.alloc(size * size * 4);
  const wingHeight = new Float32Array(size * size);
  const wingRough = new Float32Array(size * size);
  const wingMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const rib = Math.pow(Math.max(0, 1 - Math.abs(((u * 10) % 1) - 0.5) * 8), 2);
      const grid = Math.sin(v * Math.PI * 32) * 0.5 + 0.5;
      const idx = y * size + x;
      wingHeight[idx] = 0.38 + rib * 0.48 + grid * 0.12;
      wingRough[idx] = Math.max(0.06, Math.min(0.32, 0.14 - rib * 0.06 + grid * 0.08));
      wingMetal[idx] = Math.max(0.18, Math.min(0.68, 0.28 + rib * 0.36));
      wingAlbedo[idx * 4] = clampByte(16 + rib * 105 + grid * 26);
      wingAlbedo[idx * 4 + 1] = clampByte(202 + rib * 46 + grid * 24);
      wingAlbedo[idx * 4 + 2] = clampByte(244 + rib * 11);
      wingAlbedo[idx * 4 + 3] = 255;
      const e = 0.50 + rib * 0.45 + grid * 0.12;
      wingEmissive[idx * 4] = clampByte(Math.min(255, e * 22));
      wingEmissive[idx * 4 + 1] = clampByte(Math.min(255, e * 234));
      wingEmissive[idx * 4 + 2] = clampByte(Math.min(255, e * 255));
      wingEmissive[idx * 4 + 3] = 255;
    }
  }
  return writeTexSet(texDir, {
    titanium_basecolor: encodePngRGBA(size, size, tiAlbedo),
    titanium_normal: encodePngRGBA(size, size, heightToNormalRGBA(tiHeight, size, 4.8)),
    titanium_roughness: encodePngRGBA(size, size, grayToRGBA(tiRough, size)),
    titanium_mr: encodePngRGBA(size, size, packMR(tiRough, tiMetal, size)),
    titanium_emissive: encodePngRGBA(size, size, tiEmissive),
    plasma_basecolor: encodePngRGBA(size, size, wingAlbedo),
    plasma_normal: encodePngRGBA(size, size, heightToNormalRGBA(wingHeight, size, 5.0)),
    plasma_roughness: encodePngRGBA(size, size, grayToRGBA(wingRough, size)),
    plasma_mr: encodePngRGBA(size, size, packMR(wingRough, wingMetal, size)),
    plasma_emissive: encodePngRGBA(size, size, wingEmissive),
  });
}

function generateAbyssKrakenTextures(texDir) {
  const size = 512;
  const chAlbedo = Buffer.alloc(size * size * 4);
  const chEmissive = Buffer.alloc(size * size * 4);
  const chHeight = new Float32Array(size * size);
  const chRough = new Float32Array(size * size);
  const chMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const wave = fbm(u * 2.5, v * 2.5, 10, 4, 21);
      const cell = Math.abs(Math.sin(u * Math.PI * 12 + wave * 3.8) * Math.cos(v * Math.PI * 12 + wave * 2.6));
      const barnacleN = smoothNoise(u * 22, v * 22, 22, 77);
      const barnacle = barnacleN > 0.85 ? (barnacleN - 0.85) / 0.15 : 0;
      const magentaVein = Math.pow(Math.max(0, 1 - Math.abs(fbm(u * 3.2, v * 3.2, 12, 3, 63) - 0.5) * 14), 2);
      const cyanVein = Math.pow(Math.max(0, 1 - Math.abs(fbm(u * 2.6 + 0.4, v * 2.6 + 0.2, 12, 3, 99) - 0.5) * 14), 2);
      const idx = y * size + x;
      chHeight[idx] = 0.34 + cell * 0.42 + wave * 0.20 + barnacle * 0.38;
      chRough[idx] = Math.max(0.10, Math.min(0.68, 0.22 + (1 - cell) * 0.22 + barnacle * 0.32));
      chMetal[idx] = Math.max(0.28, Math.min(0.76, 0.52 + cell * 0.18 - barnacle * 0.25));
      // Deep royal indigo-violet barnacle-crusted chitin + glowing magenta/cyan veins
      chAlbedo[idx * 4] = clampByte(42 + cell * 40 + wave * 28 + barnacle * 95 + magentaVein * 148 + cyanVein * 28);
      chAlbedo[idx * 4 + 1] = clampByte(30 + cell * 28 + wave * 22 + barnacle * 86 + magentaVein * 32 + cyanVein * 176);
      chAlbedo[idx * 4 + 2] = clampByte(96 + cell * 64 + wave * 42 + barnacle * 60 + magentaVein * 142 + cyanVein * 154);
      chAlbedo[idx * 4 + 3] = 255;
      chEmissive[idx * 4] = clampByte(Math.min(255, magentaVein * 228 + cyanVein * 22));
      chEmissive[idx * 4 + 1] = clampByte(Math.min(255, magentaVein * 54 + cyanVein * 224));
      chEmissive[idx * 4 + 2] = clampByte(Math.min(255, magentaVein * 242 + cyanVein * 255));
      chEmissive[idx * 4 + 3] = 255;
    }
  }
  const bioAlbedo = Buffer.alloc(size * size * 4);
  const bioEmissive = Buffer.alloc(size * size * 4);
  const bioHeight = new Float32Array(size * size);
  const bioRough = new Float32Array(size * size);
  const bioMetal = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const ring = Math.sin(v * Math.PI * 18) * 0.5 + 0.5;
      const grad = v;
      const vein = fbm(u * 3.5, v * 3.5, 14, 3, 39);
      const idx = y * size + x;
      bioHeight[idx] = 0.28 + ring * 0.46 + vein * 0.24;
      bioRough[idx] = Math.max(0.08, Math.min(0.32, 0.14 + (1 - ring) * 0.12));
      bioMetal[idx] = 0.22;
      // Smooth cyan-to-magenta bioluminescent gradient matching portrait tentacles
      bioAlbedo[idx * 4] = clampByte(44 + grad * 168 + ring * 34);
      bioAlbedo[idx * 4 + 1] = clampByte(196 * (1 - grad) + 74 * grad + vein * 36);
      bioAlbedo[idx * 4 + 2] = clampByte(232 + ring * 23);
      bioAlbedo[idx * 4 + 3] = 255;
      bioEmissive[idx * 4] = clampByte(Math.min(255, 36 + grad * 204 + ring * 18));
      bioEmissive[idx * 4 + 1] = clampByte(Math.min(255, 224 * (1 - grad) + 64 * grad));
      bioEmissive[idx * 4 + 2] = clampByte(245);
      bioEmissive[idx * 4 + 3] = 255;
    }
  }
  return writeTexSet(texDir, {
    chitin_basecolor: encodePngRGBA(size, size, chAlbedo),
    chitin_normal: encodePngRGBA(size, size, heightToNormalRGBA(chHeight, size, 5.8)),
    chitin_roughness: encodePngRGBA(size, size, grayToRGBA(chRough, size)),
    chitin_mr: encodePngRGBA(size, size, packMR(chRough, chMetal, size)),
    chitin_emissive: encodePngRGBA(size, size, chEmissive),
    biolum_basecolor: encodePngRGBA(size, size, bioAlbedo),
    biolum_normal: encodePngRGBA(size, size, heightToNormalRGBA(bioHeight, size, 4.8)),
    biolum_roughness: encodePngRGBA(size, size, grayToRGBA(bioRough, size)),
    biolum_mr: encodePngRGBA(size, size, packMR(bioRough, bioMetal, size)),
    biolum_emissive: encodePngRGBA(size, size, bioEmissive),
  });
}

// ---------------------------------------------------------------------------
// Load Pyroclast 11F GLB purely for base timing curves (then heavily sculpted per species)
// ---------------------------------------------------------------------------
function loadGlb(path) {
  const source = readFileSync(path);
  let offset = 12, json = null, binary = null;
  while (offset < source.length) {
    const length = source.readUInt32LE(offset);
    const type = source.readUInt32LE(offset + 4);
    offset += 8;
    const chunk = source.subarray(offset, offset + length);
    offset += length;
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8').trim());
    else if (type === 0x004e4942) binary = Buffer.from(chunk);
  }
  return { json, binary };
}

function readAccessor(glb, accessorIndex) {
  const acc = glb.json.accessors[accessorIndex];
  const view = glb.json.bufferViews[acc.bufferView];
  const compCount = acc.type === 'VEC4' ? 4 : acc.type === 'VEC3' ? 3 : acc.type === 'MAT4' ? 16 : 1;
  const stride = view.byteStride ?? compCount * 4;
  const start = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const rows = [];
  for (let i = 0; i < acc.count; i++) {
    const row = [];
    for (let c = 0; c < compCount; c++) row.push(glb.binary.readFloatLE(start + i * stride + c * 4));
    rows.push(row);
  }
  return rows;
}

// ---------------------------------------------------------------------------
// Skinned mesh geometry builder (indexed triangles + normals + UVs + skinning)
// ---------------------------------------------------------------------------
class SkinnedMeshBuilder {
  constructor(jointIndexByName) {
    this.jointIndexByName = jointIndexByName;
    this.pos = []; this.norm = []; this.uv = [];
    this.joints = []; this.weights = []; this.indices = [];
  }

  _addVert(px, py, pz, nx, ny, nz, u, v, jWeights) {
    const nl = Math.hypot(nx, ny, nz) || 1;
    this.pos.push(px, py, pz);
    this.norm.push(nx / nl, ny / nl, nz / nl);
    this.uv.push(u, v);
    const entries = jWeights
      .map(([name, w]) => [this.jointIndexByName.get(name) ?? 0, Math.max(0, w)])
      .filter(([, w]) => w > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    if (!entries.length) entries.push([0, 1]);
    const total = entries.reduce((s, [, w]) => s + w, 0) || 1;
    const jArr = [0, 0, 0, 0], wArr = [0, 0, 0, 0];
    for (let i = 0; i < entries.length; i++) { jArr[i] = entries[i][0]; wArr[i] = entries[i][1] / total; }
    this.joints.push(...jArr); this.weights.push(...wArr);
  }

  _xf(x, y, z, rx, ry, rz, tx, ty, tz) {
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const y1 = y * cx - z * sx, z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
    return [x2 * cz - y1 * sz + tx, x2 * sz + y1 * cz + ty, z2 + tz];
  }

  _wf(boneOrFn) { return typeof boneOrFn === 'function' ? boneOrFn : () => [[boneOrFn, 1]]; }

  addBox(cx, cy, cz, sx, sy, sz, boneOrFn, rot = [0, 0, 0], bevel = 0.08) {
    const [rx, ry, rz] = rot; const wf = this._wf(boneOrFn);
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const faces = [
      { n: [0, 0, 1], u: [hx, 0, 0], v: [0, hy, 0], o: [0, 0, hz] },
      { n: [0, 0, -1], u: [-hx, 0, 0], v: [0, hy, 0], o: [0, 0, -hz] },
      { n: [1, 0, 0], u: [0, 0, -hz], v: [0, hy, 0], o: [hx, 0, 0] },
      { n: [-1, 0, 0], u: [0, 0, hz], v: [0, hy, 0], o: [-hx, 0, 0] },
      { n: [0, 1, 0], u: [hx, 0, 0], v: [0, 0, -hz], o: [0, hy, 0] },
      { n: [0, -1, 0], u: [hx, 0, 0], v: [0, 0, hz], o: [0, -hy, 0] },
    ];
    for (const f of faces) {
      const base = this.pos.length / 3;
      for (let iy = 0; iy <= 2; iy++) {
        const tv = iy / 2, sv = tv * 2 - 1;
        for (let ix = 0; ix <= 2; ix++) {
          const tu = ix / 2, su = tu * 2 - 1;
          let lx = f.o[0] + f.u[0] * su + f.v[0] * sv;
          let ly = f.o[1] + f.u[1] * su + f.v[1] * sv;
          let lz = f.o[2] + f.u[2] * su + f.v[2] * sv;
          if (bevel > 0 && Math.max(Math.abs(su), Math.abs(sv)) > 0.99) {
            lx *= 1 - bevel * 0.12; ly *= 1 - bevel * 0.12; lz *= 1 - bevel * 0.12;
          }
          const [wx, wy, wz] = this._xf(lx, ly, lz, rx, ry, rz, cx, cy, cz);
          const [wnx, wny, wnz] = this._xf(f.n[0], f.n[1], f.n[2], rx, ry, rz, 0, 0, 0);
          this._addVert(wx, wy, wz, wnx, wny, wnz, tu, tv, wf(wx, wy, wz));
        }
      }
      for (let iy = 0; iy < 2; iy++) {
        for (let ix = 0; ix < 2; ix++) {
          const a = base + iy * 3 + ix;
          this.indices.push(a, a + 1, a + 4, a, a + 4, a + 3);
        }
      }
    }
  }

  addEllipsoid(cx, cy, cz, rxS, ryS, rzS, boneOrFn, segs = 14, rings = 10, rot = [0, 0, 0], displace = 0, seed = 1) {
    const [rx, ry, rz] = rot; const wf = this._wf(boneOrFn);
    const base = this.pos.length / 3;
    for (let r = 0; r <= rings; r++) {
      const v = r / rings, phi = v * Math.PI, sp = Math.sin(phi), cp = Math.cos(phi);
      for (let s = 0; s <= segs; s++) {
        const u = s / segs, th = u * Math.PI * 2;
        const dx = sp * Math.cos(th), dy = cp, dz = sp * Math.sin(th);
        const disp = displace > 0
          ? 1 + displace * (Math.sin((dx * 5.3 + dy * 4.7 + dz * 6.1) * seed) * 0.5 + Math.cos((dx * 10.2 - dy * 7.8 + dz * 8.4) * (seed + 0.4)) * 0.35)
          : 1;
        const [wx, wy, wz] = this._xf(dx * rxS * disp, dy * ryS * disp, dz * rzS * disp, rx, ry, rz, cx, cy, cz);
        const [wnx, wny, wnz] = this._xf(dx / Math.max(0.05, rxS), dy / Math.max(0.05, ryS), dz / Math.max(0.05, rzS), rx, ry, rz, 0, 0, 0);
        this._addVert(wx, wy, wz, wnx, wny, wnz, u, v, wf(wx, wy, wz));
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const a = base + r * (segs + 1) + s;
        // CCW outward winding: (a -> a+1) x (a -> a+segs+1) points outward
        this.indices.push(a, a + 1, a + segs + 1, a + 1, a + segs + 2, a + segs + 1);
      }
    }
  }

  addCylinder(cx, cy, cz, rTop, rBot, height, boneOrFn, segs = 12, rot = [0, 0, 0]) {
    const [rx, ry, rz] = rot; const wf = this._wf(boneOrFn);
    const half = height * 0.5, base = this.pos.length / 3;
    const slope = (rBot - rTop) / Math.max(0.001, height);
    for (let iy = 0; iy <= 1; iy++) {
      const r = iy === 0 ? rBot : rTop, ly = iy === 0 ? -half : half;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs, th = u * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
        const [wx, wy, wz] = this._xf(ct * r, ly, st * r, rx, ry, rz, cx, cy, cz);
        const [wnx, wny, wnz] = this._xf(ct, slope, st, rx, ry, rz, 0, 0, 0);
        this._addVert(wx, wy, wz, wnx, wny, wnz, u, iy, wf(wx, wy, wz));
      }
    }
    for (let s = 0; s < segs; s++) {
      const a = base + s;
      this.indices.push(a, a + segs + 1, a + 1, a + 1, a + segs + 1, a + segs + 2);
    }
    for (const isTop of [false, true]) {
      const r = isTop ? rTop : rBot;
      if (r < 0.001) continue;
      const ly = isTop ? half : -half;
      const ci = this.pos.length / 3;
      const [cwx, cwy, cwz] = this._xf(0, ly, 0, rx, ry, rz, cx, cy, cz);
      const [cnx, cny, cnz] = this._xf(0, isTop ? 1 : -1, 0, rx, ry, rz, 0, 0, 0);
      this._addVert(cwx, cwy, cwz, cnx, cny, cnz, 0.5, 0.5, wf(cwx, cwy, cwz));
      const rb = this.pos.length / 3;
      for (let s = 0; s <= segs; s++) {
        const th = (s / segs) * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
        const [wx, wy, wz] = this._xf(ct * r, ly, st * r, rx, ry, rz, cx, cy, cz);
        this._addVert(wx, wy, wz, cnx, cny, cnz, ct * 0.5 + 0.5, st * 0.5 + 0.5, wf(wx, wy, wz));
      }
      for (let s = 0; s < segs; s++) {
        if (isTop) this.indices.push(ci, rb + s + 1, rb + s);
        else this.indices.push(ci, rb + s, rb + s + 1);
      }
    }
  }

  addCone(cx, cy, cz, radius, height, boneOrFn, segs = 7, rot = [0, 0, 0]) {
    this.addCylinder(cx, cy, cz, 0.008, radius, height, boneOrFn, segs, rot);
  }

  addTorus(cx, cy, cz, majorR, minorR, boneOrFn, segs = 14, tubeSegs = 7, rot = [0, 0, 0]) {
    const [rx, ry, rz] = rot; const wf = this._wf(boneOrFn);
    const base = this.pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, th = u * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th);
      for (let j = 0; j <= tubeSegs; j++) {
        const v = j / tubeSegs, ph = v * Math.PI * 2, cp = Math.cos(ph), sp = Math.sin(ph);
        const [wx, wy, wz] = this._xf((majorR + minorR * cp) * ct, minorR * sp, (majorR + minorR * cp) * st, rx, ry, rz, cx, cy, cz);
        const [wnx, wny, wnz] = this._xf(cp * ct, sp, cp * st, rx, ry, rz, 0, 0, 0);
        this._addVert(wx, wy, wz, wnx, wny, wnz, u, v, wf(wx, wy, wz));
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < tubeSegs; j++) {
        const a = base + i * (tubeSegs + 1) + j;
        // CCW outward winding for torus surface
        this.indices.push(a, a + 1, a + tubeSegs + 1, a + 1, a + tubeSegs + 2, a + tubeSegs + 1);
      }
    }
  }

  /** Add a curved organic tentacle or vine along a list of 3D points */
  addCurvedTube(points, rStart, rEnd, boneOrFn, segs = 7) {
    const wf = this._wf(boneOrFn);
    const rings = points.length - 1;
    const base = this.pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const t = i / Math.max(1, rings);
      const r = rStart + (rEnd - rStart) * t;
      const p = points[i];
      const pPrev = points[Math.max(0, i - 1)];
      const pNext = points[Math.min(rings, i + 1)];
      const tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      const T = [tx / tl, ty / tl, tz / tl];
      const ref = Math.abs(T[1]) < 0.88 ? [0, 1, 0] : [1, 0, 0];
      // N = normalize(cross(T, ref))
      let nx = T[1] * ref[2] - T[2] * ref[1];
      let ny = T[2] * ref[0] - T[0] * ref[2];
      let nz = T[0] * ref[1] - T[1] * ref[0];
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      // B = cross(T, N)
      const bx = T[1] * nz - T[2] * ny;
      const by = T[2] * nx - T[0] * nz;
      const bz = T[0] * ny - T[1] * nx;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs, th = u * Math.PI * 2;
        const ct = Math.cos(th), st = Math.sin(th);
        const dx = nx * ct + bx * st;
        const dy = ny * ct + by * st;
        const dz = nz * ct + bz * st;
        const wx = p[0] + dx * r, wy = p[1] + dy * r, wz = p[2] + dz * r;
        this._addVert(wx, wy, wz, dx, dy, dz, u, t, wf(wx, wy, wz));
      }
    }
    for (let i = 0; i < rings; i++) {
      for (let s = 0; s < segs; s++) {
        const a = base + i * (segs + 1) + s;
        // CCW outward winding for right-handed (T, N, B) frame
        this.indices.push(a, a + 1, a + segs + 1, a + 1, a + segs + 2, a + segs + 1);
      }
    }
    // Cap start and end of curved tube so vines/antlers/tentacles are watertight
    for (const isEnd of [false, true]) {
      const iRing = isEnd ? rings : 0;
      const p = points[iRing];
      const pPrev = points[Math.max(0, iRing - 1)];
      const pNext = points[Math.min(rings, iRing + 1)];
      const sign = isEnd ? 1 : -1;
      const tx = (pNext[0] - pPrev[0]) * sign;
      const ty = (pNext[1] - pPrev[1]) * sign;
      const tz = (pNext[2] - pPrev[2]) * sign;
      const tl = Math.hypot(tx, ty, tz) || 1;
      const cn = [tx / tl, ty / tl, tz / tl];
      const cIdx = this.pos.length / 3;
      this._addVert(p[0], p[1], p[2], cn[0], cn[1], cn[2], 0.5, 0.5, wf(p[0], p[1], p[2]));
      const ringBase = base + iRing * (segs + 1);
      for (let s = 0; s < segs; s++) {
        if (isEnd) this.indices.push(cIdx, ringBase + s + 1, ringBase + s);
        else this.indices.push(cIdx, ringBase + s, ringBase + s + 1);
      }
    }
  }

  /** Verify and auto-repair any triangle whose geometric normal opposes its vertex normals. */
  ensureOutwardWinding() {
    let flipped = 0;
    for (let i = 0; i < this.indices.length; i += 3) {
      const i0 = this.indices[i], i1 = this.indices[i + 1], i2 = this.indices[i + 2];
      const ax = this.pos[i1 * 3] - this.pos[i0 * 3];
      const ay = this.pos[i1 * 3 + 1] - this.pos[i0 * 3 + 1];
      const az = this.pos[i1 * 3 + 2] - this.pos[i0 * 3 + 2];
      const bx = this.pos[i2 * 3] - this.pos[i0 * 3];
      const by = this.pos[i2 * 3 + 1] - this.pos[i0 * 3 + 1];
      const bz = this.pos[i2 * 3 + 2] - this.pos[i0 * 3 + 2];
      const gx = ay * bz - az * by;
      const gy = az * bx - ax * bz;
      const gz = ax * by - ay * bx;
      const vnx = this.norm[i0 * 3] + this.norm[i1 * 3] + this.norm[i2 * 3];
      const vny = this.norm[i0 * 3 + 1] + this.norm[i1 * 3 + 1] + this.norm[i2 * 3 + 1];
      const vnz = this.norm[i0 * 3 + 2] + this.norm[i1 * 3 + 2] + this.norm[i2 * 3 + 2];
      if (gx * vnx + gy * vny + gz * vnz < -1e-9) {
        this.indices[i + 1] = i2;
        this.indices[i + 2] = i1;
        flipped++;
      }
    }
    return flipped;
  }
}

function torsoWeight(_x, y) {
  if (y <= 1.05) return [['Pelvis', 1]];
  if (y <= 1.35) { const t = (y - 1.05) / 0.30; return [['Pelvis', 1 - t], ['Spine_Lower', t]]; }
  if (y <= 1.76) { const t = (y - 1.35) / 0.41; return [['Spine_Lower', 1 - t], ['Spine_Upper', t]]; }
  if (y <= 2.08) { const t = (y - 1.76) / 0.32; return [['Spine_Upper', 1 - t], ['Chest', t]]; }
  return [['Chest', 1]];
}

// ---------------------------------------------------------------------------
// Unique Species-Specific Animation Choreography Offset Evaluator
// Returns additive Euler [rx, ry, rz] for a bone at normalized clip phase u (0..1)
// ---------------------------------------------------------------------------
function speciesChoreography(speciesId, clipSuffix, bone, u) {
  const s = Math.sin(u * Math.PI * 2);
  const c = Math.cos(u * Math.PI * 2);
  const arch = Math.sin(u * Math.PI); // 0 -> 1 -> 0 envelope

  if (speciesId === 'mecha_kong') {
    if (clipSuffix === 'Idle_Threat') {
      if (bone === 'Spine_Upper') return [0.10 + s * 0.03, 0, s * 0.025];
      if (bone === 'Shoulder.L') return [0, 0, 0.14 + s * 0.04];
      if (bone === 'Shoulder.R') return [0, 0, -0.14 - s * 0.04];
      if (bone === 'Forearm.L' || bone === 'Forearm.R') return [-0.22 + c * 0.06, 0, 0];
    }
    if (clipSuffix === 'Gait_Heavy_Walk' || clipSuffix === 'Gait_Sprint') {
      const amp = clipSuffix === 'Gait_Sprint' ? 0.24 : 0.14;
      if (bone === 'Spine_Upper') return [0.16, s * amp * 0.65, c * amp * 0.45];
      if (bone === 'UpperArm.L') return [s * amp * 1.4, 0, 0.16];
      if (bone === 'UpperArm.R') return [-s * amp * 1.4, 0, -0.16];
      if (bone === 'Forearm.L' || bone === 'Forearm.R') return [-0.26, 0, 0];
    }
    if (clipSuffix === 'Roar_Threat') {
      const pound = Math.sin(u * Math.PI * 6);
      if (bone === 'Chest') return [-0.14 * arch, 0, 0];
      if (bone === 'Head') return [-0.28 * arch, 0, 0];
      if (bone === 'UpperArm.L') return [-0.72 * arch + pound * 0.22, 0, 0.24 * arch];
      if (bone === 'UpperArm.R') return [-0.72 * arch - pound * 0.22, 0, -0.24 * arch];
      if (bone === 'Forearm.L') return [-0.85 * arch, 0, -0.45 * arch];
      if (bone === 'Forearm.R') return [-0.85 * arch, 0, 0.45 * arch];
    }
    if (clipSuffix === 'Attack_Heavy_Slam') {
      const slam = u < 0.45 ? -arch : Math.sin(((u - 0.45) / 0.55) * Math.PI);
      if (bone === 'Spine_Upper') return [slam * 0.28, 0, 0];
      if (bone === 'UpperArm.L' || bone === 'UpperArm.R') return [slam * 0.62, 0, 0];
    }
  }

  if (speciesId === 'frost_yeti') {
    if (clipSuffix === 'Idle_Threat') {
      if (bone === 'Spine_Lower') return [0.12, s * 0.04, c * 0.035];
      if (bone === 'Shoulder.L') return [0.06, 0, 0.18 + s * 0.03];
      if (bone === 'Shoulder.R') return [0.06, 0, -0.18 - s * 0.03];
      if (bone === 'Head') return [-0.06, s * 0.08, 0];
    }
    if (clipSuffix === 'Gait_Heavy_Walk' || clipSuffix === 'Gait_Sprint') {
      const amp = clipSuffix === 'Gait_Sprint' ? 0.20 : 0.12;
      if (bone === 'Pelvis') return [0, s * amp * 0.55, c * amp * 0.55];
      if (bone === 'Spine_Upper') return [0.14, -s * amp * 0.4, c * amp * 0.5];
      if (bone === 'Shoulder.L') return [s * amp * 0.9, 0, 0.18];
      if (bone === 'Shoulder.R') return [-s * amp * 0.9, 0, -0.18];
    }
    if (clipSuffix === 'Roar_Threat') {
      if (bone === 'Spine_Upper') return [-0.26 * arch, 0, 0];
      if (bone === 'Head') return [-0.42 * arch, 0, 0];
      if (bone === 'Jaw') return [0.46 * arch, 0, 0];
      if (bone === 'Shoulder.L') return [-0.3 * arch, 0, 0.34 * arch];
      if (bone === 'Shoulder.R') return [-0.3 * arch, 0, -0.34 * arch];
    }
  }

  if (speciesId === 'bramble_titan') {
    if (clipSuffix === 'Idle_Threat') {
      if (bone === 'Spine_Lower') return [0.04, 0, s * 0.025];
      if (bone === 'Head') return [0.04 + c * 0.03, s * 0.05, 0];
      if (bone === 'Shoulder.L') return [0, 0, 0.10 + s * 0.03];
      if (bone === 'Shoulder.R') return [0, 0, -0.10 - s * 0.03];
    }
    if (clipSuffix === 'Gait_Heavy_Walk' || clipSuffix === 'Gait_Sprint') {
      if (bone === 'Pelvis') return [0.04, 0, s * 0.09];
      if (bone === 'Spine_Upper') return [0.08, s * 0.08, -s * 0.06];
    }
    if (clipSuffix === 'Roar_Threat') {
      if (bone === 'Spine_Upper') return [-0.16 * arch, 0, 0];
      if (bone === 'UpperArm.L') return [-0.42 * arch, 0, 0.42 * arch];
      if (bone === 'UpperArm.R') return [-0.42 * arch, 0, -0.42 * arch];
    }
    if (clipSuffix === 'Attack_Uppercut' || clipSuffix === 'Attack_Tail_Sweep') {
      if (bone === 'Spine_Upper') return [0, s * 0.34 * arch, 0];
      if (bone === 'UpperArm.R') return [-0.55 * arch, 0, -0.25 * arch];
    }
  }

  if (speciesId === 'cyber_drake') {
    const flap = Math.sin(u * Math.PI * (clipSuffix === 'Jump_Air' || clipSuffix === 'Gait_Sprint' ? 4 : 2));
    if (clipSuffix === 'Idle_Threat') {
      if (bone === 'Spine_Upper') return [0.22, 0, 0];
      if (bone === 'Neck') return [-0.14, s * 0.06, 0];
      if (bone === 'Head') return [-0.08, 0, s * 0.04];
      if (bone === 'Shoulder.L') return [0, 0, 0.14 + flap * 0.12];
      if (bone === 'Shoulder.R') return [0, 0, -0.14 - flap * 0.12];
      if (bone === 'Tail_01' || bone === 'Tail_02') return [0.08, s * 0.14, 0];
    }
    if (clipSuffix === 'Gait_Sprint' || clipSuffix === 'Jump_Air' || clipSuffix === 'Air_Recovery') {
      if (bone === 'Spine_Upper') return [0.36, 0, 0];
      if (bone === 'Neck') return [-0.24, 0, 0];
      if (bone === 'Shoulder.L') return [-0.14, 0, flap * 0.42];
      if (bone === 'Shoulder.R') return [-0.14, 0, -flap * 0.42];
      if (bone === 'Tail_01' || bone === 'Tail_02' || bone === 'Tail_03') return [0.12, c * 0.12, 0];
    }
    if (clipSuffix === 'Attack_Lunge' || clipSuffix === 'Attack_Airspin') {
      if (bone === 'Spine_Upper') return [0.32 * arch, s * 0.18, 0];
      if (bone === 'Shoulder.L') return [0, 0, 0.36 * arch];
      if (bone === 'Shoulder.R') return [0, 0, -0.36 * arch];
    }
    if (clipSuffix === 'Roar_Threat') {
      if (bone === 'Neck') return [-0.22 * arch, 0, 0];
      if (bone === 'Shoulder.L') return [0, 0, 0.46 * arch];
      if (bone === 'Shoulder.R') return [0, 0, -0.46 * arch];
      if (bone === 'Jaw') return [0.42 * arch, 0, 0];
    }
  }

  if (speciesId === 'abyss_kraken') {
    const wave = Math.sin(u * Math.PI * 2 + (bone.includes('02') ? 0.9 : bone.includes('03') ? 1.8 : bone.includes('04') ? 2.6 : 0));
    if (bone.startsWith('Tail_')) {
      return [wave * 0.14, wave * 0.24, wave * 0.08];
    }
    if (clipSuffix === 'Idle_Threat') {
      if (bone === 'Spine_Lower') return [0, s * 0.10, c * 0.05];
      if (bone === 'Spine_Upper') return [0.06, -s * 0.10, -c * 0.05];
      if (bone === 'Forearm.L') return [-0.18, s * 0.18, 0.18];
      if (bone === 'Forearm.R') return [-0.18, -s * 0.18, -0.18];
    }
    if (clipSuffix === 'Gait_Heavy_Walk' || clipSuffix === 'Gait_Sprint') {
      if (bone === 'Spine_Lower' || bone === 'Spine_Upper') return [0.10, s * 0.18, c * 0.08];
      if (bone === 'UpperArm.L') return [c * 0.26, 0, 0.22];
      if (bone === 'UpperArm.R') return [-c * 0.26, 0, -0.22];
    }
    if (clipSuffix === 'Attack_Tail_Sweep' || clipSuffix === 'Attack_Claw_Cross' || clipSuffix === 'Special_Magma_Meteor') {
      if (bone === 'Spine_Upper') return [0, s * 0.30 * arch, 0];
      if (bone === 'Forearm.L') return [-0.36 * arch, s * 0.32, 0.34 * arch];
      if (bone === 'Forearm.R') return [-0.36 * arch, -s * 0.32, -0.34 * arch];
    }
    if (clipSuffix === 'Roar_Threat') {
      if (bone === 'Chest') return [-0.20 * arch, 0, 0];
      if (bone === 'UpperArm.L') return [-0.32 * arch, 0, 0.56 * arch];
      if (bone === 'UpperArm.R') return [-0.32 * arch, 0, -0.56 * arch];
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// Generic GLB 2.0 packer with embedded PNG PBR textures & species-authored clips
// ---------------------------------------------------------------------------
function buildSpeciesGlb({
  speciesId,
  speciesPrefix,
  armatureName,
  rootBoneName,
  outputPath,
  pyroGlb,
  jointDefs,
  materialsConfig,
  textureBuffers,
  buildParts,
  motionProfile,
}) {
  const chunks = [];
  let byteLen = 0;
  const align4 = (n) => (n + 3) & ~3;
  const bufferViews = [], accessors = [], images = [], textures = [];
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const textureIndexByKey = new Map();

  function appendBuffer(buf, target) {
    const aligned = align4(byteLen);
    if (aligned > byteLen) { chunks.push(Buffer.alloc(aligned - byteLen)); byteLen = aligned; }
    const offset = byteLen;
    chunks.push(buf); byteLen += buf.length;
    const view = { buffer: 0, byteOffset: offset, byteLength: buf.length };
    if (target) view.target = target;
    bufferViews.push(view);
    return bufferViews.length - 1;
  }

  function addAccessor(arr, componentType, type, count, minMax = false) {
    const buf = componentType === 5126 ? Buffer.from(new Float32Array(arr).buffer)
      : componentType === 5125 ? Buffer.from(new Uint32Array(arr).buffer)
        : Buffer.from(new Uint16Array(arr).buffer);
    const target = type === 'SCALAR' && componentType !== 5126 ? 34963
      : (componentType === 5126 && (type === 'VEC3' || type === 'VEC2' || type === 'VEC4') ? 34962 : undefined);
    const viewIdx = appendBuffer(buf, target);
    const acc = { bufferView: viewIdx, componentType, count, type };
    if (minMax && arr.length > 0) {
      const n = type === 'VEC4' ? 4 : type === 'VEC3' ? 3 : type === 'VEC2' ? 2 : 1;
      const min = Array(n).fill(Infinity), max = Array(n).fill(-Infinity);
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < n; c++) {
          const val = arr[i * n + c];
          if (val < min[c]) min[c] = val;
          if (val > max[c]) max[c] = val;
        }
      }
      acc.min = min; acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  }

  for (const [key, pngBuf] of Object.entries(textureBuffers)) {
    const bv = appendBuffer(pngBuf);
    const imgIdx = images.length;
    images.push({ bufferView: bv, mimeType: 'image/png', name: `${speciesPrefix}_${key}` });
    textureIndexByKey.set(key, textures.length);
    textures.push({ sampler: 0, source: imgIdx, name: `${speciesPrefix}_${key}` });
  }

  const materials = materialsConfig.map((cfg) => {
    const mat = {
      name: cfg.name,
      pbrMetallicRoughness: {
        baseColorFactor: cfg.baseColorFactor ?? [1, 1, 1, 1],
        metallicFactor: cfg.metallicFactor ?? 0.2,
        roughnessFactor: cfg.roughnessFactor ?? 0.7,
      },
    };
    if (cfg.baseColorTex) mat.pbrMetallicRoughness.baseColorTexture = { index: textureIndexByKey.get(cfg.baseColorTex) };
    if (cfg.mrTex) mat.pbrMetallicRoughness.metallicRoughnessTexture = { index: textureIndexByKey.get(cfg.mrTex) };
    if (cfg.normalTex) mat.normalTexture = { index: textureIndexByKey.get(cfg.normalTex), scale: cfg.normalScale ?? 1.0 };
    if (cfg.emissiveTex) mat.emissiveTexture = { index: textureIndexByKey.get(cfg.emissiveTex) };
    if (cfg.emissiveFactor) mat.emissiveFactor = cfg.emissiveFactor;
    if (cfg.doubleSided) mat.doubleSided = true;
    return mat;
  });

  const nodes = [], jointNodeIndices = [], jointIndexByName = new Map(), nodeIndexByName = new Map(), worldPos = new Map();
  jointDefs.forEach((def, idx) => {
    const nIdx = nodes.length;
    nodes.push({ name: def.name, translation: [...def.t] });
    jointNodeIndices.push(nIdx);
    jointIndexByName.set(def.name, idx);
    nodeIndexByName.set(def.name, nIdx);
    const pw = def.parent ? worldPos.get(def.parent) : [0, 0, 0];
    worldPos.set(def.name, [pw[0] + def.t[0], pw[1] + def.t[1], pw[2] + def.t[2]]);
  });
  jointDefs.forEach((def) => {
    if (!def.parent) return;
    const pIdx = nodeIndexByName.get(def.parent);
    if (!nodes[pIdx].children) nodes[pIdx].children = [];
    nodes[pIdx].children.push(nodeIndexByName.get(def.name));
  });

  const ibm = [];
  for (const def of jointDefs) {
    const wp = worldPos.get(def.name);
    ibm.push(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -wp[0], -wp[1], -wp[2], 1);
  }
  const ibmAcc = addAccessor(ibm, 5126, 'MAT4', jointDefs.length, false);
  const skins = [{ name: armatureName, inverseBindMatrices: ibmAcc, skeleton: jointNodeIndices[0], joints: jointNodeIndices }];

  const builders = materialsConfig.map(() => new SkinnedMeshBuilder(jointIndexByName));
  buildParts(builders);

  const meshes = [], meshNodeIndices = [];
  let totalFlipped = 0;
  builders.forEach((b, matIdx) => {
    if (b.indices.length === 0) return;
    totalFlipped += b.ensureOutwardWinding();
    const vCount = b.pos.length / 3;
    const meshIdx = meshes.length;
    meshes.push({
      name: `${speciesPrefix}_${materialsConfig[matIdx].meshName}`,
      primitives: [{
        attributes: {
          POSITION: addAccessor(b.pos, 5126, 'VEC3', vCount, true),
          NORMAL: addAccessor(b.norm, 5126, 'VEC3', vCount, false),
          TEXCOORD_0: addAccessor(b.uv, 5126, 'VEC2', vCount, false),
          JOINTS_0: addAccessor(b.joints, 5123, 'VEC4', vCount, false),
          WEIGHTS_0: addAccessor(b.weights, 5126, 'VEC4', vCount, false),
        },
        indices: addAccessor(b.indices, 5125, 'SCALAR', b.indices.length, true),
        material: matIdx,
        mode: 4,
      }],
    });
    meshNodeIndices.push(nodes.length);
    nodes.push({ name: `${speciesPrefix}_${materialsConfig[matIdx].meshName}`, mesh: meshIdx, skin: 0 });
  });

  // Author unique species-specific clips (combining base timing curves + per-species choreography)
  const pyroNodeNames = pyroGlb.json.nodes.map((n) => n.name);
  const animations = [];
  for (const srcAnim of pyroGlb.json.animations) {
    const suffix = srcAnim.name.replace(/^Pyroclast_/, '');
    const newName = `${speciesPrefix}_${suffix}`;
    const isAttack = suffix.includes('Attack') || suffix.includes('Special');
    const isGait = suffix.includes('Gait');
    const isRoar = suffix.includes('Roar');
    const rotMul = isAttack ? motionProfile.attackRot : isGait ? motionProfile.gaitRot : isRoar ? motionProfile.roarRot : motionProfile.idleRot;
    const speedScale = isGait ? motionProfile.gaitTimeScale : isAttack ? motionProfile.attackTimeScale : 1.0;

    const samplersOut = [], channelsOut = [];
    const seenRotNodes = new Set();

    for (const ch of srcAnim.channels) {
      const srcNodeName = pyroNodeNames[ch.target.node];
      const targetName = srcNodeName === 'Pyroclast_Root' ? rootBoneName : srcNodeName;
      const targetNodeIdx = nodeIndexByName.get(targetName);
      if (targetNodeIdx === undefined) continue;

      const srcSampler = srcAnim.samplers[ch.sampler];
      const rawTimes = readAccessor(pyroGlb, srcSampler.input).map((r) => r[0] * speedScale);
      const duration = Math.max(0.001, rawTimes[rawTimes.length - 1] - rawTimes[0]);
      const vals = readAccessor(pyroGlb, srcSampler.output);
      let outFlat, outType;

      if (ch.target.path === 'rotation') {
        seenRotNodes.add(targetName);
        outType = 'VEC4';
        const rest = [0, 0, 0, 1];
        const base = vals[0];
        outFlat = vals.flatMap((q, frameIdx) => {
          const u = Math.max(0, Math.min(1, (rawTimes[frameIdx] - rawTimes[0]) / duration));
          const rel = slerpQuat(base, q, rotMul);
          let outQ = slerpQuat(rest, rel, motionProfile.poseEnergy);
          const chor = speciesChoreography(speciesId, suffix, targetName, u);
          if (chor) outQ = quatMul(outQ, eulerXYZToQuat(chor[0], chor[1], chor[2]));
          return outQ;
        });
      } else if (ch.target.path === 'translation') {
        outType = 'VEC3';
        const defDef = jointDefs.find((d) => d.name === targetName);
        const base = vals[0];
        const localRest = defDef ? defDef.t : [0, 0, 0];
        const scaleT = targetName === 'Pelvis' ? motionProfile.pelvisAmp : 0.72;
        outFlat = vals.flatMap((v) => [
          localRest[0] + (v[0] - base[0]) * scaleT,
          localRest[1] + (v[1] - base[1]) * scaleT,
          localRest[2] + (v[2] - base[2]) * scaleT,
        ]);
      } else if (ch.target.path === 'scale') {
        outType = 'VEC3';
        outFlat = vals.flat();
      } else continue;

      const sIdx = samplersOut.length;
      samplersOut.push({
        input: addAccessor(rawTimes, 5126, 'SCALAR', rawTimes.length, true),
        output: addAccessor(outFlat, 5126, outType, vals.length, false),
        interpolation: srcSampler.interpolation ?? 'LINEAR',
      });
      channelsOut.push({ sampler: sIdx, target: { node: targetNodeIdx, path: ch.target.path } });
    }

    // Add dedicated choreography-only tracks for species bones not keyed in base clip
    const extraBones = ['Shoulder.L', 'Shoulder.R', 'Spine_Upper', 'Spine_Lower', 'Neck', 'Head', 'Jaw', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04'];
    const clipDur = samplersOut.length ? Math.max(0.45, readAccessor(pyroGlb, pyroGlb.json.animations.find((a) => a.name === srcAnim.name).samplers[0].input).slice(-1)[0][0] * speedScale) : 1.0;
    const sampleTimes = Array.from({ length: 9 }, (_, i) => (i / 8) * clipDur);
    for (const bName of extraBones) {
      if (seenRotNodes.has(bName)) continue;
      const nodeIdx = nodeIndexByName.get(bName);
      if (nodeIdx === undefined) continue;
      const test = speciesChoreography(speciesId, suffix, bName, 0.25);
      if (!test) continue;
      const quats = sampleTimes.flatMap((_t, i) => {
        const ch = speciesChoreography(speciesId, suffix, bName, i / 8) ?? [0, 0, 0];
        return eulerXYZToQuat(ch[0], ch[1], ch[2]);
      });
      const sIdx = samplersOut.length;
      samplersOut.push({
        input: addAccessor(sampleTimes, 5126, 'SCALAR', sampleTimes.length, true),
        output: addAccessor(quats, 5126, 'VEC4', sampleTimes.length, false),
        interpolation: 'LINEAR',
      });
      channelsOut.push({ sampler: sIdx, target: { node: nodeIdx, path: 'rotation' } });
    }

    animations.push({ name: newName, samplers: samplersOut, channels: channelsOut });
  }

  const binBuf = Buffer.concat(chunks);
  const binPad = align4(binBuf.length) - binBuf.length;
  const finalBin = binPad ? Buffer.concat([binBuf, Buffer.alloc(binPad)]) : binBuf;
  const gltf = {
    asset: { version: '2.0', generator: 'KaijuBrawler Stage13 Pipeline' },
    scene: 0,
    scenes: [{ name: `${speciesPrefix}_Scene`, nodes: [jointNodeIndices[0], ...meshNodeIndices] }],
    nodes, skins, meshes, materials, textures, images, samplers, animations, accessors, bufferViews,
    buffers: [{ byteLength: finalBin.length }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  const jsonPad = align4(jsonBuf.length) - jsonBuf.length;
  if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + finalBin.length, 8);
  const jsonHead = Buffer.alloc(8);
  jsonHead.writeUInt32LE(jsonBuf.length, 0); jsonHead.writeUInt32LE(0x4e4f534a, 4);
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(finalBin.length, 0); binHead.writeUInt32LE(0x004e4942, 4);

  const outBuf = Buffer.concat([header, jsonHead, jsonBuf, binHead, finalBin]);
  writeFileSync(outputPath, outBuf);
  console.log(`Built ${outputPath} (${(outBuf.length / 1024).toFixed(1)} KB, ${animations.length} unique clips, ${meshes.length} mesh groups, ${jointDefs.length} bones, autoFlipped=${totalFlipped})`);
}

function createJointDefs(rootBoneName) {
  return [
    { name: rootBoneName, parent: null, t: [0, 0, 0] },
    { name: 'Pelvis', parent: rootBoneName, t: [0, 1.0, 0] },
    { name: 'Spine_Lower', parent: 'Pelvis', t: [0, 0.35, 0] },
    { name: 'Spine_Upper', parent: 'Spine_Lower', t: [0, 0.41, 0] },
    { name: 'Chest', parent: 'Spine_Upper', t: [0, 0.30, 0] },
    { name: 'Neck', parent: 'Chest', t: [0, 0.21, 0.02] },
    { name: 'Head', parent: 'Neck', t: [0, 0.15, 0.12] },
    { name: 'Jaw', parent: 'Head', t: [0, -0.25, 0.31] },
    { name: 'Shoulder.L', parent: 'Chest', t: [-0.78, -0.06, 0.02] },
    { name: 'UpperArm.L', parent: 'Shoulder.L', t: [-0.16, -0.42, 0.06] },
    { name: 'Forearm.L', parent: 'UpperArm.L', t: [-0.04, -0.43, 0.08] },
    { name: 'Hand.L', parent: 'Forearm.L', t: [0, -0.24, 0.13] },
    { name: 'Finger1.L', parent: 'Hand.L', t: [-0.16, -0.12, 0.11] },
    { name: 'Finger2.L', parent: 'Hand.L', t: [0, -0.12, 0.14] },
    { name: 'Finger3.L', parent: 'Hand.L', t: [0.16, -0.12, 0.11] },
    { name: 'Hip.L', parent: 'Pelvis', t: [-0.46, -0.25, -0.01] },
    { name: 'Knee.L', parent: 'Hip.L', t: [0, -0.37, 0.06] },
    { name: 'Ankle.L', parent: 'Knee.L', t: [0, -0.20, 0.29] },
    { name: 'Toe1.L', parent: 'Ankle.L', t: [-0.19, -0.02, 0.23] },
    { name: 'Toe2.L', parent: 'Ankle.L', t: [0, -0.02, 0.23] },
    { name: 'Toe3.L', parent: 'Ankle.L', t: [0.19, -0.02, 0.23] },
    { name: 'Shoulder.R', parent: 'Chest', t: [0.78, -0.06, 0.02] },
    { name: 'UpperArm.R', parent: 'Shoulder.R', t: [0.16, -0.42, 0.06] },
    { name: 'Forearm.R', parent: 'UpperArm.R', t: [0.04, -0.43, 0.08] },
    { name: 'Hand.R', parent: 'Forearm.R', t: [0, -0.24, 0.13] },
    { name: 'Finger1.R', parent: 'Hand.R', t: [-0.16, -0.12, 0.11] },
    { name: 'Finger2.R', parent: 'Hand.R', t: [0, -0.12, 0.14] },
    { name: 'Finger3.R', parent: 'Hand.R', t: [0.16, -0.12, 0.11] },
    { name: 'Hip.R', parent: 'Pelvis', t: [0.46, -0.25, -0.01] },
    { name: 'Knee.R', parent: 'Hip.R', t: [0, -0.37, 0.06] },
    { name: 'Ankle.R', parent: 'Knee.R', t: [0, -0.20, 0.29] },
    { name: 'Toe1.R', parent: 'Ankle.R', t: [-0.19, -0.02, 0.23] },
    { name: 'Toe2.R', parent: 'Ankle.R', t: [0, -0.02, 0.23] },
    { name: 'Toe3.R', parent: 'Ankle.R', t: [0.19, -0.02, 0.23] },
    { name: 'Tail_Base', parent: 'Pelvis', t: [0, 0.03, -0.46] },
    { name: 'Tail_01', parent: 'Tail_Base', t: [0, -0.02, -0.28] },
    { name: 'Tail_02', parent: 'Tail_01', t: [0, -0.08, -0.42] },
    { name: 'Tail_03', parent: 'Tail_02', t: [0.02, -0.08, -0.36] },
    { name: 'Tail_04', parent: 'Tail_03', t: [0.02, -0.07, -0.36] },
    { name: 'Tail_Tip', parent: 'Tail_04', t: [0, -0.03, -0.18] },
  ];
}

// ---------------------------------------------------------------------------
// 1. Mecha-Kong Builder (Refined Stage 13A)
// ---------------------------------------------------------------------------
function buildMechaKongParts([gunmetal, chassis, energy, titanium]) {
  gunmetal.addBox(0, 1.56, 0.04, 1.58, 1.18, 1.06, torsoWeight, [0, 0, 0], 0.16);
  gunmetal.addBox(0, 1.88, -0.04, 1.74, 0.46, 0.88, 'Chest', [0, 0, 0], 0.18);
  chassis.addCylinder(0, 1.02, 0.0, 0.56, 0.62, 0.48, torsoWeight, 12);
  gunmetal.addBox(0, 0.94, 0.02, 1.20, 0.36, 0.88, 'Pelvis', [0, 0, 0], 0.16);
  for (const s of [-1, 1]) {
    titanium.addBox(s * 0.42, 1.66, 0.54, 0.56, 0.46, 0.18, 'Spine_Upper', [0.06, -s * 0.12, 0], 0.18);
    chassis.addBox(s * 0.34, 1.24, 0.49, 0.38, 0.34, 0.14, 'Spine_Lower', [0, 0, 0], 0.12);
    for (const y of [1.18, 1.82]) energy.addEllipsoid(s * 0.64, y, 0.60, 0.06, 0.06, 0.045, 'Spine_Upper', 8, 6);
  }
  chassis.addCylinder(0, 1.58, 0.57, 0.34, 0.38, 0.14, 'Spine_Upper', 16, [Math.PI / 2, 0, 0]);
  energy.addTorus(0, 1.58, 0.63, 0.25, 0.055, 'Spine_Upper', 18, 8, [Math.PI / 2, 0, 0]);
  energy.addCylinder(0, 1.58, 0.62, 0.16, 0.16, 0.08, 'Spine_Upper', 14, [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const y = 1.22 + i * 0.29;
    const bone = i < 2 ? 'Spine_Lower' : i === 2 ? 'Spine_Upper' : 'Chest';
    titanium.addBox(0, y, -0.52, 0.34, 0.22, 0.24, bone, [-0.2, 0, 0], 0.15);
    energy.addBox(0, y, -0.63, 0.16, 0.07, 0.06, bone);
  }
  for (const side of [-1, 1]) {
    const sh = side < 0 ? 'Shoulder.L' : 'Shoulder.R';
    gunmetal.addBox(side * 0.86, 2.02, 0.02, 0.68, 0.52, 0.74, sh, [0, 0, -side * 0.18], 0.2);
    titanium.addBox(side * 0.96, 2.18, 0.06, 0.44, 0.18, 0.56, sh, [0, 0, -side * 0.28], 0.16);
    chassis.addCylinder(side * 0.64, 2.34, -0.18, 0.15, 0.23, 0.72, 'Chest', 10, [0, 0, -side * 0.12]);
    energy.addTorus(side * 0.66, 2.48, -0.18, 0.22, 0.055, 'Chest', 14, 7, [0, 0, -side * 0.12]);
    energy.addTorus(side * 0.68, 2.66, -0.18, 0.17, 0.042, 'Chest', 14, 7, [0, 0, -side * 0.12]);
    titanium.addEllipsoid(side * 0.70, 2.79, -0.18, 0.12, 0.12, 0.12, 'Chest', 10, 8);
    // Ribbed glowing electric-cyan shoulder conduits matching concept art
    energy.addCurvedTube([
      [side * 0.42, 2.18, 0.24],
      [side * 0.68, 2.34, 0.10],
      [side * 0.90, 2.22, -0.06],
    ], 0.085, 0.075, 'Chest', 8);
  }
  gunmetal.addBox(0, 2.38, 0.26, 0.78, 0.66, 0.78, 'Head', [0, 0, 0], 0.18);
  titanium.addBox(0, 2.54, 0.46, 0.82, 0.20, 0.44, 'Head', [0.08, 0, 0], 0.16);
  energy.addBox(0, 2.42, 0.66, 0.62, 0.13, 0.09, 'Head');
  for (const side of [-1, 1]) {
    chassis.addCylinder(side * 0.42, 2.38, 0.24, 0.16, 0.16, 0.14, 'Head', 10, [0, 0, Math.PI / 2]);
    energy.addEllipsoid(side * 0.49, 2.38, 0.24, 0.06, 0.06, 0.06, 'Head', 8, 6);
    titanium.addBox(side * 0.26, 2.74, 0.16, 0.12, 0.26, 0.28, 'Head', [-0.24, 0, -side * 0.2], 0.12);
  }
  chassis.addBox(0, 2.08, 0.56, 0.60, 0.20, 0.36, 'Jaw', [0, 0, 0], 0.12);
  for (let t = -2; t <= 2; t++) titanium.addBox(t * 0.10, 2.18, 0.71, 0.065, 0.09, 0.06, 'Jaw');
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    chassis.addCylinder(side * 0.94, 1.62, 0.08, 0.24, 0.22, 0.54, `UpperArm.${s}`, 10);
    gunmetal.addBox(side * 0.96, 1.60, 0.10, 0.42, 0.46, 0.46, `UpperArm.${s}`, [0, 0, 0], 0.16);
    chassis.addEllipsoid(side * 0.98, 1.33, 0.14, 0.22, 0.18, 0.22, `Forearm.${s}`, 10, 8);
    gunmetal.addBox(side * 1.00, 1.14, 0.22, 0.58, 0.58, 0.56, `Forearm.${s}`, [0.14, 0, 0], 0.18);
    energy.addBox(side * 1.00, 1.16, 0.50, 0.10, 0.42, 0.06, `Forearm.${s}`, [0.14, 0, 0]);
    titanium.addBox(side * 1.04, 1.04, 0.26, 0.16, 0.42, 0.42, `Forearm.${s}`, [0.14, 0, 0], 0.14);
    gunmetal.addBox(side * 0.98, 0.86, 0.30, 0.58, 0.26, 0.44, `Hand.${s}`, [0, 0, 0], 0.14);
    energy.addBox(side * 0.98, 0.86, 0.52, 0.52, 0.13, 0.09, `Hand.${s}`);
    [-0.16, 0, 0.16].forEach((ox, idx) => titanium.addBox(side * 0.98 + ox, 0.72, 0.42, 0.13, 0.26, 0.16, `Finger${idx + 1}.${s}`, [-0.22, 0, 0], 0.12));
  }
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    chassis.addBox(side * 0.46, 0.62, 0.02, 0.46, 0.52, 0.50, `Hip.${s}`, [0, 0, 0], 0.14);
    gunmetal.addBox(side * 0.46, 0.58, 0.08, 0.52, 0.38, 0.48, `Hip.${s}`, [0, 0, 0], 0.18);
    titanium.addEllipsoid(side * 0.46, 0.38, 0.16, 0.24, 0.18, 0.24, `Knee.${s}`, 10, 8);
    gunmetal.addBox(side * 0.46, 0.28, 0.14, 0.50, 0.38, 0.52, `Knee.${s}`, [0, 0, 0], 0.14);
    chassis.addBox(side * 0.46, 0.12, 0.34, 0.58, 0.20, 0.62, `Ankle.${s}`, [0, 0, 0], 0.14);
    energy.addBox(side * 0.46, 0.14, 0.01, 0.30, 0.10, 0.06, `Ankle.${s}`);
    [-0.19, 0, 0.19].forEach((ox, idx) => titanium.addBox(side * 0.46 + ox, 0.08, 0.60, 0.14, 0.14, 0.24, `Toe${idx + 1}.${s}`, [0, 0, 0], 0.1));
  }
  const tailSegs = [
    { bone: 'Tail_Base', pos: [0, 1.01, -0.46], sz: [0.34, 0.26, 0.34] },
    { bone: 'Tail_01', pos: [0, 0.96, -0.74], sz: [0.26, 0.21, 0.34] },
    { bone: 'Tail_02', pos: [0, 0.89, -1.06], sz: [0.20, 0.17, 0.34] },
    { bone: 'Tail_03', pos: [0.02, 0.83, -1.36], sz: [0.15, 0.14, 0.30] },
    { bone: 'Tail_04', pos: [0.03, 0.78, -1.62], sz: [0.11, 0.11, 0.26] },
  ];
  tailSegs.forEach((seg, i) => {
    (i % 2 === 0 ? chassis : gunmetal).addBox(seg.pos[0], seg.pos[1], seg.pos[2], seg.sz[0], seg.sz[1], seg.sz[2], seg.bone, [-0.14, 0, 0], 0.16);
    energy.addBox(seg.pos[0], seg.pos[1] + seg.sz[1] * 0.45, seg.pos[2], seg.sz[0] * 0.4, 0.04, seg.sz[2] * 0.5, seg.bone);
  });
  titanium.addCone(0.03, 0.75, -1.86, 0.10, 0.28, 'Tail_Tip', 6, [-Math.PI / 2, 0, 0]);
}

// ---------------------------------------------------------------------------
// 2. Frost Yeti Builder (Refined Stage 13B — richer layered fur mantle)
// ---------------------------------------------------------------------------
function buildFrostYetiParts([fur, hide, ice, claw]) {
  fur.addEllipsoid(0, 1.54, 0.0, 1.06, 0.84, 0.74, torsoWeight, 18, 12, [0, 0, 0], 0.06, 2.3);
  fur.addEllipsoid(0, 1.98, -0.02, 0.98, 0.48, 0.68, 'Chest', 16, 10, [0, 0, 0], 0.075, 4.1);
  fur.addEllipsoid(0, 0.98, 0.0, 0.74, 0.40, 0.58, 'Pelvis', 14, 9, [0, 0, 0], 0.055, 5.7);
  // Solid internal chest/abdomen slate-grey hide musculature matching concept art
  hide.addBox(0, 1.52, 0.12, 1.18, 0.88, 0.78, torsoWeight, [0, 0, 0], 0.2);
  hide.addEllipsoid(0, 1.62, 0.55, 0.62, 0.46, 0.22, 'Spine_Upper', 14, 9, [0.06, 0, 0], 0.04, 3.1);
  hide.addEllipsoid(0, 1.24, 0.50, 0.46, 0.28, 0.18, 'Spine_Lower', 12, 8);
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const fx = Math.cos(a) * (0.90 + (i % 3) * 0.08);
    const fz = Math.sin(a) * (0.58 + (i % 2) * 0.09);
    const bone = Math.abs(fx) > 0.65 ? (fx < 0 ? 'Shoulder.L' : 'Shoulder.R') : 'Chest';
    fur.addCone(fx, 1.82 + Math.sin(a * 3) * 0.1, fz, 0.22, 0.52, bone, 6, [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35 + Math.PI]);
  }
  for (let i = 0; i < 14; i++) {
    const t = i / 13, x = Math.sin(i * 2.3) * 0.40, y = 1.16 + t * 0.94;
    const bone = y < 1.38 ? 'Spine_Lower' : y < 1.82 ? 'Spine_Upper' : 'Chest';
    fur.addCone(x, y, -0.64 - Math.sin(t * Math.PI) * 0.12, 0.19, 0.48, bone, 6, [-2.2, 0, 0]);
  }
  for (const side of [-1, 1]) {
    const sh = side < 0 ? 'Shoulder.L' : 'Shoulder.R';
    fur.addEllipsoid(side * 0.88, 2.02, 0.04, 0.54, 0.46, 0.50, sh, 14, 10, [0, 0, 0], 0.065, 8 + side);
    ice.addCone(side * 1.12, 2.60, -0.06, 0.21, 1.04, sh, 5, [-0.14, 0, -side * 0.48]);
    ice.addCone(side * 0.82, 2.68, -0.26, 0.16, 0.76, sh, 5, [-0.32, 0, -side * 0.24]);
    ice.addCone(side * 0.96, 2.38, 0.24, 0.12, 0.52, sh, 5, [0.22, 0, -side * 0.38]);
  }
  for (let i = 0; i < 4; i++) {
    const y = 1.28 + i * 0.28;
    const bone = i < 2 ? 'Spine_Lower' : i === 2 ? 'Spine_Upper' : 'Chest';
    ice.addCone(0, y + 0.12, -0.64, 0.14 + i * 0.015, 0.44 + i * 0.05, bone, 5, [-1.9, 0, 0]);
  }
  fur.addEllipsoid(0, 2.40, 0.22, 0.46, 0.40, 0.44, 'Head', 16, 12, [0, 0, 0], 0.06, 13);
  hide.addBox(0, 2.55, 0.50, 0.68, 0.17, 0.34, 'Head', [0.1, 0, 0], 0.18);
  hide.addEllipsoid(0, 2.34, 0.52, 0.34, 0.22, 0.22, 'Head', 12, 8);
  for (const side of [-1, 1]) {
    ice.addEllipsoid(side * 0.19, 2.44, 0.60, 0.075, 0.065, 0.055, 'Head', 10, 8);
    ice.addCone(side * 0.34, 2.74, 0.14, 0.10, 0.52, 'Head', 6, [-0.36, 0, -side * 0.56]);
    ice.addCone(side * 0.48, 2.52, 0.32, 0.08, 0.38, 'Head', 5, [0.18, 0, -side * 0.85]);
    ice.addCone(side * 0.42, 1.72, 0.62, 0.085, 0.28, 'Spine_Upper', 5, [1.15, 0, -side * 0.32]);
    fur.addCone(side * 0.44, 2.28, 0.28, 0.17, 0.40, 'Head', 6, [0.2, 0, -side * 0.9]);
  }
  hide.addBox(0, 2.10, 0.56, 0.58, 0.20, 0.36, 'Jaw', [0, 0, 0], 0.16);
  for (let t = -2; t <= 2; t++) ice.addCone(t * 0.10, 2.21, 0.69, 0.04, 0.14, 'Jaw', 5);
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    fur.addEllipsoid(side * 0.96, 1.62, 0.08, 0.36, 0.44, 0.36, `UpperArm.${s}`, 12, 9, [0, 0, 0], 0.07, 17 + side);
    fur.addEllipsoid(side * 1.00, 1.18, 0.19, 0.40, 0.42, 0.40, `Forearm.${s}`, 12, 9, [0.1, 0, 0], 0.08, 21 + side);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      fur.addCone(side * 1.00 + Math.cos(a) * 0.29, 1.02, 0.20 + Math.sin(a) * 0.29, 0.12, 0.32, `Forearm.${s}`, 5, [Math.sin(a) * 0.3 + Math.PI, 0, -Math.cos(a) * 0.3]);
    }
    ice.addEllipsoid(side * 0.98, 0.86, 0.30, 0.34, 0.20, 0.30, `Hand.${s}`, 10, 8);
    ice.addCone(side * 1.18, 0.92, 0.38, 0.12, 0.46, `Hand.${s}`, 5, [0.85, 0, -side * 0.5]);
    [-0.16, 0, 0.16].forEach((ox, idx) => ice.addCone(side * 0.98 + ox, 0.68, 0.44, 0.07, 0.28, `Finger${idx + 1}.${s}`, 5, [Math.PI * 0.82, 0, 0]));
  }
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    fur.addEllipsoid(side * 0.46, 0.64, 0.0, 0.38, 0.46, 0.38, `Hip.${s}`, 12, 9, [0, 0, 0], 0.06, 29 + side);
    fur.addEllipsoid(side * 0.46, 0.34, 0.12, 0.34, 0.30, 0.34, `Knee.${s}`, 12, 9, [0, 0, 0], 0.07, 31 + side);
    hide.addEllipsoid(side * 0.46, 0.12, 0.32, 0.33, 0.15, 0.38, `Ankle.${s}`, 12, 8);
    [-0.19, 0, 0.19].forEach((ox, idx) => claw.addCone(side * 0.46 + ox, 0.10, 0.64, 0.07, 0.26, `Toe${idx + 1}.${s}`, 5, [Math.PI * 0.52, 0, 0]));
  }
  [
    { bone: 'Tail_Base', pos: [0, 1.03, -0.46], rx: 0.30, ry: 0.26, rz: 0.32 },
    { bone: 'Tail_01', pos: [0, 0.98, -0.72], rx: 0.24, ry: 0.20, rz: 0.30 },
    { bone: 'Tail_02', pos: [0, 0.90, -1.04], rx: 0.18, ry: 0.15, rz: 0.28 },
    { bone: 'Tail_03', pos: [0.02, 0.83, -1.34], rx: 0.13, ry: 0.12, rz: 0.24 },
    { bone: 'Tail_04', pos: [0.03, 0.78, -1.60], rx: 0.09, ry: 0.09, rz: 0.20 },
  ].forEach((seg, i) => fur.addEllipsoid(seg.pos[0], seg.pos[1], seg.pos[2], seg.rx, seg.ry, seg.rz, seg.bone, 10, 8, [0, 0, 0], 0.07, 40 + i));
  ice.addCone(0.03, 0.75, -1.84, 0.11, 0.32, 'Tail_Tip', 5, [-Math.PI / 2, 0, 0]);
}

// ---------------------------------------------------------------------------
// 3. Bramble Titan Builder (Stage 13C — Grooved Bark, Moss, Coiled Vines, Spores)
// ---------------------------------------------------------------------------
function buildBrambleTitanParts([bark, moss, spore, wood]) {
  // Solid inner trunk core + moss torso shell so chest/back are completely opaque from every angle
  bark.addBox(0, 1.56, -0.02, 1.38, 1.12, 0.98, torsoWeight, [0, 0, 0], 0.2);
  moss.addEllipsoid(0, 1.56, 0.0, 1.02, 0.84, 0.78, torsoWeight, 16, 12, [0, 0, 0], 0.075, 3.2);
  bark.addBox(0, 1.54, 0.48, 1.18, 0.88, 0.36, torsoWeight, [0, 0, 0], 0.18);
  for (const side of [-1, 1]) {
    spore.addEllipsoid(side * 0.34, 1.68, 0.68, 0.09, 0.09, 0.07, 'Spine_Upper', 8, 6);
    spore.addEllipsoid(side * 0.22, 1.50, 0.68, 0.06, 0.06, 0.05, 'Spine_Upper', 8, 6);
  }
  // Vertical bark ridges across chest
  for (let i = 0; i < 7; i++) {
    bark.addCylinder(-0.48 + i * 0.16, 1.54, 0.64, 0.055, 0.095, 0.74, 'Spine_Upper', 6, [0, 0, Math.sin(i * 0.8) * 0.2]);
  }
  bark.addEllipsoid(0, 0.98, 0.0, 0.76, 0.38, 0.62, 'Pelvis', 12, 8, [0, 0, 0], 0.07, 4.4);
  // Shoulder bark slabs, moss canopy & glowing emerald spore pods
  for (const side of [-1, 1]) {
    const sh = side < 0 ? 'Shoulder.L' : 'Shoulder.R';
    bark.addBox(side * 0.82, 2.06, 0.0, 0.70, 0.52, 0.72, sh, [0, 0, -side * 0.16], 0.2);
    moss.addEllipsoid(side * 0.86, 2.26, 0.02, 0.48, 0.22, 0.48, sh, 12, 8, [0, 0, 0], 0.09, 6 + side);
    spore.addEllipsoid(side * 1.04, 2.44, 0.12, 0.24, 0.24, 0.24, sh, 12, 8);
    spore.addEllipsoid(side * 0.76, 2.54, -0.22, 0.17, 0.17, 0.17, sh, 10, 8);
  }
  // Dorsal root spikes
  for (let i = 0; i < 4; i++) {
    const y = 1.24 + i * 0.28;
    const bone = i < 2 ? 'Spine_Lower' : i === 2 ? 'Spine_Upper' : 'Chest';
    wood.addCone(0, y + 0.12, -0.68, 0.16, 0.56, bone, 6, [-1.95, 0, 0]);
  }
  // Head with antler horns & glowing spore eyes
  bark.addBox(0, 2.38, 0.24, 0.78, 0.72, 0.74, 'Head', [0, 0, 0], 0.2);
  moss.addEllipsoid(0, 2.74, 0.16, 0.52, 0.16, 0.44, 'Head', 12, 8, [0, 0, 0], 0.08, 9);
  for (const side of [-1, 1]) {
    spore.addEllipsoid(side * 0.20, 2.42, 0.60, 0.08, 0.07, 0.06, 'Head', 10, 8);
    // Branching antler horn
    wood.addCurvedTube([
      [side * 0.30, 2.68, 0.10],
      [side * 0.52, 3.02, -0.02],
      [side * 0.64, 3.30, -0.20],
    ], 0.11, 0.035, 'Head', 6);
    wood.addCone(side * 0.58, 3.08, 0.14, 0.055, 0.36, 'Head', 5, [0.5, 0, -side * 0.6]);
  }
  bark.addBox(0, 2.08, 0.54, 0.60, 0.20, 0.36, 'Jaw', [0, 0, 0], 0.15);
  for (let t = -2; t <= 2; t++) spore.addCone(t * 0.10, 2.19, 0.67, 0.035, 0.11, 'Jaw', 5);

  // Heavy root-club arms wrapped in coiled mossy vines
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    bark.addCylinder(side * 0.96, 1.60, 0.06, 0.28, 0.32, 0.58, `UpperArm.${s}`, 8);
    bark.addCylinder(side * 1.00, 1.14, 0.18, 0.32, 0.44, 0.64, `Forearm.${s}`, 8, [0.12, 0, 0]);
    const vinePts = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8, a = t * Math.PI * 3;
      vinePts.push([side * 1.00 + Math.cos(a) * 0.42, 1.48 - t * 0.66, 0.16 + Math.sin(a) * 0.42]);
    }
    moss.addCurvedTube(vinePts, 0.055, 0.04, `Forearm.${s}`, 5);
    bark.addEllipsoid(side * 0.98, 0.84, 0.28, 0.36, 0.22, 0.32, `Hand.${s}`, 10, 8);
    spore.addEllipsoid(side * 1.04, 0.92, 0.48, 0.09, 0.09, 0.09, `Hand.${s}`, 8, 6);
    [-0.16, 0, 0.16].forEach((ox, idx) => wood.addCone(side * 0.98 + ox, 0.68, 0.44, 0.075, 0.28, `Finger${idx + 1}.${s}`, 5, [Math.PI * 0.82, 0, 0]));
  }
  // Trunk legs with grounded bark toes
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    bark.addCylinder(side * 0.46, 0.62, 0.0, 0.34, 0.40, 0.54, `Hip.${s}`, 8);
    bark.addCylinder(side * 0.46, 0.30, 0.10, 0.36, 0.46, 0.46, `Knee.${s}`, 8);
    wood.addEllipsoid(side * 0.46, 0.11, 0.30, 0.36, 0.14, 0.40, `Ankle.${s}`, 10, 8);
    [-0.19, 0, 0.19].forEach((ox, idx) => bark.addCone(side * 0.46 + ox, 0.09, 0.62, 0.08, 0.24, `Toe${idx + 1}.${s}`, 5, [Math.PI * 0.52, 0, 0]));
  }
  // Twisted root tail
  bark.addCurvedTube([[0, 1.04, -0.46], [0, 0.98, -0.78], [0, 0.88, -1.12]], 0.26, 0.18, 'Tail_01', 7);
  bark.addCurvedTube([[0, 0.88, -1.12], [0.04, 0.82, -1.46], [0.05, 0.78, -1.78]], 0.18, 0.08, 'Tail_03', 6);
  spore.addEllipsoid(0.05, 0.78, -1.86, 0.14, 0.14, 0.16, 'Tail_Tip', 8, 6);
}

// ---------------------------------------------------------------------------
// 4. Cyber-Drake Builder (Stage 13D — Sleek Titanium + Swept Plasma Wings)
// ---------------------------------------------------------------------------
function buildCyberDrakeParts([titanium, frame, plasma, darkTrim]) {
  titanium.addCylinder(0, 1.56, 0.02, 0.72, 0.48, 1.24, torsoWeight, 8, [0.1, 0, 0]);
  titanium.addBox(0, 1.88, 0.04, 1.12, 0.42, 0.82, 'Chest', [0.12, 0, 0], 0.2);
  frame.addBox(0, 1.02, 0.0, 0.82, 0.34, 0.72, 'Pelvis', [0, 0, 0], 0.14);
  plasma.addBox(0, 1.62, 0.52, 0.24, 0.78, 0.12, 'Spine_Upper', [0.1, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const y = 1.28 + i * 0.28;
    const bone = i < 2 ? 'Spine_Lower' : i === 2 ? 'Spine_Upper' : 'Chest';
    darkTrim.addBox(0, y, -0.56, 0.14, 0.32, 0.34, bone, [-0.55, 0, 0], 0.12);
    plasma.addBox(0, y + 0.08, -0.68, 0.06, 0.18, 0.16, bone, [-0.55, 0, 0]);
  }
  // Swept articulated mecha-wyvern wings (bound to Shoulder.L/R so they flap organically!)
  for (const side of [-1, 1]) {
    const sh = side < 0 ? 'Shoulder.L' : 'Shoulder.R';
    // Wing root spar
    frame.addBox(side * 1.18, 2.34, -0.32, 1.48, 0.14, 0.16, sh, [0.18, -side * 0.22, -side * 0.36], 0.12);
    // Outer swept wing tip spar
    darkTrim.addBox(side * 2.18, 2.74, -0.62, 1.06, 0.10, 0.12, sh, [0.12, -side * 0.34, -side * 0.18], 0.12);
    // Translucent-look emissive plasma wing membranes
    plasma.addBox(side * 1.26, 2.08, -0.36, 1.42, 0.62, 0.06, sh, [0.18, -side * 0.22, -side * 0.36], 0.06);
    plasma.addBox(side * 2.14, 2.48, -0.64, 0.96, 0.46, 0.05, sh, [0.12, -side * 0.34, -side * 0.18], 0.06);
    // Shoulder thruster pods
    frame.addCylinder(side * 0.68, 2.08, -0.22, 0.14, 0.20, 0.48, sh, 8, [0.3, 0, 0]);
    plasma.addCylinder(side * 0.68, 2.02, -0.46, 0.11, 0.11, 0.08, sh, 8, [Math.PI / 2, 0, 0]);
  }
  // Wyvern head with tapered snout, glowing visor & swept head crests
  titanium.addCone(0, 2.40, 0.56, 0.42, 1.08, 'Head', 6, [Math.PI / 2 + 0.08, 0, 0]);
  titanium.addBox(0, 2.46, 0.24, 0.64, 0.46, 0.64, 'Head', [0, 0, 0], 0.18);
  plasma.addBox(0, 2.50, 0.54, 0.48, 0.11, 0.22, 'Head');
  for (const side of [-1, 1]) {
    darkTrim.addBox(side * 0.26, 2.74, 0.06, 0.10, 0.68, 0.22, 'Head', [-0.62, 0, -side * 0.24], 0.1);
    plasma.addBox(side * 0.26, 2.72, -0.02, 0.04, 0.52, 0.08, 'Head', [-0.62, 0, -side * 0.24]);
  }
  frame.addBox(0, 2.14, 0.62, 0.38, 0.14, 0.48, 'Jaw', [0, 0, 0], 0.12);
  plasma.addBox(0, 2.21, 0.68, 0.26, 0.05, 0.28, 'Jaw');
  // Sleek raptor forearms & legs
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    frame.addBox(side * 0.88, 1.62, 0.10, 0.24, 0.44, 0.26, `UpperArm.${s}`, [0.06, 0, 0], 0.12);
    titanium.addBox(side * 0.92, 1.18, 0.20, 0.26, 0.46, 0.28, `Forearm.${s}`, [0.22, 0, 0], 0.14);
    darkTrim.addBox(side * 0.94, 0.86, 0.32, 0.30, 0.20, 0.28, `Hand.${s}`, [0, 0, 0], 0.1);
    [-0.14, 0, 0.14].forEach((ox, idx) => plasma.addCone(side * 0.94 + ox, 0.70, 0.42, 0.048, 0.28, `Finger${idx + 1}.${s}`, 5, [Math.PI * 0.85, 0, 0]));
    frame.addBox(side * 0.44, 0.64, 0.0, 0.28, 0.52, 0.32, `Hip.${s}`, [0, 0, 0], 0.12);
    titanium.addBox(side * 0.44, 0.32, 0.14, 0.26, 0.42, 0.32, `Knee.${s}`, [0, 0, 0], 0.12);
    darkTrim.addBox(side * 0.44, 0.12, 0.34, 0.32, 0.16, 0.48, `Ankle.${s}`, [0, 0, 0], 0.12);
    [-0.16, 0, 0.16].forEach((ox, idx) => plasma.addCone(side * 0.44 + ox, 0.09, 0.60, 0.055, 0.24, `Toe${idx + 1}.${s}`, 5, [Math.PI * 0.5, 0, 0]));
  }
  // Bladed jet tail
  const tailSegs = [
    { bone: 'Tail_Base', pos: [0, 1.02, -0.50], sz: [0.28, 0.24, 0.40] },
    { bone: 'Tail_01', pos: [0, 0.98, -0.82], sz: [0.22, 0.19, 0.40] },
    { bone: 'Tail_02', pos: [0, 0.92, -1.16], sz: [0.16, 0.14, 0.42] },
    { bone: 'Tail_03', pos: [0.02, 0.86, -1.50], sz: [0.12, 0.11, 0.38] },
    { bone: 'Tail_04', pos: [0.03, 0.81, -1.80], sz: [0.08, 0.09, 0.34] },
  ];
  tailSegs.forEach((seg, i) => {
    (i % 2 === 0 ? titanium : frame).addBox(seg.pos[0], seg.pos[1], seg.pos[2], seg.sz[0], seg.sz[1], seg.sz[2], seg.bone, [-0.1, 0, 0], 0.14);
    plasma.addBox(seg.pos[0], seg.pos[1] + seg.sz[1] * 0.5, seg.pos[2], 0.05, 0.10, seg.sz[2] * 0.7, seg.bone);
  });
  plasma.addBox(0.03, 0.80, -2.06, 0.56, 0.06, 0.44, 'Tail_Tip');
}

// ---------------------------------------------------------------------------
// 5. Abyss Kraken Builder (Stage 13E — Chitinous Armor, Tentacles, Bioluminescence)
// ---------------------------------------------------------------------------
function buildAbyssKrakenParts([chitin, bioViolet, bioCyan, darkTrim, amberEye]) {
  chitin.addCylinder(0, 1.56, 0.0, 0.92, 0.62, 1.32, torsoWeight, 10);
  chitin.addEllipsoid(0, 1.98, -0.02, 0.88, 0.42, 0.68, 'Chest', 14, 10, [0, 0, 0], 0.05, 7.1);
  chitin.addEllipsoid(0, 0.98, 0.0, 0.68, 0.38, 0.58, 'Pelvis', 12, 8);
  bioCyan.addEllipsoid(0, 1.62, 0.62, 0.28, 0.30, 0.18, 'Spine_Upper', 10, 8);
  // Conical cephalopod crown head + glowing amber-orange eyes (matching concept art) + jaw
  chitin.addCone(0, 2.74, 0.12, 0.58, 1.18, 'Head', 9, [-0.12, 0, 0]);
  chitin.addEllipsoid(0, 2.38, 0.22, 0.48, 0.36, 0.46, 'Head', 14, 10);
  for (const side of [-1, 1]) {
    amberEye.addEllipsoid(side * 0.22, 2.40, 0.58, 0.095, 0.07, 0.06, 'Head', 10, 8);
    amberEye.addEllipsoid(side * 0.34, 2.50, 0.50, 0.055, 0.045, 0.04, 'Head', 8, 6);
    // Crown fin crests
    bioCyan.addCurvedTube([
      [side * 0.46, 2.28, -0.20],
      [side * 0.72, 2.52, -0.58],
      [side * 0.54, 2.24, -0.96],
    ], 0.12, 0.03, 'Chest', 6);
  }
  chitin.addBox(0, 2.08, 0.50, 0.56, 0.18, 0.34, 'Jaw', [0, 0, 0], 0.15);
  for (let t = -2; t <= 2; t++) bioCyan.addCone(t * 0.09, 2.18, 0.64, 0.035, 0.11, 'Jaw', 5);
  // Signature 4 curved facial/chest bioluminescent tentacles
  [-0.30, -0.10, 0.10, 0.30].forEach((x, idx) => {
    const side = x < 0 ? -1 : 1;
    const mat = idx % 2 === 0 ? bioViolet : bioCyan;
    mat.addCurvedTube([
      [x, 2.12, 0.54],
      [x + side * 0.14, 1.88, 0.74],
      [x + side * 0.26, 1.56, 0.68],
      [x + side * 0.16, 1.28, 0.80],
    ], 0.08, 0.025, 'Chest', 6);
  });
  // Tentacle whip arms with suction-cup torus rings
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    const mat = side < 0 ? bioCyan : bioViolet;
    const ringMat = side < 0 ? bioViolet : bioCyan;
    chitin.addCylinder(side * 0.94, 1.62, 0.08, 0.24, 0.30, 0.56, `UpperArm.${s}`, 8);
    chitin.addCylinder(side * 0.98, 1.18, 0.18, 0.26, 0.32, 0.58, `Forearm.${s}`, 8, [0.14, 0, 0]);
    mat.addCurvedTube([
      [side * 0.98, 0.98, 0.24],
      [side * 1.04, 0.78, 0.42],
      [side * 0.94, 0.62, 0.64],
    ], 0.18, 0.06, `Hand.${s}`, 7);
    for (let i = 0; i < 4; i++) {
      ringMat.addTorus(side * 0.98, 1.04 - i * 0.12, 0.44 + i * 0.04, 0.07, 0.024, `Forearm.${s}`, 8, 5, [Math.PI / 2, 0, 0]);
    }
    [-0.14, 0, 0.14].forEach((ox, idx) => mat.addCone(side * 0.98 + ox, 0.68, 0.48, 0.055, 0.30, `Finger${idx + 1}.${s}`, 5, [Math.PI * 0.80, 0, 0]));
  }
  // Chitinous abyssal legs
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    chitin.addCylinder(side * 0.46, 0.64, 0.0, 0.30, 0.36, 0.52, `Hip.${s}`, 8);
    darkTrim.addCylinder(side * 0.46, 0.32, 0.10, 0.32, 0.38, 0.44, `Knee.${s}`, 8);
    chitin.addEllipsoid(side * 0.46, 0.12, 0.30, 0.32, 0.14, 0.38, `Ankle.${s}`, 10, 8);
    [-0.18, 0, 0.18].forEach((ox, idx) => bioCyan.addCone(side * 0.46 + ox, 0.09, 0.60, 0.06, 0.24, `Toe${idx + 1}.${s}`, 5, [Math.PI * 0.52, 0, 0]));
  }
  // Twin bifurcated bioluminescent tail tendrils
  bioViolet.addCurvedTube([[0, 1.04, -0.46], [-0.22, 1.00, -0.84], [-0.42, 0.92, -1.26], [-0.28, 0.82, -1.72]], 0.22, 0.05, 'Tail_02', 6);
  bioCyan.addCurvedTube([[0, 1.04, -0.46], [0.22, 1.00, -0.84], [0.42, 0.92, -1.26], [0.28, 0.82, -1.72]], 0.22, 0.05, 'Tail_02', 6);
  bioViolet.addCone(-0.26, 0.80, -1.84, 0.08, 0.26, 'Tail_Tip', 5, [-Math.PI / 2, 0, 0]);
  bioCyan.addCone(0.26, 0.80, -1.84, 0.08, 0.26, 'Tail_Tip', 5, [-Math.PI / 2, 0, 0]);
}

// ---------------------------------------------------------------------------
// Execute Stage 13 full roster GLB/PBR generation
// ---------------------------------------------------------------------------
const pyroGlb = loadGlb(PYRO_GLB);

const specs = [
  {
    speciesId: 'mecha_kong', prefix: 'MechaKong', armature: 'MechaKong_Armature_13A', root: 'MechaKong_Root',
    texGen: generateMechaKongTextures, buildParts: buildMechaKongParts,
    materials: [
      { name: 'Gunmetal Armor 13A', meshName: 'GunmetalArmor', baseColorTex: 'gunmetal_basecolor', mrTex: 'gunmetal_mr', normalTex: 'gunmetal_normal', emissiveTex: 'gunmetal_emissive', normalScale: 1.05, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.22, 0.86, 1.0] },
      { name: 'Hydraulic Chassis 13A', meshName: 'HydraulicChassis', baseColorTex: 'chassis_basecolor', mrTex: 'chassis_mr', normalTex: 'chassis_normal', normalScale: 0.9, metallicFactor: 1, roughnessFactor: 1 },
      { name: 'Arc Energy Core', meshName: 'ArcEnergy', baseColorFactor: [0.16, 0.78, 1, 1], metallicFactor: 0.1, roughnessFactor: 0.16, emissiveFactor: [0.14, 0.74, 1] },
      { name: 'Titanium Trim', meshName: 'TitaniumTrim', baseColorFactor: [0.7, 0.76, 0.86, 1], metallicFactor: 0.96, roughnessFactor: 0.22 },
    ],
    motion: { attackRot: 0.88, gaitRot: 0.8, roarRot: 0.86, idleRot: 0.76, poseEnergy: 0.95, gaitTimeScale: 0.94, attackTimeScale: 0.94, pelvisAmp: 0.68 },
  },
  {
    speciesId: 'frost_yeti', prefix: 'FrostYeti', armature: 'FrostYeti_Armature_13B', root: 'FrostYeti_Root',
    texGen: generateFrostYetiTextures, buildParts: buildFrostYetiParts,
    materials: [
      { name: 'Snowy Fur PBR 14B', meshName: 'SnowyFur', baseColorTex: 'fur_basecolor', mrTex: 'fur_mr', normalTex: 'fur_normal', normalScale: 1.35, metallicFactor: 1, roughnessFactor: 1 },
      { name: 'Alpine Hide PBR 14B', meshName: 'AlpineHide', baseColorTex: 'hide_basecolor', mrTex: 'hide_mr', normalTex: 'hide_normal', normalScale: 1.15, metallicFactor: 1, roughnessFactor: 1 },
      { name: 'Glacial Crystal PBR 14B', meshName: 'GlacialCrystal', baseColorTex: 'ice_basecolor', mrTex: 'ice_mr', normalTex: 'ice_normal', emissiveTex: 'ice_emissive', normalScale: 1.25, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.22, 0.84, 1.0] },
      { name: 'Frost Claw', meshName: 'FrostClaw', baseColorFactor: [0.14, 0.20, 0.28, 1], metallicFactor: 0.42, roughnessFactor: 0.30 },
    ],
    motion: { attackRot: 0.8, gaitRot: 0.86, roarRot: 0.92, idleRot: 0.74, poseEnergy: 0.92, gaitTimeScale: 1.06, attackTimeScale: 1.04, pelvisAmp: 0.76 },
  },
  {
    speciesId: 'bramble_titan', prefix: 'BrambleTitan', armature: 'BrambleTitan_Armature_13C', root: 'BrambleTitan_Root',
    texGen: generateBrambleTitanTextures, buildParts: buildBrambleTitanParts,
    materials: [
      { name: 'Ancient Bark PBR 14C', meshName: 'AncientBark', baseColorTex: 'bark_basecolor', mrTex: 'bark_mr', normalTex: 'bark_normal', emissiveTex: 'bark_emissive', normalScale: 1.35, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.2, 0.95, 0.56] },
      { name: 'Moss Canopy PBR 14C', meshName: 'MossCanopy', baseColorTex: 'moss_basecolor', mrTex: 'moss_mr', normalTex: 'moss_normal', emissiveTex: 'moss_emissive', normalScale: 1.2, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.22, 0.95, 0.58] },
      { name: 'Emerald Spore Glow', meshName: 'SporeGlow', baseColorFactor: [0.28, 0.98, 0.62, 1], metallicFactor: 0.12, roughnessFactor: 0.18, emissiveFactor: [0.22, 0.98, 0.60] },
      { name: 'Ironwood Trim', meshName: 'IronwoodTrim', baseColorFactor: [0.28, 0.22, 0.15, 1], metallicFactor: 0.08, roughnessFactor: 0.86 },
    ],
    motion: { attackRot: 0.76, gaitRot: 0.78, roarRot: 0.84, idleRot: 0.68, poseEnergy: 0.88, gaitTimeScale: 1.12, attackTimeScale: 1.08, pelvisAmp: 0.64 },
  },
  {
    speciesId: 'cyber_drake', prefix: 'CyberDrake', armature: 'CyberDrake_Armature_13D', root: 'CyberDrake_Root',
    texGen: generateCyberDrakeTextures, buildParts: buildCyberDrakeParts,
    materials: [
      { name: 'Pearl Titanium PBR 14D', meshName: 'PearlTitanium', baseColorTex: 'titanium_basecolor', mrTex: 'titanium_mr', normalTex: 'titanium_normal', emissiveTex: 'titanium_emissive', normalScale: 1.1, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.16, 0.94, 1] },
      { name: 'Carbon Aero Frame', meshName: 'AeroFrame', baseColorFactor: [0.12, 0.15, 0.20, 1], metallicFactor: 0.80, roughnessFactor: 0.40 },
      { name: 'Plasma Wings PBR 14D', meshName: 'PlasmaWings', baseColorTex: 'plasma_basecolor', mrTex: 'plasma_mr', normalTex: 'plasma_normal', emissiveTex: 'plasma_emissive', normalScale: 1.0, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.12, 0.92, 1], doubleSided: true },
      { name: 'Jet Trim', meshName: 'JetTrim', baseColorFactor: [0.16, 0.20, 0.26, 1], metallicFactor: 0.88, roughnessFactor: 0.26 },
    ],
    motion: { attackRot: 0.92, gaitRot: 0.88, roarRot: 0.9, idleRot: 0.78, poseEnergy: 0.96, gaitTimeScale: 0.86, attackTimeScale: 0.88, pelvisAmp: 0.78 },
  },
  {
    speciesId: 'abyss_kraken', prefix: 'AbyssKraken', armature: 'AbyssKraken_Armature_13E', root: 'AbyssKraken_Root',
    texGen: generateAbyssKrakenTextures, buildParts: buildAbyssKrakenParts,
    materials: [
      { name: 'Abyss Chitin PBR 14E', meshName: 'AbyssChitin', baseColorTex: 'chitin_basecolor', mrTex: 'chitin_mr', normalTex: 'chitin_normal', emissiveTex: 'chitin_emissive', normalScale: 1.25, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.68, 0.48, 1.0] },
      { name: 'Biolum Tentacle PBR 14E', meshName: 'BiolumViolet', baseColorTex: 'biolum_basecolor', mrTex: 'biolum_mr', normalTex: 'biolum_normal', emissiveTex: 'biolum_emissive', normalScale: 1.1, metallicFactor: 1, roughnessFactor: 1, emissiveFactor: [0.82, 0.44, 1.0] },
      { name: 'Biolum Cyan Core', meshName: 'BiolumCyan', baseColorFactor: [0.18, 0.82, 1.0, 1], metallicFactor: 0.22, roughnessFactor: 0.16, emissiveFactor: [0.08, 0.78, 1.0] },
      { name: 'Deep Carapace', meshName: 'DeepCarapace', baseColorFactor: [0.12, 0.10, 0.26, 1], metallicFactor: 0.62, roughnessFactor: 0.30 },
      { name: 'Amber Eyes Glow', meshName: 'AmberEyes', baseColorFactor: [1.0, 0.68, 0.14, 1], metallicFactor: 0.1, roughnessFactor: 0.12, emissiveFactor: [1.0, 0.56, 0.08] },
    ],
    motion: { attackRot: 0.86, gaitRot: 0.84, roarRot: 0.88, idleRot: 0.82, poseEnergy: 0.92, gaitTimeScale: 0.96, attackTimeScale: 0.96, pelvisAmp: 0.74 },
  },
];

for (const spec of specs) {
  // The shipped Mecha-Kong is modelled in Blender; regenerating it here would overwrite it.
  if (spec.speciesId === 'mecha_kong') continue;
  const outDir = resolve(ROOT, `public/assets/kaiju/${spec.speciesId}`);
  const texBufs = spec.texGen(resolve(outDir, 'textures'));
  buildSpeciesGlb({
    speciesId: spec.speciesId,
    speciesPrefix: spec.prefix,
    armatureName: spec.armature,
    rootBoneName: spec.root,
    outputPath: resolve(outDir, `${spec.speciesId}_runtime.glb`),
    pyroGlb,
    jointDefs: createJointDefs(spec.root),
    materialsConfig: spec.materials,
    textureBuffers: texBufs,
    buildParts: spec.buildParts,
    motionProfile: spec.motion,
  });
}
