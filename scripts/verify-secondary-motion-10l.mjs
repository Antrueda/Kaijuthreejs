import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const models = readFileSync(new URL('../src/game/kaijuModels.ts', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../src/game/models/pyroclastProduction.ts', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const source = readFileSync(new URL('../src/game/combat/secondaryMotion.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const mod = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const { sampleSecondaryMotion } = mod;

for (const kind of ['appendage', 'fur', 'scale', 'vine', 'tentacle', 'crystal']) {
  const sample = sampleSecondaryMotion({ kind, amplitude: 0.05, frequency: 4, phase: 0, timeSeconds: 0.4, gaitWeight: 0.8, attackWeight: 0.4, impactWeight: 0.7, qualityScale: 1 });
  assert.ok(Number.isFinite(sample) && Math.abs(sample) <= 0.22, `${kind} debe quedar acotado`);
}
const idle = sampleSecondaryMotion({ kind: 'fur', amplitude: 0.05, frequency: 4, phase: 0, timeSeconds: 0.4, gaitWeight: 0, attackWeight: 0, impactWeight: 0, qualityScale: 1 });
const impact = sampleSecondaryMotion({ kind: 'fur', amplitude: 0.05, frequency: 4, phase: 0, timeSeconds: 0.4, gaitWeight: 0, attackWeight: 0, impactWeight: 1, qualityScale: 1 });
assert.ok(Math.abs(impact) > Math.abs(idle), 'el impacto debe aumentar la respuesta de los mechones');
const lowQuality = sampleSecondaryMotion({ kind: 'scale', amplitude: 0.05, frequency: 4, phase: 0, timeSeconds: 0.4, gaitWeight: 0.4, attackWeight: 0.3, impactWeight: 0.2, qualityScale: 0.5 });
const highQuality = sampleSecondaryMotion({ kind: 'scale', amplitude: 0.05, frequency: 4, phase: 0, timeSeconds: 0.4, gaitWeight: 0.4, attackWeight: 0.3, impactWeight: 0.2, qualityScale: 1 });
assert.ok(Math.abs(highQuality) > Math.abs(lowQuality), 'la calidad alta debe permitir mayor amplitud secundaria');

const checks = [
  ['los mechones usan pivotes secundarios limitados', /pivot, axis: 'z', amplitude: 0\.025[\s\S]{0,180}kind: 'fur'/],
  ['las placas del Pyroclast reciben movimiento secundario', /addFrontArmorScales\(bodyGroup, plate, disposables,[\s\S]{0,220}secondaryMotion/],
  ['las placas del Cyber-Drake reciben movimiento secundario', /addScalePlates\(bodyGroup, titaniumMat[\s\S]{0,140}secondaryMotion/],
  ['las enredaderas de Bramble Titan tienen pivotes dinámicos', /addVineWrap\(leftArm, mossMat, disposables, -1, secondaryMotion\)/],
  ['las cadenas del Kraken se etiquetan como tentáculos', /kind: 'tentacle'/],
  ['el motor usa el muestreador secundario', /sampleSecondaryMotion\(\{[\s\S]{0,400}impactWeight: secondaryImpactWeight/],
];
for (const [label, pattern] of checks) assert.match(models + '\n' + engine, pattern, `Falta: ${label}`);
console.log(`Secondary motion 10L OK: ${checks.length + 9} comprobaciones (9 funcionales + ${checks.length} integración).`);
