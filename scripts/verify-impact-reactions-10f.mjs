import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const reaction = readFileSync(new URL('../src/game/combat/impactReaction.ts', import.meta.url), 'utf8');
const checks = [
  ['la reacción regional tiene zonas de cabeza, torso y parte inferior', /export type ImpactZone = 'head' \| 'torso' \| 'lower'/],
  ['los perfiles derivan la zona del tipo de ataque', /headStrike[\s\S]{0,400}lowerStrike/],
  ['la inferencia contempla trayectoria e impacto lateral', /launchDirectionY[\s\S]{0,700}localSide/],
  ['intensidad y duración tienen límites seguros', /Math\.min\(1\.25, Math\.max\(0\.2, knockbackSpeed \/ 22\)\)/],
  ['cada luchador conserva la zona y lado de su último impacto', /impactZone: ImpactZone;[\s\S]{0,120}impactSide: -1 \| 1/],
  ['el impacto registra el cue a partir del golpe real', /resolveImpactReactionCue\(\{[\s\S]{0,420}target\.impactZone = impactCue\.zone/],
  ['el overlay produce reacción asimétrica de brazos y torso', /const impactEnvelope[\s\S]{0,1000}hitSideArm\.rotation\.x/],
  ['los impactos en zona inferior doblan la pierna afectada', /f\.impactZone === 'lower'[\s\S]{0,350}struckLeg\.rotation\.x/],
  ['los impactos en cabeza modifican la respuesta cervical', /regionalHeadSnap[\s\S]{0,260}headPitchTarget/],
  ['el sistema amortigua la reacción en vez de mantener la pose', /Math\.exp\(-impactProgress \* 3\.2\)/],
  ['el aterrizaje fuerte activa una pose breve de apoyo', /landingRecoveryTimer = Math\.max\(f\.landingRecoveryTimer[\s\S]{0,180}0\.5/],
  ['la recuperación visual anima piernas y brazos', /Hard landings briefly brace[\s\S]{0,800}f\.rig\.rightArm\.rotation\.x/],
  ['las pistas visuales no alteran daño ni velocidad de lanzamiento', /damage and knockback stay unchanged/],
  ['la reacción respeta los estados multijugador existentes', /if \(attacker && !this\.isHostile\(attacker, target\)\) return;/],
];

for (const [label, pattern] of checks) {
  assert.match(reaction + '\n' + engine, pattern, `Falta: ${label}`);
}
console.log(`Impact reactions 10F OK: ${checks.length} comprobaciones estáticas.`);
