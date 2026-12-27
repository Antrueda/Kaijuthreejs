import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const inputPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11d_animated.glb');
const outputPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11e_runtime.glb');
const source = readFileSync(inputPath);
if (source.toString('ascii', 0, 4) !== 'glTF' || source.readUInt32LE(4) !== 2) throw new Error('Input is not GLB 2.0');
let offset = 12;
let json;
let binary;
while (offset < source.length) {
  const length = source.readUInt32LE(offset);
  const type = source.readUInt32LE(offset + 4);
  offset += 8;
  const chunk = source.subarray(offset, offset + length);
  offset += length;
  if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8').trim());
  else if (type === 0x004e4942) binary = Buffer.from(chunk);
}
if (!json || !binary) throw new Error('Missing GLB JSON or BIN chunk');

const nodeByName = new Map(json.nodes.map((node, index) => [node.name, index]));
const jointNames = new Set(json.skins[0].joints.map((index) => json.nodes[index].name));
const addedBinary = [];
let binaryLength = binary.length;
const align4 = (value) => (value + 3) & ~3;
function appendFloats(values, type) {
  const components = type === 'VEC4' ? 4 : type === 'VEC3' ? 3 : 1;
  const flat = values.flat();
  if (flat.length !== values.length * components || !flat.every(Number.isFinite)) throw new Error(`Invalid ${type} accessor data`);
  const aligned = align4(binaryLength);
  if (aligned > binaryLength) addedBinary.push(Buffer.alloc(aligned - binaryLength));
  binaryLength = aligned;
  const data = Buffer.alloc(flat.length * 4);
  flat.forEach((value, index) => data.writeFloatLE(value, index * 4));
  const viewIndex = json.bufferViews.length;
  json.bufferViews.push({ buffer: 0, byteOffset: binaryLength, byteLength: data.length });
  addedBinary.push(data);
  binaryLength += data.length;
  const accessorIndex = json.accessors.length;
  const min = Array.from({ length: components }, (_, i) => Math.min(...values.map((row) => row[i])));
  const max = Array.from({ length: components }, (_, i) => Math.max(...values.map((row) => row[i])));
  json.accessors.push({ bufferView: viewIndex, componentType: 5126, count: values.length, type, min, max });
  return accessorIndex;
}

function readAccessorRows(accessorIndex) {
  const accessor = json.accessors[accessorIndex];
  const view = json.bufferViews[accessor.bufferView];
  const components = accessor.type === 'VEC4' ? 4 : accessor.type === 'VEC3' ? 3 : 1;
  const stride = view.byteStride ?? components * 4;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const source = addedBinary.length ? Buffer.concat([binary, ...addedBinary]) : binary;
  return Array.from({ length: accessor.count }, (_, row) =>
    Array.from({ length: components }, (_, component) => source.readFloatLE(start + row * stride + component * 4))
  );
}

function writeAccessorRows(accessorIndex, rows) {
  const accessor = json.accessors[accessorIndex];
  const view = json.bufferViews[accessor.bufferView];
  const components = accessor.type === 'VEC4' ? 4 : accessor.type === 'VEC3' ? 3 : 1;
  const stride = view.byteStride ?? components * 4;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  rows.forEach((row, rowIndex) => row.forEach((value, component) =>
    binary.writeFloatLE(value, start + rowIndex * stride + component * 4)
  ));
  accessor.min = Array.from({ length: components }, (_, i) => Math.min(...rows.map((row) => row[i])));
  accessor.max = Array.from({ length: components }, (_, i) => Math.max(...rows.map((row) => row[i])));
}

function normalizeQuat(q) {
  const length = Math.hypot(...q) || 1;
  return q.map((value) => value / length);
}

function slerpQuat(a, b, amount) {
  let target = [...b];
  let dot = a.reduce((sum, value, index) => sum + value * target[index], 0);
  if (dot < 0) { target = target.map((value) => -value); dot = -dot; }
  if (dot > 0.9995) return normalizeQuat(a.map((value, index) => value + (target[index] - value) * amount));
  const theta = Math.acos(Math.max(-1, Math.min(1, dot)));
  const sinTheta = Math.sin(theta);
  const wa = Math.sin((1 - amount) * theta) / sinTheta;
  const wb = Math.sin(amount * theta) / sinTheta;
  return normalizeQuat(a.map((value, index) => value * wa + target[index] * wb));
}

function quatInverse(q) { return [-q[0], -q[1], -q[2], q[3]]; }
function quatMultiply(a, b) {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  return normalizeQuat([
    ax * bw + aw * bx + ay * bz - az * by,
    ay * bw + aw * by + az * bx - ax * bz,
    az * bw + aw * bz + ax * by - ay * bx,
    aw * bw - ax * bx - ay * by - az * bz,
  ]);
}

