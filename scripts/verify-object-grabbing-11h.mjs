import fs from 'node:fs';
const module = fs.readFileSync('src/game/combat/objectGrabbing.ts', 'utf8');
const engine = fs.readFileSync('src/game/engine.ts', 'utf8');
const runtime = fs.readFileSync('src/game/animation/pyroclastRuntime.ts', 'utf8');
const checks = [
  ['six species retain grip profiles', ['pyroclast','mecha_kong','bramble_titan','cyber_drake','frost_yeti','abyss_kraken'].every((id) => module.includes(`${id}:`))],
  ['four fingertip contacts remain defined', module.includes('V(-0.34, -0.12, 0.18)') && module.includes('V(0.34, -0.12, 0.18)')],
  ['hand grip resolves from animated arm for reach checks', module.includes('rightArm.localToWorld') && engine.includes('resolveHandGrip(fighter.rig.rightArm')],
  ['pickup validates reach before consuming rubble', engine.includes('isObjectWithinGrabReach(_joltWorldPosition, objectContact') && engine.indexOf('isObjectWithinGrabReach(_joltWorldPosition, objectContact') < engine.indexOf('s.rubbleChunksLeft -= 1', engine.indexOf('private pickupRubble'))],
  ['remodeled Pyroclast attaches to centered animated Chest socket', runtime.includes('getRubbleCarryAnchorBone') && runtime.includes("this.bones.get('Chest')") && engine.includes('getRubbleCarryAnchorBone()') && engine.includes('position.set(0.18, -0.72, 0.68)')],
  ['legacy Kaijus use centered overhead body anchor', engine.includes('f.rig.bodyGroup.add(f.rubbleMesh)') && engine.includes('position.set(0, 3.35, 0.65)')],
  ['classic carry function uses explicit centered sockets', engine.includes('private updateClassicRubbleCarryVisual') && engine.includes('fighter.rubbleMesh.parent !== carryBone') && engine.includes('fighter.rig.bodyGroup.add(fighter.rubbleMesh)') && !engine.slice(engine.indexOf('private updateClassicRubbleCarryVisual'), engine.indexOf('private stepJoltInteractions')).includes('worldToLocal')],
  ['throw keeps the visible prop attached through anticipation and releases from its exact world position', engine.includes('f.rubbleThrowPending = true;') && engine.includes('releasePendingRubbleThrow(f: FighterEntity)') && engine.includes('const origin = f.rubbleMesh.getWorldPosition(new THREE.Vector3())') && engine.includes('this.scene.attach(f.rubbleMesh)') && engine.includes('releaseHeldObject(f.id)')],
  ['Jolt remains optional and classic carry remains available', engine.includes('updateClassicRubbleCarryVisual') && engine.includes('!this.joltPrototype.isReady')],
];
const failed = checks.filter(([, pass]) => !pass);
console.log(`Object grabbing 11H: ${checks.length - failed.length}/${checks.length} comprobaciones superadas.`);
for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
if (failed.length) process.exit(1);
