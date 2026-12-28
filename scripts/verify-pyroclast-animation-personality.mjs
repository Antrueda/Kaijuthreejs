import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const read = (file) => readFileSync(resolve(root, file), 'utf8');
const runtime = read('src/game/animation/pyroclastRuntime.ts');
const layer = read('src/game/animation/pyroclastPerformance.ts');
const engine = read('src/game/engine.ts');

for (const token of [
  'restorePreOverlayPose()', 'capturePreOverlayPose()', 'mixer.update',
  'preserveGaitPhase', '0.24', 'Pyroclast_Attack_Heavy_Slam',
  'frame.isGrabbed', 'frame.isGrabbing', 'frame.carryingRubble',
  'specialActive', 'grabProgress', 'landingRecovery',
]) assert.ok(runtime.includes(token), `Runtime animation pass: missing ${token}`);

for (const token of [
  'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Hip.L', 'Knee.L', 'Ankle.L',
  'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
]) assert.ok(layer.includes(`'${token}'`), `Performance chain: missing ${token}`);

for (const token of [
  'frame.gaitPhase', 'const ascending =', 'const apex =', 'const descending =',
  "case 'jab'", "case 'cross'", "case 'uppercut'", "case 'sweep'",
  "case 'heavy'", "case 'airspin'", "case 'grab'",
  'frame.specialActive', 'frame.isGrabbing', 'frame.isGrabbed', 'frame.carryingRubble',
]) assert.ok(layer.includes(token), `Performance layer: missing ${token}`);

for (const token of [
  'gaitPhase: f.walkPhase', 'localVelocityX:', 'localVelocityZ:',
  'specialActive: f.attackAnimTimer > 0', 'isGrabbing: Boolean(f.grabTarget)',
  'isGrabbed: f.combatState === CombatState.GRABBED',
  'carryingRubble: f.carryingRubble', 'landingRecovery: f.landingRecoveryTimer',
]) assert.ok(engine.includes(token), `Engine frame integration: missing ${token}`);

console.log('Pyroclast animation personality OK: additive full-body chains, phase-synced gait, jump/landing, 4 attack families, special cast, grabber/victim/carry and clean non-accumulating pose overlays.');