// Stage 11E motion pass: preserve each clip's authored silhouette, but reduce
// extreme joint excursions that made the old modular limbs feel disconnected.
const adjustedAccessors = new Set();
for (const animation of json.animations ?? []) {
  const isAttack = animation.name.includes('Attack');
  const isGait = animation.name.includes('Gait');
  const isRoar = animation.name.includes('Roar');
  const rotationAmount = isAttack ? 0.60 : isGait ? 0.70 : isRoar ? 0.76 : 0.82;
  const translationAmount = isAttack ? 0.72 : 0.82;
  for (const channel of animation.channels) {
    const accessorIndex = animation.samplers[channel.sampler].output;
    if (adjustedAccessors.has(accessorIndex)) continue;
    adjustedAccessors.add(accessorIndex);
    const accessor = json.accessors[accessorIndex];
    const rows = readAccessorRows(accessorIndex);
    if (channel.target.path === 'rotation' && accessor.type === 'VEC4') {
      writeAccessorRows(accessorIndex, rows.map((row) => slerpQuat(rows[0], row, rotationAmount)));
    } else if (channel.target.path === 'translation' && accessor.type === 'VEC3') {
      writeAccessorRows(accessorIndex, rows.map((row) => row.map((value, i) => rows[0][i] + (value - rows[0][i]) * translationAmount)));
    }
  }
}

// Add subtle shoulder and hand follow-through tracks to keep each attack reading
// as one linked kinetic chain (chest -> shoulder -> upper arm -> forearm -> hand).
for (const animation of json.animations ?? []) {
  if (!animation.name.includes('Attack')) continue;
  const boneTracks = new Map();
  for (const channel of animation.channels) {
    const bone = json.nodes[channel.target.node]?.name;
    if (bone && channel.target.path === 'rotation') boneTracks.set(bone, channel);
  }
  const addFollowTrack = (sourceBone, targetBone, influence) => {
    if (!jointNames.has(targetBone) || boneTracks.has(targetBone)) return;
    const sourceChannel = boneTracks.get(sourceBone);
    if (!sourceChannel) return;
    const sampler = animation.samplers[sourceChannel.sampler];
    const sourceRows = readAccessorRows(sampler.output);
    const base = sourceRows[0];
    const inverseBase = quatInverse(base);
    const values = sourceRows.map((row) => {
      const delta = quatMultiply(inverseBase, row);
      return slerpQuat([0, 0, 0, 1], delta, influence);
    });
    const output = appendFloats(values, 'VEC4');
    const samplerIndex = animation.samplers.length;
    animation.samplers.push({ input: sampler.input, output, interpolation: 'LINEAR' });
    const channel = { sampler: samplerIndex, target: { node: nodeByName.get(targetBone), path: 'rotation' } };
    animation.channels.push(channel);
    boneTracks.set(targetBone, channel);
  };
  for (const side of ['L', 'R']) {
    addFollowTrack(`UpperArm.${side}`, `Shoulder.${side}`, 0.16);
    addFollowTrack(`UpperArm.${side}`, `Forearm.${side}`, 0.12);
    addFollowTrack(`Forearm.${side}`, `Hand.${side}`, 0.10);
  }
}
function eulerQuat(x = 0, y = 0, z = 0) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}
const q = (x = 0, y = 0, z = 0) => eulerQuat(x, y, z);
const basePelvis = [0, 1, 0];
const t5 = [0, 0.08, 0.17, 0.26, 0.36];
const tAir = [0, 0.18, 0.36, 0.54, 0.72];
const tLand = [0, 0.08, 0.17, 0.28, 0.40];
const tDodge = [0, 0.055, 0.12, 0.21, 0.30];

function channelMap(times, definitions) {
  return { times, definitions };
}
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return p1.map((value, i) => 0.5 * (
    2 * value + (-p0[i] + p2[i]) * t +
    (2*p0[i] - 5*value + 4*p2[i] - p3[i]) * t2 +
    (-p0[i] + 3*value - 3*p2[i] + p3[i]) * t3
  ));
}
function resampleDefinition(definition, times) {
  const isTranslation = definition.path === 'translation';
  const source = isTranslation ? definition.values : definition.values.map((v) => q(...v));
  if (source.length !== times.length) throw new Error(`${definition.bone}: key count mismatch`);
  const sampleTimes = [];
  for (let i = 0; i < times.length - 1; i++) {
    sampleTimes.push(times[i], (times[i] + times[i+1]) * 0.5);
  }
  sampleTimes.push(times[times.length - 1]);
  const sampleRows = sampleTimes.map((sampleTime) => {
    let segment = times.length - 2;
    for (let i = 0; i < times.length - 1; i++) {
      if (sampleTime <= times[i+1] + 1e-8) { segment = i; break; }
    }
    const span = Math.max(1e-8, times[segment+1] - times[segment]);
    const t = Math.max(0, Math.min(1, (sampleTime - times[segment]) / span));
    if (!isTranslation) return slerpQuat(source[segment], source[segment+1], t);
    const p0 = source[Math.max(0, segment-1)];
    const p1 = source[segment];
    const p2 = source[segment+1];
    const p3 = source[Math.min(source.length-1, segment+2)];
    return catmullRom(p0, p1, p2, p3, t);
  });
  return { sampleTimes, sampleRows };
}
function addAnimation(name, duration, loop, spec) {
  const first = resampleDefinition(spec.definitions[0], spec.times);
  const inputAccessor = appendFloats(first.sampleTimes.map((t) => [t]), 'SCALAR');
  const samplers = [];
  const channels = [];
  for (const definition of spec.definitions) {
    if (!jointNames.has(definition.bone)) throw new Error(`${name}: ${definition.bone} is not a skin joint`);
    const node = nodeByName.get(definition.bone);
    const path = definition.path ?? 'rotation';
    const { sampleRows } = resampleDefinition(definition, spec.times);
    const type = path === 'translation' ? 'VEC3' : 'VEC4';
    const outputAccessor = appendFloats(sampleRows, type);
    const sampler = samplers.length;
    samplers.push({ input: inputAccessor, output: outputAccessor, interpolation: 'LINEAR' });
    channels.push({ sampler, target: { node, path } });
  }
  json.animations.push({ name, samplers, channels, extras: { loop, duration, authoredStage: '11E', intent: 'smoothed connected full-body action with pelvis-to-spine-to-limb compensation' } });
}

