import * as THREE from 'three';

/** What the engine tells a GLB runtime about a launched body. */
export interface LimpBodyFrame {
  /** Whole-body rotation relative to the fighter's facing. */
  orientation: THREE.Quaternion;
  /** 0 = the clip rules, 1 = limbs hang loose. */
  looseness: number;
  /** World height of the ground below, or -Infinity over the void. */
  groundY: number;
  grounded: boolean;
  /** Knocked down: the back or the belly goes flat on the ground whatever the curl of the clip. */
  down: boolean;
}

interface LooseJoint {
  bone: THREE.Bone;
  tip: THREE.Vector3;
  length: number;
  maxAngle: number;
  stiffness: number;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  anchor: THREE.Vector3;
  animated: THREE.Quaternion;
}

/** Largest bend away from the clip (radians) and pull back to it, by bone name. Unlisted bones follow the clip. */
const LOOSE_BONES: Array<[RegExp, number, number]> = [
  [/^(Neck|Head)/, 0.42, 150],
  [/^UpperArm/, 1.15, 55],
  [/^Forearm/, 0.85, 60],
  [/^Hip/, 0.7, 75],
  [/^Knee/, 0.6, 80],
  [/^Tail_/, 0.5, 60],
  [/^Wing_/, 0.45, 70],
  [/^(Arm\d|Back\d|Face\d|Cape|Beard|ArmFur)/, 0.6, 50],
];
const DAMPING = 5;
const AIR_DRAG = 1.4;
const GRAVITY = 21.5;
const MAX_TIP_SPEED = 60;

/** Bones that rest on the ground when the body lies down, and how thick the body is around them. */
const BODY_THICKNESS: Array<[string, number]> = [
  ['Pelvis', 0.62], ['Chest', 0.72], ['Head', 0.4], ['KneeL', 0.25], ['KneeR', 0.25], ['AnkleL', 0.1], ['AnkleR', 0.1],
];

const UP = new THREE.Vector3(0, 1, 0);
const _head = new THREE.Vector3();
const _target = new THREE.Vector3();
const _anchorVelocity = new THREE.Vector3();
const _before = new THREE.Vector3();
const _animatedDir = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _position = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _parentQuat = new THREE.Quaternion();
const _worldQuat = new THREE.Quaternion();
const _swing = new THREE.Quaternion();
const _pivot = new THREE.Vector3();

/**
 * Turns a launched body around its middle, lays it on the ground and lets head, limbs, tail and wings lag
 * behind the motion. It works on top of the clip that is playing, so every rig gets it without own data.
 */
export class LimpBody {
  private readonly root: THREE.Object3D;
  private readonly bones: THREE.Bone[] = [];
  private readonly joints = new Map<THREE.Bone, LooseJoint>();
  private readonly contacts: Array<{ bone: THREE.Object3D; radius: number }> = [];
  private readonly pivotHeight: number;
  private looseness = 0;
  private lift = 0;
  private flat = 0;
  private readonly pelvis: THREE.Object3D | undefined;
  private readonly chest: THREE.Object3D | undefined;
  private bent = false;

  /** `root` is the runtime's visual root, still in its rest pose. */
  constructor(root: THREE.Object3D) {
    this.root = root;
    root.updateWorldMatrix(true, true);
    root.traverse((object) => {
      const bone = object as THREE.Bone;
      if (!bone.isBone) return;
      this.bones.push(bone);
      const kind = LOOSE_BONES.find(([pattern]) => pattern.test(bone.name));
      if (!kind) return;
      const child = bone.children.find((c) => (c as THREE.Bone).isBone);
      const tip = child ? child.position.clone() : new THREE.Vector3(0, bone.position.length(), 0);
      if (tip.lengthSq() < 1e-6) return;
      this.joints.set(bone, {
        bone, tip, length: 0, maxAngle: kind[1], stiffness: kind[2],
        position: new THREE.Vector3(), velocity: new THREE.Vector3(), anchor: new THREE.Vector3(),
        animated: bone.quaternion.clone(),
      });
    });
    for (const [name, radius] of BODY_THICKNESS) {
      const bone = root.getObjectByName(name);
      if (bone) this.contacts.push({ bone, radius });
    }
    this.pelvis = root.getObjectByName('Pelvis');
    this.chest = root.getObjectByName('Neck');
    const middle = root.getObjectByName('Spine_Lower') ?? root;
    this.pivotHeight = root.worldToLocal(middle.getWorldPosition(new THREE.Vector3())).y;
  }

  /** Undoes the last bend. Call before the mixer runs: it does not rewrite bones whose track did not change. */
  public restore(): void {
    if (!this.bent) return;
    for (const joint of this.joints.values()) joint.bone.quaternion.copy(joint.animated);
    this.bent = false;
  }

  /** Call after the clip and its overlays, and after the squash scale is set. */
  public update(dt: number, frame: LimpBodyFrame): void {
    const wasLoose = this.looseness > 0;
    this.looseness = THREE.MathUtils.damp(this.looseness, frame.looseness, frame.looseness > this.looseness ? 18 : 7, dt);
    if (this.looseness < 0.01) this.looseness = 0;
    this.placeRoot(dt, frame);
    if (this.looseness > 0) this.bendJoints(dt, frame.groundY, !wasLoose);
  }

