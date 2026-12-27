import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { deflateSync } from 'node:zlib';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const PYRO_GLB = resolve(ROOT, 'public/assets/kaiju/pyroclast/pyroclast_stage11f_11i4_flexible.glb');

// ---------------------------------------------------------------------------
// Minimal deterministic PNG encoder (RGB / RGBA) using Node zlib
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
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 6 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------------------
// Deterministic noise helpers for procedural PBR maps
// ---------------------------------------------------------------------------
function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 2147483647);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, y, period, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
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
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += smoothNoise(u * p, v * p, p, seed + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

function clampByte(x) {
  return Math.max(0, Math.min(255, Math.round(x)));
}

function heightToNormalRGBA(heights, size, strength) {
  const out = Buffer.alloc(size * size * 4);
  const at = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const nx = -dx;
      const ny = -dy;
      const nz = 1.0;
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
    out[i * 4] = b;
    out[i * 4 + 1] = b;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
  return out;
}

function packMetallicRoughness(roughVals, metalVals, size) {
  const out = Buffer.alloc(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    out[i * 4] = 255; // R (unused / AO neutral)
    out[i * 4 + 1] = clampByte(roughVals[i] * 255); // G = roughness
    out[i * 4 + 2] = clampByte(metalVals[i] * 255); // B = metalness
    out[i * 4 + 3] = 255;
  }
  return out;
}

// ---------------------------------------------------------------------------
// PBR texture sets for Mecha-Kong & Frost Yeti (256x256 crisp tileable maps)
// ---------------------------------------------------------------------------
function generateMechaKongTextures(texDir) {
  mkdirSync(texDir, { recursive: true });
  const size = 256;

  // 1) Brushed Gunmetal Armor with riveted panel seams & subtle cyan energy seams
  const armorAlbedo = Buffer.alloc(size * size * 4);
  const armorEmissive = Buffer.alloc(size * size * 4);
  const armorHeight = new Float32Array(size * size);
  const armorRough = new Float32Array(size * size);
  const armorMetal = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const brush = fbm(u * 1.0, v * 8.0, 12, 3, 11) * 0.55 + 0.45 * smoothNoise(u * 24, v * 2, 24, 3);
      const grime = fbm(u, v, 8, 4, 29);

      // Panel grid seams (4x4 beveled plates)
      const pu = (u * 4) % 1;
      const pv = (v * 4) % 1;
      const edgeDist = Math.min(pu, 1 - pu, pv, 1 - pv);
      const seam = edgeDist < 0.032 ? 1.0 : 0.0;
      const bevel = edgeDist < 0.07 ? (0.07 - edgeDist) / 0.07 : 0.0;

      // Rivets near panel corners
      const rx = Math.min(Math.abs(pu - 0.11), Math.abs(pu - 0.89));
      const ry = Math.min(Math.abs(pv - 0.11), Math.abs(pv - 0.89));
      const rivetDist = Math.hypot(rx, ry);
      const rivet = rivetDist < 0.028 ? (1 - rivetDist / 0.028) : 0;

      // Micro-scratches
      const scratchMask = smoothNoise(u * 30 + v * 6, v * 12, 30, 53);
      const scratch = scratchMask > 0.84 ? (scratchMask - 0.84) / 0.16 : 0;

      // Subtle glowing conduit line inside select horizontal seams
      const isConduit = Math.abs(pv - 0.0) < 0.015 || Math.abs(pv - 1.0) < 0.015;
      const pulseSeg = Math.sin(u * Math.PI * 8) > 0.35 && Math.floor(v * 4) % 2 === 0;
      const glow = isConduit && pulseSeg ? 1.0 : 0.0;

      const idx = y * size + x;
      const h = 0.55 + brush * 0.18 - seam * 0.48 - bevel * 0.1 + rivet * 0.36 + scratch * 0.08;
      armorHeight[idx] = h;
      const rough = Math.max(0.14, Math.min(0.68, 0.24 + grime * 0.18 + seam * 0.32 - scratch * 0.14 - rivet * 0.08));
      const metal = Math.max(0.35, Math.min(0.98, 0.90 - grime * 0.14 - seam * 0.36 + scratch * 0.10));
      armorRough[idx] = rough;
      armorMetal[idx] = metal;

      const baseTone = 96 + brush * 34 + scratch * 38 + rivet * 28 - grime * 22 - seam * 54;
      armorAlbedo[idx * 4] = clampByte(baseTone * 0.92);
      armorAlbedo[idx * 4 + 1] = clampByte(baseTone * 1.01);
      armorAlbedo[idx * 4 + 2] = clampByte(baseTone * 1.15);
      armorAlbedo[idx * 4 + 3] = 255;

      armorEmissive[idx * 4] = clampByte(glow * 36);
      armorEmissive[idx * 4 + 1] = clampByte(glow * 210);
      armorEmissive[idx * 4 + 2] = clampByte(glow * 255);
      armorEmissive[idx * 4 + 3] = 255;
    }
  }

  // 2) Dark Hydraulic Chassis (carbon weave + matte steel)
  const chassisAlbedo = Buffer.alloc(size * size * 4);
  const chassisHeight = new Float32Array(size * size);
  const chassisRough = new Float32Array(size * size);
  const chassisMetal = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const weaveA = Math.sin((u + v) * Math.PI * 32) * 0.5 + 0.5;
      const weaveB = Math.sin((u - v) * Math.PI * 32) * 0.5 + 0.5;
      const checker = (Math.floor(u * 16) + Math.floor(v * 16)) & 1;
      const weave = checker ? weaveA : weaveB;
      const wear = fbm(u, v, 8, 4, 71);
      const idx = y * size + x;
      chassisHeight[idx] = 0.4 + weave * 0.25 + wear * 0.15;
      chassisRough[idx] = Math.max(0.35, Math.min(0.82, 0.56 - weave * 0.12 + wear * 0.18));
      chassisMetal[idx] = Math.max(0.35, Math.min(0.82, 0.62 + weave * 0.10 - wear * 0.12));

      const tone = 30 + weave * 18 + wear * 14;
      chassisAlbedo[idx * 4] = clampByte(tone * 0.92);
      chassisAlbedo[idx * 4 + 1] = clampByte(tone * 1.0);
      chassisAlbedo[idx * 4 + 2] = clampByte(tone * 1.18);
      chassisAlbedo[idx * 4 + 3] = 255;
    }
  }

  const files = {
    gunmetal_basecolor: encodePngRGBA(size, size, armorAlbedo),
    gunmetal_normal: encodePngRGBA(size, size, heightToNormalRGBA(armorHeight, size, 4.5)),
    gunmetal_roughness: encodePngRGBA(size, size, grayToRGBA(armorRough, size)),
    gunmetal_mr: encodePngRGBA(size, size, packMetallicRoughness(armorRough, armorMetal, size)),
    gunmetal_emissive: encodePngRGBA(size, size, armorEmissive),
    chassis_basecolor: encodePngRGBA(size, size, chassisAlbedo),
    chassis_normal: encodePngRGBA(size, size, heightToNormalRGBA(chassisHeight, size, 3.8)),
    chassis_roughness: encodePngRGBA(size, size, grayToRGBA(chassisRough, size)),
    chassis_mr: encodePngRGBA(size, size, packMetallicRoughness(chassisRough, chassisMetal, size)),
  };

  for (const [k, buf] of Object.entries(files)) {
    if (k.endsWith('_mr')) continue;
    writeFileSync(resolve(texDir, `${k}.png`), buf);
  }
  return files;
}

