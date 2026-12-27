import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => fs.readFileSync(path, 'utf8');
const ragdoll = read('src/game/physics/activeRagdoll.ts');
const bridge = read('src/game/physics/joltPrototype.ts');
const engine = read('src/game/engine.ts');
const runtime = read('src/game/animation/pyroclastRuntime.ts');
const hud = read('src/components/FighterHUDCard.tsx');
const types = read('src/game/types.ts');

const checks = [
  ['active balance has five explicit modes', ['balanced','off_balance','falling','downed','recovering'].every((mode) => ragdoll.includes(`'${mode}'`))],
  ['species-specific stability profiles cover all six Kaijus', ['pyroclast','mecha_kong','bramble_titan','cyber_drake','frost_yeti','abyss_kraken'].every((id) => ragdoll.includes(`${id}:`))],
  ['impact force is converted into balance loss and body torque', ragdoll.includes('applyActiveRagdollImpulse') && ragdoll.includes('pitchVelocity') && ragdoll.includes('rollVelocity')],
  ['knockdown is triggered by severe impulse or explicit grapple slam', ragdoll.includes('input.forceKnockdown || energy >= 23') && ragdoll.includes('state.pendingKnockdown = true')],
  ['falling waits for ground contact before entering downed state', ragdoll.includes('if (!input.grounded)') && ragdoll.includes('state.mode = \'downed\'')],
  ['downed state includes timed and manual recovery', ragdoll.includes('state.downTimer <= 0 || state.recoveryRequested') && ragdoll.includes('requestActiveRagdollRecovery')],
  ['recovery blends pitch and roll back toward neutral', ragdoll.includes('THREE_SAFE_LERP(state.pitch, 0') && ragdoll.includes('THREE_SAFE_LERP(state.roll, 0')],
  ['procedural pose exposes head, arms and legs for recovery/bracing', ['headPitch','leftArmBrace','rightArmBrace','leftLegBend','rightLegBend'].every((key) => ragdoll.includes(key))],
  ['Fighter entity and HUD expose balance and ragdoll mode', engine.includes('activeRagdoll: ActiveRagdollState') && hud.includes('EQUILIBRIO') && types.includes('activeRagdollMode:')],
  ['Jolt is an optional dynamic whole-body capsule proxy, not an always-on full skeleton', bridge.includes('new Jolt.CapsuleShape(CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS, null)') && bridge.includes('The game controller remains authoritative outside short reaction windows')],
  ['Jolt ragdoll remains opt-in and restricted by actor support', bridge.includes('if (!this.supportsActor(actorId) || this.activeRagdolls.has(actorId)) return false') && bridge.includes("actorId === 'player' || actorId === 'enemy'")],
  ['Jolt body has an upright torque controller and safe release API', bridge.includes('public stabilizeActiveRagdoll') && bridge.includes('ragdoll.body.AddTorque(torque)') && bridge.includes('public releaseActiveRagdoll')],
  ['engine hands back from Jolt to deterministic balance when the short reaction ends', engine.includes('activeRagdollJoltTimer <= 0') && engine.includes('releaseActiveRagdoll(fighter.id)')],
  ['Jolt ragdoll time window locks the fighter in launched state long enough for solver handoff', engine.includes('target.stateTimer = Math.max(target.stateTimer, 0.94)') && engine.includes('target.combatState = CombatState.LAUNCHED')],
  ['Pyroclast visible runtime receives active-ragdoll pitch, roll and limb brace channels', runtime.includes('ragdollPitch') && runtime.includes('ragdollLeftArmBrace') && runtime.includes('ragdollRightLegBend')],
  ['KNOCKED_DOWN and GETTING_UP are explicit gameplay states', types.includes("KNOCKED_DOWN = 'KNOCKED_DOWN'") && types.includes("GETTING_UP = 'GETTING_UP'")],
];

for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
const failed = checks.filter(([, pass]) => !pass);
console.log(`Active Ragdoll 11J: ${checks.length - failed.length}/${checks.length} comprobaciones estáticas superadas.`);
assert.equal(failed.length, 0, 'Fallaron verificaciones del sistema Active Ragdoll 11J.');
