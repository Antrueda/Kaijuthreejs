import * as THREE from 'three';
import type { KaijuRig } from '../kaijuModels';

type PyroclastAttackPose =
  | 'jab' | 'cross' | 'finisher' | 'uppercut' | 'sweep' | 'lunge'
  | 'airspin' | 'meteor' | 'heavy' | 'recovery' | 'grab' | 'taunt' | 'none';

const clamp01 = (value: number): number => THREE.MathUtils.clamp(value, 0, 1);
const smooth = (from: number, to: number, value: number): number => THREE.MathUtils.smoothstep(value, from, to);

/**
 * Pyroclast's authored motion layer. It adds asymmetric weight shifts, layered gait
 * harmonics and attack-specific anticipation/follow-through to the shared combat pose.
 * Every value is visual-only; physics, hit frames, damage and knockback stay untouched.
 */
export function applyPyroclastCinematicBody(
  rig: KaijuRig,
  phase: number,
  gaitWeight: number,
  speedRatio: number,
  attackPose: PyroclastAttackPose,
  attackProgress: number,
  isAttacking: boolean,
  attackSide: number,
): void {
  const speed = THREE.MathUtils.clamp(speedRatio, 0, 1.35);
  if (!isAttacking && gaitWeight > 0.015) {
    const stride = phase;
    const leftCycle = Math.sin(stride);
    const rightCycle = Math.sin(stride + Math.PI * 0.94);
    const leftLift = Math.pow(Math.max(0, leftCycle), 1.35);
    const rightLift = Math.pow(Math.max(0, rightCycle), 1.35);
    const leftPlant = Math.pow(Math.max(0, Math.cos(stride)), 7);
    const rightPlant = Math.pow(Math.max(0, Math.cos(stride + Math.PI)), 7);
    const doubleSupport = leftPlant + rightPlant;
    const travel = 0.72 + speed * 0.42;

    // Hind-leg drive has different lift and plant timing, giving the reptilian gait
    // a deliberate heavy stance instead of two mirrored pendulums.
    rig.leftLeg.rotation.x += leftCycle * 0.19 * travel + leftLift * 0.085;
    rig.rightLeg.rotation.x += rightCycle * 0.19 * travel + rightLift * 0.085;
    rig.leftLeg.rotation.z += -0.018 - leftLift * 0.022;
    rig.rightLeg.rotation.z += 0.018 + rightLift * 0.022;

    // Forelimbs lag behind the hips and counter-rotate with an offset phase.
    rig.leftArm.rotation.x += -rightCycle * 0.105 * travel - Math.sin(stride - 0.55) * 0.035;
    rig.rightArm.rotation.x += -leftCycle * 0.105 * travel - Math.sin(stride + 0.35) * 0.035;
    rig.leftArm.rotation.z += -0.035 - leftLift * 0.045;
    rig.rightArm.rotation.z += 0.035 + rightLift * 0.045;

    // Chest and pelvis do not move as one block: shoulders lag behind the hips.
    rig.bodyGroup.rotation.y += Math.sin(stride - 0.32) * 0.052 * gaitWeight * (0.8 + speed * 0.2);
    rig.bodyGroup.rotation.z += Math.sin(stride * 2 - 0.42) * 0.024 * gaitWeight;
    rig.bodyGroup.rotation.x += 0.018 * doubleSupport - 0.022 * (leftLift + rightLift);
    rig.bodyGroup.position.y += -0.026 * doubleSupport + 0.018 * (leftLift + rightLift);
  }

  if (!isAttacking || attackPose === 'none' || attackPose === 'grab' || attackPose === 'recovery') return;

  const p = clamp01(attackProgress);
  const side = attackSide < 0 ? -1 : 1;
  const load = 1 - smooth(0.05, 0.34, p);
  const drive = smooth(0.27, 0.44, p) * (1 - smooth(0.52, 0.68, p));
  const follow = smooth(0.48, 0.65, p) * (1 - smooth(0.76, 0.96, p));
  const settle = smooth(0.78, 1, p);
  const impactEase = drive * (0.82 + follow * 0.18);

  switch (attackPose) {
    case 'jab':
      rig.bodyGroup.rotation.y += -side * 0.12 * load + side * 0.17 * drive - side * 0.06 * follow;
      rig.bodyGroup.rotation.x += -0.035 * load + 0.06 * drive + 0.025 * follow;
      (side > 0 ? rig.rightArm : rig.leftArm).rotation.x += -0.24 * load - 0.3 * drive + 0.16 * follow;
      break;
    case 'cross':
      rig.bodyGroup.rotation.y += -side * 0.28 * load + side * 0.42 * drive - side * 0.15 * follow;
      rig.bodyGroup.rotation.z += side * (0.07 * load - 0.12 * drive + 0.035 * follow);
      (side > 0 ? rig.rightArm : rig.leftArm).rotation.x += -0.38 * load - 0.48 * drive + 0.27 * follow;
      (side > 0 ? rig.leftArm : rig.rightArm).rotation.x += 0.12 * load - 0.1 * drive;
      break;
    case 'uppercut':
      rig.bodyGroup.position.y += -0.065 * load + 0.11 * drive + 0.025 * follow;
      rig.bodyGroup.rotation.x += 0.17 * load - 0.31 * drive + 0.12 * follow;
      (side > 0 ? rig.rightArm : rig.leftArm).rotation.x += -0.35 * load - 0.62 * drive + 0.32 * follow;
      rig.leftLeg.rotation.x += 0.16 * load - 0.06 * drive;
      rig.rightLeg.rotation.x += 0.16 * load - 0.06 * drive;
      break;
    case 'sweep':
      rig.bodyGroup.rotation.y += -side * 0.38 * load + side * 0.62 * drive - side * 0.22 * follow;
      rig.bodyGroup.rotation.x += 0.08 * load + 0.13 * drive;
      rig.leftArm.rotation.x += -0.2 * load - 0.22 * drive + 0.12 * follow;
      rig.rightArm.rotation.x += -0.12 * load - 0.28 * drive + 0.1 * follow;
      break;
    case 'heavy':
      rig.bodyGroup.position.y += -0.085 * load + 0.035 * drive;
      rig.bodyGroup.rotation.y += -side * 0.31 * load + side * 0.48 * drive - side * 0.19 * follow;
      rig.bodyGroup.rotation.x += 0.13 * load + 0.19 * drive + 0.08 * follow;
      rig.bodyGroup.rotation.z += -side * 0.07 * load + side * 0.08 * drive;
      rig.leftArm.rotation.x += -0.3 * load - 0.42 * drive + 0.24 * follow;
      rig.rightArm.rotation.x += -0.26 * load - 0.5 * drive + 0.28 * follow;
      rig.leftLeg.rotation.x += 0.14 * load - 0.08 * drive;
      rig.rightLeg.rotation.x += 0.1 * load - 0.06 * drive;
      break;
    case 'finisher':
      rig.bodyGroup.position.y += -0.13 * load + 0.16 * drive + 0.045 * follow;
      rig.bodyGroup.rotation.x += 0.18 * load - 0.36 * drive + 0.2 * follow;
      rig.bodyGroup.rotation.y += Math.sin(p * Math.PI * 1.1) * 0.26;
      rig.leftArm.rotation.x += -0.42 * load - 0.62 * drive + 0.38 * follow;
      rig.rightArm.rotation.x += -0.38 * load - 0.68 * drive + 0.4 * follow;
      rig.leftArm.rotation.z += -0.07 * load + 0.1 * drive;
      rig.rightArm.rotation.z += 0.07 * load - 0.1 * drive;
      break;
    case 'lunge':
      rig.bodyGroup.position.z += -0.08 * load + 0.17 * drive + 0.07 * follow;
      rig.bodyGroup.rotation.x += -0.12 * load + 0.2 * drive + 0.08 * follow;
      (side > 0 ? rig.rightLeg : rig.leftLeg).rotation.x += -0.24 * load + 0.18 * drive;
      break;
    case 'meteor':
      rig.bodyGroup.rotation.x += -0.1 * load + 0.34 * drive + 0.16 * follow;
      rig.bodyGroup.rotation.z += side * (0.08 * load - 0.11 * drive);
      rig.leftLeg.rotation.x += -0.16 * load + 0.08 * drive;
      rig.rightLeg.rotation.x += 0.18 * load - 0.08 * drive;
      rig.leftArm.rotation.x += -0.24 * load - 0.3 * drive;
      rig.rightArm.rotation.x += -0.28 * load - 0.34 * drive;
      break;
    case 'airspin':
      rig.bodyGroup.rotation.z += Math.sin(p * Math.PI * 2) * 0.12;
      rig.leftArm.rotation.z += 0.12 * impactEase;
      rig.rightArm.rotation.z -= 0.12 * impactEase;
      break;
    case 'taunt':
      rig.bodyGroup.rotation.x += -0.12 * Math.sin(p * Math.PI);
      rig.bodyGroup.rotation.y += Math.sin(p * Math.PI * 2.2) * 0.08;
      rig.leftArm.rotation.z -= 0.08 * Math.sin(p * Math.PI);
      rig.rightArm.rotation.z += 0.08 * Math.sin(p * Math.PI);
      break;
    default:
      break;
  }

  // Release stored tension instead of snapping directly back to idle.
  rig.bodyGroup.rotation.y += -side * 0.035 * settle;
}

