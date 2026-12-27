import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const inputPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11e_runtime.glb');
const outputPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11f_coherent_runtime.glb');
const source = readFileSync(inputPath);
if (source.toString('ascii', 0, 4) !== 'glTF' || source.readUInt32LE(4) !== 2) throw new Error('Input must be GLB 2.0');
let offset = 12, gltf, binary;
while (offset < source.length) {
  const length = source.readUInt32LE(offset), type = source.readUInt32LE(offset + 4); offset += 8;
  const chunk = source.subarray(offset, offset + length); offset += length;
  if (type === 0x4e4f534a) gltf = JSON.parse(chunk.toString('utf8').trim());
  else if (type === 0x004e4942) binary = Buffer.from(chunk);
}
if (!gltf || !binary) throw new Error('GLB chunks missing');
const nodes = new Map(gltf.nodes.map((node, index) => [node.name, index]));
const joints = new Set(gltf.skins[0].joints.map((index) => gltf.nodes[index].name));
const baseBinaryLength = binary.length;
const newChunks = [];
let binaryLength = baseBinaryLength;
const align4 = (n) => (n + 3) & ~3;
function appendFloatAccessor(rows, type) {
  const size = type === 'VEC4' ? 4 : type === 'VEC3' ? 3 : 1;
  if (!rows.length || rows.some((r) => r.length !== size || r.some((v) => !Number.isFinite(v)))) throw new Error(`Bad ${type} animation data`);
  const aligned = align4(binaryLength);
  if (aligned > binaryLength) newChunks.push(Buffer.alloc(aligned - binaryLength));
  binaryLength = aligned;
  const data = Buffer.alloc(rows.length * size * 4);
  rows.flat().forEach((v, i) => data.writeFloatLE(v, i * 4));
  const bufferView = gltf.bufferViews.length;
  gltf.bufferViews.push({ buffer: 0, byteOffset: binaryLength, byteLength: data.length });
  newChunks.push(data);
  binaryLength += data.length;
  const values = rows.flat();
  const accessor = gltf.accessors.length;
  const min = Array.from({ length: size }, (_, c) => Math.min(...rows.map((r) => r[c])));
  const max = Array.from({ length: size }, (_, c) => Math.max(...rows.map((r) => r[c])));
  gltf.accessors.push({ bufferView, componentType: 5126, count: rows.length, type, min, max });
  return accessor;
}
function quatDeg([x, y, z]) {
  const rx = x * Math.PI / 180, ry = y * Math.PI / 180, rz = z * Math.PI / 180;
  const c1 = Math.cos(rx / 2), c2 = Math.cos(ry / 2), c3 = Math.cos(rz / 2);
  const s1 = Math.sin(rx / 2), s2 = Math.sin(ry / 2), s3 = Math.sin(rz / 2);
  return [
    s1 * c2 * c3 + c1 * s2 * s3,
    c1 * s2 * c3 - s1 * c2 * s3,
    c1 * c2 * s3 + s1 * s2 * c3,
    c1 * c2 * c3 - s1 * s2 * s3,
  ];
}
// Keep authored Euler degrees here; the GLB writer converts them exactly once.
// Previously R() converted to quaternions and the writer converted again,
// collapsing the new action clips almost to identity poses.
const R = (bone, keys) => ({ bone, path: 'rotation', values: keys });
const T = (bone, keys) => ({ bone, path: 'translation', values: keys });
const definitions = [];
function addClip(name, duration, loop, times, tracks, purpose) {
  definitions.push({ name, duration, loop, times, tracks, purpose });
}

// Discrete actions replace generic clips that previously made unrelated moves look alike.
addClip('Pyroclast_Attack_Jab', 0.44, false, [0, .07, .15, .23, .34, .44], [
  R('Pelvis', [[0,0,0],[-2,0,-2],[1,0,3],[0,0,0],[-1,0,1],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[2,0,-2],[-1,0,3],[0,0,0],[0,0,1],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-2,0,1],[3,0,4],[0,0,0],[0,0,1],[0,0,0]]),
  R('Chest', [[0,0,0],[-3,0,2],[5,0,5],[1,0,1],[-1,0,0],[0,0,0]]),
  R('Shoulder.R', [[0,0,0],[-4,0,4],[-8,0,8],[2,0,-2],[3,0,-2],[0,0,0]]),
  R('UpperArm.R', [[-8,0,4],[-24,0,7],[-49,0,8],[-16,0,2],[8,0,-2],[-8,0,4]]),
  R('Forearm.R', [[0,0,0],[-12,0,0],[-24,0,0],[-7,0,0],[4,0,0],[0,0,0]]),
  R('Hand.R', [[0,0,0],[-4,0,0],[-11,0,0],[3,0,0],[1,0,0],[0,0,0]]),
  R('UpperArm.L', [[-8,0,-4],[-11,0,-6],[-15,0,-8],[-8,0,-4],[-7,0,-3],[-8,0,-4]]),
  R('Head', [[0,0,0],[1,0,-2],[-3,0,3],[-1,0,1],[1,0,0],[0,0,0]]),
  R('Tail_Base', [[0,0,0],[0,-5,0],[0,-8,1],[0,5,-1],[0,3,0],[0,0,0]]),
], 'short shoulder-led strike with compact recoil');

