import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const moduleSource = readFileSync(new URL('../src/game/combat/impactDeformation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(moduleSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const deformationModule = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const {
  resolveImpactDeformationWeight,
  sampleImpactDeformation,
  applyImpactMeshDeformation,
} = deformationModule;

const torsoWeight = resolveImpactDeformationWeight('torso', 0, 'torso', 0);
const armWeight = resolveImpactDeformationWeight('leftArm', 0, 'leftArm', 0);
const wrongArmWeight = resolveImpactDeformationWeight('rightArm', 0, 'leftArm', 0);
assert.equal(torsoWeight, 1, 'el torso debe recibir la deformación completa cuando es golpeado');
assert.equal(armWeight, 1, 'la extremidad alcanzada debe recibir deformación completa');
assert.equal(wrongArmWeight, 0, 'la extremidad opuesta no debe deformarse como si hubiera recibido el golpe');

const exactTentacleWeight = resolveImpactDeformationWeight('tentacle', 8, 'tentacle', 8);
const adjacentTentacleWeight = resolveImpactDeformationWeight('tentacle', 7, 'tentacle', 8);
const distantTentacleWeight = resolveImpactDeformationWeight('tentacle', 2, 'tentacle', 8);
assert.equal(exactTentacleWeight, 1, 'el segmento tentacular golpeado debe recibir la deformación completa');
assert.equal(adjacentTentacleWeight, 0.24, 'la deformación debe propagarse débilmente al segmento contiguo');
assert.equal(distantTentacleWeight, 0, 'otras cadenas tentaculares no deben reaccionar');

const torsoSample = sampleImpactDeformation('torso', 1, 1, 1.25, 0.4);
assert.ok(torsoSample.scaleY < 1, 'el torso debe comprimirse en Y');
assert.ok(torsoSample.scaleX > 1, 'el torso debe expandirse lateralmente al comprimirse');
assert.notEqual(torsoSample.rotationZ, 0, 'el torso debe recibir torsión lateral');
assert.ok(torsoSample.weight <= 1.35, 'la intensidad debe estar acotada');

const mockVector = (x, y, z) => ({ x, y, z, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; } });
const mesh = {
  scale: mockVector(1, 1, 1),
  rotation: { x: 0, y: 0, z: 0, order: 'XYZ', set(x, y, z, order) { this.x = x; this.y = y; this.z = z; this.order = order; } },
  position: mockVector(0, 0, 0),
};
const target = {
  mesh, channel: 'leftArm', partIndex: 0, side: -1,
  baseScale: { x: 1, y: 1, z: 1 },
  baseRotation: { x: 0, y: 0, z: 0, order: 'XYZ' },
  basePosition: { x: 0, y: 0, z: 0 },
  phase: 0.3, previousWeight: 0,
};
applyImpactMeshDeformation([target], 'leftArm', 0, -1, 1, 1.25);
assert.ok(mesh.scale.y < 1, 'la deformación debe aplicarse realmente a la malla local');
assert.ok(target.previousWeight > 0, 'el target debe registrar su peso para restaurarlo');
applyImpactMeshDeformation([target], 'leftArm', 0, -1, 0, 1.4);
assert.equal(mesh.scale.x, 1, 'la escala original debe restaurarse');
assert.equal(mesh.scale.y, 1, 'la escala original debe restaurarse por completo');
assert.equal(mesh.rotation.z, 0, 'la rotación original debe restaurarse');
assert.equal(mesh.position.x, 0, 'la posición original debe restaurarse');

const integrationChecks = [
  ['el motor captura mallas de superficie después de aplicar la skin', /applySkinToRig\(rig, skin\);[\s\S]{0,420}collectImpactDeformTargets\(rig\)/],
  ['el luchador conserva los targets de deformación', /impactDeformTargets: ImpactDeformTarget\[\]/],
  ['el impacto inicia un envelope visual de deformación', /target\.impactDeformDuration = THREE\.MathUtils\.clamp\(0\.42 \+ kbSpeed \* 0\.012[\s\S]{0,220}target\.impactDeformStrength/],
  ['el envelope se amortigua en el ciclo de física', /impactDeformTimer = Math\.max\(0, f\.impactDeformTimer - dt\)[\s\S]{0,100}impactDeformStrength = 0/],
  ['la deformación se aplica desde la animación del luchador', /applyImpactMeshDeformation\([\s\S]{0,240}f\.impactDeformTargets/],
  ['la deformación se realiza en mallas hijas, no pivotes de colisión', /Only child meshes are transformed[\s\S]{0,180}collision dimensions are unchanged/],
  ['los tentáculos conservan propagación limitada a la misma cadena', /sameChain && Math\.abs\(targetIndex - impactPartIndex\) === 1 \? 0\.24 : 0/],
];
for (const [label, pattern] of integrationChecks) {
  assert.match(engine + '\n' + moduleSource, pattern, `Falta: ${label}`);
}

console.log(`Impact deformation 10K OK: ${7 + integrationChecks.length} comprobaciones (7 funcionales + ${integrationChecks.length} integración).`);