function generateFrostYetiTextures(texDir) {
  mkdirSync(texDir, { recursive: true });
  const size = 256;

  // 1) Layered snowy fur with directional hair strands & alpine blue ambient shadows
  const furAlbedo = Buffer.alloc(size * size * 4);
  const furHeight = new Float32Array(size * size);
  const furRough = new Float32Array(size * size);
  const furMetal = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const wave = Math.sin(v * Math.PI * 6 + fbm(u, v, 4, 2, 7) * 2.2) * 0.035;
      const strand = fbm((u + wave) * 2.6, v * 0.5, 24, 4, 19);
      const fine = smoothNoise((u + wave) * 96, v * 16, 96, 41);
      const clump = fbm(u, v, 6, 3, 61);
      const frostTip = Math.max(0, (strand * 0.6 + fine * 0.4 - 0.52) * 2.1);

      const idx = y * size + x;
      const h = clump * 0.35 + strand * 0.45 + fine * 0.2;
      furHeight[idx] = h;
      furRough[idx] = Math.max(0.68, Math.min(0.98, 0.94 - frostTip * 0.22));
      furMetal[idx] = Math.max(0.0, Math.min(0.08, 0.02 + frostTip * 0.04));

      // Blend from cool alpine blue-grey underfur to bright crisp snow tips
      const depth = Math.max(0, Math.min(1, 0.32 + h * 0.72 + frostTip * 0.16));
      furAlbedo[idx * 4] = clampByte(152 + depth * 96);
      furAlbedo[idx * 4 + 1] = clampByte(178 + depth * 74);
      furAlbedo[idx * 4 + 2] = clampByte(214 + depth * 41);
      furAlbedo[idx * 4 + 3] = 255;
    }
  }

  // 2) Glacial Ice Crystal with sharp faceted striations and glowing frost core
  const iceAlbedo = Buffer.alloc(size * size * 4);
  const iceEmissive = Buffer.alloc(size * size * 4);
  const iceHeight = new Float32Array(size * size);
  const iceRough = new Float32Array(size * size);
  const iceMetal = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const facet = Math.abs(fbm(u, v, 8, 4, 83) * 2 - 1);
      const vein = Math.pow(Math.max(0, 1 - Math.abs(smoothNoise(u * 12, v * 12, 12, 97) - 0.5) * 9.0), 2);
      const spark = smoothNoise(u * 32, v * 32, 32, 109) > 0.88 ? 1.0 : 0.0;

      const idx = y * size + x;
      iceHeight[idx] = facet * 0.65 + vein * 0.35;
      iceRough[idx] = Math.max(0.06, Math.min(0.42, 0.12 + facet * 0.18 + vein * 0.08 - spark * 0.08));
      iceMetal[idx] = Math.max(0.18, Math.min(0.55, 0.32 + spark * 0.2));

      iceAlbedo[idx * 4] = clampByte(78 + facet * 90 + vein * 80 + spark * 35);
      iceAlbedo[idx * 4 + 1] = clampByte(192 + facet * 44 + vein * 40);
      iceAlbedo[idx * 4 + 2] = clampByte(242 + facet * 13);
      iceAlbedo[idx * 4 + 3] = 255;

      const glow = 0.28 + vein * 0.55 + spark * 0.4;
      iceEmissive[idx * 4] = clampByte(Math.min(255, glow * 45));
      iceEmissive[idx * 4 + 1] = clampByte(Math.min(255, glow * 195));
      iceEmissive[idx * 4 + 2] = clampByte(Math.min(255, glow * 255));
      iceEmissive[idx * 4 + 3] = 255;
    }
  }

  const files = {
    fur_basecolor: encodePngRGBA(size, size, furAlbedo),
    fur_normal: encodePngRGBA(size, size, heightToNormalRGBA(furHeight, size, 5.2)),
    fur_roughness: encodePngRGBA(size, size, grayToRGBA(furRough, size)),
    fur_mr: encodePngRGBA(size, size, packMetallicRoughness(furRough, furMetal, size)),
    ice_basecolor: encodePngRGBA(size, size, iceAlbedo),
    ice_normal: encodePngRGBA(size, size, heightToNormalRGBA(iceHeight, size, 5.8)),
    ice_roughness: encodePngRGBA(size, size, grayToRGBA(iceRough, size)),
    ice_mr: encodePngRGBA(size, size, packMetallicRoughness(iceRough, iceMetal, size)),
    ice_emissive: encodePngRGBA(size, size, iceEmissive),
  };

  for (const [k, buf] of Object.entries(files)) {
    if (k.endsWith('_mr')) continue;
    writeFileSync(resolve(texDir, `${k}.png`), buf);
  }
  return files;
}

// ---------------------------------------------------------------------------
// Load Pyroclast 11F GLB purely to clone its validated 40-bone skeleton & clips
// ---------------------------------------------------------------------------
function loadGlb(path) {
  const source = readFileSync(path);
  let offset = 12;
  let json = null;
  let binary = null;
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
    for (let c = 0; c < compCount; c++) {
      row.push(glb.binary.readFloatLE(start + i * stride + c * 4));
    }
    rows.push(row);
  }
  return rows;
}

function normalizeQuat(q) {
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

function slerpQuat(a, b, t) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3];
  let dot = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (dot < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; dot = -dot; }
  if (dot > 0.9995) {
    return normalizeQuat([
      a[0] + (bx - a[0]) * t,
      a[1] + (by - a[1]) * t,
      a[2] + (bz - a[2]) * t,
      a[3] + (bw - a[3]) * t,
    ]);
  }
  const theta = Math.acos(Math.max(-1, Math.min(1, dot)));
  const s = Math.sin(theta);
  const wa = Math.sin((1 - t) * theta) / s;
  const wb = Math.sin(t * theta) / s;
  return normalizeQuat([
    a[0] * wa + bx * wb,
    a[1] * wa + by * wb,
    a[2] * wa + bz * wb,
    a[3] * wa + bw * wb,
  ]);
}

// ---------------------------------------------------------------------------
// Geometry primitives (indexed triangles with position, normal, uv, skinning)
// ---------------------------------------------------------------------------
class SkinnedMeshBuilder {
  constructor(jointIndexByName) {
    this.jointIndexByName = jointIndexByName;
    this.pos = [];
    this.norm = [];
    this.uv = [];
    this.joints = [];
    this.weights = [];
    this.indices = [];
  }

