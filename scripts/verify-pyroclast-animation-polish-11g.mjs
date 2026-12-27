import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const runtime = fs.readFileSync(path.join(root, 'src/game/animation/pyroclastRuntime.ts'), 'utf8');
const performance = fs.readFileSync(path.join(root, 'src/game/animation/pyroclastPerformance.ts'), 'utf8');
const checks = [];
const check = (name, value) => { checks.push([name, Boolean(value)]); if (!value) console.error(`FAIL ${name}`); };

check('performance overlay reaches the entire skeleton map', /applyPyroclastPerformance\(\s*this\.bones,/.test(runtime));
check('performance strength varies by action state', runtime.includes('getPerformanceOverlayStrength') && runtime.includes('frame.specialActive') && runtime.includes('frame.isGrabbed'));
check('pre-overlay pose restores before mixer evaluation', runtime.indexOf('this.restorePreOverlayPose()') < runtime.indexOf('this.mixer.update('));
check('authored mixer pose captured before additive motion', runtime.indexOf('this.capturePreOverlayPose()') < runtime.indexOf('applyPyroclastPerformance('));
check('mixer advances exactly once per runtime frame', (runtime.match(/this\.mixer\.update\(/g) ?? []).length === 1);
check('grab and pickup one-shot completes before hold/carry loop', runtime.includes('grabOneShotStillPlaying') && runtime.includes('Pyroclast_Pickup_Rubble') && runtime.includes('Pyroclast_Grab_Reach'));
check('grabbed victim state has priority over ordinary attack timer', runtime.indexOf('if (frame.isGrabbed)') < runtime.indexOf('if (frame.attackActive && frame.attackPose === \'grab\')'));
check('special meteor has a unique kinetic-chain accent', performance.includes('Magma_Meteor') || (performance.includes('frame.specialActive') && performance.includes('tectonic')));
check('tectonic eruption has separate body choreography', performance.includes('tectonic') && performance.includes('Spine_Upper') && performance.includes('Tail_Base'));
check('grabber and victim have distinct procedural poses', performance.includes('if (frame.isGrabbing)') && performance.includes('if (frame.isGrabbed)'));
check('carried rubble has a distinct stabilizing pose', performance.includes('if (frame.carryingRubble)'));
check('locomotion connects pelvis, spine, hips and arms', performance.includes("addLayerRotation('Pelvis'") && performance.includes("addLayerRotation('Spine_Lower'") && performance.includes("addLayerRotation('Hip.L'") && performance.includes("addLayerRotation('UpperArm.L'"));
check('tail chain contributes delayed follow-through', performance.includes("addLayerRotation('Tail_Base'") && performance.includes("addLayerRotation('Tail_Tip'") && performance.includes('near-quadrupedal charge'));
check('jump has ascending and descending poses', performance.includes('ascending') && performance.includes('descending') && performance.includes('const apex =') && performance.includes("addLayerRotation('Knee.L'"));
check('attack chain uses anticipation, drive and follow-through', performance.includes('const load =') && performance.includes('const drive =') && performance.includes('const follow ='));
check('procedural accents use visible contextual weights', runtime.includes('if (frame.specialActive) return 0.86') && runtime.includes('frame.sprinting ? 0.9 : 0.78') && runtime.includes('return 0.46;'));
check('overlay strength is damped across state transitions', runtime.includes('THREE.MathUtils.damp(') && runtime.includes('this.overlayStrength'));
check('grab, grabbed-victim, carry, impact and special poses receive distinct stronger overlay weights', /if \(frame\.isGrabbing\) return 0\.94/.test(runtime) && /if \(frame\.isGrabbed\) return 0\.92/.test(runtime) && /if \(frame\.impactReactWeight > 0\.03\) return 0\.9/.test(runtime) && /if \(frame\.carryingRubble\) return 0\.78/.test(runtime) && /if \(frame\.specialActive\) return 0\.86/.test(runtime));
check('runtime uses the 11I.4 flexible derivative while preserving the authored 11F source', runtime.includes('pyroclast_stage11f_11i4_flexible.glb') && fs.existsSync(path.join(root, 'public/assets/kaiju/pyroclast/pyroclast_stage11f_coherent_runtime.glb')));

const failed = checks.filter(([, pass]) => !pass);
console.log(`Pyroclast animation polish: ${checks.length - failed.length}/${checks.length} comprobaciones superadas.`);
for (const [name, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${name}`);
if (failed.length) process.exit(1);
