import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const path = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11d_animated.glb');
const bytes = readFileSync(path);
assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'Cabecera GLB incorrecta.');
assert.equal(bytes.readUInt32LE(4), 2, 'Se esperaba GLB 2.0.');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'Longitud GLB incorrecta.');
let offset = 12, gltf, binary;
while (offset < bytes.length) {
  const length = bytes.readUInt32LE(offset), type = bytes.readUInt32LE(offset + 4); offset += 8;
  const chunk = bytes.subarray(offset, offset + length); offset += length;
  if (type === 0x4e4f534a) gltf = JSON.parse(chunk.toString('utf8').trim());
  if (type === 0x004e4942) binary = chunk;
}
assert.ok(gltf && binary, 'Faltan chunks GLB.');
assert.equal(gltf.skins?.[0]?.joints?.length, 40, 'El armature debe conservar 40 joints.');
const animations = gltf.animations ?? [];
const expected = [
  'Pyroclast_Idle_Threat', 'Pyroclast_Gait_Heavy_Walk', 'Pyroclast_Gait_Sprint',
  'Pyroclast_Roar_Threat', 'Pyroclast_Attack_Heavy_Slam', 'Pyroclast_Attack_Claw_Cross',
  'Pyroclast_Attack_Uppercut', 'Pyroclast_Attack_Tail_Sweep',
];
assert.deepEqual(animations.map((a) => a.name), expected, 'La librería debe incluir los ocho clips 11D en orden.');
const nodeNames = new Set(gltf.nodes.map((n) => n.name).filter(Boolean));
const componentBytes = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
function readAccessor(index) {
  const a = gltf.accessors[index], view = gltf.bufferViews[a.bufferView];
  const comps = a.type === 'VEC4' ? 4 : a.type === 'VEC3' ? 3 : 1;
  const size = componentBytes[a.componentType];
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const stride = view.byteStride ?? size * comps;
  const values = [];
  for (let i = 0; i < a.count; i++) {
    const row = [];
    for (let c = 0; c < comps; c++) row.push(binary.readFloatLE(start + i * stride + c * size));
    values.push(row);
  }
  return values;
}
let channelCount = 0;
for (const animation of animations) {
  assert.ok(animation.channels.length >= 10, `${animation.name} tiene muy pocos canales.`);
  assert.equal(animation.channels.length, animation.samplers.length, `${animation.name}: sampler/canal desalineado.`);
  for (const channel of animation.channels) {
    const target = gltf.nodes[channel.target.node]?.name;
    assert.ok(nodeNames.has(target), `${animation.name}: nodo objetivo inexistente.`);
    assert.ok(gltf.skins[0].joints.some((joint) => gltf.nodes[joint].name === target), `${animation.name}: ${target} no pertenece al armature.`);
    assert.ok(['rotation', 'translation'].includes(channel.target.path), 'Propiedad de animación no admitida.');
    const sampler = animation.samplers[channel.sampler];
    const times = readAccessor(sampler.input).map((v) => v[0]);
    const values = readAccessor(sampler.output);
    assert.equal(times.length, values.length, `${animation.name}/${target}: claves sin pareja.`);
    assert.ok(times.length >= 5, `${animation.name}/${target}: hacen falta más claves para una animación expresiva.`);
    assert.ok(times.every(Number.isFinite) && values.flat().every(Number.isFinite), 'Hay valores de animación no finitos.');
    for (let i = 1; i < times.length; i++) assert.ok(times[i] > times[i - 1], 'Los tiempos deben ser estrictamente crecientes.');
    if (channel.target.path === 'rotation') {
      for (const q of values) {
        const norm = Math.hypot(...q);
        assert.ok(Math.abs(norm - 1) < 1e-4, `${animation.name}/${target}: quaternion no normalizado (${norm}).`);
      }
    }
    channelCount++;
  }
  assert.equal(animation.samplers.every((s) => s.interpolation === 'LINEAR'), true, `${animation.name}: interpolación inesperada.`);
  if (animation.extras?.loop) {
    for (const channel of animation.channels) {
      const sampler = animation.samplers[channel.sampler];
      const values = readAccessor(sampler.output);
      assert.ok(values[0].every((v, i) => Math.abs(v - values.at(-1)[i]) < 1e-4), `${animation.name}: clip loop no cierra en ${gltf.nodes[channel.target.node].name}.`);
    }
  }
}
const manifest = readFileSync(resolve(root, 'src/game/models/pyroclastAnimationManifest.ts'), 'utf8');
assert.ok(expected.every((name) => manifest.includes(name)), 'Manifest de animación incompleto.');
const assetManifest = readFileSync(resolve(root, 'src/game/models/productionAssetManifest.ts'), 'utf8');
assert.ok(assetManifest.includes('pyroclast_stage11e_runtime.glb') && assetManifest.includes('pyroclast_stage11f_coherent_runtime.glb') && assetManifest.includes("stage: '11F'") && assetManifest.includes('runtimeIntegrated: true'), 'El manifiesto actual debe conservar 11E como fuente histórica y apuntar al runtime 11F.');
console.log(`Pyroclast 11D GLB OK: ${animations.length} clips, ${channelCount} canales, 40 joints, ${(statSync(path).size / 1024 / 1024).toFixed(2)} MiB.`);
console.log('Tiempos crecientes, quaternions normalizados, destinos del armature y loops cerrados verificados.');
