import * as THREE from 'three';

type AttackPose = 'jab' | 'cross' | 'finisher' | 'uppercut' | 'sweep' | 'lunge' | 'airspin' | 'meteor' | 'heavy' | 'recovery' | 'grab' | 'taunt' | 'none';

export interface PyroclastPerformanceFrame {
  dt: number;
  timeSeconds: number;
  gaitPhase: number;
  horizontalSpeed: number;
  walkSpeed: number;
  sprinting: boolean;
  localVelocityX: number;
  localVelocityZ: number;
  grounded: boolean;
  verticalSpeed: number;
  attackPose: AttackPose;
  attackProgress: number;
  attackActive: boolean;
  attackSide: number;
  specialActive: boolean;
  attackClip: string | null;
  moveLabel: string;
  isGrabbing: boolean;
  isGrabbed: boolean;
  grabProgress: number;
  grabTargetPart: string | null;
  grabContactSide: -1 | 1;
  carryingRubble: boolean;
  landingRecovery: number;
  impactReactWeight: number;
  impactZone: 'head' | 'torso' | 'lower';
  impactSide: -1 | 1;
}

const clamp01 = (value: number): number => THREE.MathUtils.clamp(value, 0, 1);
const smooth01 = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const pulse = (value: number, start: number, end: number): number =>
  smooth01((value - start) / Math.max(1e-5, end - start));

function addRotation(bones: ReadonlyMap<string, THREE.Object3D>, name: string, x = 0, y = 0, z = 0): void {
  const bone = bones.get(name);
  if (!bone) return;
  bone.rotation.x += x;
  bone.rotation.y += y;
  bone.rotation.z += z;
}

function addPosition(bones: ReadonlyMap<string, THREE.Object3D>, name: string, x = 0, y = 0, z = 0): void {
  const bone = bones.get(name);
  if (!bone) return;
  bone.position.x += x;
  bone.position.y += y;
  bone.position.z += z;
}

/**
 * A restrained additive performance layer for the skinned GLB. The mixer owns
 * authored clips; this layer restores connective motion between pelvis, spine,
 * shoulders, elbows, hands, feet and tail. It is visual-only and does not touch
 * physics, hit timing or hurt volumes.
 */