addClip('Pyroclast_Attack_Lunge', .60, false, [0,.10,.22,.34,.48,.60], [
  T('Pelvis', [[0,1,0],[0,.92,-.02],[0,.95,-.10],[0,1.02,-.18],[0,1.01,-.08],[0,1,0]]),
  R('Pelvis', [[0,0,0],[6,0,0],[7,0,0],[-3,0,0],[-2,0,0],[0,0,0]]),
  R('Hip.L', [[0,0,0],[22,0,-4],[25,0,-4],[-8,0,0],[-4,0,0],[0,0,0]]),
  R('Hip.R', [[0,0,0],[10,0,3],[13,0,3],[-18,0,0],[-6,0,0],[0,0,0]]),
  R('Knee.L', [[0,0,0],[32,0,0],[34,0,0],[7,0,0],[2,0,0],[0,0,0]]),
  R('Knee.R', [[0,0,0],[14,0,0],[11,0,0],[24,0,0],[10,0,0],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[5,0,0],[8,0,0],[-3,0,0],[-2,0,0],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-3,0,0],[-7,0,0],[5,0,0],[2,0,0],[0,0,0]]),
  R('Chest', [[0,0,0],[-5,0,0],[-10,0,0],[7,0,0],[3,0,0],[0,0,0]]),
  R('UpperArm.R', [[-8,0,5],[-18,0,8],[-56,0,9],[-18,0,4],[7,0,1],[-8,0,5]]),
  R('Forearm.R', [[0,0,0],[-12,0,0],[-25,0,0],[-8,0,0],[3,0,0],[0,0,0]]),
  R('UpperArm.L', [[-8,0,-5],[-26,0,-11],[-28,0,-12],[-12,0,-5],[-7,0,-2],[-8,0,-5]]),
  R('Head', [[0,0,0],[-4,0,0],[-8,0,0],[5,0,0],[2,0,0],[0,0,0]]),
  R('Tail_Base', [[0,0,0],[5,-7,0],[10,-12,0],[-8,12,0],[-4,5,0],[0,0,0]]),
  R('Tail_02', [[0,0,0],[3,-10,0],[6,-15,0],[-5,15,0],[-3,6,0],[0,0,0]]),
], 'forward lunge with clear rear-leg drive and counterbalanced tail');

addClip('Pyroclast_Attack_Finisher', .92, false, [0,.14,.29,.43,.60,.77,.92], [
  T('Pelvis', [[0,1,0],[0,.88,0],[0,.90,0],[0,1.12,0],[0,1.08,0],[0,1.02,0],[0,1,0]]),
  R('Pelvis', [[0,0,0],[9,0,-7],[12,0,-9],[-6,0,8],[-4,0,5],[-2,0,2],[0,0,0]]),
  R('Hip.L', [[0,0,0],[26,0,-3],[28,0,-3],[-8,0,0],[-4,0,0],[-2,0,0],[0,0,0]]),
  R('Hip.R', [[0,0,0],[24,0,3],[27,0,3],[-7,0,0],[-4,0,0],[-2,0,0],[0,0,0]]),
  R('Knee.L', [[0,0,0],[39,0,0],[42,0,0],[7,0,0],[4,0,0],[2,0,0],[0,0,0]]),
  R('Knee.R', [[0,0,0],[36,0,0],[39,0,0],[6,0,0],[3,0,0],[2,0,0],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[8,0,0],[11,0,0],[-8,0,0],[-5,0,0],[-2,0,0],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-5,0,0],[-8,0,0],[9,0,0],[5,0,0],[2,0,0],[0,0,0]]),
  R('Chest', [[0,0,0],[-8,0,0],[-12,0,0],[14,0,0],[8,0,0],[3,0,0],[0,0,0]]),
  R('Shoulder.L', [[0,0,0],[-7,0,-10],[-10,0,-13],[7,0,8],[5,0,5],[2,0,2],[0,0,0]]),
  R('Shoulder.R', [[0,0,0],[-7,0,10],[-10,0,13],[7,0,-8],[5,0,-5],[2,0,-2],[0,0,0]]),
  R('UpperArm.L', [[-8,0,-4],[-35,0,-13],[-47,0,-17],[-62,0,-4],[-32,0,-2],[-12,0,-1],[-8,0,-4]]),
  R('UpperArm.R', [[-8,0,4],[-35,0,13],[-47,0,17],[-62,0,4],[-32,0,2],[-12,0,1],[-8,0,4]]),
  R('Forearm.L', [[0,0,0],[-18,0,0],[-23,0,0],[-8,0,0],[3,0,0],[1,0,0],[0,0,0]]),
  R('Forearm.R', [[0,0,0],[-18,0,0],[-23,0,0],[-8,0,0],[3,0,0],[1,0,0],[0,0,0]]),
  R('Head', [[0,0,0],[5,0,-4],[8,0,-5],[-10,0,5],[-6,0,3],[-2,0,1],[0,0,0]]),
  R('Tail_Base', [[0,0,0],[8,-8,0],[12,-12,0],[-10,14,0],[-7,8,0],[-2,2,0],[0,0,0]]),
  R('Tail_03', [[0,0,0],[0,-8,0],[0,-13,0],[0,17,0],[0,10,0],[0,3,0],[0,0,0]]),
], 'two-handed planted finisher with weight drop, body drive and follow-through');

