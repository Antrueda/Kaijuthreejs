import fs from 'node:fs';
import assert from 'node:assert/strict';

const sourcePath = 'public/assets/kaiju/pyroclast/pyroclast_stage11f_coherent_runtime.glb';
const outputPath = 'public/assets/kaiju/pyroclast/pyroclast_stage11f_11i4_flexible.glb';
const source = fs.readFileSync(sourcePath);
const output = fs.readFileSync(outputPath);

function parseGlb(buffer) {
  assert.equal(buffer.toString('ascii', 0, 4), 'glTF');
  assert.equal(buffer.readUInt32LE(4), 2);
  assert.equal(buffer.readUInt32LE(8), buffer.length);
  let offset = 12;
  let json = null;
  let bin = null;
  while (offset < buffer.length) {
    const length = buffer.readUInt32LE(offset);
    const type = buffer.readUInt32LE(offset + 4);
    offset += 8;
    const chunk = buffer.subarray(offset, offset + length);
    offset += length;
    if (type === 0x4e4f534a) json = JSON.parse(chunk.toString('utf8').trim());
    if (type === 0x004e4942) bin = chunk;
  }
  assert.ok(json && bin, 'GLB must include JSON and BIN chunks');
  return { json, bin };
}

function accessorBytes(gltf, binary, accessorIndex) {
  const accessor = gltf.accessors[accessorIndex];
  const view = gltf.bufferViews[accessor.bufferView];
  const stride = view.byteStride ?? 4;
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const rows = [];
  for (let row = 0; row < accessor.count; row++) {
    rows.push([...binary.subarray(offset + row * stride, offset + row * stride + 4)]);
  }
  return rows;
}

const base = parseGlb(source);
const flexible = parseGlb(output);
const expected = [
  'Pelvis_Main', 'Upper_Back_Mass',
  'Left_Shoulder_Mass', 'Right_Shoulder_Mass',
  'Left_Upper_Arm', 'Right_Upper_Arm', 'Left_Forearm', 'Right_Forearm',
  'Left_Thigh_Muscle', 'Right_Thigh_Muscle', 'Left_Shin', 'Right_Shin',
  'Left_Foot_Armor', 'Right_Foot_Armor',
  'Tail_Segment_1', 'Tail_Segment_2', 'Tail_Segment_3', 'Tail_Segment_4',
];
const skinJointCount = flexible.json.skins[0].joints.length;
const patched = [];
for (const meshName of expected) {
  const mesh = flexible.json.meshes.find((candidate) => candidate.name === meshName);
  assert.ok(mesh, `Missing mesh ${meshName}`);
  const primitive = mesh.primitives.find((candidate) => candidate.extras?.stage11i4Skinning);
  assert.ok(primitive, `${meshName} lacks 11I.4 skin metadata`);
  const attrs = primitive.attributes;
  const weights = accessorBytes(flexible.json, flexible.bin, attrs.WEIGHTS_0);
  const joints = accessorBytes(flexible.json, flexible.bin, attrs.JOINTS_0);
  assert.equal(weights.length, joints.length, `${meshName} attribute counts differ`);
  let multiInfluence = 0;
  for (let i = 0; i < weights.length; i++) {
    assert.equal(weights[i].reduce((sum, value) => sum + value, 0), 255, `${meshName} vertex ${i} weights do not sum to 255`);
    assert.ok(joints[i].every((joint) => joint < skinJointCount), `${meshName} vertex ${i} references an invalid joint`);
    if (weights[i].filter((weight) => weight > 0).length > 1) multiInfluence++;
  }
  assert.ok(multiInfluence / weights.length > 0.9, `${meshName} is not sufficiently blended`);
  patched.push(meshName);
}
assert.equal(flexible.json.nodes.length, base.json.nodes.length, 'Node topology changed');
assert.equal(flexible.json.animations.length, base.json.animations.length, 'Authored animation clips changed');
assert.equal(patched.length, 18);
console.log('PASS flexible GLB keeps original nodes and authored clips');
console.log(`PASS ${patched.length}/${patched.length} deformable volumes have normalized multi-joint weights`);
console.log('PASS every vertex uses valid skin joint indices and UNORM8 weights summing to 255');
