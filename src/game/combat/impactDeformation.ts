import type { Group, Mesh, EulerOrder } from 'three';
import type { KaijuRig } from '../kaijuModels';
import type { ImpactAnatomicalPart } from './impactContact';

export type ImpactDeformChannel = ImpactAnatomicalPart;

export interface ImpactDeformTarget {
  mesh: Mesh;
  channel: ImpactDeformChannel;
  partIndex: number;
  side: -1 | 1;
  baseScale: { x: number; y: number; z: number };
  baseRotation: { x: number; y: number; z: number; order: EulerOrder };
  basePosition: { x: number; y: number; z: number };
  phase: number;
  previousWeight: number;
}

export interface ImpactDeformationSample {
  weight: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

function captureDirectMeshes(
  group: Group,
  channel: ImpactDeformChannel,
  side: -1 | 1,
  partIndex: number,
  limit: number,
  targets: ImpactDeformTarget[],
  seen: Set<string>,
  filter?: (mesh: Mesh) => boolean,
): void {
  let added = 0;
  for (const child of group.children) {
    const mesh = child as Mesh;
    if (!mesh.isMesh || seen.has(mesh.uuid) || (filter && !filter(mesh))) continue;
    seen.add(mesh.uuid);
    targets.push({
      mesh,
      channel,
      partIndex,
      side,
      baseScale: { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z },
      baseRotation: { x: mesh.rotation.x, y: mesh.rotation.y, z: mesh.rotation.z, order: mesh.rotation.order },
      basePosition: { x: mesh.position.x, y: mesh.position.y, z: mesh.position.z },
      phase: targets.length * 1.61803398875,
      previousWeight: 0,
    });
    added++;
    if (added >= limit) break;
  }
}

/**
 * Captures a bounded set of surface meshes once when a fighter is created.
 * Mesh-level transforms are intentional: the combat hurt volumes are attached
 * to rig pivots, so this surface deformation never changes collision sizes.
 */
export function collectImpactDeformTargets(rig: KaijuRig): ImpactDeformTarget[] {
  const targets: ImpactDeformTarget[] = [];
  const seen = new Set<string>();

  captureDirectMeshes(
    rig.bodyGroup,
    'torso',
    1,
    0,
    20,
    targets,
    seen,
    (mesh) => mesh.position.y >= 0.45 && mesh.position.y <= 2.35 && Math.abs(mesh.position.x) <= 1.2,
  );
  captureDirectMeshes(rig.headGroup, 'head', 1, 0, 8, targets, seen);
  captureDirectMeshes(rig.leftArm, 'leftArm', -1, 0, 18, targets, seen);
  captureDirectMeshes(rig.rightArm, 'rightArm', 1, 0, 18, targets, seen);
  captureDirectMeshes(rig.leftLeg, 'leftLeg', -1, 0, 12, targets, seen);
  captureDirectMeshes(rig.rightLeg, 'rightLeg', 1, 0, 12, targets, seen);

  if (rig.tail) captureDirectMeshes(rig.tail, 'tail', 1, 0, 8, targets, seen);

  if (rig.wings) {
    for (const child of rig.wings.children) {
      const mesh = child as Mesh;
      if (!mesh.isMesh || seen.has(mesh.uuid)) continue;
      const side: -1 | 1 = mesh.position.x < 0 ? -1 : 1;
      captureDirectMeshes(rig.wings, side < 0 ? 'leftWing' : 'rightWing', side, 0, 8, targets, seen,
        (candidate) => candidate === mesh);
    }
  }

  // Each Kraken link owns its surface pieces. Keep a stable chain/segment slot
  // matching impactContact.ts (chainIndex * 3 + jointIndex).
  rig.tentacleJoints.forEach((chain, chainIndex) => {
    chain.forEach((joint, jointIndex) => {
      const rootSide: -1 | 1 = (chain[0]?.position.x ?? (chainIndex < 2 ? -1 : 1)) < 0 ? -1 : 1;
      captureDirectMeshes(
        joint,
        'tentacle',
        rootSide,
        chainIndex * 3 + jointIndex,
        6,
        targets,
        seen,
      );
    });
  });

  return targets;
}

/** Returns how strongly a surface channel participates in one anatomical hit. */
export function resolveImpactDeformationWeight(
  channel: ImpactDeformChannel,
  targetIndex: number,
  impactPart: ImpactAnatomicalPart,
  impactPartIndex: number,
): number {
  if (channel === impactPart) {
    if (channel !== 'tentacle') return 1;
    if (targetIndex === impactPartIndex) return 1;
    const sameChain = Math.floor(targetIndex / 3) === Math.floor(impactPartIndex / 3);
    return sameChain && Math.abs(targetIndex - impactPartIndex) === 1 ? 0.24 : 0;
  }

  // A small residual wave travels into the trunk without scaling the rig pivots.
  if (channel === 'torso') return impactPart === 'pelvis' ? 0.34 : 0.14;
  if (channel === 'pelvis') return impactPart === 'torso' ? 0.22 : 0.08;
  if (channel === 'head' && impactPart === 'torso') return 0.08;
  return 0;
}

/** Pure transform sample used by the runtime and deterministic regression tests. */
export function sampleImpactDeformation(
  channel: ImpactDeformChannel,
  weight: number,
  side: -1 | 1,
  timeSeconds: number,
  phase: number,
): ImpactDeformationSample {
  const w = clamp(weight, 0, 1.35);
  const vibration = Math.sin(timeSeconds * 29 + phase) * 0.012 * w;
  const lateral = side * w;
  const sample: ImpactDeformationSample = {
    weight: w,
    scaleX: 1,
    scaleY: 1,
    scaleZ: 1,
    rotationX: 0,
    rotationY: 0,
    rotationZ: 0,
    offsetX: Math.sin(timeSeconds * 23 + phase) * 0.006 * w,
    offsetY: 0,
    offsetZ: Math.cos(timeSeconds * 26 + phase) * 0.006 * w,
  };

  switch (channel) {
    case 'torso':
      sample.scaleX = 1 + 0.058 * w;
      sample.scaleY = 1 - 0.115 * w;
      sample.scaleZ = 1 - 0.072 * w;
      sample.rotationX = 0.022 * w + vibration * 0.5;
      sample.rotationZ = 0.028 * lateral + vibration;
      sample.offsetY = -0.014 * w;
      break;
    case 'pelvis':
      sample.scaleX = 1 + 0.042 * w;
      sample.scaleY = 1 - 0.078 * w;
      sample.scaleZ = 1 + 0.032 * w;
      sample.rotationX = 0.018 * w;
      sample.rotationZ = 0.02 * lateral + vibration;
      sample.offsetY = -0.01 * w;
      break;
    case 'head':
      sample.scaleX = 1 - 0.026 * w;
      sample.scaleY = 1 - 0.065 * w;
      sample.scaleZ = 1 + 0.038 * w;
      sample.rotationX = 0.026 * w + vibration;
      sample.rotationZ = 0.032 * lateral;
      sample.offsetY = -0.008 * w;
      break;
    case 'leftArm':
    case 'rightArm':
      sample.scaleX = 1 + 0.035 * w;
      sample.scaleY = 1 - 0.092 * w;
      sample.scaleZ = 1 + 0.044 * w;
      sample.rotationX = -0.018 * w + vibration;
      sample.rotationZ = 0.024 * lateral + vibration;
      break;
    case 'leftLeg':
    case 'rightLeg':
      sample.scaleX = 1 + 0.026 * w;
      sample.scaleY = 1 - 0.072 * w;
      sample.scaleZ = 1 + 0.028 * w;
      sample.rotationX = 0.018 * w + vibration * 0.5;
      sample.rotationZ = 0.018 * lateral;
      sample.offsetY = -0.006 * w;
      break;
    case 'tail':
      sample.scaleX = 1 + 0.025 * w;
      sample.scaleY = 1 - 0.058 * w;
      sample.scaleZ = 1 + 0.035 * w;
      sample.rotationX = vibration * 1.3;
      sample.rotationZ = 0.04 * lateral + vibration;
      break;
    case 'leftWing':
    case 'rightWing':
      sample.scaleX = 1 + 0.045 * w;
      sample.scaleY = 1 - 0.025 * w;
      sample.scaleZ = 1 - 0.055 * w;
      sample.rotationX = 0.022 * w + vibration;
      sample.rotationZ = 0.032 * lateral;
      break;
    case 'tentacle':
      sample.scaleX = 1 + 0.032 * w;
      sample.scaleY = 1 - 0.078 * w;
      sample.scaleZ = 1 + 0.032 * w;
      sample.rotationX = -0.022 * w + vibration;
      sample.rotationZ = 0.042 * lateral + vibration;
      break;
  }

  return sample;
}

/** Applies reversible mesh-surface compression/torsion and micro-vibration. */
export function applyImpactMeshDeformation(
  targets: readonly ImpactDeformTarget[],
  impactPart: ImpactAnatomicalPart,
  impactPartIndex: number,
  impactSide: -1 | 1,
  pulse: number,
  timeSeconds: number,
): void {
  for (const target of targets) {
    const influence = resolveImpactDeformationWeight(target.channel, target.partIndex, impactPart, impactPartIndex);
    const weight = clamp(pulse, 0, 1.35) * influence;
    if (weight <= 0.001 && target.previousWeight <= 0.001) continue;
    target.previousWeight = weight;

    const sample = sampleImpactDeformation(target.channel, weight, impactSide, timeSeconds, target.phase);
    target.mesh.scale.set(
      target.baseScale.x * sample.scaleX,
      target.baseScale.y * sample.scaleY,
      target.baseScale.z * sample.scaleZ,
    );
    target.mesh.rotation.set(
      target.baseRotation.x + sample.rotationX,
      target.baseRotation.y + sample.rotationY,
      target.baseRotation.z + sample.rotationZ,
      target.baseRotation.order,
    );
    target.mesh.position.set(
      target.basePosition.x + sample.offsetX,
      target.basePosition.y + sample.offsetY,
      target.basePosition.z + sample.offsetZ,
    );
  }
}