addClip('Pyroclast_Attack_Airspin', .78, false, [0,.13,.27,.42,.59,.78], [
  R('Pelvis', [[0,0,0],[5,0,12],[8,0,28],[5,0,48],[0,0,18],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[0,0,7],[0,0,16],[0,0,27],[0,0,8],[0,0,0]]),
  R('Chest', [[0,0,0],[-4,0,-8],[-5,0,-18],[-3,0,-28],[0,0,-10],[0,0,0]]),
  R('UpperArm.L', [[-25,0,-18],[-42,0,-25],[-48,0,-35],[-36,0,-20],[-28,0,-12],[-25,0,-18]]),
  R('UpperArm.R', [[-25,0,18],[-42,0,25],[-48,0,35],[-36,0,20],[-28,0,12],[-25,0,18]]),
  R('Forearm.L', [[-18,0,0],[-24,0,0],[-28,0,0],[-18,0,0],[-18,0,0],[-18,0,0]]),
  R('Forearm.R', [[-18,0,0],[-24,0,0],[-28,0,0],[-18,0,0],[-18,0,0],[-18,0,0]]),
  R('Hip.L', [[10,0,0],[22,0,0],[28,0,0],[17,0,0],[9,0,0],[10,0,0]]),
  R('Hip.R', [[-5,0,0],[-15,0,0],[-22,0,0],[-10,0,0],[-3,0,0],[-5,0,0]]),
  R('Knee.L', [[30,0,0],[43,0,0],[48,0,0],[35,0,0],[28,0,0],[30,0,0]]),
  R('Knee.R', [[14,0,0],[8,0,0],[1,0,0],[12,0,0],[18,0,0],[14,0,0]]),
  R('Tail_Base', [[10,0,0],[15,-8,0],[22,-15,0],[16,10,0],[4,5,0],[10,0,0]]),
  R('Tail_02', [[8,0,0],[12,-10,0],[19,-18,0],[13,14,0],[3,8,0],[8,0,0]]),
], 'controlled aerial spin with limb silhouette and stabilizing tail');

addClip('Pyroclast_Grab_Reach', .34, false, [0,.06,.13,.21,.28,.34], [
  T('Pelvis', [[0,1,0],[0,.94,-.015],[0,.93,-.03],[0,.96,-.025],[0,.99,0],[0,1,0]]),
  R('Pelvis', [[0,0,0],[5,0,0],[7,0,-2],[2,0,1],[0,0,0],[0,0,0]]),
  R('Hip.L', [[0,0,0],[13,0,0],[17,0,0],[8,0,0],[2,0,0],[0,0,0]]),
  R('Hip.R', [[0,0,0],[13,0,0],[16,0,0],[7,0,0],[2,0,0],[0,0,0]]),
  R('Knee.L', [[0,0,0],[23,0,0],[27,0,0],[12,0,0],[3,0,0],[0,0,0]]),
  R('Knee.R', [[0,0,0],[22,0,0],[25,0,0],[11,0,0],[3,0,0],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[4,0,0],[7,0,0],[3,0,0],[0,0,0],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-3,0,0],[-5,0,0],[-2,0,0],[0,0,0],[0,0,0]]),
  R('Chest', [[0,0,0],[-4,0,0],[-7,0,0],[-3,0,0],[0,0,0],[0,0,0]]),
  R('Neck', [[0,0,0],[-2,0,0],[-5,0,0],[-2,0,0],[0,0,0],[0,0,0]]),
  R('Head', [[0,0,0],[-3,0,0],[-7,0,0],[-3,0,0],[0,0,0],[0,0,0]]),
  R('Shoulder.L', [[0,0,-4],[0,0,-8],[-4,0,-13],[-2,0,-8],[0,0,-3],[0,0,-4]]),
  R('Shoulder.R', [[0,0,4],[0,0,8],[-4,0,13],[-2,0,8],[0,0,3],[0,0,4]]),
  R('UpperArm.L', [[-8,0,-4],[-25,0,-13],[-42,0,-20],[-30,0,-12],[-12,0,-5],[-8,0,-4]]),
  R('UpperArm.R', [[-8,0,4],[-25,0,13],[-42,0,20],[-30,0,12],[-12,0,5],[-8,0,4]]),
  R('Forearm.L', [[0,0,0],[-10,0,0],[-22,0,0],[-17,0,0],[-4,0,0],[0,0,0]]),
  R('Forearm.R', [[0,0,0],[-10,0,0],[-22,0,0],[-17,0,0],[-4,0,0],[0,0,0]]),
  R('Tail_Base', [[0,0,0],[4,-5,0],[8,-8,0],[4,5,0],[0,2,0],[0,0,0]]),
], 'grab reach: crouch, target focus, two-arm reach, settle');

