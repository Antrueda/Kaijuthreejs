import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const contactSource = readFileSync(new URL('../src/game/combat/impactContact.ts', import.meta.url), 'utf8');
const debugSource = readFileSync(new URL('../src/game/combat/impactDebug.ts', import.meta.url), 'utf8');
const modelSource = readFileSync(new URL('../src/game/kaijuModels.ts', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');

const compiled = ts.transpileModule(contactSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const contactModule = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const { resolveKaijuContactPoint } = contactModule;
const identity = { x: 0, y: 0, z: 0, w: 1 };
const mkVolume = (part, zone, side, center, radius, quaternion = identity) => ({
  part, zone, side, center, radius, quaternion,
});
const origin = { x: 0, y: 0, z: 0 };

const armHit = resolveKaijuContactPoint(
  { x: 1.42, y: 1.86, z: 1.08 }, origin, 0, 'mecha_kong', { x: 1, y: 1, z: 1 },
  [mkVolume('leftArm', 'torso', -1, { x: 1.42, y: 1.9, z: 0.42 }, { x: 0.48, y: 0.68, z: 0.42 })],
);
assert.equal(armHit.part, 'leftArm', 'un impacto sobre el brazo debe identificar esa extremidad');
assert.equal(armHit.side, -1, 'el brazo izquierdo debe conservar su lateralidad');
assert.ok(armHit.distance < 0.25, 'el punto del brazo debe quedar cerca de la superficie anatómica');

const legHit = resolveKaijuContactPoint(
  { x: 0.48, y: 0.44, z: 0.9 }, origin, 0, 'frost_yeti', { x: 1, y: 1, z: 1 },
  [mkVolume('rightLeg', 'lower', 1, { x: 0.48, y: 0.43, z: 0.05 }, { x: 0.43, y: 0.57, z: 0.45 })],
);
assert.equal(legHit.part, 'rightLeg', 'un impacto bajo debe poder identificar una pierna concreta');
assert.equal(legHit.zone, 'lower');

const tailHit = resolveKaijuContactPoint(
  { x: 0.08, y: 1.05, z: -1.95 }, origin, 0, 'pyroclast', { x: 1, y: 1, z: 1 },
  [mkVolume('tail', 'lower', 1, { x: 0, y: 1.0, z: -1.15 }, { x: 0.25, y: 0.24, z: 0.78 })],
);
assert.equal(tailHit.part, 'tail', 'la cola debe ser una región independiente');

const qQuarterTurn = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
const wingHit = resolveKaijuContactPoint(
  { x: -0.1, y: 2.15, z: -1.0 }, origin, 0, 'cyber_drake', { x: 1, y: 1, z: 1 },
  [mkVolume('leftWing', 'torso', -1, { x: 0, y: 2.15, z: -0.5 }, { x: 0.9, y: 0.24, z: 0.18 }, qQuarterTurn)],
);
assert.equal(wingHit.part, 'leftWing', 'las alas deben aceptar volúmenes orientados');
assert.ok(Math.abs(Math.hypot(wingHit.normal.x, wingHit.normal.y, wingHit.normal.z) - 1) < 1e-6);

const tentacleHit = resolveKaijuContactPoint(
  { x: -0.25, y: 2.0, z: 1.15 }, origin, 0, 'abyss_kraken', { x: 1, y: 1, z: 1 },
  [mkVolume('tentacle', 'torso', -1, { x: -0.25, y: 2.0, z: 0.75 }, { x: 0.15, y: 0.22, z: 0.16 })],
);
assert.equal(tentacleHit.part, 'tentacle', 'los tentáculos deben poder detectarse individualmente');

const legacy = resolveKaijuContactPoint({ x: 0, y: 1.8, z: 2.4 }, origin, 0, 'pyroclast');
assert.equal(legacy.part, 'torso', 'la API anterior debe mantener compatibilidad para llamadas sin volúmenes dinámicos');
assert.equal(legacy.zone, 'torso');

const staticChecks = [
  ['los seis perfiles incluyen radios diferenciados de brazos y piernas', /pyroclast:[\s\S]*arm: \[0\.39[\s\S]*mecha_kong:[\s\S]*arm: \[0\.47[\s\S]*bramble_titan:[\s\S]*cyber_drake:[\s\S]*frost_yeti:[\s\S]*abyss_kraken:/],
  ['los volúmenes se transforman desde la matriz mundial de cada pivote', /applyMatrix4\(anchor\.matrixWorld\)[\s\S]*getWorldScale[\s\S]*getWorldQuaternion/],
  ['brazos y piernas usan los pivotes animados', /pushVolume\(rig\.leftArm[\s\S]*pushVolume\(rig\.rightArm[\s\S]*pushVolume\(rig\.leftLeg[\s\S]*pushVolume\(rig\.rightLeg/],
  ['cola y alas tienen volúmenes propios', /if \(rig\.tail\)[\s\S]*'tail'[\s\S]*if \(rig\.wings\)[\s\S]*'leftWing'[\s\S]*'rightWing'/],
  ['el Kraken expone las cadenas articuladas a colisiones', /tentacleJoints: THREE\.Group\[\]\[\][\s\S]*tentacleJoints\.push\(joints\)/],
  ['cada segmento tentacular tiene su propio volumen', /rig\.tentacleJoints\.forEach[\s\S]*'tentacle'/],
  ['los hurt volumes dinámicos llegan al resolvedor anatómico', /this\.collectFighterHurtVolumes\(target\)/],
  ['el modo F3 visualiza volúmenes dinámicos del rig', /updateImpactDebugAnatomyVolumes\(fighter\.impactDebugRig, this\.collectFighterHurtVolumes\(fighter\)\)/],
  ['la depuración libera las geometrías de volúmenes auxiliares', /for \(const mesh of debugRig\.anatomyVolumes\)[\s\S]*mesh\.geometry\.dispose\(\)/],
  ['el contacto devuelve parte anatómica además de zona', /part: ImpactAnatomicalPart[\s\S]*zone: ImpactZone[\s\S]*candidate: KaijuContactPoint/],
];
for (const [label, pattern] of staticChecks) {
  assert.match(contactSource + '\n' + debugSource + '\n' + modelSource + '\n' + engine, pattern, `Falta: ${label}`);
}

console.log(`Anatomical hurtboxes 10I OK: ${6 + staticChecks.length} comprobaciones (${6} geométricas + ${staticChecks.length} integración).`);