export function pyroclastHeadPitchAccent(
  phase: number, gaitWeight: number, attackPose: PyroclastAttackPose, attackProgress: number, isAttacking: boolean,
): number {
  const gait = !isAttacking ? -Math.sin(phase - 0.48) * 0.026 * gaitWeight : 0;
  if (!isAttacking) return gait;
  const p = clamp01(attackProgress);
  const drive = smooth(0.27, 0.44, p) * (1 - smooth(0.52, 0.68, p));
  const load = 1 - smooth(0.05, 0.34, p);
  if (attackPose === 'uppercut') return 0.16 * load - 0.22 * drive;
  if (attackPose === 'heavy' || attackPose === 'finisher') return 0.11 * load - 0.16 * drive;
  if (attackPose === 'taunt') return -0.12 * Math.sin(p * Math.PI);
  return 0;
}

export function pyroclastHeadRollAccent(
  phase: number, gaitWeight: number, attackPose: PyroclastAttackPose, attackProgress: number, isAttacking: boolean, side: number,
): number {
  if (!isAttacking) return Math.sin(phase * 0.5 - 0.8) * 0.018 * gaitWeight;
  const p = clamp01(attackProgress);
  const drive = smooth(0.27, 0.44, p) * (1 - smooth(0.52, 0.68, p));
  return (attackPose === 'cross' || attackPose === 'sweep' || attackPose === 'heavy' ? side * 0.09 * drive : 0);
}

