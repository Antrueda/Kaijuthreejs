import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const _axis = new THREE.Vector3();
const _up = new THREE.Vector3();
const _side = new THREE.Vector3();
const _face = new THREE.Vector3();
const _step = new THREE.Quaternion();
const _basis = new THREE.Matrix4();
const _lying = new THREE.Quaternion();

/** Distance from the ground to the middle of a rolling body. */
const ROLL_RADIUS = 1.5;
const MAX_SPIN = 11;
/** Landing slower than this ends the flight instead of bouncing. */
const BOUNCE_MIN_FALL = 7;
const MAX_BOUNCES = 2;
/** Speed that a held direction adds to a launched body, per second. */
const STEER_ACCEL = 9;

export type TumblePhase = 'flying' | 'down' | 'standing';

/** Whole-body spin of a launched fighter. `orientation` is relative to the fighter's facing. */
export interface LaunchTumble {
  orientation: THREE.Quaternion;
  spin: THREE.Vector3;
  bounces: number;
}

export function createLaunchTumble(): LaunchTumble {
  return { orientation: new THREE.Quaternion(), spin: new THREE.Vector3(), bounces: 0 };
}

export function resetLaunchTumble(tumble: LaunchTumble): void {
  tumble.orientation.identity();
  tumble.spin.set(0, 0, 0);
  tumble.bounces = 0;
}

/** A blow to the head or chest throws the body backwards over itself; a sweep takes the feet away first. */
export function kickLaunchTumble(
  tumble: LaunchTumble,
  velocity: THREE.Vector3,
  yaw: number,
  weight: number,
  zone: 'head' | 'torso' | 'lower' = 'torso',
  side = 0,
): void {
  const rate = THREE.MathUtils.clamp(velocity.length() * 0.26 * Math.sqrt(110 / Math.max(60, weight)), 3, MAX_SPIN);
  _axis.set(velocity.x, 0, velocity.z);
  // Straight up: fall backwards.
  if (_axis.lengthSq() < 0.01) _axis.set(-Math.sin(yaw), 0, -Math.cos(yaw));
  _axis.normalize();
  tumble.spin.crossVectors(UP, _axis).multiplyScalar(zone === 'lower' ? -rate * 0.8 : zone === 'head' ? rate * 1.15 : rate);
  tumble.spin.y += side * rate * 0.35;
  tumble.spin.applyAxisAngle(UP, -yaw);
  tumble.bounces = 0;
}

/** Turns a landing into a bounce. False when the body has to stay on the ground. */
export function bounceLaunched(tumble: LaunchTumble, velocity: THREE.Vector3, fallSpeed: number): boolean {
  if (fallSpeed < BOUNCE_MIN_FALL || tumble.bounces >= MAX_BOUNCES) return false;
  tumble.bounces += 1;
  velocity.set(velocity.x * 0.72, fallSpeed * 0.36, velocity.z * 0.72);
  return true;
}

/** Bends or brakes the flight with the held direction. It never makes the body fly faster. */
export function steerLaunched(velocity: THREE.Vector3, moveX: number, moveZ: number, dt: number): void {
  const length = Math.hypot(moveX, moveZ);
  if (length < 0.15) return;
  const before = Math.hypot(velocity.x, velocity.z);
  velocity.x += (moveX / Math.max(1, length)) * STEER_ACCEL * dt;
  velocity.z += (moveZ / Math.max(1, length)) * STEER_ACCEL * dt;
  const after = Math.hypot(velocity.x, velocity.z);
  if (after > before && after > 0) {
    velocity.x *= before / after;
    velocity.z *= before / after;
  }
}

export function stepLaunchTumble(
  tumble: LaunchTumble,
  phase: TumblePhase,
  velocity: THREE.Vector3,
  yaw: number,
  dt: number,
): void {
  const { orientation, spin } = tumble;
  if (phase === 'standing') {
    spin.set(0, 0, 0);
    tumble.bounces = 0;
    orientation.slerp(_step.identity(), 1 - Math.exp(-9 * dt));
    if (Math.abs(orientation.w) > 0.99999) orientation.identity();
    return;
  }

  if (phase === 'down') {
    // On the ground the slide drives the roll; once slow, the body drops flat on its back or its front.
    const speed = Math.hypot(velocity.x, velocity.z);
    _axis.set(velocity.x, 0, velocity.z).applyAxisAngle(UP, -yaw);
    _axis.crossVectors(UP, _axis).divideScalar(ROLL_RADIUS);
    spin.lerp(_axis, 1 - Math.exp(-10 * dt));
    const settle = 1 - THREE.MathUtils.smoothstep(speed, 1.5, 6);
    if (settle > 0) {
      spin.multiplyScalar(1 - settle);
      _up.copy(UP).applyQuaternion(orientation).setY(0);
      if (_up.lengthSq() < 0.01) _up.set(0, 0, -1);
      _up.normalize();
      _face.set(0, 0, 1).applyQuaternion(orientation);
      _face.set(0, _face.y < -0.1 ? -1 : 1, 0);
      _side.crossVectors(_up, _face);
      _lying.setFromRotationMatrix(_basis.makeBasis(_side, _up, _face));
      orientation.slerp(_lying, 1 - Math.exp(-9 * settle * dt));
    }
  } else {
    spin.multiplyScalar(Math.exp(-0.3 * dt));
  }

  const rate = spin.length();
  if (rate > 1e-4) {
    orientation.premultiply(_step.setFromAxisAngle(_axis.copy(spin).divideScalar(rate), rate * dt)).normalize();
  }
}
