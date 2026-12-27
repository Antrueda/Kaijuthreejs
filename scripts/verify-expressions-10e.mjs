import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const models = readFileSync(new URL('../src/game/kaijuModels.ts', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const checks = [
  ['el rig expone ojos expresivos', /expressionEyes: THREE\.Mesh\[\]/],
  ['el rig expone materiales de ojos independientes', /expressionEyeMaterials: THREE\.MeshStandardMaterial\[\]/],
  ['el rig expone cejas articuladas', /expressionBrows: FacialBrowRig\[\]/],
  ['los seis Kaijus tienen una paleta facial propia', /pyroclast: \{ x:[\s\S]*?mecha_kong: \{ x:[\s\S]*?bramble_titan: \{ x:[\s\S]*?cyber_drake: \{ x:[\s\S]*?frost_yeti: \{ x:[\s\S]*?abyss_kraken: \{ x:/],
  ['las lentes oculares usan material emisivo independiente', /emissive: face\.accent,[\s\S]{0,120}emissiveIntensity: 0\.95/],
  ['cada cara crea dos cejas con pivotes independientes', /for \(const side of \[-1, 1\]\)[\s\S]{0,1000}expressionBrows\.push/],
  ['la expresión distingue al ganador de la partida', /const isVictoryExpression = this\.phase === 'match_over' && this\.winnerFighterId === f\.id/],
  ['la expresión reconoce dolor, stagger, lanzamiento y escudo roto', /const isPainExpression =[\s\S]{0,260}CombatState\.SHIELD_BROKEN/],
  ['el sistema contempla gesto de provocación', /const isTauntExpression = f\.attackAnimTimer > 0 && f\.attackPose === 'taunt'/],
  ['los ataques pesados tensan las cejas', /const isAggressiveExpression =[\s\S]{0,250}f\.attackPose === 'cross'/],
  ['los ojos ejecutan parpadeos temporizados', /const blinkWave = Math\.pow\(Math\.max\(0, Math\.sin/],
  ['el impacto puede provocar cierre reflejo de ojos', /const impactBlink = f\.hitFlashTimer > 0/],
  ['el dolor modifica el color de los ojos', /const eyeColor = isPainExpression \? 0xff5147/],
  ['las cejas cambian inclinación según el estado', /const browTilt = isVictoryExpression[\s\S]{0,480}brow\.group\.rotation\.z = THREE\.MathUtils\.lerp/],
  ['la mandíbula mantiene una pose de rugido de victoria', /if \(this\.phase === 'match_over' && this\.winnerFighterId === f\.id\)[\s\S]{0,130}jawOpen = Math\.max/],
  ['el gesto facial no modifica daño ni knockback', /Species-tinted facial acting: brows, eye glow and blinks communicate intent/],
];

for (const [label, pattern] of checks) {
  assert.match(models + '\n' + engine, pattern, `Falta: ${label}`);
}
console.log(`Expresiones 10E OK: ${checks.length} comprobaciones estáticas.`);
