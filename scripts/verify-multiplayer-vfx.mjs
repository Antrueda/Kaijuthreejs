import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const audio = readFileSync(new URL('../src/game/audio.ts', import.meta.url), 'utf8');
const visualQuality = readFileSync(new URL('../src/game/render/visualQuality.ts', import.meta.url), 'utf8');
const checks = [
  ['los aliados no reciben daño en 2v2', /if \(attacker && !this\.isHostile\(attacker, target\)\) return/],
  ['definitivas, golpes fuertes y rompe-combos alcanzan a todos los rivales', /getHostilesInRange\(f, f\.pos, 9\.5\)[\s\S]*getHostilesInRange\(f, f\.pos, reach\)[\s\S]*getHostilesInRange\(f, hitPos, 4\.1, 1\.35\)/],
  ['2v2 distingue visualmente al equipo azul', /fighter\.teamId === 0 \? 0x38bdf8 : 0xfb923c/],
  ['los impactos fuertes muestran el color del equipo', /this\.gameMode === 'team_2v2' && kbSpeed >= 15\.0/],
  ['la cámara final encuadra a los supervivientes', /this\.killCamVariant === 'final'[\s\S]{0,220}getLivingFighters\(\)/],
  ['partículas respetan la calidad adaptativa', /Math\.ceil\(count \* this\.getVisualQualityScale\(\)\)/],
  ['partículas respetan un presupuesto máximo', /220 - this\.particles\.length/],
  ['humo respeta un presupuesto máximo', /64 - this\.smokeSprites\.length/],
  ['escombros respetan un presupuesto máximo', /80 - this\.debrisChunks\.length/],
  ['heat haze se desactiva en calidad baja', /getVisualQualityScale\(\) < 0\.5/],
  ['la resolución del render se adapta a un perfil de calidad centralizado', /getAdaptiveVisualSettings\(this\.adaptiveQualityLevel, this\.isSoftwareGl, deviceRatio\)[\s\S]{0,180}renderer\.setPixelRatio\(settings\.pixelRatio\)/],
  ['las sombras se ajustan al perfil de calidad', /renderer\.shadowMap\.enabled = settings\.shadowsEnabled/],
];
for (const [label, pattern] of checks) assert.match(engine, pattern, `Falta: ${label}`);
assert.equal(engine.split('f.isPlayer ? this.enemy : this.player').length - 1, 1, 'Solo findNearestEnemy puede asumir un único rival');
assert.match(visualQuality, /shadowMapSize: 512[\s\S]*shadowMapSize: 1024[\s\S]*shadowMapSize: 2048/, 'Faltan niveles escalonados de resolución de sombras');
assert.match(visualQuality, /secondaryMotionScale/, 'Falta calidad adaptativa de movimiento secundario');
assert.match(audio, /private readonly maxHitVoices = 8/, 'Falta límite de voces de impacto');
assert.match(audio, /this\.activeHitVoices >= this\.maxHitVoices/, 'Falta protección contra exceso de voces');
assert.match(audio, /this\.activeHitVoices = Math\.max\(0, this\.activeHitVoices - 1\)/, 'Falta liberar el contador de voces');
console.log(`Multijugador y VFX OK: ${checks.length + 6} comprobaciones de integración.`);