// Jump takeoff: compress through hips/knees, load the spine, then extend as one chain.
addAnimation('Pyroclast_Jump_Takeoff', 0.36, false, channelMap(t5, [
  { bone: 'Pelvis', path: 'translation', values: [[0,1,0],[0,0.92,0],[0,0.94,0],[0,1.045,0],[0,1.075,0]] },
  { bone: 'Pelvis', values: [[0,0,0],[0.08,0,0],[0.035,0,0],[-0.04,0,0],[-0.055,0,0]] },
  { bone: 'Hip.L', values: [[0,0,0],[0.22,0,0],[0.16,0,0],[-0.10,0,0],[-0.13,0,0]] },
  { bone: 'Hip.R', values: [[0,0,0],[0.18,0,0],[0.13,0,0],[-0.12,0,0],[-0.14,0,0]] },
  { bone: 'Knee.L', values: [[0,0,0],[0.54,0,0],[0.46,0,0],[0.12,0,0],[0.08,0,0]] },
  { bone: 'Knee.R', values: [[0,0,0],[0.48,0,0],[0.42,0,0],[0.10,0,0],[0.06,0,0]] },
  { bone: 'Ankle.L', values: [[0,0,0],[-0.18,0,0],[-0.16,0,0],[0.08,0,0],[0.10,0,0]] },
  { bone: 'Ankle.R', values: [[0,0,0],[-0.14,0,0],[-0.12,0,0],[0.07,0,0],[0.08,0,0]] },
  { bone: 'Spine_Lower', values: [[0,0,0],[0.10,0,0],[0.07,0,0],[-0.08,0,0],[-0.10,0,0]] },
  { bone: 'Spine_Upper', values: [[0,0,0],[-0.08,0,0],[-0.04,0,0],[0.09,0,0],[0.11,0,0]] },
  { bone: 'Chest', values: [[0,0,0],[-0.06,0,0],[-0.02,0,0],[0.08,0,0],[0.09,0,0]] },
  { bone: 'Neck', values: [[0,0,0],[0.04,0,0],[0.025,0,0],[-0.06,0,0],[-0.075,0,0]] },
  { bone: 'Head', values: [[0,0,0],[0.05,0,0],[0.02,0,0],[-0.08,0,0],[-0.09,0,0]] },
  { bone: 'UpperArm.L', values: [[-0.04,0,0],[-0.16,0,-0.05],[-0.42,0,-0.11],[-0.55,0,-0.08],[-0.48,0,-0.05]] },
  { bone: 'UpperArm.R', values: [[-0.04,0,0],[-0.14,0,0.05],[-0.38,0,0.11],[-0.52,0,0.08],[-0.46,0,0.05]] },
  { bone: 'Forearm.L', values: [[0,0,0],[-0.12,0,0],[-0.28,0,0],[-0.32,0,0],[-0.24,0,0]] },
  { bone: 'Forearm.R', values: [[0,0,0],[-0.10,0,0],[-0.26,0,0],[-0.3,0,0],[-0.22,0,0]] },
  { bone: 'Tail_Base', values: [[0,0,0],[-0.08,0,0],[-0.14,0,0],[0.09,0,0],[0.12,0,0]] },
  { bone: 'Tail_02', values: [[0,0,0],[-0.06,0,0],[-0.11,0,0],[0.06,0,0],[0.08,0,0]] },
]));