  _addVert(px, py, pz, nx, ny, nz, u, v, jWeights) {
    const nl = Math.hypot(nx, ny, nz) || 1;
    this.pos.push(px, py, pz);
    this.norm.push(nx / nl, ny / nl, nz / nl);
    this.uv.push(u, v);

    // Normalize up to 4 bone influences
    const entries = jWeights
      .map(([name, w]) => [this.jointIndexByName.get(name) ?? 0, Math.max(0, w)])
      .filter(([, w]) => w > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);
    if (!entries.length) entries.push([0, 1]);
    const total = entries.reduce((s, [, w]) => s + w, 0) || 1;
    const jArr = [0, 0, 0, 0];
    const wArr = [0, 0, 0, 0];
    for (let i = 0; i < entries.length; i++) {
      jArr[i] = entries[i][0];
      wArr[i] = entries[i][1] / total;
    }
    this.joints.push(...jArr);
    this.weights.push(...wArr);
  }

  _transformPoint(x, y, z, rx, ry, rz, tx, ty, tz) {
    // XYZ Euler rotation
    const cx = Math.cos(rx), sx = Math.sin(rx);
    const cy = Math.cos(ry), sy = Math.sin(ry);
    const cz = Math.cos(rz), sz = Math.sin(rz);
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    return [x3 + tx, y3 + ty, z2 + tz];
  }

  _transformNormal(nx, ny, nz, rx, ry, rz) {
    return this._transformPoint(nx, ny, nz, rx, ry, rz, 0, 0, 0);
  }

  _weightFn(boneOrFn) {
    return typeof boneOrFn === 'function' ? boneOrFn : () => [[boneOrFn, 1]];
  }

  addBox(cx, cy, cz, sx, sy, sz, boneOrFn, rot = [0, 0, 0], bevel = 0.08) {
    const [rx, ry, rz] = rot;
    const wf = this._weightFn(boneOrFn);
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    // Build a slightly chamfered box by subdividing each face 1x1 into a smooth face + normal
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
      const segs = 2;
      for (let iy = 0; iy <= segs; iy++) {
        const tv = iy / segs;
        const sv = tv * 2 - 1;
        for (let ix = 0; ix <= segs; ix++) {
          const tu = ix / segs;
          const su = tu * 2 - 1;
          let lx = f.o[0] + f.u[0] * su + f.v[0] * sv;
          let ly = f.o[1] + f.u[1] * su + f.v[1] * sv;
          let lz = f.o[2] + f.u[2] * su + f.v[2] * sv;
          if (bevel > 0) {
            const edgeFactor = Math.max(Math.abs(su), Math.abs(sv));
            if (edgeFactor > 0.99) {
              lx *= 1 - bevel * 0.12;
              ly *= 1 - bevel * 0.12;
              lz *= 1 - bevel * 0.12;
            }
          }
          const [wx, wy, wz] = this._transformPoint(lx, ly, lz, rx, ry, rz, cx, cy, cz);
          const [wnx, wny, wnz] = this._transformNormal(f.n[0], f.n[1], f.n[2], rx, ry, rz);
          this._addVert(wx, wy, wz, wnx, wny, wnz, tu, tv, wf(wx, wy, wz));
        }
      }
      for (let iy = 0; iy < segs; iy++) {
        for (let ix = 0; ix < segs; ix++) {
          const a = base + iy * (segs + 1) + ix;
          const b = a + 1;
          const c = a + segs + 1;
          const d = c + 1;
          this.indices.push(a, b, d, a, d, c);
        }
      }
    }
  }

  addEllipsoid(cx, cy, cz, rxScale, ryScale, rzScale, boneOrFn, segs = 14, rings = 10, rot = [0, 0, 0], displace = 0, seed = 1) {
    const [rx, ry, rz] = rot;
    const wf = this._weightFn(boneOrFn);
    const base = this.pos.length / 3;
    for (let r = 0; r <= rings; r++) {
      const v = r / rings;
      const phi = v * Math.PI;
      const sinP = Math.sin(phi);
      const cosP = Math.cos(phi);
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const theta = u * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        let dx = sinP * cosT;
        let dy = cosP;
        let dz = sinP * sinT;
        let disp = 1;
        if (displace > 0) {
          disp += displace * (
            Math.sin((dx * 5.3 + dy * 4.7 + dz * 6.1) * seed) * 0.5 +
            Math.cos((dx * 10.2 - dy * 7.8 + dz * 8.4) * (seed + 0.4)) * 0.35
          );
        }
        const lx = dx * rxScale * disp;
        const ly = dy * ryScale * disp;
        const lz = dz * rzScale * disp;
        const [wx, wy, wz] = this._transformPoint(lx, ly, lz, rx, ry, rz, cx, cy, cz);
        const [wnx, wny, wnz] = this._transformNormal(dx / Math.max(0.05, rxScale), dy / Math.max(0.05, ryScale), dz / Math.max(0.05, rzScale), rx, ry, rz);
        this._addVert(wx, wy, wz, wnx, wny, wnz, u, v, wf(wx, wy, wz));
      }
    }
    for (let r = 0; r < rings; r++) {
      for (let s = 0; s < segs; s++) {
        const a = base + r * (segs + 1) + s;
        const b = a + 1;
        const c = a + segs + 1;
        const d = c + 1;
        this.indices.push(a, c, b, b, c, d);
      }
    }
  }

  addCylinder(cx, cy, cz, rTop, rBot, height, boneOrFn, segs = 12, rot = [0, 0, 0]) {
    const [rx, ry, rz] = rot;
    const wf = this._weightFn(boneOrFn);
    const half = height * 0.5;
    const base = this.pos.length / 3;
    const slope = (rBot - rTop) / Math.max(0.001, height);
    for (let iy = 0; iy <= 1; iy++) {
      const r = iy === 0 ? rBot : rTop;
      const ly = iy === 0 ? -half : half;
      for (let s = 0; s <= segs; s++) {
        const u = s / segs;
        const theta = u * Math.PI * 2;
        const ct = Math.cos(theta);
        const st = Math.sin(theta);
        const [wx, wy, wz] = this._transformPoint(ct * r, ly, st * r, rx, ry, rz, cx, cy, cz);
        const [wnx, wny, wnz] = this._transformNormal(ct, slope, st, rx, ry, rz);
        this._addVert(wx, wy, wz, wnx, wny, wnz, u, iy, wf(wx, wy, wz));
      }
    }
    for (let s = 0; s < segs; s++) {
      const a = base + s;
      const b = a + 1;
      const c = base + segs + 1 + s;
      const d = c + 1;
      this.indices.push(a, c, b, b, c, d);
    }
    // Caps
    for (const isTop of [false, true]) {
      const r = isTop ? rTop : rBot;
      if (r < 0.001) continue;
      const ly = isTop ? half : -half;
      const ny = isTop ? 1 : -1;
      const centerIdx = this.pos.length / 3;
      const [cwx, cwy, cwz] = this._transformPoint(0, ly, 0, rx, ry, rz, cx, cy, cz);
      const [cnx, cny, cnz] = this._transformNormal(0, ny, 0, rx, ry, rz);
      this._addVert(cwx, cwy, cwz, cnx, cny, cnz, 0.5, 0.5, wf(cwx, cwy, cwz));
      const ringBase = this.pos.length / 3;
      for (let s = 0; s <= segs; s++) {
        const theta = (s / segs) * Math.PI * 2;
        const ct = Math.cos(theta), st = Math.sin(theta);
        const [wx, wy, wz] = this._transformPoint(ct * r, ly, st * r, rx, ry, rz, cx, cy, cz);
        this._addVert(wx, wy, wz, cnx, cny, cnz, ct * 0.5 + 0.5, st * 0.5 + 0.5, wf(wx, wy, wz));
      }
      for (let s = 0; s < segs; s++) {
        if (isTop) this.indices.push(centerIdx, ringBase + s + 1, ringBase + s);
        else this.indices.push(centerIdx, ringBase + s, ringBase + s + 1);
      }
    }
  }

  addCone(cx, cy, cz, radius, height, boneOrFn, segs = 7, rot = [0, 0, 0]) {
    this.addCylinder(cx, cy, cz, 0.008, radius, height, boneOrFn, segs, rot);
  }

  addTorus(cx, cy, cz, majorR, minorR, boneOrFn, segs = 16, tubeSegs = 8, rot = [0, 0, 0]) {
    const [rx, ry, rz] = rot;
    const wf = this._weightFn(boneOrFn);
    const base = this.pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const theta = u * Math.PI * 2;
      const ct = Math.cos(theta), st = Math.sin(theta);
      for (let j = 0; j <= tubeSegs; j++) {
        const v = j / tubeSegs;
        const phi = v * Math.PI * 2;
        const cp = Math.cos(phi), sp = Math.sin(phi);
        const lx = (majorR + minorR * cp) * ct;
        const ly = minorR * sp;
        const lz = (majorR + minorR * cp) * st;
        const nx = cp * ct;
        const ny = sp;
        const nz = cp * st;
        const [wx, wy, wz] = this._transformPoint(lx, ly, lz, rx, ry, rz, cx, cy, cz);
        const [wnx, wny, wnz] = this._transformNormal(nx, ny, nz, rx, ry, rz);
        this._addVert(wx, wy, wz, wnx, wny, wnz, u, v, wf(wx, wy, wz));
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < tubeSegs; j++) {
        const a = base + i * (tubeSegs + 1) + j;
        const b = a + 1;
        const c = a + tubeSegs + 1;
        const d = c + 1;
        this.indices.push(a, c, b, b, c, d);
      }
    }
  }
}

