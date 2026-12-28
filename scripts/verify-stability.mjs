import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');

const checks = [
  ['monitor de rendimiento adaptativo', /updateAdaptiveQuality\(realDelta\)/],
  ['reducción progresiva de calidad', /slowFrameDuration >= 2\.5/],
  ['recuperación gradual de calidad', /stableFrameDuration >= this\.qualityRestoreDelay/],
  ['límites de partículas', /trim\(this\.particles, 220/],
  ['límite de proyectiles', /this\.trimOldest\(this\.projectiles, 72/],
  ['límite de zonas de estado', /this\.trimOldest\(this\.statusZones, 36/],
  ['diagnóstico de pérdida WebGL', /handleWebGLContextLost/],
  ['diagnóstico de errores JS', /handleRuntimeError/],
  ['diagnóstico de promesas rechazadas', /handleUnhandledRejection/],
  ['Kill Cam de impactos en duelo final', /getLivingFighters\(\)\.length === 2[\s\S]{0,180}triggerKillCam/],
  ['Kill Cam para KO final en FFA', /triggerKillCam\(f\.pos, 'final'\)/],
  ['cámara de KO en pantalla de victoria', /phase === 'match_over' && !this\.killCamActive && !this\.koSlowMoActive/],
];

for (const [label, pattern] of checks) {
  assert.match(engine, pattern, `Falta: ${label}`);
}
console.log(`Estabilidad OK: ${checks.length} comprobaciones de integración.`);