// Air loop: tucked legs, spread arms and a soft tail counterbalance; first and last keys close.
addAnimation('Pyroclast_Jump_Air', 0.72, true, channelMap(tAir, [
  { bone: 'Pelvis', path: 'translation', values: [basePelvis,[0,1.018,0],[0,1.028,0],[0,1.018,0],basePelvis] },
  { bone: 'Pelvis', values: [[0,0,0],[0.025,0,0],[0,0,0],[-0.025,0,0],[0,0,0]] },
  { bone: 'Hip.L', values: [[0.14,0,0],[0.18,0,0],[0.14,0,0],[0.10,0,0],[0.14,0,0]] },
  { bone: 'Hip.R', values: [[0.12,0,0],[0.16,0,0],[0.12,0,0],[0.08,0,0],[0.12,0,0]] },
  { bone: 'Knee.L', values: [[0.48,0,0],[0.52,0,0],[0.46,0,0],[0.42,0,0],[0.48,0,0]] },
  { bone: 'Knee.R', values: [[0.44,0,0],[0.48,0,0],[0.42,0,0],[0.38,0,0],[0.44,0,0]] },
  { bone: 'Ankle.L', values: [[-0.12,0,0],[-0.16,0,0],[-0.12,0,0],[-0.08,0,0],[-0.12,0,0]] },
  { bone: 'Ankle.R', values: [[-0.10,0,0],[-0.14,0,0],[-0.10,0,0],[-0.07,0,0],[-0.10,0,0]] },
  { bone: 'Chest', values: [[-0.04,0,0],[-0.055,0,0],[-0.04,0,0],[-0.025,0,0],[-0.04,0,0]] },
  { bone: 'UpperArm.L', values: [[-0.34,0,-0.18],[-0.38,0,-0.20],[-0.34,0,-0.18],[-0.29,0,-0.16],[-0.34,0,-0.18]] },
  { bone: 'UpperArm.R', values: [[-0.34,0,0.18],[-0.38,0,0.20],[-0.34,0,0.18],[-0.29,0,0.16],[-0.34,0,0.18]] },
  { bone: 'Forearm.L', values: [[-0.22,0,0],[-0.24,0,0],[-0.22,0,0],[-0.18,0,0],[-0.22,0,0]] },
  { bone: 'Forearm.R', values: [[-0.22,0,0],[-0.24,0,0],[-0.22,0,0],[-0.18,0,0],[-0.22,0,0]] },
  { bone: 'Tail_Base', values: [[0.12,0,0],[0.14,0,0],[0.12,0,0],[0.10,0,0],[0.12,0,0]] },
  { bone: 'Tail_01', values: [[0.08,0,0],[0.10,0,0],[0.08,0,0],[0.06,0,0],[0.08,0,0]] },
  { bone: 'Tail_03', values: [[0.05,0,0],[0.06,0,0],[0.05,0,0],[0.04,0,0],[0.05,0,0]] },
]));

// Landing: feet prepare first, knees absorb, pelvis settles, chest and arms brace.
addAnimation('Pyroclast_Jump_Land', 0.40, false, channelMap(tLand, [
  { bone: 'Pelvis', path: 'translation', values: [[0,1.06,0],[0,0.88,0],[0,0.91,0],[0,0.98,0],basePelvis] },
  { bone: 'Pelvis', values: [[-0.03,0,0],[0.12,0,0],[0.08,0,0],[0.02,0,0],[0,0,0]] },
  { bone: 'Hip.L', values: [[-0.1,0,0],[0.28,0,0],[0.2,0,0],[0.05,0,0],[0,0,0]] },
  { bone: 'Hip.R', values: [[-0.12,0,0],[0.25,0,0],[0.17,0,0],[0.04,0,0],[0,0,0]] },
  { bone: 'Knee.L', values: [[0.08,0,0],[0.68,0,0],[0.49,0,0],[0.16,0,0],[0,0,0]] },
  { bone: 'Knee.R', values: [[0.06,0,0],[0.62,0,0],[0.44,0,0],[0.12,0,0],[0,0,0]] },
  { bone: 'Ankle.L', values: [[0,0,0],[-0.27,0,0],[-0.18,0,0],[-0.04,0,0],[0,0,0]] },
  { bone: 'Ankle.R', values: [[0,0,0],[-0.24,0,0],[-0.15,0,0],[-0.03,0,0],[0,0,0]] },
  { bone: 'Spine_Lower', values: [[-0.07,0,0],[0.20,0,0],[0.14,0,0],[0.04,0,0],[0,0,0]] },
  { bone: 'Spine_Upper', values: [[0.03,0,0],[-0.16,0,0],[-0.1,0,0],[-0.02,0,0],[0,0,0]] },
  { bone: 'Chest', values: [[0.02,0,0],[-0.12,0,0],[-0.08,0,0],[-0.01,0,0],[0,0,0]] },
  { bone: 'Neck', values: [[0,0,0],[0.12,0,0],[0.08,0,0],[0.02,0,0],[0,0,0]] },
  { bone: 'Head', values: [[0,0,0],[0.16,0,0],[0.10,0,0],[0.02,0,0],[0,0,0]] },
  { bone: 'UpperArm.L', values: [[-0.36,0,-0.18],[-0.62,0,-0.25],[-0.48,0,-0.18],[-0.18,0,-0.08],[-0.06,0,-0.03]] },
  { bone: 'UpperArm.R', values: [[-0.34,0,0.18],[-0.60,0,0.25],[-0.46,0,0.18],[-0.16,0,0.08],[-0.06,0,0.03]] },
  { bone: 'Forearm.L', values: [[-0.18,0,0],[-0.38,0,0],[-0.30,0,0],[-0.10,0,0],[0,0,0]] },
  { bone: 'Forearm.R', values: [[-0.18,0,0],[-0.38,0,0],[-0.30,0,0],[-0.10,0,0],[0,0,0]] },
  { bone: 'Tail_Base', values: [[0.08,0,0],[-0.18,0,0],[-0.12,0,0],[-0.03,0,0],[0,0,0]] },
  { bone: 'Tail_02', values: [[0.04,0,0],[-0.12,0,0],[-0.08,0,0],[-0.02,0,0],[0,0,0]] },
]));