// Smooth vertical blending for torso meshes along Pelvis -> Spine_Lower -> Spine_Upper -> Chest
function torsoWeight(_x, y, _z) {
  if (y <= 1.05) return [['Pelvis', 1]];
  if (y <= 1.35) {
    const t = (y - 1.05) / 0.30;
    return [['Pelvis', 1 - t], ['Spine_Lower', t]];
  }
  if (y <= 1.76) {
    const t = (y - 1.35) / 0.41;
    return [['Spine_Lower', 1 - t], ['Spine_Upper', t]];
  }
  if (y <= 2.08) {
    const t = (y - 1.76) / 0.32;
    return [['Spine_Upper', 1 - t], ['Chest', t]];
  }
  return [['Chest', 1]];
}

// ---------------------------------------------------------------------------
// Generic GLB 2.0 packer with embedded PNG textures, 40-bone skin, and 31 clips
// ---------------------------------------------------------------------------
function buildSpeciesGlb({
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

  function appendBuffer(buf, target) {
    const aligned = align4(byteLen);
    if (aligned > byteLen) {
      chunks.push(Buffer.alloc(aligned - byteLen));
      byteLen = aligned;
    }
    const offset = byteLen;
    chunks.push(buf);
    byteLen += buf.length;
    const view = { buffer: 0, byteOffset: offset, byteLength: buf.length };
    if (target) view.target = target;
    bufferViews.push(view);
    return bufferViews.length - 1;
  }

  function addAccessor(arr, componentType, type, count, minMax = false) {
    let buf;
    if (componentType === 5126) buf = Buffer.from(new Float32Array(arr).buffer);
    else if (componentType === 5125) buf = Buffer.from(new Uint32Array(arr).buffer);
    else if (componentType === 5123) buf = Buffer.from(new Uint16Array(arr).buffer);
    else throw new Error(`Unsupported componentType ${componentType}`);

    const target = type === 'SCALAR' && componentType !== 5126 ? 34963 : (componentType === 5126 && (type === 'VEC3' || type === 'VEC2' || type === 'VEC4') ? 34962 : undefined);
    const viewIdx = appendBuffer(buf, target);
    const acc = { bufferView: viewIdx, componentType, count, type };
    if (minMax && arr.length > 0) {
      const n = type === 'VEC4' ? 4 : type === 'VEC3' ? 3 : type === 'VEC2' ? 2 : 1;
      const min = Array(n).fill(Infinity);
      const max = Array(n).fill(-Infinity);
      for (let i = 0; i < count; i++) {
        for (let c = 0; c < n; c++) {
          const val = arr[i * n + c];
          if (val < min[c]) min[c] = val;
          if (val > max[c]) max[c] = val;
        }
      }
      acc.min = min;
      acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  }

  const bufferViews = [];
  const accessors = [];
  const images = [];
  const samplers = [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
  const textures = [];
  const textureIndexByKey = new Map();

  for (const [key, pngBuf] of Object.entries(textureBuffers)) {
    const bv = appendBuffer(pngBuf);
    const imgIdx = images.length;
    images.push({ bufferView: bv, mimeType: 'image/png', name: `${speciesPrefix}_${key}` });
    const texIdx = textures.length;
    textures.push({ sampler: 0, source: imgIdx, name: `${speciesPrefix}_${key}` });
    textureIndexByKey.set(key, texIdx);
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
    return mat;
  });

  // Build 40 joint nodes and compute rest world positions
  const nodes = [];
  const jointNodeIndices = [];
  const jointIndexByName = new Map();
  const nodeIndexByName = new Map();
  const worldPos = new Map();

  jointDefs.forEach((def, idx) => {
    const nIdx = nodes.length;
    const node = { name: def.name, translation: [...def.t] };
    nodes.push(node);
    jointNodeIndices.push(nIdx);
    jointIndexByName.set(def.name, idx);
    nodeIndexByName.set(def.name, nIdx);
    const parentWorld = def.parent ? worldPos.get(def.parent) : [0, 0, 0];
    worldPos.set(def.name, [
      parentWorld[0] + def.t[0],
      parentWorld[1] + def.t[1],
      parentWorld[2] + def.t[2],
    ]);
  });

  // Attach children on joint hierarchy
  jointDefs.forEach((def) => {
    if (!def.parent) return;
    const pIdx = nodeIndexByName.get(def.parent);
    const cIdx = nodeIndexByName.get(def.name);
    if (!nodes[pIdx].children) nodes[pIdx].children = [];
    nodes[pIdx].children.push(cIdx);
  });

  // Inverse bind matrices (identity rotation, negative world position translation)
  const ibm = [];
  for (const def of jointDefs) {
    const wp = worldPos.get(def.name);
    ibm.push(
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, 0, 1, 0,
      -wp[0], -wp[1], -wp[2], 1,
    );
  }
  const ibmAccessor = addAccessor(ibm, 5126, 'MAT4', jointDefs.length, false);
  const skins = [{
    name: armatureName,
    inverseBindMatrices: ibmAccessor,
    skeleton: jointNodeIndices[0],
    joints: jointNodeIndices,
  }];

  // Build material-grouped skinned meshes
  const builders = materialsConfig.map(() => new SkinnedMeshBuilder(jointIndexByName));
  buildParts(builders);

  const meshes = [];
  const meshNodeIndices = [];
  builders.forEach((b, matIdx) => {
    if (b.indices.length === 0) return;
    const vCount = b.pos.length / 3;
    const posAcc = addAccessor(b.pos, 5126, 'VEC3', vCount, true);
    const normAcc = addAccessor(b.norm, 5126, 'VEC3', vCount, false);
    const uvAcc = addAccessor(b.uv, 5126, 'VEC2', vCount, false);
    const jntAcc = addAccessor(b.joints, 5123, 'VEC4', vCount, false);
    const wgtAcc = addAccessor(b.weights, 5126, 'VEC4', vCount, false);
    const idxAcc = addAccessor(b.indices, 5125, 'SCALAR', b.indices.length, true);
    const meshIdx = meshes.length;
    meshes.push({
      name: `${speciesPrefix}_${materialsConfig[matIdx].meshName}`,
      primitives: [{
        attributes: {
          POSITION: posAcc,
          NORMAL: normAcc,
          TEXCOORD_0: uvAcc,
          JOINTS_0: jntAcc,
          WEIGHTS_0: wgtAcc,
        },
        indices: idxAcc,
        material: matIdx,
        mode: 4,
      }],
    });
    const nodeIdx = nodes.length;
    nodes.push({ name: `${speciesPrefix}_${materialsConfig[matIdx].meshName}`, mesh: meshIdx, skin: 0 });
    meshNodeIndices.push(nodeIdx);
  });

  // Retarget all 31 Pyroclast clips onto the new species' 40-bone skeleton with
  // distinct species personality multipliers.
  const pyroNodeNames = pyroGlb.json.nodes.map((n) => n.name);
  const animations = [];
  for (const srcAnim of pyroGlb.json.animations) {
    const newName = srcAnim.name.replace(/^Pyroclast_/, `${speciesPrefix}_`);
    const isAttack = srcAnim.name.includes('Attack') || srcAnim.name.includes('Special');
    const isGait = srcAnim.name.includes('Gait');
    const isRoar = srcAnim.name.includes('Roar');
    const rotMul = isAttack ? motionProfile.attackRot : isGait ? motionProfile.gaitRot : isRoar ? motionProfile.roarRot : motionProfile.idleRot;
    const speedScale = isGait ? motionProfile.gaitTimeScale : isAttack ? motionProfile.attackTimeScale : 1.0;

    const samplersOut = [];
    const channelsOut = [];
    const samplerCache = new Map();

    for (const ch of srcAnim.channels) {
      const srcNodeName = pyroNodeNames[ch.target.node];
      const targetName = srcNodeName === 'Pyroclast_Root' ? rootBoneName : srcNodeName;
      const targetNodeIdx = nodeIndexByName.get(targetName);
      if (targetNodeIdx === undefined) continue;

      const srcSampler = srcAnim.samplers[ch.sampler];
      const cacheKey = `${srcSampler.input}:${srcSampler.output}:${ch.target.path}:${srcSampler.interpolation}`;
      let samplerIdx = samplerCache.get(cacheKey);
      if (samplerIdx === undefined) {
        const times = readAccessor(pyroGlb, srcSampler.input).map((r) => r[0] * speedScale);
        const vals = readAccessor(pyroGlb, srcSampler.output);
        let outFlat;
        let outType;
        if (ch.target.path === 'rotation') {
          outType = 'VEC4';
          const rest = [0, 0, 0, 1];
          const base = vals[0];
          const blended = vals.map((q) => {
            const rel = slerpQuat(base, q, rotMul);
            // Blend mildly toward identity so stiff/wide silhouettes stay coherent
            return slerpQuat(rest, rel, motionProfile.poseEnergy);
          });
          outFlat = blended.flat();
        } else if (ch.target.path === 'translation') {
          outType = 'VEC3';
          const defPos = worldPos.get(targetName);
          const defDef = jointDefs.find((d) => d.name === targetName);
          const base = vals[0];
          const localRest = defDef ? defDef.t : [0, 0, 0];
          const scaleT = targetName === 'Pelvis' ? motionProfile.pelvisAmp : 0.72;
          outFlat = vals.flatMap((v) => [
            localRest[0] + (v[0] - base[0]) * scaleT,
            localRest[1] + (v[1] - base[1]) * scaleT,
            localRest[2] + (v[2] - base[2]) * scaleT,
          ]);
          void defPos;
        } else if (ch.target.path === 'scale') {
          outType = 'VEC3';
          outFlat = vals.flat();
        } else {
          continue;
        }
        const inAcc = addAccessor(times, 5126, 'SCALAR', times.length, true);
        const outAcc = addAccessor(outFlat, 5126, outType, vals.length, false);
        samplerIdx = samplersOut.length;
        samplersOut.push({
          input: inAcc,
          output: outAcc,
          interpolation: srcSampler.interpolation ?? 'LINEAR',
        });
        samplerCache.set(cacheKey, samplerIdx);
      }

      channelsOut.push({
        sampler: samplerIdx,
        target: { node: targetNodeIdx, path: ch.target.path },
      });
    }

    animations.push({ name: newName, samplers: samplersOut, channels: channelsOut });
  }

  const binBuf = Buffer.concat(chunks);
  const binPad = align4(binBuf.length) - binBuf.length;
  const finalBin = binPad ? Buffer.concat([binBuf, Buffer.alloc(binPad)]) : binBuf;

  const gltf = {
    asset: { version: '2.0', generator: 'KaijuBrawler Stage12 Pipeline' },
    scene: 0,
    scenes: [{ name: `${speciesPrefix}_Scene`, nodes: [jointNodeIndices[0], ...meshNodeIndices] }],
    nodes,
    skins,
    meshes,
    materials,
    textures,
    images,
    samplers,
    animations,
    accessors,
    bufferViews,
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
  jsonHead.writeUInt32LE(jsonBuf.length, 0);
  jsonHead.writeUInt32LE(0x4e4f534a, 4);

  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(finalBin.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4);

  const outBuf = Buffer.concat([header, jsonHead, jsonBuf, binHead, finalBin]);
  writeFileSync(outputPath, outBuf);
  console.log(`Built ${outputPath} (${(outBuf.length / 1024).toFixed(1)} KB, ${animations.length} clips, ${meshes.length} skinned mesh groups, ${jointDefs.length} bones)`);
}

// Shared 40-bone skeleton contract (matches Pyroclast 11C/11F exactly)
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
// 1. Mecha-Kong Builder (Gunmetal Armor + Hydraulic Frame + Arc Energy + Titanium Trim)
// ---------------------------------------------------------------------------
function buildMechaKongParts([gunmetal, chassis, energy, titanium]) {
  // Torso & Pelvis (broad armored gorilla chassis, smooth vertical blending)
  gunmetal.addBox(0, 1.56, 0.04, 1.58, 1.18, 1.06, torsoWeight, [0, 0, 0], 0.14);
  gunmetal.addBox(0, 1.88, -0.04, 1.72, 0.44, 0.86, 'Chest', [0, 0, 0], 0.16);
  chassis.addCylinder(0, 1.02, 0.0, 0.56, 0.62, 0.48, torsoWeight, 12);
  gunmetal.addBox(0, 0.94, 0.02, 1.18, 0.36, 0.88, 'Pelvis', [0, 0, 0], 0.14);
  // Chest armor pectoral plates & dorsal hydraulic spine
  for (const s of [-1, 1]) {
    titanium.addBox(s * 0.42, 1.66, 0.54, 0.56, 0.46, 0.18, 'Spine_Upper', [0.06, -s * 0.12, 0], 0.18);
    chassis.addBox(s * 0.34, 1.24, 0.49, 0.38, 0.34, 0.14, 'Spine_Lower', [0, 0, 0], 0.12);
    // Chest corner energy rivets
    for (const y of [1.18, 1.82]) {
      energy.addEllipsoid(s * 0.64, y, 0.60, 0.06, 0.06, 0.045, 'Spine_Upper', 8, 6);
    }
  }
  // Arc reactor chest core
  chassis.addCylinder(0, 1.58, 0.57, 0.34, 0.38, 0.14, 'Spine_Upper', 16, [Math.PI / 2, 0, 0]);
  energy.addTorus(0, 1.58, 0.63, 0.25, 0.052, 'Spine_Upper', 18, 8, [Math.PI / 2, 0, 0]);
  energy.addCylinder(0, 1.58, 0.62, 0.16, 0.16, 0.08, 'Spine_Upper', 14, [Math.PI / 2, 0, 0]);

  // Dorsal spine pistons & cooling vents
  for (let i = 0; i < 4; i++) {
    const y = 1.22 + i * 0.29;
    const bone = i < 2 ? 'Spine_Lower' : i === 2 ? 'Spine_Upper' : 'Chest';
    titanium.addBox(0, y, -0.52, 0.34, 0.22, 0.24, bone, [-0.2, 0, 0], 0.15);
    energy.addBox(0, y, -0.63, 0.16, 0.07, 0.06, bone);
  }

  // Twin shoulder armor & Tesla pylons with glowing coils
  for (const side of [-1, 1]) {
    const sh = side < 0 ? 'Shoulder.L' : 'Shoulder.R';
    gunmetal.addBox(side * 0.86, 2.02, 0.02, 0.66, 0.52, 0.72, sh, [0, 0, -side * 0.18], 0.2);
    titanium.addBox(side * 0.96, 2.18, 0.06, 0.42, 0.18, 0.54, sh, [0, 0, -side * 0.28], 0.16);
    chassis.addCylinder(side * 0.64, 2.34, -0.18, 0.15, 0.23, 0.72, 'Chest', 10, [0, 0, -side * 0.12]);
    energy.addTorus(side * 0.66, 2.48, -0.18, 0.22, 0.055, 'Chest', 14, 7, [0, 0, -side * 0.12]);
    energy.addTorus(side * 0.68, 2.66, -0.18, 0.17, 0.042, 'Chest', 14, 7, [0, 0, -side * 0.12]);
    titanium.addEllipsoid(side * 0.70, 2.79, -0.18, 0.12, 0.12, 0.12, 'Chest', 10, 8);
  }

  // Armored gorilla head, brow visor & articulated hydraulic jaw
  gunmetal.addBox(0, 2.38, 0.26, 0.78, 0.66, 0.78, 'Head', [0, 0, 0], 0.18);
  titanium.addBox(0, 2.54, 0.46, 0.82, 0.20, 0.44, 'Head', [0.08, 0, 0], 0.16);
  energy.addBox(0, 2.42, 0.66, 0.60, 0.13, 0.09, 'Head');
  for (const side of [-1, 1]) {
    chassis.addCylinder(side * 0.42, 2.38, 0.24, 0.16, 0.16, 0.14, 'Head', 10, [0, 0, Math.PI / 2]);
    energy.addEllipsoid(side * 0.49, 2.38, 0.24, 0.06, 0.06, 0.06, 'Head', 8, 6);
    titanium.addBox(side * 0.26, 2.74, 0.16, 0.12, 0.26, 0.28, 'Head', [-0.24, 0, -side * 0.2], 0.12);
  }
  chassis.addBox(0, 2.08, 0.56, 0.60, 0.20, 0.36, 'Jaw', [0, 0, 0], 0.12);
  for (let t = -2; t <= 2; t++) {
    titanium.addBox(t * 0.10, 2.18, 0.71, 0.065, 0.09, 0.06, 'Jaw');
  }

  // Heavy hydraulic arms, forearms, energizer knuckles & 3 articulated fingers
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    chassis.addCylinder(side * 0.94, 1.62, 0.08, 0.24, 0.22, 0.54, `UpperArm.${s}`, 10);
    gunmetal.addBox(side * 0.96, 1.60, 0.10, 0.42, 0.46, 0.46, `UpperArm.${s}`, [0, 0, 0], 0.16);
    chassis.addEllipsoid(side * 0.98, 1.33, 0.14, 0.22, 0.18, 0.22, `Forearm.${s}`, 10, 8);
    gunmetal.addBox(side * 1.00, 1.14, 0.22, 0.56, 0.58, 0.54, `Forearm.${s}`, [0.14, 0, 0], 0.18);
    titanium.addBox(side * 1.04, 1.04, 0.26, 0.16, 0.42, 0.42, `Forearm.${s}`, [0.14, 0, 0], 0.14);
    gunmetal.addBox(side * 0.98, 0.86, 0.30, 0.58, 0.26, 0.44, `Hand.${s}`, [0, 0, 0], 0.14);
    energy.addBox(side * 0.98, 0.86, 0.52, 0.50, 0.12, 0.09, `Hand.${s}`);
    // Fingers
    const fxOffsets = [-0.16, 0, 0.16];
    fxOffsets.forEach((ox, idx) => {
      const fBone = `Finger${idx + 1}.${s}`;
      titanium.addBox(side * 0.98 + ox, 0.72, 0.42, 0.13, 0.26, 0.16, fBone, [-0.22, 0, 0], 0.12);
    });
  }

  // Heavy mech legs, hydraulic knees & thruster feet
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    chassis.addBox(side * 0.46, 0.62, 0.02, 0.46, 0.52, 0.50, `Hip.${s}`, [0, 0, 0], 0.14);
    gunmetal.addBox(side * 0.46, 0.58, 0.08, 0.52, 0.38, 0.48, `Hip.${s}`, [0, 0, 0], 0.18);
    titanium.addEllipsoid(side * 0.46, 0.38, 0.16, 0.24, 0.18, 0.24, `Knee.${s}`, 10, 8);
    gunmetal.addBox(side * 0.46, 0.28, 0.14, 0.50, 0.38, 0.52, `Knee.${s}`, [0, 0, 0], 0.14);
    chassis.addBox(side * 0.46, 0.12, 0.34, 0.58, 0.20, 0.62, `Ankle.${s}`, [0, 0, 0], 0.14);
    energy.addBox(side * 0.46, 0.14, 0.01, 0.30, 0.10, 0.06, `Ankle.${s}`);
    [-0.19, 0, 0.19].forEach((ox, idx) => {
      titanium.addBox(side * 0.46 + ox, 0.08, 0.60, 0.14, 0.14, 0.24, `Toe${idx + 1}.${s}`, [0, 0, 0], 0.1);
    });
  }

  // Compact articulated stabilizer tail (keeps all Tail_* bones driven cleanly)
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
// 2. Frost Yeti Builder (Snowy PBR Fur + Underfur Tufts + Alpine Hide + Glacial Ice)
// ---------------------------------------------------------------------------
function buildFrostYetiParts([fur, hide, ice, claw]) {
  // Massive hunched snowy torso with smooth skinning
  fur.addEllipsoid(0, 1.54, 0.0, 1.04, 0.82, 0.72, torsoWeight, 18, 12, [0, 0, 0], 0.055, 2.3);
  fur.addEllipsoid(0, 1.98, -0.02, 0.96, 0.46, 0.66, 'Chest', 16, 10, [0, 0, 0], 0.07, 4.1);
  fur.addEllipsoid(0, 0.98, 0.0, 0.72, 0.40, 0.58, 'Pelvis', 14, 9, [0, 0, 0], 0.05, 5.7);

  // Dark alpine hide chest plate & abdomen plates
  hide.addEllipsoid(0, 1.62, 0.54, 0.62, 0.46, 0.22, 'Spine_Upper', 14, 9, [0.06, 0, 0], 0.04, 3.1);
  hide.addEllipsoid(0, 1.24, 0.50, 0.46, 0.28, 0.18, 'Spine_Lower', 12, 8);

  // Layered sculptural PBR fur mantle around shoulders & back (deterministic tufts)
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2;
    const radX = 0.88 + (i % 3) * 0.08;
    const radZ = 0.58 + (i % 2) * 0.08;
    const fx = Math.cos(angle) * radX;
    const fz = Math.sin(angle) * radZ;
    const fy = 1.92 + Math.sin(angle * 3) * 0.10;
    const bone = Math.abs(fx) > 0.65 ? (fx < 0 ? 'Shoulder.L' : 'Shoulder.R') : 'Chest';
    fur.addCone(fx, fy - 0.12, fz, 0.21, 0.48, bone, 6, [Math.sin(angle) * 0.35, 0, -Math.cos(angle) * 0.35 + Math.PI]);
  }
  // Extra layered back fur crest
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const x = Math.sin(i * 2.3) * 0.38;
    const y = 1.18 + t * 0.92;
    const bone = y < 1.38 ? 'Spine_Lower' : y < 1.82 ? 'Spine_Upper' : 'Chest';
    fur.addCone(x, y, -0.62 - Math.sin(t * Math.PI) * 0.12, 0.18, 0.46, bone, 6, [-2.2, 0, 0]);
  }

  // Glacial ice crystal spires on shoulders and spine
  for (const side of [-1, 1]) {
    const sh = side < 0 ? 'Shoulder.L' : 'Shoulder.R';
    fur.addEllipsoid(side * 0.88, 2.02, 0.04, 0.52, 0.44, 0.48, sh, 14, 10, [0, 0, 0], 0.06, 8 + side);
    ice.addCone(side * 1.10, 2.58, -0.06, 0.20, 0.98, sh, 5, [-0.14, 0, -side * 0.48]);
    ice.addCone(side * 0.82, 2.66, -0.26, 0.15, 0.72, sh, 5, [-0.32, 0, -side * 0.24]);
    ice.addCone(side * 0.96, 2.38, 0.24, 0.11, 0.48, sh, 5, [0.22, 0, -side * 0.38]);
  }
  for (let i = 0; i < 4; i++) {
    const y = 1.28 + i * 0.28;
    const bone = i < 2 ? 'Spine_Lower' : i === 2 ? 'Spine_Upper' : 'Chest';
    ice.addCone(0, y + 0.12, -0.62, 0.13 + i * 0.015, 0.42 + i * 0.05, bone, 5, [-1.9, 0, 0]);
  }

  // Head with snowy mane, heavy alpine brow, glowing ice eyes, curved horns & jaw
  fur.addEllipsoid(0, 2.40, 0.22, 0.46, 0.40, 0.44, 'Head', 16, 12, [0, 0, 0], 0.06, 13);
  hide.addBox(0, 2.55, 0.50, 0.68, 0.17, 0.34, 'Head', [0.1, 0, 0], 0.18);
  hide.addEllipsoid(0, 2.34, 0.52, 0.34, 0.22, 0.22, 'Head', 12, 8);
  for (const side of [-1, 1]) {
    ice.addEllipsoid(side * 0.19, 2.44, 0.60, 0.075, 0.065, 0.055, 'Head', 10, 8);
    // Curved frost horns
    ice.addCone(side * 0.34, 2.74, 0.14, 0.10, 0.50, 'Head', 6, [-0.36, 0, -side * 0.56]);
    // Cheek fur tufts
    fur.addCone(side * 0.44, 2.28, 0.28, 0.16, 0.38, 'Head', 6, [0.2, 0, -side * 0.9]);
  }
  hide.addBox(0, 2.10, 0.56, 0.58, 0.20, 0.36, 'Jaw', [0, 0, 0], 0.16);
  for (let t = -2; t <= 2; t++) {
    ice.addCone(t * 0.10, 2.21, 0.69, 0.04, 0.14, 'Jaw', 5);
  }

  // Massive furred arms with jagged ice-crystal gauntlets
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    fur.addEllipsoid(side * 0.96, 1.62, 0.08, 0.34, 0.42, 0.34, `UpperArm.${s}`, 12, 9, [0, 0, 0], 0.07, 17 + side);
    fur.addEllipsoid(side * 1.00, 1.18, 0.19, 0.38, 0.40, 0.38, `Forearm.${s}`, 12, 9, [0.1, 0, 0], 0.08, 21 + side);
    // Forearm fur cuffs
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      fur.addCone(side * 1.00 + Math.cos(a) * 0.28, 1.02, 0.20 + Math.sin(a) * 0.28, 0.12, 0.30, `Forearm.${s}`, 5, [Math.sin(a) * 0.3 + Math.PI, 0, -Math.cos(a) * 0.3]);
    }
    // Ice gauntlet knuckles & shard blades
    ice.addEllipsoid(side * 0.98, 0.86, 0.30, 0.34, 0.20, 0.30, `Hand.${s}`, 10, 8);
    ice.addCone(side * 1.18, 0.92, 0.38, 0.12, 0.44, `Hand.${s}`, 5, [0.85, 0, -side * 0.5]);
    [-0.16, 0, 0.16].forEach((ox, idx) => {
      const fBone = `Finger${idx + 1}.${s}`;
      ice.addCone(side * 0.98 + ox, 0.68, 0.44, 0.07, 0.28, fBone, 5, [Math.PI * 0.82, 0, 0]);
    });
  }

  // Thick furred arctic legs with dark hide feet and obsidian ice claws
  for (const side of [-1, 1]) {
    const s = side < 0 ? 'L' : 'R';
    fur.addEllipsoid(side * 0.46, 0.64, 0.0, 0.36, 0.46, 0.36, `Hip.${s}`, 12, 9, [0, 0, 0], 0.06, 29 + side);
    fur.addEllipsoid(side * 0.46, 0.34, 0.12, 0.32, 0.30, 0.34, `Knee.${s}`, 12, 9, [0, 0, 0], 0.07, 31 + side);
    hide.addEllipsoid(side * 0.46, 0.12, 0.32, 0.33, 0.15, 0.38, `Ankle.${s}`, 12, 8);
    [-0.19, 0, 0.19].forEach((ox, idx) => {
      claw.addCone(side * 0.46 + ox, 0.10, 0.64, 0.07, 0.26, `Toe${idx + 1}.${s}`, 5, [Math.PI * 0.52, 0, 0]);
    });
  }

  // Compact furred yeti tail crest tipped with ice crystal
  const tailSegs = [
    { bone: 'Tail_Base', pos: [0, 1.03, -0.46], rx: 0.30, ry: 0.26, rz: 0.32 },
    { bone: 'Tail_01', pos: [0, 0.98, -0.72], rx: 0.24, ry: 0.20, rz: 0.30 },
    { bone: 'Tail_02', pos: [0, 0.90, -1.04], rx: 0.18, ry: 0.15, rz: 0.28 },
    { bone: 'Tail_03', pos: [0.02, 0.83, -1.34], rx: 0.13, ry: 0.12, rz: 0.24 },
    { bone: 'Tail_04', pos: [0.03, 0.78, -1.60], rx: 0.09, ry: 0.09, rz: 0.20 },
  ];
  tailSegs.forEach((seg, i) => {
    fur.addEllipsoid(seg.pos[0], seg.pos[1], seg.pos[2], seg.rx, seg.ry, seg.rz, seg.bone, 10, 8, [0, 0, 0], 0.07, 40 + i);
  });
  ice.addCone(0.03, 0.75, -1.84, 0.11, 0.32, 'Tail_Tip', 5, [-Math.PI / 2, 0, 0]);
}

