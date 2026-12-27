import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const assetPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11e_runtime.glb');
const bytes = readFileSync(assetPath);
assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'Cabecera GLB incorrecta.');
assert.equal(bytes.readUInt32LE(4), 2, 'Se esperaba GLB 2.0.');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'Longitud de GLB incorrecta.');
let offset = 12, gltf, binary;
while (offset < bytes.length) {
  const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4); offset += 8;
  const chunk = bytes.subarray(offset, offset + length); offset += length;
  if (type === 0x4e4f534a) gltf = JSON.parse(chunk.toString('utf8').trim());
  if (type === 0x004e4942) binary = chunk;
}
assert.ok(gltf && binary, 'Faltan los chunks GLB.');
assert.equal(gltf.skins?.[0]?.joints?.length, 40, 'El armature debe conservar 40 articulaciones.');
const expected = [
  'Pyroclast_Idle_Threat', 'Pyroclast_Gait_Heavy_Walk', 'Pyroclast_Gait_Sprint',
  'Pyroclast_Roar_Threat', 'Pyroclast_Attack_Heavy_Slam', 'Pyroclast_Attack_Claw_Cross',
  'Pyroclast_Attack_Uppercut', 'Pyroclast_Attack_Tail_Sweep', 'Pyroclast_Jump_Takeoff',
  'Pyroclast_Jump_Air', 'Pyroclast_Jump_Land', 'Pyroclast_Dodge_Left', 'Pyroclast_Dodge_Right',
  'Pyroclast_Dodge_Forward', 'Pyroclast_Dodge_Backward', 'Pyroclast_Hit_Recoil', 'Pyroclast_Hit_Launched',
];
const animations = gltf.animations ?? [];
assert.deepEqual(animations.map((a) => a.name), expected, 'La librería 11E debe incluir los 17 clips esperados.');
const jointNames = new Set(gltf.skins[0].joints.map((i) => gltf.nodes[i].name));
const byteSize = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
function readRows(index) {
  const accessor = gltf.accessors[index], view = gltf.bufferViews[accessor.bufferView];
  const components = accessor.type === 'VEC4' ? 4 : accessor.type === 'VEC3' ? 3 : 1;
  const componentBytes = byteSize[accessor.componentType];
  assert.ok(componentBytes, `Tipo de accessor no soportado: ${accessor.componentType}`);
  const stride = view.byteStride ?? components * componentBytes;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const get = (at) => accessor.componentType === 5126 ? binary.readFloatLE(at)
    : accessor.componentType === 5123 ? binary.readUInt16LE(at)
      : accessor.componentType === 5121 ? binary.readUInt8(at) : binary.readUInt32LE(at);
  return Array.from({ length: accessor.count }, (_, row) =>
    Array.from({ length: components }, (_, component) => get(start + row * stride + component * componentBytes)));
}

let totalChannels = 0;
const channelsByClip = new Map();
for (const clip of animations) {
  assert.ok(clip.channels.length >= 10, `${clip.name}: muy pocos canales para una animación corporal completa.`);
  const targets = new Set();
  assert.ok(clip.samplers.length >= clip.channels.length, `${clip.name}: faltan samplers.`);
  for (const channel of clip.channels) {
    const boneName = gltf.nodes[channel.target.node]?.name;
    assert.ok(jointNames.has(boneName), `${clip.name}: destino ${boneName} fuera del armature.`);
    assert.ok(['rotation', 'translation'].includes(channel.target.path), 'Canal glTF inválido.');
    targets.add(boneName);
    const sampler = clip.samplers[channel.sampler];
    assert.ok(sampler, `${clip.name}: sampler inexistente.`);
    const times = readRows(sampler.input).map((row) => row[0]);
    const values = readRows(sampler.output);
    assert.equal(times.length, values.length, `${clip.name}/${boneName}: claves sin pareja.`);
    assert.ok(times.length >= 5, `${clip.name}/${boneName}: faltan claves intermedias.`);
    assert.ok(times.every(Number.isFinite) && values.flat().every(Number.isFinite), `${clip.name}: hay valores no finitos.`);
    for (let i = 1; i < times.length; i++) assert.ok(times[i] > times[i - 1], `${clip.name}: tiempos no crecientes.`);
    if (channel.target.path === 'rotation') {
      for (const q of values) assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-4, `${clip.name}/${boneName}: quaternion no normalizado.`);
    }
    totalChannels++;
  }
  channelsByClip.set(clip.name, targets);
  if (clip.extras?.loop) {
    for (const channel of clip.channels) {
      const values = readRows(clip.samplers[channel.sampler].output);
      assert.ok(values[0].every((v, i) => Math.abs(v - values.at(-1)[i]) < 1e-4), `${clip.name}: loop abierto en ${gltf.nodes[channel.target.node].name}.`);
    }
  }
}

