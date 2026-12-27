/** Production character assets prepared for the Stage 11 art pipeline. */
export interface ProductionCharacterAsset {
  speciesId: string;
  displayName: string;
  glbUrl: string;
  format: 'glb';
  upAxis: 'Y';
  forwardAxis: '+Z';
  rigged: boolean;
  runtimeIntegrated: boolean;
  textureSet?: string[];
  boneNames?: string[];
  weightingNotes?: string;
  rigSourceGlbUrl?: string;
  sourceRuntimeGlbUrl?: string;
  animationClips?: string[];
  stage: string;
}

/**
 * Pyroclast 11F is the active skinned GLB runtime. It uses action-specific clips
 * and protects clip-driven bone chains from duplicate procedural overlays. The
 * procedural model remains as a load-failure fallback and collision reference.
 */
export const PRODUCTION_CHARACTER_ASSETS: Partial<Record<string, ProductionCharacterAsset>> = {
  pyroclast: {
    speciesId: 'pyroclast',
    displayName: 'Pyroclast',
    glbUrl: '/assets/kaiju/pyroclast/pyroclast_stage11f_coherent_runtime.glb',
    rigSourceGlbUrl: '/assets/kaiju/pyroclast/pyroclast_stage11c_rigged.glb',
    sourceRuntimeGlbUrl: '/assets/kaiju/pyroclast/pyroclast_stage11e_runtime.glb',
    format: 'glb',
    upAxis: 'Y',
    forwardAxis: '+Z',
    rigged: true,
    runtimeIntegrated: true,
    textureSet: [
      '/assets/kaiju/pyroclast/textures/obsidian_basecolor.png',
      '/assets/kaiju/pyroclast/textures/obsidian_normal.png',
      '/assets/kaiju/pyroclast/textures/obsidian_roughness.png',
      '/assets/kaiju/pyroclast/textures/obsidian_emissive.png',
      '/assets/kaiju/pyroclast/textures/basalt_basecolor.png',
      '/assets/kaiju/pyroclast/textures/basalt_normal.png',
      '/assets/kaiju/pyroclast/textures/basalt_roughness.png',
    ],
    boneNames: [
      'Pyroclast_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
      'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
      'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
      'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
      'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
      'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
    ],
    weightingNotes: 'Modular pieces are rigidly bound to semantic joints; the main torso uses blended two-joint vertical weights. Refine in Blender before final animation.',
    animationClips: [
      'Pyroclast_Idle_Threat', 'Pyroclast_Gait_Heavy_Walk', 'Pyroclast_Gait_Sprint',
      'Pyroclast_Roar_Threat', 'Pyroclast_Attack_Heavy_Slam', 'Pyroclast_Attack_Claw_Cross',
      'Pyroclast_Attack_Uppercut', 'Pyroclast_Attack_Tail_Sweep', 'Pyroclast_Jump_Takeoff',
      'Pyroclast_Jump_Air', 'Pyroclast_Jump_Land', 'Pyroclast_Dodge_Left', 'Pyroclast_Dodge_Right',
      'Pyroclast_Dodge_Forward', 'Pyroclast_Dodge_Backward', 'Pyroclast_Hit_Recoil', 'Pyroclast_Hit_Launched',
      'Pyroclast_Attack_Jab', 'Pyroclast_Attack_Lunge', 'Pyroclast_Attack_Finisher', 'Pyroclast_Attack_Airspin',
      'Pyroclast_Grab_Reach', 'Pyroclast_Grab_Hold', 'Pyroclast_Grab_Throw', 'Pyroclast_Grabbed_Struggle',
      'Pyroclast_Pickup_Rubble', 'Pyroclast_Carry_Rubble', 'Pyroclast_Rubble_Throw',
      'Pyroclast_Special_Magma_Meteor', 'Pyroclast_Special_Tectonic_Eruption', 'Pyroclast_Air_Recovery',
    ],
    stage: '11F',
  },
};