// ---------------------------------------------------------------------------
// Execute Stage 12 asset generation
// ---------------------------------------------------------------------------
const pyroGlb = loadGlb(PYRO_GLB);

const mkOutDir = resolve(ROOT, 'public/assets/kaiju/mecha_kong');
const mkTexDir = resolve(mkOutDir, 'textures');
const mkTex = generateMechaKongTextures(mkTexDir);

buildSpeciesGlb({
  speciesPrefix: 'MechaKong',
  armatureName: 'MechaKong_Armature_12A',
  rootBoneName: 'MechaKong_Root',
  outputPath: resolve(mkOutDir, 'mecha_kong_runtime.glb'),
  pyroGlb,
  jointDefs: createJointDefs('MechaKong_Root'),
  textureBuffers: mkTex,
  materialsConfig: [
    {
      name: 'Gunmetal Armor 12A',
      meshName: 'GunmetalArmor',
      baseColorTex: 'gunmetal_basecolor',
      mrTex: 'gunmetal_mr',
      normalTex: 'gunmetal_normal',
      emissiveTex: 'gunmetal_emissive',
      normalScale: 1.0,
      metallicFactor: 1.0,
      roughnessFactor: 1.0,
      emissiveFactor: [0.22, 0.85, 1.0],
    },
    {
      name: 'Hydraulic Chassis 12A',
      meshName: 'HydraulicChassis',
      baseColorTex: 'chassis_basecolor',
      mrTex: 'chassis_mr',
      normalTex: 'chassis_normal',
      normalScale: 0.85,
      metallicFactor: 1.0,
      roughnessFactor: 1.0,
    },
    {
      name: 'Arc Energy Core',
      meshName: 'ArcEnergy',
      baseColorFactor: [0.16, 0.78, 1.0, 1.0],
      metallicFactor: 0.1,
      roughnessFactor: 0.18,
      emissiveFactor: [0.12, 0.72, 1.0],
    },
    {
      name: 'Titanium Trim',
      meshName: 'TitaniumTrim',
      baseColorFactor: [0.68, 0.75, 0.84, 1.0],
      metallicFactor: 0.95,
      roughnessFactor: 0.24,
    },
  ],
  buildParts: buildMechaKongParts,
  motionProfile: {
    attackRot: 0.86,
    gaitRot: 0.78,
    roarRot: 0.84,
    idleRot: 0.74,
    poseEnergy: 0.94,
    gaitTimeScale: 0.94,
    attackTimeScale: 0.95,
    pelvisAmp: 0.68,
  },
});

