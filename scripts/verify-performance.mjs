import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const parse = (file) => {
  const glb = read(`public/assets/kaiju/pyroclast/${file}`);
  return JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)));
};
const source = parse('pyroclast_stage11f_11i4_flexible.glb');
const optimized = parse('pyroclast_optimized.glb');
const joints = (gltf) => gltf.skins[0].joints.map((i) => gltf.nodes[i].name);
const clips = (gltf) => gltf.animations.map((a) => `${a.name}:${a.channels.length}`).sort();
const triangles = (gltf) => gltf.meshes.flatMap((m) => m.primitives).reduce((n, p) => n + gltf.accessors[p.indices].count / 3, 0);

assert.equal(optimized.nodes.filter((n) => n.mesh !== undefined).length, 4, 'Pyroclast debe dibujarse en 4 piezas');
assert.deepEqual(joints(optimized), joints(source), 'El esqueleto cambió');
assert.deepEqual(clips(optimized), clips(source), 'Las animaciones cambiaron');
assert.ok(triangles(optimized) < 75000, 'Pyroclast tiene demasiados triángulos');

const engine = read('src/game/engine.ts').toString();
for (const [label, pattern] of [
  ['las sombras se calculan una vez por fotograma', /shadowMap\.autoUpdate = false/],
  ['los reflejos se reparten entre fotogramas', /this\.stepDynamicReflections\(\);/],
  ['las partículas se dibujan agrupadas', /this\.syncInstancedEffects\(\);/],
]) assert.match(engine, pattern, `Falta: ${label}`);
console.log(`Rendimiento OK: 4 piezas, ${triangles(optimized)} triángulos, mismo esqueleto y ${optimized.animations.length} clips.`);