export function pyroclastTailAccent(
  phase: number, gaitWeight: number, attackPose: PyroclastAttackPose, attackProgress: number, isAttacking: boolean, side: number,
): number {
  if (!isAttacking) return Math.sin(phase - 0.92) * 0.14 * gaitWeight + Math.sin(phase * 0.5 - 1.2) * 0.045;
  const p = clamp01(attackProgress);
  const load = 1 - smooth(0.05, 0.34, p);
  const drive = smooth(0.27, 0.44, p) * (1 - smooth(0.52, 0.68, p));
  const follow = smooth(0.48, 0.65, p) * (1 - smooth(0.76, 0.96, p));
  const amplitude = attackPose === 'sweep' || attackPose === 'heavy' || attackPose === 'finisher' ? 0.5 : 0.22;
  return -side * amplitude * load + side * amplitude * 0.68 * drive - side * amplitude * 0.82 * follow;
}

export function pyroclastJawAccent(attackPose: PyroclastAttackPose, attackProgress: number, isAttacking: boolean): number {
  if (!isAttacking) return 0;
  const p = clamp01(attackProgress);
  const roar = attackPose === 'taunt' ? Math.sin(p * Math.PI) * 0.14 : 0;
  const bite = attackPose === 'heavy' || attackPose === 'finisher' ? Math.sin(p * Math.PI) * 0.075 : 0;
  return Math.max(roar, bite);
}