function dodgeDefinitions(side) {
  return [
    { bone: 'Pelvis', path: 'translation', values: [[0,1,0],[side*0.035,0.94,-0.025],[side*0.075,0.96,-0.06],[side*0.04,0.985,-0.035],[0,1,0]] },
    { bone: 'Pelvis', values: [[0,0,0],[0.03,0,side*0.045],[0,0,side*0.08],[-0.02,0,side*0.035],[0,0,0]] },
    { bone: 'Hip.L', values: [[0,0,0],[0.16,0,0.04],[0.22,0,0.05],[0.08,0,0.02],[0,0,0]] },
    { bone: 'Hip.R', values: [[0,0,0],[0.12,0,-0.04],[0.18,0,-0.05],[0.06,0,-0.02],[0,0,0]] },
    { bone: 'Knee.L', values: [[0,0,0],[0.32,0,0],[0.42,0,0],[0.18,0,0],[0,0,0]] },
    { bone: 'Knee.R', values: [[0,0,0],[0.28,0,0],[0.38,0,0],[0.15,0,0],[0,0,0]] },
    { bone: 'Spine_Lower', values: [[0,0,0],[0.07,0,side*0.10],[0.04,0,side*0.16],[0.015,0,side*0.08],[0,0,0]] },
    { bone: 'Spine_Upper', values: [[0,0,0],[-0.03,0,side*0.11],[-0.02,0,side*0.18],[0,0,side*0.08],[0,0,0]] },
    { bone: 'Chest', values: [[0,0,0],[-0.04,0,side*0.08],[-0.02,0,side*0.13],[0,0,side*0.06],[0,0,0]] },
    { bone: 'Neck', values: [[0,0,0],[0.025,0,-side*0.05],[0.04,0,-side*0.075],[0.015,0,-side*0.03],[0,0,0]] },
    { bone: 'Head', values: [[0,0,0],[0.035,0,-side*0.07],[0.055,0,-side*0.10],[0.02,0,-side*0.04],[0,0,0]] },
    { bone: 'Shoulder.L', values: [[0,0,0],[-0.03,0,-side*0.06],[-0.05,0,-side*0.08],[-0.02,0,-side*0.04],[0,0,0]] },
    { bone: 'Shoulder.R', values: [[0,0,0],[-0.03,0,side*0.06],[-0.05,0,side*0.08],[-0.02,0,side*0.04],[0,0,0]] },
    { bone: 'UpperArm.L', values: [[-0.08,0,-0.04],[-0.34,0,-0.13],[-0.42,0,-0.18],[-0.20,0,-0.08],[-0.08,0,-0.04]] },
    { bone: 'UpperArm.R', values: [[-0.08,0,0.04],[-0.34,0,0.13],[-0.42,0,0.18],[-0.20,0,0.08],[-0.08,0,0.04]] },
    { bone: 'Forearm.L', values: [[0,0,0],[-0.18,0,0],[-0.25,0,0],[-0.10,0,0],[0,0,0]] },
    { bone: 'Forearm.R', values: [[0,0,0],[-0.18,0,0],[-0.25,0,0],[-0.10,0,0],[0,0,0]] },
    { bone: 'Tail_Base', values: [[0,0,0],[-0.06,0,side*0.14],[-0.10,0,side*0.18],[-0.04,0,side*0.08],[0,0,0]] },
    { bone: 'Tail_02', values: [[0,0,0],[-0.04,0,side*0.12],[-0.07,0,side*0.16],[-0.03,0,side*0.06],[0,0,0]] },
  ];
}
addAnimation('Pyroclast_Dodge_Left', 0.30, false, channelMap(tDodge, dodgeDefinitions(-1)));
addAnimation('Pyroclast_Dodge_Right', 0.30, false, channelMap(tDodge, dodgeDefinitions(1)));