const required = (clip, bones) => {
  const targets = channelsByClip.get(clip);
  for (const bone of bones) assert.ok(targets?.has(bone), `${clip}: falta canal de ${bone}.`);
};
required('Pyroclast_Gait_Heavy_Walk', ['Pelvis', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'UpperArm.L', 'UpperArm.R', 'Chest', 'Tail_Base']);
required('Pyroclast_Gait_Sprint', ['Pelvis', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'UpperArm.L', 'UpperArm.R', 'Chest', 'Tail_Base']);
required('Pyroclast_Jump_Takeoff', ['Pelvis', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'Ankle.L', 'Ankle.R', 'Spine_Lower', 'Chest', 'Tail_Base']);
required('Pyroclast_Jump_Air', ['Pelvis', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'Chest', 'UpperArm.L', 'UpperArm.R', 'Tail_Base']);
required('Pyroclast_Jump_Land', ['Pelvis', 'Knee.L', 'Knee.R', 'Ankle.L', 'Ankle.R', 'Chest']);
for (const name of ['Pyroclast_Dodge_Left', 'Pyroclast_Dodge_Right', 'Pyroclast_Dodge_Forward', 'Pyroclast_Dodge_Backward']) {
  required(name, ['Pelvis', 'Spine_Lower', 'Chest', 'Head', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'UpperArm.L', 'UpperArm.R', 'Tail_Base']);
}
required('Pyroclast_Hit_Recoil', ['Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw', 'UpperArm.L', 'UpperArm.R', 'Hip.L', 'Hip.R']);
required('Pyroclast_Hit_Launched', ['Pelvis', 'Chest', 'Head', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'Tail_Base']);
for (const name of ['Pyroclast_Attack_Heavy_Slam', 'Pyroclast_Attack_Claw_Cross', 'Pyroclast_Attack_Uppercut', 'Pyroclast_Attack_Tail_Sweep']) {
  required(name, ['Pelvis', 'Chest', 'Shoulder.L', 'Shoulder.R', 'UpperArm.L', 'UpperArm.R', 'Forearm.L', 'Forearm.R', 'Hand.L', 'Hand.R']);
}

const manifest = readFileSync(resolve(root, 'src/game/models/pyroclastAnimationManifest.ts'), 'utf8');
const assetManifest = readFileSync(resolve(root, 'src/game/models/productionAssetManifest.ts'), 'utf8');
assert.ok(expected.every((name) => manifest.includes(name)), 'Manifest 11E incompleto.');
assert.ok(assetManifest.includes('sourceRuntimeGlbUrl') && assetManifest.includes('pyroclast_stage11e_runtime.glb') && assetManifest.includes('pyroclast_stage11f_coherent_runtime.glb') && assetManifest.includes("stage: '11F'") && assetManifest.includes('runtimeIntegrated: true'), 'El manifiesto debe conservar 11E como fuente y apuntar al runtime 11F activo.');
console.log(`Pyroclast 11E GLB OK: ${animations.length} clips, ${totalChannels} canales, 40 articulaciones.`);
console.log('Cadenas de locomoción, salto, esquiva, ataque y reacción; quaternions, tiempos y loops comprobados.');
console.log(`Asset ${(statSync(assetPath).size / 1024 / 1024).toFixed(2)} MiB.`);
