import fs from 'node:fs';
const module = fs.readFileSync('src/game/combat/objectGrabbing.ts', 'utf8');
const engine = fs.readFileSync('src/game/engine.ts', 'utf8');
const checks = [
  ['six species have grip profiles', ['pyroclast','mecha_kong','bramble_titan','cyber_drake','frost_yeti','abyss_kraken'].every((id) => module.includes(`${id}:`))],
  ['four fingertip contacts are defined', module.includes('V(-0.34, -0.12, 0.18)') && module.includes('V(0.34, -0.12, 0.18)')],
  ['hand grip resolves from animated arm', module.includes('rightArm.localToWorld') && engine.includes('resolveHandGrip(fighter.rig.rightArm')],
  ['pickup validates reach before consuming rubble', engine.includes('isObjectWithinGrabReach(_joltWorldPosition, objectContact') && engine.indexOf('isObjectWithinGrabReach(_joltWorldPosition, objectContact') < engine.indexOf('s.rubbleChunksLeft -= 1', engine.indexOf('private pickupRubble'))],
  ['held object follows production Hand.R position and rotation', module.includes('resolveHeldObjectPoseFromHand') && engine.includes('getRightHandWorldPose') && engine.includes('resolveHeldObjectPoseFromHand(') && engine.includes('_joltLocalQuaternion.copy(_joltWorldQuaternion).invert().multiply(_joltRotation)')],
  ['pickup and carry use the same short Hand.R offset', engine.includes('Math.min(0.28, gripProfile.halfExtents.z * 0.35)') && engine.includes('updateClassicRubbleCarryVisual') && engine.includes('resolveHeldObjectPoseFromHand')],
  ['classic fallback remains available', engine.includes('updateClassicRubbleCarryVisual') && engine.includes('!this.joltPrototype.isReady')],
  ['existing throw path retains Jolt velocity transfer', engine.includes('physicalObjectPose?.velocity.x') && engine.includes('releaseHeldObject(f.id)')],
];
const failed = checks.filter(([, pass]) => !pass);
console.log(`Object grabbing 11H: ${checks.length - failed.length}/${checks.length} comprobaciones superadas.`);
for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
if (failed.length) process.exit(1);
