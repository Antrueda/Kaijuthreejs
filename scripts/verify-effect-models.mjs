import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const glb = read('public/assets/effects/effects.glb');
const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
const source = ['effectModels', 'projectileVisuals'].map((f) => read(`src/game/render/${f}.ts`).toString()).join('') + read('src/game/engine.ts');

const pieces = new Map(gltf.nodes.map((n) => [n.name, gltf.meshes[n.mesh].primitives[0]]));
const used = new Set(source.match(/'(?:roca|hormigon|hielo)_\d'|'penasco'|'semilla'|'lanza_hielo'/g).map((name) => name.slice(1, -1)));
for (const name of used) assert.ok(pieces.has(name), `effects.glb no tiene ${name}`);
for (const [name, piece] of pieces) {
  const triangles = gltf.accessors[piece.indices].count / 3;
  const limit = name === 'penasco' ? 1200 : 450;
  assert.ok(triangles <= limit, `${name} tiene ${triangles} triángulos; el límite es ${limit}`);
  const { min, max } = gltf.accessors[piece.attributes.POSITION];
  const size = Math.max(...max.map((v, i) => v - min[i]));
  assert.ok(Math.abs(size - 1) < 0.08, `${name} debe medir 1 y mide ${size.toFixed(2)}`);
}
assert.ok(gltf.materials.some((m) => m.name === 'Escombro'), 'Falta el material Escombro');
assert.ok(glb.length < 1_500_000, 'effects.glb pesa demasiado');
for (const arena of ['city', 'beach', 'mountains', 'farm', 'volcano', 'harbor']) {
  assert.ok(read(`public/assets/skies/${arena}.webp`).length < 200_000, `El cielo de ${arena} pesa demasiado`);
}
assert.ok(read('public/assets/effects/crack.webp').length < 60_000, 'La grieta pesa demasiado');
const barrel = read('public/assets/effects/barrel.glb');
assert.ok(barrel.length < 300_000, 'El barril pesa demasiado');
assert.ok(JSON.parse(barrel.subarray(20, 20 + barrel.readUInt32LE(12))).nodes.some((n) => n.name === 'Barrel_01' && 'mesh' in n), 'barrel.glb no tiene Barrel_01');
console.log(`Modelos de efectos OK: ${used.size} piezas usadas, ${(glb.length / 1e6).toFixed(2)} MB.`);