addClip('Pyroclast_Grab_Hold', .72, true, [0,.18,.36,.54,.72], [
  T('Pelvis', [[0,.96,0],[0,.95,0],[0,.94,0],[0,.95,0],[0,.96,0]]),
  R('Pelvis', [[2,0,0],[2,0,-1],[1,0,1],[2,0,-1],[2,0,0]]),
  R('Spine_Lower', [[3,0,0],[4,0,0],[3,0,0],[2,0,0],[3,0,0]]),
  R('Chest', [[-3,0,0],[-4,0,0],[-3,0,0],[-2,0,0],[-3,0,0]]),
  R('Head', [[-4,0,0],[-5,0,-2],[-4,0,1],[-3,0,1],[-4,0,0]]),
  R('UpperArm.L', [[-34,0,-17],[-36,0,-18],[-35,0,-17],[-33,0,-16],[-34,0,-17]]),
  R('UpperArm.R', [[-34,0,17],[-36,0,18],[-35,0,17],[-33,0,16],[-34,0,17]]),
  R('Forearm.L', [[-20,0,0],[-22,0,0],[-21,0,0],[-19,0,0],[-20,0,0]]),
  R('Forearm.R', [[-20,0,0],[-22,0,0],[-21,0,0],[-19,0,0],[-20,0,0]]),
  R('Hip.L', [[12,0,0],[13,0,0],[12,0,0],[11,0,0],[12,0,0]]),
  R('Hip.R', [[12,0,0],[11,0,0],[12,0,0],[13,0,0],[12,0,0]]),
  R('Knee.L', [[17,0,0],[18,0,0],[17,0,0],[16,0,0],[17,0,0]]),
  R('Knee.R', [[17,0,0],[16,0,0],[17,0,0],[18,0,0],[17,0,0]]),
  R('Tail_Base', [[3,-7,0],[4,-6,0],[3,-5,0],[2,-6,0],[3,-7,0]]),
], 'looped strong stance while maintaining a grab');

addClip('Pyroclast_Grab_Throw', .66, false, [0,.10,.22,.34,.49,.66], [
  T('Pelvis', [[0,.96,0],[0,.92,0],[0,.95,0],[0,1.02,-.04],[0,1.02,-.02],[0,1,0]]),
  R('Pelvis', [[0,0,0],[7,0,-8],[10,0,-13],[-4,0,10],[-5,0,6],[0,0,0]]),
  R('Hip.L', [[12,0,0],[19,0,-3],[22,0,-4],[3,0,0],[-3,0,0],[0,0,0]]),
  R('Hip.R', [[12,0,0],[17,0,3],[19,0,4],[4,0,0],[-2,0,0],[0,0,0]]),
  R('Spine_Lower', [[3,0,0],[7,0,-2],[9,0,-4],[-4,0,3],[-4,0,2],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-4,0,2],[-7,0,4],[6,0,-3],[4,0,-1],[0,0,0]]),
  R('Chest', [[-3,0,0],[-7,0,3],[-10,0,6],[8,0,-5],[5,0,-2],[0,0,0]]),
  R('Shoulder.L', [[0,0,-4],[-5,0,-10],[-8,0,-14],[6,0,7],[4,0,3],[0,0,0]]),
  R('Shoulder.R', [[0,0,4],[-5,0,10],[-8,0,14],[6,0,-7],[4,0,-3],[0,0,0]]),
  R('UpperArm.L', [[-34,0,-17],[-40,0,-21],[-49,0,-25],[-58,0,-10],[-30,0,-4],[-8,0,-3]]),
  R('UpperArm.R', [[-34,0,17],[-40,0,21],[-49,0,25],[-58,0,10],[-30,0,4],[-8,0,3]]),
  R('Forearm.L', [[-20,0,0],[-23,0,0],[-28,0,0],[-8,0,0],[4,0,0],[0,0,0]]),
  R('Forearm.R', [[-20,0,0],[-23,0,0],[-28,0,0],[-8,0,0],[4,0,0],[0,0,0]]),
  R('Head', [[-4,0,0],[-7,0,-3],[-9,0,-5],[8,0,5],[4,0,2],[0,0,0]]),
  R('Tail_Base', [[3,-7,0],[9,-12,0],[13,-17,0],[-12,16,0],[-8,9,0],[0,0,0]]),
  R('Tail_03', [[0,0,0],[0,-7,0],[0,-12,0],[0,15,0],[0,8,0],[0,0,0]]),
], 'full-body pivot and two-hand throw follow-through');

