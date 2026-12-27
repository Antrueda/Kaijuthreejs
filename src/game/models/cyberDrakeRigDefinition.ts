export const CYBER_DRAKE_RIG_BONES = [
  'CyberDrake_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
  'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
  'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
  'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
  'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
] as const;

export const CYBER_DRAKE_RIG_METADATA = {
  stage: '13D',
  asset: '/assets/kaiju/cyber_drake/cyber_drake_runtime.glb',
  armature: 'CyberDrake_Armature_13D',
  jointCount: 40,
  bindStrategy: 'pearl-titanium-plates-and-shoulder-bound-plasma-wings',
  runtimeIntegrated: true,
} as const;