// Forward/backward evasions keep the lean and leg split aligned with the direction
// used by the gameplay impulse, instead of reusing a lateral-only pose.
function linearDodgeDefinitions(direction) {
  const forward = direction === 'forward' ? -1 : 1;
  return [
    { bone: 'Pelvis', path: 'translation', values: [[0,1,0],[0,0.94,-forward*0.025],[0,0.965,-forward*0.055],[0,0.985,-forward*0.028],[0,1,0]] },
    { bone: 'Pelvis', values: [[0,0,0],[forward*0.045,0,0],[forward*0.075,0,0],[forward*0.03,0,0],[0,0,0]] },
    { bone: 'Spine_Lower', values: [[0,0,0],[forward*0.055,0,0],[forward*0.075,0,0],[forward*0.025,0,0],[0,0,0]] },
    { bone: 'Spine_Upper', values: [[0,0,0],[-forward*0.045,0,0],[-forward*0.065,0,0],[-forward*0.02,0,0],[0,0,0]] },
    { bone: 'Chest', values: [[0,0,0],[-forward*0.035,0,0],[-forward*0.05,0,0],[-forward*0.015,0,0],[0,0,0]] },
    { bone: 'Neck', values: [[0,0,0],[-forward*0.025,0,0],[-forward*0.04,0,0],[-forward*0.012,0,0],[0,0,0]] },
    { bone: 'Head', values: [[0,0,0],[-forward*0.035,0,0],[-forward*0.055,0,0],[-forward*0.018,0,0],[0,0,0]] },
    { bone: 'Hip.L', values: [[0,0,0],[0.14,0,0.035],[0.18,0,0.045],[0.06,0,0.015],[0,0,0]] },
    { bone: 'Hip.R', values: [[0,0,0],[0.12,0,-0.035],[0.16,0,-0.045],[0.05,0,-0.015],[0,0,0]] },
    { bone: 'Knee.L', values: [[0,0,0],[0.29,0,0],[0.36,0,0],[0.14,0,0],[0,0,0]] },
    { bone: 'Knee.R', values: [[0,0,0],[0.27,0,0],[0.34,0,0],[0.13,0,0],[0,0,0]] },
    { bone: 'Ankle.L', values: [[0,0,0],[-0.08,0,0],[-0.12,0,0],[-0.04,0,0],[0,0,0]] },
    { bone: 'Ankle.R', values: [[0,0,0],[-0.07,0,0],[-0.11,0,0],[-0.035,0,0],[0,0,0]] },
    { bone: 'Shoulder.L', values: [[0,0,0],[-0.025,0,-0.04],[-0.04,0,-0.06],[-0.015,0,-0.025],[0,0,0]] },
    { bone: 'Shoulder.R', values: [[0,0,0],[-0.025,0,0.04],[-0.04,0,0.06],[-0.015,0,0.025],[0,0,0]] },
    { bone: 'UpperArm.L', values: [[-0.08,0,-0.04],[-0.28,0,-0.12],[-0.34,0,-0.16],[-0.16,0,-0.07],[-0.08,0,-0.04]] },
    { bone: 'UpperArm.R', values: [[-0.08,0,0.04],[-0.28,0,0.12],[-0.34,0,0.16],[-0.16,0,0.07],[-0.08,0,0.04]] },
    { bone: 'Forearm.L', values: [[0,0,0],[-0.14,0,0],[-0.2,0,0],[-0.08,0,0],[0,0,0]] },
    { bone: 'Forearm.R', values: [[0,0,0],[-0.14,0,0],[-0.2,0,0],[-0.08,0,0],[0,0,0]] },
    { bone: 'Tail_Base', values: [[0,0,0],[-0.05,0,0.08],[-0.08,0,0.12],[-0.03,0,0.05],[0,0,0]] },
    { bone: 'Tail_02', values: [[0,0,0],[-0.035,0,0.065],[-0.055,0,0.09],[-0.02,0,0.04],[0,0,0]] },
  ];
}
addAnimation('Pyroclast_Dodge_Forward', 0.30, false, channelMap(tDodge, linearDodgeDefinitions('forward')));
addAnimation('Pyroclast_Dodge_Backward', 0.30, false, channelMap(tDodge, linearDodgeDefinitions('backward')));