addClip('Pyroclast_Grabbed_Struggle', .8, true, [0,.2,.4,.6,.8], [
  R('Pelvis', [[2,0,0],[3,0,5],[1,0,0],[3,0,-5],[2,0,0]]),
  R('Spine_Lower', [[0,0,0],[3,0,7],[0,0,0],[-3,0,-7],[0,0,0]]),
  R('Chest', [[0,0,0],[-3,0,-8],[0,0,0],[3,0,8],[0,0,0]]),
  R('Neck', [[0,0,0],[0,0,-4],[0,0,0],[0,0,4],[0,0,0]]),
  R('Head', [[0,0,0],[2,0,-7],[0,0,0],[-2,0,7],[0,0,0]]),
  R('UpperArm.L', [[-26,0,-14],[-18,0,-23],[-28,0,-14],[-18,0,-6],[-26,0,-14]]),
  R('UpperArm.R', [[-26,0,14],[-18,0,6],[-28,0,14],[-18,0,23],[-26,0,14]]),
  R('Forearm.L', [[-28,0,0],[-36,0,0],[-28,0,0],[-20,0,0],[-28,0,0]]),
  R('Forearm.R', [[-28,0,0],[-20,0,0],[-28,0,0],[-36,0,0],[-28,0,0]]),
  R('Hip.L', [[18,0,0],[25,0,0],[18,0,0],[12,0,0],[18,0,0]]),
  R('Hip.R', [[18,0,0],[12,0,0],[18,0,0],[25,0,0],[18,0,0]]),
  R('Knee.L', [[23,0,0],[31,0,0],[23,0,0],[15,0,0],[23,0,0]]),
  R('Knee.R', [[23,0,0],[15,0,0],[23,0,0],[31,0,0],[23,0,0]]),
  R('Tail_Base', [[4,-4,0],[4,9,0],[4,0,0],[4,-9,0],[4,-4,0]]),
], 'looped restrained resistance while captured');

addClip('Pyroclast_Pickup_Rubble', .38, false, [0,.08,.16,.25,.38], [
  T('Pelvis', [[0,1,0],[0,.92,-.02],[0,.90,-.03],[0,.96,-.02],[0,1,0]]),
  R('Hip.L', [[0,0,0],[17,0,0],[22,0,0],[8,0,0],[0,0,0]]),
  R('Hip.R', [[0,0,0],[15,0,0],[20,0,0],[7,0,0],[0,0,0]]),
  R('Knee.L', [[0,0,0],[31,0,0],[36,0,0],[14,0,0],[0,0,0]]),
  R('Knee.R', [[0,0,0],[28,0,0],[33,0,0],[12,0,0],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[5,0,0],[8,0,0],[3,0,0],[0,0,0]]),
  R('Chest', [[0,0,0],[-5,0,0],[-8,0,0],[-2,0,0],[0,0,0]]),
  R('UpperArm.L', [[-8,0,-4],[-31,0,-13],[-38,0,-17],[-47,0,-12],[-32,0,-8]]),
  R('UpperArm.R', [[-8,0,4],[-31,0,13],[-38,0,17],[-47,0,12],[-32,0,8]]),
  R('Forearm.L', [[0,0,0],[-20,0,0],[-25,0,0],[-17,0,0],[-10,0,0]]),
  R('Forearm.R', [[0,0,0],[-20,0,0],[-25,0,0],[-17,0,0],[-10,0,0]]),
  R('Head', [[0,0,0],[-3,0,0],[-4,0,0],[1,0,0],[0,0,0]]),
], 'deep squat and two-arm rubble pickup');

