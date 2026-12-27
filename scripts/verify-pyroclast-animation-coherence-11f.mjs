import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const assetPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11f_coherent_runtime.glb');
const bytes = readFileSync(assetPath);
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
assert.equal(gltf.skins?.[0]?.joints?.length, 40, 'El armature debe conservar 40 articulaciones.');
assert.equal(gltf.animations?.length, 31, 'La librería 11F debe conservar 17 clips e incorporar 14 acciones específicas.');

const expectedNew = [
  'Pyroclast_Attack_Jab', 'Pyroclast_Attack_Lunge', 'Pyroclast_Attack_Finisher', 'Pyroclast_Attack_Airspin',
  'Pyroclast_Grab_Reach', 'Pyroclast_Grab_Hold', 'Pyroclast_Grab_Throw', 'Pyroclast_Grabbed_Struggle',
  'Pyroclast_Pickup_Rubble', 'Pyroclast_Carry_Rubble', 'Pyroclast_Rubble_Throw',
  'Pyroclast_Special_Magma_Meteor', 'Pyroclast_Special_Tectonic_Eruption', 'Pyroclast_Air_Recovery',
];
const animations = gltf.animations;
const byName = new Map(animations.map((clip) => [clip.name, clip]));
for (const name of expectedNew) assert.ok(byName.has(name), `Falta clip de acción: ${name}`);
const jointNames = new Set(gltf.skins[0].joints.map((index) => gltf.nodes[index]?.name));
const byteSize = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 };
function readRows(index) {
  const accessor = gltf.accessors[index], view = gltf.bufferViews[accessor.bufferView];
  const components = accessor.type === 'VEC4' ? 4 : accessor.type === 'VEC3' ? 3 : 1;
  const componentBytes = byteSize[accessor.componentType];
  const stride = view.byteStride ?? components * componentBytes;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const get = (at) => accessor.componentType === 5126 ? binary.readFloatLE(at)
    : accessor.componentType === 5123 ? binary.readUInt16LE(at)
      : accessor.componentType === 5121 ? binary.readUInt8(at) : binary.readUInt32LE(at);
  return Array.from({ length: accessor.count }, (_, row) =>
    Array.from({ length: components }, (_, component) => get(start + row * stride + component * componentBytes)));
}

let totalChannels = 0;
const clipMotionRadians = new Map();
for (const clip of animations) {
  assert.ok(clip.channels.length >= 10, `${clip.name}: debe ser una pose corporal articulada.`);
  const directTargets = [...new Set(clip.channels.map((channel) => gltf.nodes[channel.target.node]?.name).filter(Boolean))];
  assert.deepEqual([...(clip.extras?.jointTargets ?? [])].sort(), [...directTargets].sort(), `${clip.name}: extras.jointTargets no coincide con los canales.`);
  let maxClipAngularMotion = 0;
  for (const channel of clip.channels) {
    const targetName = gltf.nodes[channel.target.node]?.name;
    assert.ok(jointNames.has(targetName), `${clip.name}: canal fuera del armature (${targetName}).`);
    assert.ok(['rotation', 'translation'].includes(channel.target.path), `${clip.name}: path de canal inválido.`);
    const sampler = clip.samplers[channel.sampler];
    assert.ok(sampler, `${clip.name}: sampler inexistente.`);
    const times = readRows(sampler.input).map((row) => row[0]);
    const values = readRows(sampler.output);
    assert.equal(times.length, values.length, `${clip.name}/${targetName}: claves desparejadas.`);
    assert.ok(times.length >= 5, `${clip.name}/${targetName}: necesita anticipación, acción y recuperación.`);
    assert.ok(times.every(Number.isFinite) && values.flat().every(Number.isFinite), `${clip.name}: valores no finitos.`);
    for (let i = 1; i < times.length; i++) assert.ok(times[i] > times[i - 1], `${clip.name}: tiempos no crecientes.`);
    if (channel.target.path === 'rotation') {
      for (const q of values) assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-4, `${clip.name}/${targetName}: quaternion no normalizado.`);
      const base = values[0];
      for (const q of values) {
        const dot = Math.min(1, Math.abs(q.reduce((sum, component, index) => sum + component * base[index], 0)));
        maxClipAngularMotion = Math.max(maxClipAngularMotion, 2 * Math.acos(dot));
      }
    }
    totalChannels++;
  }
  clipMotionRadians.set(clip.name, maxClipAngularMotion);
  if (clip.extras?.loop) {
    for (const channel of clip.channels) {
      const values = readRows(clip.samplers[channel.sampler].output);
      assert.ok(values[0].every((value, i) => Math.abs(value - values.at(-1)[i]) < 1e-4), `${clip.name}: loop abierto en ${gltf.nodes[channel.target.node].name}.`);
    }
  }
}

for (const name of expectedNew) {
  const clip = byName.get(name);
  const minimumMotion = clip.extras?.loop ? 0.02 : 0.10;
  assert.ok((clipMotionRadians.get(name) ?? 0) > minimumMotion, `${name}: el clip parece una pose casi estática; revisar conversión de quaternions.`);
}