const fyOutDir = resolve(ROOT, 'public/assets/kaiju/frost_yeti');
const fyTexDir = resolve(fyOutDir, 'textures');
const fyTex = generateFrostYetiTextures(fyTexDir);

buildSpeciesGlb({
  speciesPrefix: 'FrostYeti',
  armatureName: 'FrostYeti_Armature_12B',
  rootBoneName: 'FrostYeti_Root',
  outputPath: resolve(fyOutDir, 'frost_yeti_runtime.glb'),
  pyroGlb,
  jointDefs: createJointDefs('FrostYeti_Root'),
  textureBuffers: fyTex,
  materialsConfig: [
    {
      name: 'Snowy Fur PBR 12B',
      meshName: 'SnowyFur',
      baseColorTex: 'fur_basecolor',
      mrTex: 'fur_mr',
      normalTex: 'fur_normal',
      normalScale: 1.15,
      metallicFactor: 1.0,
      roughnessFactor: 1.0,
    },
    {
      name: 'Alpine Hide 12B',
      meshName: 'AlpineHide',
      baseColorFactor: [0.24, 0.30, 0.39, 1.0],
      metallicFactor: 0.14,
      roughnessFactor: 0.78,
    },
    {
      name: 'Glacial Crystal 12B',
      meshName: 'GlacialCrystal',
      baseColorTex: 'ice_basecolor',
      mrTex: 'ice_mr',
      normalTex: 'ice_normal',
      emissiveTex: 'ice_emissive',
      normalScale: 1.1,
      metallicFactor: 1.0,
      roughnessFactor: 1.0,
      emissiveFactor: [0.22, 0.76, 1.0],
    },
    {
      name: 'Frost Claw',
      meshName: 'FrostClaw',
      baseColorFactor: [0.16, 0.22, 0.30, 1.0],
      metallicFactor: 0.36,
      roughnessFactor: 0.36,
    },
  ],
  buildParts: buildFrostYetiParts,
  motionProfile: {
    attackRot: 0.78,
    gaitRot: 0.84,
    roarRot: 0.90,
    idleRot: 0.72,
    poseEnergy: 0.90,
    gaitTimeScale: 1.06,
    attackTimeScale: 1.04,
    pelvisAmp: 0.76,
  },
});
