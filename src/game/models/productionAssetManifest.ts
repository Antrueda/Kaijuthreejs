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
      'Pyroclast_Dodge_Forward', 'Pyroclast_Dodge_Backward', 'Pyroclast_Hit_Recoil', 'Pyroclast_Hit_Recoil_R', 'Pyroclast_Hit_Head_L', 'Pyroclast_Hit_Head_R', 'Pyroclast_Hit_Low_L', 'Pyroclast_Hit_Low_R', 'Pyroclast_Dizzy', 'Pyroclast_Hit_Launched',
      'Pyroclast_Attack_Jab', 'Pyroclast_Attack_Lunge', 'Pyroclast_Attack_Finisher', 'Pyroclast_Attack_Airspin',
      'Pyroclast_Grab_Reach', 'Pyroclast_Grab_Hold', 'Pyroclast_Grab_Throw', 'Pyroclast_Grabbed_Struggle',
      'Pyroclast_Pickup_Rubble', 'Pyroclast_Carry_Rubble', 'Pyroclast_Rubble_Throw',
      'Pyroclast_Special_Magma_Meteor', 'Pyroclast_Dive', 'Pyroclast_Dive_Land', 'Pyroclast_Guard', 'Pyroclast_Get_Up', 'Pyroclast_Victory', 'Pyroclast_Defeat', 'Pyroclast_Special_Tectonic_Eruption', 'Pyroclast_Air_Recovery',
    ],
    stage: '11F',
  },
  mecha_kong: {
    speciesId: 'mecha_kong',
    displayName: 'Mecha-Kong',
    glbUrl: '/assets/kaiju/mecha_kong/mecha_kong_runtime.glb',
    format: 'glb',
    upAxis: 'Y',
    forwardAxis: '+Z',
    rigged: true,
    runtimeIntegrated: true,
    boneNames: [
      'MechaKong_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
      'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
      'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
      'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
      'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
      'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
    ],
    weightingNotes: 'Brushed gunmetal armor plates and mechanical joints rigidly bound to semantic joints; torso chassis uses smooth two-joint vertical blending.',
    animationClips: [
      'MechaKong_Idle_Threat', 'MechaKong_Gait_Heavy_Walk', 'MechaKong_Gait_Sprint',
      'MechaKong_Roar_Threat', 'MechaKong_Attack_Heavy_Slam', 'MechaKong_Attack_Claw_Cross',
      'MechaKong_Attack_Uppercut', 'MechaKong_Attack_Tail_Sweep', 'MechaKong_Jump_Takeoff',
      'MechaKong_Jump_Air', 'MechaKong_Jump_Land', 'MechaKong_Dodge_Left', 'MechaKong_Dodge_Right',
      'MechaKong_Dodge_Forward', 'MechaKong_Dodge_Backward', 'MechaKong_Hit_Recoil', 'MechaKong_Hit_Recoil_R', 'MechaKong_Hit_Head_L', 'MechaKong_Hit_Head_R', 'MechaKong_Hit_Low_L', 'MechaKong_Hit_Low_R', 'MechaKong_Dizzy', 'MechaKong_Hit_Launched',
      'MechaKong_Attack_Jab', 'MechaKong_Attack_Lunge', 'MechaKong_Attack_Finisher', 'MechaKong_Attack_Airspin',
      'MechaKong_Grab_Reach', 'MechaKong_Grab_Hold', 'MechaKong_Grab_Throw', 'MechaKong_Grabbed_Struggle',
      'MechaKong_Pickup_Rubble', 'MechaKong_Carry_Rubble', 'MechaKong_Rubble_Throw',
      'MechaKong_Special_Magma_Meteor', 'MechaKong_Dive', 'MechaKong_Dive_Land', 'MechaKong_Guard', 'MechaKong_Get_Up', 'MechaKong_Victory', 'MechaKong_Defeat', 'MechaKong_Special_Tectonic_Eruption', 'MechaKong_Air_Recovery',
    ],
    stage: '13A',
  },
  frost_yeti: {
    speciesId: 'frost_yeti',
    displayName: 'Yeti Glacial',
    glbUrl: '/assets/kaiju/frost_yeti/frost_yeti_runtime.glb',
    format: 'glb',
    upAxis: 'Y',
    forwardAxis: '+Z',
    rigged: true,
    runtimeIntegrated: true,
    boneNames: [
      'FrostYeti_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
      'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
      'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
      'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
      'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
      'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
    ],
    weightingNotes: 'Smooth-skinned hide under alpha-cut fur locks, with ice plates and crystals; 9 extra bones (Beard, Cape, ArmFur) let the loose fur lag behind in every clip. The tail bones carry no mesh.',
    animationClips: [
      'FrostYeti_Idle_Threat', 'FrostYeti_Gait_Heavy_Walk', 'FrostYeti_Gait_Sprint',
      'FrostYeti_Roar_Threat', 'FrostYeti_Attack_Heavy_Slam', 'FrostYeti_Attack_Claw_Cross',
      'FrostYeti_Attack_Uppercut', 'FrostYeti_Attack_Tail_Sweep', 'FrostYeti_Jump_Takeoff',
      'FrostYeti_Jump_Air', 'FrostYeti_Jump_Land', 'FrostYeti_Dodge_Left', 'FrostYeti_Dodge_Right',
      'FrostYeti_Dodge_Forward', 'FrostYeti_Dodge_Backward', 'FrostYeti_Hit_Recoil', 'FrostYeti_Hit_Recoil_R', 'FrostYeti_Hit_Head_L', 'FrostYeti_Hit_Head_R', 'FrostYeti_Hit_Low_L', 'FrostYeti_Hit_Low_R', 'FrostYeti_Dizzy', 'FrostYeti_Hit_Launched',
      'FrostYeti_Attack_Jab', 'FrostYeti_Attack_Lunge', 'FrostYeti_Attack_Finisher', 'FrostYeti_Attack_Airspin',
      'FrostYeti_Grab_Reach', 'FrostYeti_Grab_Hold', 'FrostYeti_Grab_Throw', 'FrostYeti_Grabbed_Struggle',
      'FrostYeti_Pickup_Rubble', 'FrostYeti_Carry_Rubble', 'FrostYeti_Rubble_Throw',
      'FrostYeti_Special_Magma_Meteor', 'FrostYeti_Dive', 'FrostYeti_Dive_Land', 'FrostYeti_Guard', 'FrostYeti_Get_Up', 'FrostYeti_Victory', 'FrostYeti_Defeat', 'FrostYeti_Special_Tectonic_Eruption', 'FrostYeti_Air_Recovery', 'FrostYeti_Special_Launch', 'FrostYeti_Ultimate',
    ],
    stage: '13B',
  },
  bramble_titan: {
    speciesId: 'bramble_titan',
    displayName: 'Bramble Titan',
    glbUrl: '/assets/kaiju/bramble_titan/bramble_titan_runtime.glb',
    format: 'glb',
    upAxis: 'Y',
    forwardAxis: '+Z',
    rigged: true,
    runtimeIntegrated: true,
    boneNames: [
      'BrambleTitan_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
      'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
      'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
      'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
      'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
      'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
    ],
    weightingNotes: 'Bark plates blended over the spine and limbs; branch antlers rigid on Head, stone slabs on Shoulder, vines weighted per vertex; root-tail over six bones.',
    animationClips: [
      'BrambleTitan_Idle_Threat', 'BrambleTitan_Gait_Heavy_Walk', 'BrambleTitan_Gait_Sprint',
      'BrambleTitan_Roar_Threat', 'BrambleTitan_Attack_Heavy_Slam', 'BrambleTitan_Attack_Claw_Cross',
      'BrambleTitan_Attack_Uppercut', 'BrambleTitan_Attack_Tail_Sweep', 'BrambleTitan_Jump_Takeoff',
      'BrambleTitan_Jump_Air', 'BrambleTitan_Jump_Land', 'BrambleTitan_Dodge_Left', 'BrambleTitan_Dodge_Right',
      'BrambleTitan_Dodge_Forward', 'BrambleTitan_Dodge_Backward', 'BrambleTitan_Hit_Recoil', 'BrambleTitan_Hit_Recoil_R', 'BrambleTitan_Hit_Head_L', 'BrambleTitan_Hit_Head_R', 'BrambleTitan_Hit_Low_L', 'BrambleTitan_Hit_Low_R', 'BrambleTitan_Dizzy', 'BrambleTitan_Hit_Launched',
      'BrambleTitan_Attack_Jab', 'BrambleTitan_Attack_Lunge', 'BrambleTitan_Attack_Finisher', 'BrambleTitan_Attack_Airspin',
      'BrambleTitan_Grab_Reach', 'BrambleTitan_Grab_Hold', 'BrambleTitan_Grab_Throw', 'BrambleTitan_Grabbed_Struggle',
      'BrambleTitan_Pickup_Rubble', 'BrambleTitan_Carry_Rubble', 'BrambleTitan_Rubble_Throw',
      'BrambleTitan_Special_Magma_Meteor', 'BrambleTitan_Dive', 'BrambleTitan_Dive_Land', 'BrambleTitan_Guard', 'BrambleTitan_Get_Up', 'BrambleTitan_Victory', 'BrambleTitan_Defeat', 'BrambleTitan_Special_Tectonic_Eruption', 'BrambleTitan_Air_Recovery', 'BrambleTitan_Special_Launch', 'BrambleTitan_Grab_Slam', 'BrambleTitan_Ultimate',
    ],
    stage: '13C',
  },
  cyber_drake: {
    speciesId: 'cyber_drake',
    displayName: 'Cyber-Drake',
    glbUrl: '/assets/kaiju/cyber_drake/cyber_drake_runtime.glb',
    format: 'glb',
    upAxis: 'Y',
    forwardAxis: '+Z',
    rigged: true,
    runtimeIntegrated: true,
    boneNames: [
      'CyberDrake_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
      'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
      'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
      'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
      'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
      'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
      'Neck_2', 'Neck_3',
      'Wing_1.L', 'Wing_2.L', 'Wing_3.L', 'Blade_1.L', 'Blade_2.L', 'Blade_3.L', 'Blade_4.L', 'Blade_5.L', 'Blade_6.L',
      'Wing_1.R', 'Wing_2.R', 'Wing_3.R', 'Blade_1.R', 'Blade_2.R', 'Blade_3.R', 'Blade_4.R', 'Blade_5.R', 'Blade_6.R',
    ],
    weightingNotes: 'Mechanical dragon with its own rest pose: rigid plates per bone, blended neck and tail links, wings on Chest that fold and open blade by blade. Every clip is its own.',
    animationClips: [
      'CyberDrake_Idle_Threat', 'CyberDrake_Gait_Heavy_Walk', 'CyberDrake_Gait_Sprint',
      'CyberDrake_Roar_Threat', 'CyberDrake_Attack_Heavy_Slam', 'CyberDrake_Attack_Claw_Cross',
      'CyberDrake_Attack_Uppercut', 'CyberDrake_Attack_Tail_Sweep', 'CyberDrake_Jump_Takeoff',
      'CyberDrake_Jump_Air', 'CyberDrake_Jump_Land', 'CyberDrake_Dodge_Left', 'CyberDrake_Dodge_Right',
      'CyberDrake_Dodge_Forward', 'CyberDrake_Dodge_Backward', 'CyberDrake_Hit_Recoil', 'CyberDrake_Hit_Recoil_R', 'CyberDrake_Hit_Head_L', 'CyberDrake_Hit_Head_R', 'CyberDrake_Hit_Low_L', 'CyberDrake_Hit_Low_R', 'CyberDrake_Dizzy', 'CyberDrake_Hit_Launched',
      'CyberDrake_Attack_Jab', 'CyberDrake_Attack_Lunge', 'CyberDrake_Attack_Finisher', 'CyberDrake_Attack_Airspin',
      'CyberDrake_Grab_Reach', 'CyberDrake_Grab_Hold', 'CyberDrake_Grab_Throw', 'CyberDrake_Grabbed_Struggle',
      'CyberDrake_Pickup_Rubble', 'CyberDrake_Carry_Rubble', 'CyberDrake_Rubble_Throw',
      'CyberDrake_Special_Magma_Meteor', 'CyberDrake_Dive', 'CyberDrake_Dive_Land', 'CyberDrake_Guard', 'CyberDrake_Get_Up', 'CyberDrake_Victory', 'CyberDrake_Defeat', 'CyberDrake_Special_Tectonic_Eruption', 'CyberDrake_Air_Recovery',
      'CyberDrake_Special_Launch', 'CyberDrake_Grab_Slam', 'CyberDrake_Glide', 'CyberDrake_Ultimate',
    ],
    stage: '13D',
  },
  abyss_kraken: {
    speciesId: 'abyss_kraken',
    displayName: 'Kraken Abisal',
    glbUrl: '/assets/kaiju/abyss_kraken/abyss_kraken_runtime.glb',
    format: 'glb',
    upAxis: 'Y',
    forwardAxis: '+Z',
    rigged: true,
    runtimeIntegrated: true,
    boneNames: [
      'AbyssKraken_Root', 'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
      'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
      'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
      'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
      'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
      'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
    ],
    weightingNotes: 'Muscle body with smooth weights under rigid chitin plates; 14 tentacles on 50 extra bones (Back1-2, Face1-3, Arm1-2, each side) that every clip animates.',
    animationClips: [
      'AbyssKraken_Idle_Threat', 'AbyssKraken_Gait_Heavy_Walk', 'AbyssKraken_Gait_Sprint',
      'AbyssKraken_Roar_Threat', 'AbyssKraken_Attack_Heavy_Slam', 'AbyssKraken_Attack_Claw_Cross',
      'AbyssKraken_Attack_Uppercut', 'AbyssKraken_Attack_Tail_Sweep', 'AbyssKraken_Jump_Takeoff',
      'AbyssKraken_Jump_Air', 'AbyssKraken_Jump_Land', 'AbyssKraken_Dodge_Left', 'AbyssKraken_Dodge_Right',
      'AbyssKraken_Dodge_Forward', 'AbyssKraken_Dodge_Backward', 'AbyssKraken_Hit_Recoil', 'AbyssKraken_Hit_Recoil_R', 'AbyssKraken_Hit_Head_L', 'AbyssKraken_Hit_Head_R', 'AbyssKraken_Hit_Low_L', 'AbyssKraken_Hit_Low_R', 'AbyssKraken_Dizzy', 'AbyssKraken_Hit_Launched',
      'AbyssKraken_Attack_Jab', 'AbyssKraken_Attack_Lunge', 'AbyssKraken_Attack_Finisher', 'AbyssKraken_Attack_Airspin',
      'AbyssKraken_Grab_Reach', 'AbyssKraken_Grab_Hold', 'AbyssKraken_Grab_Throw', 'AbyssKraken_Grabbed_Struggle',
      'AbyssKraken_Pickup_Rubble', 'AbyssKraken_Carry_Rubble', 'AbyssKraken_Rubble_Throw',
      'AbyssKraken_Special_Magma_Meteor', 'AbyssKraken_Dive', 'AbyssKraken_Dive_Land', 'AbyssKraken_Guard', 'AbyssKraken_Get_Up', 'AbyssKraken_Victory', 'AbyssKraken_Defeat', 'AbyssKraken_Special_Tectonic_Eruption', 'AbyssKraken_Air_Recovery',
    ],
    stage: '13E',
  },
};
