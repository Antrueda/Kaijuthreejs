import fs from 'node:fs';
import assert from 'node:assert/strict';

const engine = fs.readFileSync('src/game/engine.ts', 'utf8');
const grabbing = fs.readFileSync('src/game/combat/characterGrabbing.ts', 'utf8');
const performance = fs.readFileSync('src/game/animation/pyroclastPerformance.ts', 'utf8');
const runtime = fs.readFileSync('src/game/animation/pyroclastRuntime.ts', 'utf8');

const grabStart = engine.slice(engine.indexOf('private startGrab'), engine.indexOf('private releaseGrabThrow'));
const checks = [
  ['species acquisition reaches are tightened for visible hand contact',
    /pyroclast: \{ reach: 2\.95/.test(grabbing) &&
    /mecha_kong: \{ reach: 3\.05/.test(grabbing) &&
    /frost_yeti: \{ reach: 3\.15/.test(grabbing)],
  ['contact point is stored in victim bodyGroup-local space to follow visible recoil',
    grabStart.includes('other.rig.bodyGroup.updateWorldMatrix(true, false)') &&
    grabStart.includes('other.rig.bodyGroup.worldToLocal(f.grabTargetContactLocal)')],
  ['initial victim placement reapplies root scale before facing rotation',
    grabStart.includes('.applyMatrix4(other.rig.bodyGroup.matrix)') && grabStart.includes('.multiply(other.rig.root.scale)') && grabStart.includes('other.pos.copy(grabAnchor).sub(_vecD)')],
  ['victim root transform is synchronized immediately after capture',
    grabStart.includes('other.rig.root.position.copy(other.pos)') && grabStart.includes('other.rig.root.rotation.y = victimFacingYaw')],
  ['11I uses stable surface tether while dynamic grab constraint is reserved for 11J',
    grabStart.includes('const joltGrabStarted = false;') && grabStart.includes('Full dynamic-body coupling returns in 11J')],
  ['classic tether reapplies victim scale and syncs root every frame',
    engine.includes('.applyMatrix4(victim.rig.bodyGroup.matrix)') &&
    engine.includes('.multiply(victim.rig.root.scale)') &&
    engine.includes('victim.rig.root.position.copy(victim.pos)') &&
    engine.includes('for (const f of this.getLivingFighters()) this.syncClassicCharacterGrip(f)')],
  ['walking and running drive hip, knee, ankle and toe articulation',
    performance.includes('const runCrouch =') &&
    ['Hip.L','Knee.L','Ankle.L','Toe1.L','Hip.R','Knee.R','Ankle.R','Toe1.R'].every((bone) => performance.includes(`'${bone}'`))],
  ['run pose drops the chest and flexes forearms for a low heavy charge',
    performance.includes('near-quadrupedal charge') && performance.includes('0.13 * runCrouch') && performance.includes('0.15 * runCrouch')],
  ['jump has a distinct apex tuck and forward landing brace',
    performance.includes('const apex =') && performance.includes('0.35 * apex') && performance.includes('0.2 * descending')],
  ['landing bends knees and ankles and braces arms and chest',
    performance.includes('frame.landingRecovery > 0.001') && performance.includes('0.32 * settle') &&
    performance.includes('0.29 * settle') && performance.includes('0.18 * settle')],
  ['punch chain transfers force through pelvis, spine, chest, arm, forearm and hand',
    performance.includes("case 'jab'") && performance.includes("case 'cross'") &&
    performance.includes('0.25 * drive') && performance.includes('0.29 * drive') &&
    performance.includes('0.36 * drive') && performance.includes('0.24 * drive')],
  ['visible overlay strengths are raised for action, jump and grab states',
    runtime.includes('if (frame.isGrabbing) return 0.94') &&
    runtime.includes('if (frame.isGrabbed) return 0.92') &&
    runtime.includes('frame.sprinting ? 0.9 : 0.78') && runtime.includes('if (!frame.grounded) return 0.86')],
];

for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
assert.ok(checks.every(([, pass]) => pass), 'Falló una o más comprobaciones de 11I.3.');
console.log(`11I.3 distance + video-guided motion: ${checks.length}/${checks.length} comprobaciones superadas.`);
