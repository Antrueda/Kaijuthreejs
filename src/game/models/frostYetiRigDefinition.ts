/**
 * Stage 12B semantic skeleton contract for the Frost Yeti (Yeti Glacial) GLB.
 * Keeps the exact 40-bone contract shared with Pyroclast 11C/11F so gameplay
 * hand sockets, collision pivots, and Active Ragdoll overlays stay unified.
 */
export const FROST_YETI_RIG_BONES = [
  'FrostYeti_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
  'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
  'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
  'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
  'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
] as const;

export type FrostYetiRigBone = (typeof FROST_YETI_RIG_BONES)[number];

export const FROST_YETI_RIG_CHANNELS = {
  root: 'FrostYeti_Root',
  pelvis: 'Pelvis',
  spine: ['Spine_Lower', 'Spine_Upper', 'Chest'],
  neck: 'Neck',
  head: 'Head',
  jaw: 'Jaw',
  leftArm: ['Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L'],
  rightArm: ['Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R'],
  leftLeg: ['Hip.L', 'Knee.L', 'Ankle.L'],
  rightLeg: ['Hip.R', 'Knee.R', 'Ankle.R'],
  tail: ['Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip'],
} as const satisfies Record<string, string | readonly string[]>;

export const FROST_YETI_RIG_METADATA = {
  stage: '12B',
  asset: '/assets/kaiju/frost_yeti/frost_yeti_runtime.glb',
  armature: 'FrostYeti_Armature_12B',
  jointCount: 40,
  bindStrategy: 'organic-fur-tufts-with-smooth-torso',
  runtimeIntegrated: true,
} as const;