addClip('Pyroclast_Carry_Rubble', .9, true, [0,.225,.45,.675,.9], [
  T('Pelvis', [[0,.96,0],[0,.95,0],[0,.94,0],[0,.95,0],[0,.96,0]]),
  R('Spine_Lower', [[4,0,0],[5,0,0],[4,0,0],[3,0,0],[4,0,0]]),
  R('Spine_Upper', [[-5,0,0],[-6,0,0],[-5,0,0],[-4,0,0],[-5,0,0]]),
  R('Chest', [[-4,0,0],[-5,0,0],[-4,0,0],[-3,0,0],[-4,0,0]]),
  R('UpperArm.L', [[-55,0,-18],[-56,0,-18],[-55,0,-18],[-54,0,-18],[-55,0,-18]]),
  R('UpperArm.R', [[-55,0,18],[-56,0,18],[-55,0,18],[-54,0,18],[-55,0,18]]),
  R('Forearm.L', [[-34,0,0],[-36,0,0],[-34,0,0],[-33,0,0],[-34,0,0]]),
  R('Forearm.R', [[-34,0,0],[-36,0,0],[-34,0,0],[-33,0,0],[-34,0,0]]),
  R('Hip.L', [[7,0,0],[8,0,0],[7,0,0],[6,0,0],[7,0,0]]),
  R('Hip.R', [[7,0,0],[6,0,0],[7,0,0],[8,0,0],[7,0,0]]),
  R('Tail_Base', [[3,-5,0],[4,-4,0],[3,-3,0],[2,-4,0],[3,-5,0]]),
], 'braced heavy carry pose with breathing loop');

addClip('Pyroclast_Rubble_Throw', .54, false, [0,.09,.18,.29,.42,.54], [
  R('Pelvis', [[0,0,0],[7,0,-7],[10,0,-9],[-5,0,8],[-4,0,4],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[5,0,-2],[8,0,-3],[-4,0,3],[-2,0,1],[0,0,0]]),
  R('Chest', [[0,0,0],[-5,0,2],[-8,0,4],[8,0,-4],[4,0,-2],[0,0,0]]),
  R('Shoulder.L', [[0,0,-5],[-6,0,-10],[-9,0,-12],[7,0,8],[4,0,3],[0,0,0]]),
  R('Shoulder.R', [[0,0,5],[-6,0,10],[-9,0,12],[7,0,-8],[4,0,-3],[0,0,0]]),
  R('UpperArm.L', [[-55,0,-18],[-62,0,-20],[-65,0,-22],[-24,0,-10],[-10,0,-3],[-8,0,-4]]),
  R('UpperArm.R', [[-55,0,18],[-62,0,20],[-65,0,22],[-24,0,10],[-10,0,3],[-8,0,4]]),
  R('Forearm.L', [[-34,0,0],[-40,0,0],[-43,0,0],[-10,0,0],[2,0,0],[0,0,0]]),
  R('Forearm.R', [[-34,0,0],[-40,0,0],[-43,0,0],[-10,0,0],[2,0,0],[0,0,0]]),
  R('Head', [[-4,0,0],[-7,0,-3],[-8,0,-4],[6,0,4],[3,0,2],[0,0,0]]),
  R('Tail_Base', [[3,-5,0],[8,-9,0],[11,-13,0],[-9,12,0],[-5,6,0],[0,0,0]]),
], 'rubble throw with arms releasing in one linked arc');

addClip('Pyroclast_Special_Magma_Meteor', 1.0, false, [0,.15,.32,.48,.64,.82,1], [
  T('Pelvis', [[0,1,0],[0,.93,0],[0,.92,0],[0,.96,0],[0,1.02,-.02],[0,1.01,0],[0,1,0]]),
  R('Pelvis', [[0,0,0],[5,0,-3],[7,0,-4],[2,0,-2],[-3,0,2],[-2,0,1],[0,0,0]]),
  R('Hip.L', [[0,0,0],[13,0,0],[16,0,0],[10,0,0],[0,0,0],[-2,0,0],[0,0,0]]),
  R('Hip.R', [[0,0,0],[13,0,0],[16,0,0],[10,0,0],[0,0,0],[-2,0,0],[0,0,0]]),
  R('Knee.L', [[0,0,0],[21,0,0],[25,0,0],[14,0,0],[3,0,0],[1,0,0],[0,0,0]]),
  R('Knee.R', [[0,0,0],[20,0,0],[24,0,0],[13,0,0],[3,0,0],[1,0,0],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[5,0,0],[7,0,0],[3,0,0],[-3,0,0],[-2,0,0],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-5,0,0],[-9,0,0],[-4,0,0],[8,0,0],[4,0,0],[0,0,0]]),
  R('Chest', [[0,0,0],[-7,0,0],[-12,0,0],[-6,0,0],[12,0,0],[6,0,0],[0,0,0]]),
  R('Shoulder.L', [[0,0,-4],[-8,0,-11],[-11,0,-14],[-6,0,-8],[3,0,5],[2,0,3],[0,0,-4]]),
  R('Shoulder.R', [[0,0,4],[-8,0,11],[-11,0,14],[-6,0,8],[3,0,-5],[2,0,-3],[0,0,4]]),
  R('UpperArm.L', [[-8,0,-4],[-31,0,-17],[-38,0,-20],[-25,0,-14],[-13,0,-8],[-10,0,-5],[-8,0,-4]]),
  R('UpperArm.R', [[-8,0,4],[-31,0,17],[-38,0,20],[-25,0,14],[-60,0,9],[-28,0,3],[-8,0,4]]),
  R('Forearm.L', [[0,0,0],[-20,0,0],[-24,0,0],[-15,0,0],[-8,0,0],[-3,0,0],[0,0,0]]),
  R('Forearm.R', [[0,0,0],[-20,0,0],[-24,0,0],[-15,0,0],[-34,0,0],[-14,0,0],[0,0,0]]),
  R('Head', [[0,0,0],[-4,0,0],[-6,0,0],[-3,0,0],[4,0,0],[2,0,0],[0,0,0]]),
  R('Jaw', [[0,0,0],[5,0,0],[9,0,0],[4,0,0],[10,0,0],[5,0,0],[0,0,0]]),
  R('Tail_Base', [[0,0,0],[5,-5,0],[8,-8,0],[5,3,0],[-8,12,0],[-4,6,0],[0,0,0]]),
], 'distinct meteor cast: low gather, chest charge, one-arm release and recoil');