// Grounded hit recoil is a linked chain: pelvis shifts first, then spine/chest,
// neck/head and bracing arms. It is intentionally restrained to avoid rubbery motion.
const tHit = [0, 0.08, 0.18, 0.30, 0.42];
addAnimation('Pyroclast_Hit_Recoil', 0.42, false, channelMap(tHit, [
  { bone: 'Pelvis', path: 'translation', values: [[0,1,0],[0,0.985,-0.025],[0,0.99,-0.018],[0,0.995,-0.006],[0,1,0]] },
  { bone: 'Pelvis', values: [[0,0,0],[-0.035,0,0],[-0.02,0,0],[-0.006,0,0],[0,0,0]] },
  { bone: 'Spine_Lower', values: [[0,0,0],[-0.08,0,0],[-0.045,0,0],[-0.012,0,0],[0,0,0]] },
  { bone: 'Spine_Upper', values: [[0,0,0],[0.11,0,0],[0.065,0,0],[0.016,0,0],[0,0,0]] },
  { bone: 'Chest', values: [[0,0,0],[0.09,0,0],[0.05,0,0],[0.012,0,0],[0,0,0]] },
  { bone: 'Neck', values: [[0,0,0],[0.12,0,0],[0.075,0,0],[0.02,0,0],[0,0,0]] },
  { bone: 'Head', values: [[0,0,0],[0.16,0,0],[0.10,0,0],[0.025,0,0],[0,0,0]] },
  { bone: 'Jaw', values: [[0,0,0],[0.08,0,0],[0.045,0,0],[0.01,0,0],[0,0,0]] },
  { bone: 'Shoulder.L', values: [[0,0,0],[0.035,0,-0.04],[0.02,0,-0.025],[0.005,0,-0.006],[0,0,0]] },
  { bone: 'Shoulder.R', values: [[0,0,0],[0.035,0,0.04],[0.02,0,0.025],[0.005,0,0.006],[0,0,0]] },
  { bone: 'UpperArm.L', values: [[-0.08,0,-0.04],[-0.28,0,-0.12],[-0.18,0,-0.07],[-0.05,0,-0.02],[-0.08,0,-0.04]] },
  { bone: 'UpperArm.R', values: [[-0.08,0,0.04],[-0.28,0,0.12],[-0.18,0,0.07],[-0.05,0,0.02],[-0.08,0,0.04]] },
  { bone: 'Forearm.L', values: [[0,0,0],[-0.16,0,0],[-0.10,0,0],[-0.025,0,0],[0,0,0]] },
  { bone: 'Forearm.R', values: [[0,0,0],[-0.16,0,0],[-0.10,0,0],[-0.025,0,0],[0,0,0]] },
  { bone: 'Hip.L', values: [[0,0,0],[0.09,0,0],[0.05,0,0],[0.012,0,0],[0,0,0]] },
  { bone: 'Hip.R', values: [[0,0,0],[0.09,0,0],[0.05,0,0],[0.012,0,0],[0,0,0]] },
  { bone: 'Knee.L', values: [[0,0,0],[0.16,0,0],[0.09,0,0],[0.02,0,0],[0,0,0]] },
  { bone: 'Knee.R', values: [[0,0,0],[0.16,0,0],[0.09,0,0],[0.02,0,0],[0,0,0]] },
  { bone: 'Tail_Base', values: [[0,0,0],[-0.06,0,0],[-0.035,0,0],[-0.008,0,0],[0,0,0]] },
  { bone: 'Tail_02', values: [[0,0,0],[-0.04,0,0],[-0.025,0,0],[-0.006,0,0],[0,0,0]] },
]));

// Airborne launch loop braces all limbs around the chest and keeps a stable silhouette.
addAnimation('Pyroclast_Hit_Launched', 0.72, true, channelMap(tAir, [
  { bone: 'Pelvis', path: 'translation', values: [basePelvis,[0,1.02,0],[0,1.03,0],[0,1.02,0],basePelvis] },
  { bone: 'Pelvis', values: [[0,0,0],[0.07,0,0],[0,0,0],[-0.07,0,0],[0,0,0]] },
  { bone: 'Spine_Lower', values: [[0,0,0],[0.10,0,0],[0.12,0,0],[0.10,0,0],[0,0,0]] },
  { bone: 'Spine_Upper', values: [[0,0,0],[-0.08,0,0],[-0.10,0,0],[-0.08,0,0],[0,0,0]] },
  { bone: 'Chest', values: [[0,0,0],[-0.06,0,0],[-0.08,0,0],[-0.06,0,0],[0,0,0]] },
  { bone: 'Neck', values: [[0,0,0],[0.07,0,0],[0.09,0,0],[0.07,0,0],[0,0,0]] },
  { bone: 'Head', values: [[0,0,0],[0.09,0,0],[0.11,0,0],[0.09,0,0],[0,0,0]] },
  { bone: 'Hip.L', values: [[0.16,0,0],[0.18,0,0],[0.16,0,0],[0.14,0,0],[0.16,0,0]] },
  { bone: 'Hip.R', values: [[0.14,0,0],[0.16,0,0],[0.14,0,0],[0.12,0,0],[0.14,0,0]] },
  { bone: 'Knee.L', values: [[0.46,0,0],[0.50,0,0],[0.46,0,0],[0.42,0,0],[0.46,0,0]] },
  { bone: 'Knee.R', values: [[0.42,0,0],[0.46,0,0],[0.42,0,0],[0.38,0,0],[0.42,0,0]] },
  { bone: 'UpperArm.L', values: [[-0.30,0,-0.16],[-0.36,0,-0.18],[-0.32,0,-0.16],[-0.28,0,-0.14],[-0.30,0,-0.16]] },
  { bone: 'UpperArm.R', values: [[-0.30,0,0.16],[-0.36,0,0.18],[-0.32,0,0.16],[-0.28,0,0.14],[-0.30,0,0.16]] },
  { bone: 'Forearm.L', values: [[-0.20,0,0],[-0.23,0,0],[-0.20,0,0],[-0.17,0,0],[-0.20,0,0]] },
  { bone: 'Forearm.R', values: [[-0.20,0,0],[-0.23,0,0],[-0.20,0,0],[-0.17,0,0],[-0.20,0,0]] },
  { bone: 'Tail_Base', values: [[0.10,0,0],[0.12,0,0],[0.10,0,0],[0.08,0,0],[0.10,0,0]] },
  { bone: 'Tail_02', values: [[0.07,0,0],[0.09,0,0],[0.07,0,0],[0.05,0,0],[0.07,0,0]] },
]));



