import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const arenas = read('src/game/arenas.ts').toString().split(/\n  \{\n    id: /).slice(1);
let checked = 0;
for (const arena of arenas) {
  const url = arena.match(/modelUrl: '([^']+)'/)?.[1];
  if (!url) continue;
  const structures = arena.match(/\{ x: .*shape: .*\}/g);
  const models = structures.map((line) => line.match(/model: '([^']+)'/)?.[1]);
  assert.ok(models.every(Boolean), `${url}: hay edificios sin model`);
  const glb = read(`public${url}`);
  const gltf = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
  const names = new Set(gltf.nodes.map((node) => node.name));
  const wanted = ['suelo', 'fondo', ...models.flatMap((m) => ['_0', '_1', '_2', '_escombros'].map((s) => m + s))];
  assert.deepEqual(wanted.filter((name) => !names.has(name)), [], `${url}: faltan piezas`);
  // Un corte fallido en Blender puede borrar casi todo el edificio dañado.
  const triangles = (name) => {
    const node = gltf.nodes.find((n) => n.name === name);
    const meshes = [node, ...(node.children ?? []).map((c) => gltf.nodes[c])].filter((n) => n.mesh !== undefined);
    return meshes.flatMap((n) => gltf.meshes[n.mesh].primitives).reduce((sum, p) => sum + gltf.accessors[p.indices].count / 3, 0);
  };
  for (const m of models) for (const s of ['_1', '_2']) assert.ok(triangles(m + s) > triangles(`${m}_0`) * 0.5, `${url}: ${m}${s} está casi vacío`);
  assert.ok(glb.length < 9e6, `${url} pesa demasiado`);
  checked += 1;
}
assert.ok(checked > 0, 'Ningún escenario usa modelos');
console.log(`Escenarios con modelos OK: ${checked}.`);