const requires = (clipName, requiredBones) => {
  const clip = byName.get(clipName);
  const targets = new Set((clip?.extras?.jointTargets ?? []));
  for (const bone of requiredBones) assert.ok(targets.has(bone), `${clipName}: falta articulación ${bone}.`);
};
requires('Pyroclast_Grab_Reach', ['Pelvis', 'Spine_Lower', 'Chest', 'Neck', 'Head', 'Shoulder.L', 'Shoulder.R', 'UpperArm.L', 'UpperArm.R', 'Forearm.L', 'Forearm.R']);
requires('Pyroclast_Grab_Hold', ['Pelvis', 'Spine_Lower', 'Chest', 'Head', 'UpperArm.L', 'UpperArm.R', 'Forearm.L', 'Forearm.R']);
requires('Pyroclast_Grab_Throw', ['Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Head', 'UpperArm.L', 'UpperArm.R', 'Forearm.L', 'Forearm.R']);
requires('Pyroclast_Pickup_Rubble', ['Pelvis', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'Chest', 'UpperArm.L', 'UpperArm.R']);
requires('Pyroclast_Carry_Rubble', ['Pelvis', 'Chest', 'UpperArm.L', 'UpperArm.R', 'Forearm.L', 'Forearm.R']);
requires('Pyroclast_Special_Magma_Meteor', ['Pelvis', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'Chest', 'Head', 'UpperArm.L', 'UpperArm.R']);
requires('Pyroclast_Special_Tectonic_Eruption', ['Pelvis', 'Hip.L', 'Hip.R', 'Knee.L', 'Knee.R', 'Spine_Lower', 'Spine_Upper', 'Chest', 'UpperArm.L', 'UpperArm.R']);

const parseTrackTarget = (trackName) => {
  const bracketMatch = trackName.match(/bones\[([^\]]+)\]/);
  const suffix = /\.(?:quaternion|position|scale)$/;
  return bracketMatch?.[1] ?? (suffix.test(trackName) ? trackName.replace(suffix, '') : null);
};
for (const name of ['Shoulder.L', 'Shoulder.R', 'Hip.L', 'Finger3.R', 'Tail_Tip']) {
  assert.equal(parseTrackTarget(`${name}.quaternion`), name, `No se reconoce el joint con nombre ${name}.`);
}

const runtime = read('src/game/animation/pyroclastRuntime.ts');
const manifest = read('src/game/models/pyroclastAnimationManifest.ts');
const production = read('src/game/models/productionAssetManifest.ts');
assert.ok(runtime.includes('pyroclast_stage11f_coherent_runtime.glb'), 'El runtime no carga el GLB 11F.');
assert.ok(runtime.includes('getPerformanceOverlayStrength') && runtime.includes('applyPyroclastPerformance(\n      this.bones,'), 'El overlay coordinado debe alcanzar toda la cadena corporal.');
assert.ok(runtime.includes('this.capturePreOverlayPose()') && runtime.includes('this.restorePreOverlayPose()'), 'El overlay completo debe reconstruirse desde la pose base para evitar acumulación.');
assert.ok(runtime.includes('this.currentAction?.setEffectiveTimeScale(') && runtime.includes('foot cadence follows real movement speed'), 'El tiempo del ciclo de marcha debe actualizarse con la velocidad real, sin reiniciar el clip.');
assert.ok(runtime.includes('const squashWeight = 0.72') && runtime.includes('1 + (frame.squashX - 1) * squashWeight'), 'El squash visual del GLB debe estar atenuado para evitar deformaciones excesivas.');
const builder = read('scripts/build-pyroclast-stage11f.mjs');
assert.ok(builder.includes("const R = (bone, keys) => ({ bone, path: 'rotation', values: keys });") && builder.includes('track.values.map(quatDeg)'), 'Las rotaciones nuevas deben convertirse de grados a quaternion exactamente una vez.');
const updateBody = runtime.slice(runtime.indexOf('public update(frame:'), runtime.indexOf('public dispose()'));
const restoreAt = updateBody.indexOf('this.restorePreOverlayPose()');
const mixerAt = updateBody.indexOf('this.mixer.update(');
const captureAt = updateBody.indexOf('this.capturePreOverlayPose()');
const overlayAt = updateBody.indexOf('applyPyroclastPerformance(');
assert.ok(restoreAt >= 0 && restoreAt < mixerAt && mixerAt < captureAt && captureAt < overlayAt, 'Orden de mezcla/overlay inválido: se acumularían transformaciones.');
assert.equal((updateBody.match(/this\.mixer\.update\(/g) ?? []).length, 1, 'El mixer debe avanzar exactamente una vez por frame.');
assert.ok(!/this\.currentAction\.time\s*=/.test(updateBody), 'No se debe forzar manualmente el tiempo de la animación después del mixer.');
assert.ok(runtime.indexOf('if (frame.isGrabbed)') < runtime.indexOf("if (frame.attackActive && frame.attackPose === 'grab')"), 'El estado de víctima agarrada debe interrumpir ataques residuales.');
for (const name of expectedNew) assert.ok(runtime.includes(name) || manifest.includes(name), `El clip ${name} no está registrado en runtime/manifest.`);
assert.ok(production.includes('pyroclast_stage11f_coherent_runtime.glb') && production.includes("stage: '11F'"), 'El asset manifest no apunta a 11F.');
assert.ok(manifest.includes("additiveMotionPolicy:") && manifest.includes("stage: '11F'"), 'El manifiesto 11F no documenta la política de mezcla.');

console.log(`Pyroclast 11F coherence OK: ${animations.length} clips, ${totalChannels} canales, 40 articulaciones, 14 acciones específicas adicionales con amplitud rotacional válida.`);
console.log('Metadatos de joint ownership, loops, quaternions, cadenas de agarre/especiales, orden de mixer y overlay sin doble animación verificados.');
console.log(`Asset ${(statSync(assetPath).size / 1024 / 1024).toFixed(2)} MiB.`);
