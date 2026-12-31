import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const source = readFileSync(new URL('../src/game/render/visualQuality.ts', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const mod = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const { getAdaptiveVisualSettings } = mod;

const low = getAdaptiveVisualSettings(0, false, 2.5);
const medium = getAdaptiveVisualSettings(1, false, 2.5);
const high = getAdaptiveVisualSettings(2, false, 2.5);
const software = getAdaptiveVisualSettings(2, true, 2.5);
assert.equal(low.shadowsEnabled, false);
assert.equal(low.pixelRatio, 0.85);
assert.equal(medium.shadowMapSize, 1024);
assert.equal(high.shadowMapSize, 2048);
assert.equal(high.pixelRatio, 2);
assert.equal(software.pixelRatio, 1);
assert.equal(software.shadowsEnabled, false);
assert.ok(low.effectScale < medium.effectScale && medium.effectScale < high.effectScale);
assert.ok(low.reflectionScale < medium.reflectionScale && medium.reflectionScale < high.reflectionScale);
assert.ok(low.rimLightScale < medium.rimLightScale && medium.rimLightScale < high.rimLightScale);
assert.ok(low.secondaryMotionScale < medium.secondaryMotionScale && medium.secondaryMotionScale < high.secondaryMotionScale);

const checks = [
  ['el motor aplica el perfil a la resolución', /renderer\.setPixelRatio\(settings\.pixelRatio\)/],
  ['las sombras usan el perfil adaptativo', /renderer\.shadowMap\.enabled = settings\.shadowsEnabled/],
  ['la resolución de sombras escala por niveles', /shadow\.mapSize\.set\(settings\.shadowMapSize, settings\.shadowMapSize\)/],
  ['el movimiento secundario respeta la calidad', /qualityScale: this\.online \? 1 : this\.secondaryMotionQualityScale/],
  ['los materiales reflectantes recuperan su intensidad base por calidad', /material\.envMapIntensity = \(fighter\.rig\.baseReflectiveEnvIntensities\[index\] \?\? material\.envMapIntensity\) \* settings\.reflectionScale/],
  ['el rib light acompaña los niveles de calidad', /rimLight\.intensity = 0\.95 \* settings\.rimLightScale/],
  ['la configuración inicial de renderer aplica el perfil', /this\.rimLight\.position\.set[\s\S]{0,100}this\.applyAdaptiveRendererSettings\(\)/],
];
for (const [label, pattern] of checks) assert.match(engine, pattern, `Falta: ${label}`);
console.log(`Visual quality 10M OK: ${checks.length + 11} comprobaciones (11 funcionales + ${checks.length} integración).`);
