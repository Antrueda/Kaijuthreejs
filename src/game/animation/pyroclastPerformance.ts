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
  moveLabel: string;
  isGrabbing: boolean;
  isGrabbed: boolean;
  grabProgress: number;
  carryingRubble: boolean;
  landingRecovery: number;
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

  // Ground locomotion: pelvis leads, chest counter-rotates, limbs follow with
  // knee/ankle/toe articulation. The modest additive values preserve the GLB's
  // authored silhouette while removing the mannequin-like, uniform gait.
  const locomoting = frame.grounded && moveWeight > 0.025 && !frame.attackActive &&
    !frame.isGrabbing && !frame.isGrabbed && !frame.carryingRubble;
  if (locomoting) {
    const stride = 0.84 + moveWeight * 0.42 + runWeight * 0.24;
    const bounce = Math.abs(Math.sin(phase * 2)) * (0.028 + runWeight * 0.022);
    addLayerPosition('Pelvis', 0, bounce, -0.012 * Math.max(0, localZ));
    addLayerRotation('Pelvis', 0.022 * Math.cos(phase * 2), 0.075 * waveL * moveWeight, -0.085 * localX);
    addLayerRotation('Spine_Lower', -0.028 * Math.cos(phase * 2), -0.058 * waveL * moveWeight, 0.035 * localX);
    addLayerRotation('Spine_Upper', 0.02 * Math.cos(phase * 2 + 0.4), 0.078 * waveR * moveWeight, -0.05 * localX);
    addLayerRotation('Chest', -0.02 * Math.cos(phase * 2 + 0.65), -0.068 * waveL * moveWeight, 0.032 * localX);
    addLayerRotation('Neck', 0.022 * Math.cos(phase * 2 + 1.0), -0.03 * waveR, 0.025 * localX);
    addLayerRotation('Head', -0.026 * Math.cos(phase * 2 + 1.1), 0.028 * waveL, 0.018 * localX);

    addLayerRotation('Hip.L', 0.16 * waveL * stride, 0, -0.028 * liftL);
    addLayerRotation('Hip.R', 0.16 * waveR * stride, 0, 0.028 * liftR);
    addLayerRotation('Knee.L', 0.23 * liftL * (0.85 + runWeight * 0.4), 0, 0);
    addLayerRotation('Knee.R', 0.23 * liftR * (0.85 + runWeight * 0.4), 0, 0);
    addLayerRotation('Ankle.L', -0.105 * liftL + 0.065 * Math.max(0, -waveL), 0, 0);
    addLayerRotation('Ankle.R', -0.105 * liftR + 0.065 * Math.max(0, -waveR), 0, 0);
    addLayerRotation('Toe1.L', 0.035 * Math.max(0, -waveL), 0, 0);
    addLayerRotation('Toe1.R', 0.035 * Math.max(0, -waveR), 0, 0);

    // Forelimbs counter-swing, elbows remain slightly flexed, hands lag behind.
    addLayerRotation('Shoulder.L', 0, 0, -0.025 * waveR);
    addLayerRotation('Shoulder.R', 0, 0, 0.025 * waveL);
    addLayerRotation('UpperArm.L', -0.12 * waveR * stride, 0, -0.04 * localX);
    addLayerRotation('UpperArm.R', -0.12 * waveL * stride, 0, 0.04 * localX);
    addLayerRotation('Forearm.L', -0.045 - 0.035 * liftR, 0, 0);
    addLayerRotation('Forearm.R', -0.045 - 0.035 * liftL, 0, 0);
    addLayerRotation('Hand.L', 0.025 * waveR, 0, -0.018);
    addLayerRotation('Hand.R', 0.025 * waveL, 0, 0.018);

    // Tail is a delayed chain rather than one rigid lever.
    addLayerRotation('Tail_Base', 0.04 * Math.sin(phase - 0.45), 0.1 * Math.sin(phase - 0.7), 0);
    addLayerRotation('Tail_01', 0.035 * Math.sin(phase - 1.0), 0.055 * Math.sin(phase - 1.15), 0);
    addLayerRotation('Tail_02', 0.04 * Math.sin(phase - 1.45), 0.045 * Math.sin(phase - 1.6), 0);
    addLayerRotation('Tail_03', 0.045 * Math.sin(phase - 1.9), 0.035 * Math.sin(phase - 2.05), 0);
    addLayerRotation('Tail_04', 0.05 * Math.sin(phase - 2.3), 0.025 * Math.sin(phase - 2.45), 0);
    addLayerRotation('Tail_Tip', 0.085 * Math.sin(phase - 2.7), 0.04 * Math.sin(phase - 2.85), 0);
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

  // Jump anticipation/extension/air control. The character's physical root supplies
  // travel; this layer makes the skeletal pose communicate takeoff, apex and landing.
  if (!frame.grounded && !frame.isGrabbed && !frame.isGrabbing) {
    const ascending = smooth01((frame.verticalSpeed - 0.25) / 7.0);
    const descending = smooth01((-frame.verticalSpeed - 0.3) / 8.5);
    const air = 1;
    addLayerRotation('Pelvis', -0.045 * ascending + 0.035 * descending, 0, 0);
    addLayerRotation('Spine_Lower', -0.035 * ascending + 0.045 * descending, 0, 0);
    addLayerRotation('Spine_Upper', 0.055 * ascending - 0.045 * descending, 0, 0);
    addLayerRotation('Chest', 0.065 * ascending - 0.055 * descending, 0, 0);
    addLayerRotation('Neck', -0.025 * ascending + 0.035 * descending, 0, 0);
    addLayerRotation('Head', -0.035 * ascending + 0.045 * descending, 0, 0);
    addLayerRotation('Hip.L', 0.045 * air + 0.035 * descending, 0, 0);
    addLayerRotation('Hip.R', 0.055 * air + 0.025 * descending, 0, 0);
    addLayerRotation('Knee.L', 0.08 * ascending + 0.16 * descending, 0, 0);
    addLayerRotation('Knee.R', 0.075 * ascending + 0.14 * descending, 0, 0);
    addLayerRotation('Ankle.L', -0.055 * ascending + 0.075 * descending, 0, 0);
    addLayerRotation('Ankle.R', -0.05 * ascending + 0.07 * descending, 0, 0);
    addLayerRotation('UpperArm.L', -0.055 * ascending - 0.06 * descending, 0, -0.045);
    addLayerRotation('UpperArm.R', -0.05 * ascending - 0.055 * descending, 0, 0.045);
    addLayerRotation('Forearm.L', -0.045 * descending, 0, 0);
    addLayerRotation('Forearm.R', -0.045 * descending, 0, 0);
    addLayerRotation('Tail_Base', 0.05 * ascending - 0.06 * descending, 0, 0);
    addLayerRotation('Tail_02', 0.04 * ascending - 0.05 * descending, 0, 0);
    addLayerRotation('Tail_04', 0.025 * ascending - 0.035 * descending, 0, 0);
  }

  if (frame.grounded && frame.landingRecovery > 0.001 && !frame.attackActive) {
    const settle = smooth01(frame.landingRecovery / 0.52);
    addLayerPosition('Pelvis', 0, -0.035 * settle, 0);
    addLayerRotation('Hip.L', 0.09 * settle, 0, 0);
    addLayerRotation('Hip.R', 0.075 * settle, 0, 0);
    addLayerRotation('Knee.L', 0.14 * settle, 0, 0);
    addLayerRotation('Knee.R', 0.12 * settle, 0, 0);
    addLayerRotation('Spine_Lower', 0.04 * settle, 0, 0);
    addLayerRotation('UpperArm.L', -0.07 * settle, 0, -0.025);
    addLayerRotation('UpperArm.R', -0.07 * settle, 0, 0.025);
  }

  // Attacks are layered as a connected kinetic chain. Anticipation starts in the
  // hips, torque travels through the spine/chest, then shoulder/elbow/hand follow.
  if (frame.attackActive && frame.attackPose !== 'none') {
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
        addLayerRotation('Pelvis', -side * 0.04 * load + side * 0.055 * drive, 0, 0);
        addLayerRotation('Spine_Lower', -side * 0.05 * load + side * 0.045 * drive, 0, 0);
        addLayerRotation('Chest', side * 0.035 * load - side * 0.085 * drive, 0, 0);
        addLayerRotation(leadArm, -0.08 * load - 0.12 * drive + 0.06 * follow, 0, 0);
        addLayerRotation(leadForearm, -0.08 * drive + 0.04 * follow, 0, 0);
        addLayerRotation(trailArm, -0.045 * load, 0, 0);
        break;
      case 'cross':
      case 'lunge':
        addLayerRotation('Pelvis', -side * 0.12 * load + side * 0.16 * drive, 0, side * 0.025 * drive);
        addLayerRotation('Spine_Lower', -side * 0.10 * load + side * 0.12 * drive, 0, 0);
        addLayerRotation('Spine_Upper', side * 0.06 * load - side * 0.12 * drive, 0, 0);
        addLayerRotation('Chest', side * 0.08 * load - side * 0.18 * drive + side * 0.06 * follow, 0, 0);
        addLayerRotation(`Shoulder.${leadSide}`, 0, 0, -side * 0.055 * drive);
        addLayerRotation(leadArm, -0.12 * load - 0.2 * drive + 0.12 * follow, 0, side * 0.035 * drive);
        addLayerRotation(leadForearm, -0.13 * drive + 0.06 * follow, 0, 0);
        addLayerRotation(trailArm, -0.055 * load + 0.04 * follow, 0, -side * 0.035);
        addLayerRotation('Hip.L', 0.035 * drive, 0, 0);
        addLayerRotation('Hip.R', -0.035 * drive, 0, 0);
        break;
      case 'uppercut':
        addLayerRotation('Pelvis', 0.09 * load - 0.13 * drive, 0, 0);
        addLayerRotation('Spine_Lower', 0.08 * load - 0.12 * drive, 0, 0);
        addLayerRotation('Spine_Upper', -0.06 * load + 0.1 * drive, 0, 0);
        addLayerRotation('Chest', -0.08 * load + 0.16 * drive, 0, 0);
        addLayerRotation('Hip.L', 0.06 * load - 0.04 * drive, 0, 0);
        addLayerRotation('Hip.R', 0.06 * load - 0.04 * drive, 0, 0);
        addLayerRotation('Knee.L', 0.09 * load - 0.03 * drive, 0, 0);
        addLayerRotation('Knee.R', 0.08 * load - 0.03 * drive, 0, 0);
        addLayerRotation(leadArm, -0.13 * load - 0.24 * drive + 0.12 * follow, 0, 0);
        addLayerRotation(leadForearm, -0.12 * drive + 0.07 * follow, 0, 0);
        addLayerRotation(trailArm, 0.035 * load, 0, 0);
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

  // Pyroclast's ranged magma cast and tectonic ultimate get separate silhouettes,
  // rather than borrowing the same jab/uppercut pose as an ordinary attack.
  if (frame.specialActive) {
    const charge = 1 - pulse(p, 0.12, 0.46);
    const release = pulse(p, 0.36, 0.62) * (1 - pulse(p, 0.68, 0.92));
    const tectonic = frame.moveLabel.toLowerCase().includes('erupción');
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
    const reach = 0.58 + hold * 0.34;
    const brace = Math.sin(frame.timeSeconds * 5.2) * 0.025;
    addLayerRotation('Pelvis', -0.075, 0, -brace);
    addLayerRotation('Hip.L', 0.055, 0, -0.035);
    addLayerRotation('Hip.R', 0.035, 0, 0.035);
    addLayerRotation('Knee.L', 0.075, 0, 0);
    addLayerRotation('Knee.R', 0.055, 0, 0);
    addLayerRotation('Spine_Lower', -0.065, 0, brace);
    addLayerRotation('Spine_Upper', 0.045, 0, -brace);
    addLayerRotation('Chest', 0.095, 0, 0);
    addLayerRotation('Shoulder.L', 0, 0, -0.09);
    addLayerRotation('Shoulder.R', 0, 0, 0.09);
    addLayerRotation('UpperArm.L', -reach * 0.34, 0, -0.13);
    addLayerRotation('UpperArm.R', -reach * 0.34, 0, 0.13);
    addLayerRotation('Forearm.L', -0.2, 0, 0);
    addLayerRotation('Forearm.R', -0.2, 0, 0);
    addLayerRotation('Hand.L', -0.06, 0, -0.025);
    addLayerRotation('Hand.R', -0.06, 0, 0.025);
    addLayerRotation('Head', -0.055, 0, 0);
    addLayerRotation('Tail_Base', 0.04, -brace * 1.6, 0);
    addLayerRotation('Tail_03', 0.05, -brace * 2.0, 0);
  }
  if (frame.isGrabbed) {
    const struggle = Math.sin(frame.timeSeconds * 8.5);
    addLayerRotation('Pelvis', 0.04, 0, struggle * 0.045);
    addLayerRotation('Spine_Lower', 0, 0, struggle * 0.055);
    addLayerRotation('Chest', -0.035, 0, -struggle * 0.075);
    addLayerRotation('UpperArm.L', -0.08 + struggle * 0.08, 0, -0.13);
    addLayerRotation('UpperArm.R', -0.08 - struggle * 0.08, 0, 0.13);
    addLayerRotation('Forearm.L', -0.16 - Math.max(0, struggle) * 0.08, 0, 0);
    addLayerRotation('Forearm.R', -0.16 - Math.max(0, -struggle) * 0.08, 0, 0);
    addLayerRotation('Knee.L', Math.max(0, struggle) * 0.16, 0, 0);
    addLayerRotation('Knee.R', Math.max(0, -struggle) * 0.16, 0, 0);
    addLayerRotation('Head', 0, 0, struggle * 0.06);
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