addClip('Pyroclast_Special_Tectonic_Eruption', 1.15, false, [0,.16,.34,.52,.70,.93,1.15], [
  T('Pelvis', [[0,1,0],[0,.90,0],[0,.87,0],[0,.92,0],[0,1.08,0],[0,1.04,0],[0,1,0]]),
  R('Pelvis', [[0,0,0],[8,0,0],[12,0,0],[7,0,0],[-7,0,0],[-3,0,0],[0,0,0]]),
  R('Hip.L', [[0,0,0],[21,0,0],[27,0,0],[18,0,0],[2,0,0],[0,0,0],[0,0,0]]),
  R('Hip.R', [[0,0,0],[21,0,0],[27,0,0],[18,0,0],[2,0,0],[0,0,0],[0,0,0]]),
  R('Knee.L', [[0,0,0],[32,0,0],[38,0,0],[25,0,0],[4,0,0],[1,0,0],[0,0,0]]),
  R('Knee.R', [[0,0,0],[30,0,0],[36,0,0],[23,0,0],[4,0,0],[1,0,0],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[6,0,0],[9,0,0],[5,0,0],[-7,0,0],[-3,0,0],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-4,0,0],[-7,0,0],[-4,0,0],[13,0,0],[6,0,0],[0,0,0]]),
  R('Chest', [[0,0,0],[-5,0,0],[-9,0,0],[-5,0,0],[16,0,0],[7,0,0],[0,0,0]]),
  R('Shoulder.L', [[0,0,-4],[-11,0,-15],[-14,0,-18],[-10,0,-14],[5,0,-9],[2,0,-4],[0,0,-4]]),
  R('Shoulder.R', [[0,0,4],[-11,0,15],[-14,0,18],[-10,0,14],[5,0,9],[2,0,4],[0,0,4]]),
  R('UpperArm.L', [[-8,0,-4],[-35,0,-15],[-44,0,-18],[-32,0,-14],[-12,0,-10],[-8,0,-5],[-8,0,-4]]),
  R('UpperArm.R', [[-8,0,4],[-35,0,15],[-44,0,18],[-32,0,14],[-12,0,10],[-8,0,5],[-8,0,4]]),
  R('Forearm.L', [[0,0,0],[-18,0,0],[-22,0,0],[-16,0,0],[-7,0,0],[-3,0,0],[0,0,0]]),
  R('Forearm.R', [[0,0,0],[-18,0,0],[-22,0,0],[-16,0,0],[-7,0,0],[-3,0,0],[0,0,0]]),
  R('Head', [[0,0,0],[-4,0,0],[-6,0,0],[-2,0,0],[9,0,0],[4,0,0],[0,0,0]]),
  R('Jaw', [[0,0,0],[4,0,0],[7,0,0],[4,0,0],[12,0,0],[6,0,0],[0,0,0]]),
  R('Tail_Base', [[0,0,0],[5,-5,0],[9,-7,0],[6,-2,0],[-8,10,0],[-4,5,0],[0,0,0]]),
], 'tectonic eruption: deep brace, compress, upward release and grounded settle');