// Extend linked secondary motion across every clip. Each downstream joint receives
// a restrained fraction of its parent's angular delta where the clip did not already
// author a dedicated track. This preserves existing motion while preventing rigid gaps.
for (const animation of json.animations ?? []) {
  const boneTracks = new Map();
  for (const channel of animation.channels) {
    const bone = json.nodes[channel.target.node]?.name;
    if (bone && channel.target.path === 'rotation') boneTracks.set(bone, channel);
  }
  const addFollowTrack = (sourceBone, targetBone, influence) => {
    if (!jointNames.has(targetBone) || boneTracks.has(targetBone)) return;
    const sourceChannel = boneTracks.get(sourceBone);
    if (!sourceChannel) return;
    const sourceRows = readAccessorRows(animation.samplers[sourceChannel.sampler].output);
    const inverseBase = quatInverse(sourceRows[0]);
    const values = sourceRows.map((row) => slerpQuat([0,0,0,1], quatMultiply(inverseBase, row), influence));
    const output = appendFloats(values, 'VEC4');
    const samplerIndex = animation.samplers.length;
    animation.samplers.push({ input: animation.samplers[sourceChannel.sampler].input, output, interpolation: 'LINEAR' });
    const channel = { sampler: samplerIndex, target: { node: nodeByName.get(targetBone), path: 'rotation' } };
    animation.channels.push(channel);
    boneTracks.set(targetBone, channel);
  };
  // Spine, neck and head form a continuation of chest motion.
  addFollowTrack('Chest', 'Spine_Upper', 0.16);
  addFollowTrack('Spine_Upper', 'Spine_Lower', 0.12);
  addFollowTrack('Head', 'Neck', 0.16);
  for (const side of ['L','R']) {
    addFollowTrack(`UpperArm.${side}`, `Shoulder.${side}`, 0.10);
    addFollowTrack(`UpperArm.${side}`, `Forearm.${side}`, 0.11);
    addFollowTrack(`Forearm.${side}`, `Hand.${side}`, 0.08);
    addFollowTrack(`Hip.${side}`, `Knee.${side}`, 0.08);
    addFollowTrack(`Knee.${side}`, `Ankle.${side}`, 0.07);
  }
  const tailChain = ['Tail_Base','Tail_01','Tail_02','Tail_03','Tail_04','Tail_Tip'];
  for (let i = 0; i < tailChain.length - 1; i++) addFollowTrack(tailChain[i], tailChain[i+1], 0.34);
}

json.buffers[0].byteLength = binaryLength;
json.asset.extras = { ...(json.asset.extras ?? {}), stage: '11E', runtimeAnimationClips: 17, runtimeIntegratedTarget: 'Three.js AnimationMixer', motionRefinement: 'reduced joint arcs and linked shoulder-forearm-hand follow-through' };
const finalBinary = Buffer.concat([binary, ...addedBinary]);
const jsonBuffer = Buffer.from(JSON.stringify(json), 'utf8');
const jsonPaddedLength = align4(jsonBuffer.length);
const jsonPadded = Buffer.concat([jsonBuffer, Buffer.alloc(jsonPaddedLength - jsonBuffer.length, 0x20)]);
const binPaddedLength = align4(finalBinary.length);
const binPadded = Buffer.concat([finalBinary, Buffer.alloc(binPaddedLength - finalBinary.length)]);
const totalLength = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
const header = Buffer.alloc(12);
header.write('glTF', 0, 'ascii');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(totalLength, 8);
const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonPadded.length, 0);
jsonHeader.writeUInt32LE(0x4e4f534a, 4);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binPadded.length, 0);
binHeader.writeUInt32LE(0x004e4942, 4);
writeFileSync(outputPath, Buffer.concat([header, jsonHeader, jsonPadded, binHeader, binPadded]));
console.log(`Built ${outputPath}: ${json.animations.length} clips, ${json.skins[0].joints.length} joints, ${(totalLength/1024/1024).toFixed(2)} MiB`);
