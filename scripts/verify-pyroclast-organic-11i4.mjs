import fs from 'node:fs';
import assert from 'node:assert/strict';

const engine = fs.readFileSync('src/game/engine.ts', 'utf8');
const performance = fs.readFileSync('src/game/animation/pyroclastPerformance.ts', 'utf8');
const runtime = fs.readFileSync('src/game/animation/pyroclastRuntime.ts', 'utf8');
const references = [
  'docs/references/pyroclast_walk_reference_user.webp',
  'docs/references/pyroclast_jump_reference_user.webp',
  'docs/references/pyroclast_rubble_throw_reference_user.webp',
];
const checks = [
  ['runtime loads the refined flexible Pyroclast GLB', runtime.includes('pyroclast_stage11f_11i4_flexible.glb')],
  ['character grip samples the palm surface beyond wrist origin', engine.includes('_characterGripPalmOffset = new THREE.Vector3(0, -0.015, 0.14)') && engine.includes('getCharacterGripHandPose')],
  ['classic surface tether updates after current animation pose', engine.includes('this.syncClassicCharacterGrip(f);') && engine.includes('AFTER the current visible animation pose')],
  ['rubble throw starts as a staged attached prop instead of immediate projectile', engine.includes('f.rubbleThrowPending = true;') && engine.includes('f.attackAnimDuration = 0.72;')],
  ['rubble release waits for the 72 percent extension cue', engine.includes('throwProgress >= 0.72') && engine.includes('releasePendingRubbleThrow(f)')],
  ['projectile origin is captured from the visible mesh at release', engine.includes('const origin = f.rubbleMesh.getWorldPosition(new THREE.Vector3())') && engine.includes('this.scene.attach(f.rubbleMesh)')],
  ['rubble lift follows the midpoint of both animated palms', runtime.includes('getTwoHandWorldPosition') && engine.includes('syncPendingRubbleThrowProp(f)') && engine.includes('parent.worldToLocal(_joltWorldPosition)')],
  ['pending throw is canceled safely by impact and ring-out', engine.includes('if (target.rubbleThrowPending)') && engine.includes('if (f.rubbleThrowPending)')],
  ['gait has stronger hip/knee/ankle articulation and delayed tail response', performance.includes('0.42 * liftL') && performance.includes('0.29 * waveL * stride') && performance.includes('0.19 * Math.sin(phase - 0.7)')],
  ['rubble throw has anticipation, lift, drive and follow-through phases', ['const brace =', 'const lift =', 'const drive =', 'const follow ='].every((needle) => performance.includes(needle)) && performance.includes('if (isRubbleThrow)')],
  ['walk, jump and rubble throw reference images are bundled', references.every((path) => fs.existsSync(path))],
];
for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
assert.ok(checks.every(([, pass]) => pass), 'Failed one or more 11I.4 organic-animation checks.');
console.log(`11I.4 organic grip + Pyroclast movement: ${checks.length}/${checks.length} checks passed.`);
