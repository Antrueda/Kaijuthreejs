import * as THREE from 'three';

export type GrabbableObjectKind = 'rubble';

export interface ObjectGripProfile {
  /** Palm anchor in the animated right-arm local coordinate system. */
  palm: THREE.Vector3;
  /** Four fingertip contact points, expressed relative to the palm. */
  fingertips: readonly THREE.Vector3[];
  /** Half extents used by the experimental rigid-body proxy. */
  halfExtents: THREE.Vector3;
  /** Maximum distance from the palm to the object's intended contact point. */
  reach: number;
  /** Mass hint used by throw tuning and future persistent rigid bodies. */
  mass: number;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FINGERS = [
  V(-0.34, -0.12, 0.18),
  V(-0.13, -0.2, 0.24),
  V(0.13, -0.2, 0.24),
  V(0.34, -0.12, 0.18),
] as const;

const PROFILES: Record<string, ObjectGripProfile> = {
  pyroclast: { palm: V(0, -1.12, 0.4), fingertips: FINGERS, halfExtents: V(0.62, 0.48, 0.58), reach: 3.4, mass: 1.0 },
  mecha_kong: { palm: V(0, -1.08, 0.46), fingertips: FINGERS, halfExtents: V(0.62, 0.48, 0.58), reach: 3.6, mass: 1.15 },
  bramble_titan: { palm: V(0, -1.16, 0.38), fingertips: FINGERS, halfExtents: V(0.62, 0.48, 0.58), reach: 3.5, mass: 1.1 },
  cyber_drake: { palm: V(0, -1.02, 0.42), fingertips: FINGERS, halfExtents: V(0.62, 0.48, 0.58), reach: 3.2, mass: 0.9 },
  frost_yeti: { palm: V(0, -1.18, 0.42), fingertips: FINGERS, halfExtents: V(0.62, 0.48, 0.58), reach: 3.7, mass: 1.2 },
  abyss_kraken: { palm: V(0, -1.0, 0.44), fingertips: FINGERS, halfExtents: V(0.62, 0.48, 0.58), reach: 3.3, mass: 0.85 },
};

export function getObjectGripProfile(speciesId: string): ObjectGripProfile {
  const profile = PROFILES[speciesId] ?? PROFILES.pyroclast;
  return {
    palm: profile.palm.clone(),
    fingertips: profile.fingertips.map((point) => point.clone()),
    halfExtents: profile.halfExtents.clone(),
    reach: profile.reach,
    mass: profile.mass,
  };
}

/** Resolve the animated palm and fingertip contacts in world space. */
export function resolveHandGrip(
  rightArm: THREE.Object3D,
  speciesId: string,
  palmOut: THREE.Vector3,
  fingertipOut: THREE.Vector3[] = [],
): THREE.Vector3 {
  const profile = getObjectGripProfile(speciesId);
  rightArm.updateWorldMatrix(true, false);
  palmOut.copy(rightArm.localToWorld(profile.palm.clone()));
  fingertipOut.length = 0;
  for (const localTip of profile.fingertips) {
    fingertipOut.push(rightArm.localToWorld(localTip.clone().add(profile.palm)));
  }
  return palmOut;
}

/** Reject pickups whose target contact point is outside the species' reach. */
export function isObjectWithinGrabReach(
  palmWorld: THREE.Vector3,
  objectContactWorld: THREE.Vector3,
  speciesId: string,
): boolean {
  const reach = getObjectGripProfile(speciesId).reach;
  return palmWorld.distanceToSquared(objectContactWorld) <= reach * reach;
}

/**
 * Resolve a held prop from the actual animated hand frame. The local +Z axis
 * points through the palm toward the curled fingers, so the boulder sits inside
 * the grip instead of being offset using the fighter's unrelated world yaw.
 */
export function resolveHeldObjectPose(
  rightArm: THREE.Object3D,
  palmWorld: THREE.Vector3,
  forwardOffset: number,
  positionOut: THREE.Vector3,
  quaternionOut: THREE.Quaternion,
): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  rightArm.updateWorldMatrix(true, false);
  rightArm.getWorldQuaternion(quaternionOut);
  positionOut.copy(palmWorld).add(V(0, 0, forwardOffset).applyQuaternion(quaternionOut));
  return { position: positionOut, quaternion: quaternionOut };
}


/** Resolve a carried prop from the actual animated Hand.R bone frame. */
export function resolveHeldObjectPoseFromHand(
  handWorldPosition: THREE.Vector3,
  handWorldQuaternion: THREE.Quaternion,
  forwardOffset: number,
  positionOut: THREE.Vector3,
  quaternionOut: THREE.Quaternion,
): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
  quaternionOut.copy(handWorldQuaternion);
  positionOut.copy(handWorldPosition).add(V(0, 0, forwardOffset).applyQuaternion(quaternionOut));
  return { position: positionOut, quaternion: quaternionOut };
}