  private placeRoot(dt: number, frame: LimpBodyFrame): void {
    const { root } = this;
    root.quaternion.copy(frame.orientation);
    const upright = root.quaternion.equals(_swing.identity());
    if (upright && Math.abs(this.lift) < 0.002) {
      this.lift = 0;
      this.flat = 0;
      root.position.set(0, 0, 0);
      return;
    }
    this.flat = THREE.MathUtils.damp(this.flat, frame.down ? 1 : 0, 8, dt);
    if (this.flat > 0.01 && this.pelvis && this.chest) {
      root.updateWorldMatrix(true, true);
      _dir.setFromMatrixPosition(this.chest.matrixWorld).sub(_position.setFromMatrixPosition(this.pelvis.matrixWorld)).normalize();
      // Only near the ground plane: a body still rolling upright has no side to lie on yet.
      const nearFlat = 1 - THREE.MathUtils.smoothstep(Math.abs(_dir.y), 0.75, 0.95);
      _swing.setFromUnitVectors(_dir, _axis.copy(_dir).setY(0).normalize()).slerp(_worldQuat.identity(), 1 - this.flat * nearFlat);
      root.parent!.getWorldQuaternion(_parentQuat);
      root.quaternion.premultiply(_parentQuat).premultiply(_swing).premultiply(_parentQuat.invert());
    }
    // Turn around the middle of the body, not around the feet.
    _pivot.set(0, this.pivotHeight, 0);
    root.position.copy(_pivot).sub(_position.copy(_pivot).applyQuaternion(root.quaternion));
    root.updateWorldMatrix(true, true);

    let lowest = Infinity;
    for (const { bone, radius } of this.contacts) {
      lowest = Math.min(lowest, _position.setFromMatrixPosition(bone.matrixWorld).y - radius);
    }
    const gap = frame.groundY - lowest;
    const tilt = 1 - _dir.copy(UP).applyQuaternion(root.quaternion).y;
    const wanted = Number.isFinite(gap) ? (frame.grounded ? gap : Math.max(0, gap)) * THREE.MathUtils.smoothstep(tilt, 0, 0.35) : 0;
    this.lift = THREE.MathUtils.damp(this.lift, wanted, wanted > this.lift ? 28 : 12, dt);
    root.position.y += this.lift;
  }

  private bendJoints(dt: number, groundY: number, start: boolean): void {
    this.root.updateWorldMatrix(true, false);
    // Parents come before children, so each joint sees its parent already bent.
    for (const bone of this.bones) {
      bone.updateMatrix();
      bone.matrixWorld.multiplyMatrices(bone.parent!.matrixWorld, bone.matrix);
      const joint = this.joints.get(bone);
      if (!joint) continue;
      joint.animated.copy(bone.quaternion);

      bone.matrixWorld.decompose(_head, _worldQuat, _scale);
      _target.copy(joint.tip).applyMatrix4(bone.matrixWorld);
      _animatedDir.copy(_target).sub(_head);
      joint.length = _animatedDir.length();
      if (joint.length < 1e-4) continue;
      _animatedDir.divideScalar(joint.length);
      if (start) {
        joint.position.copy(_target);
        joint.anchor.copy(_target);
        joint.velocity.set(0, 0, 0);
      }

      if (dt > 0) {
        _anchorVelocity.copy(_target).sub(joint.anchor).divideScalar(dt);
        joint.velocity.addScaledVector(_dir.copy(_target).sub(joint.position), joint.stiffness * dt);
        joint.velocity.addScaledVector(_dir.copy(_anchorVelocity).sub(joint.velocity), 1 - Math.exp(-DAMPING * dt));
        joint.velocity.multiplyScalar(Math.exp(-AIR_DRAG * dt));
        joint.velocity.y -= GRAVITY * dt;
      }
      _before.copy(joint.position);
      joint.position.addScaledVector(joint.velocity, dt);
      if (joint.position.y < groundY + 0.12) joint.position.y = groundY + 0.12;

      _dir.copy(joint.position).sub(_head).normalize();
      const angle = _animatedDir.angleTo(_dir);
      if (angle > joint.maxAngle) {
        _axis.crossVectors(_animatedDir, _dir);
        if (_axis.lengthSq() < 1e-8) _axis.set(_animatedDir.y, -_animatedDir.x, 0.01);
        _dir.copy(_animatedDir).applyAxisAngle(_axis.normalize(), joint.maxAngle);
      }
      joint.position.copy(_dir).multiplyScalar(joint.length).add(_head);
      if (dt > 0) joint.velocity.copy(joint.position).sub(_before).divideScalar(dt).clampLength(0, MAX_TIP_SPEED);
      joint.anchor.copy(_target);

      _swing.setFromUnitVectors(_animatedDir, _dir);
      _swing.slerp(_parentQuat.identity(), 1 - this.looseness);
      bone.parent!.matrixWorld.decompose(_position, _parentQuat, _scale);
      bone.quaternion.copy(_parentQuat.invert()).multiply(_swing).multiply(_worldQuat);
      bone.updateMatrix();
      bone.matrixWorld.multiplyMatrices(bone.parent!.matrixWorld, bone.matrix);
    }
    this.bent = true;
  }
}
