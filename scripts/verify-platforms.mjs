// Platforms: they hold, block and carry as drawn, leave spawn points and barrels free, and match the Blender nodes.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const load = async (path) => {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
};
const { createPlatforms, stepPlatforms, trainArrival, findPlatformSupport, findPlatformWall, findPlatformHit } = await load('src/game/platforms.ts');
const { ARENAS } = await load('src/game/arenas.ts');

const block = { x: 0, z: 0, width: 4, depth: 4, top: 3, style: 'rock' };
const [solid] = createPlatforms([block]);
const [deck] = createPlatforms([{ ...block, thin: true }]);
assert.equal(findPlatformSupport([solid], { x: 0, y: 3, z: 0 }), solid);
assert.equal(findPlatformSupport([solid], { x: 0, y: 1, z: 0 }), null, 'desde abajo no se sube de golpe');
assert.equal(findPlatformWall([solid], { x: -2.5, y: 0, z: 0.4 }).x, -2.95, 'el lateral empuja hacia fuera');
assert.equal(findPlatformWall([deck], { x: -1.5, y: 0, z: 0 }), null, 'las finas se atraviesan');
assert.equal(findPlatformHit([deck], { x: 0, y: 2, z: 0 }, 1.5), null, 'un disparo pasa por debajo de una fina');
assert.equal(findPlatformHit([deck], { x: 0, y: 2.9, z: 0 }, 3.2), deck);

const [lift] = createPlatforms([{ ...block, move: { y: 2, period: 4 } }]);
stepPlatforms([lift], 1);
assert.ok(Math.abs(lift.y - 5) < 1e-9 && Math.abs(lift.dy - 2) < 1e-9);

const spec = { x: 0, z: -15, width: 3, depth: 28, top: 7.7, drop: 2.7, style: 'metal', pass: { reach: 86, seconds: 10, period: 20 } };
const [train] = createPlatforms([spec]);
assert.equal(train.z, -15, 'aparcado mientras no hay pelea');
const at = (time) => stepPlatforms([train], time);
at(5);
assert.ok(train.z === -86 && train.dz === 0 && trainArrival(train, 0) === null, 'espera en el túnel');
at(14.9); at(15);
assert.ok(Math.abs(train.z) < 1e-9 && Math.abs(train.dz - 1.72) < 1e-9, 'cruza por el centro y lleva a quien va encima');
assert.ok(Math.abs(trainArrival(train, 31.2) - 1) < 1e-9, 'avisa un segundo antes');
assert.ok(findPlatformWall([train], { x: 0, y: 5, z: 14 }), 'golpea a quien está en la vía');
assert.equal(findPlatformWall([train], { x: 0, y: 1, z: 0 }), null, 'por debajo del viaducto se pasa');
assert.equal(findPlatformHit([train], { x: 0, y: 1, z: 0 }, 1.2), null, 'un disparo pasa por debajo');
assert.equal(findPlatformSupport([train], { x: 0, y: 7.7, z: 0 }), train, 'el techo se pisa');
at(19.99); at(20.01);
assert.ok(train.z === -86 && train.dz === 0, 'la vuelta al primer túnel no arrastra a nadie');
at(15); stepPlatforms([train], 15.02, false);
assert.ok(train.z === -15 && train.dz === 0, 'sin eventos se queda aparcado');

const JUMP = 12.6 ** 2 / (2 * 21.56) + (12.6 * 0.94) ** 2 / (2 * 21.56); // slowest jumper, double jump
const SPAWNS = [[-9.5, 2], [9.5, 2], [0, 2]];
for (const arena of ARENAS) {
  assert.ok(arena.platforms.length >= 6, `${arena.id}: pocas plataformas`);
  const [blastW, blastD] = arena.blast ?? [42, 42];
  const platforms = createPlatforms(arena.platforms);
  const reachable = new Set();
  for (const p of platforms) {
    for (let t = 0; t < 1; t += 0.05) {
      if (p.spec.move) stepPlatforms([p], t * p.spec.move.period);
      const name = `${arena.id} (${p.spec.x}, ${p.spec.z})`;
      assert.ok(Math.abs(p.x) + p.spec.width / 2 < blastW + 2 && Math.abs(p.z) + p.spec.depth / 2 < blastD, `${name}: fuera de los límites`);
      if (p.y - JUMP < 0) reachable.add(p);
      if (p.spec.thin) continue;
      const free = (x, z, r) => Math.abs(x - p.x) >= p.spec.width / 2 + r || Math.abs(z - p.z) >= p.spec.depth / 2 + r;
      for (const [x, z] of SPAWNS) assert.ok(free(x, z, 0.95) || (x === 0), `${name}: tapa un punto de salida`);
      for (const h of arena.hazards) assert.ok(free(h.x, h.z, 1), `${name}: tapa un barril`);
    }
  }
  assert.ok(reachable.size >= 5, `${arena.id}: casi nada alcanzable desde el suelo`);
  if (!arena.modelUrl) continue;
  const glb = readFileSync(new URL(`../public${arena.modelUrl}`, import.meta.url));
  const names = new Set(JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12))).nodes.map((n) => n.name));
  for (const name of ['plataformas', ...arena.platforms.map((p) => p.model).filter(Boolean)]) assert.ok(names.has(name), `${arena.id}: falta ${name}`);
  for (const p of arena.platforms) assert.equal(Boolean(p.move || p.pass), Boolean(p.model), `${arena.id}: una plataforma móvil necesita model`);
}
console.log(`Plataformas OK en ${ARENAS.length} escenarios.`);
