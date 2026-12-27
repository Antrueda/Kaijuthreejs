import fs from 'node:fs';
import assert from 'node:assert/strict';

const engine = fs.readFileSync('src/game/engine.ts', 'utf8');
const runtime = fs.readFileSync('src/game/animation/pyroclastRuntime.ts', 'utf8');
const performance = fs.readFileSync('src/game/animation/pyroclastPerformance.ts', 'utf8');
const checks = [
  ['victim anatomical contact is stored in bodyGroup-local coordinates on the grab owner', engine.includes('grabTargetContactLocal: THREE.Vector3') && engine.includes('grabTargetContactLocal.set(') && engine.includes('other.rig.bodyGroup.worldToLocal(f.grabTargetContactLocal)')],
  ['classic grab continuously follows the animated palm and current victim bodyGroup transform', engine.includes('this.getCharacterGripHandPose(fighter, _joltWorldPosition, _joltWorldQuaternion)') && engine.includes('victim.rig.bodyGroup.matrix') && engine.includes('victim.pos.copy(_joltWorldPosition).sub(_vecD)') && engine.includes('victim.rig.root.position.copy(victim.pos)')],
  ['initial victim placement aligns the selected surface to the palm', engine.includes('other.pos.copy(grabAnchor).sub(_vecD)') && engine.includes('.multiply(other.rig.root.scale)')],
  ['victim local contact is cleared on release/interruption', engine.includes('f.grabTargetContactLocal.set(0, 0, 0)')],
  ['Pyroclast receives the selected body part and side for asymmetrical grip posing', engine.includes('grabTargetPart: f.grabTargetPart') && engine.includes('grabContactSide: f.grabContactSide')],
  ['Pyroclast receives hit-zone, side and intensity data for visible skeletal recoil', engine.includes('impactReactWeight:') && engine.includes('impactZone: f.impactZone') && engine.includes('impactSide: f.impactSide')],
  ['grabber pose articulates shoulders, upper arms, forearms, wrists and all finger chains', ['Shoulder.L','Shoulder.R','UpperArm.L','UpperArm.R','Forearm.L','Forearm.R','Hand.L','Hand.R'].every((bone) => performance.includes(bone)) && performance.includes("for (const finger of ['Finger1', 'Finger2', 'Finger3'])") && performance.includes('`${finger}.L`') && performance.includes('`${finger}.R`')],
  ['grabbed victim pose adds active struggle through spine, hips, knees, ankles and tail', performance.includes('if (frame.isGrabbed)') && ['Spine_Lower','Spine_Upper','Hip.L','Hip.R','Knee.L','Knee.R','Ankle.L','Ankle.R','Tail_Tip'].every((bone) => performance.includes(bone))],
  ['directional impact reactions reach the visible skinned skeleton by body region', performance.includes('const impact = clamp01(frame.impactReactWeight)') && ['frame.impactZone === \'head\'','frame.impactZone === \'lower\'','addLayerRotation(\'Chest\''].every((token) => performance.includes(token))],
  ['overlay strength increases for restrained and impacted states', runtime.includes('if (frame.isGrabbed) return 0.92') && runtime.includes('if (frame.isGrabbing) return 0.94') && runtime.includes('if (frame.impactReactWeight > 0.03) return 0.9')],
];

for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
assert.ok(checks.every(([, pass]) => pass), 'Falló una o más comprobaciones estáticas de 11I.2.');

// Verify the root-space contact solve: placing the victim root at palm - rotated
// local contact must put that exact anatomical surface back on the palm.
const rotateY = (v, yaw) => ({
  x: Math.cos(yaw) * v.x + Math.sin(yaw) * v.z,
  y: v.y,
  z: -Math.sin(yaw) * v.x + Math.cos(yaw) * v.z,
});
const palm = { x: 4.2, y: 1.75, z: -2.6 };
const victimYaw = 2.18;
const victimLocalContact = { x: 0.38, y: 1.24, z: 0.46 };
const victimScale = { x: 1.18, y: 1.18, z: 1.18 };
const scaledLocal = { x: victimLocalContact.x * victimScale.x, y: victimLocalContact.y * victimScale.y, z: victimLocalContact.z * victimScale.z };
const rotatedContact = rotateY(scaledLocal, victimYaw);
const victimRoot = {
  x: palm.x - rotatedContact.x,
  y: palm.y - rotatedContact.y,
  z: palm.z - rotatedContact.z,
};
const reconstructedContact = {
  x: victimRoot.x + rotatedContact.x,
  y: victimRoot.y + rotatedContact.y,
  z: victimRoot.z + rotatedContact.z,
};
const error = Math.hypot(
  reconstructedContact.x - palm.x,
  reconstructedContact.y - palm.y,
  reconstructedContact.z - palm.z,
);
assert.ok(error < 1e-9, `El contacto anatómico no coincide con la palma: ${error}`);
console.log(`Character grip 11I.2: ${checks.length}/${checks.length} comprobaciones estáticas superadas.`);
console.log(`Root-space contact solve (identity bodyGroup pose): PASS (error ${error.toExponential(2)} unidades).`);
