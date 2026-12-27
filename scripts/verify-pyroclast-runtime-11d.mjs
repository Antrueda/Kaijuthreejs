import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import ts from 'typescript';
import * as THREE from 'three';

const root = resolve(new URL('..', import.meta.url).pathname);
const sourcePath = resolve(root, 'src/game/animation/pyroclastCinematic.ts');
const tempPath = resolve(root, 'src/game/animation/.pyroclastCinematic.verify.mjs');
const engineSource = readFileSync(resolve(root, 'src/game/engine.ts'), 'utf8');
assert.ok(engineSource.includes("from './animation/pyroclastCinematic'"), 'El motor no importa la capa cinematográfica.');
assert.ok(engineSource.includes('applyPyroclastCinematicBody('), 'El motor no aplica la animación corporal Pyroclast.');
assert.ok(engineSource.includes('pyroclastTailAccent(') && engineSource.includes('pyroclastJawAccent('), 'Faltan acentos de cola o mandíbula.');
const source = readFileSync(sourcePath, 'utf8');
for (const key of ['leftPlant','rightPlant','case \'heavy\'','case \'uppercut\'','case \'sweep\'','case \'finisher\'','follow','settle']) {
  assert.ok(source.includes(key), `Falta el comportamiento cinematográfico ${key}.`);
}
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
writeFileSync(tempPath, compiled);
try {
  const motion = await import(`${pathToFileURL(tempPath).href}?v=${Date.now()}`);
  const makeRig = () => ({
    bodyGroup: new THREE.Group(), leftLeg: new THREE.Group(), rightLeg: new THREE.Group(),
    leftArm: new THREE.Group(), rightArm: new THREE.Group(), headGroup: new THREE.Group(),
    jawGroup: new THREE.Group(), tail: new THREE.Group(),
  });
  const gaitRig = makeRig();
  motion.applyPyroclastCinematicBody(gaitRig, 0.72, 0.95, 0.9, 'none', 0, false, 1);
  assert.notEqual(gaitRig.leftLeg.rotation.x, gaitRig.rightLeg.rotation.x, 'La zancada debe ser asimétrica.');
  assert.notEqual(gaitRig.leftArm.rotation.x, gaitRig.rightArm.rotation.x, 'Los brazos deben contrabalancear con desfase.');
  const phases = [];
  for (const progress of [0.12, 0.42, 0.62, 0.9]) {
    const rig = makeRig();
    motion.applyPyroclastCinematicBody(rig, 0, 0, 0, 'heavy', progress, true, 1);
    phases.push([rig.bodyGroup.rotation.x, rig.bodyGroup.rotation.y, rig.leftArm.rotation.x, rig.rightArm.rotation.x]);
    assert.ok([...phases.at(-1)].every(Number.isFinite), 'La pose debe ser finita.');
  }
  assert.ok(new Set(phases.map((p) => p.map((v) => v.toFixed(4)).join(','))).size >= 3, 'Anticipación, contacto y recuperación deben producir poses distintas.');
  const tailWalk = motion.pyroclastTailAccent(0.9, 1, 'none', 0, false, 1);
  const tailSweep = motion.pyroclastTailAccent(0, 0, 'sweep', 0.42, true, 1);
  assert.notEqual(tailWalk, tailSweep, 'El barrido debe tener una acción de cola distinta al caminar.');
  assert.ok(motion.pyroclastJawAccent('taunt', 0.5, true) > 0, 'El rugido debe articular la mandíbula.');
  console.log('Pyroclast runtime 11D OK: gait asimétrico, poses de ataque por fases, contrapeso de cola y mandíbula expresiva.');
} finally {
  try { unlinkSync(tempPath); } catch {}
}