export function applyPyroclastPerformance(
  bones: ReadonlyMap<string, THREE.Object3D>,
  frame: PyroclastPerformanceFrame,
  clipProgress: number,
  overlayStrength = 0.14,
): void {
  const side = frame.attackSide < 0 ? -1 : 1;
  const strength = THREE.MathUtils.clamp(overlayStrength, 0, 1);
  const addLayerRotation = (name: string, x = 0, y = 0, z = 0): void =>
    addRotation(bones, name, x * strength, y * strength, z * strength);
  const addLayerPosition = (name: string, x = 0, y = 0, z = 0): void =>
    addPosition(bones, name, x * strength, y * strength, z * strength);
  const p = clamp01(frame.attackActive ? frame.attackProgress : clipProgress);
  const isRubbleThrow = frame.attackActive && frame.moveLabel.toLowerCase().includes('roca lanzada');
  const speedRatio = THREE.MathUtils.clamp(frame.horizontalSpeed / Math.max(1, frame.walkSpeed), 0, 1.65);
  const moveWeight = smooth01(speedRatio / 0.42);
  const runWeight = frame.sprinting ? 1 : 0;
  const phase = frame.gaitPhase;
  const waveL = Math.sin(phase);
  const waveR = Math.sin(phase + Math.PI * 0.94);
  const liftL = Math.pow(Math.max(0, waveL), 1.25);
  const liftR = Math.pow(Math.max(0, waveR), 1.25);
  const localX = THREE.MathUtils.clamp(frame.localVelocityX / Math.max(1, frame.walkSpeed), -1.3, 1.3);
  const localZ = THREE.MathUtils.clamp(frame.localVelocityZ / Math.max(1, frame.walkSpeed), -1.3, 1.3);

  // Video-guided heavy-creature locomotion: the stride starts at the hips,
  // folds through knees/ankles, counter-swings through the shoulders and ends
  // in the hands/tail. Sprinting drops the chest and brings the forelimbs lower,
  // giving Pyroclast a powerful, near-quadrupedal charge instead of a stiff run.
  const locomoting = frame.grounded && moveWeight > 0.025 && !frame.attackActive &&
    !frame.isGrabbing && !frame.isGrabbed && !frame.carryingRubble;
  if (locomoting) {
    const stride = 1.0 + moveWeight * 0.58 + runWeight * 0.38;
    const bounce = Math.abs(Math.sin(phase * 2)) * (0.058 + runWeight * 0.045);
    const runCrouch = runWeight * smooth01((speedRatio - 0.72) / 0.62);
    const armSwingL = waveR * stride;
    const armSwingR = waveL * stride;

    addLayerPosition('Pelvis', 0, bounce, -0.035 * Math.max(0, localZ));
    addLayerRotation('Pelvis', 0.045 * Math.cos(phase * 2) + 0.105 * runCrouch,
      0.12 * waveL * moveWeight, -0.12 * localX);
    addLayerRotation('Spine_Lower', -0.055 * Math.cos(phase * 2) + 0.075 * runCrouch,
      -0.09 * waveL * moveWeight, 0.055 * localX);
    addLayerRotation('Spine_Upper', 0.045 * Math.cos(phase * 2 + 0.4) - 0.035 * runCrouch,
      0.12 * waveR * moveWeight, -0.075 * localX);
    addLayerRotation('Chest', -0.04 * Math.cos(phase * 2 + 0.65) - 0.115 * runCrouch,
      -0.105 * waveL * moveWeight, 0.05 * localX);
    addLayerRotation('Neck', 0.035 * Math.cos(phase * 2 + 1.0) + 0.035 * runCrouch,
      -0.045 * waveR, 0.035 * localX);
    addLayerRotation('Head', -0.04 * Math.cos(phase * 2 + 1.1) - 0.025 * runCrouch,
      0.04 * waveL, 0.025 * localX);

    // Legs show a visible lift, fold and plant. Running increases knee drive
    // and ankle recovery so the feet no longer slide as rigid blocks.
    addLayerRotation('Hip.L', 0.29 * waveL * stride, 0, -0.065 * liftL);
    addLayerRotation('Hip.R', 0.29 * waveR * stride, 0, 0.065 * liftR);
    addLayerRotation('Knee.L', 0.42 * liftL + 0.1 * runCrouch, 0, 0);
    addLayerRotation('Knee.R', 0.4 * liftR + 0.1 * runCrouch, 0, 0);
    addLayerRotation('Ankle.L', -0.2 * liftL + 0.12 * Math.max(0, -waveL), 0, -0.022);
    addLayerRotation('Ankle.R', -0.2 * liftR + 0.12 * Math.max(0, -waveR), 0, 0.022);
    addLayerRotation('Toe1.L', 0.075 * Math.max(0, -waveL) + 0.035 * liftL, 0, 0);
    addLayerRotation('Toe1.R', 0.075 * Math.max(0, -waveR) + 0.035 * liftR, 0, 0);

    // Arms counter-swing independently; elbows stay flexed and wrists lag at
    // the end of each stride. The hands remain expressive rather than clenched.
    addLayerRotation('Shoulder.L', 0.035 * armSwingL, 0, -0.055 * waveR);
    addLayerRotation('Shoulder.R', 0.035 * armSwingR, 0, 0.055 * waveL);
    addLayerRotation('UpperArm.L', -0.27 * armSwingL - 0.13 * runCrouch, 0, -0.09 * localX);
    addLayerRotation('UpperArm.R', -0.27 * armSwingR - 0.13 * runCrouch, 0, 0.09 * localX);
    addLayerRotation('Forearm.L', -0.16 - 0.13 * liftR - 0.15 * runCrouch, 0, -0.035);
    addLayerRotation('Forearm.R', -0.16 - 0.13 * liftL - 0.15 * runCrouch, 0, 0.035);
    addLayerRotation('Hand.L', 0.075 * armSwingL + 0.035 * Math.sin(phase - 0.65), 0, -0.045);
    addLayerRotation('Hand.R', 0.075 * armSwingR + 0.035 * Math.sin(phase - 0.8), 0, 0.045);
    for (const finger of ['Finger1', 'Finger2', 'Finger3']) {
      const curl = finger === 'Finger1' ? 0.055 : finger === 'Finger2' ? 0.07 : 0.085;
      addLayerRotation(`${finger}.L`, -curl * (0.6 + liftR), 0, -0.018);
      addLayerRotation(`${finger}.R`, -curl * (0.6 + liftL), 0, 0.018);
    }

    // Tail counterbalances the pelvis with delayed waves from base to tip.
    addLayerRotation('Tail_Base', 0.09 * Math.sin(phase - 0.45), 0.19 * Math.sin(phase - 0.7), 0);
    addLayerRotation('Tail_01', 0.075 * Math.sin(phase - 1.0), 0.12 * Math.sin(phase - 1.15), 0);
    addLayerRotation('Tail_02', 0.075 * Math.sin(phase - 1.45), 0.09 * Math.sin(phase - 1.6), 0);
    addLayerRotation('Tail_03', 0.08 * Math.sin(phase - 1.9), 0.07 * Math.sin(phase - 2.05), 0);
    addLayerRotation('Tail_04', 0.08 * Math.sin(phase - 2.3), 0.045 * Math.sin(phase - 2.45), 0);
    addLayerRotation('Tail_Tip', 0.13 * Math.sin(phase - 2.7), 0.07 * Math.sin(phase - 2.85), 0);
  }

  const idling = frame.grounded && !locomoting && !frame.attackActive &&
    !frame.isGrabbing && !frame.isGrabbed && !frame.carryingRubble && !frame.specialActive;
  if (idling) {
    const breath = Math.sin(frame.timeSeconds * 2.15);
    const weightShift = Math.sin(frame.timeSeconds * 0.82 + 0.7);
    addLayerPosition('Pelvis', 0, 0.012 * breath, 0);
    addLayerRotation('Pelvis', 0.018 * breath, 0, 0.025 * weightShift);
    addLayerRotation('Spine_Lower', -0.025 * breath, 0, -0.018 * weightShift);
    addLayerRotation('Spine_Upper', 0.032 * breath, 0, 0.015 * weightShift);
    addLayerRotation('Chest', 0.045 * breath, 0, 0);
    addLayerRotation('Neck', -0.018 * breath, 0.012 * weightShift, 0);
    addLayerRotation('Head', -0.018 * breath, -0.018 * weightShift, 0);
    addLayerRotation('Tail_Base', 0.018 * Math.sin(frame.timeSeconds * 1.35), 0.04 * weightShift, 0);
    addLayerRotation('Tail_03', 0.025 * Math.sin(frame.timeSeconds * 1.35 - 1.1), 0.025 * weightShift, 0);
  }

  // Jump: load the hips, swing the forelimbs up, tuck the knees at the apex,
  // then brace the arms and extend the lower legs for a heavy landing.
  if (!frame.grounded && !frame.isGrabbed && !frame.isGrabbing) {
    const ascending = smooth01((frame.verticalSpeed - 0.25) / 7.0);
    const descending = smooth01((-frame.verticalSpeed - 0.3) / 8.5);
    const apex = clamp01(1 - Math.max(ascending, descending) * 1.18);
    const air = 1;
    addLayerRotation('Pelvis', -0.095 * ascending + 0.085 * descending, 0, 0.025 * Math.sin(frame.timeSeconds * 3));
    addLayerRotation('Spine_Lower', -0.075 * ascending + 0.095 * descending, 0, 0);
    addLayerRotation('Spine_Upper', 0.105 * ascending - 0.105 * descending, 0, 0);
    addLayerRotation('Chest', 0.12 * ascending - 0.12 * descending, 0, 0);
    addLayerRotation('Neck', -0.055 * ascending + 0.065 * descending, 0, 0);
    addLayerRotation('Head', -0.075 * ascending + 0.08 * descending, 0, 0);
    addLayerRotation('Hip.L', 0.16 * air + 0.12 * descending, 0, -0.025);
    addLayerRotation('Hip.R', 0.17 * air + 0.1 * descending, 0, 0.025);
    addLayerRotation('Knee.L', 0.22 * ascending + 0.35 * apex + 0.2 * descending, 0, 0);
    addLayerRotation('Knee.R', 0.21 * ascending + 0.34 * apex + 0.18 * descending, 0, 0);
    addLayerRotation('Ankle.L', -0.12 * ascending + 0.16 * descending, 0, 0);
    addLayerRotation('Ankle.R', -0.11 * ascending + 0.15 * descending, 0, 0);
    addLayerRotation('UpperArm.L', -0.28 * ascending - 0.18 * apex + 0.18 * descending, 0, -0.14);
    addLayerRotation('UpperArm.R', -0.27 * ascending - 0.18 * apex + 0.17 * descending, 0, 0.14);
    addLayerRotation('Forearm.L', -0.12 * ascending - 0.12 * apex - 0.2 * descending, 0, -0.025);
    addLayerRotation('Forearm.R', -0.12 * ascending - 0.12 * apex - 0.2 * descending, 0, 0.025);
    addLayerRotation('Hand.L', 0.08 * descending, 0, -0.035);
    addLayerRotation('Hand.R', 0.08 * descending, 0, 0.035);
    addLayerRotation('Tail_Base', 0.11 * ascending - 0.13 * descending, 0, 0);
    addLayerRotation('Tail_02', 0.09 * ascending - 0.1 * descending, 0, 0);
    addLayerRotation('Tail_04', 0.07 * ascending - 0.08 * descending, 0, 0);
    addLayerRotation('Tail_Tip', 0.12 * ascending - 0.14 * descending, 0, 0);
  }

  if (frame.grounded && frame.landingRecovery > 0.001 && !frame.attackActive) {
    const settle = smooth01(frame.landingRecovery / 0.58);
    addLayerPosition('Pelvis', 0, -0.075 * settle, 0);
    addLayerRotation('Pelvis', 0.12 * settle, 0, 0);
    addLayerRotation('Hip.L', 0.2 * settle, 0, -0.025);
    addLayerRotation('Hip.R', 0.18 * settle, 0, 0.025);
    addLayerRotation('Knee.L', 0.32 * settle, 0, 0);
    addLayerRotation('Knee.R', 0.29 * settle, 0, 0);
    addLayerRotation('Ankle.L', -0.13 * settle, 0, 0);
    addLayerRotation('Ankle.R', -0.12 * settle, 0, 0);
    addLayerRotation('Spine_Lower', 0.085 * settle, 0, 0);
    addLayerRotation('Spine_Upper', -0.065 * settle, 0, 0);
    addLayerRotation('Chest', -0.085 * settle, 0, 0);
    addLayerRotation('UpperArm.L', -0.2 * settle, 0, -0.085);
    addLayerRotation('UpperArm.R', -0.2 * settle, 0, 0.085);
    addLayerRotation('Forearm.L', -0.18 * settle, 0, 0);
    addLayerRotation('Forearm.R', -0.18 * settle, 0, 0);
    addLayerRotation('Tail_Base', -0.07 * settle, 0.11 * settle, 0);
    addLayerRotation('Tail_Tip', 0.1 * settle, -0.13 * settle, 0);
  }

  // Attacks are layered as a connected kinetic chain. Anticipation starts in the
  // hips, torque travels through the spine/chest, then shoulder/elbow/hand follow.
  if (frame.attackActive && frame.attackPose !== 'none' && !isRubbleThrow) {
    const load = 1 - pulse(p, 0.08, 0.36);
    const drive = pulse(p, 0.22, 0.48) * (1 - pulse(p, 0.62, 0.84));
    const follow = pulse(p, 0.48, 0.72) * (1 - pulse(p, 0.82, 0.98));
    const leadSide = side > 0 ? 'R' : 'L';
    const trailSide = side > 0 ? 'L' : 'R';
    const leadArm = `UpperArm.${leadSide}`;
    const trailArm = `UpperArm.${trailSide}`;
    const leadForearm = `Forearm.${leadSide}`;

    switch (frame.attackPose) {
      case 'jab':
        addLayerRotation('Pelvis', -side * 0.09 * load + side * 0.12 * drive, 0, side * 0.025 * drive);
        addLayerRotation('Spine_Lower', -side * 0.09 * load + side * 0.1 * drive, 0, 0);
        addLayerRotation('Spine_Upper', side * 0.055 * load - side * 0.075 * drive, 0, 0);
        addLayerRotation('Chest', side * 0.08 * load - side * 0.15 * drive + side * 0.08 * follow, 0, 0);
        addLayerRotation(`Shoulder.${leadSide}`, 0, 0, -side * 0.08 * drive);
        addLayerRotation(leadArm, -0.16 * load - 0.28 * drive + 0.16 * follow, 0, side * 0.045);
        addLayerRotation(leadForearm, -0.12 * load - 0.22 * drive + 0.1 * follow, 0, 0);
        addLayerRotation(`Hand.${leadSide}`, -0.08 * drive + 0.12 * follow, 0, 0);
        addLayerRotation(trailArm, -0.09 * load + 0.06 * follow, 0, -side * 0.035);
        addLayerRotation(`Forearm.${trailSide}`, -0.06 * load, 0, 0);
        addLayerRotation('Tail_Base', 0.06 * load - 0.08 * drive, -side * 0.1 * drive, 0);
        break;
      case 'cross':
      case 'lunge':
        addLayerRotation('Pelvis', -side * 0.2 * load + side * 0.25 * drive, 0, side * 0.045 * drive);
        addLayerRotation('Spine_Lower', -side * 0.16 * load + side * 0.18 * drive, 0, 0);
        addLayerRotation('Spine_Upper', side * 0.1 * load - side * 0.18 * drive, 0, 0);
        addLayerRotation('Chest', side * 0.13 * load - side * 0.29 * drive + side * 0.12 * follow, 0, 0);
        addLayerRotation(`Shoulder.${leadSide}`, 0, 0, -side * 0.1 * drive);
        addLayerRotation(leadArm, -0.2 * load - 0.36 * drive + 0.22 * follow, 0, side * 0.065 * drive);
        addLayerRotation(leadForearm, -0.16 * load - 0.24 * drive + 0.14 * follow, 0, 0);
        addLayerRotation(`Hand.${leadSide}`, -0.12 * drive + 0.17 * follow, 0, 0);
        addLayerRotation(trailArm, -0.1 * load + 0.08 * follow, 0, -side * 0.055);
        addLayerRotation(`Forearm.${trailSide}`, -0.1 * load, 0, 0);
        addLayerRotation('Hip.L', 0.075 * drive, 0, 0);
        addLayerRotation('Hip.R', -0.075 * drive, 0, 0);
        addLayerRotation('Knee.L', 0.075 * drive, 0, 0);
        addLayerRotation('Knee.R', 0.065 * drive, 0, 0);
        addLayerRotation('Tail_Base', -side * 0.16 * drive, side * 0.13 * load, 0);
        break;
      case 'uppercut':
        addLayerRotation('Pelvis', 0.16 * load - 0.22 * drive, 0, 0);
        addLayerRotation('Spine_Lower', 0.14 * load - 0.18 * drive, 0, 0);
        addLayerRotation('Spine_Upper', -0.11 * load + 0.16 * drive, 0, 0);
        addLayerRotation('Chest', -0.14 * load + 0.25 * drive, 0, 0);
        addLayerRotation('Hip.L', 0.12 * load - 0.08 * drive, 0, 0);
        addLayerRotation('Hip.R', 0.12 * load - 0.08 * drive, 0, 0);
        addLayerRotation('Knee.L', 0.17 * load - 0.07 * drive, 0, 0);
        addLayerRotation('Knee.R', 0.16 * load - 0.07 * drive, 0, 0);
        addLayerRotation(leadArm, -0.22 * load - 0.37 * drive + 0.22 * follow, 0, 0);
        addLayerRotation(leadForearm, -0.16 * load - 0.2 * drive + 0.12 * follow, 0, 0);
        addLayerRotation(`Hand.${leadSide}`, -0.12 * drive + 0.15 * follow, 0, 0);
        addLayerRotation(trailArm, 0.08 * load - 0.06 * drive, 0, 0);
        addLayerRotation(`Forearm.${trailSide}`, -0.1 * load, 0, 0);
        break;
      case 'sweep':
        addLayerRotation('Pelvis', -side * 0.14 * load + side * 0.19 * drive, 0, 0);
        addLayerRotation('Spine_Lower', -side * 0.1 * load + side * 0.14 * drive, 0, 0);
        addLayerRotation('Chest', side * 0.08 * load - side * 0.14 * drive, 0, 0);
        addLayerRotation('Hip.L', 0.045 * drive, 0, 0);
        addLayerRotation('Hip.R', -0.045 * drive, 0, 0);
        addLayerRotation('UpperArm.L', -0.08 * load - 0.12 * drive + 0.06 * follow, 0, 0);
        addLayerRotation('UpperArm.R', -0.07 * load - 0.1 * drive + 0.05 * follow, 0, 0);
        addLayerRotation('Tail_Base', 0, -side * 0.18 * drive, 0);
        addLayerRotation('Tail_02', 0, -side * 0.14 * drive, 0);
        addLayerRotation('Tail_04', 0, -side * 0.1 * follow, 0);
        break;
      case 'heavy':
      case 'finisher':
      case 'meteor':
        addLayerPosition('Pelvis', 0, -0.035 * load + 0.025 * drive, 0);
        addLayerRotation('Pelvis', 0.07 * load - 0.08 * drive, -side * 0.06 * load + side * 0.08 * drive, 0);
        addLayerRotation('Hip.L', 0.08 * load - 0.04 * drive, 0, 0);
        addLayerRotation('Hip.R', 0.07 * load - 0.04 * drive, 0, 0);
        addLayerRotation('Knee.L', 0.1 * load, 0, 0);
        addLayerRotation('Knee.R', 0.09 * load, 0, 0);
        addLayerRotation('Spine_Lower', -0.04 * load + 0.11 * drive, 0, 0);
        addLayerRotation('Spine_Upper', 0.05 * load - 0.1 * drive, 0, 0);
        addLayerRotation('Chest', 0.08 * load - 0.16 * drive + 0.07 * follow, 0, 0);
        addLayerRotation('UpperArm.L', -0.1 * load - 0.16 * drive + 0.1 * follow, 0, -0.035);
        addLayerRotation('UpperArm.R', -0.1 * load - 0.16 * drive + 0.1 * follow, 0, 0.035);
        addLayerRotation('Forearm.L', -0.06 * drive + 0.05 * follow, 0, 0);
        addLayerRotation('Forearm.R', -0.06 * drive + 0.05 * follow, 0, 0);
        addLayerRotation('Tail_Base', 0.07 * load - 0.08 * drive + 0.04 * follow, -side * 0.07 * drive, 0);
        break;
      case 'airspin':
        addLayerRotation('Pelvis', 0, side * 0.16 * Math.sin(p * Math.PI * 2), 0.08 * Math.sin(p * Math.PI));
        addLayerRotation('Chest', 0, side * 0.2 * Math.sin(p * Math.PI * 2), 0);
        addLayerRotation('UpperArm.L', -0.08, 0, -0.06);
        addLayerRotation('UpperArm.R', -0.08, 0, 0.06);
        break;
      case 'grab':
        addLayerRotation('Pelvis', -0.035 * load, 0, 0);
        addLayerRotation('Spine_Lower', -0.04 * load, 0, 0);
        addLayerRotation('Chest', 0.075 * drive, 0, 0);
        addLayerRotation('UpperArm.L', -0.12 - 0.12 * drive, 0, -0.08);
        addLayerRotation('UpperArm.R', -0.12 - 0.12 * drive, 0, 0.08);
        addLayerRotation('Forearm.L', -0.08 * drive, 0, 0);
        addLayerRotation('Forearm.R', -0.08 * drive, 0, 0);
        break;
      default:
        break;
    }
    addLayerRotation('Neck', -0.025 * drive + 0.018 * follow, 0, side * 0.018 * drive);
    addLayerRotation('Head', -0.035 * drive + 0.025 * follow, 0, -side * 0.025 * drive);
    addLayerRotation('Tail_Base', -0.025 * drive + 0.025 * follow, side * 0.05 * load, 0);
  }

  // The rubble stays parented to the carry socket through this sequence. The
  // hands load the prop, lift it, drive forward, then release at the engine's
  // matching 72% progress cue. This makes the visual throw and projectile birth
  // occur at the same animation beat instead of popping away on input.
  if (isRubbleThrow) {
    const brace = 1 - pulse(p, 0.03, 0.25);
    const lift = pulse(p, 0.16, 0.44) * (1 - pulse(p, 0.48, 0.62));
    const drive = pulse(p, 0.43, 0.72);
    const follow = pulse(p, 0.7, 0.94);
    addLayerPosition('Pelvis', 0, -0.045 * brace + 0.018 * drive, 0);
    addLayerRotation('Pelvis', 0.11 * brace - 0.12 * drive + 0.035 * follow, 0, -0.055 * brace);
    addLayerRotation('Hip.L', 0.17 * brace - 0.08 * drive, 0, -0.025);
    addLayerRotation('Hip.R', 0.16 * brace - 0.075 * drive, 0, 0.025);
    addLayerRotation('Knee.L', 0.2 * brace - 0.09 * drive, 0, 0);
    addLayerRotation('Knee.R', 0.18 * brace - 0.085 * drive, 0, 0);
    addLayerRotation('Ankle.L', -0.06 * brace + 0.04 * drive, 0, 0);
    addLayerRotation('Ankle.R', -0.055 * brace + 0.035 * drive, 0, 0);
    addLayerRotation('Spine_Lower', -0.12 * brace + 0.13 * drive, 0, 0.035 * drive);
    addLayerRotation('Spine_Upper', 0.08 * brace - 0.12 * drive + 0.04 * follow, 0, -0.025 * drive);
    addLayerRotation('Chest', 0.13 * brace - 0.2 * drive + 0.08 * follow, 0, 0);
    for (const armSide of ['L', 'R']) {
      const sign = armSide === 'L' ? -1 : 1;
      addLayerRotation(`Shoulder.${armSide}`, -0.07 * brace - 0.1 * lift - 0.06 * drive, 0, sign * (0.12 * brace + 0.06 * drive));
      addLayerRotation(`UpperArm.${armSide}`, -0.18 * brace - 0.13 * lift - 0.25 * drive + 0.08 * follow, 0, sign * 0.1);
      addLayerRotation(`Forearm.${armSide}`, -0.28 * brace - 0.18 * lift + 0.04 * drive + 0.12 * follow, 0, sign * 0.035);
      addLayerRotation(`Hand.${armSide}`, -0.08 * brace + 0.14 * drive, 0, sign * 0.025);
      for (const finger of ['Finger1', 'Finger2', 'Finger3']) {
        const curl = finger === 'Finger1' ? 0.38 : finger === 'Finger2' ? 0.48 : 0.55;
        addLayerRotation(`${finger}.${armSide}`, -curl * (brace + lift * 0.7) + 0.18 * drive, 0, sign * 0.02);
      }
    }
    addLayerRotation('Neck', -0.035 * brace + 0.055 * drive, 0, 0);
    addLayerRotation('Head', -0.045 * brace + 0.075 * drive + 0.035 * follow, 0, 0);
    addLayerRotation('Tail_Base', 0.08 * brace - 0.12 * drive + 0.08 * follow, 0.1 * drive, 0);
    addLayerRotation('Tail_02', 0.045 * brace - 0.1 * drive + 0.06 * follow, -0.06 * drive, 0);
    addLayerRotation('Tail_Tip', 0.08 * drive - 0.12 * follow, -0.1 * drive, 0);
  }

  // Pyroclast's ranged magma cast and tectonic ultimate get separate silhouettes,
  // rather than borrowing the same jab/uppercut pose as an ordinary attack.
  if (frame.specialActive) {
    const charge = 1 - pulse(p, 0.12, 0.46);
    const release = pulse(p, 0.36, 0.62) * (1 - pulse(p, 0.68, 0.92));
    const tectonic = frame.attackClip === 'Special_Tectonic_Eruption';
    if (tectonic) {
      addLayerPosition('Pelvis', 0, -0.045 * charge, 0);
      addLayerRotation('Pelvis', 0.08 * charge - 0.1 * release, 0, 0);
      addLayerRotation('Hip.L', 0.08 * charge, 0, 0);
      addLayerRotation('Hip.R', 0.08 * charge, 0, 0);
      addLayerRotation('Knee.L', 0.1 * charge, 0, 0);
      addLayerRotation('Knee.R', 0.1 * charge, 0, 0);
      addLayerRotation('Spine_Lower', 0.04 * charge, 0, 0);
      addLayerRotation('Spine_Upper', -0.06 * release, 0, 0);
      addLayerRotation('Chest', -0.12 * release, 0, 0);
      addLayerRotation('UpperArm.L', -0.1 * charge - 0.12 * release, 0, -0.08);
      addLayerRotation('UpperArm.R', -0.1 * charge - 0.12 * release, 0, 0.08);
      addLayerRotation('Tail_Base', 0.08 * charge - 0.05 * release, 0, 0);
    } else {
      addLayerPosition('Pelvis', 0, -0.035 * charge, 0);
      addLayerRotation('Pelvis', 0.05 * charge - 0.08 * release, 0, 0);
      addLayerRotation('Spine_Lower', 0.04 * charge - 0.06 * release, 0, 0);
      addLayerRotation('Spine_Upper', -0.07 * charge + 0.09 * release, 0, 0);
      addLayerRotation('Chest', -0.08 * charge + 0.14 * release, 0, 0);
      addLayerRotation('UpperArm.L', -0.04 * charge - 0.12 * release, 0, -0.08 * charge);
      addLayerRotation('UpperArm.R', 0.1 * charge - 0.22 * release, 0, 0.06);
      addLayerRotation('Forearm.R', -0.08 * release, 0, 0);
      addLayerRotation('Hand.R', 0.06 * release, 0, 0);
      addLayerRotation('Neck', -0.04 * release, 0, 0);
      addLayerRotation('Head', -0.06 * release, 0, 0);
      addLayerRotation('Tail_Base', 0.045 * charge - 0.07 * release, 0, 0);
    }
  }

  // Grabber, captured victim and carried prop each have distinct silhouettes.
  if (frame.isGrabbing) {
    const hold = clamp01(frame.grabProgress);
    const reach = 0.68 + hold * 0.42;
    const brace = Math.sin(frame.timeSeconds * 5.2) * 0.045;
    const side = frame.grabContactSide < 0 ? -1 : 1;
    const partBias = frame.grabTargetPart === 'head' ? -0.08
      : frame.grabTargetPart === 'lower' || frame.grabTargetPart === 'pelvis' ? 0.07 : 0;
    addLayerRotation('Pelvis', -0.18, 0, -brace * 1.55);
    addLayerRotation('Hip.L', 0.12 + partBias, 0, -0.045);
    addLayerRotation('Hip.R', 0.085 + partBias, 0, 0.045);
    addLayerRotation('Knee.L', 0.19, 0, -0.018);
    addLayerRotation('Knee.R', 0.15, 0, 0.018);
    addLayerRotation('Ankle.L', -0.055, 0, 0);
    addLayerRotation('Ankle.R', -0.045, 0, 0);
    addLayerRotation('Spine_Lower', -0.14, side * 0.055, brace);
    addLayerRotation('Spine_Upper', 0.12, -side * 0.065, -brace * 1.55);
    addLayerRotation('Chest', 0.18, -side * 0.065, 0);
    addLayerRotation('Shoulder.L', -0.045, 0, -0.15);
    addLayerRotation('Shoulder.R', -0.045, 0, 0.15);
    addLayerRotation('UpperArm.L', -reach * (side > 0 ? 0.58 : 0.52), 0, -0.24);
    addLayerRotation('UpperArm.R', -reach * (side < 0 ? 0.58 : 0.52), 0, 0.24);
    addLayerRotation('Forearm.L', -0.42 - hold * 0.12, 0, -0.045);
    addLayerRotation('Forearm.R', -0.42 - hold * 0.12, 0, 0.045);
    addLayerRotation('Hand.L', -0.11, 0, -0.04);
    addLayerRotation('Hand.R', -0.11, 0, 0.04);
    for (const finger of ['Finger1', 'Finger2', 'Finger3']) {
      const curl = finger === 'Finger1' ? 0.46 : finger === 'Finger2' ? 0.58 : 0.66;
      addLayerRotation(`${finger}.L`, -curl, 0, -0.025);
      addLayerRotation(`${finger}.R`, -curl, 0, 0.025);
    }
    addLayerRotation('Neck', -0.045, side * 0.04, 0);
    addLayerRotation('Head', -0.075, -side * 0.07, 0);
    addLayerRotation('Tail_Base', 0.065, -brace * 1.8, 0);
    addLayerRotation('Tail_03', 0.075, -brace * 2.3, 0);
  }
  if (frame.isGrabbed) {
    const struggle = Math.sin(frame.timeSeconds * 8.5);
    const counter = Math.sin(frame.timeSeconds * 8.5 - 0.9);
    addLayerRotation('Pelvis', 0.065, 0, struggle * 0.085);
    addLayerRotation('Hip.L', 0.12 + Math.max(0, struggle) * 0.12, 0, -0.035);
    addLayerRotation('Hip.R', 0.12 + Math.max(0, -struggle) * 0.12, 0, 0.035);
    addLayerRotation('Knee.L', 0.18 + Math.max(0, struggle) * 0.18, 0, 0);
    addLayerRotation('Knee.R', 0.18 + Math.max(0, -struggle) * 0.18, 0, 0);
    addLayerRotation('Ankle.L', -0.07 + counter * 0.045, 0, 0);
    addLayerRotation('Ankle.R', -0.07 - counter * 0.045, 0, 0);
    addLayerRotation('Spine_Lower', 0.025, 0, struggle * 0.09);
    addLayerRotation('Spine_Upper', -0.035, 0, -struggle * 0.08);
    addLayerRotation('Chest', -0.065, 0, -struggle * 0.11);
    addLayerRotation('UpperArm.L', -0.12 + struggle * 0.16, 0, -0.2 - counter * 0.05);
    addLayerRotation('UpperArm.R', -0.12 - struggle * 0.16, 0, 0.2 + counter * 0.05);
    addLayerRotation('Forearm.L', -0.28 - Math.max(0, struggle) * 0.15, 0, -0.035);
    addLayerRotation('Forearm.R', -0.28 - Math.max(0, -struggle) * 0.15, 0, 0.035);
    addLayerRotation('Hand.L', -0.035 + counter * 0.08, 0, -0.045);
    addLayerRotation('Hand.R', -0.035 - counter * 0.08, 0, 0.045);
    for (const finger of ['Finger1', 'Finger2', 'Finger3']) {
      addLayerRotation(`${finger}.L`, -0.22 - Math.max(0, struggle) * 0.42, 0, -0.025);
      addLayerRotation(`${finger}.R`, -0.22 - Math.max(0, -struggle) * 0.42, 0, 0.025);
    }
    addLayerRotation('Neck', struggle * 0.075, 0, counter * 0.055);
    addLayerRotation('Head', struggle * 0.11, 0, counter * 0.085);
    addLayerRotation('Tail_Base', 0.04, struggle * 0.09, 0);
    addLayerRotation('Tail_02', 0.06, counter * 0.12, 0);
    addLayerRotation('Tail_Tip', 0.09, struggle * 0.17, 0);
  }

  // Directional, joint-driven hit response. Previously the combat recoil mostly
  // rotated the hidden procedural bodyGroup; the visible skinned GLB barely
  // reacted. This layer propagates the impact through the actual Pyroclast rig.
  const impact = clamp01(frame.impactReactWeight);
  if (impact > 0.015) {
    const hitSide = frame.impactSide < 0 ? -1 : 1;
    const struckArm = hitSide > 0 ? 'R' : 'L';
    const braceArm = hitSide > 0 ? 'L' : 'R';
    const snap = impact * (0.72 + 0.28 * Math.sin(frame.timeSeconds * 24));
    addLayerRotation('Pelvis', 0.045 * snap, 0, hitSide * 0.075 * snap);
    addLayerRotation('Spine_Lower', 0.055 * snap, 0, hitSide * 0.065 * snap);
    addLayerRotation('Spine_Upper', -0.075 * snap, 0, -hitSide * 0.09 * snap);
    addLayerRotation('Chest', -0.12 * snap, 0, -hitSide * 0.11 * snap);
    addLayerRotation('Shoulder.L', -0.04 * snap, 0, -0.08 * snap);
    addLayerRotation('Shoulder.R', -0.04 * snap, 0, 0.08 * snap);
    addLayerRotation(`UpperArm.${struckArm}`, -0.16 * snap, 0, hitSide * 0.28 * snap);
    addLayerRotation(`Forearm.${struckArm}`, -0.11 * snap, 0, hitSide * 0.09 * snap);
    addLayerRotation(`UpperArm.${braceArm}`, -0.22 * snap, 0, -hitSide * 0.13 * snap);
    addLayerRotation(`Forearm.${braceArm}`, -0.19 * snap, 0, 0);
    addLayerRotation(`Hand.${struckArm}`, 0.12 * snap, 0, hitSide * 0.08 * snap);
    for (const finger of ['Finger1', 'Finger2', 'Finger3']) {
      addLayerRotation(`${finger}.${struckArm}`, 0.16 * snap, 0, hitSide * 0.035 * snap);
    }
    if (frame.impactZone === 'head') {
      addLayerRotation('Neck', 0.19 * snap, 0, hitSide * 0.13 * snap);
      addLayerRotation('Head', 0.24 * snap, 0, hitSide * 0.18 * snap);
      addLayerRotation('Jaw', 0.12 * snap, 0, 0);
      addLayerRotation('Knee.L', 0.06 * snap, 0, 0);
      addLayerRotation('Knee.R', 0.06 * snap, 0, 0);
    } else if (frame.impactZone === 'lower') {
      addLayerRotation(`Hip.${struckArm}`, 0.15 * snap, 0, hitSide * 0.08 * snap);
      addLayerRotation(`Knee.${struckArm}`, 0.24 * snap, 0, 0);
      addLayerRotation(`Ankle.${struckArm}`, -0.14 * snap, 0, 0);
      addLayerRotation('Pelvis', 0.12 * snap, 0, hitSide * 0.12 * snap);
      addLayerRotation('Chest', 0.065 * snap, 0, -hitSide * 0.07 * snap);
    } else {
      addLayerRotation('Spine_Lower', 0.09 * snap, 0, hitSide * 0.07 * snap);
      addLayerRotation('Hip.L', 0.11 * snap, 0, -hitSide * 0.045 * snap);
      addLayerRotation('Hip.R', 0.11 * snap, 0, hitSide * 0.045 * snap);
      addLayerRotation('Knee.L', 0.09 * snap, 0, 0);
      addLayerRotation('Knee.R', 0.09 * snap, 0, 0);
    }
    addLayerRotation('Tail_Base', -0.06 * snap, hitSide * 0.12 * snap, 0);
    addLayerRotation('Tail_02', -0.04 * snap, -hitSide * 0.15 * snap, 0);
    addLayerRotation('Tail_Tip', 0.08 * snap, -hitSide * 0.2 * snap, 0);
  }
  if (frame.carryingRubble) {
    const loadSway = Math.sin(frame.timeSeconds * 2.4);
    const step = frame.grounded && moveWeight > 0.02 ? waveL * 0.06 : 0;
    addLayerPosition('Pelvis', 0, -0.025 + Math.abs(loadSway) * 0.008, 0);
    addLayerRotation('Pelvis', 0.055, 0, -0.035 * loadSway + step);
    addLayerRotation('Hip.L', 0.08 + step, 0, -0.025);
    addLayerRotation('Hip.R', 0.08 - step, 0, 0.025);
    addLayerRotation('Knee.L', 0.09 + Math.max(0, step), 0, 0);
    addLayerRotation('Knee.R', 0.09 + Math.max(0, -step), 0, 0);
    addLayerRotation('Spine_Lower', -0.07, 0, 0.025 * loadSway);
    addLayerRotation('Spine_Upper', 0.035, 0, -0.018 * loadSway);
    addLayerRotation('Chest', 0.085, 0, 0);
    addLayerRotation('Shoulder.L', 0, 0, -0.11);
    addLayerRotation('Shoulder.R', 0, 0, 0.11);
    addLayerRotation('UpperArm.L', -0.4, 0, -0.16);
    addLayerRotation('UpperArm.R', -0.4, 0, 0.16);
    addLayerRotation('Forearm.L', -0.23, 0, 0);
    addLayerRotation('Forearm.R', -0.23, 0, 0);
    addLayerRotation('Hand.L', 0.06, 0, -0.03);
    addLayerRotation('Hand.R', 0.06, 0, 0.03);
    addLayerRotation('Neck', -0.03, 0, 0);
    addLayerRotation('Head', -0.025, 0, 0);
    addLayerRotation('Tail_Base', 0.035, -0.05 * loadSway, 0);
    addLayerRotation('Tail_Tip', 0.045, -0.08 * loadSway, 0);
  }
}
