import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const contactSource = readFileSync(new URL('../src/game/combat/impactContact.ts', import.meta.url), 'utf8');
const reactionSource = readFileSync(new URL('../src/game/combat/impactReaction.ts', import.meta.url), 'utf8');

// Compile the pure contact resolver in-memory so this verification also tests its geometry.
const compiled = ts.transpileModule(contactSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const contactModule = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const { resolveKaijuContactPoint } = contactModule;
const origin = { x: 0, y: 0, z: 0 };

const head = resolveKaijuContactPoint({ x: 0, y: 3.7, z: 2.4 }, origin, 0, 'pyroclast');
assert.equal(head.zone, 'head', 'el ataque elevado debe registrar contacto en la cabeza');
assert.ok(head.point.y > 2.4 && head.point.z > 0, 'el punto de contacto de cabeza debe estar en la superficie frontal');

const torso = resolveKaijuContactPoint({ x: 0, y: 1.8, z: 2.4 }, origin, 0, 'pyroclast');
assert.equal(torso.zone, 'torso', 'el ataque a media altura debe registrar contacto en el torso');

const nearSurface = resolveKaijuContactPoint({ x: 0, y: 1.55, z: 3.0 }, origin, 0, 'pyroclast');
const farSurface = resolveKaijuContactPoint({ x: 0, y: 1.55, z: 5.0 }, origin, 0, 'pyroclast');
assert.ok(nearSurface.distance < farSurface.distance, 'la distancia de contacto debe crecer al alejar el ataque');
assert.ok(nearSurface.distance < 2.62 && farSurface.distance > 2.62, 'el alcance puede comprobarse contra la superficie anatómica');

const lower = resolveKaijuContactPoint({ x: 0, y: 0.35, z: 2.4 }, origin, 0, 'pyroclast');
assert.equal(lower.zone, 'lower', 'el ataque bajo debe registrar contacto en la zona inferior');

const left = resolveKaijuContactPoint({ x: -2, y: 1.5, z: 1.5 }, origin, 0, 'pyroclast');
const right = resolveKaijuContactPoint({ x: 2, y: 1.5, z: 1.5 }, origin, 0, 'pyroclast');
assert.equal(left.side, -1, 'el contacto del costado izquierdo debe conservar su lateralidad');
assert.equal(right.side, 1, 'el contacto del costado derecho debe conservar su lateralidad');
assert.ok(left.normal.x < 0 && right.normal.x > 0, 'la normal de contacto debe apuntar hacia fuera');

const rotated = resolveKaijuContactPoint(
  { x: 5, y: 1.8, z: -4 },
  { x: 5, y: 0, z: -2 },
  Math.PI / 2,
  'mecha_kong',
);
assert.ok(Number.isFinite(rotated.point.x) && Number.isFinite(rotated.point.z), 'el contacto rotado debe permanecer finito');
assert.ok(Math.abs(Math.hypot(rotated.normal.x, rotated.normal.y, rotated.normal.z) - 1) < 1e-6, 'la normal rotada debe estar normalizada');

const scaled = resolveKaijuContactPoint(
  { x: 0, y: 3.7, z: 3 }, origin, 0, 'frost_yeti', { x: 1.18, y: 1.18, z: 1.18 },
);
assert.ok(scaled.point.y > head.point.y, 'la escala del rig debe desplazar proporcionalmente el punto anatómico');
assert.ok([head, torso, lower, left, right, rotated, scaled].every((hit) =>
  Number.isFinite(hit.distance) && Number.isFinite(hit.point.x) && Number.isFinite(hit.point.y) && Number.isFinite(hit.point.z)
), 'todos los resultados deben ser finitos');

const staticChecks = [
  ['los hurt volumes definen cabeza, torso y zona inferior', /BASE_HURT_VOLUMES[\s\S]*zone: 'head'[\s\S]*zone: 'torso'[\s\S]*zone: 'lower'/],
  ['la resolución considera especie, yaw y escala del rig', /resolveKaijuContactPoint\([\s\S]*targetYaw[\s\S]*speciesId[\s\S]*targetScale/],
  ['los puntos de contacto se transforman a coordenadas mundiales', /worldSurface[\s\S]*targetOrigin\.x \+ worldSurface\.x/],
  ['se calcula una normal de superficie', /const gradient = \{[\s\S]*worldNormal/],
  ['el motor conecta las escalas actuales del rig', /private resolveFighterContact[\s\S]*rootScale\.x \* bodyScale\.x/],
  ['el ataque cuerpo a cuerpo usa su centro de ataque', /resolveFighterContact\(attackCenter, cand\)/],
  ['los ataques pesados y especiales también envían contacto', /resolveFighterContact\(hitPos, other\)/],
  ['la colisión cuerpo a cuerpo valida distancia contra el hurt volume', /const contact = this\.resolveFighterContact\(attackCenter, cand\)[\s\S]{0,280}contact\.distance <= contactReach/],
  ['los proyectiles realizan una preselección barata y validación anatómica', /coarseDistance > 1\.9 \+ p\.radius[\s\S]{0,180}projectileContact\.distance <= 0\.62 \+ p\.radius/],
  ['los proyectiles registran su posición de impacto', /resolveFighterContact\(p\.pos, f\)/],
  ['la reacción prioriza la zona física recibida', /contactZone: contact\?\.zone/],
  ['los efectos de impacto se generan en el punto de contacto', /this\.spawnBurst\([\s\S]{0,80}impactPoint/],
  ['la coordenada de contacto se usa en la cámara de impacto', /triggerKillCam\(impactPoint, 'impact'\)/],
  ['el daño y el knockback mantienen su cálculo independiente del contacto', /const kbSpeed = calculateKnockbackSpeed/],
];
for (const [label, pattern] of staticChecks) {
  assert.match(contactSource + '\n' + reactionSource + '\n' + engine, pattern, `Falta: ${label}`);
}

console.log(`Impact contact 10G OK: ${13 + staticChecks.length} comprobaciones (13 geométricas + ${staticChecks.length} integración).`);