addClip('Pyroclast_Air_Recovery', .52, false, [0,.09,.19,.31,.42,.52], [
  T('Pelvis', [[0,1,0],[0,1.02,0],[0,1.04,0],[0,1.02,0],[0,1.01,0],[0,1,0]]),
  R('Pelvis', [[0,0,0],[0,0,-8],[0,0,-13],[0,0,14],[0,0,7],[0,0,0]]),
  R('Spine_Lower', [[0,0,0],[4,0,-5],[6,0,-8],[-4,0,9],[-2,0,4],[0,0,0]]),
  R('Spine_Upper', [[0,0,0],[-3,0,4],[-5,0,7],[5,0,-8],[2,0,-3],[0,0,0]]),
  R('Chest', [[0,0,0],[-4,0,5],[-6,0,8],[7,0,-10],[3,0,-4],[0,0,0]]),
  R('Head', [[0,0,0],[4,0,4],[6,0,8],[-7,0,-8],[-3,0,-3],[0,0,0]]),
  R('Hip.L', [[12,0,0],[24,0,0],[28,0,0],[12,0,0],[6,0,0],[0,0,0]]),
  R('Hip.R', [[12,0,0],[21,0,0],[25,0,0],[10,0,0],[5,0,0],[0,0,0]]),
  R('Knee.L', [[26,0,0],[42,0,0],[48,0,0],[28,0,0],[12,0,0],[0,0,0]]),
  R('Knee.R', [[24,0,0],[39,0,0],[44,0,0],[24,0,0],[10,0,0],[0,0,0]]),
  R('UpperArm.L', [[-30,0,-14],[-42,0,-22],[-48,0,-28],[-34,0,-18],[-24,0,-10],[-18,0,-7]]),
  R('UpperArm.R', [[-30,0,14],[-42,0,22],[-48,0,28],[-34,0,18],[-24,0,10],[-18,0,7]]),
  R('Tail_Base', [[8,0,0],[15,0,0],[19,0,0],[-12,0,0],[-6,0,0],[0,0,0]]),
  R('Tail_02', [[5,0,0],[11,0,0],[15,0,0],[-9,0,0],[-4,0,0],[0,0,0]]),
], 'aerial recovery twist with compact tuck and counter-rotation');

if (!Array.isArray(gltf.animations)) gltf.animations = [];
const existing = new Set(gltf.animations.map((a) => a.name));
for (const clip of definitions) {
  if (existing.has(clip.name)) throw new Error(`Clip already exists: ${clip.name}`);
  if (clip.times.length < 5 || clip.tracks.length < 10) throw new Error(`${clip.name}: insufficient keys/tracks`);
  for (const track of clip.tracks) {
    if (!joints.has(track.bone)) throw new Error(`${clip.name}: missing joint ${track.bone}`);
    if (track.values.length !== clip.times.length) throw new Error(`${clip.name}/${track.bone}: key count mismatch`);
  }
  const input = appendFloatAccessor(clip.times.map((t) => [t]), 'SCALAR');
  const samplers = [], channels = [];
  for (const track of clip.tracks) {
    const values = track.path === 'translation' ? track.values : track.values.map(quatDeg);
    const output = appendFloatAccessor(values, track.path === 'translation' ? 'VEC3' : 'VEC4');
    const sampler = samplers.length;
    samplers.push({ input, output, interpolation: 'LINEAR' });
    channels.push({ sampler, target: { node: nodes.get(track.bone), path: track.path ?? 'rotation' } });
  }
  gltf.animations.push({
    name: clip.name, samplers, channels,
    extras: { loop: clip.loop, duration: clip.duration, authoredStage: '11F', intent: clip.purpose },
  });
}

// Preserve explicit joint ownership for asset audits and downstream tools.
// The runtime also resolves Three.js GLTFLoader track names directly because
// this loader version does not copy animation extras onto AnimationClip.userData.
for (const animation of gltf.animations) {
  const jointTargets = [...new Set((animation.channels ?? [])
    .map((channel) => gltf.nodes[channel.target?.node]?.name)
    .filter((name) => name && joints.has(name)))];
  animation.extras = { ...(animation.extras ?? {}), jointTargets };
}

gltf.buffers[0].byteLength = binaryLength;
gltf.asset.extras = { ...(gltf.asset.extras ?? {}), stage11F: {
  correction: 'non-accumulating additive overlay, single-source gait phase, action-specific grab/carry/special/recovery clips, Euler degrees converted to quaternions exactly once',
  addedClips: definitions.map((d) => d.name),
  rotationDataEncoding: 'authored Euler degrees in builder; one quaternion conversion during accessor write',
} };
const finalBinary = Buffer.concat([binary, ...newChunks]);
const jsonData = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonPadded = Buffer.concat([jsonData, Buffer.alloc(align4(jsonData.length) - jsonData.length, 0x20)]);
const binPadded = Buffer.concat([finalBinary, Buffer.alloc(align4(finalBinary.length) - finalBinary.length)]);
const total = 12 + 8 + jsonPadded.length + 8 + binPadded.length;
const header = Buffer.alloc(12); header.write('glTF', 0, 'ascii'); header.writeUInt32LE(2, 4); header.writeUInt32LE(total, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonPadded.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binPadded.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(outputPath, Buffer.concat([header, jh, jsonPadded, bh, binPadded]));
console.log(`Built ${outputPath}: ${gltf.animations.length} clips (${definitions.length} added), ${gltf.skins[0].joints.length} joints, ${(total/1024/1024).toFixed(2)} MiB`);
for (const clip of definitions) console.log(` - ${clip.name}: ${clip.tracks.length} channels, ${clip.duration}s${clip.loop ? ' loop' : ''}`);
