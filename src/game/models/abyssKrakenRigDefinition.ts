export const ABYSS_KRAKEN_RIG_BONES = [
  'AbyssKraken_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
  'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
  'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
  'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
  'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
] as const;

export const ABYSS_KRAKEN_RIG_METADATA = {
  stage: '13E',
  asset: '/assets/kaiju/abyss_kraken/abyss_kraken_runtime.glb',
  armature: 'AbyssKraken_Armature_13E',
  jointCount: 40, // shared rig; the GLB adds 50 tentacle bones that only its own clips drive
  bindStrategy: 'smooth-muscle-body-rigid-plates-tentacle-chains',
  runtimeIntegrated: true,
} as const;
