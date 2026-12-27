import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const assetPath = resolve(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11a_blockout.glb');
const bytes = readFileSync(assetPath);
assert.ok(bytes.length > 100_000, 'El GLB de Pyroclast parece incompleto.');
assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'Cabecera GLB inválida.');
assert.equal(bytes.readUInt32LE(4), 2, 'Se esperaba GLB versión 2.');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'La longitud GLB no coincide.');

const jsonLength = bytes.readUInt32LE(12);
const jsonType = bytes.readUInt32LE(16);
assert.equal(jsonType, 0x4e4f534a, 'El primer chunk GLB debe ser JSON.');
const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
assert.ok((gltf.meshes?.length ?? 0) >= 140, 'Faltan piezas del modelo separado.');
assert.ok((gltf.materials?.length ?? 0) >= 4, 'Faltan materiales PBR.');
const names = new Set((gltf.nodes ?? []).map((node) => node.name).filter(Boolean));
for (const expected of [
  'Torso_Sculpted_Base', 'Chest_Basalt_Carapace', 'Skull_Main', 'Lower_Jaw_Hinge',
  'Left_Thigh_Muscle', 'Right_Thigh_Muscle', 'Dorsal_Spine_1', 'Tail_Segment_1',
]) {
  assert.ok(names.has(expected), `Falta la pieza semántica ${expected}.`);
}
assert.ok(gltf.materials.some((material) => material.emissiveFactor?.[0] > 0.5), 'Falta el material emisivo de magma.');

const stat = statSync(assetPath);
console.log(`Model 11A OK: ${gltf.meshes.length} mallas, ${gltf.materials.length} materiales, ${(stat.size / 1024 / 1024).toFixed(2)} MB.`);
console.log('GLB 2.0, piezas anatómicas y materiales PBR verificados.');
