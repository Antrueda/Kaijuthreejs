/**
 * Stage 11C semantic skeleton contract for the Pyroclast GLB.
 * Bone names must remain in sync with the Blender-ready glTF skin.
 * Stage 11E now drives the skinned production GLB while these pivots remain
 * the gameplay collision and recovery reference.
 */
export const PYROCLAST_RIG_BONES = [
  'Pyroclast_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
  'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
  'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
  'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
  'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
] as const;

export type PyroclastRigBone = (typeof PYROCLAST_RIG_BONES)[number];

/** Logical channels shared by the current procedural rig and the future GLB armature. */
export const PYROCLAST_RIG_CHANNELS = {
  root: 'Pyroclast_Root',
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

export const PYROCLAST_RIG_METADATA = {
  stage: '11C',
  asset: '/assets/kaiju/pyroclast/pyroclast_stage11c_rigged.glb',
  armature: 'Pyroclast_Armature_11C',
  jointCount: 40,
  bindStrategy: 'rigid-modular-parts-with-smooth-main-torso',
  runtimeIntegrated: true,
} as const;
