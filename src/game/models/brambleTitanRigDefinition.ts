export const BRAMBLE_TITAN_RIG_BONES = [
  'BrambleTitan_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
  'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
  'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
  'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
  'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
] as const;

export const BRAMBLE_TITAN_RIG_METADATA = {
  stage: '13C',
  asset: '/assets/kaiju/bramble_titan/bramble_titan_runtime.glb',
  armature: 'BrambleTitan_Armature_13C',
  jointCount: 40,
  bindStrategy: 'ancient-bark-moss-vines-with-smooth-torso',
  runtimeIntegrated: true,
} as const;
