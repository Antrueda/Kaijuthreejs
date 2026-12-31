import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => fs.readFileSync(path, 'utf8');
const engine = read('src/game/engine.ts');
const types = read('src/game/types.ts');
const grapple = read('src/game/combat/grapple.ts');
const hud = read('src/components/FighterHUDCard.tsx');
const movelist = read('src/game/movelist.ts');
const aiHandler = engine.slice(engine.indexOf('private handleEnemyAI('), engine.indexOf('private handlePlayerAction('));

const checks = [
  ['grapple uses a 2.85 second maximum hold window', engine.includes('const GRAB_HOLD_DURATION = 2.85')],
  ['victim can break free through attack, grab, heavy, dodge, jump and special', engine.includes("this.addGrappleEscapePulse(f, 'special')") && engine.includes("this.addGrappleEscapePulse(f, 'heavy')") && engine.includes("this.addGrappleEscapePulse(f, 'dodge')") && engine.includes("this.addGrappleEscapePulse(f, 'grab')") && engine.includes("this.addGrappleEscapePulse(f, 'attack')") && engine.includes("this.addGrappleEscapePulse(f, 'jump')")],
  ['escape gain is species and weight sensitive', grapple.includes('SPECIES_GRAPPLE_RESISTANCE') && grapple.includes('Math.sqrt(victimWeight / attackerWeight)')],
  ['attacker grip deteriorates with pressure and can brace', grapple.includes('getGrappleGripDrain') && grapple.includes('input.bracing ? 0.52 : 1')],
  ['HUD normalizes escape progress against each species threshold', engine.includes('f.grappleEscapeProgress / getGrappleEscapeThreshold(f.species.speciesId)')],
  ['HUD exposes separate escape and grip meters', hud.includes('ESCAPE') && hud.includes('SUJECIÓN')],
  ['heavy and vertical inputs perform a grapple slam', engine.includes('if (frame.heavyJustPressed || frame.verticalJustPressed) {\n        this.performGrappleSlam(f, frame.verticalJustPressed);')],
  ['jump lifts the held rival once per grab', engine.includes('if (frame.jumpJustPressed) this.liftGrabbedRival(f);') && engine.includes('if (f.grabLifted || f.pendingStrike') && engine.includes('f.grabLifted = false;')],
  ['only an airborne vertical slam plunges the rival', engine.includes('this.landGrappleSlam(f, down && !f.isOnFloor)')],
  ['slam preserves the victim contact part before clearing the tether', engine.includes('const grabbedPart = f.grabTargetPart ?? \'torso\'') && engine.includes('slamContact.part = grabbedPart')],
  ['slam sends one impact through the central hit pipeline, avoiding duplicate impulses', engine.includes('applyKaijuHit(victim, 12, 12.5, 1.04, slamDirection, f, \'Derribo de agarre\', 1.0, slamContact)') && !engine.slice(engine.indexOf('private performGrappleSlam'), engine.indexOf('private performSpecialProjectile')).includes('applyActiveRagdollImpulse(victim.activeRagdoll')],
  ['heavy hit interrupts the holder and releases their captive safely', engine.includes('if (target.grabTarget && effectiveDamage >= 7.5)') && engine.includes('Sujeción interrumpida')],
  ['CPU holder can choose a directional throw or grapple slam', engine.includes('const slamChance = this.cpuDifficulty') && engine.includes('this.performGrappleSlam(ai)')],
  ['practice dummy is still allowed to escape a hold', aiHandler.indexOf('if (ai.combatState === CombatState.GRABBED)') < aiHandler.indexOf("if (this.gameMode === 'practice')")],
  ['AI recovery waits until the downed timer reaches its recovery window', engine.includes('ai.activeRagdoll.mode === \'downed\' && ai.activeRagdoll.downTimer <= 0.32')],
  ['command list documents escape actions, hold duration and slam', movelist.includes('2.85 s') && movelist.includes('El rival puede escapar') && movelist.includes('U/E ejecuta un derribo')],
  ['new knockdown/recovery states are modeled in the combat FSM', types.includes("KNOCKED_DOWN = 'KNOCKED_DOWN'") && types.includes("GETTING_UP = 'GETTING_UP'")],
];

for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
const failed = checks.filter(([, pass]) => !pass);
console.log(`Grapple 11I.5–11I.7: ${checks.length - failed.length}/${checks.length} comprobaciones estáticas superadas.`);
assert.equal(failed.length, 0, 'Fallaron verificaciones del sistema de forcejeo 11I.');
