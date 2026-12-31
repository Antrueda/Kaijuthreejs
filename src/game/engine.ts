import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildArenaBiome, BuiltBiome, BuiltStructure } from './arenaBuilder';
import { showDamageStage } from './arenaModels';
import { ARENAS, getArenaById } from './arenas';
import { SoundEngine } from './audio';
import { calculateKnockbackSpeed } from './combat/knockback';
import { resolveImpactReactionCue, type ImpactZone } from './combat/impactReaction';
import { Sky } from './render/sky';
import { applyImpactMeshDeformation, collectImpactDeformTargets, type ImpactDeformTarget } from './combat/impactDeformation';
import { sampleSecondaryMotion } from './combat/secondaryMotion';
import { applyPyroclastCinematicBody, pyroclastHeadPitchAccent, pyroclastHeadRollAccent, pyroclastJawAccent, pyroclastTailAccent } from './animation/pyroclastCinematic';
import { createPyroclastRuntime, type PyroclastRuntimeController, type PyroclastRuntimeFrame } from './animation/pyroclastRuntime';
import { createProductionGlbRuntime, isStage12GlbSpecies, type ProductionGlbRuntimeController } from './animation/productionGlbRuntime';
import {
  ABYSSAL_PULL_TIME, COLDLESS_HITS, FROST_FADE, FROST_HUG_STEP, FROST_IMMUNITY, FROST_LAYERS, FROST_SLOW, FROZEN_TIME,
  ROOT_HEAL, ROOT_TIME, ROOT_WAVE_SPEED, ROOT_WEIGHT, ROOTED_REACH, SNARE_IMMUNITY, SNARE_TIME,
  COOLING_SPEED, COOLING_TIME, HEAT_FADE, HEAT_GRACE, HEAT_MAX, HEAT_ON_LAVA, HEAT_PER_DAMAGE_DEALT, HEAT_PER_DAMAGE_TAKEN,
  MOLTEN_BURN, MOLTEN_DAMAGE, MOLTEN_TIME,
  getKaijuMoves, GLIDE_FALL, GLIDE_SPEED, MAGNETIC_FLIGHT_TIME, MAGNETIC_PULL_TIME, OVERDRIVE_GLIDE, OVERDRIVE_MAX, OVERDRIVE_SPEED,
  OVERDRIVE_TIME, SHATTER_DAMAGE,
} from './combat/kaijuMoves';
import { pickAutoStrike } from './combat/autoStrike';
import { CPU_STYLES } from './combat/cpuStyles';
import {
  BEAM_CHARGE, BEAM_DEFLECT_WINDOW, BEAM_FIRE_MAX, BEAM_FIRE_MIN, BEAM_HOLD, BEAM_RANGE, BEAM_SHIELD_DRAIN, BEAM_STYLES,
  CLASH_DISTANCE, CLASH_TIE_DAMAGE, CLASH_TIME, CLASH_WIN_DAMAGE, clashFront, CPU_CLASH_RATE,
} from './combat/furyBeam';
import { BeamVisuals, type BeamSegment, type BeamStar } from './render/beamVisuals';
import { buildFrostShell, poseFrostShell } from './render/frostShell';
import { buildRootShell, poseRootShell, rootMaterial, rootSpikeGeometry } from './render/rootModels';
import { GRAB_SLAM_DELAY, GRAB_THROW_DELAY, HEAVY_CHARGE, STRIKE_DELAY, type StrikePose } from './combat/strikeTiming';
import { createDotMaterial, createIceMaterial, createPuddleGeometry, createPuddleMaterial, effectTime, type PuddleKind } from './render/effectMaterials';
import { createEventVisual, EVENT_BY_ARENA, EVENT_STRIKES, TORNADO_REACH, type ArenaEventKind, type EventVisual } from './render/eventVisuals';
import { DEBRIS_BY_ARENA, getEffectGeometry, loadEffectModels, type EffectModels } from './render/effectModels';
import { EFFECTS_LAYER, InstancedEffect, type InstancedEffectItem } from './render/instancedEffects';
import { PROJECTILE_TRAILS, createProjectileVisual, type TrailStyle } from './render/projectileVisuals';
import { ArenaEnvironment } from './render/arenaEnvironment';
import { Glow } from './render/glow';
import { getAdaptiveVisualSettings } from './render/visualQuality';
import { resolveKaijuContactPoint, type ImpactAnatomicalPart, type KaijuContactPoint, type KaijuWorldHurtVolume } from './combat/impactContact';
import { createImpactDebugRig, disposeImpactDebugRig, setImpactDebugContact, setImpactDebugVisible, updateImpactDebugAnatomyVolumes, updateImpactDebugVolumes, type ImpactDebugRig } from './combat/impactDebug';
import { canPerformAirRecovery } from './combat/recovery';
import { JoltPrototypeBridge, type JoltBodyPose } from './physics/joltPrototype';
import { isObjectWithinGrabReach, resolveHandGrip } from './combat/objectGrabbing';
import { getCharacterGrabProfile, evaluateCharacterGrabCandidate } from './combat/characterGrabbing';
import { getGrappleEscapeGain, getGrappleGripDrain, getGrappleEscapeThreshold } from './combat/grapple';
import { bounceLaunched, createLaunchTumble, kickLaunchTumble, resetLaunchTumble, steerLaunched, stepLaunchTumble, type LaunchTumble } from './physics/launchTumble';
import { applyActiveRagdollImpulse, createActiveRagdollState, requestActiveRagdollRecovery, stepActiveRagdoll, type ActiveRagdollPose, type ActiveRagdollState } from './physics/activeRagdoll';
import { getKaijuAbilityProfile } from './combat/kaijuAbilities';
import { calculateDynamicCameraFrame, type DynamicCameraFrame, FIGHT_FOV } from './camera/dynamicCamera';
import { STEP_UP, canMove, findPlatformHit, findPlatformSupport, findPlatformWall, stepPlatforms, trainArrival, type PlatformState } from './platforms';
import { formatInputSourceLabel, PlayerActionFrame, UnifiedInputManager } from './inputManager';
import { applySkinToRig, buildKaijuRig, KaijuRig } from './kaijuModels';
import { CHARACTER_PROFILES } from './movelist';
import { evaluateNewAchievements } from './achievements';
import { applyMatchMastery } from './mastery';
import {
  evaluateNewMutationUnlocks,
  evaluateNewSkinUnlocks,
  loadProgress,
  recordDifficultyWin,
  recordMatchHistory,
  resetProgress,
  saveProgress,
} from './progressStore';
import { CHALLENGES, evaluateChallengeMedal, getChallengeById, medalRank } from './challenges';
import { Lockstep, STEP, encodeInput, seededRandom, useSharedMath } from './net/lockstep';
import { getSpeciesById, MUTATIONS, ROSTER } from './roster';
import { DEFAULT_MATCH_RULES, loadSettings } from './settingsStore';
import { createHeatHazeMaterial } from './shaders';
import { getSkinById, getSkinsForSpecies } from './skins';
import {
  createContactShadowTexture,
  createHazardTexture,
  createScorchDecalTexture,
  createSkyGradientTexture,
  createSoftGlowTexture,
  createSoftSmokeTexture,
} from './textures';
import {
  AchievementDef,
  ArenaDefinition,
  ArenaId,
  AudioSettings,
  ChallengeDef,
  ChallengeMedal,
  CombatState,
  CpuDifficulty,
  DetectedGamepad,
  FighterSnapshot,
  FloatingDamageItem,
  GameMode,
  GamePhase,
  GameSnapshot,
  KaijuMutation,
  KaijuSkin,
  KaijuSpecies,
  KeyBindings,
  MatchRules,
  MatchSummary,
  MutationEffectType,
  OffscreenIndicator,
  PlayerInputSource,
  PlayerProgress,
  PowerUpType,
  PracticeDummyBehavior,
  StatusEffectType,
  TimeOfDay,
  TournamentState,
} from './types';

const GRAVITY = 9.8 * 2.2; // 21.56 m/s^2
const ARENA_HALF_W = 30.0;
const ARENA_HALF_D = 30.0;
const BLAST_HALF_W = 42.0;
/** Fury gained per point of damage: an ultimate about every 30 s of fighting. */
const FURY_PER_DAMAGE_DEALT = 0.42;
const FURY_PER_DAMAGE_TAKEN = 0.3;
const BLAST_HALF_H = 28.0;
const BLAST_HALF_D = 42.0;
const STARTING_STOCKS = 3;
const MAX_JUMPS = 2;
const GRAB_HOLD_DURATION = 2.85;
const GRAB_THROW_MIN_HOLD = 0.24;
/** Height of the jump with a held rival, against the usual jump. */
const GRAB_LIFT = 1.15;
/** A direction pressed this recently picks the blow; held for longer the kaiju is walking, and attack gives the combo. */
const DIRECTION_TAP_TIME = 0.2;
/** Seconds the vertical button must stay down in the air before the kaiju dives behind its blow. */
const DIVE_HOLD_TIME = 0.14;
const DIVE_SPEED = -22;
/** Reach from the diving feet to the rival's body: while falling, and in the crash on the ground. */
const DIVE_FALL_REACH = 1.3;
const DIVE_CRASH_REACH = 3.7;
/** Fighters do not block each other: a walking combo stops here instead of passing through the rival and missing. */
const COMBO_STOP_RANGE = 2.6;

const KILL_CAM_SLOW_SCALE = 0.16;
const KILL_CAM_REAL_DURATION = 0.68;

/** Turns a fraction or chance tuned per frame at 60 FPS into the one for `dt`, so play feels the same at any frame rate. */
const at60 = (perFrame: number, dt: number): number => 1 - Math.pow(1 - perFrame, dt * 60);

// Pre-allocated math helpers (zero GC inside tick)
const _vecA = new THREE.Vector3();
const _boltCore = new THREE.Color(0xffffff);
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _vecD = new THREE.Vector3();
/** Scratch values of the effects; spawn helpers must not receive them back. */
const _fxPoint = new THREE.Vector3();
const _wingTrailColor = new THREE.Color();
const _fxColor = new THREE.Color();
const _projVec = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();
const _reflLook = new THREE.Vector3();
const _upAxis = new THREE.Vector3(0, 1, 0);
const _joltWorldPosition = new THREE.Vector3();
const _joltLocalPosition = new THREE.Vector3();
const _joltWorldQuaternion = new THREE.Quaternion();
const _joltLocalQuaternion = new THREE.Quaternion();
const _characterGripPalmOffset = new THREE.Vector3(0, -0.015, 0.14);
const _characterGripOffsetWorld = new THREE.Vector3();
const _joltEuler = new THREE.Euler();
const _biasMatrix = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0
);

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface SpeciesAnimationProfile {
  gaitRate: number;
  stride: number;
  armSwing: number;
  armRest: number;
  stepBounce: number;
  idleBreath: number;
  breathRate: number;
  torsoSway: number;
  torsoYawSway: number;
  forwardLean: number;
  legSplay: number;
  tailSwing: number;
  appendageMotion: number;
  wingGround: number;
  wingAir: number;
  attackDrive: number;
  contactDrive: number;
}

// Species-authored motion language: shared controls, different silhouettes and weight.
const SPECIES_ANIMATION_PROFILES: Record<KaijuSpecies['speciesId'], SpeciesAnimationProfile> = {
  pyroclast: {
    gaitRate: 0.78, stride: 0.78, armSwing: 0.72, armRest: 0.04,
    stepBounce: 0.105, idleBreath: 0.024, breathRate: 2.1, torsoSway: 0.055,
    torsoYawSway: 0.045, forwardLean: 0.025, legSplay: 0.025, tailSwing: 0.27,
    appendageMotion: 1.12, wingGround: 0, wingAir: 0, attackDrive: 1.16, contactDrive: 1.2,
  },
  mecha_kong: {
    gaitRate: 0.94, stride: 0.62, armSwing: 1.08, armRest: -0.2,
    stepBounce: 0.15, idleBreath: 0.018, breathRate: 1.55, torsoSway: 0.075,
    torsoYawSway: 0.035, forwardLean: 0.09, legSplay: 0.045, tailSwing: 0.12,
    appendageMotion: 1.0, wingGround: 0, wingAir: 0, attackDrive: 1.1, contactDrive: 1.16,
  },
  bramble_titan: {
    gaitRate: 0.72, stride: 0.56, armSwing: 0.58, armRest: 0.1,
    stepBounce: 0.08, idleBreath: 0.02, breathRate: 1.2, torsoSway: 0.04,
    torsoYawSway: 0.025, forwardLean: 0.02, legSplay: 0.095, tailSwing: 0.14,
    appendageMotion: 0.9, wingGround: 0, wingAir: 0, attackDrive: 1.24, contactDrive: 1.3,
  },
  cyber_drake: {
    gaitRate: 1.12, stride: 0.86, armSwing: 0.54, armRest: -0.16,
    stepBounce: 0.105, idleBreath: 0.028, breathRate: 2.8, torsoSway: 0.045,
    torsoYawSway: 0.07, forwardLean: 0.16, legSplay: 0.025, tailSwing: 0.32,
    appendageMotion: 1.18, wingGround: 0.055, wingAir: 0.42, attackDrive: 0.96, contactDrive: 1.05,
  },
  frost_yeti: {
    gaitRate: 0.82, stride: 0.74, armSwing: 0.82, armRest: 0.02,
    stepBounce: 0.17, idleBreath: 0.026, breathRate: 1.8, torsoSway: 0.065,
    torsoYawSway: 0.03, forwardLean: 0.045, legSplay: 0.08, tailSwing: 0.1,
    appendageMotion: 0.86, wingGround: 0, wingAir: 0, attackDrive: 1.18, contactDrive: 1.25,
  },
  abyss_kraken: {
    gaitRate: 1.0, stride: 0.67, armSwing: 0.68, armRest: -0.05,
    stepBounce: 0.075, idleBreath: 0.03, breathRate: 1.65, torsoSway: 0.105,
    torsoYawSway: 0.085, forwardLean: 0.005, legSplay: 0.035, tailSwing: 0.35,
    appendageMotion: 1.42, wingGround: 0, wingAir: 0, attackDrive: 1.02, contactDrive: 1.12,
  },
};

type AttackPose =
  | 'jab'
  | 'cross'
  | 'finisher'
  | 'uppercut'
  | 'sweep'
  | 'lunge'
  | 'airspin'
  | 'meteor'
  | 'heavy'
  | 'recovery'
  | 'grab'
  | 'taunt'
  | 'none';

/** How long a parry lasts from the press (see applyActionFrame and raiseCpuGuard). */
const PARRY_TIME = 0.18;

/** The fury attack of someone who holds the button down. */
interface FuryBeam {
  phase: 'charge' | 'fire' | 'clash';
  timer: number;
  target: FighterEntity;
  dir: THREE.Vector3;
  length: number;
  held: boolean;
  /** Everyone it has reached, and those it is carrying along. */
  reached: Set<FighterEntity>;
  caught: Set<FighterEntity>;
  /** Where a rival turned it away, as a distance from its owner. */
  deflectedAt: number | null;
  tickTimer: number;
  presses: number;
  cpuPressTimer: number;
}

interface FighterEntity {
  id: string;
  isPlayer: boolean;
  teamId: 0 | 1;
  eliminated: boolean;
  species: KaijuSpecies;
  rig: KaijuRig;
  pyroclastRuntime?: PyroclastRuntimeController;
  productionRuntime?: ProductionGlbRuntimeController;
  disposed: boolean;
  isSprinting: boolean;
  dodgeSide: -1 | 1;
  dodgeDirection: 'left' | 'right' | 'forward' | 'backward';
  jumpSequence: number;
  shadowDisc: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  isOnFloor: boolean;
  supportY: number;
  /** Platform underfoot; it carries the fighter when it moves. */
  platform: PlatformState | null;
  /** Pushed against the side of a platform this frame. */
  platformBlocked: boolean;
  combatState: CombatState;
  damagePercent: number;
  weight: number;
  walkSpeed: number;
  jumpVelocity: number;
  airControl: number;
  shieldHealth: number;
  maxShieldHealth: number;
  dashEnergy: number;
  maxDashEnergy: number;
  dodgeTimer: number;
  dodgeDuration: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  sprintDustTimer: number;
  footstepTimer: number;
  dashCancelWindow: number;
  dashAttackBoostTimer: number;
  airComboCount: number;
  hasJumpCancel: boolean;
  jumpsRemaining: number;
  recoveryAvailable: boolean;
  recoveryAuraTimer: number;
  canAirDodge: boolean;
  isInvulnerable: boolean;
  respawnInvulnTimer: number;
  tempInvulnTimer: number;
  stateTimer: number;
  guardHeld: boolean;
  // Status effects
  activeStatus: StatusEffectType | null;
  statusTimer: number;
  statusTickTimer: number;
  // Timed character grab, species-weighted struggle and directional throw
  grabTarget: FighterEntity | null;
  /** Anatomical surface selected when the current character grab begins. */
  grabTargetPart: ImpactAnatomicalPart | null;
  grabContactPoint: THREE.Vector3;
  grabContactNormal: THREE.Vector3;
  /** Contact point expressed in victim bodyGroup-local space; follows its live recoil/squash pose. */
  grabTargetContactLocal: THREE.Vector3;
  grabContactSide: -1 | 1;
  grabHoldTimer: number;
  grabThrowDirX: number;
  grabThrowDirZ: number;
  grabUpHeld: boolean;
  grabDownHeld: boolean;
  /** Attacker grip reserve (0..100) and victim escape progress (0..120). */
  grabGripStrength: number;
  grappleEscapeProgress: number;
  grabBraceHeld: boolean;
  activeRagdoll: ActiveRagdollState;
  activeRagdollPose: ActiveRagdollPose;
  activeRagdollJoltTimer: number;
  launchTumble: LaunchTumble;
  /** What its model was last asked to show; the end of the match starts from it. */
  animationFrame: PyroclastRuntimeFrame | null;
  // Combo & directional/aerial/heavy attack state
  comboStep: number;
  comboResetTimer: number;
  comboCount: number;
  comboDisplayTimer: number;
  bufferedAttack: boolean;
  bufferedUp: boolean;
  bufferedDown: boolean;
  bufferedLateral: boolean;
  moveHeldTime: number;
  heavyChargeTimer: number;
  meteorActive: boolean;
  /** A meteor thrown by a player, who may still turn it into a dive by holding the button. */
  diveReady: boolean;
  /** Rivals this downward blow has already hit: the blow, the fall and the crash hurt each one only once. */
  diveHits: Set<FighterEntity>;
  verticalHeldTime: number;
  /** The jump with a held rival, once per grab. */
  grabLifted: boolean;
  attackAnimTimer: number;
  /** Damage waiting for the blow to reach the rival; lost if the attacker is interrupted. */
  pendingStrike: { timer: number; land: () => void } | null;
  /** Overloaded rival flying towards this fighter's hands. */
  magnetTarget: FighterEntity | null;
  /** Rivals that Kraken's tentacles are hauling in. */
  hauledTargets: FighterEntity[];
  /** Changes with every attack, so repeating one restarts its clip. */
  attackSequence: number;
  attackClip: string | null;
  strikeDelay: number;
  attackAnimDuration: number;
  // Short-lived pulse set at the exact frame a hit connects.
  contactAccentTimer: number;
  contactAccentStrength: number;
  attackPose: AttackPose;
  currentMoveLabel: string;
  attackCooldown: number;
  specialCooldown: number;
  grabCooldown: number;
  heavyCooldown: number;
  wallSlamCooldown: number;
  hitFlashTimer: number;
  // Expressive hit-reaction spring & squash/stretch
  recoilX: number;
  recoilZ: number;
  recoilVelX: number;
  recoilVelZ: number;
  impactZone: ImpactZone;
  impactPart: ImpactAnatomicalPart;
  impactPartIndex: number;
  impactSide: -1 | 1;
  impactReactTimer: number;
  impactReactDuration: number;
  impactReactStrength: number;
  // Reversible mesh-level surface deformation; does not affect rig hurt-volume pivots.
  impactDeformTargets: ImpactDeformTarget[];
  impactDeformTimer: number;
  impactDeformDuration: number;
  impactDeformStrength: number;
  landingRecoveryTimer: number;
  impactDebugRig: ImpactDebugRig;
  impactDebugTimer: number;
  impactDebugPoint: THREE.Vector3;
  impactDebugNormal: THREE.Vector3;
  impactDebugZone: ImpactZone;
  impactDebugPart: ImpactAnatomicalPart;
  squashX: number;
  squashY: number;
  squashZ: number;
  walkPhase: number;
  tumbleAngle: number;
  stocks: number;
  kos: number;
  lastAttacker: FighterEntity | null;
  lastHitLabel: string;
  aiTimer: number;
  aiShieldTimer: number;
  aiStrafeSign: number;
  /** Waiting for an opening instead of pressing, and seconds until it thinks again. */
  aiWaiting: boolean;
  aiStanceTimer: number;
  /** Last rival attack it decided whether to block. */
  aiSeenAttack: number;
  // Fury meter & cinematic Ultimate
  furyMeter: number;
  /** Seconds the fury button has been down, until it becomes a beam or, let go sooner, the ultimate. */
  furyHold: number;
  beam: FuryBeam | null;
  /** CPU: the rival beam it has already reacted to, and what it will do about it. */
  aiSeenBeam: FuryBeam | null;
  aiBeamPlan: 'clash' | 'deflect' | 'dodge' | 'none';
  /** Seconds it still saves a full meter for a beam; null until it fills. */
  aiBeamWait: number | null;
  // Rubble pickup & directional throw
  carryingRubble: boolean;
  rubbleMesh: THREE.Mesh;
  stunStarsGroup: THREE.Group;
  /** Rubble remains attached through the authored wind-up and detaches only at the release frame. */
  rubbleThrowPending: boolean;
  rubbleThrowUpHeld: boolean;
  rubbleThrowDirection: THREE.Vector3;
  rubbleThrowInheritedVelocity: THREE.Vector3;
  // Real ledge hanging
  ledgeHangTimer: number;
  ledgeCooldown: number;
  ledgeNormalX: number;
  ledgeNormalZ: number;
  // Arcade boss / skin / shield buff
  isBoss: boolean;
  skinId: string;
  shieldBuffTimer: number;
  // Clash & Taunt
  meleeActiveTimer: number;
  meleePower: number;
  tauntTimer: number;
  tauntCooldown: number;
  reflectShieldTimer: number;
  // Stagger / Finisher / Detailed Combo / Advantage / Ink Blind
  staggerMeter: number;
  comboDamage: number;
  advantageLabel: string | null;
  advantageTimer: number;
  inkBlindTimer: number;
  /** Cold hits taken (Frost Yeti); at FROST_LAYERS the fighter is frozen solid. */
  frostLayers: number;
  frostTimer: number;
  frozenTimer: number;
  frostImmuneTimer: number;
  frostShown: number;
  frostShell: THREE.Group;
  /** Cyber-Drake: glides while jump is held and fuel (seconds) lasts; aerial blows stack overdrive. */
  jumpHeld: boolean;
  gliding: boolean;
  glideFuel: number;
  trailDebt: number;
  overdrive: number;
  overdriveTimer: number;
  /** Pyroclast: heat (0 to HEAT_MAX), seconds until it fades, and what is left of being red hot or of cooling down. */
  heat: number;
  heatGraceTimer: number;
  moltenTimer: number;
  coolingTimer: number;
  /** Bramble Titan: seconds standing still, up to ROOT_TIME (rooted). */
  rootTimer: number;
  /** Held by its roots: cannot walk, jump or dodge. */
  snareTimer: number;
  snareImmuneTimer: number;
  rootShown: number;
  snareShown: number;
  rootShell: THREE.Group;
}

/** Roots that run along the ground from `origin`; each rival is hit when the front passes under it. */
interface RootWaveEntity {
  owner: FighterEntity;
  origin: THREE.Vector3;
  dirX: number;
  dirZ: number;
  reach: number;
  front: number;
  nextSpike: number;
  kbBoost: number;
  hit: Set<FighterEntity>;
}

interface RootSpikeEntity {
  mesh: THREE.Mesh;
  life: number;
  size: number;
}

interface TrailArcEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
  spinSpeed: number;
}

interface PowerUpEntity {
  group: THREE.Group;
  pos: THREE.Vector3;
  kind: PowerUpType;
  life: number;
}

const ARENA_EVENTS: Record<ArenaEventKind, {
  label: string;
  duration: number;
  /** Blows, and the side of the square they fall in. */
  targets?: number;
  spread?: number;
  banner: string;
  color: string;
}> = {
  airstrike: { label: 'Bombardeo Aéreo', duration: 3.4, targets: 3, spread: 32, banner: '¡ALERTA: BOMBARDEO AÉREO!', color: '#f87171' },
  wave: { label: 'Ola Gigante', duration: 5.5, banner: '¡ALERTA: OLA GIGANTE!', color: '#38bdf8' },
  earthquake: { label: 'Terremoto Alpino', duration: 3.0, banner: '¡TERREMOTO! SALTA', color: '#fbbf24' },
  tornado: { label: 'Tornado Rural', duration: 6.5, banner: '¡TORNADO EN LA GRANJA!', color: '#e7e5e4' },
  volcano_eruption: { label: 'Erupción de Magma', duration: 3.6, targets: 4, spread: 34, banner: '¡ALERTA: ERUPCIÓN DE MAGMA!', color: '#fb923c' },
  harbor_storm: { label: 'Descarga Portuaria', duration: 3.2, targets: 3, spread: 30, banner: '¡ALERTA: DESCARGA ELÉCTRICA!', color: '#38bdf8' },
};

interface ActiveArenaEvent {
  kind: ArenaEventKind;
  label: string;
  timer: number;
  duration: number;
  triggered: boolean;
  visual: EventVisual;
  targets: Array<{ x: number; z: number }>;
  waveZ: number;
  tornadoPos: THREE.Vector3;
  tornadoDir: THREE.Vector3;
}

interface HazardEntity {
  group: THREE.Group;
  pos: THREE.Vector3;
  health: number;
  blastRadius: number;
  blastDamage: number;
  alive: boolean;
}

interface ProjectileEntity {
  mesh: THREE.Object3D;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  gravityScale: number;
  damage: number;
  knockback: number;
  shieldMult: number;
  radius: number;
  shooter: FighterEntity;
  speciesId: KaijuSpecies['speciesId'];
  deflectCount: number;
  life: number;
  isRubble?: boolean;
  trailColor: THREE.Color;
  /** Trail puffs owed since the last one. */
  trailDebt: number;
  halo: InstancedEffectItem;
}

interface StatusZoneEntity {
  /** Its colour carries age, seed and spread; see createPuddleMaterial. */
  puddle: InstancedEffectItem;
  /** Room towards -x, +x, -z and +z before its platform ends, in radii. */
  reach: THREE.Vector4;
  pos: THREE.Vector3;
  radius: number;
  owner: FighterEntity;
  kind: PuddleKind;
  life: number;
  maxLife: number;
  damageTickTimer: number;
}

interface FloatingDamageEntity {
  id: number;
  text: string;
  color: string;
  worldPos: THREE.Vector3;
  life: number;
  maxLife: number;
}

/** Bright dot, piece of debris, piece of ice, soft light and dark droplet. */
type ParticleKind = 'spark' | 'shard' | 'ice' | 'glow' | 'drop';

interface ParticleEntity {
  mesh: THREE.Object3D;
  color: THREE.Color;
  kind: ParticleKind;
  /** Which debris model draws it. */
  variant: number;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravityScale: number;
  scaleStart: number;
  scaleEnd: number;
}

interface ShockRingEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

interface SmokeSpriteEntity {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scaleStart: number;
  scaleEnd: number;
  baseOpacity: number;
}

interface HeatHazeEntity {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  life: number;
  maxLife: number;
  baseIntensity: number;
}

interface GroundDecalEntity {
  mesh: THREE.Mesh;
}

interface AfterimageEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface DebrisChunkEntity {
  /** Which debris model draws it. */
  variant: number;
  mesh: THREE.Object3D;
  color: THREE.Color;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  settled: boolean;
}

interface OrbitalBeamEntity {
  group: THREE.Group;
  beamMesh: THREE.Mesh;
  target: FighterEntity;
  caster: FighterEntity;
  x: number;
  z: number;
  timer: number;
  fired: boolean;
}

interface DifficultyConfig {
  aiDelayMin: number;
  aiDelaySpan: number;
  speedMult: number;
  parryChance: number;
  attackChance: number;
  heavyChance: number;
  specialChance: number;
  grabChance: number;
  smartRecovery: boolean;
}

const CPU_DIFFICULTIES: Record<CpuDifficulty, DifficultyConfig> = {
  easy: {
    aiDelayMin: 0.72,
    aiDelaySpan: 0.52,
    speedMult: 0.65,
    parryChance: 0.04,
    attackChance: 0.36,
    heavyChance: 0.06,
    specialChance: 0.16,
    grabChance: 0.05,
    smartRecovery: false,
  },
  normal: {
    aiDelayMin: 0.36,
    aiDelaySpan: 0.4,
    speedMult: 0.86,
    parryChance: 0.16,
    attackChance: 0.52,
    heavyChance: 0.14,
    specialChance: 0.24,
    grabChance: 0.12,
    smartRecovery: true,
  },
  hard: {
    aiDelayMin: 0.2,
    aiDelaySpan: 0.24,
    speedMult: 0.98,
    parryChance: 0.32,
    attackChance: 0.64,
    heavyChance: 0.2,
    specialChance: 0.3,
    grabChance: 0.18,
    smartRecovery: true,
  },
  nightmare: {
    aiDelayMin: 0.12,
    aiDelaySpan: 0.14,
    speedMult: 1.06,
    parryChance: 0.48,
    attackChance: 0.76,
    heavyChance: 0.26,
    specialChance: 0.36,
    grabChance: 0.24,
    smartRecovery: true,
  },
};

/** Neutral, because mutations only ever help player 1. */
const NO_MUTATION = { mutationId: 'none', title: '', description: '', effectType: 'NONE', magnitude: 1 } as unknown as KaijuMutation;

export interface OnlineMatchConfig {
  /** Also tells the packets of this match from late ones of the previous match. */
  matchId: number;
  localSlot: 0 | 1;
  delay: number;
  species: [KaijuSpecies['speciesId'], KaijuSpecies['speciesId']];
  arenaId: ArenaId;
  rules: MatchRules;
}

export interface OnlineLink {
  send: (packet: Int32Array) => void;
  pingMs: () => number;
  /** Models are in memory; the fight waits for beginOnlineMatch. */
  onLoaded: () => void;
  onLoadFailed: () => void;
}

export class KaijuArenaEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private onProgressChanged?: (progress: PlayerProgress) => void;
  private sound = new SoundEngine();
  private inputManager: UnifiedInputManager;
  private detachInput: (() => void) | null = null;
  private readonly joltPrototype = new JoltPrototypeBridge();
  private joltInitStarted = false;

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private hudFraction = 0;
  private hudTopFraction = 0;
  private reflectCam!: THREE.PerspectiveCamera;
  private waterReflectTarget!: THREE.WebGLRenderTarget;
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private studioEnvMap: THREE.Texture | null = null;
  private arenaEnvironment: ArenaEnvironment | null = null;
  private glow: Glow | null = null;
  private cubeRenderTarget!: THREE.WebGLCubeRenderTarget;
  private cubeCamera!: THREE.CubeCamera;
  private reflectionFace = -1;
  private platformTime = 0;
  private envRefreshTimer = 0;

  private frameId = 0;
  private touchGuardTimeout: number | null = null;
  private lastTimestamp = 0;
  private elapsedClock = 0;
  private disposed = false;

  private phase: GamePhase = 'select';
  /** Randomness that changes the fight, as opposed to its looks. Seeded online so both sides agree. */
  private simRandom: () => number = Math.random;
  private online: { lock: Lockstep; link: OnlineLink; loading: boolean; started: boolean; restoreMath: () => void } | null = null;
  private gameMode: GameMode = 'versus';
  private cpuDifficulty: CpuDifficulty = 'normal';
  private practiceBehavior: PracticeDummyBehavior = 'idle';
  private p1Source: PlayerInputSource = { kind: 'keyboard_p1' };
  private p2Source: PlayerInputSource = { kind: 'keyboard_p2' };
  private detectedGamepads: DetectedGamepad[] = [];

  private matchTime = 0;
  private winner: 'player' | 'enemy' | null = null;
  private matchSummary: MatchSummary | null = null;
  private playerDamageDealt = 0;
  private enemyDamageDealt = 0;
  private buildingsDemolishedThisMatch = 0;
  private bestComboThisMatch = 0;
  private progress: PlayerProgress;

  private selectedArenaId: ArenaId = ARENAS[0].id;
  private selectedArena: ArenaDefinition = ARENAS[0];
  private selectedPlayerId: KaijuSpecies['speciesId'] = 'pyroclast';
  private selectedEnemyId: KaijuSpecies['speciesId'] = 'mecha_kong';
  private selectedPlayerSkinId = 'pyroclast_default';
  private selectedEnemySkinId = 'mecha_kong_default';
  private selectedMutation: KaijuMutation = MUTATIONS[0];
  private matchRules: MatchRules = { ...DEFAULT_MATCH_RULES };
  private selectedChallengeId = CHALLENGES[0].id;
  private suddenDeathActive = false;
  private suddenDeathTimer = 0;
  private suddenDeathBombTimer = 6.0;
  private victoryOrbitAngle = 0.0;
  private arcadeStage = 1;
  private arcadeRunTime = 0;
  private arcadeCompleted = false;
  private survivalWave = 1;
  private survivalCarryStocks = 2;
  private survivalCarryDamage = 0;
  private tournamentState: TournamentState | null = null;
  private timeOfDay: TimeOfDay = 'day';
  private baseSunIntensity = 2.0;
  private baseHemiIntensity = 0.85;
  private introTimer = 0;
  private introLastStep = 4;
  private clashSlowMoActive = false;
  private clashSlowMoTimer = 0;
  private clashCooldown = 0;
  private clashMidPos = new THREE.Vector3();
  private trailArcs: TrailArcEntity[] = [];

  private powerUps: PowerUpEntity[] = [];
  private powerUpSpawnTimer = 10.0;
  private activeEvent: ActiveArenaEvent | null = null;
  private eventCooldownTimer = 12.5;

  private killCamActive = false;
  private killCamElapsedReal = 0;
  private killCamImpactPos = new THREE.Vector3();
  private killCamVariant: 'impact' | 'final' = 'impact';
  private killCamCooldown = 0;
  private adaptiveQualityLevel: 0 | 1 | 2 = 2;
  private secondaryMotionQualityScale = 1;
  private frameTimeAverage = 16.7;
  private slowFrameDuration = 0;
  private qualityRestoreDelay = 8;
  private stableFrameDuration = 0;
  private adaptiveQualityLabelTimer = 0;
  private visualBudgetTimer = 0;
  private ultimateActive = false;
  private ultimateTimer = 0;
  private ultimateTriggered = false;
  private ultimateCaster: FighterEntity | null = null;
  private beamClash: { first: FighterEntity; second: FighterEntity; timer: number; front: number } | null = null;
  private beamVisuals!: BeamVisuals;
  private koSlowMoActive = false;
  private koSlowMoTimer = 0;
  private koSlowMoPos = new THREE.Vector3();
  private finisherSlowMoActive = false;
  private finisherSlowMoTimer = 0;
  private finisherFocusPos = new THREE.Vector3();
  private finishersThisMatch = 0;
  private reactionsThisMatch = 0;
  private winnerTeam: 0 | 1 | null = null;
  private winnerFighterId: string | null = null;
  private lightningTimer = 8.0;
  private hitstopTimer = 0;
  private timeScale = 1.0;
  private screenShake = 0;
  private orbitAngle = 0.25;
  private previewSpinEnabled = true;
  private previewYawOffset = 0;
  private previewAngularVel = 0;
  private previewZoom = 1.0;
  private inactivityTimer = 0;
  private autoPausedIdle = false;
  private lobbyScreen: 'menu' | 'fighters' | 'arena' = 'menu';
  private weatherPoints: THREE.Points | null = null;
  private weatherVel: Float32Array | null = null;
  private weatherMode: 'ash' | 'spray' | 'snow' | 'pollen' | 'embers' | 'rain' = 'ash';
  private readonly weatherSpread = 78;
  private readonly weatherHeight = 32;
  private sharedStunStarGeo = new THREE.OctahedronGeometry(0.32, 0);
  private impactFlashSeq = 0;
  private impactFlashColor = '#ffffff';
  private afterimageCooldownP1 = 0;
  private afterimageCooldownP2 = 0;

  private biome: BuiltBiome | null = null;
  private skyTex: THREE.CanvasTexture | null = null;
  private readonly sky = new Sky();
  private player!: FighterEntity;
  private enemy!: FighterEntity;
  private extraFighters: FighterEntity[] = [];
  private hazards: HazardEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private statusZones: StatusZoneEntity[] = [];
  private rootWaves: RootWaveEntity[] = [];
  private rootSpikes: RootSpikeEntity[] = [];
  private floatingDamages: FloatingDamageEntity[] = [];
  private nextDamageId = 1;
  private particles: ParticleEntity[] = [];
  private shockRings: ShockRingEntity[] = [];
  private smokeSprites: SmokeSpriteEntity[] = [];
  private heatHazeMeshes: HeatHazeEntity[] = [];
  private groundDecals: GroundDecalEntity[] = [];
  private afterimages: AfterimageEntity[] = [];
  private debrisChunks: DebrisChunkEntity[] = [];
  private sparkInstances!: InstancedEffect;
  private shardInstances: InstancedEffect[] = [];
  private chunkInstances: InstancedEffect[] = [];
  private iceInstances!: InstancedEffect;
  private glowInstances!: InstancedEffect;
  private dropInstances!: InstancedEffect;
  private puddleInstances!: Record<PuddleKind, InstancedEffect>;
  private effectModels: EffectModels | null = null;
  private boulderScale = 1.05;
  /** One hidden shot per species; keeps their shaders compiled between shots. */
  private effectSamples: THREE.Group | null = null;
  private orbitalBeams: OrbitalBeamEntity[] = [];

  private hazardTex!: THREE.CanvasTexture;
  private contactShadowTex!: THREE.CanvasTexture;
  private smokeTex!: THREE.CanvasTexture;
  private glowTex!: THREE.CanvasTexture;
  private crackTex!: THREE.Texture;
  private scorchTex!: THREE.CanvasTexture;
  private sharedDebrisGeo!: THREE.BoxGeometry;
  private sharedSparkGeo!: THREE.SphereGeometry;
  private sharedRingGeo!: THREE.RingGeometry;
  private sharedBoulderGeo!: THREE.BufferGeometry;
  private sharedHazeGeo!: THREE.PlaneGeometry;
  private sharedDecalGeo!: THREE.PlaneGeometry;
  private sharedAfterimageGeo!: THREE.CapsuleGeometry;
  private sharedChunkGeo!: THREE.DodecahedronGeometry;

  private eventBanner: { text: string; color: string; seq: number } | null = null;
  private bannerTimer = 0;
  private bannerSeq = 0;
  private snapshotTimer = 0;
  private webglError: string | null = null;
  private impactDebugEnabled = false;
  private impactDebugHud: HTMLDivElement | null = null;
  private perfHud: HTMLDivElement | null = null;
  private perfFrames: number[] = [];
  private impactDebugLastLabel = 'Sin impactos registrados';

  constructor(
    container: HTMLElement,
    onSnapshot: (snap: GameSnapshot) => void,
    onProgressChanged?: (progress: PlayerProgress) => void
  ) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.onProgressChanged = onProgressChanged;
    this.progress = loadProgress();
    const savedSettings = loadSettings();
    this.matchRules = { ...savedSettings.rules };
    this.sound.setAudioSettings(savedSettings.audio);

    this.inputManager = new UnifiedInputManager(
      () => {
        if (this.phase === 'playing' || this.phase === 'paused') {
          this.togglePause();
        }
      },
      (pads) => {
        this.detectedGamepads = pads;
        this.autoAssignDisconnectedPads();
        this.emitSnapshot();
      }
    );
    this.inputManager.setKeyBindings(savedSettings.keys);

    this.initScene();
    if (!this.renderer) {
      throw new Error(this.webglError ?? 'No se pudo inicializar WebGL.');
    }
    this.loadArena(this.selectedArenaId);
    this.spawnFighters();
    this.refreshDynamicReflections();
    this.bindEvents();
    this.inputManager.pollGamepadsMeta();
    this.emitSnapshot();
    this.onProgressChanged?.(this.progress);

    this.lastTimestamp = performance.now();
    this.tick(this.lastTimestamp);
  }

  private isJoltPrototypeExplicitlyEnabled(): boolean {
    // The interactive Jolt solver is disabled for normal play and production
    // builds until real-browser profiling confirms stable grip/throw behavior.
    // The old ?joltPhysics=1 flag is intentionally no longer accepted, so a
    // saved test URL cannot accidentally re-enable the freezing prototype.
    return import.meta.env.DEV && import.meta.env.VITE_ENABLE_JOLT_LAB === 'true' &&
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('joltPhysics') === 'lab';
  }

  private isJoltTestPairSelected(): boolean {
    if (!this.isJoltPrototypeExplicitlyEnabled() || this.isMultiFighterMode()) return false;
    const eligible = new Set([
      'pyroclast',
      'mecha_kong',
      'frost_yeti',
      'bramble_titan',
      'cyber_drake',
      'abyss_kraken',
    ]);
    return eligible.has(this.selectedPlayerId) && eligible.has(this.selectedEnemyId);
  }

  private refreshJoltPrototypeForSelection(): void {
    const pairMatches = this.isJoltTestPairSelected();
    this.joltPrototype.setTestPairEnabled(pairMatches);
    if (!pairMatches || this.joltInitStarted) return;
    this.joltInitStarted = true;
    void this.joltPrototype.initialize().then(() => {
      if (!this.disposed) this.joltPrototype.setTestPairEnabled(this.isJoltTestPairSelected());
    }).catch((error: unknown) => {
      // Jolt is an optional prototype layer. Existing combat keeps working if
      // the WASM bundle is unavailable or fails to initialize.
      console.warn('[Kaiju Brawler] Jolt no está disponible; se mantiene el agarre clásico.', error);
    });
  }

  private syncJoltPoseToFighter(fighter: FighterEntity, pose: JoltBodyPose): void {
    fighter.pos.set(pose.position.x, pose.position.y - 1.42, pose.position.z);
    fighter.vel.copy(pose.velocity);
    _joltEuler.setFromQuaternion(pose.quaternion, 'YXZ');
    fighter.yaw = _joltEuler.y;
    fighter.rig.root.position.copy(fighter.pos);
    fighter.rig.root.rotation.y = fighter.yaw;
    fighter.rig.bodyGroup.rotation.x = THREE.MathUtils.clamp(_joltEuler.x, -0.85, 0.85);
    fighter.rig.bodyGroup.rotation.z = THREE.MathUtils.clamp(_joltEuler.z, -0.85, 0.85);
    fighter.tumbleAngle += pose.angularVelocity.z * 0.012;
  }

  private getJoltHandPose(
    fighter: FighterEntity,
    positionOut: THREE.Vector3,
    quaternionOut: THREE.Quaternion,
  ): void {
    fighter.rig.root.updateMatrixWorld(true);
    // Pyroclast's visible production model is a separate skinned GLB. Read
    // Hand.R for reach/contact tests; the carried boulder itself uses the
    // centered Chest socket, not the laterally displaced wrist origin.
    if ((fighter.pyroclastRuntime ?? fighter.productionRuntime)?.getRightHandWorldPose(positionOut, quaternionOut)) return;
    resolveHandGrip(fighter.rig.rightArm, fighter.species.speciesId, positionOut);
    fighter.rig.rightArm.getWorldQuaternion(quaternionOut);
  }

  /** The contact point is slightly ahead of the wrist origin, at the palm surface. */
  private getCharacterGripHandPose(
    fighter: FighterEntity,
    positionOut: THREE.Vector3,
    quaternionOut: THREE.Quaternion,
  ): void {
    this.getJoltHandPose(fighter, positionOut, quaternionOut);
    if (fighter.grabTarget && fighter.species.speciesId !== 'bramble_titan') {
      (fighter.pyroclastRuntime ?? fighter.productionRuntime)?.getTwoHandWorldPosition(positionOut);
    }
    _characterGripOffsetWorld.copy(_characterGripPalmOffset).applyQuaternion(quaternionOut);
    positionOut.add(_characterGripOffsetWorld);
  }

  private syncFighterInvulnerability(fighter: FighterEntity): void {
    fighter.isInvulnerable =
      fighter.respawnInvulnTimer > 0 ||
      fighter.tempInvulnTimer > 0 ||
      (this.ultimateActive && this.ultimateCaster === fighter);
  }

  private cancelRespawnInvuln(fighter: FighterEntity): void {
    if (fighter.respawnInvulnTimer <= 0) return;
    fighter.respawnInvulnTimer = 0;
    this.syncFighterInvulnerability(fighter);
  }

  /** Reapply the classic surface tether AFTER the current visible animation pose. */
  private syncClassicCharacterGrip(fighter: FighterEntity): void {
    const victim = fighter.grabTarget;
    if (!victim || this.joltPrototype.hasCharacterGrab(fighter.id)) return;
    fighter.rig.root.updateMatrixWorld(true);
    this.getCharacterGripHandPose(fighter, _joltWorldPosition, _joltWorldQuaternion);
    const victimYaw = fighter.yaw + Math.PI;
    victim.rig.bodyGroup.updateMatrix();
    _vecD.copy(fighter.grabTargetContactLocal)
      .applyMatrix4(victim.rig.bodyGroup.matrix)
      .multiply(victim.rig.root.scale)
      .applyAxisAngle(_upAxis, victimYaw);
    // Reel the rival in during the reach instead of teleporting them to the hands.
    const reel = Math.min(1, (GRAB_HOLD_DURATION - fighter.grabHoldTimer) / 0.2);
    victim.pos.lerp(_vecC.copy(_joltWorldPosition).sub(_vecD), reel);

    const dx = victim.pos.x - fighter.pos.x;
    const dz = victim.pos.z - fighter.pos.z;
    const horizDist = Math.hypot(dx, dz);
    const maxTetherDist = 3.8;
    if (horizDist > maxTetherDist) {
      const scale = maxTetherDist / horizDist;
      victim.pos.x = fighter.pos.x + dx * scale;
      victim.pos.z = fighter.pos.z + dz * scale;
    }

    const victimOnPlateau =
      Math.abs(victim.pos.x) <= ARENA_HALF_W + 0.55 && Math.abs(victim.pos.z) <= ARENA_HALF_D + 0.55;
    const victimPlatform = findPlatformSupport(this.biome?.platforms ?? [], victim.pos);
    const floorY = victimPlatform ? victimPlatform.y : victimOnPlateau ? Math.max(0, victim.supportY) : -0.8;
    if (victim.pos.y < floorY) {
      victim.pos.y = floorY;
    }

    victim.yaw = victimYaw;
    victim.rig.root.position.copy(victim.pos);
    victim.rig.root.rotation.y = victimYaw;
    victim.rig.root.updateMatrixWorld(true);
    victim.vel.set(0, 0, 0);
  }

  private updateClassicRubbleCarryVisual(fighter: FighterEntity): void {
    if (!fighter.carryingRubble) return;

    // Production Pyroclast: hold the boulder from the animated chest frame,
    // centered across the torso. The right palm rests against the boulder's
    // near-right surface; using Hand.R itself put the whole prop outside the
    // character silhouette because the wrist is laterally offset by the rig.
    const carryBone = (fighter.pyroclastRuntime ?? fighter.productionRuntime)?.getRubbleCarryAnchorBone();
    if (carryBone) {
      if (fighter.rubbleMesh.parent !== carryBone) {
        carryBone.add(fighter.rubbleMesh);
        fighter.rubbleMesh.position.set(0.18, -0.72, 0.68);
        fighter.rubbleMesh.quaternion.identity();
      }
      return;
    }

    // Legacy/procedural Kaijus do not have a production hand skeleton yet.
    // Keep their established overhead carry style, but lock X to the body
    // centerline instead of deriving it from the right-shoulder pivot.
    if (fighter.rubbleMesh.parent !== fighter.rig.bodyGroup) {
      fighter.rig.bodyGroup.add(fighter.rubbleMesh);
    }
    fighter.rubbleMesh.position.set(0, 3.35, 0.65);
    fighter.rubbleMesh.quaternion.identity();
  }

  private stepJoltInteractions(deltaTime: number): void {
    if (deltaTime <= 0) return;
    const living = this.getLivingFighters();

    // Maintain the species-specific carry socket before optional Jolt work:
    // Chest-centered for remodeled Pyroclast and centered overhead for legacy rigs.
    for (const fighter of living) this.updateClassicRubbleCarryVisual(fighter);

    if (!this.joltPrototype.isReady || !this.joltPrototype.hasActiveInteractions) return;

    // Kinematic anchors follow the right palm/claw after the current animation
    // pose has been applied. Jolt simulates the held body's weight between steps.
    for (const fighter of living) {
      if (fighter.grabTarget && this.joltPrototype.hasCharacterGrab(fighter.id)) {
        this.getJoltHandPose(fighter, _joltWorldPosition, _joltWorldQuaternion);
        this.joltPrototype.updateCharacterGrabAnchor(
          fighter.id, _joltWorldPosition, fighter.yaw, deltaTime, _joltWorldQuaternion,
        );
      }
      if (!fighter.carryingRubble || !this.joltPrototype.hasHeldObject(fighter.id)) continue;
      this.getJoltHandPose(fighter, _joltWorldPosition, _joltWorldQuaternion);
      this.joltPrototype.updateHeldObjectAnchor(
        fighter.id, _joltWorldPosition, fighter.yaw, deltaTime, _joltWorldQuaternion,
      );
    }

    for (const fighter of living) {
      if (this.joltPrototype.hasActiveRagdoll(fighter.id)) {
        this.joltPrototype.stabilizeActiveRagdoll(fighter.id, fighter.yaw, 0.18 + fighter.activeRagdoll.balance / 100 * 0.72);
      }
    }
    this.joltPrototype.step(deltaTime);

    for (const fighter of living) {
      if (this.joltPrototype.hasActiveRagdoll(fighter.id)) {
        fighter.activeRagdollJoltTimer = Math.max(0, fighter.activeRagdollJoltTimer - deltaTime);
        const ragdollPose = this.joltPrototype.readActiveRagdollPose(fighter.id);
        if (ragdollPose) {
          const previousY = fighter.pos.y;
          this.syncJoltPoseToFighter(fighter, ragdollPose);
          const platform = findPlatformHit(this.biome?.platforms ?? [], fighter.pos, previousY);
          if (platform) {
            // Jolt only knows the flat floor, so the classic physics finishes the fall here.
            this.joltPrototype.releaseActiveRagdoll(fighter.id);
            if (previousY >= platform.y - STEP_UP) fighter.pos.y = platform.y;
            continue;
          }
          fighter.activeRagdollPose = stepActiveRagdoll(fighter.activeRagdoll, {
            dt: deltaTime,
            grounded: fighter.pos.y <= 0.08,
            horizontalSpeed: Math.hypot(ragdollPose.velocity.x, ragdollPose.velocity.z),
            weight: fighter.weight,
            speciesId: fighter.species.speciesId,
          });
          if (fighter.activeRagdollPose.enteredDowned || fighter.activeRagdollPose.mode === 'downed') {
            fighter.combatState = CombatState.KNOCKED_DOWN;
            fighter.stateTimer = 0;
            fighter.vel.set(0, 0, 0);
            fighter.isOnFloor = true;
            fighter.currentMoveLabel = 'Derribado';
          } else if (fighter.activeRagdollPose.mode === 'recovering') {
            fighter.combatState = CombatState.GETTING_UP;
            fighter.currentMoveLabel = 'Recuperándose';
          } else if (fighter.activeRagdollPose.exitedDowned) {
            fighter.combatState = CombatState.NORMAL;
            fighter.currentMoveLabel = 'De pie';
            fighter.landingRecoveryTimer = Math.max(fighter.landingRecoveryTimer, 0.22);
          }
        }
        if (fighter.activeRagdollJoltTimer <= 0 || fighter.activeRagdoll.mode === 'downed' || fighter.activeRagdoll.mode === 'recovering') {
          const released = this.joltPrototype.releaseActiveRagdoll(fighter.id);
          if (released) this.syncJoltPoseToFighter(fighter, released);
        }
      }
      const grabbedPose = this.joltPrototype.readGrabbedCharacterPose(fighter.id);
      if (grabbedPose) this.syncJoltPoseToFighter(fighter, grabbedPose);

      const heldPose = fighter.carryingRubble
        ? this.joltPrototype.readHeldObjectPose(fighter.id)
        : null;
      if (!heldPose) {
        // A runtime error can disable Jolt during the previous read. Restore the
        // classic carry pose immediately rather than leaving the object stranded.
        this.updateClassicRubbleCarryVisual(fighter);
        continue;
      }
      fighter.rig.root.updateMatrixWorld(true);
      fighter.rig.bodyGroup.updateWorldMatrix(true, false);
      _joltLocalPosition.copy(heldPose.position);
      fighter.rig.bodyGroup.worldToLocal(_joltLocalPosition);
      fighter.rubbleMesh.position.copy(_joltLocalPosition);
      fighter.rig.bodyGroup.getWorldQuaternion(_joltWorldQuaternion);
      _joltLocalQuaternion.copy(_joltWorldQuaternion).invert().multiply(heldPose.quaternion);
      fighter.rubbleMesh.quaternion.copy(_joltLocalQuaternion);
    }
  }

  private autoAssignDisconnectedPads(): void {
    if (this.p1Source.kind === 'gamepad') {
      const stillThere = this.detectedGamepads.find((p) => p.index === (this.p1Source as { index: number }).index);
      if (!stillThere) this.p1Source = { kind: 'keyboard_p1' };
    }
    if (this.p2Source.kind === 'gamepad') {
      const stillThere = this.detectedGamepads.find((p) => p.index === (this.p2Source as { index: number }).index);
      if (!stillThere) this.p2Source = { kind: 'keyboard_p2' };
    }
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareWebGL();
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL no está disponible en este navegador.';
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // tick() asks for one update per frame, shared by the water reflection and the final image.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.info.autoReset = false;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.studioEnvMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.studioEnvMap;
    pmrem.dispose();

    this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(this.isSoftwareGl ? 128 : 256, {
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.cubeCamera = new THREE.CubeCamera(1.0, 320, this.cubeRenderTarget);
    this.cubeCamera.position.set(0, 7.5, 0);
    this.scene.add(this.cubeCamera);

    this.waterReflectTarget = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.reflectCam = new THREE.PerspectiveCamera(48, width / height, 0.1, 420);

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 420);
    this.camera.layers.enable(EFFECTS_LAYER);
    this.camera.position.set(0, 18, 34);
    this.camera.lookAt(0, 2, 0);
    _camCurrentLook.set(0, 2, 0);

    this.hemiLight = new THREE.HemisphereLight(0x9bc4ec, 0x3b3530, 0.92);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffcf9e, 2.35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.left = -38;
    this.sunLight.shadow.camera.right = 38;
    this.sunLight.shadow.camera.top = 38;
    this.sunLight.shadow.camera.bottom = -38;
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 120;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0x70b8ff, 0.95);
    this.rimLight.position.set(-28, 18, -32);
    this.scene.add(this.rimLight);
    this.applyAdaptiveRendererSettings();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.hazardTex = createHazardTexture(maxAniso);
    this.contactShadowTex = createContactShadowTexture();
    this.smokeTex = createSoftSmokeTexture();
    this.glowTex = createSoftGlowTexture();
    this.crackTex = new THREE.TextureLoader().load('/assets/effects/crack.webp');
    this.crackTex.colorSpace = THREE.SRGBColorSpace;
    this.crackTex.anisotropy = maxAniso;
    this.scene.add(this.sky.mesh);
    this.scorchTex = createScorchDecalTexture();
    this.sharedDebrisGeo = new THREE.BoxGeometry(0.65, 0.65, 0.65);
    this.sharedSparkGeo = new THREE.SphereGeometry(0.28, 7, 6);
    this.sharedRingGeo = new THREE.RingGeometry(0.75, 1.0, 28);
    this.sharedBoulderGeo = new THREE.DodecahedronGeometry(0.95, 0);
    this.sharedHazeGeo = new THREE.PlaneGeometry(1.0, 1.0);
    this.sharedDecalGeo = new THREE.PlaneGeometry(1.0, 1.0);
    this.sharedAfterimageGeo = new THREE.CapsuleGeometry(0.72, 1.75, 4, 8);
    this.sharedChunkGeo = new THREE.DodecahedronGeometry(0.36, 0);

    // Unlit and brighter than the source colour, matching the former emissive sparks.
    this.sparkInstances = new InstancedEffect(this.sharedSparkGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6) }), 220);
    // Plain shapes until effects.glb arrives.
    const shardMaterial = new THREE.MeshStandardMaterial({ roughness: 0.92 });
    for (let i = 0; i < 2; i++) this.shardInstances.push(new InstancedEffect(this.sharedDebrisGeo, shardMaterial, 220));
    for (let i = 0; i < 3; i++) {
      const chunks = new InstancedEffect(this.sharedChunkGeo, shardMaterial, 80);
      chunks.mesh.castShadow = !this.isSoftwareGl;
      this.chunkInstances.push(chunks);
    }
    const envMap = this.getActiveEnvMap();
    this.iceInstances = new InstancedEffect(this.sharedDebrisGeo, createIceMaterial(envMap), 120);
    this.glowInstances = new InstancedEffect(this.sharedDecalGeo, createDotMaterial(this.glowTex, true), 240);
    this.dropInstances = new InstancedEffect(this.sharedDecalGeo, createDotMaterial(this.glowTex, false), 220);
    const puddles = (kind: PuddleKind) => {
      const material = createPuddleMaterial(kind);
      material.envMap = envMap;
      return new InstancedEffect(createPuddleGeometry(36), material, 36);
    };
    this.puddleInstances = { lava: puddles('lava'), spores: puddles('spores'), ink: puddles('ink') };
    for (const effect of [...this.shardInstances, ...this.chunkInstances, ...Object.values(this.puddleInstances)]) effect.mesh.receiveShadow = true;
    for (const effect of [this.glowInstances, this.dropInstances, ...Object.values(this.puddleInstances)]) effect.mesh.layers.set(EFFECTS_LAYER);
    this.scene.add(...this.getInstancedEffects().map((effect) => effect.mesh));
    this.beamVisuals = new BeamVisuals(EFFECTS_LAYER);
    this.scene.add(this.beamVisuals.group);
    loadEffectModels().then(
      (models) => {
        if (this.disposed) return;
        this.effectModels = models;
        this.applyEffectModels();
        this.warmUpEffects();
      },
      (error: unknown) => console.warn('Effect models failed to load; keeping the simple shapes.', error)
    );
  }

  private getInstancedEffects(): InstancedEffect[] {
    return [
      ...Object.values(this.puddleInstances), this.sparkInstances, ...this.shardInstances, ...this.chunkInstances,
      this.iceInstances, this.dropInstances, this.glowInstances,
    ];
  }

  /** Puts the arena's rocks or concrete in the flying debris, the carried boulder and the rubble beacons. */
  private applyEffectModels(): void {
    const models = this.effectModels;
    if (!models) return;
    const debris = DEBRIS_BY_ARENA[this.selectedArenaId];
    this.shardInstances.forEach((effect, i) => effect.setModel(getEffectGeometry(models, debris.shards[i]), models.atlas));
    this.chunkInstances.forEach((effect, i) => effect.setModel(getEffectGeometry(models, debris.chunks[i]), models.atlas));
    this.iceInstances.mesh.geometry = getEffectGeometry(models, 'hielo_0');
    this.sharedBoulderGeo = getEffectGeometry(models, debris.boulder);
    this.boulderScale = 1.95;
    for (const f of this.getAllFighters()) {
      if (!f) continue;
      (f.rubbleMesh.material as THREE.Material).dispose();
      f.rubbleMesh.geometry = this.sharedBoulderGeo;
      f.rubbleMesh.material = this.createBoulderMaterial(0.05);
      f.rubbleMesh.scale.setScalar(this.boulderScale);
    }
    for (const { group } of this.hazards) {
      if (group.getObjectByName(models.barrel.name)) continue;
      for (const child of [...group.children] as THREE.Mesh[]) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
        group.remove(child);
      }
      // Its own copy: clearing the arena disposes what the barrels hold.
      const barrel = new THREE.Mesh(models.barrel.geometry.clone(), (models.barrel.material as THREE.Material).clone());
      barrel.name = models.barrel.name;
      barrel.scale.setScalar(2.9);
      barrel.rotation.y = group.position.x + group.position.z;
      barrel.castShadow = barrel.receiveShadow = true;
      group.add(barrel);
    }
    for (const { rubbleBeacon } of this.biome?.structures ?? []) {
      rubbleBeacon.geometry = this.sharedBoulderGeo;
      rubbleBeacon.scale.setScalar(this.boulderScale * 0.8);
      const material = rubbleBeacon.material as THREE.MeshStandardMaterial;
      material.map = models.atlas.map;
      material.normalMap = models.atlas.normalMap;
      material.color.setHex(debris.tint);
      material.emissiveIntensity = 0.22;
      material.needsUpdate = true;
    }
  }

  private createBoulderMaterial(glow: number): THREE.MeshStandardMaterial {
    const atlas = this.effectModels?.atlas;
    return new THREE.MeshStandardMaterial({
      color: atlas ? DEBRIS_BY_ARENA[this.selectedArenaId].tint : 0x6b7280,
      map: atlas?.map ?? null,
      normalMap: atlas?.normalMap ?? null,
      roughness: 0.92,
      emissive: 0xf59e0b,
      emissiveIntensity: glow,
    });
  }

  /** Compiles every effect shader now, so the first shot of a match does not stall it. */
  private warmUpEffects(): void {
    if (this.effectSamples) return;
    this.effectSamples = new THREE.Group();
    this.effectSamples.visible = false;
    for (const id of Object.keys(PROJECTILE_TRAILS)) {
      if (id !== 'rubble') this.effectSamples.add(createProjectileVisual(id as KaijuSpecies['speciesId'], this.effectModels, this.getActiveEnvMap()));
    }
    for (const kind of Object.values(EVENT_BY_ARENA)) {
      this.effectSamples.add(createEventVisual(kind, [{ x: 0, z: 0 }], this.effectModels).root);
    }
    this.scene.add(this.effectSamples);
    this.renderer.compile(this.scene, this.camera);
  }

  private getActiveEnvMap(): THREE.Texture | null {
    return this.isSoftwareGl ? this.studioEnvMap : this.cubeRenderTarget.texture;
  }

  private loadArena(arenaId: ArenaId): void {
    this.selectedArenaId = arenaId;
    this.selectedArena = getArenaById(arenaId);

    if (this.biome) {
      this.scene.remove(this.biome.root);
      this.biome.dispose();
      this.biome = null;
    }
    for (const h of this.hazards) {
      this.scene.remove(h.group);
      h.group.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          const materials = Array.isArray(child.material) ? child.material : [child.material];
          materials.forEach((material) => material.dispose());
        }
      });
    }
    this.hazards = [];
    this.clearStatusZones();
    this.clearGroundDecals();
    this.clearDebrisChunks();
    this.clearAfterimages();

    if (this.skyTex) this.skyTex.dispose();
    this.skyTex = createSkyGradientTexture(arenaId);
    this.scene.background = this.skyTex;
    this.sky.setColors(this.skyTex);
    this.sky.setArena(arenaId);
    this.scene.fog = new THREE.FogExp2(this.selectedArena.fogColor, this.selectedArena.fogDensity);

    this.hemiLight.color.setHex(this.selectedArena.hemiSky);
    this.hemiLight.groundColor.setHex(this.selectedArena.hemiGround);
    this.hemiLight.intensity = this.selectedArena.hemiIntensity;

    this.sunLight.color.setHex(this.selectedArena.sunColor);
    this.sunLight.intensity = this.selectedArena.sunIntensity;
    this.sunLight.position.set(...this.selectedArena.sunPos);
    this.rimLight.color.setHex(this.selectedArena.rimColor);
    this.applyTimeOfDayLighting();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.biome = buildArenaBiome(this.selectedArena, maxAniso, this.getActiveEnvMap());
    this.scene.add(this.biome.root);
    const biome = this.biome;
    biome.modelReady?.then(
      () => {
        if (this.biome === biome) this.refreshDynamicReflections();
      },
      (error: unknown) => console.warn('Arena models failed to load; keeping the simple buildings.', error)
    );
    this.rebuildArenaWeather(arenaId);

    const bodyMat = new THREE.MeshStandardMaterial({
      map: this.hazardTex,
      roughness: 0.42,
      metalness: 0.55,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xff6b2b,
      emissive: 0xff3b00,
      emissiveIntensity: 0.85,
      roughness: 0.28,
      metalness: 0.25,
    });
    for (const hs of this.selectedArena.hazards) {
      const group = new THREE.Group();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 2.2, 16), bodyMat.clone());
      cyl.position.y = 1.1;
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.24, 16), capMat.clone());
      cap.position.y = 2.26;
      group.add(cyl, cap);
      group.position.set(hs.x, 0, hs.z);
      this.scene.add(group);
      this.hazards.push({
        group,
        pos: new THREE.Vector3(hs.x, 0, hs.z),
        health: 25.0,
        blastRadius: hs.blastRadius,
        blastDamage: hs.blastDamage,
        alive: true,
      });
    }
    this.applyEffectModels();
    // The per-hazard meshes own cloned materials; release the two templates.
    bodyMat.dispose();
    capMat.dispose();
  }

  /** Renders one cube face per frame, so a refresh never lands on a single frame. */
  private stepDynamicReflections(): void {
    if (this.reflectionFace < 0 || this.isSoftwareGl || !this.renderer) return;
    const target = this.cubeRenderTarget;
    const isLastFace = this.reflectionFace === 5;
    const fighters = this.getAllFighters();
    const wasVisible = fighters.map((f) => f.rig.root.visible);
    for (const f of fighters) f.rig.root.visible = false;
    const previousTarget = this.renderer.getRenderTarget();
    target.texture.generateMipmaps = isLastFace;
    this.renderer.setRenderTarget(target, this.reflectionFace);
    this.renderer.render(this.scene, this.cubeCamera.children[this.reflectionFace] as THREE.PerspectiveCamera);
    this.renderer.setRenderTarget(previousTarget);
    target.texture.generateMipmaps = true;
    if (isLastFace) target.texture.needsPMREMUpdate = true;
    fighters.forEach((f, i) => { f.rig.root.visible = wasVisible[i]; });
    this.reflectionFace = isLastFace ? -1 : this.reflectionFace + 1;
  }

  /** Full refresh for arena or fighter changes; during a match stepDynamicReflections spreads the cost. */
  private refreshDynamicReflections(): void {
    if (this.isSoftwareGl || !this.renderer || this.disposed) return;
    this.reflectionFace = -1;
    if (this.player) this.player.rig.root.visible = false;
    if (this.enemy) this.enemy.rig.root.visible = false;
    this.cubeCamera.update(this.renderer, this.scene);
    if (this.player) this.player.rig.root.visible = true;
    if (this.enemy) this.enemy.rig.root.visible = true;

    const env = this.cubeRenderTarget.texture;
    this.arenaEnvironment ??= new ArenaEnvironment(this.renderer);
    this.arenaEnvironment.update(env, this.sunLight, this.rimLight);
    for (const f of this.getAllFighters()) (f.pyroclastRuntime ?? f.productionRuntime)?.setEnvironment(this.arenaEnvironment.texture!);
    if (this.biome) {
      for (const m of this.biome.reflectiveMaterials) m.envMap = env;
    }
    if (this.player) {
      for (const m of this.player.rig.reflectiveMaterials) m.envMap = env;
    }
    if (this.enemy) {
      for (const m of this.enemy.rig.reflectiveMaterials) m.envMap = env;
    }
  }

  private renderWaterPlanarReflection(): void {
    if (!this.biome || this.biome.waterMeshes.length === 0) return;

    for (const w of this.biome.waterMeshes) {
      w.mat.uniforms.uTime.value = this.elapsedClock;
      if (this.isSoftwareGl) w.mat.uniforms.uHasPlanar.value = 0.0;
    }

    if (this.isSoftwareGl) return;

    const primaryWater = this.biome.waterMeshes[0];
    const wy = primaryWater.waterY;

    for (const w of this.biome.waterMeshes) w.mesh.visible = false;

    this.reflectCam.fov = this.camera.fov;
    this.reflectCam.aspect = this.camera.aspect;
    this.reflectCam.near = this.camera.near;
    this.reflectCam.far = this.camera.far;
    this.reflectCam.position.set(this.camera.position.x, 2 * wy - this.camera.position.y, this.camera.position.z);
    _reflLook.set(_camCurrentLook.x, 2 * wy - _camCurrentLook.y, _camCurrentLook.z);
    this.reflectCam.lookAt(_reflLook);
    this.reflectCam.updateMatrixWorld();
    this.reflectCam.updateProjectionMatrix();

    const prevTarget = this.renderer.getRenderTarget();
    this.renderer.setRenderTarget(this.waterReflectTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.reflectCam);
    this.renderer.setRenderTarget(prevTarget);

    for (const w of this.biome.waterMeshes) {
      w.mesh.visible = true;
      w.mat.uniforms.uReflectionMap.value = this.waterReflectTarget.texture;
      w.mat.uniforms.uHasPlanar.value = 1.0;
      w.mat.uniforms.uTextureMatrix.value
        .copy(_biasMatrix)
        .multiply(this.reflectCam.projectionMatrix)
        .multiply(this.reflectCam.matrixWorldInverse);
    }
  }

  private isMultiFighterMode(): boolean {
    return this.gameMode === 'ffa_4' || this.gameMode === 'team_2v2';
  }

  private getAllFighters(): FighterEntity[] {
    return [this.player, this.enemy, ...this.extraFighters].filter((f): f is FighterEntity => Boolean(f));
  }

  /** The fighter of whoever sits at this computer. */
  private get me(): FighterEntity {
    return this.online?.lock.localSlot === 1 ? this.enemy : this.player;
  }

  private getLivingFighters(): FighterEntity[] {
    return this.getAllFighters().filter((f) => !f.eliminated);
  }

  private isHostile(a: FighterEntity, b: FighterEntity): boolean {
    if (a === b || b.eliminated) return false;
    if (this.gameMode === 'team_2v2') return a.teamId !== b.teamId;
    return true;
  }

  private getHostilesInRange(f: FighterEntity, center: THREE.Vector3, range: number, targetHeight = 0): FighterEntity[] {
    return this.getLivingFighters().filter((o) =>
      this.isHostile(f, o) && Math.hypot(o.pos.x - center.x, o.pos.y + targetHeight - center.y, o.pos.z - center.z) <= range
    );
  }

  private findNearestEnemy(f: FighterEntity): FighterEntity {
    let best: FighterEntity | null = null;
    let bestDist = Infinity;
    for (const cand of this.getLivingFighters()) {
      if (!this.isHostile(f, cand)) continue;
      const d = f.pos.distanceTo(cand.pos);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
    return best ?? (f.isPlayer ? this.enemy : this.player);
  }

  private createFighter(
    id: string,
    species: KaijuSpecies,
    spawnX: number,
    yaw: number,
    spawnZ = 4.0,
    teamId: 0 | 1 = id === 'player' ? 0 : 1
  ): FighterEntity {
    const rig = buildKaijuRig(species, this.getActiveEnvMap());
    rig.root.position.set(spawnX, 0, spawnZ);
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);

    const impactDebugRig = createImpactDebugRig(rig.root, this.scene, rig.bodyGroup, species.speciesId);
    setImpactDebugVisible(impactDebugRig, this.impactDebugEnabled);

    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(spawnX, 0.03, spawnZ);
    this.scene.add(shadowDisc);

    const bonusWeight =
      id === 'player' && this.selectedMutation.effectType === MutationEffectType.SUPER_ARMOR_WEIGHT
        ? this.selectedMutation.magnitude
        : 0;

    // Carried rubble boulder mounted overhead on the rig
    const rubbleMesh = new THREE.Mesh(
      this.sharedBoulderGeo,
      this.createBoulderMaterial(0.05)
    );
    rubbleMesh.position.set(0, 3.35, 0.65);
    rubbleMesh.scale.setScalar(this.boulderScale);
    rubbleMesh.visible = false;
    rubbleMesh.castShadow = true;
    rig.bodyGroup.add(rubbleMesh);
    // Orbiting 3D stun stars floating above the Kaiju's head while STAGGERED
    const stunStarsGroup = new THREE.Group();
    stunStarsGroup.position.set(0, 4.15, 0);
    stunStarsGroup.visible = false;
    const starMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.95,
    });
    for (let sIdx = 0; sIdx < 3; sIdx++) {
      const ang = (sIdx / 3) * Math.PI * 2;
      const star = new THREE.Mesh(this.sharedStunStarGeo, starMat);
      star.position.set(Math.cos(ang) * 1.15, Math.sin(ang * 2) * 0.14, Math.sin(ang) * 1.15);
      stunStarsGroup.add(star);
    }
    rig.root.add(stunStarsGroup);
    const frostShell = buildFrostShell();
    rig.root.add(frostShell);
    const rootShell = buildRootShell();
    rig.root.add(rootShell);
    // Keep combat overlays and carried objects visible when the 11E skinned Pyroclast replaces procedural body meshes.
    for (const persistentObject of [rubbleMesh, stunStarsGroup, frostShell, rootShell, rig.shieldMesh, rig.parryRing, rig.attackFlash, rig.heavyChargeAura, rig.recoveryAura, rig.grabArrow]) {
      persistentObject.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) child.userData.keepVisibleWithPyroclast = true;
      });
    }

    const isBoss =
      id === 'enemy' &&
      ((this.gameMode === 'arcade' && this.arcadeStage === 4) ||
        (this.gameMode === 'survival' && this.survivalWave % 3 === 0) ||
        (this.gameMode === 'challenge' && this.selectedChallengeId === 'boss_blitz'));
    const chosenSkinId = id === 'player' ? this.selectedPlayerSkinId : this.selectedEnemySkinId;
    const skin = getSkinById(chosenSkinId, species.speciesId);
    applySkinToRig(rig, skin);
    const materialQuality = getAdaptiveVisualSettings(this.adaptiveQualityLevel, this.isSoftwareGl, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    rig.reflectiveMaterials.forEach((material, index) => {
      material.envMapIntensity = (rig.baseReflectiveEnvIntensities[index] ?? material.envMapIntensity) * materialQuality.reflectionScale;
    });
    const impactDeformTargets = collectImpactDeformTargets(rig);
    if (isBoss) {
      rig.root.scale.setScalar(1.18);
    }

    const fighter: FighterEntity = {
      id,
      isPlayer: id === 'player',
      species,
      rig,
      shadowDisc,
      pos: new THREE.Vector3(spawnX, 0, spawnZ),
      vel: new THREE.Vector3(),
      yaw,
      isOnFloor: true,
      supportY: 0,
      platform: null,
      platformBlocked: false,
      combatState: CombatState.NORMAL,
      damagePercent: 0,
      weight: species.baseWeight + bonusWeight + (isBoss ? 32 : 0),
      walkSpeed: species.walkSpeed,
      jumpVelocity: species.jumpVelocity,
      airControl: species.airControl,
      shieldHealth: isBoss ? 125 : 100,
      maxShieldHealth: isBoss ? 125 : 100,
      dashEnergy: 100,
      maxDashEnergy: 100,
      dodgeTimer: 0,
      dodgeDuration: 0.34,
      dodgeDirX: Math.sin(yaw),
      dodgeDirZ: Math.cos(yaw),
      sprintDustTimer: 0,
      footstepTimer: 0.16,
      dashCancelWindow: 0,
      dashAttackBoostTimer: 0,
      airComboCount: 0,
      hasJumpCancel: false,
      jumpsRemaining: MAX_JUMPS,
      recoveryAvailable: true,
      recoveryAuraTimer: 0,
      canAirDodge: true,
      isInvulnerable: false,
      respawnInvulnTimer: 0,
      tempInvulnTimer: 0,
      stateTimer: 0,
      guardHeld: false,
      activeStatus: null,
      statusTimer: 0,
      statusTickTimer: 0,
      grabTarget: null,
      grabTargetPart: null,
      grabContactPoint: new THREE.Vector3(),
      grabContactNormal: new THREE.Vector3(0, 0, 1),
      grabTargetContactLocal: new THREE.Vector3(),
      grabContactSide: 1,
      grabHoldTimer: 0,
      grabThrowDirX: Math.sin(yaw),
      grabThrowDirZ: Math.cos(yaw),
      grabUpHeld: false,
      grabDownHeld: false,
      grabGripStrength: 100,
      grappleEscapeProgress: 0,
      grabBraceHeld: false,
      activeRagdoll: createActiveRagdollState(),
      activeRagdollPose: { mode: 'balanced', pitch: 0, roll: 0, headPitch: 0, leftArmBrace: 0, rightArmBrace: 0, leftLegBend: 0, rightLegBend: 0, balance: 100, enteredDowned: false, exitedDowned: false },
      activeRagdollJoltTimer: 0,
      launchTumble: createLaunchTumble(),
      animationFrame: null,
      comboStep: 0,
      comboResetTimer: 0,
      comboCount: 0,
      comboDisplayTimer: 0,
      bufferedAttack: false,
      bufferedUp: false,
      bufferedDown: false,
      bufferedLateral: false,
      moveHeldTime: 0,
      heavyChargeTimer: 0,
      meteorActive: false,
      diveReady: false,
      diveHits: new Set(),
      verticalHeldTime: 0,
      grabLifted: false,
      attackAnimTimer: 0,
      pendingStrike: null,
      magnetTarget: null,
      hauledTargets: [],
      attackSequence: 0,
      attackClip: null,
      strikeDelay: 0,
      attackAnimDuration: 0.24,
      contactAccentTimer: 0,
      contactAccentStrength: 0,
      attackPose: 'none',
      currentMoveLabel: '',
      attackCooldown: 0,
      specialCooldown: 0,
      grabCooldown: 0,
      heavyCooldown: 0,
      wallSlamCooldown: 0,
      hitFlashTimer: 0,
      recoilX: 0,
      recoilZ: 0,
      recoilVelX: 0,
      recoilVelZ: 0,
      impactZone: 'torso',
      impactPart: 'torso',
      impactPartIndex: 0,
      impactSide: 1,
      impactReactTimer: 0,
      impactReactDuration: 0.28,
      impactReactStrength: 0,
      impactDeformTargets,
      impactDeformTimer: 0,
      impactDeformDuration: 0.56,
      impactDeformStrength: 0,
      landingRecoveryTimer: 0,
      impactDebugRig,
      impactDebugTimer: 0,
      impactDebugPoint: new THREE.Vector3(),
      impactDebugNormal: new THREE.Vector3(0, 0, 1),
      impactDebugZone: 'torso',
      impactDebugPart: 'torso',
      squashX: 1,
      squashY: 1,
      squashZ: 1,
      walkPhase: 0,
      tumbleAngle: 0,
      stocks:
        this.gameMode === 'practice'
          ? STARTING_STOCKS
          : this.gameMode === 'challenge'
            ? this.selectedChallengeId === 'boss_blitz' || this.selectedChallengeId === 'sudden_duel'
              ? 1
              : 3
            : this.gameMode === 'survival' && id === 'player'
              ? this.survivalCarryStocks
              : this.gameMode === 'survival' && id === 'enemy'
                ? 1
                : this.matchRules.stocks,
      kos: 0,
      lastAttacker: null,
      lastHitLabel: '',
      aiTimer: 0.25,
      aiShieldTimer: 0,
      aiStrafeSign: 1,
      aiWaiting: false,
      aiStanceTimer: 0,
      aiSeenAttack: 0,
      furyMeter: this.gameMode === 'practice' ? 100 : isBoss ? 30 : this.matchRules.initialFury,
      furyHold: 0,
      beam: null,
      aiSeenBeam: null,
      aiBeamPlan: 'none',
      aiBeamWait: null,
      carryingRubble: false,
      rubbleMesh,
      stunStarsGroup,
      rubbleThrowPending: false,
      rubbleThrowUpHeld: false,
      rubbleThrowDirection: new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)),
      rubbleThrowInheritedVelocity: new THREE.Vector3(),
      ledgeHangTimer: 0,
      ledgeCooldown: 0,
      ledgeNormalX: 0,
      ledgeNormalZ: 0,
      isBoss,
      skinId: skin.skinId,
      shieldBuffTimer: 0,
      meleeActiveTimer: 0,
      meleePower: 1,
      tauntTimer: 0,
      tauntCooldown: 0,
      reflectShieldTimer: 0,
      staggerMeter: 0,
      comboDamage: 0,
      advantageLabel: null,
      advantageTimer: 0,
      inkBlindTimer: 0,
      frostLayers: 0,
      frostTimer: 0,
      frozenTimer: 0,
      frostImmuneTimer: 0,
      frostShown: 0,
      frostShell,
      jumpHeld: false,
      gliding: false,
      glideFuel: 0,
      trailDebt: 0,
      overdrive: 0,
      overdriveTimer: 0,
      heat: 0,
      heatGraceTimer: 0,
      moltenTimer: 0,
      coolingTimer: 0,
      rootTimer: 0,
      snareTimer: 0,
      snareImmuneTimer: 0,
      rootShown: 0,
      snareShown: 0,
      rootShell,
      teamId,
      eliminated: false,
      disposed: false,
      isSprinting: false,
      dodgeSide: 1,
      dodgeDirection: 'backward',
      jumpSequence: 0,
    };

    if (species.speciesId === 'pyroclast') {
      void createPyroclastRuntime(rig, skin).then((runtime) => {
        if (fighter.disposed) {
          runtime.dispose();
          return;
        }
        fighter.pyroclastRuntime = runtime;
      }).catch((error: unknown) => {
        // The procedural fallback remains visible and playable if the production GLB cannot load.
        console.warn('[Kaiju Brawler] Pyroclast 11E GLB no pudo cargarse; se mantiene el modelo procedural.', error);
      });
    } else if (isStage12GlbSpecies(species.speciesId)) {
      void createProductionGlbRuntime(species.speciesId, rig, skin).then((runtime) => {
        if (fighter.disposed) {
          runtime.dispose();
          return;
        }
        fighter.productionRuntime = runtime;
      }).catch((error: unknown) => {
        // Procedural rig stays visible and playable if the Stage 12 GLB cannot load.
        console.warn(`[Kaiju Brawler] ${species.monsterName} GLB no pudo cargarse; se mantiene el modelo procedural.`, error);
      });
    }
    return fighter;
  }

  private disposeFighter(fighter: FighterEntity | undefined): void {
    if (!fighter) return;
    fighter.disposed = true;
    this.joltPrototype.releaseCharacterGrab(fighter.id);
    this.joltPrototype.releaseActiveRagdoll(fighter.id);
    this.joltPrototype.releaseHeldObject(fighter.id);
    fighter.pyroclastRuntime?.dispose();
    fighter.pyroclastRuntime = undefined;
    fighter.productionRuntime?.dispose();
    fighter.productionRuntime = undefined;
    this.scene.remove(fighter.rig.root, fighter.shadowDisc);
    disposeImpactDebugRig(fighter.impactDebugRig);
    fighter.rig.disposables.forEach((d) => d.dispose());
    fighter.shadowDisc.geometry.dispose();
    (fighter.shadowDisc.material as THREE.Material).dispose();
    // rubbleMesh uses the shared boulder geometry, so only its unique material is owned here.
    const rubbleMaterials = Array.isArray(fighter.rubbleMesh.material)
      ? fighter.rubbleMesh.material
      : [fighter.rubbleMesh.material];
    rubbleMaterials.forEach((material) => material.dispose());
    const stunMatSeen = new Set<THREE.Material>();
    fighter.stunStarsGroup.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          if (!stunMatSeen.has(m)) {
            stunMatSeen.add(m);
            m.dispose();
          }
        });
      }
    });
  }

  private spawnFighters(): void {
    this.disposeFighter(this.player);
    this.disposeFighter(this.enemy);
    for (const ef of this.extraFighters) this.disposeFighter(ef);
    this.extraFighters = [];

    if (this.isMultiFighterMode()) {
      const pickedIds = new Set<KaijuSpecies['speciesId']>([this.selectedPlayerId, this.selectedEnemyId]);
      const others = ROSTER.filter((r) => !pickedIds.has(r.speciesId));
      const sp3 = others[0] ?? ROSTER[2];
      const sp4 = others[1] ?? ROSTER[3];
      const pTeam: 0 | 1 = 0;
      const eTeam: 0 | 1 = 1;
      const f3Team: 0 | 1 = this.gameMode === 'team_2v2' ? 0 : 1;
      const f4Team: 0 | 1 = 1;
      this.player = this.createFighter('player', getSpeciesById(this.selectedPlayerId), -11.0, Math.PI * 0.5, -2.5, pTeam);
      this.enemy = this.createFighter('enemy', getSpeciesById(this.selectedEnemyId), 11.0, -Math.PI * 0.5, -2.5, eTeam);
      const f3 = this.createFighter('p3', sp3, -9.5, Math.PI * 0.35, 9.5, f3Team);
      const f4 = this.createFighter('p4', sp4, 9.5, -Math.PI * 0.35, 9.5, f4Team);
      this.extraFighters = [f3, f4];
    } else {
      this.player = this.createFighter('player', getSpeciesById(this.selectedPlayerId), -7.5, Math.PI * 0.5, 4.0, 0);
      this.enemy = this.createFighter('enemy', getSpeciesById(this.selectedEnemyId), 7.5, -Math.PI * 0.5, 4.0, 1);
    }
    this.refreshJoltPrototypeForSelection();
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      p.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const mat = child.material;
          if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
          else mat.dispose();
        }
      });
    }
    this.projectiles = [];
  }

  private clearStatusZones(): void {
    this.statusZones = [];
    this.rootWaves = [];
    for (const spike of this.rootSpikes) this.scene.remove(spike.mesh);
    this.rootSpikes = [];
  }

  private clearPowerUps(): void {
    for (const p of this.powerUps) {
      this.scene.remove(p.group);
      p.group.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.geometry.dispose();
          const m = c.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
    }
    this.powerUps = [];
  }

  private clearArenaEvent(): void {
    if (this.activeEvent) {
      this.scene.remove(this.activeEvent.visual.root);
      this.activeEvent.visual.root.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.geometry.dispose();
          const m = c.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
      this.activeEvent = null;
    }
  }

  // Public API
  public setSelection(
    playerId: KaijuSpecies['speciesId'],
    enemyId: KaijuSpecies['speciesId'],
    mutation: KaijuMutation,
    arenaId?: ArenaId,
    playerSkinId?: string,
    enemySkinId?: string
  ): void {
    this.selectedPlayerId = playerId;
    this.selectedEnemyId = enemyId;
    this.selectedMutation = mutation;
    if (playerSkinId) this.selectedPlayerSkinId = playerSkinId;
    if (enemySkinId) this.selectedEnemySkinId = enemySkinId;
    if (arenaId && arenaId !== this.selectedArenaId) {
      this.loadArena(arenaId);
    }
    this.spawnFighters();
    if (this.phase === 'select') {
      this.previewYawOffset = 0;
      this.previewAngularVel = 0;
    }
    this.refreshDynamicReflections();
    this.emitSnapshot();
  }

  public focusPlayerPreview(): void {
    if (this.phase === 'select') {
      this.previewSpinEnabled = true;
      this.previewAngularVel = 0;
    }
  }

  public setPreviewSpin(enabled: boolean): void {
    this.previewSpinEnabled = enabled;
  }

  public nudgePreviewYaw(deltaRadians: number): void {
    this.previewYawOffset += deltaRadians;
    this.previewAngularVel = 0;
  }

  public setPreviewAngularVelocity(vel: number): void {
    this.previewAngularVel = THREE.MathUtils.clamp(vel, -6.5, 6.5);
  }

  public setPreviewZoom(zoom: number): void {
    this.previewZoom = THREE.MathUtils.clamp(zoom, 0.72, 1.45);
  }

  public resetPreviewView(): void {
    this.previewYawOffset = 0;
    this.previewAngularVel = 0;
    this.previewZoom = 1.0;
    this.previewSpinEnabled = true;
  }

  public setLobbyScreen(screen: 'menu' | 'fighters' | 'arena'): void {
    this.lobbyScreen = screen;
    if (screen === 'fighters') {
      this.previewSpinEnabled = true;
      this.previewAngularVel = 0;
    }
  }

  private triggerImpactFlash(color: string): void {
    this.impactFlashSeq += 1;
    this.impactFlashColor = color;
  }

  private clearOrbitalBeams(): void {
    for (const b of this.orbitalBeams) {
      this.scene.remove(b.group);
      b.group.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.geometry.dispose();
          const m = c.material;
          if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
          else m.dispose();
        }
      });
    }
    this.orbitalBeams = [];
  }

  public setMatchRules(rules: MatchRules): void {
    this.matchRules = { ...rules };
    this.emitSnapshot();
  }

  public setAudioSettings(audio: AudioSettings): void {
    this.sound.setAudioSettings(audio);
  }

  public setKeyBindings(keys: KeyBindings): void {
    this.inputManager.setKeyBindings(keys);
  }

  public setGameMode(mode: GameMode): void {
    this.gameMode = mode;
    this.emitSnapshot();
  }

  public setChallenge(challengeId: string): void {
    this.selectedChallengeId = getChallengeById(challengeId).id;
    this.emitSnapshot();
  }

  public setCpuDifficulty(difficulty: CpuDifficulty): void {
    this.cpuDifficulty = difficulty;
    this.emitSnapshot();
  }

  public setPlayerInputSource(player: 'p1' | 'p2', source: PlayerInputSource): void {
    if (player === 'p1') this.p1Source = source;
    else this.p2Source = source;
    this.emitSnapshot();
  }

  public setPracticeBehavior(behavior: PracticeDummyBehavior): void {
    this.practiceBehavior = behavior;
    if (this.enemy) {
      if (behavior !== 'shield') {
        this.enemy.guardHeld = false;
        if (this.enemy.combatState === CombatState.SHIELDING || this.enemy.combatState === CombatState.PARRYING) {
          this.enemy.combatState = CombatState.NORMAL;
        }
      }
      this.enemy.vel.set(0, 0, 0);
    }
    this.emitSnapshot();
  }

  public resetPracticeArena(): void {
    this.clearProjectiles();
    this.clearStatusZones();
    this.floatingDamages = [];
    this.loadArena(this.selectedArenaId);
    this.spawnFighters();
    this.refreshDynamicReflections();
    this.postBanner('ARENA REINICIADA', '#38bdf8');
    this.emitSnapshot();
  }

  public resetAllProgress(): void {
    this.progress = resetProgress();
    if (!this.progress.unlockedMutations.includes(this.selectedMutation.mutationId)) {
      this.selectedMutation = MUTATIONS[0];
    }
    this.onProgressChanged?.(this.progress);
    this.emitSnapshot();
  }

  public getProgress(): PlayerProgress {
    return this.progress;
  }

  public advanceArcadeStage(): void {
    if (this.gameMode !== 'arcade' || this.arcadeStage >= 4) {
      this.startMatch('arcade');
      return;
    }
    this.arcadeStage += 1;
    this.setupArcadeStage();
    this.launchMatchInternal();
  }

  private setupArcadeStage(): void {
    const stageArenas: ArenaId[] = ['city', 'beach', 'mountains', 'farm'];
    const stageDiffs: CpuDifficulty[] = ['easy', 'normal', 'hard', 'nightmare'];
    const opponents = ROSTER.filter((s) => s.speciesId !== this.selectedPlayerId);
    const ordered = [
      ...opponents,
      getSpeciesById(this.selectedPlayerId),
    ];
    const opp = ordered[(this.arcadeStage - 1) % ordered.length];
    this.selectedArenaId = stageArenas[(this.arcadeStage - 1) % stageArenas.length];
    this.selectedEnemyId = opp.speciesId;
    this.selectedEnemySkinId = `${opp.speciesId}_default`;
    this.cpuDifficulty = stageDiffs[(this.arcadeStage - 1) % stageDiffs.length];
  }

  private cycleTimeOfDay(): void {
    const order: TimeOfDay[] = ['day', 'sunset', 'night'];
    const idx = order.indexOf(this.timeOfDay);
    this.timeOfDay = order[(idx + 1) % order.length];
  }

  private getTimeOfDayLabel(): string {
    if (this.timeOfDay === 'sunset') return 'Atardecer';
    if (this.timeOfDay === 'night') return 'Noche';
    return 'Día';
  }

  private applyTimeOfDayLighting(): void {
    if (!this.scene || !this.sunLight || !this.hemiLight || !this.rimLight) return;
    const baseSun = this.selectedArena.sunIntensity;
    const baseHemi = this.selectedArena.hemiIntensity;
    const baseFog = new THREE.Color(this.selectedArena.fogColor);
    if (this.timeOfDay === 'sunset') {
      const tint = new THREE.Color(0xd96b43);
      baseFog.lerp(tint, 0.48);
      this.sunLight.color.setHex(0xff9b52);
      this.baseSunIntensity = baseSun * 0.92;
      this.sunLight.position.set(this.selectedArena.sunPos[0] * 1.15, 11, this.selectedArena.sunPos[2] * 0.8);
      this.hemiLight.color.setHex(0xffb38a);
      this.hemiLight.groundColor.setHex(0x3a243b);
      this.baseHemiIntensity = baseHemi * 0.82;
      this.rimLight.color.setHex(0xff6b81);
      this.rimLight.intensity = 1.15;
    } else if (this.timeOfDay === 'night') {
      const tint = new THREE.Color(0x0b1530);
      baseFog.lerp(tint, 0.72);
      this.sunLight.color.setHex(0x8bb8ff);
      this.baseSunIntensity = baseSun * 0.46;
      this.sunLight.position.set(-this.selectedArena.sunPos[0] * 0.65, 22, this.selectedArena.sunPos[2]);
      this.hemiLight.color.setHex(0x3b5998);
      this.hemiLight.groundColor.setHex(0x0b1020);
      this.baseHemiIntensity = baseHemi * 0.65;
      this.rimLight.color.setHex(0x38bdf8);
      this.rimLight.intensity = 1.45;
    } else {
      this.baseSunIntensity = baseSun;
      this.baseHemiIntensity = baseHemi;
      this.rimLight.intensity = 0.85;
    }
    this.sunLight.intensity = this.baseSunIntensity;
    this.hemiLight.intensity = this.baseHemiIntensity;
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.copy(baseFog);
    }
    if (this.timeOfDay !== 'day') {
      const c = document.createElement('canvas');
      c.width = 4;
      c.height = 128;
      const g = c.getContext('2d');
      if (g) {
        const grad = g.createLinearGradient(0, 0, 0, 128);
        if (this.timeOfDay === 'sunset') {
          grad.addColorStop(0, '#2b1b47');
          grad.addColorStop(0.45, '#b84b4b');
          grad.addColorStop(0.75, '#f59e56');
          grad.addColorStop(1, '#4f2c2a');
        } else {
          grad.addColorStop(0, '#050814');
          grad.addColorStop(0.55, '#0f1f3d');
          grad.addColorStop(0.85, '#193259');
          grad.addColorStop(1, '#081020');
        }
        g.fillStyle = grad;
        g.fillRect(0, 0, 4, 128);
        if (this.skyTex) this.skyTex.dispose();
        this.skyTex = new THREE.CanvasTexture(c);
        this.skyTex.colorSpace = THREE.SRGBColorSpace;
        this.scene.background = this.skyTex;
        this.sky.setColors(this.skyTex);
      }
    }
  }

  public advanceSurvivalWave(): void {
    if (this.gameMode !== 'survival') {
      this.startMatch('survival');
      return;
    }
    this.survivalWave += 1;
    this.survivalCarryStocks = Math.max(1, this.player.stocks);
    this.survivalCarryDamage = Math.max(0, this.player.damagePercent - 28);
    this.setupSurvivalWave();
    this.launchMatchInternal();
  }

  private setupSurvivalWave(): void {
    const arenas: ArenaId[] = ['city', 'beach', 'mountains', 'farm', 'volcano', 'harbor'];
    const opps = ROSTER.filter((s) => s.speciesId !== this.selectedPlayerId);
    const chosen = opps[(this.survivalWave - 1) % opps.length];
    this.selectedArenaId = arenas[(this.survivalWave - 1) % arenas.length];
    this.selectedEnemyId = chosen.speciesId;
    this.selectedEnemySkinId = `${chosen.speciesId}_default`;
    this.cpuDifficulty =
      this.survivalWave <= 1
        ? 'easy'
        : this.survivalWave <= 3
          ? 'normal'
          : this.survivalWave <= 5
            ? 'hard'
            : 'nightmare';
  }

  private initTournamentBracket(): void {
    const others = ROSTER.map((r) => r.speciesId).filter((id) => id !== this.selectedPlayerId);
    // Simple shuffle for opponents
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }
    this.tournamentState = {
      playerSpecies: this.selectedPlayerId,
      semi1: { stage: 'semi1', a: this.selectedPlayerId, b: others[0], winner: null },
      semi2: { stage: 'semi2', a: others[1], b: others[2], winner: null },
      final: null,
      currentRound: 'semi1',
      champion: null,
    };
    this.selectedEnemyId = others[0];
    this.selectedEnemySkinId = `${others[0]}_default`;
    this.selectedArenaId = 'city';
    this.cpuDifficulty = 'normal';
  }

  public advanceTournamentRound(): void {
    if (this.gameMode !== 'tournament' || !this.tournamentState || this.tournamentState.currentRound !== 'final' || !this.tournamentState.final) {
      this.startMatch('tournament');
      return;
    }
    const opp =
      this.tournamentState.final.a === this.selectedPlayerId
        ? this.tournamentState.final.b
        : this.tournamentState.final.a;
    this.selectedEnemyId = opp;
    this.selectedEnemySkinId = `${opp}_default`;
    this.selectedArenaId = 'mountains';
    this.cpuDifficulty = 'hard';
    this.launchMatchInternal();
  }

  public startMatch(mode?: GameMode): void {
    this.sound.unlock();
    this.endOnlineMatch();
    if (mode) this.gameMode = mode;
    if (this.gameMode === 'arcade') {
      this.arcadeStage = 1;
      this.arcadeRunTime = 0;
      this.arcadeCompleted = false;
      this.setupArcadeStage();
    } else if (this.gameMode === 'survival') {
      this.survivalWave = 1;
      this.survivalCarryStocks = Math.max(2, this.matchRules.stocks);
      this.survivalCarryDamage = 0;
      this.setupSurvivalWave();
    } else if (this.gameMode === 'tournament') {
      this.initTournamentBracket();
    } else if (this.gameMode === 'challenge') {
      const ch = getChallengeById(this.selectedChallengeId);
      this.tournamentState = null;
      this.selectedArenaId = ch.arenaId;
      this.selectedEnemyId = ch.enemySpecies;
      this.selectedEnemySkinId = `${ch.enemySpecies}_default`;
      this.cpuDifficulty = ch.cpuDifficulty;
    } else {
      this.tournamentState = null;
    }
    this.launchMatchInternal();
  }

  /** Both players call this with the same config, apart from localSlot, and the same build of the game. */
  public startOnlineMatch(config: OnlineMatchConfig, link: OnlineLink): void {
    this.sound.unlock();
    this.endOnlineMatch();
    this.gameMode = 'online';
    this.tournamentState = null;
    this.matchRules = { ...config.rules };
    this.selectedMutation = NO_MUTATION;
    this.selectedArenaId = config.arenaId;
    [this.selectedPlayerId, this.selectedEnemyId] = config.species;
    const [mine, theirs] = config.species;
    this.selectedPlayerSkinId = `${mine}_default`;
    this.selectedEnemySkinId = mine === theirs ? getSkinsForSpecies(theirs)[1].skinId : `${theirs}_default`;

    const lock = new Lockstep(config.matchId, config.localSlot, config.delay, link.send, link.pingMs);
    const online = { lock, link, loading: true, started: false, restoreMath: useSharedMath() };
    this.online = online;
    this.simRandom = seededRandom(config.matchId);
    // Everything the fight reads must start alike, whatever was played before on each computer.
    this.timeOfDay = (['day', 'sunset', 'night'] as const)[(config.matchId >>> 0) % 3];
    this.elapsedClock = 0;
    this.platformTime = 0;
    this.visualBudgetTimer = 0;
    this.launchMatchInternal();

    const fighters = [this.player, this.enemy];
    const deadline = performance.now() + 120_000;
    let arenaReady = false;
    let failed = false;
    (this.biome?.modelReady ?? Promise.resolve()).then(() => { arenaReady = true; }, () => { failed = true; });
    const poll = () => {
      if (this.online !== online || this.disposed) return;
      const ready = arenaReady && fighters.every((f) => f.pyroclastRuntime ?? f.productionRuntime);
      if (failed || performance.now() > deadline) {
        link.onLoadFailed();
      } else if (ready) {
        online.loading = false;
        link.onLoaded();
      } else {
        window.setTimeout(poll, 100);
      }
    };
    poll();
  }

  /** The rival is loaded too. */
  public beginOnlineMatch(): void {
    if (this.online) this.online.started = true;
  }

  public isFightingOnline(): boolean {
    return this.online !== null && this.phase === 'playing';
  }

  public receiveOnlinePacket(packet: Int32Array): void {
    this.online?.lock.receive(packet);
  }

  private endOnlineMatch(): void {
    this.online?.restoreMath();
    this.online = null;
    this.simRandom = Math.random;
  }

  /** What both computers must agree on. */
  private hashFight(): number {
    let hash = this.projectiles.length * 31 + this.statusZones.length;
    const add = (value: number) => { hash = (Math.imul(hash, 31) + Math.round(value * 100)) | 0; };
    for (const f of [this.player, this.enemy]) {
      [f.pos.x, f.pos.y, f.pos.z, f.vel.x, f.vel.y, f.vel.z, f.yaw, f.damagePercent, f.furyMeter, f.shieldHealth,
        f.stocks, f.kos, f.stateTimer, f.grabHoldTimer, f.combatState.length].forEach(add);
    }
    this.projectiles.forEach((p) => { add(p.pos.x); add(p.pos.y); add(p.pos.z); });
    for (const f of [this.player, this.enemy]) if (f.beam) [f.beam.length, f.beam.timer, f.beam.presses, f.beam.phase.length].forEach(add);
    this.biome?.structures.forEach((s) => add(s.health));
    this.hazards.forEach((h) => add(h.health));
    this.powerUps.forEach((p) => { add(p.pos.x); add(p.kind.length); });
    add(this.timeScale);
    return hash;
  }

  private launchMatchInternal(): void {
    this.cycleTimeOfDay();
    if (this.biome) stepPlatforms(this.biome.platforms, this.platformTime, this.matchRules.eventsEnabled);
    this.clearProjectiles();
    this.clearStatusZones();
    this.clearPowerUps();
    this.clearArenaEvent();
    this.clearTrailArcs();
    this.clearSmokeAndHaze();
    this.clearGroundDecals();
    this.clearAfterimages();
    this.clearDebrisChunks();
    this.clearOrbitalBeams();
    this.previewYawOffset = 0;
    this.previewAngularVel = 0;
    this.inactivityTimer = 0;
    this.autoPausedIdle = false;
    this.floatingDamages = [];
    this.powerUpSpawnTimer = 9.0;
    this.eventCooldownTimer = 12.5;
    this.suddenDeathActive = false;
    this.suddenDeathTimer = 0;
    this.suddenDeathBombTimer = 6.0;
    this.victoryOrbitAngle = 0;
    this.loadArena(this.selectedArenaId);
    this.spawnFighters();
    if (this.gameMode === 'survival') {
      this.player.damagePercent = this.survivalCarryDamage;
    } else if (this.gameMode === 'challenge' && this.selectedChallengeId === 'sudden_duel') {
      this.player.damagePercent = 150;
      this.enemy.damagePercent = 150;
    }
    this.refreshDynamicReflections();
    this.matchTime = 0;
    this.winner = null;
    this.matchSummary = null;
    this.playerDamageDealt = 0;
    this.enemyDamageDealt = 0;
    this.buildingsDemolishedThisMatch = 0;
    this.bestComboThisMatch = 0;
    this.killCamActive = false;
    this.killCamVariant = 'impact';
    this.killCamCooldown = 0;
    this.ultimateActive = false;
    this.ultimateTimer = 0;
    this.ultimateTriggered = false;
    this.ultimateCaster = null;
    this.beamClash = null;
    this.koSlowMoActive = false;
    this.koSlowMoTimer = 0;
    this.finisherSlowMoActive = false;
    this.finisherSlowMoTimer = 0;
    this.finishersThisMatch = 0;
    this.reactionsThisMatch = 0;
    this.winnerTeam = null;
    this.winnerFighterId = null;
    this.clashSlowMoActive = false;
    this.clashSlowMoTimer = 0;
    this.clashCooldown = 0;
    this.hitstopTimer = 0;
    this.timeScale = 1.0;
    this.screenShake = 0;
    this.phase = 'playing';

    if (this.gameMode === 'practice') {
      this.introTimer = 0;
      this.introLastStep = 0;
      this.postBanner('MODO PRÁCTICA', '#38bdf8');
    } else {
      this.introTimer = this.gameMode === 'challenge' ? 1.85 : 2.65;
      this.introLastStep = 4;
      const ch = getChallengeById(this.selectedChallengeId);
      const banner =
        this.gameMode === 'local_2p'
          ? '¡P1 vs P2!'
          : this.gameMode === 'online'
            ? '¡COMBATE ONLINE!'
          : this.gameMode === 'challenge'
            ? `RETO: ${ch.title.toUpperCase()}`
            : this.gameMode === 'arcade'
              ? this.arcadeStage === 4
                ? '¡JEFE FINAL!'
                : `ETAPA ${this.arcadeStage}/4`
              : this.gameMode === 'survival'
                ? `OLEADA ${this.survivalWave}`
                : this.gameMode === 'tournament'
                  ? this.tournamentState?.currentRound === 'final'
                    ? '¡GRAN FINAL!'
                    : 'SEMIFINAL'
                  : '¡PREPÁRATE!';
      this.postBanner(
        banner,
        (this.arcadeStage === 4 && this.gameMode === 'arcade') ||
          (this.gameMode === 'survival' && this.survivalWave % 3 === 0)
          ? '#f43f5e'
          : this.gameMode === 'challenge'
            ? '#fbbf24'
            : '#ffb347'
      );
    }
    this.emitSnapshot();
  }

  public togglePause(): void {
    if (this.online) return;
    if (this.phase === 'playing') {
      this.autoPausedIdle = false;
      this.phase = 'paused';
      this.emitSnapshot();
    } else if (this.phase === 'paused') {
      this.autoPausedIdle = false;
      this.inactivityTimer = 0;
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      this.emitSnapshot();
    }
  }

  public returnToSelect(): void {
    this.beamVisuals.draw([], [], 0, this.camera);
    this.endOnlineMatch();
    this.clearProjectiles();
    this.clearStatusZones();
    this.clearPowerUps();
    this.clearArenaEvent();
    this.clearTrailArcs();
    this.clearSmokeAndHaze();
    this.clearGroundDecals();
    this.clearAfterimages();
    this.clearDebrisChunks();
    this.floatingDamages = [];
    this.killCamActive = false;
    this.killCamVariant = 'impact';
    this.killCamCooldown = 0;
    this.ultimateActive = false;
    this.ultimateCaster = null;
    this.beamClash = null;
    this.koSlowMoActive = false;
    this.koSlowMoTimer = 0;
    this.suddenDeathActive = false;
    this.hitstopTimer = 0;
    this.timeScale = 1.0;
    this.inactivityTimer = 0;
    this.autoPausedIdle = false;
    this.previewYawOffset = 0;
    this.previewAngularVel = 0;
    this.phase = 'select';
    this.matchSummary = null;
    this.arcadeCompleted = false;
    this.loadArena(this.selectedArenaId);
    this.spawnFighters();
    this.refreshDynamicReflections();
    this.emitSnapshot();
  }

  public toggleMute(): void {
    this.sound.muted = !this.sound.muted;
    this.emitSnapshot();
  }

  public triggerActionButton(
    action: 'attack' | 'heavy' | 'special' | 'grab' | 'vertical' | 'guard' | 'dodge' | 'jump' | 'ultimate' | 'taunt' | 'burst'
  ): void {
    this.sound.unlock();
    if (this.phase !== 'playing') return;
    if (action === 'burst') {
      // Online every action has to travel as an input; the ultimate button also breaks combos.
      if (this.online) this.inputManager.triggerTouchAction('ultimate');
      else this.tryBurstBreaker(this.player);
    } else if (action === 'guard') {
      this.inputManager.setTouchGuard(true);
      if (this.touchGuardTimeout !== null) window.clearTimeout(this.touchGuardTimeout);
      this.touchGuardTimeout = window.setTimeout(() => {
        this.touchGuardTimeout = null;
        this.inputManager.setTouchGuard(false);
      }, 380);
    } else {
      this.inputManager.triggerTouchAction(action);
    }
  }

  /** The phone's single attack button: chooses the normal attack for the moment. `repeat` is the button still held. */
  public pressAutoStrike(repeat: boolean): void {
    const f = this.me;
    if (!f || this.phase !== 'playing' || (repeat && (f.grabTarget || f.carryingRubble))) return;
    const rival = this.findNearestEnemy(f);
    const dx = rival.pos.x - f.pos.x;
    const dz = rival.pos.z - f.pos.z;
    const distance = Math.hypot(dx, dz);
    const moves = getKaijuMoves(f.species.speciesId);
    const pick = pickAutoStrike({
      onFloor: f.isOnFloor,
      distance,
      above: rival.pos.y - f.pos.y,
      facing: dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw) > distance * 0.6,
      rivalDamage: rival.damagePercent,
      opening: this.cpuSeesOpening(f, rival),
      comboStep: f.comboStep,
      justUppercut: f.attackPose === 'uppercut',
      comboReach: 3.6 * moves.reach,
      heavyReach: Math.max(6.2, moves.rootReach * 0.8, rival.activeStatus === 'ink' ? moves.inkedPullReach : moves.pullReach),
      heavyReady: f.heavyCooldown <= 0 && f.attackCooldown <= 0 && !f.pendingStrike,
      grabbing: f.grabTarget !== null,
      steering: this.inputManager.isTouchSteering(),
    });
    // Held in the air it dives with the rival, but never past the edge.
    if (pick === 'vertical' && !f.isOnFloor && Math.abs(f.pos.x) < ARENA_HALF_W && Math.abs(f.pos.z) < ARENA_HALF_D) this.setTouchVertical(true);
    this.triggerActionButton(pick);
  }

  public setTouchJoystick(x: number, z: number): void {
    this.inputManager.setTouchVector(x, z);
  }

  public setTouchGuard(held: boolean): void {
    this.sound.unlock();
    this.inputManager.setTouchGuard(held);
  }

  public setTouchRun(held: boolean): void {
    this.inputManager.setTouchRun(held);
  }

  public setTouchJump(held: boolean): void {
    this.inputManager.setTouchJump(held);
  }

  public setTouchUltimate(held: boolean): void {
    this.inputManager.setTouchUltimate(held);
  }

  public setTouchVertical(held: boolean): void {
    this.inputManager.setTouchVertical(held);
  }

  private postBanner(text: string, color: string): void {
    this.bannerSeq += 1;
    this.eventBanner = { text, color, seq: this.bannerSeq };
    this.bannerTimer = 1.35;
    this.emitSnapshot();
  }

  private spawnFloatingDamage(worldPos: THREE.Vector3, text: string, color: string): void {
    const pos = worldPos.clone();
    pos.x += (Math.random() - 0.5) * 0.9;
    pos.y += 2.35 + Math.random() * 0.4;
    this.floatingDamages.push({
      id: this.nextDamageId++,
      text,
      color,
      worldPos: pos,
      life: 0,
      maxLife: 0.9,
    });
    if (this.floatingDamages.length > 18) {
      this.floatingDamages.shift();
    }
  }

  private handleRuntimeError = (event: ErrorEvent): void => {
    console.error('[Kaiju Brawler] Error de ejecución no controlado.', {
      message: event.message,
      filename: event.filename,
      line: event.lineno,
      column: event.colno,
      phase: this.phase,
      mode: this.gameMode,
      frameTimeMs: this.frameTimeAverage,
      particles: this.particles.length,
      projectiles: this.projectiles.length,
      smoke: this.smokeSprites.length,
      debris: this.debrisChunks.length,
    });
  };

  private handleUnhandledRejection = (event: PromiseRejectionEvent): void => {
    console.error('[Kaiju Brawler] Promesa rechazada sin manejar.', {
      reason: event.reason,
      phase: this.phase,
      mode: this.gameMode,
      frameTimeMs: this.frameTimeAverage,
    });
  };

  private handleWebGLContextLost = (event: Event): void => {
    event.preventDefault();
    this.webglError = 'Se perdió el contexto gráfico WebGL durante la partida. Guarda la información de diagnóstico y recarga el juego.';
    console.error('[Kaiju Brawler] WebGL context lost.', {
      phase: this.phase,
      mode: this.gameMode,
      fighters: this.getLivingFighters().length,
      projectiles: this.projectiles.length,
      particles: this.particles.length,
      smoke: this.smokeSprites.length,
      debris: this.debrisChunks.length,
      frameTimeMs: this.frameTimeAverage,
    });
    window.dispatchEvent(new CustomEvent('kaiju-webgl-error', { detail: this.webglError }));
  };

  private handleWebGLContextRestored = (): void => {
    console.warn('[Kaiju Brawler] WebGL context restored. Reload the page to rebuild GPU resources safely.');
    window.dispatchEvent(new CustomEvent('kaiju-webgl-restored'));
  };

  private createImpactDebugHud(): void {
    if (this.impactDebugHud) return;
    const hud = document.createElement('div');
    hud.setAttribute('aria-live', 'polite');
    hud.style.position = 'absolute';
    hud.style.left = '12px';
    hud.style.top = '12px';
    hud.style.zIndex = '30';
    hud.style.maxWidth = 'min(360px, calc(100% - 24px))';
    hud.style.padding = '9px 12px';
    hud.style.border = '1px solid rgba(125, 211, 252, 0.55)';
    hud.style.borderRadius = '8px';
    hud.style.background = 'rgba(3, 10, 20, 0.88)';
    hud.style.color = '#e5f3ff';
    hud.style.font = '600 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace';
    hud.style.whiteSpace = 'pre-line';
    hud.style.pointerEvents = 'none';
    hud.style.display = 'none';
    this.container.appendChild(hud);
    this.impactDebugHud = hud;
  }

  private handleImpactDebugHotkey = (event: KeyboardEvent): void => {
    if (event.code !== 'F3' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    this.impactDebugEnabled = !this.impactDebugEnabled;
    for (const fighter of this.getAllFighters()) {
      setImpactDebugVisible(fighter.impactDebugRig, this.impactDebugEnabled);
      if (this.impactDebugEnabled && fighter.impactDebugTimer > 0) {
        setImpactDebugContact(
          fighter.impactDebugRig,
          fighter.impactDebugPoint,
          fighter.impactDebugNormal,
          fighter.impactDebugZone,
        );
      }
    }
    if (this.impactDebugHud) {
      this.impactDebugHud.style.display = this.impactDebugEnabled ? 'block' : 'none';
      this.updateImpactDebugHud();
    }
    this.postBanner(
      this.impactDebugEnabled ? 'DEPURACIÓN DE COLISIONES ACTIVADA · F3' : 'DEPURACIÓN DE COLISIONES DESACTIVADA',
      this.impactDebugEnabled ? '#7dd3fc' : '#a7f3d0',
    );
  };

  private handlePerfHudHotkey = (event: KeyboardEvent): void => {
    if (event.code !== 'F4' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    if (this.perfHud) {
      this.perfHud.remove();
      this.perfHud = null;
      return;
    }
    const hud = document.createElement('div');
    hud.style.cssText = 'position:absolute;left:12px;top:64px;z-index:30;padding:9px 12px;border-radius:8px;' +
      'background:rgba(3,10,20,0.88);color:#e5f3ff;font:600 12px/1.5 ui-monospace,Menlo,monospace;white-space:pre-line;pointer-events:none';
    this.container.appendChild(hud);
    this.perfHud = hud;
    this.perfFrames = [];
  };

  /** Uses the raw timestamps: realDelta is clamped and would hide the worst frames. */
  private updatePerfHud(frameMs: number): void {
    const { calls, triangles } = this.renderer.info.render;
    this.renderer.info.reset();
    if (!this.perfHud) return;
    this.perfFrames.push(frameMs);
    const total = this.perfFrames.reduce((sum, ms) => sum + ms, 0);
    if (total < 500) return;
    this.perfHud.textContent = [
      `FPS ${Math.round((this.perfFrames.length * 1000) / total)} · peor fotograma ${Math.max(...this.perfFrames).toFixed(0)} ms`,
      `Dibujos ${calls} · triángulos ${Math.round(triangles / 1000)} mil`,
      `Calidad ${this.adaptiveQualityLevel}/2 · efectos ${this.particles.length + this.smokeSprites.length + this.debrisChunks.length}`,
      'F4 para ocultar',
    ].join('\n');
    this.perfFrames = [];
  }

  private updateImpactDebugHud(): void {
    if (!this.impactDebugHud || !this.impactDebugEnabled) return;
    this.impactDebugHud.textContent = [
      'DEPURACIÓN DE COLISIONES · F3 para ocultar',
      'CABEZA: verde   TORSO: ámbar   INFERIOR: azul',
      'Esferas = hurt volumes · punto = contacto · flecha = normal',
      'EXTREMIDADES: izquierda/derecha · alas y tentáculos incluidos',
      `Último impacto: ${this.impactDebugLastLabel}`, 
    ].join('\n');
  }

  private updateImpactDebugVisuals(realDelta: number): void {
    for (const fighter of this.getAllFighters()) {
      if (this.impactDebugEnabled) {
        updateImpactDebugVolumes(fighter.impactDebugRig, fighter.rig.bodyGroup, fighter.species.speciesId);
        updateImpactDebugAnatomyVolumes(fighter.impactDebugRig, this.collectFighterHurtVolumes(fighter));
      }
      fighter.impactDebugTimer = Math.max(0, fighter.impactDebugTimer - realDelta);
      if (fighter.impactDebugTimer <= 0) fighter.impactDebugRig.contactGroup.visible = false;
    }
    this.updateImpactDebugHud();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('error', this.handleRuntimeError);
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection);
    this.renderer?.domElement.addEventListener('webglcontextlost', this.handleWebGLContextLost);
    this.renderer?.domElement.addEventListener('webglcontextrestored', this.handleWebGLContextRestored);
    window.addEventListener('keydown', this.handleImpactDebugHotkey);
    window.addEventListener('keydown', this.handlePerfHudHotkey);
    this.createImpactDebugHud();
    this.detachInput = this.inputManager.attach(this.container);
  }

  private handleResize = (): void => {
    if (!this.renderer || this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.reflectCam.aspect = width / height;
    this.reflectCam.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private getCombatAccentColor(fighter: FighterEntity | null): number {
    if (!fighter) return 0xffaa44;
    if (this.gameMode === 'team_2v2') {
      return fighter.teamId === 0 ? 0x38bdf8 : 0xfb923c;
    }
    return new THREE.Color(fighter.species.accentColor).getHex();
  }

  private getVisualQualityScale(): number {
    return getAdaptiveVisualSettings(
      this.adaptiveQualityLevel,
      this.isSoftwareGl,
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    ).effectScale;
  }

  private spawnBurst(pos: THREE.Vector3, colorHex: number, count: number, speed = 10, isDebris = false, kind: ParticleKind = isDebris ? 'shard' : 'spark'): void {
    const qualityCount = Math.max(2, Math.ceil(count * this.getVisualQualityScale()));
    const available = Math.max(0, 220 - this.particles.length);
    const spawnCount = Math.min(qualityCount, available);
    for (let i = 0; i < spawnCount; i++) {
      const mesh = new THREE.Object3D();
      mesh.position.copy(pos);
      const angle = Math.random() * Math.PI * 2;
      const elev = Math.random() * 0.85 + 0.15;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const vel = new THREE.Vector3(Math.cos(angle) * spd, elev * spd, Math.sin(angle) * spd);
      this.particles.push({
        mesh,
        color: isDebris ? this.getDebrisColor(colorHex, kind) : new THREE.Color(colorHex),
        kind,
        variant: Math.floor(Math.random() * this.shardInstances.length),
        vel,
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
        life: 0,
        maxLife: isDebris ? 1.0 + Math.random() * 0.6 : 0.35 + Math.random() * 0.25,
        gravityScale: isDebris ? 1.0 : 0.3,
        scaleStart: isDebris ? 0.24 + Math.pow(Math.random(), 2.4) * 0.9 : 0.7 + Math.random() * 0.6,
        scaleEnd: 0.05,
      });
    }
  }

  private spawnShockRing(pos: THREE.Vector3, colorHex: number, maxScale = 4.5, duration = 0.32): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedRingGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.12, pos.y + 0.4), pos.z);
    mesh.layers.set(EFFECTS_LAYER);
    this.scene.add(mesh);
    this.shockRings.push({ mesh, life: 0, maxLife: duration, maxScale });
  }

  private spawnEnergyTrail(
    pos: THREE.Vector3,
    yaw: number,
    colorHex: number,
    scale = 2.6,
    tiltX = 0.35
  ): void {
    const geo = new THREE.RingGeometry(0.62, 1.0, 18, 1, -Math.PI * 0.45, Math.PI * 0.9);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos.x, pos.y + 1.45, pos.z);
    mesh.rotation.set(-Math.PI * 0.5 + tiltX, yaw + Math.PI * 0.5, (Math.random() - 0.5) * 0.4);
    mesh.scale.setScalar(scale * 0.7);
    mesh.layers.set(EFFECTS_LAYER);
    this.scene.add(mesh);
    this.trailArcs.push({
      mesh,
      life: 0,
      maxLife: 0.22,
      maxScale: scale,
      spinSpeed: (Math.random() > 0.5 ? 1 : -1) * 7.5,
    });
  }

  /** One jagged flash between two points; draw a new one every frame or two for a live ray. */
  private spawnBolt(from: THREE.Vector3, to: THREE.Vector3, colorHex: number, width = 0.1, jitter = 0.5): void {
    const axis = to.clone().sub(from);
    const side = this.camera.position.clone().sub(from).cross(axis).normalize();
    const lift = side.clone().cross(axis).normalize();
    const segments = Math.max(4, Math.min(16, Math.round(axis.length() * 1.6)));
    const outer = new THREE.Color(colorHex);
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const point = new THREE.Vector3();
    // Two coloured strands and a thin white core on the first one.
    for (const [strand, halfWidth] of [[0, width], [1, width * 0.45], [0, width * 0.22]]) {
      const base = positions.length / 3;
      const color = positions.length > 0 && strand === 0 ? _boltCore : outer;
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const sway = Math.sin(t * Math.PI) * jitter;
        const phase = this.elapsedClock * 61 + strand * 2.4;
        point.copy(axis).multiplyScalar(t)
          .addScaledVector(side, Math.sin(i * 12.99 + phase) * sway)
          .addScaledVector(lift, Math.sin(i * 7.23 + phase * 1.7) * sway);
        for (const sign of [-1, 1]) {
          positions.push(point.x + side.x * halfWidth * sign, point.y + side.y * halfWidth * sign, point.z + side.z * halfWidth * sign);
          colors.push(color.r, color.g, color.b);
        }
        if (i > 0) {
          const k = base + i * 2;
          indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    mesh.position.copy(from);
    mesh.layers.set(EFFECTS_LAYER);
    this.scene.add(mesh);
    this.trailArcs.push({ mesh, life: 0, maxLife: 0.045, maxScale: 1, spinSpeed: 0 });
  }

  private clearTrailArcs(): void {
    for (const tr of this.trailArcs) {
      this.scene.remove(tr.mesh);
      tr.mesh.geometry.dispose();
      (tr.mesh.material as THREE.Material).dispose();
    }
    this.trailArcs = [];
  }

  private clearSmokeAndHaze(): void {
    for (const s of this.smokeSprites) {
      this.scene.remove(s.sprite);
      (s.sprite.material as THREE.SpriteMaterial).dispose();
    }
    this.smokeSprites = [];
    for (const h of this.heatHazeMeshes) {
      this.scene.remove(h.mesh);
      h.mat.dispose();
    }
    this.heatHazeMeshes = [];
  }

  private clearGroundDecals(): void {
    for (const d of this.groundDecals) {
      this.scene.remove(d.mesh);
      (d.mesh.material as THREE.Material).dispose();
    }
    this.groundDecals = [];
  }

  private spawnGroundDecal(x: number, z: number, kind: 'crack' | 'scorch', scale = 4.6): void {
    if (Math.abs(x) > ARENA_HALF_W - 1.5 || Math.abs(z) > ARENA_HALF_D - 1.5) return;
    const mat = new THREE.MeshBasicMaterial({
      map: kind === 'crack' ? this.crackTex : this.scorchTex,
      transparent: true,
      opacity: kind === 'crack' ? 0.85 : 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    const mesh = new THREE.Mesh(this.sharedDecalGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = Math.random() * Math.PI * 2;
    mesh.position.set(x, 0.03 + (this.groundDecals.length % 7) * 0.004, z);
    mesh.scale.setScalar(scale * (0.86 + Math.random() * 0.3));
    this.scene.add(mesh);
    this.groundDecals.push({ mesh });
    while (this.groundDecals.length > 36) {
      const old = this.groundDecals.shift();
      if (old) {
        this.scene.remove(old.mesh);
        (old.mesh.material as THREE.Material).dispose();
      }
    }
  }

  private clearAfterimages(): void {
    for (const a of this.afterimages) {
      this.scene.remove(a.mesh);
      (a.mesh.material as THREE.Material).dispose();
    }
    this.afterimages = [];
  }

  private spawnAfterimage(f: FighterEntity, colorHex?: number): void {
    const col = colorHex ?? new THREE.Color(f.species.accentColor).getHex();
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(this.sharedAfterimageGeo, mat);
    mesh.position.set(f.pos.x, f.pos.y + 1.55, f.pos.z);
    mesh.rotation.y = f.yaw;
    const s = f.rig.root.scale;
    mesh.scale.set(s.x * 1.05, s.y * 1.05, s.z * 0.95);
    mesh.layers.set(EFFECTS_LAYER);
    this.scene.add(mesh);
    this.afterimages.push({ mesh, life: 0, maxLife: 0.28 });
    while (this.afterimages.length > 24) {
      const old = this.afterimages.shift();
      if (old) {
        this.scene.remove(old.mesh);
        (old.mesh.material as THREE.Material).dispose();
      }
    }
  }

  private clearDebrisChunks(): void {
    this.debrisChunks = [];
  }

  /** The arena decides the hue; the caller's colour only says how burnt or shaded the pieces are. */
  private getDebrisColor(colorHex: number, kind: ParticleKind = 'shard'): THREE.Color {
    const color = new THREE.Color(kind === 'ice' ? 0xffffff : DEBRIS_BY_ARENA[this.selectedArenaId].tint);
    const { r, g, b } = _fxColor.setHex(colorHex);
    const shade = THREE.MathUtils.clamp(Math.max(r, g, b) * 4, 0.4, 1);
    return color.multiplyScalar(shade * (0.75 + Math.random() * 0.4));
  }

  /** Lands a piece of debris on the floor or a fixed platform, or pushes it off a wall. True when it touches ground. */
  private bounceDebris(pos: THREE.Vector3, vel: THREE.Vector3, dt: number, rest: number): boolean {
    let floor = Math.abs(pos.x) <= ARENA_HALF_W - 0.6 && Math.abs(pos.z) <= ARENA_HALF_D - 0.6 ? 0 : -Infinity;
    const previousY = pos.y - vel.y * dt;
    _fxPoint.copy(pos).setY(pos.y - rest);
    const platform = findPlatformHit(this.biome?.platforms ?? [], _fxPoint, previousY - rest);
    if (platform && !canMove(platform)) {
      if (previousY - rest >= platform.y - 0.05) floor = platform.y;
      else {
        pos.x -= vel.x * dt * 2;
        pos.z -= vel.z * dt * 2;
        vel.x *= -0.4;
        vel.z *= -0.4;
      }
    }
    if (pos.y > floor + rest) return false;
    pos.y = floor + rest;
    vel.y *= -0.42;
    vel.x *= 0.72;
    vel.z *= 0.72;
    return true;
  }

  private spawnBouncingDebris(pos: THREE.Vector3, colorHex: number, count = 6): void {
    const cap = Math.min(this.isSoftwareGl ? Math.min(count, 4) : count, Math.ceil(count * this.getVisualQualityScale()), Math.max(0, 80 - this.debrisChunks.length));
    for (let i = 0; i < cap; i++) {
      const mesh = new THREE.Object3D();
      const scale = 0.5 + Math.pow(Math.random(), 1.8) * 1.3;
      mesh.scale.set(scale * (0.85 + Math.random() * 0.3), scale, scale * (0.85 + Math.random() * 0.3));
      mesh.rotation.set(Math.random() * 6.3, Math.random() * 6.3, 0);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 2.2,
        Math.max(0.8, pos.y + Math.random() * 1.8),
        pos.z + (Math.random() - 0.5) * 2.2
      );
      const angle = Math.random() * Math.PI * 2;
      const spd = 4.2 + Math.random() * 7.8;
      this.debrisChunks.push({
        mesh,
        variant: Math.floor(Math.random() * this.chunkInstances.length),
        color: this.getDebrisColor(colorHex),
        vel: new THREE.Vector3(Math.cos(angle) * spd, 6.2 + Math.random() * 7.5, Math.sin(angle) * spd),
        rotVel: new THREE.Vector3(
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9,
          (Math.random() - 0.5) * 9
        ),
        settled: false,
      });
    }
    while (this.debrisChunks.length > 45) this.debrisChunks.shift();
  }

  private pushWaterRipple(x: number, z: number, strength = 1.0): void {
    this.biome?.pushWaterRipple(x, z, strength);
  }

  private spawnSmokePlume(
    pos: THREE.Vector3,
    colorHex: number,
    count: number,
    scaleStart = 1.4,
    scaleEnd = 5.4,
    riseSpeed = 2.6,
    duration = 1.6
  ): void {
    const cap = Math.min(
      this.isSoftwareGl ? Math.min(count, 4) : count,
      Math.ceil(count * this.getVisualQualityScale()),
      Math.max(0, 64 - this.smokeSprites.length)
    );
    for (let i = 0; i < cap; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.smokeTex,
        color: colorHex,
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        pos.x + (Math.random() - 0.5) * 2.2,
        Math.max(0.4, pos.y + Math.random() * 0.9),
        pos.z + (Math.random() - 0.5) * 2.2
      );
      sprite.scale.setScalar(scaleStart * (0.8 + Math.random() * 0.45));
      sprite.layers.set(EFFECTS_LAYER);
      this.scene.add(sprite);
      this.smokeSprites.push({
        sprite,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.4,
          riseSpeed * (0.75 + Math.random() * 0.55),
          (Math.random() - 0.5) * 2.4
        ),
        life: 0,
        maxLife: duration * (0.8 + Math.random() * 0.4),
        scaleStart: scaleStart * (0.8 + Math.random() * 0.4),
        scaleEnd: scaleEnd * (0.85 + Math.random() * 0.4),
        baseOpacity: 0.48 + Math.random() * 0.2,
      });
    }
    while (this.smokeSprites.length > 90) {
      const old = this.smokeSprites.shift();
      if (old) {
        this.scene.remove(old.sprite);
        (old.sprite.material as THREE.SpriteMaterial).dispose();
      }
    }
  }

  private spawnHeatHaze(
    pos: THREE.Vector3,
    size = 5.5,
    duration = 2.6,
    tintHex = 0xffb36b,
    intensity = 0.85
  ): void {
    if (this.getVisualQualityScale() < 0.5 || this.heatHazeMeshes.length >= 18) return;
    const mat = createHeatHazeMaterial(tintHex);
    mat.uniforms.uIntensity.value = intensity;
    const mesh = new THREE.Mesh(this.sharedHazeGeo, mat);
    mesh.position.set(pos.x, Math.max(size * 0.42, pos.y + size * 0.36), pos.z);
    mesh.scale.set(size, size * 1.15, 1);
    mesh.layers.set(EFFECTS_LAYER);
    this.scene.add(mesh);
    this.heatHazeMeshes.push({
      mesh,
      mat,
      life: 0,
      maxLife: duration,
      baseIntensity: intensity,
    });
    while (this.heatHazeMeshes.length > 18) {
      const old = this.heatHazeMeshes.shift();
      if (old) {
        this.scene.remove(old.mesh);
        old.mat.dispose();
      }
    }
  }

  private spawnSpeciesParticles(pos: THREE.Vector3, speciesId: KaijuSpecies['speciesId'], count = 8): void {
    const color =
      speciesId === 'pyroclast'
        ? 0xff7b29
        : speciesId === 'mecha_kong'
          ? 0x38bdf8
          : speciesId === 'bramble_titan'
            ? 0x4ade80
            : speciesId === 'frost_yeti'
              ? 0xbae6fd
              : speciesId === 'abyss_kraken'
                ? 0xc084fc
                : 0x22d3ee;
    const cap = Math.min(this.isSoftwareGl ? Math.min(count, 4) : count, Math.ceil(count * this.getVisualQualityScale()), Math.max(0, 64 - this.smokeSprites.length));
    for (let i = 0; i < cap; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.position.set(
        pos.x + (Math.random() - 0.5) * 1.2,
        pos.y + Math.random() * 1.1,
        pos.z + (Math.random() - 0.5) * 1.2
      );
      const s0 = 0.65 + Math.random() * 0.6;
      sprite.scale.setScalar(s0);
      sprite.layers.set(EFFECTS_LAYER);
      this.scene.add(sprite);
      this.smokeSprites.push({
        sprite,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 6.5,
          1.8 + Math.random() * 4.5,
          (Math.random() - 0.5) * 6.5
        ),
        life: 0,
        maxLife: 0.35 + Math.random() * 0.25,
        scaleStart: s0,
        scaleEnd: 0.08,
        baseOpacity: 0.92,
      });
    }
  }

  private tryBurstBreaker(f: FighterEntity): boolean {
    if (
      (f.combatState !== CombatState.HITSTUN && f.combatState !== CombatState.LAUNCHED) ||
      f.furyMeter < 35
    ) {
      return false;
    }
    f.furyMeter = Math.max(0, f.furyMeter - 35);
    f.combatState = CombatState.NORMAL;
    f.stateTimer = 0.45;
    f.tempInvulnTimer = Math.max(f.tempInvulnTimer, 0.45);
    this.syncFighterInvulnerability(f);
    f.vel.y = Math.max(f.vel.y * 0.2, 6.2);
    f.vel.x *= 0.25;
    f.vel.z *= 0.25;
    f.activeStatus = null;
    f.statusTimer = 0;
    this.clearFrost(f);

    for (const other of this.getHostilesInRange(f, f.pos, 9.5)) {
      const push = _vecC.set(other.pos.x - f.pos.x, 0.45, other.pos.z - f.pos.z);
      if (push.lengthSq() < 0.01) push.set(1, 0.45, 0);
      push.normalize();
      other.vel.copy(push).multiplyScalar(17.5);
      other.combatState = CombatState.HITSTUN;
      other.stateTimer = 0.42;
      other.comboCount = 0;
      other.airComboCount = 0;
      other.isOnFloor = false;
    }
    this.sound.playClash();
    this.screenShake = Math.max(this.screenShake, 0.72);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);
    this.spawnShockRing(f.pos, 0x38bdf8, 8.8, 0.38);
    this.spawnShockRing(f.pos, 0xfef08a, 5.6, 0.28);
    this.spawnSmokePlume(f.pos, 0xbae6fd, 8, 1.3, 4.4, 2.2, 0.9);
    this.spawnSpeciesParticles(f.pos, f.species.speciesId, 10);
    this.spawnAfterimage(f, 0x38bdf8);
    this.spawnGroundDecal(f.pos.x, f.pos.z, 'crack', 4.8);
    this.spawnFloatingDamage(f.pos, 'ROMPE-COMBOS', '#38bdf8');
    this.postBanner('¡ROMPE-COMBOS!', '#38bdf8');
    return true;
  }

  private startSuddenDeath(): void {
    this.suddenDeathActive = true;
    this.suddenDeathTimer = 0;
    this.suddenDeathBombTimer = 6.0;
    this.player.beam = this.enemy.beam = null;
    this.clearProjectiles();
    this.clearStatusZones();
    this.player.pos.set(-9.5, 1.5, 2.0);
    this.player.vel.set(0, 0, 0);
    this.player.damagePercent = 150;
    this.player.stocks = 1;
    this.player.combatState = CombatState.NORMAL;
    this.player.respawnInvulnTimer = 0;
    this.player.tempInvulnTimer = 0;
    this.player.isInvulnerable = false;
    this.enemy.pos.set(9.5, 1.5, 2.0);
    this.enemy.vel.set(0, 0, 0);
    this.enemy.damagePercent = 150;
    this.enemy.stocks = 1;
    this.enemy.combatState = CombatState.NORMAL;
    this.enemy.respawnInvulnTimer = 0;
    this.enemy.tempInvulnTimer = 0;
    this.enemy.isInvulnerable = false;
    this.sound.playExplosion();
    this.screenShake = 0.95;
    this.spawnShockRing(new THREE.Vector3(0, 0.5, 2.0), 0xf43f5e, 14.0, 0.6);
    this.spawnSmokePlume(new THREE.Vector3(0, 0.6, 2.0), 0xfca5a5, 10, 2.0, 6.8, 3.0, 1.6);
    this.postBanner('¡MUERTE SÚBITA! 150%', '#f43f5e');
    this.emitSnapshot();
  }

  private triggerTaunt(f: FighterEntity): void {
    if (f.tauntCooldown > 0 || f.combatState !== CombatState.NORMAL || !f.isOnFloor) return;
    f.tauntCooldown = 4.5;
    f.tauntTimer = 0.82;
    this.beginStrike(f, 0, null, null);
    f.attackAnimTimer = 0.82;
    f.attackAnimDuration = 0.82;
    f.attackPose = 'taunt';
    f.vel.x *= 0.2;
    f.vel.z *= 0.2;
    this.addFury(f, 9);
    this.sound.playRoar(f.species.speciesId);
    this.spawnShockRing(f.pos, new THREE.Color(f.species.accentColor).getHex(), 5.6, 0.48);
    this.spawnFloatingDamage(f.pos, '¡RUGIDO +9%!', f.species.accentColor);
    if (f === this.me) {
      this.progress.tauntsUsed += 1;
      saveProgress(this.progress);
    }
  }

  private checkAttackClash(): void {
    if (this.clashCooldown > 0 || this.clashSlowMoActive || this.ultimateActive || this.beamClash) return;
    const p = this.player;
    const e = this.enemy;
    if (p.meleeActiveTimer <= 0 || e.meleeActiveTimer <= 0) return;
    const dist = p.pos.distanceTo(e.pos);
    if (dist > 5.6) return;

    this.clashCooldown = 1.2;
    p.meleeActiveTimer = 0;
    e.meleeActiveTimer = 0;
    p.pendingStrike = null;
    e.pendingStrike = null;
    this.clashSlowMoActive = true;
    this.clashSlowMoTimer = 0;
    this.clashMidPos.copy(p.pos).add(e.pos).multiplyScalar(0.5);
    this.clashMidPos.y += 1.4;
    this.timeScale = 0.22;
    this.screenShake = 0.95;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
    this.triggerImpactFlash('#fde047');

    const dx = e.pos.x - p.pos.x;
    const dz = e.pos.z - p.pos.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;

    p.vel.set(-nx * 14.5, 5.2, -nz * 14.5);
    e.vel.set(nx * 14.5, 5.2, nz * 14.5);
    p.isOnFloor = false;
    e.isOnFloor = false;
    p.combatState = CombatState.NORMAL;
    e.combatState = CombatState.NORMAL;
    this.addFury(p, 6);
    this.addFury(e, 6);

    this.sound.playClash();
    this.spawnShockRing(this.clashMidPos, 0xffe066, 8.8, 0.45);
    this.spawnShockRing(this.clashMidPos, 0x38bdf8, 6.2, 0.35);
    this.spawnBurst(this.clashMidPos, 0xfef08a, 22, 16, false);
    this.spawnFloatingDamage(this.clashMidPos, '¡CHOQUE!', '#fef08a');
    this.postBanner('¡CHOQUE DE TITANES!', '#fef08a');

    this.progress.clashesTriggered += 1;
    saveProgress(this.progress);
  }

  private spawnStatusZone(pos: THREE.Vector3, owner: FighterEntity, kind: PuddleKind): void {
    // Zones lie on the fixed platform under `pos`; a moving one would leave them in the air.
    const platform = findPlatformSupport(this.biome?.platforms ?? [], pos);
    const y = platform && !canMove(platform) ? platform.y : 0;
    const isLava = kind === 'lava';
    const isInk = kind === 'ink';
    const radius = isLava ? 3.8 : 4.2;
    const duration = isLava ? 3.5 : isInk ? 4.0 : 3.0;
    const mesh = new THREE.Object3D();
    mesh.scale.setScalar(radius);
    // Each one a little higher, so overlapping puddles never flicker.
    mesh.position.set(pos.x, y + 0.06 + (this.statusZones.length % 6) * 0.006, pos.z);
    this.statusZones.push({
      puddle: { mesh, color: new THREE.Color(0, Math.random(), 0) },
      reach: platform && !canMove(platform)
        ? new THREE.Vector4(
          pos.x - platform.x + platform.spec.width / 2, platform.x + platform.spec.width / 2 - pos.x,
          pos.z - platform.z + platform.spec.depth / 2, platform.z + platform.spec.depth / 2 - pos.z,
        ).divideScalar(radius)
        : new THREE.Vector4(9, 9, 9, 9),
      pos: new THREE.Vector3(pos.x, y, pos.z),
      radius,
      owner,
      kind,
      life: 0,
      maxLife: duration,
      damageTickTimer: 0.2,
    });
    this.spawnBurst(_vecA.set(pos.x, y + 0.4, pos.z), isLava ? 0xff6b00 : isInk ? 0xa855f7 : 0x4dff6b, 10, 7, false);
    if (isLava) {
      this.spawnHeatHaze(_vecA.set(pos.x, y + 0.2, pos.z), 6.2, duration, 0xff7b29, 0.85);
      this.spawnSmokePlume(_vecA.set(pos.x, y + 0.4, pos.z), 0x4b5563, 4, 1.2, 4.2, 2.4, 1.4);
    } else {
      this.spawnSmokePlume(_vecA.set(pos.x, y + 0.4, pos.z), isInk ? 0x1e1b4b : 0x4ade80, 5, 1.4, 4.6, 1.6, 1.7);
    }
  }

  private applyStatusEffect(
    target: FighterEntity,
    kind: StatusEffectType,
    duration: number,
    source?: FighterEntity | null
  ): void {
    const prev = target.activeStatus;
    // Elemental Reactions when combining two distinct active elements!
    if (prev && prev !== kind) {
      const attacker = source ?? this.findNearestEnemy(target);
      const pair = [prev, kind].sort().join('+');
      target.activeStatus = null;
      target.statusTimer = 0;
      this.reactionsThisMatch += 1;

      if (pair === 'burn+shock') {
        target.damagePercent = Math.min(999, target.damagePercent + 12);
        const dir = _vecC.set(target.pos.x - attacker.pos.x, 0.72, target.pos.z - attacker.pos.z).normalize();
        target.vel.copy(dir).multiplyScalar(20.5);
        target.isOnFloor = false;
        target.combatState = CombatState.LAUNCHED;
        target.stateTimer = 0.45;
        kickLaunchTumble(target.launchTumble, target.vel, target.yaw, target.weight);
        this.sound.playElementalReaction();
        this.screenShake = Math.max(this.screenShake, 0.85);
        this.triggerImpactFlash('#fb923c');
        this.spawnShockRing(target.pos, 0xfb923c, 9.2, 0.42);
        this.spawnShockRing(target.pos, 0x38bdf8, 6.2, 0.3);
        this.spawnGroundDecal(target.pos.x, target.pos.z, 'scorch', 5.2);
        this.spawnFloatingDamage(target.pos, '¡SOBRECARGA! +12%', '#fb923c');
        this.postBanner('¡REACCIÓN: SOBRECARGA!', '#fb923c');
        return;
      } else if (pair === 'burn+poison') {
        target.damagePercent = Math.min(999, target.damagePercent + 14);
        this.sound.playElementalReaction();
        this.screenShake = Math.max(this.screenShake, 0.75);
        this.triggerImpactFlash('#a3e635');
        this.spawnShockRing(target.pos, 0x84cc16, 8.6, 0.4);
        this.spawnSmokePlume(target.pos, 0x4d7c0f, 8, 1.8, 5.8, 3.0, 1.5);
        this.spawnHeatHaze(target.pos, 7.2, 1.6, 0xf97316, 1.0);
        this.spawnFloatingDamage(target.pos, '¡COMBUSTIÓN! +14%', '#a3e635');
        this.postBanner('¡REACCIÓN: COMBUSTIÓN TÓXICA!', '#a3e635');
        target.activeStatus = 'burn';
        target.statusTimer = 2.0;
        target.statusTickTimer = 0.5;
        return;
      } else if (pair === 'poison+shock') {
        target.damagePercent = Math.min(999, target.damagePercent + 10);
        target.shieldHealth = Math.max(0, target.shieldHealth - 35);
        target.combatState = CombatState.HITSTUN;
        target.stateTimer = Math.max(target.stateTimer, 0.52);
        this.sound.playElementalReaction();
        this.screenShake = Math.max(this.screenShake, 0.68);
        this.triggerImpactFlash('#c084fc');
        this.spawnShockRing(target.pos, 0xc084fc, 7.8, 0.36);
        this.spawnFloatingDamage(target.pos, '¡CORTO ÁCIDO! +10%', '#c084fc');
        this.postBanner('¡REACCIÓN: CORTOCIRCUITO ÁCIDO!', '#c084fc');
        return;
      } else if (pair === 'burn+freeze') {
        target.damagePercent = Math.min(999, target.damagePercent + 15);
        this.sound.playElementalReaction();
        this.screenShake = Math.max(this.screenShake, 0.8);
        this.triggerImpactFlash('#67e8f9');
        this.spawnShockRing(target.pos, 0x67e8f9, 8.8, 0.4);
        this.spawnSmokePlume(target.pos, 0xe2e8f0, 8, 1.5, 5.2, 2.2, 1.3);
        this.spawnFloatingDamage(target.pos, '¡CHOQUE TÉRMICO! +15%', '#67e8f9');
        this.postBanner('¡REACCIÓN: CHOQUE TÉRMICO!', '#67e8f9');
        return;
      } else if (pair === 'freeze+shock') {
        target.damagePercent = Math.min(999, target.damagePercent + 11);
        target.staggerMeter = Math.min(100, target.staggerMeter + 38);
        this.sound.playElementalReaction();
        this.screenShake = Math.max(this.screenShake, 0.72);
        this.triggerImpactFlash('#bae6fd');
        this.spawnShockRing(target.pos, 0xbae6fd, 8.2, 0.36);
        this.spawnFloatingDamage(target.pos, '¡FRACTURA CRIO! +11%', '#bae6fd');
        this.postBanner('¡REACCIÓN: FRACTURA CRIO!', '#bae6fd');
        return;
      } else if (pair === 'burn+ink') {
        target.damagePercent = Math.min(999, target.damagePercent + 13);
        this.sound.playElementalReaction();
        this.screenShake = Math.max(this.screenShake, 0.78);
        this.triggerImpactFlash('#a855f7');
        this.spawnShockRing(target.pos, 0xa855f7, 8.4, 0.42);
        this.spawnSmokePlume(target.pos, 0x1e1b4b, 8, 1.8, 5.4, 2.5, 1.4);
        this.spawnFloatingDamage(target.pos, '¡DETONACIÓN OSCURA! +13%', '#c084fc');
        this.postBanner('¡REACCIÓN: DETONACIÓN OSCURA!', '#c084fc');
        return;
      }
    }

    target.activeStatus = kind;
    target.statusTimer = Math.max(target.statusTimer, duration);
    target.statusTickTimer = kind === 'freeze' ? 0.5 : 0.55;
    if (kind === 'ink') {
      target.inkBlindTimer = Math.max(target.inkBlindTimer, duration);
      this.spawnSmokePlume(target.pos, 0x0f172a, 6, 1.2, 3.8, 1.8, 1.2);
    } else if (kind === 'freeze') {
      this.spawnBurst(target.pos, 0xbae6fd, 10, 7, false);
      this.spawnShockRing(target.pos, 0x7dd3fc, 4.2, 0.28);
    }
    const label =
      kind === 'burn'
        ? 'QUEMADURA'
        : kind === 'poison'
          ? 'VENENO'
          : kind === 'freeze'
            ? '¡CONGELADO!'
            : kind === 'ink'
              ? '¡CEGADO (TINTA)!'
              : 'SOBRECARGA';
    const color =
      kind === 'burn'
        ? '#ff7b29'
        : kind === 'poison'
          ? '#4ade80'
          : kind === 'freeze'
            ? '#7dd3fc'
            : kind === 'ink'
              ? '#c084fc'
              : '#38bdf8';
    this.spawnFloatingDamage(target.pos, label, color);
  }

  private clearFrost(f: FighterEntity): void {
    f.frostLayers = 0;
    f.frostTimer = 0;
    f.frozenTimer = 0;
    if (f.activeStatus === 'freeze') f.activeStatus = null;
  }

  /** One more layer of frost; the last one freezes the rival solid until it thaws or is hit. */
  private addFrost(target: FighterEntity, source: FighterEntity | null): void {
    if (target.frozenTimer > 0 || target.frostImmuneTimer > 0) return;
    // A held rival is already helpless: the hug leaves it one cold hit away from freezing.
    const held = target.combatState === CombatState.GRABBED;
    target.frostLayers = Math.min(held ? FROST_LAYERS - 1 : FROST_LAYERS, target.frostLayers + 1);
    target.frostTimer = FROST_FADE;
    if (target.frostLayers < FROST_LAYERS) {
      this.spawnFloatingDamage(target.pos, `ESCARCHA ${target.frostLayers}/${FROST_LAYERS}`, '#bae6fd');
      return;
    }
    this.applyStatusEffect(target, 'freeze', FROZEN_TIME, source);
    // Fire, poison, ink or sparks on the rival react with the ice instead of letting it set.
    if (target.activeStatus !== 'freeze') {
      this.clearFrost(target);
      return;
    }
    target.frozenTimer = FROZEN_TIME;
    target.frostImmuneTimer = FROZEN_TIME + FROST_IMMUNITY;
    target.combatState = CombatState.HITSTUN;
    target.stateTimer = FROZEN_TIME;
    target.heavyChargeTimer = 0;
    target.pendingStrike = null;
    target.attackAnimTimer = 0;
    target.rig.heavyChargeAura.visible = false;
    target.vel.set(0, Math.min(0, target.vel.y), 0);
  }

  private applySquash(f: FighterEntity, x: number, y: number, z: number): void {
    f.squashX = x;
    f.squashY = y;
    f.squashZ = z;
  }

  private triggerKillCam(impactPos: THREE.Vector3, variant: 'impact' | 'final' = 'impact'): void {
    // A decisive final KO may upgrade an ordinary impact camera already in progress.
    if (this.killCamActive) {
      if (variant === 'final' && this.killCamVariant !== 'final') {
        this.killCamVariant = 'final';
        this.killCamElapsedReal = 0;
        this.killCamImpactPos.copy(impactPos);
        this.timeScale = 0.12;
        this.postBanner('¡KO FINAL!', '#fbbf24');
      }
      return;
    }
    if (variant === 'impact' && this.killCamCooldown > 0) return;
    this.killCamActive = true;
    this.killCamVariant = variant;
    this.killCamElapsedReal = 0;
    this.killCamImpactPos.copy(impactPos);
    this.timeScale = variant === 'final' ? 0.12 : KILL_CAM_SLOW_SCALE;
    this.screenShake = variant === 'final' ? 1.15 : 1.0;
    this.sound.playKillCam();
    this.triggerImpactFlash(variant === 'final' ? '#fbbf24' : '#fef08a');
    this.spawnShockRing(impactPos, variant === 'final' ? 0xffa500 : 0xffd166, variant === 'final' ? 9.2 : 7.2, 0.48);
    this.postBanner(variant === 'final' ? '¡KO FINAL!' : 'KILL CAM!', variant === 'final' ? '#fbbf24' : '#ff6b4a');
  }

  private updateKillCam(realDelta: number): void {
    if (this.ultimateActive) {
      this.ultimateTimer += realDelta;
      if (!this.ultimateTriggered && this.ultimateCaster?.species.speciesId === 'abyss_kraken') {
        this.updateWhirlpool(this.ultimateCaster, realDelta);
      }
      if (!this.ultimateTriggered && this.ultimateTimer >= 0.36 && this.ultimateCaster) {
        this.ultimateTriggered = true;
        this.executeUltimateEffect(this.ultimateCaster);
      }
      if (this.ultimateTimer >= 0.52) {
        const t = THREE.MathUtils.clamp((this.ultimateTimer - 0.52) / 0.28, 0, 1);
        this.timeScale = THREE.MathUtils.lerp(0.18, 1.0, t);
      }
      if (this.ultimateTimer >= 0.82) {
        this.ultimateActive = false;
        if (this.ultimateCaster) {
          const caster = this.ultimateCaster;
          this.ultimateCaster = null;
          this.syncFighterInvulnerability(caster);
        }
        if (!this.killCamActive && !this.koSlowMoActive) this.timeScale = 1.0;
      }
      return;
    }

    if (this.finisherSlowMoActive) {
      this.finisherSlowMoTimer += realDelta;
      const dur = 0.85;
      if (this.finisherSlowMoTimer >= dur * 0.55) {
        const t = THREE.MathUtils.clamp((this.finisherSlowMoTimer - dur * 0.55) / (dur * 0.45), 0, 1);
        this.timeScale = THREE.MathUtils.lerp(0.18, 1.0, t);
      }
      if (this.finisherSlowMoTimer >= dur) {
        this.finisherSlowMoActive = false;
        if (!this.killCamActive && !this.koSlowMoActive) this.timeScale = 1.0;
      }
      return;
    }

    if (this.koSlowMoActive) {
      this.koSlowMoTimer += realDelta;
      const dur = 1.1;
      if (this.koSlowMoTimer >= dur * 0.55) {
        const t = THREE.MathUtils.clamp((this.koSlowMoTimer - dur * 0.55) / (dur * 0.45), 0, 1);
        this.timeScale = THREE.MathUtils.lerp(0.22, 1.0, t);
      }
      if (this.koSlowMoTimer >= dur) {
        this.koSlowMoActive = false;
        if (!this.killCamActive) this.timeScale = 1.0;
      }
      return;
    }

    if (this.clashSlowMoActive) {
      this.clashSlowMoTimer += realDelta;
      const dur = 0.55;
      if (this.clashSlowMoTimer >= dur * 0.45) {
        const t = THREE.MathUtils.clamp((this.clashSlowMoTimer - dur * 0.45) / (dur * 0.55), 0, 1);
        this.timeScale = THREE.MathUtils.lerp(0.22, 1.0, t);
      }
      if (this.clashSlowMoTimer >= dur) {
        this.clashSlowMoActive = false;
        if (!this.killCamActive && !this.koSlowMoActive) this.timeScale = 1.0;
      }
      return;
    }

    if (!this.killCamActive) return;
    this.killCamElapsedReal += realDelta;
    const duration = this.killCamVariant === 'final' ? 1.35 : KILL_CAM_REAL_DURATION;
    const slowScale = this.killCamVariant === 'final' ? 0.12 : KILL_CAM_SLOW_SCALE;
    const blendStart = duration * 0.72;
    if (this.killCamElapsedReal >= blendStart) {
      const t = THREE.MathUtils.clamp(
        (this.killCamElapsedReal - blendStart) / (duration - blendStart),
        0,
        1
      );
      this.timeScale = THREE.MathUtils.lerp(slowScale, 1.0, t);
    }
    if (this.killCamElapsedReal >= duration) {
      this.killCamActive = false;
      this.killCamCooldown = this.killCamVariant === 'final' ? 1.2 : 0.9;
      this.killCamVariant = 'impact';
      this.timeScale = 1.0;
    }
  }

  private addFury(f: FighterEntity, amount: number): void {
    const prev = f.furyMeter;
    f.furyMeter = THREE.MathUtils.clamp(f.furyMeter + amount, 0, 100);
    if (prev < 100 && f.furyMeter >= 100) {
      this.spawnShockRing(f.pos, new THREE.Color(f.species.accentColor).getHex(), 5.0, 0.35);
      this.spawnFloatingDamage(f.pos, '¡FURIA 100%!', f.species.accentColor);
      this.postBanner(
        f === this.me ? '¡FURIA LISTA! PULSA, O MANTÉN PARA EL RAYO' : `¡${f.species.monsterName.toUpperCase()} FURIA LISTA!`,
        f.species.accentColor
      );
    }
  }

  private triggerUltimate(f: FighterEntity): void {
    if (
      f.furyMeter < 100 ||
      this.ultimateActive ||
      f.combatState === CombatState.GRABBED ||
      f.combatState === CombatState.HANGING_ON_LEDGE
    ) {
      return;
    }
    f.furyMeter = 0;
    f.respawnInvulnTimer = 0;
    f.isInvulnerable = true;
    f.heavyChargeTimer = 0;
    // The scene runs at 0.18 speed and the blast comes 0.36 s later.
    this.beginStrike(f, 0.065, getKaijuMoves(f.species.speciesId).ultimateClip, null);
    f.rig.heavyChargeAura.visible = false;
    f.vel.set(0, 0, 0);
    f.attackPose = 'heavy';
    f.attackAnimDuration = 0.72;
    f.attackAnimTimer = 0.72;
    this.ultimateActive = true;
    this.ultimateTimer = 0;
    this.ultimateTriggered = false;
    this.ultimateCaster = f;
    this.timeScale = 0.18;
    this.screenShake = 0.85;
    this.applySquash(f, 1.32, 0.78, 1.32);

    const profile = CHARACTER_PROFILES[f.species.speciesId];
    f.currentMoveLabel = profile.ultimateName;
    this.sound.playKillCam();
    this.sound.playRoar(f.species.speciesId, 1.35);
    this.spawnShockRing(f.pos, new THREE.Color(f.species.primaryColor).getHex(), 9.2, 0.55);
    this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.8, f.pos.z), new THREE.Color(f.species.accentColor).getHex(), 20, 14, false);
    this.postBanner(`¡${profile.ultimateName.toUpperCase()}!`, f.species.accentColor);
    const { frost, ultimateReach: reach } = getKaijuMoves(f.species.speciesId);
    if (frost) {
      // Rivals caught without guard freeze before the blast.
      for (const other of this.getHostilesInRange(f, f.pos, reach)) {
        if (other.isInvulnerable || other.combatState === CombatState.SHIELDING || other.combatState === CombatState.PARRYING || other.combatState === CombatState.GRABBED) continue;
        other.frostImmuneTimer = 0;
        other.frostLayers = FROST_LAYERS - 1;
        this.addFrost(other, f);
      }
    }
  }

  private canStartFuryBeam(f: FighterEntity): boolean {
    return !this.ultimateActive && !f.grabTarget && f.snareTimer <= 0 && (
      f.combatState === CombatState.NORMAL || f.combatState === CombatState.SHIELDING ||
      f.combatState === CombatState.PARRYING || f.combatState === CombatState.DODGING
    );
  }

  private startFuryBeam(f: FighterEntity): void {
    const style = BEAM_STYLES[f.species.speciesId];
    f.furyHold = 0;
    f.combatState = CombatState.NORMAL;
    f.stateTimer = 0;
    f.guardHeld = false;
    f.heavyChargeTimer = 0;
    f.rig.heavyChargeAura.visible = false;
    f.meleeActiveTimer = 0;
    f.meteorActive = false;
    f.bufferedAttack = false;
    if (f.carryingRubble) {
      this.joltPrototype.releaseHeldObject(f.id);
      f.carryingRubble = false;
      f.rubbleMesh.visible = false;
    }
    this.cancelRespawnInvuln(f);
    f.beam = {
      phase: 'charge', timer: 0, target: this.findNearestEnemy(f), dir: new THREE.Vector3(Math.sin(f.yaw), 0, Math.cos(f.yaw)), length: 0,
      held: true, reached: new Set(), caught: new Set(), deflectedAt: null, tickTimer: 0, presses: 0, cpuPressTimer: 0.3,
    };
    this.beginStrike(f, BEAM_CHARGE, 'Roar_Threat', null);
    f.attackPose = 'jab';
    f.attackAnimDuration = BEAM_CHARGE + 0.5;
    f.currentMoveLabel = style.name;
    this.sound.playRoar(f.species.speciesId, 1.2);
    this.sound.playBeamCharge(BEAM_CHARGE);
    this.spawnShockRing(f.pos, style.edge, 5.5, 0.4);
    this.postBanner(`¡${style.name.toUpperCase()}!`, f.species.accentColor);
  }

  /** Once the pose of the shot has blended in. */
  private holdsBeamPose(f: FighterEntity): boolean {
    if (!f.beam || f.beam.phase === 'charge') return false;
    return (f.beam.phase === 'clash' ? this.beamClash?.timer ?? 0 : f.beam.timer) > 0.08;
  }

  private beamOrigin(f: FighterEntity, out: THREE.Vector3): THREE.Vector3 {
    return out.set(f.pos.x + Math.sin(f.yaw) * 1.5, f.pos.y + BEAM_STYLES[f.species.speciesId].height, f.pos.z + Math.cos(f.yaw) * 1.5);
  }

  /** Turns towards the target and points the beam at its chest. */
  private aimBeam(f: FighterEntity, beam: FuryBeam): void {
    const { target } = beam;
    f.yaw = Math.atan2(target.pos.x - f.pos.x, target.pos.z - f.pos.z);
    beam.dir.set(target.pos.x, target.pos.y + 1.6, target.pos.z).sub(this.beamOrigin(f, _vecB));
    // Someone right in front would leave it pointing backwards or straight down.
    if (beam.dir.x * Math.sin(f.yaw) + beam.dir.z * Math.cos(f.yaw) < 0.6) beam.dir.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
    beam.dir.normalize();
  }

  private updateFuryBeams(dt: number): void {
    if (this.beamClash) this.updateBeamClash(dt);
    this.inputManager.beamClash = this.beamClash !== null;
    for (const f of this.getLivingFighters()) {
      const { beam } = f;
      if (!beam) continue;
      // Any blow, grab or fall cuts it short. The fury is spent when the beam leaves, not before.
      if (f.combatState !== CombatState.NORMAL) {
        f.beam = null;
        f.attackAnimTimer = 0;
        continue;
      }
      f.attackAnimTimer = f.attackAnimDuration;
      if (beam.phase === 'clash') continue;
      f.vel.set(0, 0, 0);
      beam.timer += dt;
      if (beam.phase === 'charge') {
        this.aimBeam(f, beam);
        if (beam.timer >= BEAM_CHARGE) this.fireFuryBeam(f, beam);
      } else {
        this.advanceFuryBeam(f, beam, dt);
      }
    }
  }

  private fireFuryBeam(f: FighterEntity, beam: FuryBeam): void {
    beam.phase = 'fire';
    beam.timer = 0;
    beam.length = 1;
    f.furyMeter = 0;
    this.beginStrike(f, 0, BEAM_STYLES[f.species.speciesId].clip, null);
    this.sound.playBeamFire(BEAM_FIRE_MAX);
    this.screenShake = Math.max(this.screenShake, 0.7);
    this.triggerImpactFlash(f.species.accentColor);
    this.applySquash(f, 1.18, 0.86, 1.1);
    this.spawnShockRing(f.pos, BEAM_STYLES[f.species.speciesId].edge, 7, 0.4);
  }

  private advanceFuryBeam(f: FighterEntity, beam: FuryBeam, dt: number): void {
    const style = BEAM_STYLES[f.species.speciesId];
    const origin = this.beamOrigin(f, new THREE.Vector3());
    let reach = beam.deflectedAt ?? BEAM_RANGE;
    if (beam.dir.y < -0.01) {
      // Aimed down, it ends where it meets the arena floor.
      const toFloor = (origin.y - 0.1) / -beam.dir.y;
      const x = origin.x + beam.dir.x * toFloor;
      const z = origin.z + beam.dir.z * toFloor;
      if (origin.y > 0 && Math.abs(x) <= ARENA_HALF_W && Math.abs(z) <= ARENA_HALF_D) reach = Math.min(reach, toFloor);
    }
    beam.length = Math.min(reach, beam.length + style.speed * dt);
    beam.tickTimer -= dt;
    const ticks = beam.tickTimer <= 0;
    if (ticks) beam.tickTimer += 0.12;
    this.screenShake = Math.max(this.screenShake, 0.16);

    for (const other of this.getLivingFighters()) {
      if (!this.isHostile(f, other)) continue;
      const toOther = new THREE.Vector3(other.pos.x, other.pos.y + 1.5, other.pos.z).sub(origin);
      const along = toOther.dot(beam.dir);
      const aside = Math.sqrt(Math.max(0, toOther.lengthSq() - along * along));
      if (along < -0.8 || along > beam.length + 0.6 || aside > style.radius + 1.1 || other.isInvulnerable) {
        beam.caught.delete(other);
        continue;
      }
      if (other.beam && !this.beamClash) {
        this.startBeamClash(f, other);
        return;
      }
      const first = !beam.reached.has(other);
      beam.reached.add(other);
      if (other.combatState === CombatState.PARRYING && first && other.stateTimer >= PARRY_TIME - BEAM_DEFLECT_WINDOW) {
        this.deflectFuryBeam(beam, other, along);
        return;
      }
      if (other.combatState === CombatState.PARRYING || other.combatState === CombatState.SHIELDING) {
        // The guard holds the beam back while it lasts.
        beam.length = Math.min(beam.length, Math.max(1, along - 0.9));
        other.shieldHealth = Math.max(0, other.shieldHealth - BEAM_SHIELD_DRAIN * dt);
        if (ticks) this.spawnBurst(_vecA.copy(origin).addScaledVector(beam.dir, beam.length), 0x4db8ff, 5, 9, false);
        if (other.shieldHealth <= 0) this.triggerShieldBreak(other);
        continue;
      }
      if (other.combatState === CombatState.SHIELD_BROKEN) continue;
      if (first) {
        // An ordinary hit, so grabs, held rubble, frost and staggers answer as they always do.
        this.applyKaijuHit(other, 3, 3, 0.05, beam.dir, f, style.name, 1);
      }
      beam.caught.add(other);
      other.combatState = CombatState.HITSTUN;
      other.stateTimer = Math.max(other.stateTimer, 0.2);
      other.vel.set(beam.dir.x * 3.5, 0, beam.dir.z * 3.5);
      if (ticks && !first) {
        const damage = style.damagePerSecond * 0.12 * (f.species.attackPower ?? 1) * (other.shieldBuffTimer > 0 ? 0.65 : 1);
        other.damagePercent = Math.min(999, other.damagePercent + damage);
        if (f === this.me) this.playerDamageDealt += damage;
        else this.enemyDamageDealt += damage;
        other.hitFlashTimer = 0.05;
        this.spawnBurst(_vecA.set(other.pos.x, other.pos.y + 1.6, other.pos.z), style.edge, 5, 11, false);
      }
    }

    if (ticks) {
      for (let d = 3; d < beam.length; d += 4) {
        this.damageNearbyProps(_vecA.copy(origin).addScaledVector(beam.dir, d), style.radius + 0.6, 14, _vecC.set(beam.dir.x, 0, beam.dir.z));
      }
    }
    if (beam.timer >= BEAM_FIRE_MAX || (beam.timer >= BEAM_FIRE_MIN && !beam.held)) this.endFuryBeam(f, beam);
  }

  /** The last push launches whoever is still inside. */
  private endFuryBeam(f: FighterEntity, beam: FuryBeam): void {
    const style = BEAM_STYLES[f.species.speciesId];
    f.beam = null;
    f.attackAnimTimer = Math.min(f.attackAnimTimer, 0.2);
    f.attackCooldown = Math.max(f.attackCooldown, 0.25);
    for (const other of beam.caught) {
      if (other.eliminated || other.combatState !== CombatState.HITSTUN) continue;
      const dir = new THREE.Vector3(beam.dir.x, 0, beam.dir.z).normalize().setY(0.55).normalize();
      this.applyKaijuHit(other, style.damage, style.knockback, 1.25, dir, f, style.name, 1);
      if (style.status) this.applyStatusEffect(other, style.status, style.statusTime, f);
      this.registerComboHit(f);
      this.sound.playExplosion();
      this.spawnShockRing(other.pos, style.edge, 7, 0.4);
    }
  }

  private deflectFuryBeam(beam: FuryBeam, by: FighterEntity, along: number): void {
    beam.deflectedAt = beam.length = Math.max(1, along - 0.9);
    beam.timer = Math.max(beam.timer, BEAM_FIRE_MAX - 0.6);
    beam.held = true;
    this.addFury(by, 25);
    this.sound.playParry();
    this.screenShake = Math.max(this.screenShake, 0.6);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
    this.triggerImpactFlash('#fde047');
    this.spawnShockRing(by.pos, 0xffe066, 7.5, 0.4);
    this.spawnFloatingDamage(by.pos, '¡DESVÍO!', '#fde047');
    this.postBanner('¡DESVÍO PERFECTO!', '#fde047');
    if (by === this.me) {
      this.progress.successfulParries += 1;
      saveProgress(this.progress);
    }
  }

  private startBeamClash(first: FighterEntity, second: FighterEntity): void {
    this.beamClash = { first, second, timer: 0, front: 0.5 };
    for (const [f, rival] of [[first, second], [second, first]]) {
      const beam = f.beam!;
      if (beam.phase === 'charge') this.beginStrike(f, 0, BEAM_STYLES[f.species.speciesId].clip, null);
      beam.caught.clear();
      beam.phase = 'clash';
      beam.target = rival;
      beam.presses = 0;
      f.furyMeter = 0;
    }
    this.sound.playClash();
    this.sound.playBeamFire(CLASH_TIME);
    this.screenShake = 1;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.09);
    this.triggerImpactFlash('#ffffff');
  }

  private updateBeamClash(dt: number): void {
    const clash = this.beamClash!;
    const { first, second } = clash;
    if (first.beam?.phase !== 'clash' || second.beam?.phase !== 'clash' || first.eliminated || second.eliminated) {
      // One of them was carried out of the arena: the other's beam simply dies away.
      for (const f of [first, second]) if (f.beam?.phase === 'clash') f.beam = null;
      this.beamClash = null;
      return;
    }
    clash.timer += dt;
    clash.front += (clashFront(first.beam.presses, second.beam.presses) - clash.front) * at60(0.14, dt);
    const apart = Math.hypot(second.pos.x - first.pos.x, second.pos.z - first.pos.z);
    for (const f of [first, second]) {
      // Nothing else touches them until it is settled.
      f.tempInvulnTimer = Math.max(f.tempInvulnTimer, 0.1);
      this.syncFighterInvulnerability(f);
      this.aimBeam(f, f.beam!);
      const back = _vecC.set(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
      const room = Math.abs(f.pos.x + back.x * 2) < ARENA_HALF_W && Math.abs(f.pos.z + back.z * 2) < ARENA_HALF_D;
      f.vel.copy(back).multiplyScalar(apart < CLASH_DISTANCE && room ? 5 : 0);
    }
    const span = this.beamOrigin(first, new THREE.Vector3()).distanceTo(this.beamOrigin(second, _vecA));
    first.beam.length = span * clash.front;
    second.beam.length = span * (1 - clash.front);
    this.screenShake = Math.max(this.screenShake, 0.14 + 0.2 * (clash.timer / CLASH_TIME));
    if (clash.timer >= CLASH_TIME) this.settleBeamClash(first, first.beam, second, second.beam);
  }

  private settleBeamClash(first: FighterEntity, firstBeam: FuryBeam, second: FighterEntity, secondBeam: FuryBeam): void {
    this.beamClash = null;
    const meeting = this.beamOrigin(first, new THREE.Vector3()).addScaledVector(firstBeam.dir, firstBeam.length);
    const tie = firstBeam.presses === secondBeam.presses;
    const [winner, beam, loser] = firstBeam.presses > secondBeam.presses ? [first, firstBeam, second] : [second, secondBeam, first];
    for (const f of [first, second]) {
      f.beam = null;
      f.attackAnimTimer = 0.2;
      f.tempInvulnTimer = 0;
      f.respawnInvulnTimer = 0;
      this.syncFighterInvulnerability(f);
    }
    const strike = (by: FighterEntity, hit: FighterEntity, damage: number, knockback: number) => {
      const style = BEAM_STYLES[by.species.speciesId];
      const dir = new THREE.Vector3(hit.pos.x - by.pos.x, 0, hit.pos.z - by.pos.z).normalize().setY(0.5).normalize();
      this.applyKaijuHit(hit, damage, knockback, 1.3, dir, by, 'Choque de Rayos', 1);
      if (!tie && style.status) this.applyStatusEffect(hit, style.status, style.statusTime, by);
      this.spawnShockRing(hit.pos, style.edge, 10, 0.55);
    };
    if (tie) {
      strike(first, second, CLASH_TIE_DAMAGE, 17);
      strike(second, first, CLASH_TIE_DAMAGE, 17);
      this.postBanner('¡EMPATE DE RAYOS!', '#fef08a');
    } else {
      strike(winner, loser, CLASH_WIN_DAMAGE, 23);
      // Its beam runs on through the loser for a moment.
      winner.beam = beam;
      beam.phase = 'fire';
      beam.timer = BEAM_FIRE_MAX - 0.5;
      beam.held = true;
      beam.reached.add(loser);
      loser.tempInvulnTimer = 0.55;
      this.syncFighterInvulnerability(loser);
      this.postBanner(`¡${winner.species.monsterName.toUpperCase()} GANA EL CHOQUE!`, winner.species.accentColor);
    }
    this.sound.playExplosion();
    this.sound.playKillCam();
    this.screenShake = 1.1;
    this.triggerImpactFlash('#ffffff');
    this.spawnShockRing(meeting, 0xffffff, 12, 0.6);
    this.spawnSmokePlume(meeting, 0x94a3b8, 10, 2.2, 7, 3, 1.4);
  }

  /** What the CPU does about a beam aimed at it: answers with its own, turns it away, or gets out of the way. */
  private cpuAnswersBeam(ai: FighterEntity, parryChance: number): boolean {
    const shooter = this.getLivingFighters().find((o) => o.beam && o.beam.phase !== 'clash' && o.beam.target === ai && this.isHostile(ai, o));
    if (!shooter?.beam) return false;
    const { beam } = shooter;
    if (ai.aiSeenBeam !== beam) {
      if (beam.phase === 'charge' && beam.timer < 0.3) return false;
      ai.aiSeenBeam = beam;
      const roll = Math.random();
      ai.aiBeamPlan = ai.furyMeter >= 100 && !this.ultimateActive && roll < 0.35 + parryChance ? 'clash'
        : Math.random() < parryChance * 0.4 ? 'deflect'
          : Math.random() < 0.3 + parryChance ? 'dodge' : 'none';
    }
    if (ai.aiBeamPlan === 'clash') {
      ai.aiBeamPlan = 'none';
      if (this.canStartFuryBeam(ai)) this.startFuryBeam(ai);
      return true;
    }
    if (beam.phase !== 'fire' || beam.deflectedAt !== null) return false;
    const { speed, radius } = BEAM_STYLES[shooter.species.speciesId];
    const arrival = (ai.pos.distanceTo(shooter.pos) - 2 - beam.length) / speed;
    if (ai.aiBeamPlan === 'deflect' && ai.isOnFloor && arrival < 0.06) {
      ai.aiBeamPlan = 'none';
      this.raiseCpuGuard(ai, 0.6, true);
      return true;
    }
    if (ai.aiBeamPlan === 'dodge' && arrival < 0.12) {
      ai.aiBeamPlan = 'none';
      const side = (ai.pos.x - shooter.pos.x) * beam.dir.z - (ai.pos.z - shooter.pos.z) * beam.dir.x > -radius * 0.2 ? 1 : -1;
      this.performDodge(ai, beam.dir.z * side, -beam.dir.x * side, false);
      return true;
    }
    return false;
  }

  /** `first` is whoever stands further left, which is also left on screen. */
  private describeBeamClash(me: FighterEntity): GameSnapshot['beamClash'] {
    if (!this.beamClash) return null;
    const { first, second, timer, front } = this.beamClash;
    const side = (f: FighterEntity) => ({
      name: f.species.monsterName,
      color: `#${BEAM_STYLES[f.species.speciesId].edge.toString(16).padStart(6, '0')}`,
      presses: f.beam?.presses ?? 0,
    });
    const swap = first.pos.x > second.pos.x;
    return {
      remaining: Math.max(0, CLASH_TIME - timer),
      front: swap ? 1 - front : front,
      first: side(swap ? second : first),
      second: side(swap ? first : second),
      mine: first === me || second === me || this.gameMode === 'local_2p',
    };
  }

  private drawFuryBeams(): void {
    const segments: BeamSegment[] = [];
    const stars: BeamStar[] = [];
    if (this.phase === 'playing') {
      for (const f of this.getLivingFighters()) {
        const { beam } = f;
        if (!beam) continue;
        const style = BEAM_STYLES[f.species.speciesId];
        const from = this.beamOrigin(f, new THREE.Vector3());
        const pulse = 1 + Math.sin(this.elapsedClock * 40) * 0.06;
        if (beam.phase === 'charge') {
          const t = Math.min(1, beam.timer / BEAM_CHARGE);
          stars.push({ at: from, size: (0.8 + t * 3.4) * pulse, spikes: 0.25 + t * 0.35, style });
          this.gatherBeamEnergy(from, style.edge);
          continue;
        }
        const ending = beam.phase === 'fire' ? Math.min(1, (BEAM_FIRE_MAX - beam.timer) / 0.12 + 0.15) : 1;
        // In a clash whoever is ahead has the thicker beam.
        const push = beam.phase === 'clash' && this.beamClash
          ? 0.75 + 0.9 * (this.beamClash.first === f ? this.beamClash.front : 1 - this.beamClash.front) - 0.2 : 1;
        const width = style.radius * ending * push * pulse;
        const tip = from.clone().addScaledVector(beam.dir, beam.length);
        segments.push({ from, dir: beam.dir, length: beam.length, width, style });
        stars.push({ at: from, size: style.radius * 4.2 * ending * pulse, spikes: 0.45, style });
        if (beam.deflectedAt !== null && beam.length >= beam.deflectedAt) {
          const away = beam.dir.clone().multiplyScalar(0.35).setY(1).normalize();
          segments.push({ from: tip, dir: away, length: 30, width, style });
          stars.push({ at: tip, size: style.radius * 6, spikes: 0.7, style });
        } else if (beam.phase === 'fire' && (beam.caught.size > 0 || beam.length < BEAM_RANGE - 1)) {
          stars.push({ at: tip, size: style.radius * 4.6 * pulse, spikes: 0.6, style });
        }
      }
      if (this.beamClash) {
        const { first, second, timer } = this.beamClash;
        const at = this.beamOrigin(first, new THREE.Vector3()).addScaledVector(first.beam!.dir, first.beam!.length);
        stars.push({
          at, size: 8 + 3.5 * (timer / CLASH_TIME) + Math.sin(this.elapsedClock * 31) * 0.5, spikes: 0.75,
          style: BEAM_STYLES[first.species.speciesId], other: BEAM_STYLES[second.species.speciesId], towards: first.pos,
        });
        if (Math.random() < 0.35) this.spawnBurst(at, Math.random() < 0.5 ? BEAM_STYLES[first.species.speciesId].edge : BEAM_STYLES[second.species.speciesId].edge, 3, 14, false);
      }
    }
    this.beamVisuals.draw(segments, stars, this.elapsedClock, this.camera);
  }

  /** Sparks that fall into the ball while it grows. */
  private gatherBeamEnergy(at: THREE.Vector3, color: number): void {
    if (this.particles.length >= 200) return;
    const mesh = new THREE.Object3D();
    const out = new THREE.Vector3().randomDirection().multiplyScalar(3.2);
    mesh.position.copy(at).add(out);
    this.particles.push({
      mesh, color: new THREE.Color(color), kind: 'glow', variant: 0, vel: out.multiplyScalar(-1 / 0.32), rotVel: new THREE.Vector3(), life: 0, maxLife: 0.32,
      scaleStart: 0.9, scaleEnd: 0.3, gravityScale: 0,
    });
  }

  private executeUltimateEffect(f: FighterEntity): void {
    const reach = getKaijuMoves(f.species.speciesId).ultimateReach;
    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const kbBoost = f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BOOST_KNOCKBACK
      ? this.selectedMutation.magnitude
      : 1.0;
    const demoMult = f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BUILDING_DEMOLISHER
      ? this.selectedMutation.magnitude
      : 1.0;

    this.sound.playExplosion();
    this.screenShake = 1.0;
    this.triggerImpactFlash(f.species.accentColor);
    this.spawnAfterimage(f);
    this.spawnGroundDecal(f.pos.x, f.pos.z, f.species.speciesId === 'pyroclast' ? 'scorch' : 'crack', 7.4);
    this.spawnBouncingDebris(f.pos, f.species.speciesId === 'pyroclast' ? 0x3f261e : 0x64748b, 7);

    if (f.species.speciesId === 'pyroclast') {
      this.spawnShockRing(f.pos, 0xff4500, reach, 0.65);
      this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.5, f.pos.z), 0xff590d, 30, 18, false);
      this.spawnSmokePlume(f.pos, 0x374151, 10, 2.2, 7.6, 3.6, 1.8);
      this.spawnHeatHaze(f.pos, 9.5, 2.4, 0xff6a1a, 1.1);
      this.spawnSpeciesParticles(f.pos, 'pyroclast', 16);
      this.pushWaterRipple(f.pos.x, f.pos.z, 1.9);
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + f.yaw;
        this.spawnStatusZone(
          _vecA.set(f.pos.x + Math.sin(ang) * 5.2, f.pos.y, f.pos.z + Math.cos(ang) * 5.2),
          f,
          'lava'
        );
      }
      this.damageNearbyProps(f.pos, reach, 180.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
      for (const other of this.getHostilesInRange(f, f.pos, reach)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.68, other.pos.z - f.pos.z).normalize();
        other.respawnInvulnTimer = 0;
        other.tempInvulnTimer = 0;
        other.isInvulnerable = false;
        this.applyKaijuHit(other, 28.0, 18.0, 1.25 * kbBoost, dir, f, 'Cataclismo Volcánico', 1.6, this.resolveFighterContact(_vecA.set(f.pos.x, f.pos.y + 1.55, f.pos.z), other));
        this.applyStatusEffect(other, 'burn', 4.5);
        this.registerComboHit(f);
      }
    } else if (f.species.speciesId === 'mecha_kong') {
      this.spawnShockRing(f.pos, 0x38bdf8, reach, 0.62);
      this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.8, f.pos.z), 0x7ce8ff, 30, 17, false);
      this.spawnSpeciesParticles(f.pos, 'mecha_kong', 18);
      this.pushWaterRipple(f.pos.x, f.pos.z, 1.8);
      this.damageNearbyProps(f.pos, reach, 150.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
      for (const other of this.getHostilesInRange(f, f.pos, reach)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.55, other.pos.z - f.pos.z).normalize();
        other.respawnInvulnTimer = 0;
        other.tempInvulnTimer = 0;
        other.isInvulnerable = false;
        this.applyKaijuHit(other, 30.0, 25.0, 1.52 * kbBoost, dir, f, 'Pulso EMP Gigante', 6.0, this.resolveFighterContact(_vecA.set(f.pos.x, f.pos.y + 1.55, f.pos.z), other));
        this.applyStatusEffect(other, 'shock', 2.2);
        this.registerComboHit(f);
      }
    } else if (f.species.speciesId === 'bramble_titan') {
      this.spawnShockRing(f.pos, 0x33e64d, reach, 0.62);
      this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.4, f.pos.z), 0x4dff6b, 26, 14, false);
      this.spawnSmokePlume(f.pos, 0x22c55e, 10, 2.0, 6.4, 1.9, 1.7);
      this.spawnSpeciesParticles(f.pos, 'bramble_titan', 16);
      this.pushWaterRipple(f.pos.x, f.pos.z, 1.6);
      // Cleanse & heal self -12% damage
      f.damagePercent = Math.max(0, f.damagePercent - 12);
      f.activeStatus = null;
      this.spawnFloatingDamage(f.pos, '-12% CURA', '#4ade80');
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + f.yaw;
        this.spawnStatusZone(
          _vecA.set(f.pos.x + Math.sin(ang) * 5.0, f.pos.y, f.pos.z + Math.cos(ang) * 5.0),
          f,
          'spores'
        );
      }
      // The forest grows in two rings, the outer one a little later.
      for (let i = 0; i < 16; i++) {
        const outer = i >= 6;
        const ang = f.yaw + (outer ? (i - 6) / 10 : i / 6) * Math.PI * 2 + Math.sin(i * 4.7) * 0.2;
        const ring = outer ? reach - 0.8 : 4.6;
        this.spawnRootSpike(f.pos.x + Math.sin(ang) * ring, f.pos.y, f.pos.z + Math.cos(ang) * ring, outer ? 1.9 : 1.5, outer ? 0.12 : 0);
      }
      this.damageNearbyProps(f.pos, reach, 140.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
      for (const other of this.getHostilesInRange(f, f.pos, reach)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.62, other.pos.z - f.pos.z).normalize();
        other.respawnInvulnTimer = 0;
        other.tempInvulnTimer = 0;
        other.isInvulnerable = false;
        this.applyKaijuHit(other, 22.0, 18.0, 1.15 * kbBoost, dir, f, 'Bosque Abisal', 1.5, this.resolveFighterContact(_vecA.set(f.pos.x, f.pos.y + 1.5, f.pos.z), other));
        this.applyStatusEffect(other, 'poison', 4.5);
        this.registerComboHit(f);
      }
    } else if (f.species.speciesId === 'frost_yeti') {
      // Era Glacial: the howl already froze the rivals (triggerUltimate); now the blast shatters them.
      this.spawnShockRing(f.pos, 0x7dd3fc, reach, 0.68);
      this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.8, f.pos.z), 0xe0f2fe, 32, 18, false);
      this.spawnSmokePlume(f.pos, 0xbae6fd, 12, 2.2, 7.6, 2.1, 1.8);
      this.spawnSpeciesParticles(f.pos, 'frost_yeti', 20);
      this.pushWaterRipple(f.pos.x, f.pos.z, 2.0);
      this.damageNearbyProps(f.pos, reach, 165.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
      for (const other of this.getHostilesInRange(f, f.pos, reach)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.68, other.pos.z - f.pos.z).normalize();
        other.respawnInvulnTimer = 0;
        other.tempInvulnTimer = 0;
        other.isInvulnerable = false;
        this.applyKaijuHit(other, 21.0, 20.0, 1.25 * kbBoost, dir, f, 'Era Glacial', 2.2, this.resolveFighterContact(_vecA.set(f.pos.x, f.pos.y + 1.65, f.pos.z), other));
        this.registerComboHit(f);
      }
    } else if (f.species.speciesId === 'abyss_kraken') {
      // Furia del Abismo: the whirlpool already dragged rivals in (updateWhirlpool); now it bursts.
      this.spawnShockRing(f.pos, 0xc084fc, reach, 0.65);
      this.spawnShockRing(f.pos, 0x38bdf8, reach * 0.7, 0.45);
      this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.6, f.pos.z), 0xc084fc, 30, 16, false);
      this.spawnSmokePlume(f.pos, 0x6b21a8, 10, 2.0, 7.0, 2.2, 1.8);
      this.spawnSpeciesParticles(f.pos, 'abyss_kraken', 18);
      this.pushWaterRipple(f.pos.x, f.pos.z, 2.0);
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * Math.PI * 2 + f.yaw;
        this.spawnStatusZone(
          _vecA.set(f.pos.x + Math.sin(ang) * 4.8, f.pos.y, f.pos.z + Math.cos(ang) * 4.8),
          f,
          'ink'
        );
      }
      this.damageNearbyProps(f.pos, reach, 155.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
      for (const other of this.getHostilesInRange(f, f.pos, reach)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.58, other.pos.z - f.pos.z).normalize();
        other.respawnInvulnTimer = 0;
        other.tempInvulnTimer = 0;
        other.isInvulnerable = false;
        this.applyKaijuHit(other, 33.0, 23.0, 1.44 * kbBoost, dir, f, 'Furia del Abismo', 1.8, this.resolveFighterContact(_vecA.set(f.pos.x, f.pos.y + 1.45, f.pos.z), other));
        this.applyStatusEffect(other, 'ink', 4.0, f);
        this.registerComboHit(f);
      }
    } else {
      // Cyber-Drake: sonic boom around the takeoff point + 5-orb plasma fan + forward burst
      this.spawnShockRing(f.pos, 0x1af2ff, reach, 0.52);
      f.vel.set(fwdX * 14.0, 4.5, fwdZ * 14.0);
      f.isOnFloor = false;
      for (const other of this.getHostilesInRange(f, f.pos, reach)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.58, other.pos.z - f.pos.z).normalize();
        other.respawnInvulnTimer = 0;
        other.tempInvulnTimer = 0;
        other.isInvulnerable = false;
        this.applyKaijuHit(other, 26.0, 23.0, 1.44 * kbBoost, dir, f, 'Barrage Hiper-Sónico', 1.5, this.resolveFighterContact(_vecA.set(f.pos.x, f.pos.y + 1.55, f.pos.z), other));
        this.registerComboHit(f);
      }
      const origin = new THREE.Vector3(f.pos.x + fwdX * 2.0, f.pos.y + 1.8, f.pos.z + fwdZ * 2.0);
      for (let i = -2; i <= 2; i++) {
        const spread = i * 0.14;
        const dx = Math.sin(f.yaw + spread);
        const dz = Math.cos(f.yaw + spread);
        const mesh = createProjectileVisual('cyber_drake', this.effectModels, this.getActiveEnvMap(), 1.5);
        this.scene.add(mesh);
        this.addProjectile({
          mesh,
          pos: origin.clone(),
          vel: new THREE.Vector3(dx * 30.0, 0.6, dz * 30.0),
          gravityScale: 0,
          damage: 11.5,
          knockback: 16.5,
          shieldMult: 1.4,
          radius: 0.95,
          shooter: f,
          speciesId: 'cyber_drake',
          deflectCount: 0,
          // The orbs die out just past the blast instead of crossing the arena.
          life: reach / 30.0,
        });
      }
    }
  }

  private findNearestRubble(f: FighterEntity): BuiltStructure | null {
    if (!this.biome) return null;
    let best: BuiltStructure | null = null;
    let bestDist = Infinity;
    for (const s of this.biome.structures) {
      if (s.collapseState !== 'rubble' || s.rubbleChunksLeft <= 0) continue;
      const d = Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z);
      if (d <= s.rubbleRadius + 3.4 && d < bestDist) {
        best = s;
        bestDist = d;
      }
    }
    return best;
  }

  private pickupRubble(f: FighterEntity, s: BuiltStructure): void {
    this.getJoltHandPose(f, _joltWorldPosition, _joltWorldQuaternion);
    const objectContact = _vecA.set(s.pos.x, s.rubbleHeight + 0.5, s.pos.z);
    if (!isObjectWithinGrabReach(_joltWorldPosition, objectContact, f.species.speciesId)) return;
    s.rubbleChunksLeft -= 1;
    f.carryingRubble = true;
    f.rubbleThrowPending = false;
    f.rubbleThrowInheritedVelocity.set(0, 0, 0);
    f.rubbleMesh.visible = true;

    const carryBone = (f.pyroclastRuntime ?? f.productionRuntime)?.getRubbleCarryAnchorBone();
    if (carryBone) {
      // The remodeled Pyroclast uses the animated Chest frame as the carry
      // socket. Its local offset centers the rock in front of the sternum while
      // the right hand/fingers meet the near-right face instead of placing the
      // entire boulder at the laterally displaced wrist origin.
      carryBone.add(f.rubbleMesh);
      f.rubbleMesh.position.set(0.18, -0.72, 0.68);
      f.rubbleMesh.quaternion.identity();
    } else {
      // Older/procedural Kaijus keep the accepted overhead carry presentation,
      // but the prop is centered on bodyGroup X=0 rather than the right arm.
      f.rig.bodyGroup.add(f.rubbleMesh);
      f.rubbleMesh.position.set(0, 3.35, 0.65);
      f.rubbleMesh.quaternion.identity();
    }
    f.currentMoveLabel = 'Escombro';
    this.beginStrike(f, 0, null, null);
    f.attackAnimDuration = 0.22;
    f.attackAnimTimer = 0.22;
    f.attackPose = 'grab';
    this.applySquash(f, 1.18, 0.85, 1.18);
    this.sound.playHit(0.65);
    this.spawnBurst(_vecA.set(s.pos.x, s.rubbleHeight + 0.5, s.pos.z), 0x9aa4b2, 10, 8, true);
    this.spawnFloatingDamage(f.pos, 'ESCOMBRO', '#fbbf24');
  }

  private throwRubble(f: FighterEntity, moveX: number, moveZ: number, upHeld: boolean): void {
    if (!f.carryingRubble || f.rubbleThrowPending) return;

    let tx = moveX;
    let tz = moveZ;
    const len = Math.hypot(tx, tz);
    if (len < 0.15) {
      tx = Math.sin(f.yaw);
      tz = Math.cos(f.yaw);
    } else {
      tx /= len;
      tz /= len;
    }
    f.rubbleThrowDirection.set(tx, 0, tz).normalize();
    f.yaw = Math.atan2(tx, tz);
    f.rubbleThrowUpHeld = upHeld;

    // Release optional Jolt ownership now, but keep the visible boulder parented
    // to its animated carry socket until the authored throw reaches extension.
    const physicalObjectPose = this.joltPrototype.releaseHeldObject(f.id);
    f.rubbleThrowInheritedVelocity.set(
      physicalObjectPose?.velocity.x ?? 0,
      physicalObjectPose?.velocity.y ?? 0,
      physicalObjectPose?.velocity.z ?? 0,
    );
    f.carryingRubble = false;
    f.rubbleThrowPending = true;
    f.rubbleMesh.visible = true;
    this.beginStrike(f, 0, null, null);
    f.attackAnimDuration = 0.72;
    f.attackAnimTimer = 0.72;
    f.attackPose = 'finisher';
    f.currentMoveLabel = 'Roca Lanzada';
    // The animation/performance layer now controls the lift, torso rotation and
    // two-handed extension. The prop detaches only in releasePendingRubbleThrow.
  }

  private syncPendingRubbleThrowProp(f: FighterEntity): void {
    if (!f.rubbleThrowPending || !(f.pyroclastRuntime ?? f.productionRuntime)?.getTwoHandWorldPosition(_joltWorldPosition)) return;
    const parent = f.rubbleMesh.parent;
    if (!parent) return;
    parent.updateWorldMatrix(true, false);
    parent.worldToLocal(_joltWorldPosition);
    f.rubbleMesh.position.copy(_joltWorldPosition);
    f.rubbleMesh.updateMatrix();
  }

  private releasePendingRubbleThrow(f: FighterEntity): void {
    if (!f.rubbleThrowPending) return;
    f.rubbleMesh.updateWorldMatrix(true, false);
    const origin = f.rubbleMesh.getWorldPosition(new THREE.Vector3());
    // Object3D.attach preserves the exact visible prop transform at release.
    this.scene.attach(f.rubbleMesh);
    f.rubbleMesh.visible = false;
    f.rubbleThrowPending = false;

    const tx = f.rubbleThrowDirection.x;
    const tz = f.rubbleThrowDirection.z;
    const inherited = f.rubbleThrowInheritedVelocity;
    const mesh = new THREE.Mesh(this.sharedBoulderGeo, this.createBoulderMaterial(0.08));
    mesh.scale.setScalar(this.boulderScale);
    mesh.position.copy(origin);
    mesh.castShadow = true;
    this.scene.add(mesh);

    this.addProjectile({
      mesh,
      pos: origin.clone(),
      vel: new THREE.Vector3(
        tx * 24.0 + inherited.x * 0.35,
        (f.rubbleThrowUpHeld ? 12.0 : 5.8) + inherited.y * 0.22,
        tz * 24.0 + inherited.z * 0.35,
      ),
      gravityScale: 0.72,
      damage: 22.0,
      knockback: 20.5,
      shieldMult: 1.5,
      radius: 1.15,
      shooter: f,
      speciesId: f.species.speciesId,
      deflectCount: 0,
      life: 3.4,
      isRubble: true,
    });

    inherited.set(0, 0, 0);
    this.applySquash(f, 0.9, 1.14, 1.14);
    this.sound.playBuildingCollapse();
    this.screenShake = Math.max(this.screenShake, 0.35);
    this.spawnBurst(origin, 0x9aa4b2, 8, 7, true);
  }

  private performDodge(f: FighterEntity, moveX = 0, moveZ = 0, isDashCancel = false): void {
    const DASH_COST = 35;
    if (f.dashEnergy < DASH_COST || f.snareTimer > 0) return;
    if (!f.isOnFloor && !f.canAirDodge) return;
    if (!f.isOnFloor) f.canAirDodge = false;
    f.dashEnergy = Math.max(0, f.dashEnergy - DASH_COST);
    f.combatState = CombatState.DODGING;
    if (isDashCancel) {
      f.attackCooldown = 0;
      f.attackAnimTimer = 0;
      f.meleeActiveTimer = 0;
      f.dashCancelWindow = 0;
      f.bufferedAttack = false;
    }
    const duration = f.isOnFloor ? 0.34 : 0.28;
    f.dodgeDuration = duration;
    f.dodgeTimer = duration;
    f.dashAttackBoostTimer = duration + 0.22;
    f.tempInvulnTimer = Math.max(f.tempInvulnTimer, duration * 0.82);
    f.stateTimer = duration;
    this.syncFighterInvulnerability(f);
    const inputLength = Math.hypot(moveX, moveZ);
    const directionX = inputLength > 0.18 ? moveX / inputLength : -Math.sin(f.yaw);
    const directionZ = inputLength > 0.18 ? moveZ / inputLength : -Math.cos(f.yaw);
    f.dodgeDirX = directionX;
    f.dodgeDirZ = directionZ;
    const rightX = Math.cos(f.yaw);
    const rightZ = -Math.sin(f.yaw);
    const forwardX = Math.sin(f.yaw);
    const forwardZ = Math.cos(f.yaw);
    const lateralIntent = directionX * rightX + directionZ * rightZ;
    const forwardIntent = directionX * forwardX + directionZ * forwardZ;
    if (Math.abs(lateralIntent) >= Math.abs(forwardIntent)) {
      f.dodgeDirection = lateralIntent < 0 ? 'left' : 'right';
    } else {
      f.dodgeDirection = forwardIntent >= 0 ? 'forward' : 'backward';
    }
    f.dodgeSide = lateralIntent < -0.12 ? -1 : 1;
    // Set an unmistakable dash burst velocity independent of the walk lerp.
    const dashSpeed = (f.isOnFloor
      ? Math.max(24.5, f.walkSpeed * 2.05)
      : Math.max(19.5, f.walkSpeed * 1.62)) * (isDashCancel ? 1.08 : 1.0);
    f.vel.x = directionX * dashSpeed;
    f.vel.z = directionZ * dashSpeed;
    if (!f.isOnFloor) {
      f.vel.y = Math.max(f.vel.y * 0.35, isDashCancel ? 3.8 : 1.8);
    }
    this.applySquash(f, 0.82, 0.92, 1.32);
    this.sound.playDodge();
    this.sound.playDashWind(f.species.speciesId, !f.isOnFloor);
    this.spawnShockRing(
      _vecA.set(f.pos.x, f.pos.y + 0.35, f.pos.z),
      isDashCancel ? 0xfacc15 : 0x38bdf8,
      isDashCancel ? 4.4 : 3.2,
      isDashCancel ? 0.28 : 0.22
    );
    this.spawnSmokePlume(_vecA.set(f.pos.x, f.pos.y + 0.25, f.pos.z), 0xbae6fd, 4, 0.9, 2.8, 0.7, 0.6);
    this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.0, f.pos.z), isDashCancel ? 0xfef08a : 0xcceeff, 8, 9, false);
    if (isDashCancel) {
      f.advantageLabel = 'DASH CANCEL';
      f.advantageTimer = 1.0;
      this.spawnFloatingDamage(_vecA.set(f.pos.x, f.pos.y + 2.2, f.pos.z), '¡DASH CANCEL!', '#fde047');
    }
  }

  private performAirRecovery(f: FighterEntity): void {
    if (f.snareTimer > 0) return;
    if (!canPerformAirRecovery({
      isOnFloor: f.isOnFloor,
      recoveryAvailable: f.recoveryAvailable,
      heavyChargeTimer: f.heavyChargeTimer,
      hasGrabTarget: Boolean(f.grabTarget),
    })) return;
    f.recoveryAvailable = false;
    f.recoveryAuraTimer = 0.45;
    this.beginStrike(f, 0, null, null);
    f.attackPose = 'recovery';
    f.attackAnimDuration = 0.42;
    f.attackAnimTimer = 0.42;
    f.currentMoveLabel = 'Recuperación';
    f.isOnFloor = false;

    const bonusLift = f.species.speciesId === 'cyber_drake' ? 3.2 : f.species.speciesId === 'pyroclast' ? 1.4 : 0;
    f.vel.y = Math.max(f.vel.y * 0.2, 0) + f.jumpVelocity * 1.18 + bonusLift;

    const toCenterX = -f.pos.x;
    const toCenterZ = -f.pos.z;
    const cLen = Math.hypot(toCenterX, toCenterZ);
    if (cLen > 2.5) {
      f.vel.x = THREE.MathUtils.lerp(f.vel.x, (toCenterX / cLen) * 14.0, 0.65);
      f.vel.z = THREE.MathUtils.lerp(f.vel.z, (toCenterZ / cLen) * 14.0, 0.65);
      f.yaw = Math.atan2(toCenterX / cLen, toCenterZ / cLen);
    }

    this.applySquash(f, 0.78, 1.32, 0.78);
    this.sound.playJump();
    this.spawnShockRing(f.pos, new THREE.Color(f.species.accentColor).getHex(), 4.6, 0.34);
    this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 0.5, f.pos.z), new THREE.Color(f.species.accentColor).getHex(), 12, 9, false);

    if (f.species.speciesId === 'pyroclast') {
      for (const other of this.getHostilesInRange(f, f.pos, 4.2)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.85, other.pos.z - f.pos.z).normalize();
        this.applyKaijuHit(other, 8.0, 11.0, 0.75, dir, f, 'Erupción', 1.0, this.resolveFighterContact(_vecA.set(f.pos.x, f.pos.y + 0.8, f.pos.z), other));
        this.applyStatusEffect(other, 'burn', 2.4);
      }
    }
    this.postBanner('¡RECUPERACIÓN!', f.species.accentColor);
  }

  /** Every attack starts here: `land` runs when the visible blow arrives. */
  private beginStrike(f: FighterEntity, delay: number, clip: string | null, land: (() => void) | null): void {
    f.attackSequence += 1;
    f.attackClip = clip;
    f.strikeDelay = delay;
    f.magnetTarget = null;
    f.hauledTargets = [];
    f.pendingStrike = land ? { timer: delay, land } : null;
  }

  private startHeavyAttack(f: FighterEntity): void {
    if (f.heavyCooldown > 0 || f.heavyChargeTimer > 0 || f.pendingStrike) return;
    f.heavyChargeTimer = HEAVY_CHARGE;
    f.heavyCooldown = 1.15;
    f.currentMoveLabel = 'Cargando Fuerte';
    f.attackPose = 'heavy';
    f.attackAnimDuration = HEAVY_CHARGE + 0.36;
    f.attackAnimTimer = f.attackAnimDuration;
    // releaseHeavyAttack lands the blow when the charge ends.
    this.beginStrike(f, HEAVY_CHARGE, getKaijuMoves(f.species.speciesId).heavyClip, null);
    f.rig.heavyChargeAura.visible = true;
    this.applySquash(f, 1.22, 0.76, 1.22);
    this.sound.playHeavyCharge();
  }

  private releaseHeavyAttack(f: FighterEntity): void {
    f.rig.heavyChargeAura.visible = false;
    f.attackCooldown = 0.42;
    f.rig.attackFlash.visible = true;

    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const kbBoost =
      f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BOOST_KNOCKBACK
        ? this.selectedMutation.magnitude
        : 1.0;
    const demoMult =
      f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BUILDING_DEMOLISHER
        ? this.selectedMutation.magnitude
        : 1.0;

    f.meleeActiveTimer = 0.28;
    f.meleePower = 1.8;
    this.spawnEnergyTrail(f.pos, f.yaw, new THREE.Color(f.species.accentColor).getHex(), 3.6, 0.28);

    // Unique heavy attack per Kaiju species
    if (f.species.speciesId === 'pyroclast') {
      // Erupción Tectónica: 360 radial seismic blast + burn + huge structure damage
      f.currentMoveLabel = 'Erupción Tectónica';
      const center = new THREE.Vector3(f.pos.x, f.pos.y + 0.5, f.pos.z);
      this.spawnShockRing(center, 0xff590d, 7.2, 0.38);
      this.spawnBurst(center, 0xff7b00, 18, 12, false);
      this.spawnSmokePlume(center, 0x4b5563, 7, 1.6, 5.2, 2.8, 1.3);
      this.spawnHeatHaze(center, 7.2, 1.7, 0xff8030, 0.95);
      this.spawnSpeciesParticles(center, 'pyroclast', 10);
      this.spawnGroundDecal(center.x, center.z, 'scorch', 5.8);
      this.pushWaterRipple(center.x, center.z, 1.45);
      this.sound.playExplosion();
      this.screenShake = Math.max(this.screenShake, 0.55);
      for (const other of this.getHostilesInRange(f, f.pos, 6.2)) {
        const dir = _vecC.set(other.pos.x - f.pos.x, 0.65, other.pos.z - f.pos.z);
        if (dir.lengthSq() < 0.01) dir.set(fwdX, 0.65, fwdZ);
        dir.normalize();
        this.applyKaijuHit(other, 22.0, 20.5, 1.38 * kbBoost, dir, f, 'Erupción Tectónica', 1.3, this.resolveFighterContact(center, other));
        this.applyStatusEffect(other, 'burn', 3.0);
        this.registerComboHit(f);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.072);
      }
      this.damageNearbyProps(center, 6.2, 85.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
      for (let i = 0; f.moltenTimer > 0 && i < 3; i++) {
        const ang = f.yaw + ((i - 1) * Math.PI) / 3;
        this.spawnStatusZone(_vecA.set(f.pos.x + Math.sin(ang) * 5, f.pos.y, f.pos.z + Math.cos(ang) * 5), f, 'lava');
      }
    } else if (f.species.speciesId === 'mecha_kong') {
      // Sobrecarga Sísmica: long electric lunge punch + shield shred + shock hitstun
      f.currentMoveLabel = 'Sobrecarga Sísmica';
      f.vel.x += fwdX * 14.5;
      f.vel.z += fwdZ * 14.5;
      const hitPos = new THREE.Vector3(f.pos.x + fwdX * 3.1, f.pos.y + 1.4, f.pos.z + fwdZ * 3.1);
      this.spawnShockRing(hitPos, 0x26a6ff, 5.4, 0.3);
      this.spawnBurst(hitPos, 0x7ce8ff, 14, 13, false);
      this.spawnGroundDecal(hitPos.x, hitPos.z, 'crack', 4.4);
      for (const other of this.getHostilesInRange(f, hitPos, 4.1, 1.35)) {
        const dir = _vecC.set(fwdX * 0.9, 0.44, fwdZ * 0.9).normalize();
        this.applyKaijuHit(other, 19.0, 19.0, 1.32 * kbBoost, dir, f, 'Sobrecarga Sísmica', 1.9, this.resolveFighterContact(hitPos, other));
        this.applyStatusEffect(other, 'shock', 1.1);
        other.stateTimer += 0.14; // Electric micro-paralysis hitstun bonus
        this.registerComboHit(f);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.068);
      }
      this.damageNearbyProps(hitPos, 4.2, 62.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
    } else if (f.species.speciesId === 'bramble_titan') {
      // Azote de Raíces: both hands go into the soil and roots burst out along a line; poisoned rivals are held.
      f.currentMoveLabel = 'Azote de Raíces';
      const hands = new THREE.Vector3(f.pos.x + fwdX * 2.2, f.pos.y + 0.4, f.pos.z + fwdZ * 2.2);
      this.spawnShockRing(hands, 0x33e64d, 4.6, 0.3);
      this.spawnBurst(hands, 0x8a6a45, 5, 8, true);
      this.sound.playWallSlam();
      this.screenShake = Math.max(this.screenShake, 0.4);
      this.rootWaves.push({
        owner: f, origin: f.pos.clone(), dirX: fwdX, dirZ: fwdZ, front: 1.2, nextSpike: 2, kbBoost, hit: new Set(),
        reach: getKaijuMoves(f.species.speciesId).rootReach * (this.isRooted(f) ? ROOTED_REACH : 1),
      });
      this.damageNearbyProps(hands, 4.5, 65.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
    } else if (f.species.speciesId === 'frost_yeti') {
      // Avalancha Polar: heavy glacial slam + crack decal + shock
      f.currentMoveLabel = 'Avalancha Polar';
      const hitPos = new THREE.Vector3(f.pos.x + fwdX * 3.0, f.pos.y + 0.9, f.pos.z + fwdZ * 3.0);
      this.spawnShockRing(hitPos, 0x7dd3fc, 6.4, 0.36);
      this.spawnBurst(hitPos, 0xe0f2fe, 18, 13, false);
      this.spawnSmokePlume(hitPos, 0xbae6fd, 7, 1.6, 4.8, 1.8, 1.2);
      this.spawnSpeciesParticles(hitPos, 'frost_yeti', 10);
      this.spawnGroundDecal(hitPos.x, hitPos.z, 'crack', 5.2);
      this.sound.playWallSlam();
      this.triggerImpactFlash('#bae6fd');
      for (const other of this.getHostilesInRange(f, hitPos, 4.6, 1.35)) {
        const dir = _vecC.set(fwdX * 0.8, 0.62, fwdZ * 0.8).normalize();
        this.applyKaijuHit(other, 17.0, 16.0, 1.15 * kbBoost, dir, f, 'Avalancha Polar', 1.65, this.resolveFighterContact(hitPos, other));
        this.registerComboHit(f, 17.0);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.072);
      }
      this.damageNearbyProps(hitPos, 5.2, 76.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
    } else if (f.species.speciesId === 'abyss_kraken') {
      // Tirón Abisal: the four tentacles shoot out, close on every rival ahead and haul them in.
      f.currentMoveLabel = 'Tirón Abisal';
      this.startAbyssalPull(f, kbBoost, demoMult);
    } else {
      // Cyber-Drake: Corte Supersónico dashing aerial/ground plasma slash
      f.currentMoveLabel = 'Corte Supersónico';
      f.vel.x += fwdX * 19.0;
      f.vel.z += fwdZ * 19.0;
      if (!f.isOnFloor) f.vel.y = Math.max(f.vel.y, 4.0);
      const hitPos = new THREE.Vector3(f.pos.x + fwdX * 3.2, f.pos.y + 1.5, f.pos.z + fwdZ * 3.2);
      this.spawnShockRing(hitPos, 0x1af2ff, 5.2, 0.25);
      this.spawnBurst(hitPos, 0x9ef6ff, 14, 15, false);
      for (const other of this.getHostilesInRange(f, hitPos, 4.0, 1.35)) {
        const dir = _vecC.set(fwdX * 0.9, 0.52, fwdZ * 0.9).normalize();
        this.applyKaijuHit(other, 17.5, 18.0, 1.28 * kbBoost, dir, f, 'Corte Supersónico', 1.25, this.resolveFighterContact(hitPos, other));
        this.registerComboHit(f);
        this.gainOverdrive(f);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.058);
      }
      this.damageNearbyProps(hitPos, 4.0, 56.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
    }

    this.applySquash(f, 0.86, 1.14, 1.26);
  }

  private performComboOrDirectionalAttack(
    f: FighterEntity,
    upHeld: boolean,
    downHeld: boolean,
    lateralHeld: boolean
  ): void {
    if (f.attackCooldown > 0 || f.pendingStrike) {
      f.bufferedAttack = true;
      f.bufferedUp = upHeld;
      f.bufferedDown = downHeld;
      f.bufferedLateral = lateralHeld;
      return;
    }

    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const isDashAttack = f.dashAttackBoostTimer > 0;
    if (isDashAttack) {
      f.dashAttackBoostTimer = 0;
      f.vel.x += fwdX * 8.5;
      f.vel.z += fwdZ * 8.5;
    }
    const kbBoost =
      f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BOOST_KNOCKBACK
        ? this.selectedMutation.magnitude
        : 1.0;
    const demoMult =
      f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BUILDING_DEMOLISHER
        ? this.selectedMutation.magnitude
        : 1.0;

    let dmg = 7.0;
    let baseKb = 7.5;
    let kbScale = 0.65;
    let shieldMult = 1.0;
    let range = 3.1;
    let moveName = 'Jab 1';
    let bldgDmg = 18.0;
    let hitstop = 0;
    const launchDir = _vecC.set(fwdX * 0.85, 0.35, fwdZ * 0.85).normalize();

    if (!f.isOnFloor) {
      if (downHeld) {
        moveName = 'Meteoro';
        f.attackPose = 'meteor';
        // The vertical button (up and down together) dives only while held; the CPU always dives.
        f.diveReady = upHeld;
        f.diveHits.clear();
        if (!upHeld) {
          f.meteorActive = true;
          f.vel.y = DIVE_SPEED;
        }
        f.attackCooldown = 0.44;
        f.attackAnimDuration = 0.34;
        f.attackAnimTimer = 0.34;
        dmg = 15.0;
        baseKb = 15.0;
        kbScale = 1.05;
        range = 3.5;
        bldgDmg = 42.0;
        hitstop = 0.06;
        launchDir.set(fwdX * 0.3, -0.92, fwdZ * 0.3).normalize();
      } else {
        moveName = 'Giro Aéreo';
        f.attackPose = 'airspin';
        f.attackCooldown = 0.34;
        f.attackAnimDuration = 0.28;
        f.attackAnimTimer = 0.28;
        dmg = 11.0;
        baseKb = 11.5;
        kbScale = 0.85;
        range = 3.6;
        bldgDmg = 24.0;
        launchDir.set(fwdX * 0.72, 0.62, fwdZ * 0.72).normalize();
      }
    } else if (upHeld) {
      moveName = 'Uppercut';
      f.attackPose = 'uppercut';
      f.attackCooldown = 0.36;
      f.attackAnimDuration = 0.28;
      f.attackAnimTimer = 0.28;
      dmg = 10.5;
      baseKb = 14.5;
      kbScale = 0.92;
      range = 3.25;
      bldgDmg = 25.0;
      hitstop = 0.04;
      this.applySquash(f, 0.86, 1.24, 0.86);
      launchDir.set(fwdX * 0.28, 0.96, fwdZ * 0.28).normalize();
    } else if (downHeld) {
      moveName = 'Barrido';
      f.attackPose = 'sweep';
      f.attackCooldown = 0.34;
      f.attackAnimDuration = 0.26;
      f.attackAnimTimer = 0.26;
      dmg = 9.5;
      baseKb = 10.0;
      kbScale = 0.72;
      shieldMult = 1.65;
      range = 3.4;
      bldgDmg = 24.0;
      this.applySquash(f, 1.2, 0.76, 1.15);
      launchDir.set(fwdX * 0.92, 0.22, fwdZ * 0.92).normalize();
    } else if (lateralHeld && f.comboStep === 0) {
      moveName = 'Embestida';
      f.attackPose = 'lunge';
      f.vel.x += fwdX * 12.0;
      f.vel.z += fwdZ * 12.0;
      f.attackCooldown = 0.38;
      f.attackAnimDuration = 0.28;
      f.attackAnimTimer = 0.28;
      dmg = 12.0;
      baseKb = 13.0;
      kbScale = 0.95;
      range = 3.5;
      bldgDmg = 34.0;
      hitstop = 0.045;
      this.applySquash(f, 0.85, 0.95, 1.24);
      launchDir.set(fwdX * 0.88, 0.48, fwdZ * 0.88).normalize();
    } else {
      if (f.comboStep === 0) {
        moveName = 'Jab 1';
        f.attackPose = 'jab';
        f.attackCooldown = 0.22;
        f.attackAnimDuration = 0.2;
        f.attackAnimTimer = 0.2;
        dmg = 7.0;
        baseKb = 6.8;
        kbScale = 0.55;
        bldgDmg = 18.0;
        f.comboStep = 1;
        f.comboResetTimer = 0.78;
      } else if (f.comboStep === 1) {
        moveName = 'Combo 2';
        f.attackPose = 'cross';
        f.vel.x += fwdX * 5.2;
        f.vel.z += fwdZ * 5.2;
        f.attackCooldown = 0.25;
        f.attackAnimDuration = 0.22;
        f.attackAnimTimer = 0.22;
        dmg = 9.0;
        baseKb = 8.5;
        kbScale = 0.7;
        bldgDmg = 26.0;
        f.comboStep = 2;
        f.comboResetTimer = 0.82;
      } else {
        moveName = 'Remate 3';
        f.attackPose = 'finisher';
        f.vel.x += fwdX * 9.0;
        f.vel.z += fwdZ * 9.0;
        f.attackCooldown = 0.4;
        f.attackAnimDuration = 0.32;
        f.attackAnimTimer = 0.32;
        dmg = 14.5;
        baseKb = 15.8;
        kbScale = 1.12;
        range = 3.6;
        bldgDmg = 45.0;
        hitstop = 0.055;
        this.applySquash(f, 0.86, 1.16, 1.24);
        launchDir.set(fwdX * 0.82, 0.58, fwdZ * 0.82).normalize();
        f.comboStep = 0;
        f.comboResetTimer = 0;
      }
    }

    const moves = getKaijuMoves(f.species.speciesId);
    dmg *= moves.damage;
    range *= moves.reach;
    f.attackCooldown /= moves.speed;
    f.attackAnimDuration /= moves.speed;
    f.attackAnimTimer = f.attackAnimDuration;
    f.currentMoveLabel = moveName;
    const strikeDir = launchDir.clone();
    this.beginStrike(f, STRIKE_DELAY[f.attackPose as StrikePose] / moves.speed, null, () => {
      f.rig.attackFlash.visible = true;
      f.meleeActiveTimer = 0.2;
      f.meleePower = f.attackPose === 'finisher' ? 1.5 : 1.0;
      this.spawnEnergyTrail(
        f.pos,
        f.yaw,
        new THREE.Color(f.species.accentColor).getHex(),
        f.attackPose === 'finisher' ? 3.2 : 2.2,
        f.attackPose === 'uppercut' ? -0.45 : 0.25
      );

      const attackHeight =
        f.attackPose === 'uppercut' ? 2.28 :
        f.attackPose === 'sweep' ? 0.62 :
        f.attackPose === 'meteor' ? 0.86 :
        f.attackPose === 'airspin' ? 1.35 : 1.55;
      const attackCenter =
        f.attackPose === 'airspin'
          ? _vecA.set(f.pos.x, f.pos.y + attackHeight, f.pos.z)
          : _vecA.set(f.pos.x + fwdX * 2.4, f.pos.y + attackHeight, f.pos.z + fwdZ * 2.4);

      if (f.attackPose === 'finisher') {
        this.spawnShockRing(
          _vecB.set(f.pos.x + fwdX * 2.2, f.pos.y + 1.2, f.pos.z + fwdZ * 2.2),
          new THREE.Color(f.species.accentColor).getHex(),
          4.1,
          0.25
        );
      }

      let hitAny = false;
      let airHitLanded = false;
      for (const cand of this.getLivingFighters()) {
        if (!this.isHostile(f, cand)) continue;
        if (f.attackPose === 'meteor' && f.diveHits.has(cand)) continue;
        const contact = this.resolveFighterContact(attackCenter, cand);
        // The old range was measured center-to-center. Move it to the anatomical
        // hurt-volume surface while retaining a similar effective reach envelope.
        const contactReach = Math.max(0.1, range - 0.58 + (isDashAttack ? 0.45 : 0));
        if (contact.distance <= contactReach) {
          if (f.attackPose === 'meteor') f.diveHits.add(cand);
          const isAirExchange = !f.isOnFloor || !cand.isOnFloor;
          this.applyKaijuHit(cand, dmg, baseKb, kbScale * kbBoost, strikeDir, f, moveName, shieldMult, contact);
          this.registerComboHit(f, dmg);
          this.gainOverdrive(f);
          hitAny = true;
          if (isAirExchange && f.attackPose !== 'meteor') {
            airHitLanded = true;
            f.airComboCount += 1;
            // Keep aerial juggles responsive and aligned instead of dropping out mid-chain.
            if (f.airComboCount <= 4) {
              cand.vel.y = Math.max(cand.vel.y, 7.6);
              if (!f.isOnFloor) f.vel.y = Math.max(f.vel.y, 6.2);
            }
            this.sound.playAirComboPing(f.airComboCount);
            if (f.airComboCount >= 2) {
              this.spawnShockRing(_vecB.set(contact.point.x, contact.point.y, contact.point.z), 0x38bdf8, 4.2, 0.24);
              this.spawnFloatingDamage(
                _vecB.set(cand.pos.x, cand.pos.y + 2.4, cand.pos.z),
                `¡AÉREO ×${f.airComboCount}!`,
                '#38bdf8'
              );
            }
          }
        }
      }
      if (hitAny) {
        f.dashCancelWindow = 0.34;
        if (f.attackPose === 'uppercut') {
          f.hasJumpCancel = true;
        }
        const effectiveHitstop = airHitLanded ? Math.max(hitstop, 0.032) : hitstop;
        if (effectiveHitstop > 0) this.hitstopTimer = Math.max(this.hitstopTimer, effectiveHitstop);
      }

      // Melee attacks can deflect incoming hostile projectiles!
      for (const p of this.projectiles) {
        if (!this.isHostile(f, p.shooter) || p.deflectCount >= 5) continue;
        if (p.pos.distanceTo(attackCenter) <= range + p.radius + 0.6) {
          p.deflectCount += 1;
          p.shooter = f;
          p.vel.multiplyScalar(-1.45);
          p.vel.y = Math.abs(p.vel.y) * 0.35 + 1.0;
          p.damage *= 1.25;
          this.sound.playParry();
          this.spawnShockRing(p.pos, 0xfde047, 3.6, 0.24);
          this.spawnFloatingDamage(p.pos, `¡DEVUELTO ×${p.deflectCount}!`, '#fde047');
          f.advantageLabel = 'CONTRAATAQUE';
          f.advantageTimer = 1.6;
        }
      }

      this.damageNearbyProps(attackCenter, range * 0.92, bldgDmg * demoMult, _vecC.set(fwdX, 0, fwdZ));
    });
  }

  /** A blow landed in the air gives the Drake its impulse back: one jump, one dodge, some glide and more speed. */
  private gainOverdrive(f: FighterEntity): void {
    if (f.isOnFloor || !getKaijuMoves(f.species.speciesId).overdrive) return;
    f.overdrive = Math.min(OVERDRIVE_MAX, f.overdrive + 1);
    f.overdriveTimer = OVERDRIVE_TIME;
    f.jumpsRemaining = Math.max(1, f.jumpsRemaining);
    f.canAirDodge = true;
    f.glideFuel = Math.min(getKaijuMoves(f.species.speciesId).glideTime, f.glideFuel + OVERDRIVE_GLIDE);
    this.spawnShockRing(_vecB.set(f.pos.x, f.pos.y + 1.2, f.pos.z), 0x1af2ff, 3 + f.overdrive * 0.8, 0.26);
    this.spawnFloatingDamage(_vecB.set(f.pos.x, f.pos.y + 3, f.pos.z), `SOBREMARCHA ×${f.overdrive}`, '#67e8f9');
  }

  /** At HEAT_MAX its cracks blaze: blows burn, hit harder and the eruption leaves lava, until the crust cools down. */
  private addHeat(f: FighterEntity, amount: number): void {
    if (!getKaijuMoves(f.species.speciesId).heat || f.moltenTimer > 0 || f.coolingTimer > 0) return;
    f.heat = Math.min(HEAT_MAX, f.heat + amount);
    f.heatGraceTimer = HEAT_GRACE;
    if (f.heat < HEAT_MAX) return;
    f.moltenTimer = MOLTEN_TIME;
    this.sound.playRoar(f.species.speciesId, 1.1);
    this.spawnShockRing(f.pos, 0xff7a1a, 6.5, 0.4);
    this.spawnBurst(_vecB.set(f.pos.x, f.pos.y + 1.6, f.pos.z), 0xffa63d, 22, 12, false);
    this.spawnHeatHaze(f.pos, 5, MOLTEN_TIME, 0xff7b29, 0.9);
    this.spawnFloatingDamage(_vecB.set(f.pos.x, f.pos.y + 3, f.pos.z), '¡AL ROJO VIVO!', '#fdba4d');
  }

  private updateHeat(f: FighterEntity, dt: number): void {
    if (f.moltenTimer > 0) {
      f.moltenTimer -= dt;
      f.heat = Math.max(0, (f.moltenTimer / MOLTEN_TIME) * HEAT_MAX);
      if (f.moltenTimer <= 0) {
        f.coolingTimer = COOLING_TIME;
        this.spawnSmokePlume(_vecB.set(f.pos.x, f.pos.y + 1.2, f.pos.z), 0x9ca3af, 7, 1.4, 4.2, 2.6, 1.5);
        return;
      }
      // Drops of lava fall from the whole body.
      f.trailDebt += 34 * this.getVisualQualityScale() * dt;
      const trail = PROJECTILE_TRAILS[f.species.speciesId];
      for (; f.trailDebt >= 1; f.trailDebt -= 1) {
        const angle = Math.random() * Math.PI * 2;
        _fxPoint.set(f.pos.x + Math.cos(angle) * 0.9, f.pos.y + 0.6 + Math.random() * 2, f.pos.z + Math.sin(angle) * 0.9);
        this.spawnTrailPuff(_fxPoint, _fxColor.setHex(trail.color), trail, 0.6);
      }
      return;
    }
    f.coolingTimer = Math.max(0, f.coolingTimer - dt);
    f.heatGraceTimer = Math.max(0, f.heatGraceTimer - dt);
    if (f.heatGraceTimer <= 0) f.heat = Math.max(0, f.heat - HEAT_FADE * dt);
  }

  private isRooted(f: FighterEntity): boolean {
    return f.rootTimer >= ROOT_TIME;
  }

  /** Bramble Titan takes root by standing still: it heals and weighs more until it walks, jumps or is hit. */
  private updateRoots(f: FighterEntity, dt: number): void {
    f.snareTimer = Math.max(0, f.snareTimer - dt);
    f.snareImmuneTimer = Math.max(0, f.snareImmuneTimer - dt);
    if (f.snareTimer > 0) {
      f.vel.set(0, Math.min(0, f.vel.y), 0);
    }
    if (getKaijuMoves(f.species.speciesId).rootReach <= 0) return;
    const speed = Math.hypot(f.vel.x, f.vel.z);
    const steady = f.isOnFloor && !f.eliminated &&
      (f.combatState === CombatState.NORMAL || f.combatState === CombatState.SHIELDING || f.combatState === CombatState.PARRYING);
    const rooted = this.isRooted(f);
    // Its own blows push it a little; that does not tear the roots out.
    if (!steady || speed > (rooted ? 4 : 0.6)) {
      f.rootTimer = 0;
      return;
    }
    if (!rooted) {
      f.rootTimer = Math.min(ROOT_TIME, f.rootTimer + dt);
      if (this.isRooted(f)) {
        this.spawnFloatingDamage(f.pos, 'ARRAIGADO', '#86efac');
        this.spawnShockRing(f.pos, 0x4ade80, 4.2, 0.4);
        this.spawnSmokePlume(_vecA.set(f.pos.x, f.pos.y + 0.3, f.pos.z), 0x8a6a45, 5, 1, 3, 0.8, 0.7);
      }
      return;
    }
    if (f.damagePercent <= 0) return;
    f.damagePercent = Math.max(0, f.damagePercent - ROOT_HEAL * dt);
    f.trailDebt += 9 * this.getVisualQualityScale() * dt;
    const trail = PROJECTILE_TRAILS[f.species.speciesId];
    for (; f.trailDebt >= 1; f.trailDebt -= 1) {
      const angle = Math.random() * Math.PI * 2;
      _fxPoint.set(f.pos.x + Math.cos(angle) * 1.6, f.pos.y + 0.2 + Math.random() * 1.2, f.pos.z + Math.sin(angle) * 1.6);
      this.spawnTrailPuff(_fxPoint, _fxColor.setHex(trail.color), trail, 0.6);
    }
  }

  private snare(target: FighterEntity): void {
    target.snareTimer = SNARE_TIME;
    target.snareImmuneTimer = SNARE_TIME + SNARE_IMMUNITY;
    target.vel.set(0, Math.min(0, target.vel.y), 0);
    this.spawnFloatingDamage(target.pos, '¡ENREDADO!', '#86efac');
    this.spawnSmokePlume(_vecA.set(target.pos.x, target.pos.y + 0.4, target.pos.z), 0x8a6a45, 6, 1.1, 3.2, 1, 0.8);
  }

  private spawnRootSpike(x: number, y: number, z: number, size: number, delay = 0): void {
    const mesh = new THREE.Mesh(rootSpikeGeometry, rootMaterial);
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.random() * Math.PI * 2;
    mesh.visible = false;
    this.scene.add(mesh);
    this.rootSpikes.push({ mesh, life: -delay, size });
  }

  private updateRootWaves(dt: number): void {
    for (let i = this.rootWaves.length - 1; i >= 0; i--) {
      const wave = this.rootWaves[i];
      const { owner, origin, dirX, dirZ } = wave;
      wave.front = Math.min(wave.reach, wave.front + ROOT_WAVE_SPEED * dt);
      while (wave.nextSpike <= wave.front) {
        const x = origin.x + dirX * wave.nextSpike;
        const z = origin.z + dirZ * wave.nextSpike;
        const onArena = Math.abs(x) <= ARENA_HALF_W && Math.abs(z) <= ARENA_HALF_D && origin.y < STEP_UP;
        if (!onArena && !findPlatformSupport(this.biome?.platforms ?? [], _vecA.set(x, origin.y, z))) {
          // The ground ends here.
          wave.front = wave.reach = wave.nextSpike;
          break;
        }
        this.spawnRootSpike(x, origin.y, z, 0.75 + 0.06 * wave.nextSpike);
        this.spawnBurst(_vecA.set(x, origin.y + 0.3, z), 0x8a6a45, 1, 6, true);
        wave.nextSpike += 1.15;
      }
      for (const other of this.getLivingFighters()) {
        if (wave.hit.has(other) || !this.isHostile(owner, other) || Math.abs(other.pos.y - origin.y) > 2.4) continue;
        const dx = other.pos.x - origin.x;
        const dz = other.pos.z - origin.z;
        const along = dx * dirX + dz * dirZ;
        if (along < -0.5 || along > wave.front + 1 || Math.abs(dx * dirZ - dz * dirX) > 2.2) continue;
        wave.hit.add(other);
        const dir = _vecC.set(dirX * 0.7, 0.7, dirZ * 0.7).normalize();
        this.applyKaijuHit(other, 15.0, 15.0, 1.1 * wave.kbBoost, dir, owner, 'Azote de Raíces', 1.35, this.resolveFighterContact(_vecA.set(other.pos.x - dirX, other.pos.y + 0.8, other.pos.z - dirZ), other));
        this.applyStatusEffect(other, 'poison', 3.2, owner);
        this.registerComboHit(owner);
        this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
      }
      if (wave.front >= wave.reach) this.rootWaves.splice(i, 1);
    }
    for (let i = this.rootSpikes.length - 1; i >= 0; i--) {
      const spike = this.rootSpikes[i];
      spike.life += dt;
      if (spike.life >= 0.95) {
        this.scene.remove(spike.mesh);
        this.rootSpikes.splice(i, 1);
        continue;
      }
      spike.mesh.visible = spike.life > 0;
      // Out in a tenth of a second, back into the soil at the end.
      const out = Math.min(1, spike.life / 0.1) * (1 - THREE.MathUtils.smoothstep(spike.life, 0.6, 0.95));
      spike.mesh.scale.set(spike.size * (0.6 + 0.4 * out), Math.max(0.01, spike.size * out), spike.size * (0.6 + 0.4 * out));
    }
  }

  /** Plasma left behind by the wing tips while gliding or in overdrive. */
  private updateWingTrail(f: FighterEntity, dt: number): void {
    const strength = f.gliding ? 1 : f.overdrive / OVERDRIVE_MAX;
    if (strength <= 0 || Math.hypot(f.vel.x, f.vel.z) < 3) return;
    f.trailDebt += 46 * strength * this.getVisualQualityScale() * dt;
    const trail = PROJECTILE_TRAILS[f.species.speciesId];
    const color = _wingTrailColor.set(trail.color);
    for (; f.trailDebt >= 1; f.trailDebt -= 1) {
      const side = Math.random() < 0.5 ? -1 : 1;
      const span = f.gliding ? 2.5 : 0.9;
      const back = 0.6 + Math.random() * 0.5;
      _fxPoint.set(
        f.pos.x + Math.cos(f.yaw) * side * span - Math.sin(f.yaw) * back,
        f.pos.y + (f.gliding ? 1.75 : 1.9),
        f.pos.z - Math.sin(f.yaw) * side * span - Math.cos(f.yaw) * back,
      );
      this.spawnTrailPuff(_fxPoint, color, trail, 0.4);
    }
  }

  private registerComboHit(attacker: FighterEntity, hitDamage = 0): void {
    attacker.comboCount += 1;
    attacker.comboDamage += hitDamage;
    attacker.comboDisplayTimer = 1.85;
    if (attacker.comboCount >= 3 && !attacker.advantageLabel) {
      attacker.advantageLabel = '¡VENTAJA!';
      attacker.advantageTimer = 1.5;
    }
    if (attacker === this.me) {
      this.bestComboThisMatch = Math.max(this.bestComboThisMatch, attacker.comboCount);
      if (attacker.comboCount > this.progress.bestCombo) {
        this.progress.bestCombo = attacker.comboCount;
      }
    }
  }

  private findCharacterGrabTarget(f: FighterEntity): FighterEntity | null {
    const { magneticReach } = getKaijuMoves(f.species.speciesId);
    let best: FighterEntity | null = null;
    let bestScore = Infinity;
    for (const candidate of this.getLivingFighters()) {
      if (!this.isHostile(f, candidate)) continue;
      const evaluation = evaluateCharacterGrabCandidate(f.pos, f.yaw, f.species.speciesId, {
        id: candidate.id,
        position: candidate.pos,
        combatState: candidate.combatState,
        eliminated: candidate.eliminated,
        invulnerable: candidate.isInvulnerable,
        alreadyGrabbed: candidate.combatState === CombatState.GRABBED,
        holdingAnother: Boolean(candidate.grabTarget),
      }, candidate.activeStatus === 'shock' ? magneticReach : 0);
      if (!evaluation || evaluation.score >= bestScore) continue;
      best = candidate;
      bestScore = evaluation.score;
    }
    return best;
  }

  private clearGrabContact(f: FighterEntity): void {
    f.grabTargetPart = null;
    f.grabContactPoint.set(0, 0, 0);
    f.grabContactNormal.set(0, 0, 1);
    f.grabTargetContactLocal.set(0, 0, 0);
    f.grabContactSide = 1;
  }

  private clearGrappleMeters(attacker: FighterEntity, victim?: FighterEntity): void {
    attacker.grabGripStrength = 100;
    attacker.grabBraceHeld = false;
    if (victim) victim.grappleEscapeProgress = 0;
  }

  private findGrabOwner(victim: FighterEntity): FighterEntity | null {
    return this.getAllFighters().find((fighter) => fighter.grabTarget === victim) ?? null;
  }

  private escapeCharacterGrab(victim: FighterEntity, owner: FighterEntity): void {
    this.joltPrototype.releaseCharacterGrab(owner.id);
    owner.grabTarget = null;
    owner.grabHoldTimer = 0;
    owner.grabCooldown = Math.max(owner.grabCooldown, 0.85);
    owner.attackPose = 'none';
    owner.currentMoveLabel = 'Agarre roto';
    owner.combatState = CombatState.STAGGERED;
    owner.stateTimer = 0.62;
    owner.vel.set(-Math.sin(owner.yaw) * 2.2, 0, -Math.cos(owner.yaw) * 2.2);
    owner.rig.grabArrow.visible = false;
    this.clearGrabContact(owner);
    this.clearGrappleMeters(owner, victim);
    victim.combatState = CombatState.NORMAL;
    victim.stateTimer = 0;
    victim.tempInvulnTimer = 0;
    this.syncFighterInvulnerability(victim);
    victim.grappleEscapeProgress = 0;
    victim.vel.set(Math.sin(owner.yaw) * 4.8, 1.1, Math.cos(owner.yaw) * 4.8);
    victim.activeRagdoll.balance = Math.max(45, victim.activeRagdoll.balance);
    this.addFury(victim, 4);
    this.sound.playDodge();
    this.spawnShockRing(victim.pos, parseInt(victim.species.accentColor.replace('#', ''), 16), 3.8, 0.24);
    this.spawnFloatingDamage(victim.pos, '¡ESCAPE!', '#4ade80');
    this.postBanner(`${victim.species.monsterName.toUpperCase()} ROMPE EL AGARRE`, '#4ade80');
  }

  private addGrappleEscapePulse(victim: FighterEntity, action: 'attack' | 'grab' | 'heavy' | 'dodge' | 'jump' | 'special'): void {
    const owner = this.findGrabOwner(victim);
    if (!owner || victim.combatState !== CombatState.GRABBED) return;
    const gain = getGrappleEscapeGain({
      action,
      victimWeight: victim.weight,
      attackerWeight: owner.weight,
      victimSpeciesId: victim.species.speciesId,
      attackerSpeciesId: owner.species.speciesId,
    });
    victim.grappleEscapeProgress = Math.min(120, victim.grappleEscapeProgress + gain);
    owner.grabGripStrength = Math.max(0, owner.grabGripStrength - gain * 0.66);
    if (victim.grappleEscapeProgress >= getGrappleEscapeThreshold(victim.species.speciesId) || owner.grabGripStrength <= 0) {
      this.escapeCharacterGrab(victim, owner);
    }
  }

  /** Mecha-Kong only: an overloaded rival out of normal reach flies to its hands and is grabbed. */
  private startMagneticPull(f: FighterEntity, target: FighterEntity): void {
    f.attackPose = 'heavy';
    f.attackAnimDuration = MAGNETIC_PULL_TIME + 0.12;
    f.attackAnimTimer = f.attackAnimDuration;
    this.beginStrike(f, MAGNETIC_PULL_TIME, 'Grab_Reach', () => {
      f.grabCooldown = 0;
      this.startGrab(f);
    });
    f.magnetTarget = target;
    f.currentMoveLabel = 'Agarre magnético';
    this.holdForPull(target, MAGNETIC_PULL_TIME + 0.1);
    this.sound.playHeavyCharge();
    this.spawnShockRing(_vecA.set(f.pos.x, f.pos.y + 1.4, f.pos.z), 0x38bdf8, 4.2, MAGNETIC_PULL_TIME);
    this.spawnFloatingDamage(_vecA.set(target.pos.x, target.pos.y + 2.6, target.pos.z), '¡IMÁN!', '#7ce8ff');
  }

  /** Kraken's heavy: rivals ahead are caught and dragged to its feet; a guard holds its ground. */
  private startAbyssalPull(f: FighterEntity, kbBoost: number, demoMult: number): void {
    const { pullReach, inkedPullReach } = getKaijuMoves(f.species.speciesId);
    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const front = new THREE.Vector3(f.pos.x + fwdX * 3.2, f.pos.y + 1.3, f.pos.z + fwdZ * 3.2);
    this.spawnShockRing(front, 0xc084fc, 6.6, 0.36);
    this.spawnSpeciesParticles(front, 'abyss_kraken', 10);
    this.sound.playDodge();
    const hit = (other: FighterEntity): void => {
      // Mostly upwards: the rival stays close for the next whip.
      const dir = new THREE.Vector3(fwdX * 0.42, 0.9, fwdZ * 0.42).normalize();
      this.applyKaijuHit(other, 18.0, 14.0, 0.95 * kbBoost, dir, f, 'Tirón Abisal', 1.45, this.resolveFighterContact(front, other));
      this.applyStatusEffect(other, 'ink', 2.6, f);
      this.registerComboHit(f, 17.0);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
    };
    const caught: FighterEntity[] = [];
    for (const other of this.getLivingFighters()) {
      if (!this.isHostile(f, other) || other.isInvulnerable) continue;
      if (other.combatState === CombatState.DODGING || other.combatState === CombatState.GRABBED) continue;
      const dx = other.pos.x - f.pos.x;
      const dz = other.pos.z - f.pos.z;
      const distance = Math.hypot(dx, dz);
      const reach = other.activeStatus === 'ink' ? inkedPullReach : pullReach;
      if (distance > reach || Math.abs(other.pos.y - f.pos.y) > 4) continue;
      if (distance > 2 && (dx * fwdX + dz * fwdZ) / distance < 0.4) continue;
      if (other.combatState === CombatState.SHIELDING || other.combatState === CombatState.PARRYING) {
        if (distance <= pullReach) hit(other);
        continue;
      }
      if (other.grabTarget) this.escapeCharacterGrab(other.grabTarget, other);
      this.holdForPull(other, ABYSSAL_PULL_TIME + 0.12);
      caught.push(other);
    }
    this.damageNearbyProps(front, 4.8, 62.0 * demoMult, _vecC.set(fwdX, 0, fwdZ));
    // The clip goes on from the charge, so the strike is set without restarting it.
    f.hauledTargets = caught;
    f.pendingStrike = {
      timer: ABYSSAL_PULL_TIME,
      land: () => {
        if (caught.length > 0) this.triggerImpactFlash('#c084fc');
        caught.filter((other) => !other.eliminated && other.combatState === CombatState.HITSTUN).forEach(hit);
        f.hauledTargets = [];
      },
    };
  }

  /** Stops whatever a rival was doing, so that only the pull moves it. */
  private holdForPull(target: FighterEntity, seconds: number): void {
    target.pendingStrike = null;
    target.guardHeld = false;
    target.activeRagdoll = createActiveRagdollState();
    target.activeRagdollJoltTimer = 0;
    this.joltPrototype.releaseActiveRagdoll(target.id);
    target.combatState = CombatState.HITSTUN;
    target.stateTimer = seconds;
  }

  /** Moves a held rival a fraction `step` of the way to `stop` metres in front of the puller. */
  private reelIn(f: FighterEntity, target: FighterEntity, step: number, stop: number): void {
    const dx = f.pos.x - target.pos.x;
    const dz = f.pos.z - target.pos.z;
    const distance = Math.hypot(dx, dz) || 1;
    const travel = (Math.max(0, distance - stop) / distance) * step;
    target.pos.x += dx * travel;
    target.pos.z += dz * travel;
    target.vel.set(0, 0, 0);
  }

  private updateAbyssalPull(f: FighterEntity, dt: number): void {
    const step = Math.min(1, dt / Math.max(dt, f.pendingStrike?.timer ?? 0));
    for (const target of f.hauledTargets) {
      if (target.eliminated || target.combatState !== CombatState.HITSTUN) continue;
      this.reelIn(f, target, step, 2.7);
      target.pos.y = Math.max(target.pos.y, THREE.MathUtils.lerp(target.pos.y, f.pos.y + 0.5, step));
      this.spawnBurst(_vecA.set(target.pos.x, target.pos.y + 1.4, target.pos.z), 0xa855f7, 2, 4, false);
    }
  }

  /** Kraken's ultimate: rivals circle inwards while the scene is slowed down, before the burst. */
  private updateWhirlpool(f: FighterEntity, realDelta: number): void {
    const step = Math.min(1, realDelta * 5);
    for (const other of this.getHostilesInRange(f, f.pos, getKaijuMoves(f.species.speciesId).ultimateReach)) {
      if (other.combatState === CombatState.GRABBED) continue;
      this.reelIn(f, other, step, 3.2);
      const angle = Math.atan2(other.pos.x - f.pos.x, other.pos.z - f.pos.z) + realDelta * 2.6;
      const distance = Math.hypot(other.pos.x - f.pos.x, other.pos.z - f.pos.z);
      other.pos.x = f.pos.x + Math.sin(angle) * distance;
      other.pos.z = f.pos.z + Math.cos(angle) * distance;
      this.spawnBurst(_vecA.set(other.pos.x, other.pos.y + 1.2, other.pos.z), 0x38bdf8, 1, 4, false);
    }
  }

  private updateMagneticPull(f: FighterEntity, target: FighterEntity, dt: number): void {
    if (target.eliminated || target.combatState !== CombatState.HITSTUN) {
      f.magnetTarget = null;
      return;
    }
    const remaining = f.pendingStrike?.timer ?? 0;
    // The ray locks on first, so both players see who is being pulled; then the rival flies in.
    const locking = remaining > MAGNETIC_FLIGHT_TIME;
    // Reach 2.4 in front of the hands when the pull ends, whatever the starting distance.
    const step = locking ? 0 : Math.min(1, dt / Math.max(dt, remaining));
    f.yaw = Math.atan2(target.pos.x - f.pos.x, target.pos.z - f.pos.z);
    this.reelIn(f, target, step, 2.4);
    target.pos.y = locking
      ? target.pos.y + dt * 2.2
      : THREE.MathUtils.lerp(target.pos.y, f.pos.y + 0.35, step);
    const chest = new THREE.Vector3(target.pos.x, target.pos.y + 1.6, target.pos.z);
    this.getCharacterGripHandPose(f, _joltWorldPosition, _joltWorldQuaternion);
    const right = _joltWorldPosition.clone();
    // Mirror the right hand across the facing plane to get the left one.
    const offset = (right.x - f.pos.x) * Math.cos(f.yaw) - (right.z - f.pos.z) * Math.sin(f.yaw);
    const left = right.clone();
    left.x -= 2 * offset * Math.cos(f.yaw);
    left.z += 2 * offset * Math.sin(f.yaw);
    this.spawnBolt(right, chest, 0x0a7cff, 0.13, 0.32);
    this.spawnBolt(left, chest, 0x1ea0ff, 0.1, 0.45);
    this.spawnBurst(chest, 0x7ce8ff, 2, 5, false);
    // Sparks run along the ray towards the hands.
    this.spawnBurst(right.lerp(chest, Math.random()), 0x38bdf8, 1, 2, false);
  }

  private startGrab(f: FighterEntity): void {
    if (f.grabCooldown > 0 || f.grabTarget) return;
    f.grabCooldown = 1.35;
    this.beginStrike(f, 0, null, null);
    f.attackAnimDuration = 0.34;
    f.attackAnimTimer = 0.34;
    f.attackPose = 'grab';

    const other = this.findCharacterGrabTarget(f);
    if (!other) {
      this.sound.playDodge();
      f.currentMoveLabel = 'Fuera de alcance';
      return;
    }
    if (
      other.combatState === CombatState.LAUNCHED ||
      Math.hypot(other.pos.x - f.pos.x, other.pos.z - f.pos.z) > getCharacterGrabProfile(f.species.speciesId).reach
    ) {
      this.startMagneticPull(f, other);
      return;
    }

    this.cancelRespawnInvuln(f);
    f.rig.root.updateMatrixWorld(true);
    this.getCharacterGripHandPose(f, _joltWorldPosition, _joltWorldQuaternion);
    const grabAnchor = _joltWorldPosition;
    // Always grip at waist height, wherever the idle hands are, so the lift clears the ground.
    grabAnchor.y = other.pos.y + 1.0;
    // Reuse the live anatomical hurt volumes to choose the actual body surface
    // reached by the grabbing hand. 11I.2 will use this saved contact to pose
    // the victim's corresponding limb/torso attachment.
    const gripContact = this.resolveFighterContact(grabAnchor, other);
    f.grabTargetPart = gripContact.part;
    f.grabContactPoint.set(gripContact.point.x, gripContact.point.y, gripContact.point.z);
    f.grabContactNormal.set(gripContact.normal.x, gripContact.normal.y, gripContact.normal.z);
    const contactDx = gripContact.point.x - f.pos.x;
    const contactDz = gripContact.point.z - f.pos.z;
    const localContactSide = contactDx * Math.cos(f.yaw) - contactDz * Math.sin(f.yaw);
    f.grabContactSide = localContactSide < 0 ? -1 : 1;

    // Store the selected surface in bodyGroup-local space, not only root-local
    // space. GRABBED adds recoil rotation/squash to bodyGroup; including that
    // transform prevents the surface point sliding away from the palm.
    other.rig.bodyGroup.updateWorldMatrix(true, false);
    f.grabTargetContactLocal.set(gripContact.point.x, gripContact.point.y, gripContact.point.z);
    other.rig.bodyGroup.worldToLocal(f.grabTargetContactLocal);

    f.grabTarget = other;
    f.grabHoldTimer = GRAB_HOLD_DURATION;
    f.grabLifted = false;
    f.diveReady = false;
    f.grabThrowDirX = Math.sin(f.yaw);
    f.grabThrowDirZ = Math.cos(f.yaw);
    f.grabUpHeld = false;
    f.grabDownHeld = false;
    f.grabGripStrength = 100;
    f.grabBraceHeld = false;
    other.grappleEscapeProgress = 0;
    f.currentMoveLabel = 'Agarrando';
    f.rig.grabArrow.visible = true;

    const victimFacingYaw = f.yaw + Math.PI;
    other.yaw = victimFacingYaw;
    other.rig.root.position.copy(other.pos);
    other.rig.root.rotation.y = victimFacingYaw;
    other.rig.root.updateMatrixWorld(true);

    // Character grabs stay on the deterministic anatomical tether for 11I.
    // The old capsule-only Jolt constraint pulled the victim center instead
    // of preserving the selected visible surface, which produced a gap.
    // Full dynamic-body coupling returns in 11J with Active Ragdoll.
    const joltGrabStarted = false;

    other.combatState = CombatState.GRABBED;
    other.heavyChargeTimer = 0;
    other.rig.heavyChargeAura.visible = false;
    other.respawnInvulnTimer = 0;
    other.tempInvulnTimer = 0;
    other.isInvulnerable = false;
    if (!joltGrabStarted) other.vel.set(0, 0, 0);
    other.lastAttacker = f;
    other.lastHitLabel = 'Agarrado';

    this.applySquash(f, 1.15, 0.88, 1.12);
    this.sound.playHit(0.75);
    this.spawnShockRing(other.pos, 0xfacc15, 3.4, 0.22);
    this.postBanner('¡AGARRADO! ELIGE DIRECCIÓN', '#facc15');
  }

  private releaseGrabThrow(f: FighterEntity): void {
    if (!f.grabTarget || f.pendingStrike) return;
    if (Math.hypot(f.grabThrowDirX, f.grabThrowDirZ) >= 0.1) {
      f.yaw = Math.atan2(f.grabThrowDirX, f.grabThrowDirZ);
    }
    f.attackPose = 'finisher';
    f.attackAnimDuration = 0.52;
    f.attackAnimTimer = 0.52;
    f.currentMoveLabel = 'Lanzamiento';
    this.beginStrike(f, GRAB_THROW_DELAY, 'Grab_Throw', () => this.landGrabThrow(f));
  }

  private landGrabThrow(f: FighterEntity): void {
    const victim = f.grabTarget;
    if (!victim) return;

    const physicalVictimPose = this.joltPrototype.releaseCharacterGrab(f.id);
    if (physicalVictimPose) this.syncJoltPoseToFighter(victim, physicalVictimPose);
    f.grabTarget = null;
    f.grabHoldTimer = 0;
    this.clearGrabContact(f);
    this.clearGrappleMeters(f, victim);
    f.rig.grabArrow.visible = false;

    const tx = Math.sin(f.yaw);
    const tz = Math.cos(f.yaw);

    let elev = 0.42;
    if (f.grabUpHeld) elev = 0.88;
    else if (f.grabDownHeld) elev = 0.18;

    const throwDir = _vecC.set(tx, elev, tz).normalize();
    victim.combatState = CombatState.NORMAL;
    victim.respawnInvulnTimer = 0;
    victim.tempInvulnTimer = 0;
    this.syncFighterInvulnerability(victim);
    victim.rig.root.updateMatrixWorld(true);

    if (f === this.me) {
      this.progress.grabThrows += 1;
      saveProgress(this.progress);
    }
    this.addFury(f, 6);

    const explosive = f.isPlayer && this.selectedMutation.effectType === MutationEffectType.EXPLOSIVE_THROWS;
    if (explosive) {
      this.sound.playExplosion();
      this.spawnBurst(_vecA.set(victim.pos.x, victim.pos.y + 1.4, victim.pos.z), 0xff6b2b, 18, 15, false);
      this.spawnShockRing(victim.pos, 0xff7b29, 5.8, 0.38);
      this.damageNearbyProps(victim.pos, 4.8, 48.0, _vecB.set(tx, 0, tz));
    }

    this.applyKaijuHit(
      victim,
      explosive ? 18.0 : 14.0,
      explosive ? 20.5 : 17.5,
      explosive ? 1.22 : 1.05,
      throwDir,
      f,
      explosive ? 'Lanz. Explosivo' : 'Lanzamiento',
      1.0,
      this.resolveFighterContact(f.pos, victim)
    );
    if (physicalVictimPose) {
      victim.vel.addScaledVector(physicalVictimPose.velocity, 0.16).clampLength(0, 38);
      victim.tumbleAngle += physicalVictimPose.angularVelocity.z * 0.025;
    }
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
    this.registerComboHit(f);
    this.postBanner(explosive ? '¡LANZAMIENTO EXPLOSIVO!' : '¡LANZADO!', f.species.accentColor);
  }

  private liftGrabbedRival(f: FighterEntity): void {
    if (f.grabLifted || f.pendingStrike || f.snareTimer > 0) return;
    f.grabLifted = true;
    f.vel.y = f.jumpVelocity * GRAB_LIFT;
    f.isOnFloor = false;
    f.jumpSequence += 1;
    this.applySquash(f, 0.84, 1.22, 0.84);
    this.sound.playJump();
    this.spawnShockRing(f.pos, 0xfacc15, 3.6, 0.24);
  }

  /** `down` in the air throws the rival at the ground; everywhere else it is the usual slam. */
  private performGrappleSlam(f: FighterEntity, down = false): void {
    if (!f.grabTarget || f.pendingStrike) return;
    f.attackPose = 'heavy';
    f.attackAnimDuration = 0.66;
    f.attackAnimTimer = 0.66;
    f.currentMoveLabel = 'Derribo de agarre';
    this.beginStrike(f, GRAB_SLAM_DELAY, 'Grab_Slam', () => this.landGrappleSlam(f, down && !f.isOnFloor));
  }

  private landGrappleSlam(f: FighterEntity, plunge: boolean): void {
    const victim = f.grabTarget;
    if (!victim) return;

    // Preserve the actual grabbed surface before clearing the attacker's tether.
    // The stored point is local to the victim's visible bodyGroup, so transform
    // it back to world space for the impact reaction and ragdoll impulse.
    const grabbedPart = f.grabTargetPart ?? 'torso';
    const grabbedSide = f.grabContactSide;
    victim.rig.bodyGroup.updateWorldMatrix(true, false);
    const grabbedWorldPoint = new THREE.Vector3()
      .copy(f.grabTargetContactLocal)
      .applyMatrix4(victim.rig.bodyGroup.matrixWorld);
    const slamContact = this.resolveFighterContact(grabbedWorldPoint, victim);
    slamContact.part = grabbedPart;
    slamContact.side = grabbedSide;
    slamContact.zone = grabbedPart === 'head'
      ? 'head'
      : grabbedPart === 'pelvis' || grabbedPart === 'leftLeg' || grabbedPart === 'rightLeg'
        ? 'lower'
        : 'torso';

    this.joltPrototype.releaseCharacterGrab(f.id);
    f.grabTarget = null;
    f.grabHoldTimer = 0;
    this.clearGrabContact(f);
    this.clearGrappleMeters(f, victim);
    f.rig.grabArrow.visible = false;
    victim.combatState = CombatState.NORMAL;
    victim.respawnInvulnTimer = 0;
    victim.tempInvulnTimer = 0;
    this.syncFighterInvulnerability(victim);
    victim.rig.root.updateMatrixWorld(true);
    const tx = Math.sin(f.yaw);
    const tz = Math.cos(f.yaw);
    if (plunge) {
      victim.isOnFloor = false;
      f.diveReady = true;
      f.diveHits.clear();
      f.diveHits.add(victim);
      this.applyKaijuHit(victim, 14, 15, 1.05, _vecC.set(tx * 0.3, -0.92, tz * 0.3).normalize(), f, 'Estrellado', 1.0, slamContact);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.07);
      this.spawnShockRing(victim.pos, 0xfacc15, 4.8, 0.3);
      this.postBanner('¡ESTRELLADO!', f.species.accentColor);
      return;
    }
    const slamDirection = _vecC.set(tx, 0.18, tz).normalize();
    // applyKaijuHit owns the single impulse application. Duplicating the
    // deterministic ragdoll impulse here amplified the force twice.
    this.applyKaijuHit(victim, 12, 12.5, 1.04, slamDirection, f, 'Derribo de agarre', 1.0, slamContact);
    victim.activeRagdoll.pendingKnockdown = true;
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.07);
    this.spawnShockRing(victim.pos, 0xfacc15, 4.8, 0.3);
    this.spawnGroundDecal(victim.pos.x, victim.pos.z, 'crack', 3.4);
    this.postBanner('¡DERRIBO!', f.species.accentColor);
  }

  private performSpecialProjectile(f: FighterEntity): void {
    if (f.specialCooldown > 0 || f.pendingStrike) return;
    const tuning = getKaijuAbilityProfile(f.species.speciesId);
    f.specialCooldown = tuning.specialCooldown;
    f.currentMoveLabel = tuning.specialName;
    f.attackAnimDuration = 0.4;
    f.attackAnimTimer = 0.4;
    f.attackPose = 'jab';
    this.beginStrike(f, 0, getKaijuMoves(f.species.speciesId).specialClip, null);
    this.launchSpecialProjectile(f);
  }

  private launchSpecialProjectile(f: FighterEntity): void {
    const tuning = getKaijuAbilityProfile(f.species.speciesId);

    this.sound.playSpecialBySpecies(f.species.speciesId);
    this.applySquash(f, 1.08, 0.94, 0.92);
    const twin = tuning.projectileCount === 2;
    for (const offset of twin ? [-0.11, 0.11] : [0]) {
      const dx = Math.sin(f.yaw + offset);
      const dz = Math.cos(f.yaw + offset);
      const pos = new THREE.Vector3(f.pos.x + dx * 1.95, f.pos.y + (twin ? 1.55 : 1.6), f.pos.z + dz * 1.95);
      const mesh = createProjectileVisual(f.species.speciesId, this.effectModels, this.getActiveEnvMap());
      mesh.traverse((child) => { child.castShadow = child instanceof THREE.Mesh && !child.material.transparent; });
      this.scene.add(mesh);
      this.addProjectile({
        mesh,
        pos,
        vel: new THREE.Vector3(dx * tuning.projectileSpeed, tuning.verticalSpeed, dz * tuning.projectileSpeed),
        gravityScale: tuning.gravityScale,
        damage: tuning.damage,
        knockback: tuning.knockback,
        shieldMult: tuning.shieldMult,
        radius: tuning.radius,
        shooter: f,
        speciesId: f.species.speciesId,
        deflectCount: 0,
        life: tuning.lifetime,
      });
      this.spawnSpeciesParticles(pos, f.species.speciesId, 6);
    }
  }

  private addProjectile(shot: Omit<ProjectileEntity, 'trailColor' | 'trailDebt' | 'halo'>): void {
    const trailColor = new THREE.Color(PROJECTILE_TRAILS[shot.isRubble ? 'rubble' : shot.speciesId].color);
    const projectile = { ...shot, trailColor, trailDebt: 0, halo: { mesh: new THREE.Object3D(), color: new THREE.Color() } };
    this.projectiles.push(projectile);
    this.updateProjectileVisual(projectile, 0);
  }

  private updateProjectileVisual(p: ProjectileEntity, dt: number): void {
    p.mesh.position.copy(p.pos);
    if (p.isRubble || p.speciesId === 'pyroclast' || p.speciesId === 'bramble_titan') {
      p.mesh.rotation.z += dt * (p.isRubble ? 7.5 : 4.2);
      p.mesh.rotation.x += dt * (p.isRubble ? 5.2 : 6.4);
    } else {
      p.mesh.lookAt(_fxPoint.copy(p.pos).add(p.vel));
    }

    const trail = PROJECTILE_TRAILS[p.isRubble ? 'rubble' : p.speciesId];
    p.halo.mesh.position.copy(p.pos);
    p.halo.mesh.scale.setScalar(trail.halo * (0.92 + Math.random() * 0.16));
    p.halo.color.copy(p.trailColor).multiplyScalar(0.55);
    p.trailDebt += trail.perSecond * this.getVisualQualityScale() * dt;
    for (; p.trailDebt >= 1; p.trailDebt -= 1) {
      _fxPoint.copy(p.pos).addScaledVector(p.vel, -Math.random() / trail.perSecond);
      this.spawnTrailPuff(_fxPoint, p.trailColor, trail);
    }
    if (p.speciesId === 'mecha_kong' && !p.isRubble && dt > 0 && Math.random() < 0.7) {
      _fxPoint.randomDirection().multiplyScalar(1.1 + Math.random() * 0.6).add(p.pos);
      this.spawnBolt(p.pos, _fxPoint, p.trailColor.getHex(), 0.06, 0.28);
    }
  }

  private spawnTrailPuff(pos: THREE.Vector3, color: THREE.Color, trail: TrailStyle, speed = 1): void {
    if (this.particles.length >= 220) return;
    const mesh = new THREE.Object3D();
    mesh.position.copy(pos);
    this.particles.push({
      mesh,
      color: color.clone(),
      kind: trail.additive ? 'glow' : 'drop',
      variant: 0,
      vel: new THREE.Vector3().randomDirection().multiplyScalar(trail.spread * speed * (0.4 + Math.random() * 0.6)),
      rotVel: new THREE.Vector3(),
      life: 0,
      maxLife: trail.life * (0.7 + Math.random() * 0.6),
      gravityScale: trail.gravity,
      scaleStart: trail.size * (0.7 + Math.random() * 0.6),
      scaleEnd: trail.size * (trail.additive ? 0.35 : 0.1),
    });
  }

  /** The shot breaks into its own matter where it lands. */
  private spawnProjectileImpact(p: ProjectileEntity): void {
    if (p.isRubble) return;
    const trail = PROJECTILE_TRAILS[p.speciesId];
    const count = Math.ceil(12 * this.getVisualQualityScale());
    for (let i = 0; i < count; i++) this.spawnTrailPuff(p.pos, p.trailColor, trail, 4.5);
    if (p.speciesId === 'frost_yeti') this.spawnBurst(p.pos, 0xffffff, 12, 9, true, 'ice');
    else if (p.speciesId === 'pyroclast') this.spawnBurst(p.pos, 0x3a2620, 7, 9, true);
  }

  private damageStructure(
    s: BuiltStructure,
    hitPos: THREE.Vector3,
    amount: number,
    hitDir?: THREE.Vector3
  ): void {
    if (!s.alive || s.collapseState !== 'intact') return;
    s.health -= amount;
    s.shakeTimer = 0.24;
    this.spawnBurst(
      _vecB.set(hitPos.x, Math.min(Math.max(1.0, hitPos.y), s.height), hitPos.z),
      0x94a3b8,
      amount >= 30 ? 12 : 6,
      amount >= 30 ? 11 : 8,
      true
    );

    const hpRatio = s.health / s.maxHealth;
    const nextLevel: 0 | 1 | 2 = hpRatio <= 0.34 ? 2 : hpRatio <= 0.67 ? 1 : 0;
    if (nextLevel > s.damageLevel && s.health > 0) {
      s.damageLevel = nextLevel;
      showDamageStage(s);
      const mat = s.bodyMesh.material as THREE.MeshStandardMaterial;
      mat.map = s.textures[nextLevel];
      mat.normalMap = s.normalMaps[nextLevel];
      mat.needsUpdate = true;
    }

    if (s.health <= 0) {
      s.alive = false;
      s.collapseState = 'falling';
      s.fallAngle = 0;
      s.fallSpeed = 0.45;
      s.fallDustDone = false;

      // Compute horizontal collapse direction from final incoming impact
      if (hitDir && Math.hypot(hitDir.x, hitDir.z) > 0.05) {
        s.fallDir.set(hitDir.x, 0, hitDir.z).normalize();
      } else {
        s.fallDir.set(s.pos.x - hitPos.x, 0, s.pos.z - hitPos.z);
        if (s.fallDir.lengthSq() < 0.01) s.fallDir.set(1, 0, 0);
        s.fallDir.normalize();
      }
      // Rotation axis perpendicular to fallDir on XZ plane: up × fallDir
      s.fallAxis.crossVectors(_upAxis, s.fallDir).normalize();

      this.buildingsDemolishedThisMatch += 1;
      this.progress.buildingsDemolished += 1;
      saveProgress(this.progress);

      // Award Fury to nearest fighter for demolishing a structure
      const dP = Math.hypot(this.player.pos.x - s.pos.x, this.player.pos.z - s.pos.z);
      const dE = Math.hypot(this.enemy.pos.x - s.pos.x, this.enemy.pos.z - s.pos.z);
      this.addFury(dP <= dE ? this.player : this.enemy, 9);

      this.screenShake = Math.max(this.screenShake, 0.88);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.065);
      this.sound.playBuildingCollapse();
      this.spawnBurst(_vecB.set(s.pos.x, s.height * 0.4, s.pos.z), 0x8b95a5, 18, 13, true);
      this.spawnSmokePlume(_vecB.set(s.pos.x, 1.4, s.pos.z), 0x9ca3af, 10, 2.2, 7.2, 3.0, 2.0);
      this.spawnShockRing(s.pos, 0xe2e8f0, 8.6, 0.46);
      this.spawnGroundDecal(s.pos.x, s.pos.z, 'crack', 7.4);
      this.spawnBouncingDebris(_vecB.set(s.pos.x, Math.min(3.5, s.height * 0.45), s.pos.z), 0x707b8a, 10);
      this.pushWaterRipple(s.pos.x, s.pos.z, 1.9);
      // Brief collapse tremor nudges very close fighters & chain-detonates weak hazards
      for (const fighter of this.getLivingFighters()) {
        const dist = Math.hypot(fighter.pos.x - s.pos.x, fighter.pos.z - s.pos.z);
        if (dist < 6.8 && fighter.isOnFloor && !fighter.isInvulnerable) {
          const pushX = (fighter.pos.x - s.pos.x) / Math.max(0.2, dist);
          const pushZ = (fighter.pos.z - s.pos.z) / Math.max(0.2, dist);
          fighter.vel.x += pushX * 5.2;
          fighter.vel.z += pushZ * 5.2;
          fighter.vel.y = Math.max(fighter.vel.y, 4.0);
        }
      }
      for (const h of this.hazards) {
        if (!h.alive) continue;
        if (Math.hypot(h.pos.x - s.pos.x, h.pos.z - s.pos.z) < 7.0) {
          h.health -= 40;
          if (h.health <= 0) this.detonateHazard(h);
        }
      }
      this.postBanner('¡ESTRUCTURA COLAPSANDO!', '#e2e8f0');

      if (this.gameMode === 'challenge' && this.selectedChallengeId === 'demolition_rush' && this.buildingsDemolishedThisMatch >= 3) {
        this.finishMatch('player');
      }
    }
  }

  private damageNearbyProps(center: THREE.Vector3, radius: number, amount: number, hitDir?: THREE.Vector3): void {
    if (this.biome) {
      for (const s of this.biome.structures) {
        if (!s.alive || s.collapseState !== 'intact') continue;
        const dist =
          s.spec.shape === 'cylinder'
            ? Math.hypot(center.x - s.pos.x, center.z - s.pos.z) - s.radius
            : Math.hypot(
                Math.max(0, Math.abs(center.x - s.pos.x) - s.halfW),
                Math.max(0, Math.abs(center.z - s.pos.z) - s.halfD)
              );
        if (dist <= radius) {
          this.damageStructure(s, center, amount, hitDir);
        }
      }
    }

    for (const h of this.hazards) {
      if (!h.alive) continue;
      if (center.distanceTo(_vecB.set(h.pos.x, h.pos.y + 1.1, h.pos.z)) <= radius + 1.15) {
        h.health -= amount;
        this.spawnBurst(_vecB.set(h.pos.x, h.pos.y + 1.4, h.pos.z), 0xff8c2b, 5, 7, false);
        if (h.health <= 0) this.detonateHazard(h);
      }
    }
  }

  private detonateHazard(h: HazardEntity): void {
    h.alive = false;
    h.group.visible = false;
    this.sound.playExplosion();
    this.screenShake = Math.max(this.screenShake, 0.85);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
    const origin = _vecB.set(h.pos.x, h.pos.y + 1.2, h.pos.z);
    this.spawnBurst(origin, 0xff5a1f, 22, 16, false);
    this.spawnBurst(origin, 0x2f333a, 10, 12, true);
    this.spawnSmokePlume(origin, 0x374151, 9, 1.8, 6.5, 3.2, 1.7);
    this.spawnHeatHaze(origin, 8.2, 2.2, 0xff6b2b, 1.05);
    this.spawnShockRing(h.pos, 0xff6b2b, h.blastRadius, 0.45);
    this.spawnGroundDecal(h.pos.x, h.pos.z, 'scorch', 6.2);
    this.spawnBouncingDebris(origin, 0x3b3532, 6);
    this.pushWaterRipple(h.pos.x, h.pos.z, 1.8);
    this.postBanner('¡EXPLOSIÓN!', '#ff6b2b');

    for (const f of this.getLivingFighters()) {
      if (f.pos.distanceTo(h.pos) <= h.blastRadius) {
        const dir = _vecC.set(f.pos.x - h.pos.x, 0, f.pos.z - h.pos.z).normalize().multiplyScalar(0.8);
        if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
        dir.y = 0.6;
        dir.normalize();
        this.applyKaijuHit(f, h.blastDamage, 20.0, 1.2, dir, null, 'Explosión', 1.2, this.resolveFighterContact(h.pos, f));
      }
    }
  }

  private triggerAttackContact(attacker: FighterEntity | null, strength: number): void {
    if (!attacker) return;
    attacker.contactAccentTimer = Math.max(attacker.contactAccentTimer, 0.14);
    attacker.contactAccentStrength = Math.max(
      attacker.contactAccentStrength, THREE.MathUtils.clamp(strength, 0.45, 1.5)
    );
  }

  private collectFighterHurtVolumes(target: FighterEntity): KaijuWorldHurtVolume[] {
    const rig = target.rig;
    rig.root.updateMatrixWorld(true);
    const speciesId = target.species.speciesId;
    const profile = {
      pyroclast: { arm: [0.39, 0.62, 0.36], leg: [0.34, 0.52, 0.36], tail: [0.27, 0.24, 0.74], wing: [0.8, 0.25, 0.16], tentacle: [0.13, 0.2, 0.13] },
      mecha_kong: { arm: [0.47, 0.68, 0.43], leg: [0.39, 0.55, 0.42], tail: [0.26, 0.23, 0.72], wing: [0.8, 0.25, 0.16], tentacle: [0.13, 0.2, 0.13] },
      bramble_titan: { arm: [0.43, 0.67, 0.41], leg: [0.41, 0.56, 0.4], tail: [0.27, 0.24, 0.74], wing: [0.8, 0.25, 0.16], tentacle: [0.13, 0.2, 0.13] },
      cyber_drake: { arm: [0.28, 0.49, 0.28], leg: [0.27, 0.5, 0.29], tail: [0.22, 0.21, 0.86], wing: [0.55, 0.3, 0.34], tentacle: [0.13, 0.2, 0.13] },
      frost_yeti: { arm: [0.49, 0.7, 0.47], leg: [0.43, 0.57, 0.45], tail: [0.2, 0.2, 0.2], wing: [0.8, 0.25, 0.16], tentacle: [0.13, 0.2, 0.13] },
      abyss_kraken: { arm: [0.34, 0.62, 0.33], leg: [0.31, 0.45, 0.33], tail: [0.27, 0.23, 0.78], wing: [0.8, 0.25, 0.16], tentacle: [0.145, 0.22, 0.145] },
    }[speciesId] ?? { arm: [0.36, 0.6, 0.34], leg: [0.34, 0.5, 0.34], tail: [0.25, 0.22, 0.7], wing: [0.8, 0.25, 0.16], tentacle: [0.13, 0.2, 0.13] };

    const volumes: KaijuWorldHurtVolume[] = [];
    const localCenter = new THREE.Vector3();
    const worldCenter = new THREE.Vector3();
    const worldScale = new THREE.Vector3();
    const worldQuaternion = new THREE.Quaternion();
    const pushVolume = (
      anchor: THREE.Object3D,
      center: THREE.Vector3,
      radius: readonly number[],
      part: ImpactAnatomicalPart,
      zone: ImpactZone,
      side: -1 | 1,
      partIndex = 0,
    ): void => {
      anchor.updateWorldMatrix(true, false);
      localCenter.copy(center);
      worldCenter.copy(localCenter).applyMatrix4(anchor.matrixWorld);
      anchor.getWorldScale(worldScale);
      anchor.getWorldQuaternion(worldQuaternion);
      volumes.push({
        part,
        zone,
        side,
        partIndex,
        center: { x: worldCenter.x, y: worldCenter.y, z: worldCenter.z },
        radius: {
          x: Math.max(0.025, radius[0] * Math.abs(worldScale.x)),
          y: Math.max(0.025, radius[1] * Math.abs(worldScale.y)),
          z: Math.max(0.025, radius[2] * Math.abs(worldScale.z)),
        },
        quaternion: { x: worldQuaternion.x, y: worldQuaternion.y, z: worldQuaternion.z, w: worldQuaternion.w },
      });
    };

    // The head volume follows the head pivot, including expressive recoil.
    pushVolume(rig.headGroup, new THREE.Vector3(0, 0.08, 0.2), [0.43, 0.4, 0.44], 'head', 'head', 1);
    pushVolume(rig.leftArm, new THREE.Vector3(0, -0.55, 0.12), profile.arm, 'leftArm', 'torso', -1);
    pushVolume(rig.rightArm, new THREE.Vector3(0, -0.55, 0.12), profile.arm, 'rightArm', 'torso', 1);
    pushVolume(rig.leftLeg, new THREE.Vector3(0, 0.43, 0.04), profile.leg, 'leftLeg', 'lower', -1);
    pushVolume(rig.rightLeg, new THREE.Vector3(0, 0.43, 0.04), profile.leg, 'rightLeg', 'lower', 1);

    if (rig.tail) {
      pushVolume(rig.tail, new THREE.Vector3(0, -0.02, -0.76), profile.tail, 'tail', 'lower', 1);
    }
    if (rig.wings) {
      pushVolume(rig.wings, new THREE.Vector3(-0.7, 0.22, -0.3), profile.wing, 'leftWing', 'torso', -1);
      pushVolume(rig.wings, new THREE.Vector3(0.7, 0.22, -0.3), profile.wing, 'rightWing', 'torso', 1);
    }

    // Kraken's four chains expose three separately animated pivots each.
    if (speciesId === 'abyss_kraken' && rig.tentacleJoints.length) {
      const segmentLengths = [0.38, 0.34, 0.3];
      rig.tentacleJoints.forEach((chain, chainIndex) => {
        const rootSide = chain[0]?.position.x ?? (chainIndex < 2 ? -1 : 1);
        const side: -1 | 1 = rootSide < 0 ? -1 : 1;
        chain.forEach((joint, jointIndex) => {
          const length = segmentLengths[jointIndex] ?? 0.3;
          pushVolume(
            joint,
            new THREE.Vector3(0, -length * 0.5, 0),
            [profile.tentacle[0], length * 0.58, profile.tentacle[2]],
            'tentacle',
            'torso',
            side,
            chainIndex * segmentLengths.length + jointIndex,
          );
        });
      });
    }

    return volumes;
  }

  private resolveFighterContact(attackOrigin: THREE.Vector3, target: FighterEntity): KaijuContactPoint {
    const rootScale = target.rig.root.scale;
    const bodyScale = target.rig.bodyGroup.scale;
    const contactOrigin = {
      x: target.pos.x,
      y: target.pos.y + target.rig.bodyGroup.position.y * rootScale.y,
      z: target.pos.z,
    };
    return resolveKaijuContactPoint(
      attackOrigin,
      contactOrigin,
      target.yaw,
      target.species.speciesId,
      {
        x: rootScale.x * bodyScale.x,
        y: rootScale.y * bodyScale.y,
        z: rootScale.z * bodyScale.z,
      },
      this.collectFighterHurtVolumes(target),
    );
  }

  private applyKaijuHit(
    target: FighterEntity,
    damage: number,
    baseKb: number,
    kbScaling: number,
    direction: THREE.Vector3,
    attacker: FighterEntity | null,
    label: string,
    shieldMult = 1.0,
    contact: KaijuContactPoint | null = null
  ): void {
    if (target.isInvulnerable || target.eliminated || damage <= 0) return;
    if (attacker && !this.isHostile(attacker, target)) return;
    const attackPower = attacker?.species.attackPower ?? 1;
    damage *= attackPower;
    baseKb *= attackPower;
    const impactPoint = contact
      ? new THREE.Vector3(contact.point.x, contact.point.y, contact.point.z)
      : new THREE.Vector3(target.pos.x, target.pos.y + 1.35, target.pos.z);
    target.impactDebugPoint.copy(impactPoint);
    target.impactDebugNormal.set(
      contact?.normal.x ?? -direction.x,
      contact?.normal.y ?? Math.max(0.18, -direction.y),
      contact?.normal.z ?? -direction.z,
    ).normalize();
    target.impactDebugZone = contact?.zone ?? 'torso';
    target.impactDebugPart = contact?.part ?? 'torso';
    target.impactDebugTimer = 1.25;
    this.impactDebugLastLabel = `${target.species.monsterName} · ${target.impactDebugPart.toUpperCase()} / ${target.impactDebugZone.toUpperCase()} · (${impactPoint.x.toFixed(2)}, ${impactPoint.y.toFixed(2)}, ${impactPoint.z.toFixed(2)})`;
    if (this.impactDebugEnabled) {
      setImpactDebugContact(target.impactDebugRig, impactPoint, target.impactDebugNormal, target.impactDebugZone);
    }

    if (target.combatState === CombatState.PARRYING) {
      this.sound.playParry();
      this.spawnShockRing(impactPoint, 0xffe066, 4.4, 0.28);
      this.spawnFloatingDamage(impactPoint, 'PARADA', '#fde047');
      this.postBanner('¡PARADA!', '#ffe066');
      if (target === this.me) {
        this.progress.successfulParries += 1;
        saveProgress(this.progress);
      }
      this.addFury(target, 7);
      if (
        target.isPlayer &&
        this.selectedMutation.effectType === MutationEffectType.PARRY_SHOCKWAVE &&
        attacker
      ) {
        const pushDir = _vecC.set(attacker.pos.x - target.pos.x, 0.4, attacker.pos.z - target.pos.z).normalize();
        this.applyKaijuHit(attacker, 6.0, this.selectedMutation.magnitude, 0.6, pushDir, target, 'Onda Parada', 1.0);
      }
      return;
    }

    if (target.reflectShieldTimer > 0 && attacker && target.pos.distanceTo(attacker.pos) <= 5.2 && label !== 'Reflejo') {
      this.sound.playParry();
      this.spawnShockRing(impactPoint, 0x38bdf8, 5.2, 0.3);
      this.spawnFloatingDamage(impactPoint, 'REFLEJO', '#38bdf8');
      const pushDir = _vecC.set(attacker.pos.x - target.pos.x, 0.45, attacker.pos.z - target.pos.z).normalize();
      this.applyKaijuHit(attacker, damage * 0.45, 13.0, 0.8, pushDir, target, 'Reflejo', 1.0);
    }

    if (target.combatState === CombatState.SHIELDING) {
      if (label !== 'Especial' && label !== 'Proyectil Desviado' && label !== 'Roca Lanzada' && label !== 'Rayo Orbital') {
        this.triggerAttackContact(attacker, 0.62);
      }
      target.shieldHealth = Math.max(0, target.shieldHealth - damage * 1.25 * shieldMult);
      this.sound.playHit(0.5);
      this.applySquash(target, 1.12, 0.9, 1.12);
      this.spawnBurst(impactPoint, 0x4db8ff, 6, 6, false);
      this.spawnFloatingDamage(impactPoint, 'BLOQUEO', '#7dd3fc');
      if (target.shieldHealth <= 0) this.triggerShieldBreak(target);
      return;
    }

    let releasedJoltVictimPose: JoltBodyPose | null = null;
    let keepJoltGrabThroughImpact = false;
    if (target.combatState === CombatState.GRABBED) {
      const hasPhysicalGrab = this.joltPrototype.hasCharacterGrab(target.id);
      // A restrained Kaiju should still react to ordinary hits. Only a heavy
      // blow breaks the tether; light/medium hits impart velocity while the
      // grab constraint continues to hold the victim.
      keepJoltGrabThroughImpact = hasPhysicalGrab && damage < 17 && baseKb < 22 && label !== 'Especial';
      if (!keepJoltGrabThroughImpact) {
        releasedJoltVictimPose = this.joltPrototype.releaseCharacterGrab(target.id);
        if (releasedJoltVictimPose) this.syncJoltPoseToFighter(target, releasedJoltVictimPose);
        const grabOwner = this.getAllFighters().find((fighter) => fighter.grabTarget === target);
        if (grabOwner) {
          grabOwner.grabTarget = null;
          grabOwner.grabHoldTimer = 0;
          this.clearGrappleMeters(grabOwner, target);
          this.clearGrabContact(grabOwner);
          grabOwner.rig.grabArrow.visible = false;
        }
        target.combatState = CombatState.NORMAL;
      }
    }

    let keepHeldObjectThroughImpact = false;
    if (target.rubbleThrowPending) {
      target.rubbleThrowPending = false;
      target.rubbleMesh.visible = false;
      target.rubbleThrowInheritedVelocity.set(0, 0, 0);
    }
    if (target.carryingRubble) {
      keepHeldObjectThroughImpact = Boolean(this.joltPrototype.readHeldObjectPose(target.id)) &&
        damage < 9 && baseKb < 15 && label !== 'Especial';
      if (!keepHeldObjectThroughImpact) {
        const droppedObjectPose = this.joltPrototype.releaseHeldObject(target.id);
        if (droppedObjectPose) {
          this.spawnBouncingDebris(droppedObjectPose.position, 0x6b7280, 4);
        }
        target.carryingRubble = false;
        target.rubbleMesh.visible = false;
      }
    }

    if (target.grabTarget) {
      const releasedAttackerGrab = this.joltPrototype.releaseCharacterGrab(target.id);
      if (releasedAttackerGrab) this.syncJoltPoseToFighter(target.grabTarget, releasedAttackerGrab);
      target.grabTarget.combatState = CombatState.NORMAL;
      target.grabTarget = null;
      target.grabHoldTimer = 0;
      this.clearGrabContact(target);
      target.rig.grabArrow.visible = false;
    }

    let effectiveDamage = target.shieldBuffTimer > 0 ? damage * 0.65 : damage;
    // Any hit breaks the ice; the Yeti's heavy blow shatters it.
    const shatters = target.frozenTimer > 0 && (label === 'Avalancha Polar' || label === 'Era Glacial');
    if (target.frozenTimer > 0) {
      this.clearFrost(target);
      this.spawnBurst(_vecA.set(target.pos.x, target.pos.y + 1.7, target.pos.z), 0xe0f2fe, shatters ? 30 : 10, shatters ? 16 : 8, false);
      if (shatters) {
        effectiveDamage *= SHATTER_DAMAGE;
        this.sound.playShieldBreak();
        this.spawnShockRing(target.pos, 0xe0f2fe, 7.5, 0.4);
        this.postBanner('¡FRACTURA!', '#bae6fd');
      }
    }
    const chills = Boolean(attacker) && getKaijuMoves(attacker!.species.speciesId).frost && !shatters && !COLDLESS_HITS.has(label);
    // The hit that freezes nails the rival to the spot instead of launching it.
    const freezes = chills && target.frostLayers === FROST_LAYERS - 1 && target.frostImmuneTimer <= 0 &&
      target.combatState !== CombatState.GRABBED;
    let isFinisherStrike = false;
    const snares = label === 'Azote de Raíces' && target.activeStatus === 'poison' && target.snareImmuneTimer <= 0 &&
      target.combatState !== CombatState.GRABBED;
    target.snareTimer = 0;
    const scorches = Boolean(attacker) && attacker!.moltenTimer > 0;
    if (scorches) effectiveDamage *= MOLTEN_DAMAGE;

    // Cinematic ¡REMATE! finisher against STAGGERED opponent!
    if (target.combatState === CombatState.STAGGERED && attacker && label !== 'Reflejo') {
      isFinisherStrike = true;
      effectiveDamage *= 1.85;
      target.staggerMeter = 0;
      attacker.advantageLabel = '¡REMATE!';
      attacker.advantageTimer = 2.2;
      if (attacker === this.me) this.finishersThisMatch += 1;
      this.finisherSlowMoActive = true;
      this.finisherSlowMoTimer = 0;
      this.finisherFocusPos.copy(target.pos);
      this.timeScale = 0.18;
      this.sound.playFinisher();
      this.triggerImpactFlash('#fde047');
      this.spawnShockRing(target.pos, 0xfde047, 10.5, 0.52);
      this.spawnShockRing(target.pos, 0xf43f5e, 7.2, 0.36);
      this.spawnGroundDecal(target.pos.x, target.pos.z, 'crack', 6.0);
      this.postBanner('¡REMATE CINEMATOGRÁFICO!', '#fde047');
    } else if (attacker) {
      if (target.combatState === CombatState.HITSTUN && attacker.comboCount >= 2) {
        attacker.advantageLabel = '¡VENTAJA!';
        attacker.advantageTimer = 1.5;
      } else if (target.attackAnimTimer > 0) {
        attacker.advantageLabel = 'CONTRAATAQUE';
        attacker.advantageTimer = 1.5;
        effectiveDamage *= 1.15;
      } else if (target.combatState === CombatState.SHIELD_BROKEN) {
        attacker.advantageLabel = 'CASTIGO';
        attacker.advantageTimer = 1.6;
        effectiveDamage *= 1.25;
      }
      // Build stagger meter on heavy/special/high-damage hits
      if (!target.isInvulnerable && target.combatState !== CombatState.STAGGERED) {
        const staggerGain = damage * (label === 'Especial' || label.includes('Avalancha') || label.includes('Erupción') || label.includes('Sobrecarga') || label.includes('Maelstrom') || label.includes('Azote') || label.includes('Corte') ? 1.65 : 0.75);
        target.staggerMeter = Math.min(100, target.staggerMeter + staggerGain);
        if (target.staggerMeter >= 100) {
          target.combatState = CombatState.STAGGERED;
          target.stateTimer = 2.6;
          target.vel.set(0, 6.5, 0);
          target.isOnFloor = false;
          this.sound.playShieldBreak();
          this.triggerImpactFlash('#facc15');
          this.spawnShockRing(impactPoint, 0xfacc15, 6.4, 0.36);
          this.spawnFloatingDamage(impactPoint, '¡ATURDIDO! ¡REMÁTALO!', '#facc15');
          this.postBanner(`¡${target.species.monsterName.toUpperCase()} ATURDIDO!`, '#facc15');
        }
      }
    }

    target.lastAttacker = attacker;
    target.lastHitLabel = isFinisherStrike ? '¡REMATE!' : label;
    target.heavyChargeTimer = 0;
    target.pendingStrike = null;
    target.attackAnimTimer = 0;
    target.rig.heavyChargeAura.visible = false;
    target.damagePercent = THREE.MathUtils.clamp(target.damagePercent + effectiveDamage, 0, 999);
    target.hitFlashTimer = isFinisherStrike ? 0.28 : 0.16;

    if (attacker === this.me) this.playerDamageDealt += effectiveDamage;
    else if (attacker) this.enemyDamageDealt += effectiveDamage;

    if (
      this.gameMode === 'challenge' &&
      this.selectedChallengeId === 'combo_trial' &&
      this.playerDamageDealt >= 120
    ) {
      this.finishMatch('player');
    }

    if (attacker && !this.ultimateActive) {
      this.addFury(attacker, effectiveDamage * FURY_PER_DAMAGE_DEALT);
    }
    if (!this.ultimateActive) {
      this.addFury(target, effectiveDamage * FURY_PER_DAMAGE_TAKEN);
    }

    this.spawnFloatingDamage(
      impactPoint,
      isFinisherStrike
        ? `¡REMATE! +${Math.round(effectiveDamage)}%`
        : target.shieldBuffTimer > 0
          ? `+${Math.round(effectiveDamage)}% (Esc)`
          : `+${Math.round(effectiveDamage)}%`,
      isFinisherStrike
        ? '#fde047'
        : target.shieldBuffTimer > 0
          ? '#7dd3fc'
          : attacker
            ? attacker.species.accentColor
            : '#fbbf24'
    );

    const kbMult = freezes || snares ? 0 : isFinisherStrike ? 1.55 : shatters ? 1.12 : 1.0;
    const kbSpeed = calculateKnockbackSpeed({
      damagePercent: target.damagePercent,
      effectiveDamage,
      targetWeight: target.weight * (this.isRooted(target) ? ROOT_WEIGHT : 1),
      baseKnockback: baseKb,
      scaling: kbScaling,
      weightBonus: target.shieldBuffTimer > 0 ? 155.0 : 100.0,
      multiplier: kbMult,
    });

    if (label !== 'Especial' && label !== 'Proyectil Desviado' && label !== 'Roca Lanzada' && label !== 'Rayo Orbital') {
      this.triggerAttackContact(attacker, THREE.MathUtils.clamp(kbSpeed / 21.0, 0.55, 1.5));
    }

    const normDir = _vecA.copy(direction).normalize();
    // A sufficiently strong hit interrupts an outgoing hold as well as a
    // victim's incoming hold. Release the captive without turning the hit into
    // a scripted throw; the impact merely knocks both bodies apart.
    if (target.grabTarget && effectiveDamage >= 7.5) {
      const captive = target.grabTarget as FighterEntity;
      this.joltPrototype.releaseCharacterGrab(target.id);
      target.grabTarget = null;
      target.grabHoldTimer = 0;
      this.clearGrabContact(target);
      this.clearGrappleMeters(target, captive);
      target.rig.grabArrow.visible = false;
      if (captive.combatState === CombatState.GRABBED) {
        captive.combatState = CombatState.NORMAL;
        captive.stateTimer = 0.12;
        captive.vel.copy(normDir).multiplyScalar(2.8).add(_vecB.set(0, 1.2, 0));
        captive.currentMoveLabel = 'Sujeción interrumpida';
      }
    }
    const physicalGrabStillActive = keepJoltGrabThroughImpact && target.combatState === CombatState.GRABBED;
    if (physicalGrabStillActive) {
      // Convert a modest game knockback into a velocity change. The bridge
      // scales by inverse mass so the result is independent of collider mass.
      const heldImpactDelta = _vecB.copy(normDir).multiplyScalar(
        THREE.MathUtils.clamp(kbSpeed * 0.16, 1.1, 4.8),
      );
      this.joltPrototype.applyVelocityChangeToGrabbedCharacter(target.id, heldImpactDelta);
      target.vel.set(0, 0, 0); // Jolt pose becomes authoritative while tethered.
      target.combatState = CombatState.GRABBED;
      target.stateTimer = 0;
    } else {
      if (keepJoltGrabThroughImpact) {
        // A stagger threshold can be reached during damage processing. In that
        // case break the physical hold and hand control back to the combat FSM.
        releasedJoltVictimPose = this.joltPrototype.releaseCharacterGrab(target.id);
        if (releasedJoltVictimPose) this.syncJoltPoseToFighter(target, releasedJoltVictimPose);
        const grabOwner = this.getAllFighters().find((fighter) => fighter.grabTarget === target);
        if (grabOwner) {
          grabOwner.grabTarget = null;
          grabOwner.grabHoldTimer = 0;
          this.clearGrappleMeters(grabOwner, target);
          this.clearGrabContact(grabOwner);
          grabOwner.rig.grabArrow.visible = false;
        }
      }
      target.vel.copy(normDir).multiplyScalar(kbSpeed);
      if (releasedJoltVictimPose) {
        target.vel.addScaledVector(releasedJoltVictimPose.velocity, 0.12).clampLength(0, 42);
        target.tumbleAngle += releasedJoltVictimPose.angularVelocity.z * 0.02;
      }
      target.combatState = kbSpeed >= 15.0 ? CombatState.LAUNCHED : CombatState.HITSTUN;
      target.stateTimer = THREE.MathUtils.clamp(kbSpeed / 35.0, 0.18, 0.85);
      target.isOnFloor = false;
    }

    if (keepHeldObjectThroughImpact && target.carryingRubble) {
      const objectWobble = _vecB.copy(normDir).multiplyScalar(
        THREE.MathUtils.clamp(kbSpeed * 0.075, 0.45, 2.2),
      );
      this.joltPrototype.applyVelocityChangeToHeldObject(target.id, objectWobble);
    }

    // Optional Jolt Active Ragdoll test pair: the gameplay root is handed to a
    // dynamic capsule only for significant impacts. All other fighters use the
    // deterministic active-balance controller above.
    applyActiveRagdollImpulse(target.activeRagdoll, {
      directionX: normDir.x, directionY: normDir.y, directionZ: normDir.z,
      knockbackSpeed: kbSpeed, damage: effectiveDamage, weight: target.weight,
      speciesId: target.species.speciesId, contactPart: contact?.part ?? 'torso',
      forceKnockdown: label.toLowerCase().includes('derribo'),
    });
    if (kbSpeed >= 18 && target.combatState !== CombatState.GRABBED && !this.joltPrototype.hasActiveRagdoll(target.id)) {
      _vecB.copy(target.pos).add(_vecC.set(0, 1.42, 0));
      _vecD.copy(normDir).multiplyScalar(THREE.MathUtils.clamp(kbSpeed * 0.13, 1.8, 6.8));
      if (this.joltPrototype.beginActiveRagdoll(target.id, _vecB, target.yaw, _vecD, target.weight)) {
        target.activeRagdollJoltTimer = 0.82;
        target.stateTimer = Math.max(target.stateTimer, 0.94);
        target.combatState = CombatState.LAUNCHED;
        target.vel.set(0, 0, 0);
      }
    }

    if (chills) this.addFrost(target, attacker);
    if (snares) this.snare(target);
    if (scorches) this.applyStatusEffect(target, 'burn', MOLTEN_BURN, attacker);
    if (attacker) this.addHeat(attacker, effectiveDamage * HEAT_PER_DAMAGE_DEALT);
    this.addHeat(target, effectiveDamage * HEAT_PER_DAMAGE_TAKEN);

    const localSin = Math.sin(-target.yaw);
    const localCos = Math.cos(-target.yaw);
    const localRight = normDir.x * localCos - normDir.z * localSin;
    const localFwd = normDir.x * localSin + normDir.z * localCos;
    const impactCue = resolveImpactReactionCue({
      moveLabel: label,
      attackerHeightDelta: attacker ? attacker.pos.y - target.pos.y : 0,
      launchDirectionY: normDir.y,
      localSide: contact?.side ?? localRight,
      knockbackSpeed: kbSpeed,
      contactZone: contact?.zone,
      contactPart: contact?.part,
      contactPartIndex: contact?.partIndex,
    });
    target.impactZone = impactCue.zone;
    target.impactPart = impactCue.part;
    target.impactPartIndex = impactCue.partIndex;
    target.impactSide = impactCue.side;
    target.impactReactDuration = impactCue.duration;
    target.impactReactTimer = Math.max(target.impactReactTimer, impactCue.duration);
    target.impactReactStrength = Math.max(target.impactReactStrength * 0.45, impactCue.intensity);
    // Etapa 10K: a second, slightly longer visual envelope eases surface deformation
    // back to the authored mesh pose without changing combat or collision values.
    target.impactDeformDuration = THREE.MathUtils.clamp(0.42 + kbSpeed * 0.012, 0.48, 0.86);
    target.impactDeformTimer = Math.max(target.impactDeformTimer, target.impactDeformDuration);
    target.impactDeformStrength = Math.max(target.impactDeformStrength * 0.38, THREE.MathUtils.clamp(kbSpeed / 22, 0.42, 1.28));
    const impulse = THREE.MathUtils.clamp(kbSpeed * 0.34, 2.2, 8.5);
    target.recoilVelX += localFwd * impulse;
    target.recoilVelZ -= localRight * impulse;
    this.applySquash(target, 1.24, 0.82, 0.86);
    if (target.combatState === CombatState.LAUNCHED) {
      kickLaunchTumble(target.launchTumble, _vecB.copy(normDir).multiplyScalar(kbSpeed), target.yaw, target.weight, impactCue.zone, impactCue.side);
    }

    this.sound.playHit(THREE.MathUtils.clamp(kbSpeed / 18.0, 0.6, 2.2), attacker ? attacker.comboCount : 0);
    this.screenShake = Math.max(this.screenShake, THREE.MathUtils.clamp(kbSpeed / 30.0, 0.18, 0.78));
    this.spawnBurst(
      impactPoint,
      this.getCombatAccentColor(attacker),
      kbSpeed >= 20 ? 15 : 8,
      kbSpeed >= 20 ? 13 : 8,
      false
    );

    if (this.gameMode === 'team_2v2' && kbSpeed >= 15.0) {
      this.spawnShockRing(
        _vecB.set(target.pos.x, target.pos.y + 0.35, target.pos.z),
        this.getCombatAccentColor(attacker),
        THREE.MathUtils.clamp(3.2 + kbSpeed * 0.08, 4.2, 6.0),
        0.24
      );
    }

    if (kbSpeed >= 26.0) {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.075);
      const finalDuel = this.isMultiFighterMode() && this.getLivingFighters().length === 2;
      if (finalDuel) {
        this.triggerKillCam(impactPoint, 'impact');
      }
    }
  }

  private triggerShieldBreak(f: FighterEntity): void {
    f.shieldHealth = 0;
    f.guardHeld = false;
    f.combatState = CombatState.SHIELD_BROKEN;
    f.stateTimer = 3.5;
    f.vel.y = 14.0;
    f.isOnFloor = false;
    this.sound.playShieldBreak();
    this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.4, f.pos.z), 0x66c2ff, 18, 12, false);
    this.spawnFloatingDamage(f.pos, 'ESCUDO ROTO', '#ef4444');
    this.postBanner('¡ESCUDO ROTO!', '#66c2ff');
  }

  private applyActionFrame(f: FighterEntity, frame: PlayerActionFrame, dt: number): void {
    f.isSprinting = false;
    if (f.beam) {
      f.beam.held = frame.ultimateHeld;
      if (frame.ultimateJustPressed) f.beam.presses += 1;
      f.guardHeld = false;
      return;
    }
    if (f.furyHold > 0) {
      const lost = f.combatState === CombatState.HITSTUN || f.combatState === CombatState.LAUNCHED ||
        f.combatState === CombatState.GRABBED || f.combatState === CombatState.HANGING_ON_LEDGE ||
        f.combatState === CombatState.KNOCKED_DOWN || f.combatState === CombatState.GETTING_UP;
      if (lost || f.furyMeter < 100) {
        f.furyHold = 0;
      } else if (!frame.ultimateHeld) {
        f.furyHold = 0;
        this.triggerUltimate(f);
        return;
      } else {
        f.furyHold += dt;
        if (f.furyHold >= BEAM_HOLD && this.canStartFuryBeam(f)) {
          this.startFuryBeam(f);
          return;
        }
      }
    }
    const lateralHeld = frame.leftHeld || frame.rightHeld;
    f.moveHeldTime = lateralHeld || frame.upHeld || frame.downHeld ? f.moveHeldTime + dt : 0;

    if (f.grabTarget) {
      f.grabUpHeld = frame.upHeld;
      f.grabDownHeld = frame.downHeld;
      f.grabBraceHeld = frame.guardHeld;
      if (Math.hypot(frame.moveX, frame.moveZ) > 0.15) {
        const len = Math.hypot(frame.moveX, frame.moveZ);
        f.grabThrowDirX = frame.moveX / len;
        f.grabThrowDirZ = frame.moveZ / len;
      }
      // Counts from the press, so a held button dives as soon as the rival is thrown down.
      f.verticalHeldTime = frame.verticalHeld ? f.verticalHeldTime + dt : 0;
      if (frame.jumpJustPressed) this.liftGrabbedRival(f);
      if (frame.heavyJustPressed || frame.verticalJustPressed) {
        this.performGrappleSlam(f, frame.verticalJustPressed);
      } else if (
        (frame.grabJustPressed || frame.attackJustPressed || frame.specialJustPressed) &&
        f.grabHoldTimer < GRAB_HOLD_DURATION - GRAB_THROW_MIN_HOLD
      ) {
        this.releaseGrabThrow(f);
      }
      return;
    }

    if (f.combatState === CombatState.GRABBED) {
      if (frame.specialJustPressed) this.addGrappleEscapePulse(f, 'special');
      else if (frame.heavyJustPressed) this.addGrappleEscapePulse(f, 'heavy');
      else if (frame.dodgeJustPressed) this.addGrappleEscapePulse(f, 'dodge');
      else if (frame.grabJustPressed) this.addGrappleEscapePulse(f, 'grab');
      else if (frame.attackJustPressed || frame.verticalJustPressed) this.addGrappleEscapePulse(f, 'attack');
      else if (frame.jumpJustPressed) this.addGrappleEscapePulse(f, 'jump');
      return;
    }

    if (f.combatState === CombatState.KNOCKED_DOWN) {
      if (frame.jumpJustPressed || frame.guardJustPressed) {
        requestActiveRagdollRecovery(f.activeRagdoll);
        f.combatState = CombatState.GETTING_UP;
        f.currentMoveLabel = 'Recuperándose';
        f.stateTimer = 0.68;
      }
      return;
    }
    if (f.combatState === CombatState.GETTING_UP) return;

    if (frame.guardJustPressed) {
      f.guardHeld = true;
      if (f.isOnFloor && f.combatState === CombatState.NORMAL && f.shieldHealth >= 15.0) {
        f.combatState = CombatState.PARRYING;
        f.stateTimer = 0.18;
      }
    }
    if (f.guardHeld && !frame.guardHeld) {
      f.guardHeld = false;
      if (f.combatState === CombatState.SHIELDING) f.combatState = CombatState.NORMAL;
    }

    if (f.combatState === CombatState.HANGING_ON_LEDGE) {
      if (frame.downHeld) {
        f.combatState = CombatState.NORMAL;
        f.ledgeCooldown = 1.0;
        f.vel.y = -3.0;
        f.tempInvulnTimer = 0;
        this.syncFighterInvulnerability(f);
        return;
      }
      if (frame.jumpJustPressed || frame.upHeld) {
        f.combatState = CombatState.NORMAL;
        f.ledgeCooldown = 0.6;
        f.tempInvulnTimer = 0;
        this.syncFighterInvulnerability(f);
        f.pos.x += f.ledgeNormalX * 2.2;
        f.pos.z += f.ledgeNormalZ * 2.2;
        f.pos.y = 0.35;
        f.vel.set(f.ledgeNormalX * 6.0, 9.2, f.ledgeNormalZ * 6.0);
        f.isOnFloor = false;
        f.jumpsRemaining = MAX_JUMPS;
        f.jumpSequence += 1;
        f.recoveryAvailable = true;
        this.sound.playJump();
        this.spawnShockRing(f.pos, 0x38bdf8, 3.0, 0.25);
        this.postBanner('¡SUBIDA DEL BORDE!', '#7dd3fc');
        return;
      }
      if (frame.attackJustPressed || frame.heavyJustPressed || frame.verticalJustPressed) {
        f.combatState = CombatState.NORMAL;
        f.ledgeCooldown = 0.65;
        f.tempInvulnTimer = 0;
        this.cancelRespawnInvuln(f);
        this.syncFighterInvulnerability(f);
        f.pos.x += f.ledgeNormalX * 2.3;
        f.pos.z += f.ledgeNormalZ * 2.3;
        f.pos.y = 0.35;
        f.vel.set(f.ledgeNormalX * 8.5, 4.5, f.ledgeNormalZ * 8.5);
        this.performComboOrDirectionalAttack(f, false, false, true);
        return;
      }
      return;
    }

    if (frame.ultimateJustPressed) {
      if (
        (f.combatState === CombatState.HITSTUN || f.combatState === CombatState.LAUNCHED) &&
        f.furyMeter >= 35
      ) {
        this.tryBurstBreaker(f);
        return;
      }
      if (f.furyMeter >= 100 && !this.ultimateActive) {
        // Letting go fires the ultimate; holding on, the beam.
        f.furyHold = Number.EPSILON;
        return;
      }
    }

    if (frame.tauntJustPressed && f.combatState === CombatState.NORMAL && f.heavyChargeTimer <= 0) {
      this.triggerTaunt(f);
      return;
    }

    // If carrying rubble, attack / grab / heavy / special hurls it in chosen direction
    if (
      f.carryingRubble &&
      (frame.grabJustPressed || frame.attackJustPressed || frame.heavyJustPressed || frame.specialJustPressed || frame.verticalJustPressed) &&
      f.combatState === CombatState.NORMAL
    ) {
      this.throwRubble(f, frame.moveX, frame.moveZ, frame.upHeld);
      return;
    }

    if (frame.dodgeJustPressed && f.combatState === CombatState.NORMAL) {
      const isCancel = f.dashCancelWindow > 0 || f.attackAnimTimer > 0;
      this.performDodge(f, frame.moveX, frame.moveZ, isCancel);
    }
    if (frame.heavyJustPressed && f.combatState === CombatState.NORMAL) {
      this.cancelRespawnInvuln(f);
      this.startHeavyAttack(f);
    }
    const vertical = frame.verticalJustPressed;
    const strikeJustPressed = frame.attackJustPressed || vertical;
    const dashElapsed = f.dodgeDuration - f.dodgeTimer;
    const canDashAttackCancel =
      f.combatState === CombatState.DODGING &&
      dashElapsed >= 0.085 &&
      strikeJustPressed;
    if (canDashAttackCancel) {
      f.combatState = CombatState.NORMAL;
      f.stateTimer = 0;
      f.attackCooldown = 0;
      f.bufferedAttack = false;
      this.cancelRespawnInvuln(f);
      this.performComboOrDirectionalAttack(f, vertical, vertical || (frame.downHeld && f.isOnFloor), !vertical);
    } else if (
      (strikeJustPressed || f.bufferedAttack) &&
      f.combatState === CombatState.NORMAL &&
      f.heavyChargeTimer <= 0
    ) {
      const canFireBuffered = f.attackCooldown <= 0 || f.dashCancelWindow > 0.24;
      if (strikeJustPressed || canFireBuffered) {
        const picksBlow = f.isOnFloor && f.moveHeldTime <= DIRECTION_TAP_TIME;
        // Up and down together is the vertical button: the floor or the air decides which blow it is.
        const useUp = strikeJustPressed ? vertical : f.bufferedUp;
        const useDown = strikeJustPressed ? vertical || (picksBlow && frame.downHeld) : f.bufferedDown && (f.isOnFloor || f.bufferedUp);
        const useLat = strikeJustPressed ? !vertical && picksBlow && lateralHeld : f.bufferedLateral;
        f.bufferedAttack = false;
        f.bufferedUp = false;
        f.bufferedDown = false;
        f.bufferedLateral = false;
        if (f.dashCancelWindow > 0.24 && f.attackCooldown > 0) {
          f.attackCooldown = 0;
        }
        this.cancelRespawnInvuln(f);
        this.performComboOrDirectionalAttack(f, useUp, useDown, useLat);
      }
    }

    this.updateDive(f, frame.verticalHeld, dt);

    if (
      frame.jumpJustPressed &&
      !f.isOnFloor &&
      f.jumpsRemaining <= 0 &&
      !f.hasJumpCancel &&
      (f.combatState === CombatState.NORMAL || f.combatState === CombatState.HITSTUN) &&
      f.heavyChargeTimer <= 0 &&
      f.recoveryAvailable
    ) {
      this.cancelRespawnInvuln(f);
      this.performAirRecovery(f);
    } else if (
      frame.specialJustPressed &&
      f.combatState === CombatState.NORMAL &&
      f.heavyChargeTimer <= 0
    ) {
      this.cancelRespawnInvuln(f);
      this.performSpecialProjectile(f);
    }

    if (frame.grabJustPressed && f.combatState === CombatState.NORMAL && f.heavyChargeTimer <= 0) {
      const grabCandidate = this.findCharacterGrabTarget(f);
      const nearRubble = this.findNearestRubble(f);
      if (grabCandidate || !nearRubble) {
        this.startGrab(f);
      } else {
        this.pickupRubble(f, nearRubble);
      }
    }

    f.jumpHeld = frame.jumpHeld;
    if (f.combatState === CombatState.LAUNCHED && !f.isOnFloor) steerLaunched(f.vel, frame.moveX, frame.moveZ, dt);
    if (f.combatState === CombatState.DODGING) {
      // Preserve the dash momentum instead of overwriting it with the walk lerp.
      f.isSprinting = false;
      const progress = 1 - THREE.MathUtils.clamp(f.dodgeTimer / Math.max(0.05, f.dodgeDuration), 0, 1);
      const decay = Math.pow(progress > 0.65 ? 0.84 : 0.96, dt * 60);
      f.vel.x *= decay;
      f.vel.z *= decay;
      if (f.dodgeDirection === 'forward') {
        const dashYaw = Math.atan2(f.dodgeDirX, f.dodgeDirZ);
        let dYaw = dashYaw - f.yaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        f.yaw += dYaw * at60(0.36, dt);
      }
    } else if (f.combatState === CombatState.NORMAL) {
      const slowMult =
        f.frostLayers > 0 ? 1 - FROST_SLOW * f.frostLayers : f.activeStatus === 'poison' ? 0.68 : f.activeStatus === 'ink' ? 0.76 : 1.0;
      const len = Math.hypot(frame.moveX, frame.moveZ);
      const hasMoveInput = len > 0.12 && f.heavyChargeTimer <= 0 && f.snareTimer <= 0;
      f.isSprinting = frame.runHeld && hasMoveInput && f.isOnFloor && f.dashEnergy > 2;
      if (hasMoveInput) {
        const ix = frame.moveX / Math.max(1, len);
        const iz = frame.moveZ / Math.max(1, len);
        // Pyroclast keeps a weighty walk with a dramatic explosive sprint burst.
        const sprintMultiplier = f.species.speciesId === 'pyroclast' ? 1.62 : 1.48;
        const speedMultiplier = f.isSprinting ? sprintMultiplier : 1.0;
        const accel = at60(f.isOnFloor ? (f.isSprinting ? 0.42 : 0.34) : 0.34 * f.airControl, dt);
        const kitMultiplier = (f.gliding ? GLIDE_SPEED : 1) * (1 + OVERDRIVE_SPEED * f.overdrive) * (f.coolingTimer > 0 ? COOLING_SPEED : 1);
        const reachedRival =
          f.comboStep > 0 && f.isOnFloor &&
          this.getHostilesInRange(f, f.pos, COMBO_STOP_RANGE).some(
            (o) => (o.pos.x - f.pos.x) * ix + (o.pos.z - f.pos.z) * iz > 0
          );
        const targetSpeed = reachedRival ? 0 : f.walkSpeed * speedMultiplier * slowMult * kitMultiplier;
        f.vel.x = THREE.MathUtils.lerp(f.vel.x, ix * targetSpeed, accel);
        f.vel.z = THREE.MathUtils.lerp(f.vel.z, iz * targetSpeed, accel);
        const targetYaw = Math.atan2(ix, iz);
        let diff = targetYaw - f.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        f.yaw += diff * at60(0.34, dt);
      } else if (f.isOnFloor) {
        const brake = f.walkSpeed * 14.4 * dt;
        f.vel.x -= THREE.MathUtils.clamp(f.vel.x, -brake, brake);
        f.vel.z -= THREE.MathUtils.clamp(f.vel.z, -brake, brake);
      }

      if (frame.jumpJustPressed && f.heavyChargeTimer <= 0 && f.snareTimer <= 0 && (f.jumpsRemaining > 0 || f.hasJumpCancel)) {
        const isJumpCancel = f.hasJumpCancel;
        const isDoubleJump = !f.isOnFloor && !isJumpCancel;
        if (isJumpCancel) {
          f.hasJumpCancel = false;
          f.attackCooldown = 0;
          f.attackAnimTimer = 0;
          f.dashCancelWindow = 0;
          f.jumpsRemaining = Math.max(1, f.jumpsRemaining);
        } else {
          f.jumpsRemaining -= 1;
        }
        f.vel.y = isJumpCancel
          ? f.jumpVelocity * 1.12
          : isDoubleJump
            ? f.jumpVelocity * 0.94
            : f.jumpVelocity;
        f.isOnFloor = false;
        f.jumpSequence += 1;
        this.applySquash(f, 0.84, 1.22, 0.84);
        this.sound.playJump();
        if (isJumpCancel) {
          this.spawnShockRing(f.pos, 0x38bdf8, 3.6, 0.24);
          this.spawnFloatingDamage(_vecB.set(f.pos.x, f.pos.y + 2.2, f.pos.z), '¡SALTO CANCEL!', '#38bdf8');
        } else if (isDoubleJump) {
          this.spawnShockRing(f.pos, 0xe2e8f0, 2.8, 0.22);
        }
      }
    }
  }

  /** Tapping the vertical button in the air only sends the rival down; holding it takes the kaiju down too. */
  private updateDive(f: FighterEntity, held: boolean, dt: number): void {
    f.verticalHeldTime = held ? f.verticalHeldTime + dt : 0;
    if (!f.diveReady || f.combatState !== CombatState.NORMAL) return;
    if (f.isOnFloor) {
      f.diveReady = false;
    } else if (f.verticalHeldTime >= DIVE_HOLD_TIME) {
      f.meteorActive = true;
      // Straight down: with its running speed it would land metres past the rival below.
      f.vel.x = 0;
      f.vel.y = DIVE_SPEED;
      f.vel.z = 0;
    } else if (!held) {
      f.diveReady = false;
      if (f.meteorActive) f.vel.y = Math.max(f.vel.y, DIVE_SPEED / 3);
      f.meteorActive = false;
    }
  }

  /** The diving body hurts whoever it falls on, and its crash whoever stands close. */
  private strikeWithDive(f: FighterEntity, crash: boolean): void {
    if (f.combatState !== CombatState.NORMAL) return;
    const feet = new THREE.Vector3(f.pos.x, f.pos.y + 0.6, f.pos.z);
    const kbBoost =
      f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BOOST_KNOCKBACK
        ? this.selectedMutation.magnitude
        : 1.0;
    for (const other of this.getLivingFighters()) {
      if (f.diveHits.has(other) || !this.isHostile(f, other)) continue;
      const contact = this.resolveFighterContact(feet, other);
      if (contact.distance > (crash ? DIVE_CRASH_REACH : DIVE_FALL_REACH)) continue;
      f.diveHits.add(other);
      const dir = new THREE.Vector3(other.pos.x - f.pos.x, 0, other.pos.z - f.pos.z);
      if (dir.lengthSq() < 0.01) dir.set(Math.sin(f.yaw), 0, Math.cos(f.yaw));
      // In the air it drags the rival down; on the ground it sends them flying away.
      dir.normalize();
      if (other.isOnFloor) dir.multiplyScalar(0.8).setY(0.6);
      else dir.multiplyScalar(0.38).setY(-0.92);
      this.applyKaijuHit(other, 15.0, 15.0, 1.05 * kbBoost, dir.normalize(), f, 'Picada', 1.35, contact);
      this.registerComboHit(f, 15.0);
      this.gainOverdrive(f);
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.06);
    }
  }

  private raiseCpuGuard(ai: FighterEntity, seconds: number, parry: boolean): void {
    ai.guardHeld = true;
    ai.combatState = parry ? CombatState.PARRYING : CombatState.SHIELDING;
    ai.stateTimer = parry ? 0.18 : 0;
    ai.aiShieldTimer = seconds;
  }

  /** What each kaiju's kit waits for: the moment to go all in. */
  private cpuSeesOpening(ai: FighterEntity, target: FighterEntity): boolean {
    if (target.combatState === CombatState.SHIELD_BROKEN || target.combatState === CombatState.STAGGERED) return true;
    const moves = getKaijuMoves(ai.species.speciesId);
    return ai.moltenTimer > 0 || ai.overdrive > 0 || target.snareTimer > 0 ||
      (moves.magneticReach > 0 && target.activeStatus === 'shock') ||
      (moves.pullReach > 0 && target.activeStatus === 'ink') ||
      (moves.rootReach > 0 && target.activeStatus === 'poison' && target.snareImmuneTimer <= 0) ||
      (moves.frost && (target.frostLayers > 0 || target.frozenTimer > 0));
  }

  private handleEnemyAI(ai: FighterEntity, target: FighterEntity, dt: number): void {
    ai.isSprinting = false;
    if (ai.beam) {
      ai.beam.held = ai.beam.caught.size > 0;
      if (ai.beam.phase === 'clash' && this.gameMode !== 'practice') {
        ai.beam.cpuPressTimer -= dt;
        if (ai.beam.cpuPressTimer <= 0) {
          ai.beam.presses += 1;
          ai.beam.cpuPressTimer += (0.6 + Math.random() * 0.8) / CPU_CLASH_RATE[this.cpuDifficulty];
        }
      }
      return;
    }
    // Control states must run before practice-mode behavior gates. A practice
    // dummy still needs to escape a hold and stand up after a knockdown.
    if (ai.combatState === CombatState.GRABBED) {
      ai.aiTimer -= dt;
      if (ai.aiTimer <= 0) {
        const difficultyScale = this.gameMode === 'practice'
          ? 0.12
          : this.cpuDifficulty === 'nightmare' ? 0.82
            : this.cpuDifficulty === 'hard' ? 0.68
              : this.cpuDifficulty === 'normal' ? 0.5 : 0.34;
        ai.aiTimer = 0.18 + Math.random() * 0.12;
        if (Math.random() < difficultyScale) {
          const action = Math.random() < 0.24 ? 'heavy' : Math.random() < 0.58 ? 'dodge' : 'attack';
          this.addGrappleEscapePulse(ai, action);
        }
      }
      return;
    }

    if (ai.combatState === CombatState.KNOCKED_DOWN) {
      if (ai.activeRagdoll.mode === 'downed' && ai.activeRagdoll.downTimer <= 0.32) {
        requestActiveRagdollRecovery(ai.activeRagdoll);
        ai.combatState = CombatState.GETTING_UP;
      }
      return;
    }
    if (ai.combatState === CombatState.GETTING_UP) return;

    if (this.gameMode === 'practice') {
      if (this.practiceBehavior === 'idle') {
        if (ai.isOnFloor && ai.combatState === CombatState.NORMAL) {
          ai.vel.x *= 0.82 ** (dt * 60);
          ai.vel.z *= 0.82 ** (dt * 60);
        }
        return;
      }
      if (this.practiceBehavior === 'shield') {
        if (ai.isOnFloor && ai.combatState === CombatState.NORMAL && ai.shieldHealth > 10) {
          ai.guardHeld = true;
          ai.combatState = CombatState.SHIELDING;
          ai.shieldHealth = ai.maxShieldHealth;
        }
        return;
      }
    }

    const cfg = CPU_DIFFICULTIES[this.cpuDifficulty];

    if (ai.grabTarget) {
      if (ai.grabHoldTimer < GRAB_HOLD_DURATION - (getKaijuMoves(ai.species.speciesId).squeeze > 0 ? 1.55 : 0.5)) {
        const toTargetX = target.pos.x - ai.pos.x;
        const toTargetZ = target.pos.z - ai.pos.z;
        const length = Math.hypot(toTargetX, toTargetZ) || 1;
        ai.grabThrowDirX = toTargetX / length;
        ai.grabThrowDirZ = toTargetZ / length;
        const slamChance = this.cpuDifficulty === 'nightmare' ? 0.42
          : this.cpuDifficulty === 'hard' ? 0.32
            : this.cpuDifficulty === 'normal' ? 0.2 : 0.1;
        if (Math.random() < slamChance) this.performGrappleSlam(ai);
        else this.releaseGrabThrow(ai);
      }
      return;
    }

    ai.aiTimer -= dt;
    if (ai.aiShieldTimer > 0) {
      ai.aiShieldTimer -= dt;
      if (ai.aiShieldTimer <= 0) {
        ai.guardHeld = false;
        if (ai.combatState === CombatState.SHIELDING) ai.combatState = CombatState.NORMAL;
      }
    }
    if (ai.combatState === CombatState.HANGING_ON_LEDGE) {
      if (ai.ledgeHangTimer < 2.2) {
        ai.combatState = CombatState.NORMAL;
        ai.ledgeCooldown = 0.7;
        ai.pos.x += ai.ledgeNormalX * 2.2;
        ai.pos.z += ai.ledgeNormalZ * 2.2;
        ai.pos.y = 0.35;
        ai.vel.set(ai.ledgeNormalX * 6.0, 9.0, ai.ledgeNormalZ * 6.0);
        ai.jumpsRemaining = MAX_JUMPS;
        ai.jumpSequence += 1;
        ai.recoveryAvailable = true;
      }
      return;
    }

    // Launched, it leans back towards the arena like a player would.
    if (ai.combatState === CombatState.LAUNCHED && !ai.isOnFloor && this.cpuDifficulty !== 'easy') {
      steerLaunched(ai.vel, -ai.pos.x, -ai.pos.z, dt);
    }
    if (ai.combatState !== CombatState.NORMAL || ai.heavyChargeTimer > 0) return;

    if (ai.snareTimer > 0) {
      // Held by roots: it can only hit back or cover itself.
      if (ai.aiTimer > 0) return;
      ai.aiTimer = CPU_DIFFICULTIES[this.cpuDifficulty].aiDelayMin + 0.15;
      if (target.pos.distanceTo(ai.pos) <= 3.9) {
        this.performComboOrDirectionalAttack(ai, false, false, false);
      } else if (ai.isOnFloor && ai.shieldHealth > 35) {
        this.raiseCpuGuard(ai, 0.55, true);
      }
      return;
    }

    if (this.gameMode !== 'practice' && this.cpuAnswersBeam(ai, cfg.parryChance)) return;
    if (ai.furyMeter < 100) ai.aiBeamWait = null;
    else if (!this.ultimateActive && this.gameMode !== 'practice') {
      const reach = getKaijuMoves(ai.species.speciesId).ultimateReach;
      const distance = target.pos.distanceTo(ai.pos);
      // With the meter full it either wants the ultimate, or saves it a while for a beam from afar.
      ai.aiBeamWait ??= Math.random() < 0.5 ? 6 : 0;
      ai.aiBeamWait -= dt;
      if (ai.isOnFloor && target.combatState !== CombatState.DODGING && distance > (ai.aiBeamWait > 0 ? 6.5 : reach) && Math.random() < at60(0.05, dt)) {
        this.startFuryBeam(ai);
        return;
      }
      if (ai.aiBeamWait <= 0 && distance <= reach - 1) {
        this.triggerUltimate(ai);
        return;
      }
    }

    const smartRatio =
      this.cpuDifficulty === 'nightmare' ? 0.92
        : this.cpuDifficulty === 'hard' ? 0.72
          : this.cpuDifficulty === 'normal' ? 0.45 : 0.2;

    // 1) Evade active arena events (rings, earthquake, tidal wave)
    if (this.activeEvent && this.gameMode !== 'practice') {
      const ev = this.activeEvent;
      if (
        (ev.kind === 'airstrike' || ev.kind === 'volcano_eruption' || ev.kind === 'harbor_storm') &&
        !ev.triggered &&
        ev.timer >= 0.45
      ) {
        for (const t of ev.targets) {
          const dEvent = Math.hypot(ai.pos.x - t.x, ai.pos.z - t.z);
          if (dEvent < 6.4 && ai.dashEnergy >= 35 && Math.random() < smartRatio * dt * 4.5) {
            const awayX = (ai.pos.x - t.x) / Math.max(0.2, dEvent);
            const awayZ = (ai.pos.z - t.z) / Math.max(0.2, dEvent);
            this.performDodge(ai, awayX, awayZ, false);
            return;
          }
        }
      } else if (ev.kind === 'earthquake' && !ev.triggered && ev.timer >= 0.95 && ai.isOnFloor && Math.random() < at60(smartRatio * 0.7, dt)) {
        ai.vel.y = ai.jumpVelocity * 1.05;
        ai.isOnFloor = false;
        ai.jumpSequence += 1;
        ai.jumpsRemaining = MAX_JUMPS - 1;
        this.sound.playJump();
        return;
      } else if (ev.kind === 'wave' && Math.abs(ai.pos.z - ev.waveZ) < 6.5 && ev.waveZ < ai.pos.z && ai.isOnFloor && Math.random() < at60(smartRatio * 0.65, dt)) {
        ai.vel.y = ai.jumpVelocity * 1.12;
        ai.isOnFloor = false;
        ai.jumpSequence += 1;
        ai.jumpsRemaining = MAX_JUMPS - 1;
        this.sound.playJump();
        return;
      }
    }

    // Gets off the track before the train comes, and off the train before it leaves the arena.
    const train = this.biome?.platforms.find((p) => p.spec.pass);
    const arrival = train ? trainArrival(train, ai.pos.z) : null;
    if (train && arrival !== null && ai.combatState === CombatState.NORMAL && Math.abs(ai.pos.x - train.x) < 3.4) {
      const riding = ai.platform === train;
      const onTrack = !riding && ai.pos.y > 4 && ai.pos.y < train.y && arrival > 0 && arrival < 0.5 + smartRatio * 1.3;
      if (onTrack || (riding && ai.pos.z > 2)) {
        ai.vel.x = THREE.MathUtils.lerp(ai.vel.x, -Math.sign(train.x) * ai.walkSpeed * 1.4, at60(0.3, dt));
        ai.vel.z *= 0.85 ** (dt * 60);
        return;
      }
    }

    // 2) Proactive combo extensions: Uppercut jump-cancel & dash-cancel follow-up
    if (ai.hasJumpCancel && Math.random() < at60(smartRatio * 0.8, dt)) {
      ai.hasJumpCancel = false;
      ai.attackCooldown = 0;
      ai.attackAnimTimer = 0;
      ai.dashCancelWindow = 0;
      ai.vel.y = ai.jumpVelocity * 1.12;
      ai.isOnFloor = false;
      ai.jumpSequence += 1;
      ai.jumpsRemaining = Math.max(1, ai.jumpsRemaining);
      this.sound.playJump();
      return;
    }

    const nearEdge = Math.abs(ai.pos.x) > ARENA_HALF_W - 2.6 || Math.abs(ai.pos.z) > ARENA_HALF_D - 2.6;
    // Beyond the edge is fine while a platform holds the CPU, or when jumping to a rival who stands on one.
    const footing = findPlatformSupport(this.biome?.platforms ?? [], ai.pos);
    const goal = target.platform && target.isOnFloor ? target.platform : null;
    const crossing = goal !== null && ai.jumpsRemaining > 0 && ai.pos.y > -1;
    const offEdge = nearEdge && !footing && !crossing;
    let moveX = target.pos.x - ai.pos.x;
    let moveZ = target.pos.z - ai.pos.z;
    const dist = Math.hypot(moveX, moveZ);
    const style = CPU_STYLES[ai.species.speciesId];
    // Glides back to the arena, over a gap, or towards a rival who is still far.
    ai.jumpHeld = offEdge || crossing || dist > 4;

    const opening = this.cpuSeesOpening(ai, target);
    ai.aiStanceTimer -= dt;
    if (ai.aiStanceTimer <= 0) {
      ai.aiStanceTimer = 1.5 + Math.random() * 1.5;
      ai.aiWaiting = Math.random() < style.patience;
    }
    const waiting = !opening && (ai.aiWaiting || ai.coolingTimer > 0) && !offEdge && !goal && !this.suddenDeathActive;

    // Each attack it sees coming is one chance to cover itself.
    if (target.attackSequence !== ai.aiSeenAttack) {
      ai.aiSeenAttack = target.attackSequence;
      const incoming = target.heavyChargeTimer > 0 ? 7 : target.pendingStrike ? 5 : 0;
      if (
        dist <= incoming && ai.isOnFloor && ai.attackAnimTimer <= 0 && ai.shieldHealth > 35 &&
        Math.random() < Math.min(0.8, cfg.parryChance * 1.6 * style.guard)
      ) {
        this.raiseCpuGuard(ai, 0.4 + Math.random() * 0.3, Math.random() < cfg.parryChance);
        return;
      }
    }

    if (ai.dashCancelWindow > 0.14 && dist > 3.2 && dist < 10.0 && ai.dashEnergy >= 40 && Math.random() < at60(smartRatio * 0.42 * style.dash, dt)) {
      this.performDodge(ai, moveX / Math.max(0.1, dist), moveZ / Math.max(0.1, dist), true);
      return;
    }

    const recentering = footing !== null && nearEdge && dist <= 3.2 && target.pos.y > ai.pos.y - STEP_UP;
    if (recentering) {
      moveX = footing.x - ai.pos.x;
      moveZ = footing.z - ai.pos.z;
    }
    const climbing = goal !== null && goal.y > ai.pos.y + STEP_UP && dist < 11;
    const gapAhead = crossing && nearEdge && !footing;
    if (!offEdge && (climbing || gapAhead || ai.platformBlocked) && (ai.isOnFloor ? Math.random() < at60(0.08, dt) : ai.jumpsRemaining > 0 && ai.vel.y < 0.5)) {
      this.cpuJump(ai);
    }

    if (offEdge) {
      moveX = -ai.pos.x;
      moveZ = -ai.pos.z;
      if (cfg.smartRecovery && !ai.isOnFloor && ai.pos.y < -1.2 && ai.recoveryAvailable) {
        this.performAirRecovery(ai);
      } else if (!ai.isOnFloor && ai.jumpsRemaining > 0 && ai.vel.y < -2.0) {
        ai.jumpsRemaining -= 1;
        ai.vel.y = ai.jumpVelocity * 0.94;
        ai.jumpSequence += 1;
        this.spawnShockRing(ai.pos, 0xe2e8f0, 2.4, 0.2);
      } else if (ai.isOnFloor && Math.random() < at60(0.06, dt)) {
        ai.vel.y = ai.jumpVelocity;
        ai.isOnFloor = false;
        ai.jumpSequence += 1;
        ai.jumpsRemaining = MAX_JUMPS - 1;
      }
    }

    const slowMult =
      ai.frostLayers > 0 ? 1 - FROST_SLOW * ai.frostLayers : ai.activeStatus === 'poison' ? 0.68 : ai.activeStatus === 'ink' ? 0.76 : 1.0;
    const kitMult = (ai.gliding ? GLIDE_SPEED : 1) * (1 + OVERDRIVE_SPEED * ai.overdrive) * (ai.coolingTimer > 0 ? COOLING_SPEED : 1);
    const mLen = Math.hypot(moveX, moveZ) || 1;
    const dirX = moveX / mLen;
    const dirZ = moveZ / mLen;
    const targetYaw = Math.atan2(dirX, dirZ);
    let diff = targetYaw - ai.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ai.yaw += diff * at60(0.18, dt);

    const moves = getKaijuMoves(ai.species.speciesId);
    const backingOff = waiting && dist < style.keep - 1 && !nearEdge;
    if (waiting && moves.rootReach > 0 && dist > 3.9 && ai.isOnFloor) {
      // Plants itself: standing still it takes root and heals.
      ai.vel.x *= 0.7 ** (dt * 60);
      ai.vel.z *= 0.7 ** (dt * 60);
    } else if (backingOff) {
      const speed = ai.walkSpeed * 0.75 * cfg.speedMult * slowMult * kitMult;
      ai.vel.x = THREE.MathUtils.lerp(ai.vel.x, -dirX * speed, at60(0.2, dt));
      ai.vel.z = THREE.MathUtils.lerp(ai.vel.z, -dirZ * speed, at60(0.2, dt));
    } else if (dist > (waiting ? style.keep + 1.5 : 3.2) || offEdge || recentering) {
      ai.isSprinting = (style.sprint === 'always' || (opening && style.sprint === 'opening')) && dist > 5 && !offEdge && ai.isOnFloor && ai.dashEnergy > 25 && cfg.smartRecovery;
      const speed = ai.walkSpeed * (ai.isSprinting ? 1.48 : 1) * cfg.speedMult * slowMult * kitMult;
      ai.vel.x = THREE.MathUtils.lerp(ai.vel.x, dirX * speed, at60(0.2, dt));
      ai.vel.z = THREE.MathUtils.lerp(ai.vel.z, dirZ * speed, at60(0.2, dt));
    } else {
      ai.vel.x = THREE.MathUtils.lerp(ai.vel.x, -dirZ * ai.aiStrafeSign * ai.walkSpeed * 0.48 * slowMult, at60(0.16, dt));
      ai.vel.z = THREE.MathUtils.lerp(ai.vel.z, dirX * ai.aiStrafeSign * ai.walkSpeed * 0.48 * slowMult, at60(0.16, dt));
    }

    // 3) Parry or side-dash incoming hostile projectiles
    for (const p of this.projectiles) {
      if (p.shooter === ai) continue;
      if (p.pos.distanceTo(ai.pos) < 6.0 && ai.isOnFloor) {
        if (Math.random() < at60(Math.min(0.8, cfg.parryChance * style.guard), dt)) {
          ai.combatState = CombatState.PARRYING;
          ai.stateTimer = 0.2;
          return;
        }
        if (ai.dashEnergy >= 40 && Math.random() < smartRatio * 0.35 * style.dash * dt * 6) {
          const perpX = -p.vel.z;
          const perpZ = p.vel.x;
          const pLen = Math.hypot(perpX, perpZ) || 1;
          this.performDodge(ai, (perpX / pLen) * ai.aiStrafeSign, (perpZ / pLen) * ai.aiStrafeSign, false);
          return;
        }
      }
    }

    if (
      getKaijuMoves(ai.species.speciesId).frost && target.frozenTimer > HEAVY_CHARGE && dist <= 5.5 &&
      ai.heavyCooldown <= 0 && ai.attackCooldown <= 0 && Math.random() < smartRatio * dt * 9
    ) {
      this.startHeavyAttack(ai);
      return;
    }

    const near = dist <= 3.9 * moves.reach;
    // Follows a jab up with the rest of the combo instead of starting over.
    if (ai.comboStep > 0 && near && ai.isOnFloor && ai.attackCooldown <= 0 && Math.random() < at60(smartRatio * 0.08 * style.attack, dt)) {
      this.performComboOrDirectionalAttack(ai, false, false, false);
      return;
    }
    // Goes up after a rival it has just launched.
    if (!ai.isOnFloor && ai.jumpsRemaining > 0 && ai.vel.y < 0 && dist < 8 && target.pos.y > ai.pos.y + 1 && Math.random() < at60(0.1 * style.air, dt)) {
      this.cpuJump(ai);
    }

    if (ai.aiTimer > 0) return;
    ai.aiTimer = cfg.aiDelayMin + Math.random() * cfg.aiDelaySpan;
    ai.aiStrafeSign = Math.random() < 0.5 ? -1 : 1;

    if (!ai.isOnFloor && dist <= 4.6) {
      // Aerial juggle follow-up or meteor slam when opponent is lower
      if (Math.random() < cfg.attackChance * (0.6 + style.air)) this.performComboOrDirectionalAttack(ai, false, target.pos.y + 1.2 < ai.pos.y, false);
      return;
    }

    const options: [chance: number, act: () => void][] = [];
    const rivalGuards = target.combatState === CombatState.SHIELDING || target.combatState === CombatState.PARRYING;
    const pullReach = Math.max(moves.rootReach * 0.8, target.activeStatus === 'ink' ? moves.inkedPullReach : moves.pullReach);
    if (near) {
      const attack = cfg.attackChance * style.attack * (rivalGuards ? 0.5 : 1);
      if (target.damagePercent < 95) options.push([attack * 0.3, () => this.performComboOrDirectionalAttack(ai, true, false, false)]);
      options.push([attack * 0.25, () => this.performComboOrDirectionalAttack(ai, false, true, false)]);
      options.push([attack * 0.45, () => this.performComboOrDirectionalAttack(ai, false, false, false)]);
      // A shield does not stop a grab.
      if (dist <= 3.5 && ai.grabCooldown <= 0) options.push([cfg.grabChance * style.grab * (rivalGuards ? 3 : 1), () => this.startGrab(ai)]);
      if (ai.isOnFloor && ai.shieldHealth > 35) options.push([0.12 * style.guard, () => this.raiseCpuGuard(ai, 0.55, true)]);
    } else {
      if (target.activeStatus === 'shock' && this.findCharacterGrabTarget(ai) === target) options.push([2, () => this.startGrab(ai)]);
      if (dist > 6 && dist < 13.5 && ai.dashEnergy >= 45 && !waiting) {
        options.push([(0.3 + smartRatio * 0.2) * style.dash, () => this.performDodge(ai, dirX, dirZ, false)]);
      }
      if (dist > 5.5 && dist < 32 && ai.specialCooldown <= 0) {
        options.push([(cfg.specialChance + 0.1) * style.special, () => this.performSpecialProjectile(ai)]);
      }
      if (dist > 4 && ai.isOnFloor && !waiting) options.push([0.05 + 0.6 * style.air, () => this.cpuJump(ai)]);
    }
    if (dist <= Math.max(4.8, pullReach) && ai.heavyCooldown <= 0) {
      options.push([cfg.heavyChance * style.heavy * (opening ? 3 : 1), () => this.startHeavyAttack(ai)]);
    }
    // Chances under 1 in total leave room for doing nothing; over 1 they share the turn.
    let roll = Math.random() * Math.max(1, options.reduce((sum, [chance]) => sum + chance, 0));
    for (const [chance, act] of options) {
      roll -= chance;
      if (roll < 0) {
        act();
        return;
      }
    }
  }

  private cpuJump(ai: FighterEntity): void {
    ai.jumpsRemaining = ai.isOnFloor ? MAX_JUMPS - 1 : ai.jumpsRemaining - 1;
    ai.vel.y = ai.jumpVelocity;
    ai.isOnFloor = false;
    ai.jumpSequence += 1;
    this.sound.playJump();
  }

  private resolveStructureCollisions(f: FighterEntity): number {
    let supportY = -999;
    if (f.combatState === CombatState.GRABBED || !this.biome) return supportY;

    const fRadius = 0.95;

    for (const s of this.biome.structures) {
      // Collapsed rubble mounds remain walkable low terrain!
      if (s.collapseState === 'rubble') {
        const d = Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z);
        if (d <= s.rubbleRadius + fRadius * 0.4 && f.pos.y >= s.rubbleHeight - 0.95 && f.vel.y <= 0.5) {
          if (s.rubbleHeight > supportY) supportY = s.rubbleHeight;
        }
        continue;
      }
      if (!s.alive || s.collapseState === 'falling') continue;

      let insideHoriz = false;
      let nx = 0;
      let nz = 0;
      let pushX = f.pos.x;
      let pushZ = f.pos.z;

      if (s.spec.shape === 'cylinder') {
        const dx = f.pos.x - s.pos.x;
        const dz = f.pos.z - s.pos.z;
        const dist = Math.hypot(dx, dz);
        const minR = s.radius + fRadius;
        if (dist < minR) {
          insideHoriz = true;
          const inv = dist > 0.001 ? 1 / dist : 1;
          nx = dist > 0.001 ? dx * inv : 0;
          nz = dist > 0.001 ? dz * inv : 1;
          pushX = s.pos.x + nx * minR;
          pushZ = s.pos.z + nz * minR;
        }
      } else {
        const minX = s.pos.x - (s.halfW + fRadius);
        const maxX = s.pos.x + (s.halfW + fRadius);
        const minZ = s.pos.z - (s.halfD + fRadius);
        const maxZ = s.pos.z + (s.halfD + fRadius);
        if (f.pos.x > minX && f.pos.x < maxX && f.pos.z > minZ && f.pos.z < maxZ) {
          insideHoriz = true;
          const dL = Math.abs(f.pos.x - minX);
          const dR = Math.abs(maxX - f.pos.x);
          const dF = Math.abs(f.pos.z - minZ);
          const dB = Math.abs(maxZ - f.pos.z);
          const m = Math.min(dL, dR, dF, dB);
          if (m === dL) {
            nx = -1;
            pushX = minX;
          } else if (m === dR) {
            nx = 1;
            pushX = maxX;
          } else if (m === dF) {
            nz = -1;
            pushZ = minZ;
          } else {
            nz = 1;
            pushZ = maxZ;
          }
        }
      }

      if (!insideHoriz) continue;

      if (f.pos.y >= s.height - 1.15 && f.vel.y <= 0.5) {
        if (s.height > supportY) supportY = s.height;
        continue;
      }

      if (f.pos.y < s.height - 0.1) {
        f.pos.x = pushX;
        f.pos.z = pushZ;

        const intoSpeed = -(f.vel.x * nx + f.vel.z * nz);
        const isWallSlam =
          f.wallSlamCooldown <= 0 &&
          ((f.combatState === CombatState.LAUNCHED || f.combatState === CombatState.HITSTUN) && intoSpeed >= 6.5);
        const isRamImpact =
          f.wallSlamCooldown <= 0 && f.combatState === CombatState.DODGING && intoSpeed >= 9.0;

        if (isWallSlam) {
          const impactDmg = THREE.MathUtils.clamp(intoSpeed * 2.1, 20, 58);
          this.damageStructure(s, _vecA.set(f.pos.x, f.pos.y + 1.4, f.pos.z), impactDmg, _vecC.set(-nx, 0, -nz));
          this.bounceOffWall(f, nx, nz, intoSpeed);
          this.postBanner('¡IMPACTO CONTRA EDIFICIO!', '#fbbf24');
        } else if (isRamImpact) {
          f.wallSlamCooldown = 0.35;
          this.damageStructure(s, _vecA.set(f.pos.x, f.pos.y + 1.4, f.pos.z), 22.0, _vecC.set(-nx, 0, -nz));
          this.sound.playWallSlam();
          f.vel.x *= 0.2;
          f.vel.z *= 0.2;
        } else if (intoSpeed > 0) {
          f.vel.x += nx * intoSpeed;
          f.vel.z += nz * intoSpeed;
        }
      }
    }

    return supportY;
  }

  private bounceOffWall(f: FighterEntity, nx: number, nz: number, intoSpeed: number): void {
    f.wallSlamCooldown = 0.28;
    f.damagePercent = Math.min(999, f.damagePercent + 6.0);
    f.lastHitLabel = 'Impacto Muro';
    f.hitFlashTimer = 0.16;
    this.spawnFloatingDamage(f.pos, 'MURO +6%', '#fbbf24');
    f.vel.x = nx * Math.max(7.5, intoSpeed * 0.58);
    f.vel.z = nz * Math.max(7.5, intoSpeed * 0.58);
    f.vel.y = Math.max(f.vel.y, 4.5);
    kickLaunchTumble(f.launchTumble, f.vel, f.yaw, f.weight);
    this.applySquash(f, 0.72, 1.18, 1.24);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
    this.sound.playWallSlam();
    this.screenShake = Math.max(this.screenShake, 0.58);
    this.spawnShockRing(_vecA.set(f.pos.x, f.pos.y + 0.8, f.pos.z), 0xffaa44, 4.2, 0.26);
  }

  /** Blocks the sides of solid platforms and returns the one that can hold the fighter. */
  private resolvePlatformCollisions(f: FighterEntity): PlatformState | null {
    const platforms = this.biome?.platforms ?? [];
    const wall = findPlatformWall(platforms, f.pos);
    f.platformBlocked = wall !== null;
    if (wall) {
      f.pos.x = wall.x;
      f.pos.z = wall.z;
      const intoSpeed = -(f.vel.x * wall.nx + f.vel.z * wall.nz);
      if (f.wallSlamCooldown <= 0 && intoSpeed >= 6.5 && (f.combatState === CombatState.LAUNCHED || f.combatState === CombatState.HITSTUN)) {
        this.bounceOffWall(f, wall.nx, wall.nz, intoSpeed);
      } else if (intoSpeed > 0) {
        f.vel.x += wall.nx * intoSpeed;
        f.vel.z += wall.nz * intoSpeed;
      }
    }
    return f.vel.y <= 0.5 ? findPlatformSupport(platforms, f.pos) : null;
  }

  /** Thrown through the air without control: still launched, or about to hit the ground after a knockdown blow. */
  private isTumbling(f: FighterEntity): boolean {
    return f.combatState === CombatState.LAUNCHED ||
      (f.activeRagdoll.pendingKnockdown && !f.isOnFloor && f.attackAnimTimer <= 0 &&
        (f.combatState === CombatState.NORMAL || f.combatState === CombatState.HITSTUN));
  }

  /** Slides a body on the ground until friction stops it. It never slides off an edge. Returns the roof below, if any. */
  private slideOnGround(f: FighterEntity, dt: number): number {
    const { x, z } = f.pos;
    f.vel.set(f.vel.x * Math.exp(-3.4 * dt), 0, f.vel.z * Math.exp(-3.4 * dt));
    f.pos.addScaledVector(f.vel, dt);
    let support = this.resolveStructureCollisions(f);
    const platform = this.resolvePlatformCollisions(f);
    f.platform = platform && platform.y > support ? platform : null;
    if (f.platform) support = f.platform.y;
    const floor = Math.abs(f.pos.x) <= ARENA_HALF_W + 0.55 && Math.abs(f.pos.z) <= ARENA_HALF_D + 0.55 ? 0 : -999;
    const ground = Math.max(support, floor);
    if (ground >= f.pos.y - 0.3) {
      f.pos.y = ground;
    } else {
      f.pos.x = x;
      f.pos.z = z;
      f.vel.set(0, 0, 0);
    }
    return support;
  }

  private updateFighterPhysics(f: FighterEntity, dt: number): void {
    f.attackCooldown = Math.max(0, f.attackCooldown - dt);
    f.specialCooldown = Math.max(0, f.specialCooldown - dt);
    f.grabCooldown = Math.max(0, f.grabCooldown - dt);
    f.heavyCooldown = Math.max(0, f.heavyCooldown - dt);
    f.wallSlamCooldown = Math.max(0, f.wallSlamCooldown - dt);
    f.ledgeCooldown = Math.max(0, f.ledgeCooldown - dt);
    f.shieldBuffTimer = Math.max(0, f.shieldBuffTimer - dt);
    f.reflectShieldTimer = Math.max(0, f.reflectShieldTimer - dt);
    f.meleeActiveTimer = Math.max(0, f.meleeActiveTimer - dt);
    f.tauntTimer = Math.max(0, f.tauntTimer - dt);
    f.tauntCooldown = Math.max(0, f.tauntCooldown - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.impactReactTimer = Math.max(0, f.impactReactTimer - dt);
    if (f.impactReactTimer <= 0) f.impactReactStrength = THREE.MathUtils.lerp(f.impactReactStrength, 0, Math.min(1, dt * 10));
    f.impactDeformTimer = Math.max(0, f.impactDeformTimer - dt);
    if (f.impactDeformTimer <= 0) f.impactDeformStrength = 0;
    f.landingRecoveryTimer = Math.max(0, f.landingRecoveryTimer - dt);
    f.inkBlindTimer = Math.max(0, f.inkBlindTimer - dt);
    f.frostImmuneTimer = Math.max(0, f.frostImmuneTimer - dt);
    f.overdriveTimer = Math.max(0, f.overdriveTimer - dt);
    if (f.overdriveTimer <= 0) f.overdrive = 0;
    this.updateWingTrail(f, dt);
    this.updateHeat(f, dt);
    this.updateRoots(f, dt);
    if (f.frozenTimer > 0) {
      f.frozenTimer -= dt;
      if (f.frozenTimer <= 0) this.clearFrost(f);
    } else if (f.frostLayers > 0) {
      f.frostTimer -= dt;
      if (f.frostTimer <= 0) {
        f.frostLayers -= 1;
        f.frostTimer = 1;
      }
    }
    if (f.advantageTimer > 0) {
      f.advantageTimer -= dt;
      if (f.advantageTimer <= 0) f.advantageLabel = null;
    }
    if (f.combatState !== CombatState.STAGGERED && f.combatState !== CombatState.HITSTUN && f.combatState !== CombatState.LAUNCHED) {
      f.staggerMeter = Math.max(0, f.staggerMeter - 5.5 * dt);
    }
    f.attackAnimTimer = Math.max(0, f.attackAnimTimer - dt);
    if (f.attackAnimTimer <= 0) f.attackClip = null;
    if (f.pendingStrike) {
      if (f.magnetTarget) this.updateMagneticPull(f, f.magnetTarget, dt);
      if (f.hauledTargets.length > 0) this.updateAbyssalPull(f, dt);
      f.pendingStrike.timer -= dt;
      if (f.combatState !== CombatState.NORMAL || f.attackAnimTimer <= 0) {
        f.pendingStrike = null;
      } else if (f.pendingStrike.timer <= 0) {
        const { land } = f.pendingStrike;
        f.pendingStrike = null;
        land();
      }
    }
    f.contactAccentTimer = Math.max(0, f.contactAccentTimer - dt);
    if (f.contactAccentTimer <= 0) {
      f.contactAccentStrength = THREE.MathUtils.lerp(f.contactAccentStrength, 0, Math.min(1, dt * 9));
    }
    f.recoveryAuraTimer = Math.max(0, f.recoveryAuraTimer - dt);

    // Ghost afterimage trails while dodging, recovering, or casting Ultimate
    if (f.combatState === CombatState.DODGING || f.recoveryAuraTimer > 0 || (this.ultimateActive && this.ultimateCaster === f)) {
      if (f.isPlayer) {
        this.afterimageCooldownP1 -= dt;
        if (this.afterimageCooldownP1 <= 0) {
          this.afterimageCooldownP1 = 0.065;
          this.spawnAfterimage(f, f.combatState === CombatState.DODGING ? 0xbae6fd : undefined);
        }
      } else {
        this.afterimageCooldownP2 -= dt;
        if (this.afterimageCooldownP2 <= 0) {
          this.afterimageCooldownP2 = 0.065;
          this.spawnAfterimage(f, f.combatState === CombatState.DODGING ? 0xbae6fd : undefined);
        }
      }
    }

    // An overloaded rival leans sparks towards any Mecha-Kong that could pull it in.
    if (f.activeStatus === 'shock' && Math.random() < dt * 14) {
      const kong = this.getLivingFighters().find((other) => other.combatState === CombatState.NORMAL && this.findCharacterGrabTarget(other) === f);
      if (kong && getKaijuMoves(kong.species.speciesId).magneticReach > 0) {
        const chest = new THREE.Vector3(f.pos.x, f.pos.y + 1.6, f.pos.z);
        this.spawnBolt(chest, _vecA.set(kong.pos.x, kong.pos.y + 1.6, kong.pos.z).sub(chest).clampLength(0, 2.6).add(chest), 0x38bdf8, 0.05, 0.4);
      }
    }

    // Process active status effect (burn / poison / shock / freeze / ink)
    if (f.activeStatus) {
      f.statusTimer -= dt;
      f.statusTickTimer -= dt;
      if (f.statusTickTimer <= 0) {
        f.statusTickTimer = 0.65;
        if (f.activeStatus === 'burn') {
          f.damagePercent = Math.min(999, f.damagePercent + 2.5);
          this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.5, f.pos.z), 0xff590d, 4, 4, false);
          this.spawnFloatingDamage(f.pos, '+2%', '#ff7b29');
          this.sound.playStatusTick('burn');
        } else if (f.activeStatus === 'poison') {
          f.damagePercent = Math.min(999, f.damagePercent + 2.0);
          this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.5, f.pos.z), 0x33e64d, 4, 3, false);
          this.spawnFloatingDamage(f.pos, '+2%', '#4ade80');
          this.sound.playStatusTick('poison');
        } else if (f.activeStatus === 'shock') {
          this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.5, f.pos.z), 0x38bdf8, 5, 5, false);
          this.sound.playStatusTick('shock');
        } else if (f.activeStatus === 'freeze') {
          this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.4, f.pos.z), 0xbae6fd, 6, 4, false);
          this.sound.playStatusTick('freeze');
        } else if (f.activeStatus === 'ink') {
          this.spawnSmokePlume(_vecA.set(f.pos.x, f.pos.y + 1.6, f.pos.z), 0x0f172a, 2, 0.8, 2.2, 0.9, 0.8);
          this.sound.playStatusTick('ink');
        }
      }
      if (f.statusTimer <= 0) {
        f.activeStatus = null;
      }
    }

    if (f.comboResetTimer > 0) {
      f.comboResetTimer -= dt;
      if (f.comboResetTimer <= 0) f.comboStep = 0;
    }
    if (f.comboDisplayTimer > 0) {
      f.comboDisplayTimer -= dt;
      if (f.comboDisplayTimer <= 0) {
        f.comboCount = 0;
        f.comboDamage = 0;
        f.airComboCount = 0;
      }
    }

    if (f.grabTarget) {
      const victim = f.grabTarget;
      const { squeeze } = getKaijuMoves(f.species.speciesId);
      const heldBefore = GRAB_HOLD_DURATION - f.grabHoldTimer;
      f.grabHoldTimer -= dt;
      if (squeeze > 0 && Math.floor((heldBefore + dt) / 0.5) > Math.floor(heldBefore / 0.5)) {
        victim.damagePercent = Math.min(999, victim.damagePercent + squeeze);
        f.damagePercent = Math.max(0, f.damagePercent - squeeze / 2);
        this.applySquash(victim, 0.84, 1.14, 0.84);
        this.spawnBurst(_vecA.set(victim.pos.x, victim.pos.y + 1.5, victim.pos.z), 0xc084fc, 6, 5, false);
        this.spawnFloatingDamage(victim.pos, `CONSTRICCIÓN +${squeeze}%`, '#c084fc');
        this.sound.playHit(0.4);
      }
      if (getKaijuMoves(f.species.speciesId).frost && Math.floor((heldBefore + dt) / FROST_HUG_STEP) > Math.floor(heldBefore / FROST_HUG_STEP)) {
        this.addFrost(victim, f);
        this.spawnBurst(_vecA.set(victim.pos.x, victim.pos.y + 1.5, victim.pos.z), 0xe0f2fe, 6, 5, false);
      }
      f.grabGripStrength = Math.max(0, f.grabGripStrength - getGrappleGripDrain({
        escapeProgress: victim.grappleEscapeProgress,
        attackerSpeciesId: f.species.speciesId,
        victimSpeciesId: victim.species.speciesId,
        attackerWeight: f.weight,
        victimWeight: victim.weight,
        bracing: f.grabBraceHeld,
      }) * dt);
      // The victim surface is re-synced after the current visible animation pose.
      f.vel.x *= Math.pow(0.78, dt * 60);
      f.vel.z *= Math.pow(0.78, dt * 60);
      f.rig.grabArrow.visible = true;
      f.rig.grabArrow.rotation.y = Math.atan2(f.grabThrowDirX, f.grabThrowDirZ) - f.yaw;
      if (victim.grappleEscapeProgress >= getGrappleEscapeThreshold(victim.species.speciesId) || f.grabGripStrength <= 0) {
        this.escapeCharacterGrab(victim, f);
      } else if (f.grabHoldTimer <= 0) {
        this.releaseGrabThrow(f);
      }
    } else {
      f.rig.grabArrow.visible = false;
    }

    if (f.heavyChargeTimer > 0) {
      f.heavyChargeTimer -= dt;
      f.rig.heavyChargeAura.scale.setScalar(1.0 + (HEAVY_CHARGE - f.heavyChargeTimer) * 2.5);
      f.rig.heavyChargeAura.rotation.z += dt * 8;
      if (f.heavyChargeTimer <= 0) this.releaseHeavyAttack(f);
    }

    if (f.tempInvulnTimer > 0) {
      f.tempInvulnTimer = Math.max(0, f.tempInvulnTimer - dt);
    }
    if (f.dodgeTimer > 0) {
      f.dodgeTimer = Math.max(0, f.dodgeTimer - dt);
    }
    if (f.dashCancelWindow > 0) {
      f.dashCancelWindow = Math.max(0, f.dashCancelWindow - dt);
    }
    if (f.dashAttackBoostTimer > 0) {
      f.dashAttackBoostTimer = Math.max(0, f.dashAttackBoostTimer - dt);
    }
    if (f.combatState !== CombatState.DODGING) {
      const regenRate = f.isSprinting ? 14 : 38;
      f.dashEnergy = Math.min(f.maxDashEnergy, f.dashEnergy + regenRate * dt);
    }
    const groundedSpeed = Math.hypot(f.vel.x, f.vel.z);
    if (f.isOnFloor && this.phase === 'playing' && groundedSpeed > 2.6 && f.combatState === CombatState.NORMAL) {
      f.footstepTimer -= dt;
      if (f.footstepTimer <= 0) {
        const heavyFactor =
          f.species.speciesId === 'bramble_titan' || f.species.speciesId === 'pyroclast' ? 1.15 : 1.0;
        f.footstepTimer = (f.isSprinting ? 0.24 : 0.28) * heavyFactor;
        this.sound.playFootstep(f.species.speciesId, f.isSprinting, this.selectedArenaId);
      }
    } else if (!f.isOnFloor) {
      f.footstepTimer = 0.08;
    }
    if (f.isSprinting && f.isOnFloor && groundedSpeed > f.walkSpeed * 1.1) {
      f.sprintDustTimer -= dt;
      if (f.sprintDustTimer <= 0) {
        f.sprintDustTimer = 0.14;
        this.spawnSmokePlume(_vecA.set(f.pos.x, f.pos.y + 0.15, f.pos.z), 0xcbd5e1, 2, 0.65, 1.8, 0.45, 0.45);
      }
    } else {
      f.sprintDustTimer = 0;
    }

    if (f.stateTimer > 0 && f.combatState !== CombatState.KNOCKED_DOWN && f.combatState !== CombatState.GETTING_UP) {
      f.stateTimer -= dt;
      if (f.stateTimer <= 0) {
        if (f.combatState === CombatState.DODGING || f.combatState === CombatState.HANGING_ON_LEDGE) {
          f.tempInvulnTimer = 0;
        }
        if (f.combatState === CombatState.SHIELD_BROKEN) f.shieldHealth = f.maxShieldHealth * 0.5;
        if (f.combatState === CombatState.PARRYING && f.guardHeld && f.isOnFloor) {
          f.combatState = CombatState.SHIELDING;
        } else if (f.combatState !== CombatState.SHIELDING && f.combatState !== CombatState.GRABBED) {
          f.combatState = CombatState.NORMAL;
        }
      }
    }
    this.syncFighterInvulnerability(f);

    if (f.combatState === CombatState.SHIELDING) {
      f.shieldHealth = Math.max(0, f.shieldHealth - 11.0 * dt);
      // Plants its feet instead of sliding on the speed it carried.
      f.vel.x *= Math.pow(0.8, dt * 60);
      f.vel.z *= Math.pow(0.8, dt * 60);
      if (f.shieldHealth <= 0) this.triggerShieldBreak(f);
    } else if (f.combatState !== CombatState.SHIELD_BROKEN) {
      f.shieldHealth = Math.min(f.maxShieldHealth, f.shieldHealth + 14.0 * dt);
    }

    let roofSupportY = -999;
    let onPlateau = false;
    if (f.platform && f.isOnFloor && f.combatState !== CombatState.GRABBED) {
      f.pos.x += f.platform.dx;
      f.pos.y += f.platform.dy;
      f.pos.z += f.platform.dz;
      roofSupportY = f.platform.y;
    }
    f.gliding = false;
    if (f.combatState === CombatState.HANGING_ON_LEDGE) {
      f.ledgeHangTimer -= dt;
      f.vel.set(0, 0, 0);
      if (f.ledgeHangTimer <= 0) {
        f.combatState = CombatState.NORMAL;
        f.ledgeCooldown = 1.1;
        f.tempInvulnTimer = 0;
        this.syncFighterInvulnerability(f);
        f.vel.y = -2.5;
      }
    } else if (f.combatState === CombatState.KNOCKED_DOWN || f.combatState === CombatState.GETTING_UP) {
      roofSupportY = this.slideOnGround(f, dt);
      f.isOnFloor = true;
      onPlateau = Math.abs(f.pos.x) <= ARENA_HALF_W + 0.55 && Math.abs(f.pos.z) <= ARENA_HALF_D + 0.55;
    } else if (f.combatState !== CombatState.GRABBED && !this.joltPrototype.hasActiveRagdoll(f.id)) {
      const { glideTime } = getKaijuMoves(f.species.speciesId);
      if (f.isOnFloor) f.glideFuel = glideTime;
      f.gliding = f.jumpHeld && f.glideFuel > 0 && !f.isOnFloor && f.vel.y < 0 && f.combatState === CombatState.NORMAL &&
        f.attackAnimTimer <= 0 && f.heavyChargeTimer <= 0 && !f.meteorActive && !f.grabTarget && !f.carryingRubble;
      if (f.gliding) {
        f.glideFuel -= dt;
        // The wings brake a fast fall instead of stopping it dead.
        f.vel.y = THREE.MathUtils.damp(f.vel.y, -GLIDE_FALL, f.vel.y < -GLIDE_FALL ? 9 : 3, dt);
      } else if (!f.isOnFloor && !f.beam) {
        f.vel.y -= GRAVITY * dt;
      }
      f.pos.addScaledVector(f.vel, dt);

      roofSupportY = this.resolveStructureCollisions(f);
      const platform = this.resolvePlatformCollisions(f);
      f.platform = platform && platform.y > roofSupportY ? platform : null;
      if (f.platform) roofSupportY = f.platform.y;
      onPlateau = Math.abs(f.pos.x) <= ARENA_HALF_W + 0.55 && Math.abs(f.pos.z) <= ARENA_HALF_D + 0.55;
      const targetGround = roofSupportY > -10 ? roofSupportY : onPlateau ? 0 : -999;

      if (targetGround > -10 && f.pos.y <= targetGround + 0.05 && f.vel.y <= 0 && f.pos.y >= targetGround - 1.9) {
        const wasAirborne = !f.isOnFloor;
        const wasMeteor = f.meteorActive;
        const impactVy = Math.abs(f.vel.y);
        const bounced = wasAirborne && this.isTumbling(f) && bounceLaunched(f.launchTumble, f.vel, impactVy);
        f.pos.y = targetGround;
        if (!bounced) f.vel.y = 0;
        f.isOnFloor = !bounced;
        f.supportY = targetGround;
        f.jumpsRemaining = MAX_JUMPS;
        f.recoveryAvailable = true;
        f.canAirDodge = true;
        f.hasJumpCancel = false;
        f.meteorActive = false;
        f.tumbleAngle = 0;
        if (wasAirborne && impactVy > 6.5) this.applySquash(f, 1.22, 0.78, 1.22);
        if (wasAirborne && impactVy > 9.5) {
          f.landingRecoveryTimer = Math.max(f.landingRecoveryTimer, THREE.MathUtils.clamp(0.22 + impactVy * 0.012, 0.32, 0.5));
          this.sound.playFootstep(f.species.speciesId, true, this.selectedArenaId);
          this.spawnSmokePlume(_vecA.set(f.pos.x, f.pos.y + 0.15, f.pos.z), 0xcbd5e1, 3, 0.8, 2.3, 0.55, 0.5);
        }
        if (wasMeteor) {
          this.strikeWithDive(f, true);
          this.sound.playWallSlam();
          this.screenShake = Math.max(this.screenShake, 0.68);
          this.spawnShockRing(f.pos, 0xff9f1c, 6.2, 0.34);
          this.spawnGroundDecal(f.pos.x, f.pos.z, 'crack', 4.8);
          this.spawnBouncingDebris(f.pos, 0x64748b, 5);
          this.damageNearbyProps(f.pos, 4.8, 54.0);
        }
        if (f.combatState === CombatState.LAUNCHED && !bounced) f.combatState = CombatState.NORMAL;
      } else if (targetGround < -10 || f.pos.y > targetGround + 0.1) {
        f.isOnFloor = false;
        if (f.meteorActive) this.strikeWithDive(f, false);
      }

      // Real ledge grabbing on all 4 edges of the 60x60 plateau
      if (
        !f.isOnFloor &&
        !f.platform &&
        !f.beam &&
        f.ledgeCooldown <= 0 &&
        f.vel.y < 1.5 &&
        f.pos.y >= -4.2 &&
        f.pos.y <= 0.85 &&
        (f.combatState === CombatState.NORMAL || f.combatState === CombatState.LAUNCHED)
      ) {
        const absX = Math.abs(f.pos.x);
        const absZ = Math.abs(f.pos.z);
        const nearXEdge = absX >= ARENA_HALF_W - 0.8 && absX <= ARENA_HALF_W + 3.4 && absZ <= ARENA_HALF_D + 0.9;
        const nearZEdge = absZ >= ARENA_HALF_D - 0.8 && absZ <= ARENA_HALF_D + 3.4 && absX <= ARENA_HALF_W + 0.9;
        if (nearXEdge || nearZEdge) {
          if (nearXEdge && absX >= absZ) {
            const sign = Math.sign(f.pos.x) || 1;
            f.pos.x = sign * (ARENA_HALF_W + 0.55);
            f.ledgeNormalX = -sign;
            f.ledgeNormalZ = 0;
          } else {
            const sign = Math.sign(f.pos.z) || 1;
            f.pos.z = sign * (ARENA_HALF_D + 0.55);
            f.ledgeNormalX = 0;
            f.ledgeNormalZ = -sign;
          }
          f.pos.y = -0.85;
          f.vel.set(0, 0, 0);
          f.yaw = Math.atan2(f.ledgeNormalX, f.ledgeNormalZ);
          f.combatState = CombatState.HANGING_ON_LEDGE;
          f.ledgeHangTimer = 2.6;
          f.jumpsRemaining = MAX_JUMPS;
          f.recoveryAvailable = true;
          f.canAirDodge = true;
          f.glideFuel = getKaijuMoves(f.species.speciesId).glideTime;
          f.tempInvulnTimer = Math.max(f.tempInvulnTimer, 0.65);
          f.stateTimer = 0.65;
          this.syncFighterInvulnerability(f);
          this.spawnShockRing(_vecA.set(f.pos.x, 0.05, f.pos.z), 0x38bdf8, 2.8, 0.25);
          this.spawnFloatingDamage(f.pos, 'BORDE', '#7dd3fc');
          this.postBanner(f === this.me ? '¡SUJETO AL BORDE! ESPACIO/W: SUBIR' : '¡RIVAL EN EL BORDE!', '#7dd3fc');
        }
      }

      const [blastW, blastD] = this.selectedArena.blast ?? [BLAST_HALF_W, BLAST_HALF_D];
      if (Math.abs(f.pos.x) > blastW || Math.abs(f.pos.y) > BLAST_HALF_H || Math.abs(f.pos.z) > blastD) {
        this.handleRingOut(f);
      }
    } else {
      onPlateau = Math.abs(f.pos.x) <= ARENA_HALF_W + 0.55 && Math.abs(f.pos.z) <= ARENA_HALF_D + 0.55;
    }

    if (f.combatState !== CombatState.GRABBED && !this.joltPrototype.hasActiveRagdoll(f.id)) {
      f.activeRagdollPose = stepActiveRagdoll(f.activeRagdoll, {
        dt, grounded: f.isOnFloor, horizontalSpeed: Math.hypot(f.vel.x, f.vel.z),
        weight: f.weight, speciesId: f.species.speciesId,
      });
      if (f.activeRagdollPose.enteredDowned) {
        f.combatState = CombatState.KNOCKED_DOWN;
        f.currentMoveLabel = 'Derribado';
        f.stateTimer = 0;
        f.vel.set(f.vel.x * 0.65, 0, f.vel.z * 0.65);
        f.isOnFloor = true;
        this.spawnShockRing(f.pos, 0xfacc15, 3.6, 0.28);
      } else if (f.activeRagdollPose.mode === 'downed') {
        f.combatState = CombatState.KNOCKED_DOWN;
        f.isOnFloor = true;
      } else if (f.activeRagdollPose.mode === 'recovering') {
        if (f.combatState !== CombatState.GETTING_UP) {
          f.combatState = CombatState.GETTING_UP;
          f.currentMoveLabel = 'Recuperándose';
          f.attackAnimTimer = 0;
        }
      } else if (f.activeRagdollPose.exitedDowned) {
        f.combatState = CombatState.NORMAL;
        f.stateTimer = 0;
        f.currentMoveLabel = 'De pie';
        f.landingRecoveryTimer = Math.max(f.landingRecoveryTimer, 0.22);
      } else if (f.combatState === CombatState.GETTING_UP && f.activeRagdollPose.mode === 'balanced') {
        f.combatState = CombatState.NORMAL;
        f.currentMoveLabel = '';
      }
    }

    const springK = 140.0;
    const damp = 14.0;
    f.recoilVelX += (-springK * f.recoilX - damp * f.recoilVelX) * dt;
    f.recoilVelZ += (-springK * f.recoilZ - damp * f.recoilVelZ) * dt;
    f.recoilX = THREE.MathUtils.clamp(f.recoilX + f.recoilVelX * dt, -0.78, 0.78);
    f.recoilZ = THREE.MathUtils.clamp(f.recoilZ + f.recoilVelZ * dt, -0.78, 0.78);

    const sqRate = Math.min(1, dt * 12);
    f.squashX = THREE.MathUtils.lerp(f.squashX, 1.0, sqRate);
    f.squashY = THREE.MathUtils.lerp(f.squashY, 1.0, sqRate);
    f.squashZ = THREE.MathUtils.lerp(f.squashZ, 1.0, sqRate);

    const tumblePhase = f.combatState === CombatState.KNOCKED_DOWN ? 'down' : this.isTumbling(f) ? 'flying' : 'standing';
    stepLaunchTumble(f.launchTumble, tumblePhase, f.vel, f.yaw, dt);

    f.rig.root.position.copy(f.pos);
    f.rig.root.rotation.y = f.yaw;
    f.rig.bodyGroup.scale.set(f.squashX, f.squashY, f.squashZ);

    const horizSpeed = Math.hypot(f.vel.x, f.vel.z);
    const animationProfile = SPECIES_ANIMATION_PROFILES[f.species.speciesId];
    const gaitActive = f.isOnFloor && horizSpeed > 0.6 && f.combatState === CombatState.NORMAL;
    if (gaitActive) {
      f.walkPhase += dt * horizSpeed * 1.15 * animationProfile.gaitRate;
    }
    const gaitWeight = gaitActive ? THREE.MathUtils.clamp(horizSpeed / Math.max(1, f.walkSpeed * 0.72), 0, 1) : 0;
    const gaitWave = Math.sin(f.walkPhase);
    const swing = gaitWave * Math.min(0.7, horizSpeed * 0.065) * animationProfile.stride;
    const idleBreath = Math.sin(this.elapsedClock * animationProfile.breathRate + (f.isPlayer ? 0 : 0.8)) * animationProfile.idleBreath;
    const stepBounce = gaitActive ? Math.abs(gaitWave) * animationProfile.stepBounce : 0;
    const hipBob = stepBounce + idleBreath;
    f.rig.bodyGroup.position.y = hipBob;
    f.rig.bodyGroup.position.z = 0;

    if (f.combatState === CombatState.KNOCKED_DOWN) {
      const side = f.activeRagdoll.lastImpulseX >= 0 ? 1 : -1;
      f.rig.bodyGroup.rotation.x = 1.08;
      f.rig.bodyGroup.rotation.z = side * 0.38;
      f.rig.leftArm.rotation.x = -0.42;
      f.rig.rightArm.rotation.x = -0.58;
      f.rig.leftArm.rotation.z = 0.22;
      f.rig.rightArm.rotation.z = -0.22;
      f.rig.leftLeg.rotation.x = 0.62;
      f.rig.rightLeg.rotation.x = 0.46;
      f.rig.headGroup.rotation.x = -0.22;
    } else if (f.combatState === CombatState.GETTING_UP) {
      const recovery = f.activeRagdoll.recoveryTimer > 0
        ? THREE.MathUtils.clamp(1 - f.activeRagdoll.recoveryTimer / 0.68, 0, 1)
        : 1;
      f.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(0.78, 0.04, recovery);
      f.rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(f.activeRagdoll.roll, 0, recovery);
      f.rig.leftArm.rotation.x = THREE.MathUtils.lerp(-0.3, -0.75, recovery);
      f.rig.rightArm.rotation.x = THREE.MathUtils.lerp(-0.35, -0.75, recovery);
      f.rig.leftLeg.rotation.x = THREE.MathUtils.lerp(0.72, 0.08, recovery);
      f.rig.rightLeg.rotation.x = THREE.MathUtils.lerp(0.68, 0.08, recovery);
    } else if (f.combatState === CombatState.HANGING_ON_LEDGE) {
      f.rig.leftArm.rotation.x = -2.85;
      f.rig.rightArm.rotation.x = -2.85;
      f.rig.leftLeg.rotation.x = 0.25 + Math.sin(this.elapsedClock * 6) * 0.12;
      f.rig.rightLeg.rotation.x = 0.35 - Math.sin(this.elapsedClock * 6) * 0.12;
      f.rig.bodyGroup.rotation.x = -0.14;
      f.rig.bodyGroup.rotation.z = 0;
    } else if (f.combatState === CombatState.GRABBED) {
      f.rig.leftLeg.rotation.x = Math.sin(this.elapsedClock * 24) * 0.45;
      f.rig.rightLeg.rotation.x = -Math.sin(this.elapsedClock * 24) * 0.45;
      const struggleWeight = THREE.MathUtils.clamp(f.grappleEscapeProgress / 100, 0, 1);
      f.rig.leftArm.rotation.x = -1.6 + Math.sin(this.elapsedClock * (12 + struggleWeight * 14)) * (0.18 + struggleWeight * 0.32);
      f.rig.rightArm.rotation.x = -1.6 - Math.sin(this.elapsedClock * (12 + struggleWeight * 14)) * (0.18 + struggleWeight * 0.32);
      f.rig.leftArm.rotation.z = 0.18 + struggleWeight * 0.25;
      f.rig.rightArm.rotation.z = -0.18 - struggleWeight * 0.25;
      f.rig.bodyGroup.rotation.x = -0.25 - struggleWeight * 0.12;
      f.rig.bodyGroup.rotation.z = Math.sin(this.elapsedClock * 18) * (0.12 + struggleWeight * 0.18);
    } else if (f.grabTarget || f.carryingRubble) {
      f.rig.leftLeg.rotation.x = swing * 0.4;
      f.rig.rightLeg.rotation.x = -swing * 0.4;
      f.rig.leftArm.rotation.x = f.carryingRubble ? -2.45 : -1.55;
      f.rig.rightArm.rotation.x = f.carryingRubble ? -2.45 : -1.55;
      f.rig.leftArm.rotation.z = -0.25;
      f.rig.rightArm.rotation.z = 0.25;
      f.rig.bodyGroup.rotation.x = f.carryingRubble ? -0.12 : -0.1;
      f.rig.bodyGroup.rotation.z = 0;
    } else {
      f.rig.leftArm.rotation.z = THREE.MathUtils.lerp(f.rig.leftArm.rotation.z, 0, 0.2);
      f.rig.rightArm.rotation.z = THREE.MathUtils.lerp(f.rig.rightArm.rotation.z, 0, 0.2);
      f.rig.leftLeg.rotation.x = swing;
      f.rig.rightLeg.rotation.x = -swing;
      const legSplay = animationProfile.legSplay * (0.7 + gaitWeight * 0.3);
      f.rig.leftLeg.rotation.z = THREE.MathUtils.lerp(f.rig.leftLeg.rotation.z, legSplay, Math.min(1, dt * 7));
      f.rig.rightLeg.rotation.z = THREE.MathUtils.lerp(f.rig.rightLeg.rotation.z, -legSplay, Math.min(1, dt * 7));

      if (f.attackAnimTimer > 0) {
        const p = 1.0 - f.attackAnimTimer / Math.max(0.05, f.attackAnimDuration);
        const snap = p < 0.25 ? -0.4 * (p / 0.25) : p < 0.55 ? 1.0 : 1.0 - (p - 0.55) / 0.45;
        if (f.attackPose === 'uppercut') {
          f.rig.rightArm.rotation.x = -2.5 * snap;
          f.rig.leftArm.rotation.x = -0.35;
          f.rig.bodyGroup.rotation.y = 0.35 * snap;
          f.rig.bodyGroup.rotation.x = -0.22 * snap;
        } else if (f.attackPose === 'sweep') {
          f.rig.rightArm.rotation.x = -0.5;
          f.rig.bodyGroup.rotation.x = 0.36 * snap;
          f.rig.bodyGroup.rotation.y = -0.85 * snap;
        } else if (f.attackPose === 'cross') {
          f.rig.leftArm.rotation.x = -1.9 * snap;
          f.rig.rightArm.rotation.x = -0.3;
          f.rig.bodyGroup.rotation.y = 0.55 * snap;
        } else if (f.attackPose === 'finisher') {
          f.rig.leftArm.rotation.x = -1.75 * snap;
          f.rig.rightArm.rotation.x = -1.75 * snap;
          f.rig.bodyGroup.rotation.x = 0.28 * snap;
          f.rig.bodyGroup.rotation.y = Math.sin(p * Math.PI * 2) * 0.65;
        } else if (f.attackPose === 'airspin') {
          f.rig.bodyGroup.rotation.y += dt * 22;
          f.rig.leftArm.rotation.x = -1.2;
          f.rig.rightArm.rotation.x = -1.2;
        } else if (f.attackPose === 'meteor') {
          f.rig.bodyGroup.rotation.x = 0.62;
          f.rig.leftLeg.rotation.x = -0.8;
          f.rig.rightLeg.rotation.x = 0.5;
        } else if (f.attackPose === 'heavy') {
          f.rig.rightArm.rotation.x = -2.2 * snap;
          f.rig.leftArm.rotation.x = -2.2 * snap;
          f.rig.bodyGroup.rotation.x = 0.34 * snap;
        } else if (f.attackPose === 'recovery') {
          f.rig.rightArm.rotation.x = -2.6;
          f.rig.leftArm.rotation.x = -2.6;
          f.rig.bodyGroup.rotation.y += dt * 16;
        } else if (f.attackPose === 'grab') {
          f.rig.rightArm.rotation.x = -1.65;
          f.rig.leftArm.rotation.x = -1.65;
        } else if (f.attackPose === 'taunt') {
          const roar = Math.sin(p * Math.PI);
          f.rig.rightArm.rotation.x = -0.6 - roar * 1.4;
          f.rig.leftArm.rotation.x = -0.6 - roar * 1.4;
          f.rig.rightArm.rotation.z = -0.55 * roar;
          f.rig.leftArm.rotation.z = 0.55 * roar;
          f.rig.bodyGroup.rotation.x = -0.26 * roar;
          f.rig.bodyGroup.rotation.y = Math.sin(p * Math.PI * 3) * 0.14;
        } else {
          f.rig.rightArm.rotation.x = -1.65 * snap;
          f.rig.leftArm.rotation.x = -0.3;
          f.rig.bodyGroup.rotation.y = -0.35 * snap;
        }
        f.rig.attackFlash.visible = f.attackAnimTimer > 0.05 && f.attackPose !== 'recovery' && f.attackPose !== 'grab';
      } else {
        // Each creature keeps a recognizable idle and locomotion stance.
        const armCounterSwing = swing * animationProfile.armSwing;
        const idleArmSway = Math.sin(this.elapsedClock * 1.7 + (f.isPlayer ? 0 : 1.3)) * 0.025;
        const pyroclastWalkPose = f.species.speciesId === 'pyroclast';
        const rightArmTarget = animationProfile.armRest - armCounterSwing + idleArmSway;
        const leftArmTarget = animationProfile.armRest + armCounterSwing - idleArmSway;
        f.rig.rightArm.rotation.x = pyroclastWalkPose
          ? rightArmTarget
          : THREE.MathUtils.lerp(f.rig.rightArm.rotation.x, rightArmTarget, Math.min(1, dt * 9));
        f.rig.leftArm.rotation.x = pyroclastWalkPose
          ? leftArmTarget
          : THREE.MathUtils.lerp(f.rig.leftArm.rotation.x, leftArmTarget, Math.min(1, dt * 9));
        const torsoYaw = Math.sin(f.walkPhase * 0.5) * animationProfile.torsoYawSway * gaitWeight;
        const torsoRoll = Math.sin(f.walkPhase) * animationProfile.torsoSway * gaitWeight;
        const forwardLean = animationProfile.forwardLean * (0.35 + gaitWeight * 0.65);
        f.rig.bodyGroup.rotation.y = pyroclastWalkPose ? torsoYaw : THREE.MathUtils.lerp(f.rig.bodyGroup.rotation.y, torsoYaw, Math.min(1, dt * 7));
        f.rig.bodyGroup.rotation.z = pyroclastWalkPose ? torsoRoll : THREE.MathUtils.lerp(f.rig.bodyGroup.rotation.z, torsoRoll, Math.min(1, dt * 7));
        f.rig.bodyGroup.rotation.x = pyroclastWalkPose ? forwardLean : THREE.MathUtils.lerp(f.rig.bodyGroup.rotation.x, forwardLean, Math.min(1, dt * 6));
        if (f.species.speciesId === 'abyss_kraken') {
          f.rig.leftArm.rotation.z = Math.sin(this.elapsedClock * 2.4) * 0.08;
          f.rig.rightArm.rotation.z = -Math.sin(this.elapsedClock * 2.4 + 0.7) * 0.08;
        } else if (f.species.speciesId === 'mecha_kong') {
          f.rig.leftArm.rotation.z = THREE.MathUtils.lerp(f.rig.leftArm.rotation.z, -0.045, Math.min(1, dt * 6));
          f.rig.rightArm.rotation.z = THREE.MathUtils.lerp(f.rig.rightArm.rotation.z, 0.045, Math.min(1, dt * 6));
        }
        f.rig.attackFlash.visible = false;
      }

      if (f.combatState === CombatState.LAUNCHED) {
        f.tumbleAngle += dt * 8.5;
        f.rig.bodyGroup.rotation.x = 0.55 + Math.sin(f.tumbleAngle) * 0.48;
        f.rig.bodyGroup.rotation.z = Math.cos(f.tumbleAngle * 0.8) * 0.35;
      } else if (f.combatState === CombatState.SHIELD_BROKEN) {
        f.rig.bodyGroup.rotation.z = Math.sin(this.elapsedClock * 15) * 0.22;
        f.rig.bodyGroup.rotation.x = 0.25;
      } else if (f.attackAnimTimer <= 0) {
        const speciesLean = animationProfile.forwardLean * (0.35 + gaitWeight * 0.65);
        const speciesRoll = Math.sin(f.walkPhase) * animationProfile.torsoSway * gaitWeight;
        if (f.species.speciesId === 'pyroclast') {
          f.rig.bodyGroup.rotation.x = speciesLean + f.recoilX;
          f.rig.bodyGroup.rotation.z = speciesRoll + f.recoilZ;
        } else {
          f.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(
            f.rig.bodyGroup.rotation.x, speciesLean + f.recoilX, Math.min(1, dt * 10)
          );
          f.rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(
            f.rig.bodyGroup.rotation.z, speciesRoll + f.recoilZ, Math.min(1, dt * 10)
          );
        }
      } else {
        f.rig.bodyGroup.rotation.x += f.recoilX * 0.35;
        f.rig.bodyGroup.rotation.z += f.recoilZ * 0.35;
      }
    }

    // Stage 11D: Pyroclast gets an authored performance layer with asymmetric
    // foot plants, hip/chest counter-rotation and per-move anticipation/follow-through.
    const pyroclastActive = f.species.speciesId === 'pyroclast';
    const pyroclastAttackProgress = f.attackAnimTimer > 0
      ? THREE.MathUtils.clamp(1 - f.attackAnimTimer / Math.max(0.05, f.attackAnimDuration), 0, 1)
      : 0;
    const pyroclastAttackSide = f.comboStep % 2 === 0 ? 1 : -1;
    if (pyroclastActive) {
      applyPyroclastCinematicBody(
        f.rig, f.walkPhase, gaitWeight, horizSpeed / Math.max(1, f.walkSpeed),
        f.attackPose, pyroclastAttackProgress, f.attackAnimTimer > 0, pyroclastAttackSide,
      );
    }

    // Etapa 10F: regional impact response. This overlays the authored pose without
    // changing combat state, damage, launch velocity, or input permissions.
    const impactProgress = f.impactReactDuration > 0
      ? THREE.MathUtils.clamp(1 - f.impactReactTimer / f.impactReactDuration, 0, 1)
      : 1;
    const impactEnvelope = f.impactReactTimer > 0
      ? Math.exp(-impactProgress * 3.2) * f.impactReactStrength
      : 0;
    if (impactEnvelope > 0.015) {
      const side = f.impactSide;
      const hitSideArm = side > 0 ? f.rig.leftArm : f.rig.rightArm;
      const braceArm = side > 0 ? f.rig.rightArm : f.rig.leftArm;
      if (f.impactZone === 'head') {
        hitSideArm.rotation.x -= impactEnvelope * 0.16;
        f.rig.bodyGroup.rotation.z += side * impactEnvelope * 0.055;
      } else if (f.impactZone === 'lower') {
        const struckLeg = side > 0 ? f.rig.leftLeg : f.rig.rightLeg;
        struckLeg.rotation.x -= impactEnvelope * 0.42;
        struckLeg.rotation.z += side * impactEnvelope * 0.08;
        braceArm.rotation.x = THREE.MathUtils.lerp(braceArm.rotation.x, -0.62, impactEnvelope * 0.32);
        f.rig.bodyGroup.rotation.x += impactEnvelope * 0.075;
      } else {
        hitSideArm.rotation.x -= impactEnvelope * 0.28;
        braceArm.rotation.x += impactEnvelope * 0.12;
        f.rig.bodyGroup.rotation.z += side * impactEnvelope * 0.105;
        f.rig.bodyGroup.rotation.x += impactEnvelope * 0.055;
      }
    }

    // 11J hybrid Active Ragdoll: deterministic balance springs drive all species,
    // while the opt-in Jolt lab additionally simulates a dynamic whole-body proxy.
    if (f.combatState !== CombatState.KNOCKED_DOWN && f.combatState !== CombatState.GETTING_UP && f.combatState !== CombatState.GRABBED) {
      const rag = f.activeRagdollPose;
      const blend = rag.mode === 'balanced' ? 0.32 : rag.mode === 'off_balance' || rag.mode === 'falling' ? 0.86 : 0;
      f.rig.bodyGroup.rotation.x += rag.pitch * blend * 0.28;
      f.rig.bodyGroup.rotation.z += rag.roll * blend * 0.34;
      f.rig.headGroup.rotation.x += rag.headPitch * blend;
      f.rig.leftArm.rotation.x += rag.leftArmBrace * blend;
      f.rig.rightArm.rotation.x += rag.rightArmBrace * blend;
      f.rig.leftLeg.rotation.x += rag.leftLegBend * blend;
      f.rig.rightLeg.rotation.x += rag.rightLegBend * blend;
    }

    // Hard landings briefly brace the knees and arms, then rise back to the
    // species' neutral stance. This is visual-only and leaves control/balance intact.
    if (f.isOnFloor && f.landingRecoveryTimer > 0 && f.attackAnimTimer <= 0 && !f.grabTarget && !f.carryingRubble) {
      const recoveryWeight = THREE.MathUtils.smoothstep(f.landingRecoveryTimer, 0, 0.5);
      f.rig.bodyGroup.rotation.x += 0.16 * recoveryWeight;
      f.rig.bodyGroup.position.y -= 0.07 * recoveryWeight;
      f.rig.leftLeg.rotation.x = THREE.MathUtils.lerp(f.rig.leftLeg.rotation.x, 0.34, recoveryWeight * 0.58);
      f.rig.rightLeg.rotation.x = THREE.MathUtils.lerp(f.rig.rightLeg.rotation.x, 0.34, recoveryWeight * 0.58);
      f.rig.leftArm.rotation.x = THREE.MathUtils.lerp(f.rig.leftArm.rotation.x, -0.48, recoveryWeight * 0.34);
      f.rig.rightArm.rotation.x = THREE.MathUtils.lerp(f.rig.rightArm.rotation.x, -0.48, recoveryWeight * 0.34);
    }

    // Cinematic attack timing: a readable load-up, a sharp contact accent, then a controlled settle.
    if (f.attackAnimTimer > 0 && f.attackPose !== 'grab' && f.attackPose !== 'recovery' && f.attackPose !== 'taunt') {
      const attackProgress = THREE.MathUtils.clamp(1 - f.attackAnimTimer / Math.max(0.05, f.attackAnimDuration), 0, 1);
      const anticipation = 1 - THREE.MathUtils.smoothstep(attackProgress, 0.02, 0.3);
      const authoredFollowThrough = 1 - THREE.MathUtils.smoothstep(Math.abs(attackProgress - 0.56), 0, 0.3);
      const contactPulse = THREE.MathUtils.clamp(f.contactAccentTimer / 0.14, 0, 1) *
        THREE.MathUtils.clamp(f.contactAccentStrength / 1.1, 0, 1.25);
      const impactPulse = Math.max(contactPulse, authoredFollowThrough * 0.22);
      const heavyFactor = f.attackPose === 'heavy' || f.attackPose === 'finisher' || f.attackPose === 'meteor' ? 1.35 : 0.82;
      f.rig.bodyGroup.position.z = -0.075 * anticipation + 0.13 * contactPulse * heavyFactor * animationProfile.contactDrive + 0.035 * authoredFollowThrough;
      f.rig.bodyGroup.rotation.x += -0.095 * anticipation * heavyFactor * animationProfile.attackDrive + 0.085 * impactPulse * heavyFactor * animationProfile.contactDrive;
      f.rig.bodyGroup.rotation.z += Math.sin(f.yaw * 0.5) * impactPulse * 0.035 * heavyFactor * animationProfile.contactDrive;
      if (contactPulse > 0.08) {
        const armAccent = Math.min(1, dt * (14 + contactPulse * 10) * animationProfile.contactDrive);
        if (f.attackPose === 'cross' || f.attackPose === 'finisher' || f.attackPose === 'heavy') {
          f.rig.leftArm.rotation.x = THREE.MathUtils.lerp(f.rig.leftArm.rotation.x, -2.25, armAccent);
          f.rig.rightArm.rotation.x = THREE.MathUtils.lerp(f.rig.rightArm.rotation.x, -2.05, armAccent);
        } else {
          f.rig.rightArm.rotation.x = THREE.MathUtils.lerp(f.rig.rightArm.rotation.x, -2.1, armAccent);
        }
      }
    } else {
      f.rig.bodyGroup.position.z = THREE.MathUtils.lerp(f.rig.bodyGroup.position.z, 0, Math.min(1, dt * 10));
    }

    // Head counter-motion makes impacts and heavy attacks read through the face, not only the torso.
    const headAttackLean = f.attackAnimTimer > 0 && (f.attackPose === 'heavy' || f.attackPose === 'finisher') ? -0.12 * animationProfile.attackDrive : 0;
    const launchedHeadWobble = f.combatState === CombatState.LAUNCHED ? Math.sin(this.elapsedClock * 19) * 0.045 : 0;
    const regionalHeadSnap = f.impactZone === 'head' ? -0.19 * impactEnvelope : f.impactZone === 'lower' ? 0.055 * impactEnvelope : -0.065 * impactEnvelope;
    const headPitchTarget = headAttackLean - f.recoilX * 0.42 + launchedHeadWobble + regionalHeadSnap;
    const headRollTarget = -f.recoilZ * 0.48 + f.impactSide * impactEnvelope * (f.impactZone === 'head' ? 0.11 : 0.045) + Math.sin(this.elapsedClock * 2.2 + (f.isPlayer ? 0 : 1.4)) * 0.012;
    const headTurnTarget = Math.sin(this.elapsedClock * 1.65 + (f.isPlayer ? 0 : 1.1)) * 0.018 - f.recoilZ * 0.12;
    const pyroHeadPitch = pyroclastActive ? pyroclastHeadPitchAccent(f.walkPhase, gaitWeight, f.attackPose, pyroclastAttackProgress, f.attackAnimTimer > 0) : 0;
    const pyroHeadRoll = pyroclastActive ? pyroclastHeadRollAccent(f.walkPhase, gaitWeight, f.attackPose, pyroclastAttackProgress, f.attackAnimTimer > 0, pyroclastAttackSide) : 0;
    const headBlend = Math.min(1, dt * 11);
    f.rig.headGroup.rotation.x = THREE.MathUtils.lerp(f.rig.headGroup.rotation.x, headPitchTarget + pyroHeadPitch, headBlend);
    f.rig.headGroup.rotation.z = THREE.MathUtils.lerp(f.rig.headGroup.rotation.z, headRollTarget + pyroHeadRoll, headBlend);
    f.rig.headGroup.rotation.y = THREE.MathUtils.lerp(f.rig.headGroup.rotation.y, headTurnTarget, headBlend);

    // Etapa 10J: local appendage reactions follow the exact anatomical part
    // selected by the 10I hurt-volume query. This is visual-only: physics,
    // damage, launch velocity and recovery permissions remain untouched.
    if (impactEnvelope > 0.015) {
      const localPulse = impactEnvelope;
      switch (f.impactPart) {
        case 'leftArm':
          f.rig.leftArm.rotation.x += 0.28 * localPulse;
          f.rig.leftArm.rotation.z -= 0.16 * localPulse;
          break;
        case 'rightArm':
          f.rig.rightArm.rotation.x += 0.28 * localPulse;
          f.rig.rightArm.rotation.z += 0.16 * localPulse;
          break;
        case 'leftLeg':
          f.rig.leftLeg.rotation.x -= 0.3 * localPulse;
          f.rig.leftLeg.rotation.z -= 0.12 * localPulse;
          break;
        case 'rightLeg':
          f.rig.rightLeg.rotation.x -= 0.3 * localPulse;
          f.rig.rightLeg.rotation.z += 0.12 * localPulse;
          break;
        case 'tail':
          if (f.rig.tail) {
            f.rig.tail.rotation.x += 0.18 * localPulse;
            f.rig.tail.rotation.z += f.impactSide * 0.24 * localPulse;
          }
          break;
        case 'leftWing':
        case 'rightWing': {
          if (f.rig.wings) {
            const leftWingHit = f.impactPart === 'leftWing';
            const firstWingPart = leftWingHit ? 0 : 2;
            for (let childIndex = firstWingPart; childIndex < firstWingPart + 2; childIndex++) {
              const wingPart = f.rig.wings.children[childIndex];
              if (wingPart) {
                wingPart.rotation.x += 0.2 * localPulse;
                wingPart.rotation.z += (leftWingHit ? -1 : 1) * 0.16 * localPulse;
              }
            }
          }
          break;
        }
        case 'tentacle': {
          const tentacleSlot = Math.max(0, f.impactPartIndex);
          const chainIndex = Math.floor(tentacleSlot / 3);
          const jointIndex = tentacleSlot % 3;
          const chain = f.rig.tentacleJoints[chainIndex];
          const joint = chain?.[jointIndex];
          if (joint) {
            joint.rotation.z += f.impactSide * (0.2 + jointIndex * 0.045) * localPulse;
            joint.rotation.x -= (0.1 + jointIndex * 0.025) * localPulse;
          } else {
            // Legacy or environmental tentacle contacts without a segment index
            // still react on the outermost chain on the contacted side.
            const fallbackChain = f.rig.tentacleJoints.find((candidate) =>
              Math.sign(candidate[0]?.position.x ?? 0) === f.impactSide
            );
            const fallbackJoint = fallbackChain?.[fallbackChain.length - 1];
            if (fallbackJoint) fallbackJoint.rotation.z += f.impactSide * 0.2 * localPulse;
          }
          break;
        }
        case 'head':
          f.rig.headGroup.rotation.x -= 0.035 * localPulse;
          break;
        case 'pelvis':
          f.rig.bodyGroup.rotation.x += 0.045 * localPulse;
          break;
        case 'torso':
          f.rig.bodyGroup.rotation.z += f.impactSide * 0.035 * localPulse;
          break;
      }
    }

    // Etapa 10K: localized surface compression, torsion and micro-vibration.
    // Only child meshes are transformed; the rig pivots used by 10I/10G hurtboxes
    // retain their authored scale and pose, so collision dimensions are unchanged.
    const deformProgress = f.impactDeformDuration > 0
      ? THREE.MathUtils.clamp(1 - f.impactDeformTimer / f.impactDeformDuration, 0, 1)
      : 1;
    const deformPulse = f.impactDeformTimer > 0
      ? Math.exp(-deformProgress * 4.35) * f.impactDeformStrength
      : 0;
    applyImpactMeshDeformation(
      f.impactDeformTargets,
      f.impactPart,
      f.impactPartIndex,
      f.impactSide,
      deformPulse,
      this.elapsedClock,
    );

    // Species-tinted facial acting: brows, eye glow and blinks communicate intent
    // without changing combat values or allocating objects during the frame loop.
    const isVictoryExpression = this.phase === 'match_over' && this.winnerFighterId === f.id;
    const isPainExpression =
      f.combatState === CombatState.HITSTUN ||
      f.combatState === CombatState.STAGGERED ||
      f.combatState === CombatState.LAUNCHED ||
      f.combatState === CombatState.SHIELD_BROKEN;
    const isTauntExpression = f.attackAnimTimer > 0 && f.attackPose === 'taunt';
    const isAggressiveExpression = f.attackAnimTimer > 0 &&
      (f.attackPose === 'heavy' || f.attackPose === 'finisher' || f.attackPose === 'uppercut' || f.attackPose === 'meteor' || f.attackPose === 'cross');
    const blinkWave = Math.pow(Math.max(0, Math.sin(this.elapsedClock * 1.65 + (f.isPlayer ? 0.25 : 1.65))), 22);
    const impactBlink = f.hitFlashTimer > 0 ? THREE.MathUtils.clamp(f.hitFlashTimer / 0.12, 0, 1) * 0.82 : 0;
    const painSquint = f.combatState === CombatState.STAGGERED || f.combatState === CombatState.SHIELD_BROKEN ? 0.48 : 0;
    const eyeOpen = isVictoryExpression ? 1.08 : f.combatState === CombatState.LAUNCHED ? 1.12 : 1 - Math.max(blinkWave, impactBlink, painSquint);
    const eyeBlend = Math.min(1, dt * 18);
    const eyeIntensity = isVictoryExpression ? 2.05 + Math.sin(this.elapsedClock * 5.2) * 0.32
      : isTauntExpression ? 1.95 + Math.sin(this.elapsedClock * 8.5) * 0.3
      : isPainExpression ? 0.62
      : isAggressiveExpression ? 1.65
      : f.combatState === CombatState.SHIELDING || f.combatState === CombatState.PARRYING ? 1.35
      : 0.95 + Math.sin(this.elapsedClock * 2.4 + (f.isPlayer ? 0 : 0.8)) * 0.08;
    const eyeColor = isPainExpression ? 0xff5147
      : f.combatState === CombatState.SHIELDING || f.combatState === CombatState.PARRYING ? 0x9beaff
      : f.rig.expressionAccentColor;
    for (let eyeIndex = 0; eyeIndex < f.rig.expressionEyes.length; eyeIndex++) {
      const eye = f.rig.expressionEyes[eyeIndex];
      eye.scale.y = THREE.MathUtils.lerp(eye.scale.y, 0.78 * eyeOpen, eyeBlend);
      const material = f.rig.expressionEyeMaterials[eyeIndex];
      material.emissive.setHex(eyeColor);
      material.emissiveIntensity = THREE.MathUtils.lerp(material.emissiveIntensity, eyeIntensity, eyeBlend);
    }
    for (const brow of f.rig.expressionBrows) {
      const browTilt = isVictoryExpression ? -brow.side * 0.23
        : isTauntExpression ? -brow.side * 0.2
        : isPainExpression ? -brow.side * 0.08
        : isAggressiveExpression ? brow.side * 0.34
        : f.combatState === CombatState.SHIELDING ? brow.side * 0.2
        : brow.side * 0.12;
      const browLift = isVictoryExpression || isTauntExpression ? 0.025 : isPainExpression ? -0.018 : 0;
      brow.group.rotation.z = THREE.MathUtils.lerp(brow.group.rotation.z, browTilt, Math.min(1, dt * 12));
      brow.group.position.y = THREE.MathUtils.lerp(brow.group.position.y, brow.baseY + browLift, Math.min(1, dt * 10));
    }

    // Articulated jaws add visible effort, roars and hit reactions to every species.
    if (f.rig.jawGroup) {
      let jawOpen = 0.018;
      if (f.attackAnimTimer > 0) {
        const progress = THREE.MathUtils.clamp(1 - f.attackAnimTimer / Math.max(0.05, f.attackAnimDuration), 0, 1);
        if (f.attackPose === 'taunt') {
          jawOpen = Math.sin(progress * Math.PI) * 0.48;
        } else if (f.attackPose === 'heavy' || f.attackPose === 'finisher' || f.attackPose === 'uppercut' || f.attackPose === 'meteor') {
          const contact = 1 - THREE.MathUtils.smoothstep(Math.abs(progress - 0.48), 0, 0.18);
          jawOpen = 0.09 + contact * 0.24;
        } else if (f.attackPose === 'cross' || f.attackPose === 'lunge' || f.attackPose === 'sweep') {
          jawOpen = 0.055 + Math.sin(progress * Math.PI) * 0.12;
        }
      }
      const contactJawAccent = THREE.MathUtils.clamp(f.contactAccentTimer / 0.14, 0, 1) *
        THREE.MathUtils.clamp(f.contactAccentStrength / 1.2, 0, 1);
      jawOpen = Math.max(jawOpen, contactJawAccent * 0.16);
      if (this.phase === 'match_over' && this.winnerFighterId === f.id) {
        jawOpen = Math.max(jawOpen, 0.13 + Math.max(0, Math.sin(this.elapsedClock * 3.2)) * 0.1);
      }
      if (f.combatState === CombatState.HITSTUN || f.combatState === CombatState.STAGGERED) {
        jawOpen = Math.max(jawOpen, 0.13 + THREE.MathUtils.clamp(Math.hypot(f.recoilX, f.recoilZ), 0, 0.55) * 0.25);
      } else if (f.combatState === CombatState.LAUNCHED) {
        jawOpen = 0.28 + Math.sin(this.elapsedClock * 16) * 0.055;
      } else if (f.combatState === CombatState.SHIELD_BROKEN) {
        jawOpen = 0.18 + Math.sin(this.elapsedClock * 13) * 0.035;
      }
      if (pyroclastActive) {
        jawOpen += pyroclastJawAccent(f.attackPose, pyroclastAttackProgress, f.attackAnimTimer > 0);
      }
      f.rig.jawGroup.rotation.x = THREE.MathUtils.lerp(
        f.rig.jawGroup.rotation.x, THREE.MathUtils.clamp(jawOpen, 0, 0.62), Math.min(1, dt * 13)
      );
    }

    // Brief defensive flinch: arms open and shoulders recoil when a hit interrupts the fighter.
    if (f.combatState === CombatState.HITSTUN || f.combatState === CombatState.LAUNCHED) {
      const flinch = THREE.MathUtils.clamp(Math.hypot(f.recoilX, f.recoilZ) * 1.15, 0.12, 0.85);
      const airborne = f.combatState === CombatState.LAUNCHED ? 1 : 0.55;
      f.rig.leftArm.rotation.x = THREE.MathUtils.lerp(f.rig.leftArm.rotation.x, -0.42 - flinch * 0.5, Math.min(1, dt * 9));
      f.rig.rightArm.rotation.x = THREE.MathUtils.lerp(f.rig.rightArm.rotation.x, -0.42 - flinch * 0.5, Math.min(1, dt * 9));
      f.rig.leftArm.rotation.z = THREE.MathUtils.lerp(f.rig.leftArm.rotation.z, 0.22 + airborne * 0.24, Math.min(1, dt * 8));
      f.rig.rightArm.rotation.z = THREE.MathUtils.lerp(f.rig.rightArm.rotation.z, -0.22 - airborne * 0.24, Math.min(1, dt * 8));
    }

    if (f.rig.wings) {
      const wingAmplitude = f.isOnFloor ? animationProfile.wingGround : animationProfile.wingAir;
      const wingRate = f.isOnFloor ? 4.8 : 12.5;
      f.rig.wings.rotation.x = Math.sin(this.elapsedClock * wingRate) * wingAmplitude;
      f.rig.wings.rotation.z = THREE.MathUtils.lerp(f.rig.wings.rotation.z, f.attackAnimTimer > 0 ? 0.12 : 0, Math.min(1, dt * 5));
    }
    if (f.rig.tail) f.rig.tail.rotation.y = Math.sin(this.elapsedClock * 4.5 + (f.isPlayer ? 0 : 1.5)) * animationProfile.tailSwing * (f.attackAnimTimer > 0 ? 1.45 : 0.82);
    if (pyroclastActive && f.rig.tail) {
      f.rig.tail.rotation.y += pyroclastTailAccent(f.walkPhase, gaitWeight, f.attackPose, pyroclastAttackProgress, f.attackAnimTimer > 0, pyroclastAttackSide);
      f.rig.tail.rotation.x = -0.08 + (f.attackAnimTimer > 0 ? 0.09 * Math.sin(pyroclastAttackProgress * Math.PI) : Math.sin(f.walkPhase - 0.6) * 0.035 * gaitWeight);
    }
    // Etapa 10L: material and appendage lag reacts to gait, attack and hit impulse.
    // The helper is deterministic and bounded; only pre-built pivots are updated.
    const secondaryAttackWeight = f.attackAnimTimer > 0 ? 1 : 0;
    const secondaryImpactWeight = Math.max(
      THREE.MathUtils.clamp(f.contactAccentTimer / 0.14, 0, 1) * f.contactAccentStrength,
      f.impactDeformTimer > 0 ? f.impactDeformStrength * 0.72 : 0,
    );
    // Some of these parts can be hit, so online they must move the same on a slow computer.
    for (const part of f.rig.secondaryMotion) {
      const targetRotation = part.baseRotation + sampleSecondaryMotion({
        kind: part.kind ?? 'appendage',
        amplitude: part.amplitude,
        frequency: part.frequency,
        phase: part.phase,
        timeSeconds: this.elapsedClock,
        gaitWeight: gaitWeight * animationProfile.appendageMotion,
        attackWeight: secondaryAttackWeight * animationProfile.attackDrive,
        impactWeight: secondaryImpactWeight,
        qualityScale: this.online ? 1 : this.secondaryMotionQualityScale,
      });
      const blend = part.kind === 'fur' || part.kind === 'scale' ? 6 : 8;
      part.group.rotation[part.axis] = THREE.MathUtils.lerp(part.group.rotation[part.axis], targetRotation, Math.min(1, dt * blend));
    }

    f.rig.recoveryAura.visible = f.recoveryAuraTimer > 0;
    if (f.rig.recoveryAura.visible) {
      f.rig.recoveryAura.rotation.y += dt * 14;
      f.rig.recoveryAura.scale.setScalar(0.85 + f.recoveryAuraTimer * 0.7);
    }

    const ratio = THREE.MathUtils.clamp(f.shieldHealth / f.maxShieldHealth, 0, 1);
    f.rig.shieldMesh.visible = f.combatState === CombatState.SHIELDING;
    f.rig.shieldMesh.scale.setScalar(THREE.MathUtils.lerp(0.55, 2.2, ratio));
    f.rig.parryRing.visible = f.combatState === CombatState.PARRYING;
    if (f.rig.parryRing.visible) {
      f.rig.parryRing.rotation.z += dt * 14;
      const parryPulse = 1.08 + Math.sin(this.elapsedClock * 36) * 0.22;
      f.rig.parryRing.scale.setScalar(parryPulse);
    }
    const isStaggered = f.combatState === CombatState.STAGGERED;
    f.frostShown = THREE.MathUtils.lerp(f.frostShown, f.frostLayers, Math.min(1, dt * 14));
    poseFrostShell(f.frostShell, f.frostShown);
    f.snareShown = THREE.MathUtils.lerp(f.snareShown, f.snareTimer > 0 ? 1 : 0, Math.min(1, dt * 16));
    f.rootShown = THREE.MathUtils.lerp(f.rootShown, this.isRooted(f) ? 1 : 0, Math.min(1, dt * 9));
    poseRootShell(f.rootShell, f.snareShown, f.rootShown);
    f.stunStarsGroup.visible = isStaggered;
    if (isStaggered) {
      f.stunStarsGroup.rotation.y += dt * 4.4;
      f.stunStarsGroup.position.y = 4.1 + Math.sin(this.elapsedClock * 6.5) * 0.16;
      f.stunStarsGroup.children.forEach((star, idx) => {
        star.rotation.y += dt * 3.8;
        star.position.y = Math.sin(this.elapsedClock * 8.0 + idx * 2.1) * 0.18;
      });
    }

    for (let i = 0; i < f.rig.hitFlashMaterials.length; i++) {
      const m = f.rig.hitFlashMaterials[i];
      const statusTint =
        f.activeStatus === 'burn'
          ? 0xff4500
          : f.activeStatus === 'poison'
            ? 0x22c55e
            : f.activeStatus === 'freeze'
              ? 0x7dd3fc
              : f.activeStatus === 'ink'
                ? 0x6b21a8
                : f.activeStatus === 'shock'
                  ? 0x38bdf8
                  : f.combatState === CombatState.STAGGERED
                    ? 0xfacc15
                    : null;
      const respawnBlinkOn =
        f.respawnInvulnTimer > 0 && Math.floor(this.elapsedClock * 16) % 2 === 0;
      m.emissive.setHex(
        f.hitFlashTimer > 0
          ? 0xffffff
          : respawnBlinkOn
            ? 0x7dd3fc
            : statusTint !== null && Math.sin(this.elapsedClock * 18) > 0.3
              ? statusTint
              : f.rig.baseEmissiveColors[i]
      );
    }

    const groundShadowY = roofSupportY > -10 ? roofSupportY + 0.03 : 0.03;
    f.shadowDisc.visible = onPlateau || roofSupportY > -10;
    f.shadowDisc.position.set(f.pos.x, groundShadowY, f.pos.z);
    f.shadowDisc.scale.setScalar(THREE.MathUtils.clamp(1.0 - (f.pos.y - groundShadowY) * 0.045, 0.35, 1.0));

    // Stage 11E: the skinned production GLB owns Pyroclast's visible pose. The old
    // procedural rig remains as the combat/hurt-volume reference and fallback.
    const activeGlbRuntime = f.pyroclastRuntime ?? f.productionRuntime;
    f.animationFrame = {
      // Frozen solid: the pose stops where the ice caught it.
      // A beam holds the pose of the shot, with only a hint of motion.
      dt: f.frozenTimer > 0 ? 0 : this.holdsBeamPose(f) ? dt * 0.04 : dt,
      combatState: f.combatState,
      grounded: f.isOnFloor,
      horizontalSpeed: horizSpeed,
      walkSpeed: f.walkSpeed,
      sprinting: f.isSprinting,
      gliding: f.gliding,
      diving: f.meteorActive,
      verticalSpeed: f.vel.y,
      dodgeSide: f.dodgeSide,
      dodgeDirection: f.dodgeDirection,
      jumpSequence: f.jumpSequence,
      attackPose: f.attackPose,
      attackProgress: pyroclastAttackProgress,
      attackDuration: f.attackAnimDuration,
      attackActive: f.attackAnimTimer > 0,
      taunting: f.tauntTimer > 0,
      squashX: f.squashX,
      squashY: f.squashY,
      squashZ: f.squashZ,
      timeSeconds: this.elapsedClock,
      gaitPhase: f.walkPhase,
      localVelocityX: f.vel.x * Math.cos(f.yaw) - f.vel.z * Math.sin(f.yaw),
      localVelocityZ: f.vel.x * Math.sin(f.yaw) + f.vel.z * Math.cos(f.yaw),
      attackSide: pyroclastAttackSide,
      specialActive: f.attackAnimTimer > 0 && Boolean(f.attackClip?.startsWith('Special')),
      attackClip: f.attackClip,
      attackSequence: f.attackSequence,
      strikeDelay: f.strikeDelay,
      moveLabel: f.currentMoveLabel,
      isGrabbing: Boolean(f.grabTarget),
      isGrabbed: f.combatState === CombatState.GRABBED,
      ragdollMode: f.activeRagdollPose.mode,
      ragdollPitch: f.activeRagdollPose.pitch,
      ragdollRoll: f.activeRagdollPose.roll,
      ragdollHeadPitch: f.activeRagdollPose.headPitch,
      ragdollLeftArmBrace: f.activeRagdollPose.leftArmBrace,
      ragdollRightArmBrace: f.activeRagdollPose.rightArmBrace,
      ragdollLeftLegBend: f.activeRagdollPose.leftLegBend,
      ragdollRightLegBend: f.activeRagdollPose.rightLegBend,
      grabProgress: f.grabTarget ? THREE.MathUtils.clamp(1 - f.grabHoldTimer / GRAB_HOLD_DURATION, 0, 1) : 0,
      grabTargetPart: f.grabTargetPart,
      grabContactSide: f.grabContactSide,
      carryingRubble: f.carryingRubble,
      landingRecovery: f.landingRecoveryTimer,
      impactReactWeight: f.impactReactDuration > 0
        ? THREE.MathUtils.clamp(f.impactReactStrength * (f.impactReactTimer / f.impactReactDuration), 0, 1.25)
        : 0,
      impactZone: f.impactZone,
      impactSide: f.impactSide,
      limpBody: {
        orientation: f.launchTumble.orientation,
        looseness: tumblePhase !== 'standing' ? 1
          : f.combatState === CombatState.HITSTUN || f.combatState === CombatState.STAGGERED ? 0.6
            : f.combatState === CombatState.GETTING_UP ? 0.35 : 0,
        // Under the arena there is no floor to rest on.
        groundY: f.isOnFloor ? f.pos.y : roofSupportY > -10 ? roofSupportY : onPlateau && f.pos.y >= -1.9 ? 0 : -Infinity,
        grounded: f.isOnFloor,
        down: tumblePhase === 'down',
      },
    };
    if (this.arenaEnvironment?.texture) activeGlbRuntime?.setEnvironment(this.arenaEnvironment.texture);
    activeGlbRuntime?.update(f.animationFrame);
    activeGlbRuntime?.damage.update(f.damagePercent, f.impactZone);
    activeGlbRuntime?.setSurfaceFeedback(
      f.hitFlashTimer > 0,
      f.respawnInvulnTimer > 0,
      this.elapsedClock,
      f.moltenTimer > 0 ? 2.3 : f.coolingTimer > 0 ? 0.25 : 0.8 + (0.6 * f.heat) / HEAT_MAX,
    );

    if (f.rubbleThrowPending) {
      this.syncPendingRubbleThrowProp(f);
      const throwProgress = f.attackAnimDuration > 1e-4
        ? THREE.MathUtils.clamp(1 - f.attackAnimTimer / f.attackAnimDuration, 0, 1)
        : 1;
      if (throwProgress >= 0.72 || f.attackAnimTimer <= 0.001) {
        this.releasePendingRubbleThrow(f);
      }
    }
  }

  private handleRingOut(f: FighterEntity): void {
    if (f.eliminated) return;
    this.sound.playRingOut();
    this.screenShake = 1.0;

    const releasedGrabPose = this.joltPrototype.releaseCharacterGrab(f.id);
    if (releasedGrabPose && f.combatState === CombatState.GRABBED) {
      this.syncJoltPoseToFighter(f, releasedGrabPose);
    } else if (releasedGrabPose && f.grabTarget) {
      this.syncJoltPoseToFighter(f.grabTarget, releasedGrabPose);
    }
    const grabOwner = this.getAllFighters().find((fighter) => fighter.grabTarget === f);
    if (grabOwner) {
      grabOwner.grabTarget = null;
      grabOwner.grabHoldTimer = 0;
      this.clearGrabContact(grabOwner);
      grabOwner.rig.grabArrow.visible = false;
    }
    const activeRagdollPose = this.joltPrototype.releaseActiveRagdoll(f.id);
    if (activeRagdollPose) this.syncJoltPoseToFighter(f, activeRagdollPose);
    const droppedObjectPose = this.joltPrototype.releaseHeldObject(f.id);
    if (droppedObjectPose) this.spawnBouncingDebris(droppedObjectPose.position, 0x6b7280, 4);
    if (f.grabTarget) {
      f.grabTarget.combatState = CombatState.NORMAL;
      f.grabTarget = null;
      this.clearGrabContact(f);
      f.rig.grabArrow.visible = false;
    }

    const scorer = f.lastAttacker ?? this.findNearestEnemy(f);
    scorer.kos += 1;
    if (scorer === this.me && this.gameMode !== 'practice') {
      this.progress.totalKos += 1;
    }

    if (this.gameMode !== 'practice') {
      f.stocks = Math.max(0, f.stocks - 1);
    }

    // Dramatic KO slow-motion tracking blast position
    this.koSlowMoActive = true;
    this.koSlowMoTimer = 0;
    this.koSlowMoPos.copy(f.pos);
    this.timeScale = 0.22;
    this.spawnShockRing(f.pos, new THREE.Color(f.species.primaryColor).getHex(), 9.5, 0.6);

    if (f.carryingRubble) {
      f.carryingRubble = false;
      f.rubbleMesh.visible = false;
    }
    if (f.rubbleThrowPending) {
      f.rubbleThrowPending = false;
      f.rubbleMesh.visible = false;
      f.rubbleThrowInheritedVelocity.set(0, 0, 0);
    }

    f.pos.set(0, 6.5, 2.0);
    f.vel.set(0, 0, 0);
    resetLaunchTumble(f.launchTumble);
    f.beam = null;
    f.furyHold = 0;
    f.damagePercent = 0;
    f.staggerMeter = 0;
    f.shieldHealth = f.maxShieldHealth;
    f.jumpsRemaining = MAX_JUMPS;
    f.recoveryAvailable = true;
    f.activeStatus = null;
    f.statusTimer = 0;
    f.inkBlindTimer = 0;
    this.clearFrost(f);
    f.frostImmuneTimer = 0;
    f.overdrive = 0;
    f.overdriveTimer = 0;
    f.heat = 0;
    f.moltenTimer = 0;
    f.coolingTimer = 0;
    f.rootTimer = 0;
    f.snareTimer = 0;
    f.snareImmuneTimer = 0;
    f.glideFuel = getKaijuMoves(f.species.speciesId).glideTime;
    f.combatState = CombatState.NORMAL;
    f.respawnInvulnTimer = 1.35;
    f.tempInvulnTimer = 0;
    f.stateTimer = 0;
    f.hitFlashTimer = 0;
    f.attackAnimTimer = 0;
    f.rig.root.position.copy(f.pos);
    f.rig.root.updateMatrixWorld(true);
    this.syncFighterInvulnerability(f);
    this.spawnShockRing(_vecA.set(0, 0.5, 2.0), new THREE.Color(f.species.primaryColor).getHex(), 6.5, 0.45);

    if (this.gameMode !== 'practice' && f.stocks <= 0) {
      if (this.isMultiFighterMode()) {
        f.eliminated = true;
        f.rig.root.visible = false;
        f.shadowDisc.visible = false;
        const living = this.getLivingFighters();
        if (this.gameMode === 'team_2v2') {
          const team0Alive = living.some((l) => l.teamId === 0);
          const team1Alive = living.some((l) => l.teamId === 1);
          if (!team0Alive || !team1Alive) {
            this.triggerKillCam(f.pos, 'final');
            const winningTeam = (team0Alive ? 0 : 1) as 0 | 1;
            const winningFighter = living
              .filter((fighter) => fighter.teamId === winningTeam)
              .sort((a, b) => b.stocks - a.stocks || a.damagePercent - b.damagePercent || b.kos - a.kos)[0];
            this.winnerTeam = winningTeam;
            this.winnerFighterId = winningFighter?.id ?? (winningTeam === 0 ? this.player.id : this.enemy.id);
            this.finishMatch(winningTeam === 0 ? 'player' : 'enemy');
            return;
          }
        } else if (living.length <= 1) {
          this.triggerKillCam(f.pos, 'final');
          const champ = living[0] ?? this.player;
          this.winnerFighterId = champ.id;
          this.winnerTeam = champ.teamId;
          this.finishMatch(champ.isPlayer ? 'player' : 'enemy');
          return;
        }
        this.postBanner(`¡${f.species.monsterName.toUpperCase()} ELIMINADO!`, '#ff5c5c');
      } else {
        this.triggerKillCam(f.pos, 'final');
        this.finishMatch(f.isPlayer ? 'enemy' : 'player');
      }
    } else if (this.gameMode === 'practice') {
      this.postBanner('REAPARICIÓN (PRÁCTICA)', '#38bdf8');
    } else {
      this.postBanner(`¡${f.species.monsterName.toUpperCase()} FUERA!`, '#ff5c5c');
    }
    this.emitSnapshot();
  }

  /** Once the match is over nobody fights: each kaiju drops to the floor and celebrates or gives up. */
  private showOutcome(f: FighterEntity, dt: number): void {
    const frame = f.animationFrame;
    if (!frame) return;
    if (!Number.isFinite(frame.limpBody.groundY)) {
      // The match ended while it was over the void.
      f.pos.set(0, 6.5, 2);
      f.vel.set(0, 0, 0);
      frame.limpBody.groundY = 0;
    }
    const { groundY } = frame.limpBody;
    f.vel.y -= GRAVITY * dt;
    f.pos.y = Math.max(groundY, f.pos.y + f.vel.y * dt);
    const grounded = f.pos.y <= groundY;
    if (grounded) f.vel.y = 0;
    stepLaunchTumble(f.launchTumble, 'standing', f.vel, f.yaw, dt);
    f.rig.root.position.copy(f.pos);
    f.rig.shieldMesh.visible = false;
    f.shadowDisc.position.set(f.pos.x, groundY + 0.03, f.pos.z);
    const won = f.id === this.winnerFighterId || (this.gameMode === 'team_2v2' && f.teamId === this.winnerTeam);
    const model = f.pyroclastRuntime ?? f.productionRuntime;
    model?.setSurfaceFeedback(false, false, this.elapsedClock, 0.8);
    model?.update({
      ...frame, dt, grounded, matchOutcome: won ? 'Victory' : 'Defeat', timeSeconds: this.elapsedClock,
      combatState: CombatState.NORMAL, horizontalSpeed: 0, verticalSpeed: f.vel.y, localVelocityX: 0, localVelocityZ: 0,
      sprinting: false, gliding: false, diving: false, attackActive: false, specialActive: false, attackPose: 'none', taunting: false,
      isGrabbing: false, isGrabbed: false, carryingRubble: false, landingRecovery: 0, impactReactWeight: 0, squashX: 1, squashY: 1, squashZ: 1,
      ragdollMode: 'balanced', ragdollPitch: 0, ragdollRoll: 0, ragdollHeadPitch: 0,
      ragdollLeftArmBrace: 0, ragdollRightArmBrace: 0, ragdollLeftLegBend: 0, ragdollRightLegBend: 0,
      limpBody: { ...frame.limpBody, looseness: 0, grounded, down: false },
    });
  }

  private finishMatch(winner: 'player' | 'enemy'): void {
    if (this.phase === 'match_over') return;
    this.winner = winner;
    // One-on-one matches end here without having named the winner.
    this.winnerFighterId ??= (winner === 'player' ? this.player : this.enemy).id;
    this.phase = 'match_over';
    const champ = this.getAllFighters().find((f) => f.id === this.winnerFighterId);
    for (const f of this.getAllFighters()) {
      if (f.eliminated || f === champ || f.stocks > 0 || !f.animationFrame) continue;
      // The loser comes back at the centre, clear of a winner who stands there.
      f.animationFrame.limpBody.groundY = 0;
      if (champ && Math.hypot(champ.pos.x - f.pos.x, champ.pos.z - f.pos.z) < 4) f.pos.x = champ.pos.x + (champ.pos.x > 0 ? -4 : 4);
    }

    if (this.gameMode === 'arcade') {
      this.arcadeRunTime += this.matchTime;
    }

    /** Did whoever sits at this computer win? */
    const won = (winner === 'player') === (this.me === this.player);

    let newlyUnlocked: KaijuMutation[] = [];
    let newlyUnlockedSkins: KaijuSkin[] = [];
    let newlyUnlockedAchievements: AchievementDef[] = [];
    let challengeMedalEarned: ChallengeMedal | null = null;
    let challengeTimeSeconds: number | undefined;

    if (this.gameMode === 'challenge') {
      const ch = getChallengeById(this.selectedChallengeId);
      challengeTimeSeconds = Math.round(this.matchTime * 10) / 10;
      this.progress.matchesPlayed += 1;
      if (this.winner === 'player') {
        this.progress.wins += 1;
        const earned = evaluateChallengeMedal(ch, this.matchTime);
        challengeMedalEarned = earned;
        const prev = this.progress.challengeRecords[ch.id];
        if (
          !prev ||
          medalRank(earned) > medalRank(prev.medal) ||
          (medalRank(earned) === medalRank(prev.medal) && challengeTimeSeconds < prev.bestSeconds)
        ) {
          this.progress.challengeRecords[ch.id] = {
            medal: earned,
            bestSeconds: challengeTimeSeconds,
          };
        }
      } else {
        this.progress.losses += 1;
      }
      recordMatchHistory(this.progress, {
        mode: this.gameMode,
        arenaName: this.selectedArena.name,
        timeOfDay: this.timeOfDay,
        playerSpecies: this.player.species.speciesId,
        enemySpecies: this.enemy.species.speciesId,
        won: this.winner === 'player',
        matchTime: Math.round(this.matchTime),
        kos: this.player.kos,
        bestCombo: this.bestComboThisMatch,
      });
    } else if (
      this.gameMode === 'versus' ||
      this.gameMode === 'arcade' ||
      this.gameMode === 'survival' ||
      this.gameMode === 'tournament'
    ) {
      this.progress.matchesPlayed += 1;
      if (this.winner === 'player') {
        this.progress.wins += 1;
        recordDifficultyWin(this.progress, this.player.species.speciesId, this.cpuDifficulty);
        if (this.gameMode === 'arcade' && this.arcadeStage === 4) {
          this.arcadeCompleted = true;
          this.progress.arcadeCompletions += 1;
          if (
            this.progress.arcadeBestTime === null ||
            this.arcadeRunTime < this.progress.arcadeBestTime
          ) {
            this.progress.arcadeBestTime = Math.round(this.arcadeRunTime);
          }
        }
        if (this.gameMode === 'survival') {
          this.progress.survivalBestWave = Math.max(this.progress.survivalBestWave, this.survivalWave);
        }
        if (this.gameMode === 'tournament' && this.tournamentState) {
          if (this.tournamentState.currentRound === 'semi1') {
            this.tournamentState.semi1.winner = this.player.species.speciesId;
            const semi2Winner =
              Math.random() < 0.5 ? this.tournamentState.semi2.a : this.tournamentState.semi2.b;
            this.tournamentState.semi2.winner = semi2Winner;
            this.tournamentState.final = {
              stage: 'final',
              a: this.player.species.speciesId,
              b: semi2Winner,
              winner: null,
            };
            this.tournamentState.currentRound = 'final';
          } else if (this.tournamentState.currentRound === 'final' && this.tournamentState.final) {
            this.tournamentState.final.winner = this.player.species.speciesId;
            this.tournamentState.champion = this.player.species.speciesId;
            this.tournamentState.currentRound = 'done';
            this.progress.tournamentsWon += 1;
          }
        }
      } else {
        this.progress.losses += 1;
        if (this.gameMode === 'tournament' && this.tournamentState) {
          if (this.tournamentState.currentRound === 'semi1') {
            this.tournamentState.semi1.winner = this.enemy.species.speciesId;
          } else if (this.tournamentState.final) {
            this.tournamentState.final.winner = this.enemy.species.speciesId;
            this.tournamentState.champion = this.enemy.species.speciesId;
          }
          this.tournamentState.currentRound = 'done';
        }
      }
      recordMatchHistory(this.progress, {
        mode: this.gameMode,
        arenaName: this.selectedArena.name,
        timeOfDay: this.timeOfDay,
        playerSpecies: this.player.species.speciesId,
        enemySpecies: this.enemy.species.speciesId,
        won: this.winner === 'player',
        matchTime: Math.round(this.matchTime),
        kos: this.player.kos,
        bestCombo: this.bestComboThisMatch,
      });
    } else if (
      this.gameMode === 'local_2p' ||
      this.gameMode === 'online' ||
      this.gameMode === 'ffa_4' ||
      this.gameMode === 'team_2v2'
    ) {
      this.progress.matchesPlayed += 1;
      if (this.isMultiFighterMode() || this.gameMode === 'online') {
        if (won) this.progress.wins += 1;
        else this.progress.losses += 1;
      }
      recordMatchHistory(this.progress, {
        mode: this.gameMode,
        arenaName: this.selectedArena.name,
        timeOfDay: this.timeOfDay,
        playerSpecies: this.me.species.speciesId,
        enemySpecies: (this.me === this.player ? this.enemy : this.player).species.speciesId,
        won: won,
        matchTime: Math.round(this.matchTime),
        kos: this.me.kos,
        bestCombo: this.bestComboThisMatch,
      });
    }

    let masteryXpGained = 0;
    let masteryRankUp = null;
    if (this.gameMode !== 'practice') {
      const mStats = this.progress.mastery[this.me.species.speciesId];
      if (mStats) {
        const res = applyMatchMastery(mStats, {
          won: won,
          kos: this.me.kos,
          damageDealt: this.playerDamageDealt,
          finishers: this.finishersThisMatch,
          elementalReactions: this.reactionsThisMatch,
          bestCombo: this.bestComboThisMatch,
        });
        masteryXpGained = res.xpGained;
        masteryRankUp = res.rankUp;
      }
    }

    newlyUnlocked = evaluateNewMutationUnlocks(this.progress);
    newlyUnlockedSkins = evaluateNewSkinUnlocks(this.progress);
    newlyUnlockedAchievements = evaluateNewAchievements(this.progress);
    saveProgress(this.progress);
    this.onProgressChanged?.(this.progress);

    this.matchSummary = {
      winner: won ? 'player' : 'enemy',
      playerDamageDealt: Math.round(this.playerDamageDealt),
      enemyDamageDealt: Math.round(this.enemyDamageDealt),
      buildingsDemolishedThisMatch: this.buildingsDemolishedThisMatch,
      bestComboThisMatch: this.bestComboThisMatch,
      newlyUnlockedMutations: newlyUnlocked,
      newlyUnlockedSkins,
      newlyUnlockedAchievements,
      challengeMedalEarned,
      challengeTimeSeconds,
      masteryXpGained,
      masteryRankUp,
      finishersThisMatch: this.finishersThisMatch,
      reactionsThisMatch: this.reactionsThisMatch,
    };

    const label =
      this.gameMode === 'team_2v2'
        ? this.winnerTeam === 0
          ? '¡VICTORIA EQUIPO AZUL!'
          : '¡VICTORIA EQUIPO ROJO!'
        : this.gameMode === 'ffa_4'
          ? won
            ? '¡CAMPEÓN DE LA ARENA!'
            : `¡GANA ${(this.getAllFighters().find((x) => x.id === this.winnerFighterId)?.species.monsterName ?? 'RIVAL').toUpperCase()}!`
          : this.gameMode === 'challenge'
            ? won
              ? `¡RETO SUPERADO · ${challengeMedalEarned?.toUpperCase() ?? ''}!`
              : 'RETO FALLIDO'
            : this.gameMode === 'local_2p'
              ? won
                ? '¡GANA P1!'
                : '¡GANA P2!'
              : this.gameMode === 'arcade' && won && this.arcadeStage === 4
                ? '¡CAMPEÓN ARCADE!'
                : this.gameMode === 'tournament' &&
                    won &&
                    this.tournamentState?.currentRound === 'done'
                  ? '¡CAMPEÓN DEL TORNEO!'
                  : this.gameMode === 'survival' && won
                    ? `¡OLEADA ${this.survivalWave} SUPERADA!`
                    : won
                      ? '¡VICTORIA!'
                      : 'DERROTA';
    this.postBanner(label, won ? '#4ade80' : '#f87171');
    this.emitSnapshot();
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      if (p.gravityScale > 0) {
        p.vel.y -= GRAVITY * p.gravityScale * dt;
      }
      p.pos.addScaledVector(p.vel, dt);
      this.updateProjectileVisual(p, dt);

      let remove = p.life <= 0 || p.pos.length() > 82;

      const platform = remove ? null : findPlatformHit(this.biome?.platforms ?? [], p.pos, p.pos.y - p.vel.y * dt);
      if (platform) {
        remove = true;
        this.spawnBurst(p.pos, 0x8b95a5, 10, 8, true);
        if (p.isRubble) this.damageNearbyProps(p.pos, 3.8, 65.0, p.vel);
        else if (p.pos.y > platform.y - 0.8 && !canMove(platform)) {
          _vecA.set(p.pos.x, platform.y, p.pos.z);
          if (p.speciesId === 'pyroclast') this.spawnStatusZone(_vecA, p.shooter, 'lava');
          else if (p.speciesId === 'bramble_titan') this.spawnStatusZone(_vecA, p.shooter, 'spores');
          else if (p.speciesId === 'abyss_kraken') this.spawnStatusZone(_vecA, p.shooter, 'ink');
        }
      }

      // Ground splash spawns Pyroclast lava, Bramble Titan spores, Kraken ink, or rubble burst
      if (!remove && p.pos.y <= 0.4 && Math.abs(p.pos.x) <= ARENA_HALF_W && Math.abs(p.pos.z) <= ARENA_HALF_D) {
        if (p.isRubble) {
          this.spawnBurst(_vecA.set(p.pos.x, 0.6, p.pos.z), 0x8b95a5, 14, 10, true);
          this.spawnShockRing(_vecA.set(p.pos.x, 0.1, p.pos.z), 0xf59e0b, 4.8, 0.3);
          this.damageNearbyProps(p.pos, 3.8, 65.0, p.vel);
          remove = true;
        } else if (p.speciesId === 'pyroclast') {
          this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, 'lava');
          remove = true;
        } else if (p.speciesId === 'bramble_titan' || p.speciesId === 'abyss_kraken') {
          this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, p.speciesId === 'abyss_kraken' ? 'ink' : 'spores');
          remove = true;
        }
      }

      // Projectile-vs-projectile clash & bounce/cancel!
      if (!remove) {
        for (let j = i - 1; j >= 0; j--) {
          const other = this.projectiles[j];
          if (!this.isHostile(p.shooter, other.shooter)) continue;
          if (p.pos.distanceTo(other.pos) <= p.radius + other.radius + 0.55) {
            const mid = _vecA.copy(p.pos).add(other.pos).multiplyScalar(0.5);
            this.sound.playClash();
            this.spawnShockRing(mid, 0xfde047, 4.8, 0.28);
            this.spawnBurst(mid, 0xfef08a, 14, 11, false);
            this.triggerImpactFlash('#fef08a');
            this.spawnFloatingDamage(mid, '¡CHOQUE!', '#fde047');
            if (Math.abs(p.damage - other.damage) <= 3.5) {
              other.life = 0;
              remove = true;
            } else if (p.damage > other.damage) {
              other.shooter = p.shooter;
              other.vel.multiplyScalar(-1.35);
              other.deflectCount += 1;
              p.life = 0;
              remove = true;
            } else {
              p.shooter = other.shooter;
              p.vel.multiplyScalar(-1.35);
              p.deflectCount += 1;
              other.life = 0;
            }
            break;
          }
        }
      }

      for (const f of this.getLivingFighters()) {
        if (remove || !this.isHostile(p.shooter, f)) continue;
        const coarseDistance = p.pos.distanceTo(_vecA.set(f.pos.x, f.pos.y + 1.35, f.pos.z));
        if (coarseDistance > 1.9 + p.radius) continue;
        const projectileContact = this.resolveFighterContact(p.pos, f);
        if (projectileContact.distance <= 0.62 + p.radius) {
          if ((f.combatState === CombatState.PARRYING || f.reflectShieldTimer > 0) && p.deflectCount < 5) {
            p.deflectCount += 1;
            p.shooter = f;
            p.vel.multiplyScalar(f.reflectShieldTimer > 0 ? -1.35 : -1.55);
            p.vel.y = Math.abs(p.vel.y) * 0.4;
            p.damage *= 1.4;
            p.trailColor.setHex(f.reflectShieldTimer > 0 ? 0x0ea5e9 : 0xffb703);
            p.mesh.traverse((child) => {
              if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
                child.material.emissive.setHex(f.reflectShieldTimer > 0 ? 0x0ea5e9 : 0xffb703);
              }
            });
            this.sound.playParry();
            this.spawnShockRing(p.pos, f.reflectShieldTimer > 0 ? 0x38bdf8 : 0xffe066, 3.8, 0.25);
            this.spawnFloatingDamage(p.pos, f.reflectShieldTimer > 0 ? 'REFLEJADO' : `DESVÍO ×${p.deflectCount}`, f.reflectShieldTimer > 0 ? '#38bdf8' : '#fde047');
            this.postBanner(f.reflectShieldTimer > 0 ? '¡ESCUDO REFLECTOR!' : `¡DESVÍO ×${p.deflectCount}!`, f.reflectShieldTimer > 0 ? '#38bdf8' : '#ffe066');
            continue;
          }

          const hitDir = _vecB.copy(p.vel).normalize();
          hitDir.y = 0.42;
          hitDir.normalize();
          this.applyKaijuHit(
            f,
            p.damage,
            p.knockback,
            Math.max(0.85, (p.damage * p.vel.length()) / 300.0),
            hitDir,
            p.shooter,
            p.isRubble ? 'Roca Lanzada' : p.deflectCount > 0 ? 'Proyectil Desviado' : 'Especial',
            p.shieldMult,
            projectileContact
          );

          if (p.isRubble) {
            this.spawnBurst(p.pos, 0x8b95a5, 16, 12, true);
            this.spawnShockRing(p.pos, 0xf59e0b, 4.8, 0.3);
            this.damageNearbyProps(p.pos, 4.2, 80.0, hitDir);
          } else if (p.speciesId === 'pyroclast') {
            this.applyStatusEffect(f, 'burn', 2.8, p.shooter);
            this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, 'lava');
          } else if (p.speciesId === 'mecha_kong') {
            this.applyStatusEffect(f, 'shock', 0.9, p.shooter);
          } else if (p.speciesId === 'frost_yeti') {
            // A lance hit by a Yeti already chills like any of its blows; one sent back by a rival chills too.
            if (p.deflectCount > 0 || !getKaijuMoves(p.shooter.species.speciesId).frost) this.addFrost(f, p.shooter);
          } else if (p.speciesId === 'bramble_titan') {
            this.applyStatusEffect(f, 'poison', 3.0, p.shooter);
            this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, 'spores');
          } else if (p.speciesId === 'abyss_kraken') {
            this.applyStatusEffect(f, 'ink', 3.0, p.shooter);
            this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, 'ink');
          }

          if (p.shooter.isPlayer && this.selectedMutation.effectType === MutationEffectType.EXPLOSIVE_THROWS) {
            this.spawnShockRing(p.pos, 0xff6b2b, 4.8, 0.32);
            this.damageNearbyProps(p.pos, 3.6, 30.0, hitDir);
          }
          remove = true;
        }
      }

      if (!remove && this.biome) {
        for (const s of this.biome.structures) {
          if (!s.alive || s.collapseState !== 'intact' || p.pos.y >= s.height) continue;
          const hit =
            s.spec.shape === 'cylinder'
              ? Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) < s.radius + p.radius
              : Math.abs(p.pos.x - s.pos.x) < s.halfW + p.radius && Math.abs(p.pos.z - s.pos.z) < s.halfD + p.radius;
          if (hit) {
            const hitDir = _vecB.copy(p.vel).normalize();
            this.damageStructure(s, p.pos, p.isRubble ? 95.0 : 22.0, hitDir);
            if (p.isRubble) {
              this.spawnBurst(p.pos, 0x8b95a5, 16, 12, true);
              this.spawnShockRing(p.pos, 0xf59e0b, 4.8, 0.3);
            } else {
              if (p.speciesId === 'pyroclast') this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, 'lava');
              if (p.speciesId === 'bramble_titan') this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, 'spores');
              if (p.speciesId === 'abyss_kraken') this.spawnStatusZone(_vecA.set(p.pos.x, p.pos.y, p.pos.z), p.shooter, 'ink');
            }
            remove = true;
            break;
          }
        }
      }

      if (!remove) {
        for (const h of this.hazards) {
          if (!h.alive) continue;
          if (p.pos.distanceTo(_vecA.set(h.pos.x, h.pos.y + 1.1, h.pos.z)) < 1.5) {
            this.damageNearbyProps(p.pos, 2.2, 25.0);
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        if (p.life > 0) this.spawnProjectileImpact(p);
        this.scene.remove(p.mesh);
        p.mesh.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            const mat = child.material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat.dispose();
          }
        });
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateStatusZones(dt: number): void {
    for (let i = this.statusZones.length - 1; i >= 0; i--) {
      const z = this.statusZones[i];
      z.life += dt;
      if (z.life >= z.maxLife) {
        this.statusZones.splice(i, 1);
        continue;
      }

      z.puddle.color.r = z.life / z.maxLife;
      z.puddle.color.b = 1 - Math.pow(1 - Math.min(1, z.life / 0.35), 3);

      z.damageTickTimer -= dt;
      if (z.damageTickTimer <= 0) {
        z.damageTickTimer = 0.5;
        const angle = Math.random() * Math.PI * 2;
        const reach = Math.random() * z.radius * 0.7;
        const trail = PROJECTILE_TRAILS[z.kind === 'lava' ? 'pyroclast' : z.kind === 'ink' ? 'abyss_kraken' : 'bramble_titan'];
        _fxPoint.set(z.pos.x + Math.cos(angle) * reach, z.pos.y + 0.3, z.pos.z + Math.sin(angle) * reach);
        for (let n = 0; n < 3; n++) this.spawnTrailPuff(_fxPoint, _fxColor.setHex(trail.color), trail, 1.6);
        if (z.kind === 'lava' && Math.abs(z.owner.pos.y - z.pos.y) < 1 && Math.hypot(z.owner.pos.x - z.pos.x, z.owner.pos.z - z.pos.z) <= z.radius) {
          this.addHeat(z.owner, HEAT_ON_LAVA);
        }
        for (const f of this.getLivingFighters()) {
          if (!this.isHostile(z.owner, f) || f.pos.y > z.pos.y + 2.2 || f.pos.y < z.pos.y - 1) continue;
          if (Math.hypot(f.pos.x - z.pos.x, f.pos.z - z.pos.z) <= z.radius) {
            if (z.kind !== 'ink') {
              this.applyStatusEffect(f, z.kind === 'lava' ? 'burn' : 'poison', z.kind === 'lava' ? 1.8 : 2.0);
            } else if (f.activeStatus !== 'ink' || f.statusTimer < 0.5) {
              // Renewed only when it is about to end, so the blindness does not flash twice a second.
              this.applyStatusEffect(f, 'ink', 1.4, z.owner);
            }
          }
        }
      }
    }
  }

  private updateStructuresCollapse(dt: number, realDelta: number): void {
    if (!this.biome) return;
    for (const s of this.biome.structures) {
      if (s.collapseState === 'intact') {
        if (s.shakeTimer > 0) {
          s.shakeTimer = Math.max(0, s.shakeTimer - realDelta);
          s.group.position.set(s.pos.x + (Math.random() - 0.5) * 0.34, 0, s.pos.z + (Math.random() - 0.5) * 0.34);
        } else {
          s.group.position.set(s.pos.x, 0, s.pos.z);
        }
      } else if (s.collapseState === 'falling') {
        // Accelerating hinged topple along fallAxis toward hit direction
        s.fallSpeed += dt * 4.4;
        s.fallAngle += s.fallSpeed * dt;
        const clamped = Math.min(Math.PI * 0.48, s.fallAngle);
        s.pivotGroup.quaternion.setFromAxisAngle(s.fallAxis, clamped);

        // Emit dust along collapse mid-point
        if (!s.fallDustDone && clamped > Math.PI * 0.24) {
          s.fallDustDone = true;
          const impactX = s.pos.x + s.fallDir.x * (s.height * 0.55);
          const impactZ = s.pos.z + s.fallDir.z * (s.height * 0.55);
          const impactPos = _vecA.set(impactX, 0.8, impactZ);
          this.spawnBurst(impactPos, 0x9aa4b2, 16, 10, true);
          this.spawnSmokePlume(impactPos, 0xb8c0cc, 10, 2.2, 7.2, 2.5, 1.9);
          this.spawnShockRing(impactPos, 0xcbd5e1, 6.4, 0.38);
          this.spawnGroundDecal(impactX, impactZ, 'crack', 7.2);
          this.spawnBouncingDebris(impactPos, 0x64748b, 7);
          this.pushWaterRipple(impactX, impactZ, 1.9);
          this.screenShake = Math.max(this.screenShake, 0.65);

          // Knock back fighters caught under the falling tower
          for (const f of this.getLivingFighters()) {
            const d = Math.hypot(f.pos.x - impactX, f.pos.z - impactZ);
            if (d < 4.5 && f.pos.y < 3.0) {
              const push = _vecC.set(s.fallDir.x, 0.55, s.fallDir.z).normalize();
              this.applyKaijuHit(f, 8.0, 12.0, 0.75, push, null, 'Escombros', 1.0);
            }
          }
        }

        if (clamped >= Math.PI * 0.48) {
          s.collapseState = 'rubble';
          s.pivotGroup.visible = false;
          s.rubbleGroup.visible = true;
          this.refreshDynamicReflections();
        }
      }
    }
  }

  private spawnPowerUp(): void {
    const kinds: PowerUpType[] = ['heal', 'fury', 'shield', 'orbital_laser', 'reflect_shield'];
    const kind = kinds[Math.floor(this.simRandom() * kinds.length)];
    const color =
      kind === 'heal'
        ? 0x22c55e
        : kind === 'fury'
          ? 0xf59e0b
          : kind === 'orbital_laser'
            ? 0xf43f5e
            : kind === 'reflect_shield'
              ? 0xe879f9
              : 0x38bdf8;
    const spot = new THREE.Vector3();
    let support: PlatformState | null = null;
    for (let tries = 0; tries < 8; tries++) {
      spot.set((this.simRandom() - 0.5) * 34, BLAST_HALF_H, (this.simRandom() - 0.5) * 34);
      support = findPlatformSupport(this.biome?.platforms ?? [], spot);
      if (!support || !canMove(support)) break;
    }
    const { x, z } = spot;
    const y = (support?.y ?? 0) + 1.55;
    const group = new THREE.Group();
    const core = new THREE.Mesh(
      kind === 'orbital_laser' || kind === 'reflect_shield'
        ? new THREE.TorusKnotGeometry(0.55, 0.16, 28, 6)
        : new THREE.OctahedronGeometry(0.82, 0),
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 1.65,
        roughness: 0.16,
        metalness: 0.4,
      })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.08, 8, 24),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 })
    );
    ring.rotation.x = Math.PI / 2;
    group.add(core, ring);
    group.position.set(x, y, z);
    this.scene.add(group);
    this.powerUps.push({ group, pos: new THREE.Vector3(x, y, z), kind, life: 16.0 });
    this.spawnShockRing(_vecA.set(x, 0.12, z), color, 3.8, 0.32);
  }

  private spawnOrbitalLaser(caster: FighterEntity, target: FighterEntity): void {
    const group = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 5.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    const beamMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 3.2, 48, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })
    );
    beamMesh.position.y = 24;
    group.add(ring, beamMesh);
    group.position.set(target.pos.x, 0, target.pos.z);
    this.scene.add(group);
    this.orbitalBeams.push({
      group,
      beamMesh,
      target,
      caster,
      x: target.pos.x,
      z: target.pos.z,
      timer: 0,
      fired: false,
    });
    this.postBanner('¡RELIQUIA: RAYO ORBITAL!', '#fb7185');
  }

  private updatePowerUps(dt: number): void {
    if (!this.matchRules.itemsEnabled || this.phase !== 'playing') return;
    this.powerUpSpawnTimer -= dt;
    if (this.powerUpSpawnTimer <= 0 && this.powerUps.length < 2) {
      this.powerUpSpawnTimer = 11.0 + this.simRandom() * 4.5;
      this.spawnPowerUp();
    }

    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      pu.life -= dt;
      pu.group.rotation.y += dt * 2.4;
      pu.group.position.y = pu.pos.y + Math.sin(this.elapsedClock * 3.8 + i) * 0.25;

      let consumed = pu.life <= 0;
      if (!consumed) {
        for (const f of this.getLivingFighters()) {
          if (Math.hypot(f.pos.x - pu.pos.x, f.pos.z - pu.pos.z) <= 2.3 && Math.abs(f.pos.y - pu.pos.y) <= 3.0) {
            consumed = true;
            this.sound.playPickup();
            if (pu.kind === 'heal') {
              f.damagePercent = Math.max(0, f.damagePercent - 30);
              f.activeStatus = null;
              this.spawnFloatingDamage(f.pos, '-30% CURA', '#4ade80');
              this.spawnShockRing(f.pos, 0x22c55e, 4.2, 0.32);
            } else if (pu.kind === 'fury') {
              this.addFury(f, 45);
              this.spawnFloatingDamage(f.pos, '+45% FURIA', '#fbbf24');
              this.spawnShockRing(f.pos, 0xf59e0b, 4.2, 0.32);
            } else if (pu.kind === 'orbital_laser') {
              const other = this.findNearestEnemy(f);
              this.spawnOrbitalLaser(f, other);
              this.spawnFloatingDamage(f.pos, 'RAYO ORBITAL', '#fb7185');
            } else if (pu.kind === 'reflect_shield') {
              f.reflectShieldTimer = 6.5;
              f.shieldHealth = f.maxShieldHealth;
              this.spawnFloatingDamage(f.pos, 'REFLECTOR 6.5s', '#e879f9');
              this.spawnShockRing(f.pos, 0xe879f9, 5.0, 0.35);
              this.postBanner('¡RELIQUIA: ESCUDO REFLECTOR!', '#e879f9');
            } else {
              f.shieldHealth = f.maxShieldHealth;
              f.shieldBuffTimer = 3.8;
              this.spawnFloatingDamage(f.pos, 'SOBRE-ESCUDO', '#38bdf8');
              this.spawnShockRing(f.pos, 0x38bdf8, 4.2, 0.32);
            }
            break;
          }
        }
      }

      if (consumed) {
        this.scene.remove(pu.group);
        pu.group.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.geometry.dispose();
            const m = c.material;
            if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
            else m.dispose();
          }
        });
        this.powerUps.splice(i, 1);
      }
    }
  }

  private rebuildArenaWeather(arenaId: ArenaId): void {
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
      this.weatherVel = null;
    }

    const mode: 'ash' | 'spray' | 'snow' | 'pollen' | 'embers' | 'rain' =
      arenaId === 'beach' ? 'spray' :
      arenaId === 'mountains' ? 'snow' :
      arenaId === 'farm' ? 'pollen' :
      arenaId === 'volcano' ? 'embers' :
      arenaId === 'harbor' ? 'rain' : 'ash';
    this.weatherMode = mode;

    const baseCount =
      mode === 'rain' ? 320 :
      mode === 'snow' ? 280 :
      mode === 'embers' ? 240 :
      mode === 'pollen' ? 180 : 190;
    const count = this.isSoftwareGl ? Math.round(baseCount * 0.55) : baseCount;

    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const half = this.weatherSpread * 0.5;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      positions[idx] = (Math.random() - 0.5) * this.weatherSpread;
      positions[idx + 1] = Math.random() * this.weatherHeight;
      positions[idx + 2] = (Math.random() - 0.5) * this.weatherSpread;

      if (mode === 'rain') {
        velocities[idx] = -4.2;
        velocities[idx + 1] = -24.0 - Math.random() * 6.0;
        velocities[idx + 2] = 2.6;
      } else if (mode === 'snow') {
        velocities[idx] = -1.6 + Math.random() * 3.2;
        velocities[idx + 1] = -2.8 - Math.random() * 2.2;
        velocities[idx + 2] = -1.2 + Math.random() * 2.4;
      } else if (mode === 'embers') {
        velocities[idx] = -1.4 + Math.random() * 2.8;
        velocities[idx + 1] = 2.4 + Math.random() * 3.6;
        velocities[idx + 2] = -1.4 + Math.random() * 2.8;
      } else if (mode === 'pollen') {
        velocities[idx] = -0.8 + Math.random() * 1.6;
        velocities[idx + 1] = 0.55 + Math.random() * 0.9;
        velocities[idx + 2] = -0.8 + Math.random() * 1.6;
      } else if (mode === 'spray') {
        velocities[idx] = 3.2 + Math.random() * 2.0;
        velocities[idx + 1] = -0.4 + Math.random() * 0.8;
        velocities[idx + 2] = 1.6 + Math.random() * 1.4;
      } else {
        // City ash & haze motes
        velocities[idx] = 1.8 + Math.random() * 1.6;
        velocities[idx + 1] = -1.1 - Math.random() * 1.0;
        velocities[idx + 2] = -0.6 + Math.random() * 1.2;
      }
      // Keep spawn bounds neatly initialized
      if (Math.abs(positions[idx]) > half) positions[idx] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const color =
      mode === 'embers' ? 0xff6b2b :
      mode === 'pollen' ? 0xfde68a :
      mode === 'rain' ? 0x93c5fd :
      mode === 'snow' ? 0xf8fafc :
      mode === 'spray' ? 0xe0f2fe : 0xcbd5e1;
    const mat = new THREE.PointsMaterial({
      color,
      map: this.glowTex,
      size: mode === 'snow' ? 0.62 : mode === 'embers' ? 0.58 : mode === 'rain' ? 0.44 : 0.48,
      transparent: true,
      opacity: mode === 'rain' ? 0.58 : mode === 'embers' ? 0.82 : mode === 'pollen' ? 0.72 : 0.52,
      depthWrite: false,
      blending: mode === 'embers' || mode === 'pollen' ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.weatherPoints = points;
    this.weatherVel = velocities;
    this.scene.add(points);
  }

  private updateArenaWeather(dt: number): void {
    if (!this.weatherPoints || !this.weatherVel) return;
    const posAttr = this.weatherPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const vel = this.weatherVel;
    const half = this.weatherSpread * 0.5;
    const t = this.elapsedClock;
    const mode = this.weatherMode;

    for (let i = 0; i < arr.length; i += 3) {
      const sway = mode === 'snow' || mode === 'pollen' || mode === 'embers' ? Math.sin(t * 1.6 + i * 0.13) * 0.85 : 0;
      arr[i] += (vel[i] + sway) * dt;
      arr[i + 1] += vel[i + 1] * dt;
      arr[i + 2] += vel[i + 2] * dt;

      if (arr[i] > half) arr[i] -= this.weatherSpread;
      else if (arr[i] < -half) arr[i] += this.weatherSpread;
      if (arr[i + 2] > half) arr[i + 2] -= this.weatherSpread;
      else if (arr[i + 2] < -half) arr[i + 2] += this.weatherSpread;

      if (arr[i + 1] < 0) arr[i + 1] += this.weatherHeight;
      else if (arr[i + 1] > this.weatherHeight) arr[i + 1] -= this.weatherHeight;
    }
    posAttr.needsUpdate = true;

    // Subtle atmospheric pulse for volcano embers & harbor distant lightning
    if (mode === 'pollen') {
      (this.weatherPoints.material as THREE.PointsMaterial).opacity = 0.56 + Math.sin(t * 2.8) * 0.18;
    } else if (mode === 'rain' && this.phase === 'playing' && Math.random() < dt * 0.12) {
      this.hemiLight.intensity = this.baseHemiIntensity + 1.25;
    }
  }

  private startArenaEvent(): void {
    const kind = EVENT_BY_ARENA[this.selectedArenaId];
    const { label, duration, targets: count = 0, spread = 0, banner, color } = ARENA_EVENTS[kind];
    this.sound.playEventWarning();
    const targets = Array.from({ length: count }, () => ({
      x: (this.simRandom() - 0.5) * spread,
      z: (this.simRandom() - 0.5) * spread,
    }));
    const startX = kind === 'tornado' ? (this.simRandom() < 0.5 ? -1 : 1) * 18 : 0;
    const visual = createEventVisual(kind, targets, this.effectModels);
    this.activeEvent = {
      kind,
      label,
      timer: 0,
      duration,
      triggered: false,
      visual,
      targets,
      waveZ: -31,
      tornadoPos: new THREE.Vector3(startX, 0, -10),
      tornadoDir: new THREE.Vector3(-Math.sign(startX) * 6.5, 0, 3.8),
    };
    if (kind === 'wave') visual.root.position.z = this.activeEvent.waveZ;
    if (kind === 'tornado') visual.root.position.copy(this.activeEvent.tornadoPos);
    visual.update(0);
    this.scene.add(visual.root);
    this.postBanner(banner, color);
  }

  private movePlatforms(): void {
    if (!this.biome) return;
    const { platforms } = this.biome;
    const train = platforms.find((p) => p.spec.pass);
    const wasRunning = train !== undefined && train.dz > 0;
    stepPlatforms(platforms, this.platformTime, this.matchRules.eventsEnabled);
    if (!train || train.dz <= 0) return;
    if (!wasRunning) this.sound.playTrainHorn();
    for (const f of this.getLivingFighters()) {
      if (f.wallSlamCooldown > 0 || findPlatformWall([train], f.pos) === null) continue;
      f.wallSlamCooldown = 0.65;
      // Off the track and towards the arena, unless it was clearly on the outer side.
      const offset = f.pos.x - train.x;
      const side = Math.abs(offset) > 1.5 ? Math.sign(offset) : -Math.sign(train.x);
      this.screenShake = Math.max(this.screenShake, 0.7);
      this.applyKaijuHit(f, 18.0, 20.0, 1.1, _vecC.set(side * 0.8, 0.55, 0.75).normalize(), null, 'Tren', 1.3);
    }
  }

  private updateArenaEvents(dt: number): void {
    if (!this.matchRules.eventsEnabled || this.phase !== 'playing') return;
    if (!this.activeEvent) {
      this.eventCooldownTimer -= dt;
      if (this.eventCooldownTimer <= 0) {
        this.eventCooldownTimer = 15.0 + this.simRandom() * 5.0;
        this.startArenaEvent();
      }
      return;
    }

    const ev = this.activeEvent;
    ev.timer += dt;
    ev.visual.update(ev.timer);

    if (ev.kind === 'airstrike') {
      if (ev.timer >= EVENT_STRIKES.airstrike.at && !ev.triggered) {
        ev.triggered = true;
        this.sound.playExplosion();
        this.screenShake = Math.max(this.screenShake, 0.9);
        for (const t of ev.targets) {
          const p = _vecA.set(t.x, 0.8, t.z);
          this.spawnBurst(p, 0xff5a1f, 18, 14, false);
          this.spawnSmokePlume(p, 0x374151, 6, 1.8, 5.8, 3.0, 1.5);
          this.spawnHeatHaze(p, 7.2, 1.8, 0xff6b2b, 0.95);
          this.spawnShockRing(p, 0xef4444, 6.2, 0.42);
          this.spawnGroundDecal(t.x, t.z, 'scorch', 5.6);
          this.spawnBouncingDebris(p, 0x4b5563, 5);
          this.pushWaterRipple(t.x, t.z, 1.45);
          this.damageNearbyProps(p, 6.2, 82.0);
          for (const f of this.getLivingFighters()) {
            if (Math.hypot(f.pos.x - t.x, f.pos.z - t.z) <= EVENT_STRIKES.airstrike.radius && f.pos.y < 5.0) {
              const dir = _vecC.set(f.pos.x - t.x, 0.65, f.pos.z - t.z).normalize();
              this.applyKaijuHit(f, 16.0, 18.0, 1.1, dir, null, 'Bombardeo', 1.2);
            }
          }
        }
      }
    } else if (ev.kind === 'volcano_eruption') {
      if (ev.timer >= EVENT_STRIKES.volcano_eruption.at && !ev.triggered) {
        ev.triggered = true;
        this.sound.playExplosion();
        this.screenShake = Math.max(this.screenShake, 0.92);
        for (const t of ev.targets) {
          const p = _vecA.set(t.x, 0.8, t.z);
          this.spawnBurst(p, 0xff5a1f, 20, 15, false);
          this.spawnSmokePlume(p, 0x3b1f1b, 7, 1.9, 6.2, 3.6, 1.7);
          this.spawnHeatHaze(p, 7.8, 2.2, 0xff6b2b, 1.05);
          this.spawnShockRing(p, 0xfb923c, 6.0, 0.45);
          this.spawnGroundDecal(t.x, t.z, 'scorch', 6.0);
          this.spawnBouncingDebris(p, 0x2b1d1b, 6);
          this.pushWaterRipple(t.x, t.z, 1.65);
          this.damageNearbyProps(p, 5.8, 76.0);
          for (const f of this.getLivingFighters()) {
            if (Math.hypot(f.pos.x - t.x, f.pos.z - t.z) <= EVENT_STRIKES.volcano_eruption.radius && f.pos.y < 5.2) {
              const dir = _vecC.set(f.pos.x - t.x, 0.72, f.pos.z - t.z).normalize();
              this.applyKaijuHit(f, 15.0, 19.0, 1.15, dir, null, 'Erupción', 1.15);
              this.applyStatusEffect(f, 'burn', 2.8);
            }
          }
        }
      }
    } else if (ev.kind === 'harbor_storm') {
      if (ev.timer >= EVENT_STRIKES.harbor_storm.at && !ev.triggered) {
        ev.triggered = true;
        this.sound.playClash();
        this.screenShake = Math.max(this.screenShake, 0.82);
        this.hemiLight.intensity = this.baseHemiIntensity + 2.1;
        for (const t of ev.targets) {
          const p = _vecA.set(t.x, 0.9, t.z);
          this.spawnBurst(p, 0x38bdf8, 18, 15, false);
          this.spawnShockRing(p, 0x38bdf8, 6.4, 0.4);
          this.spawnGroundDecal(t.x, t.z, 'crack', 5.4);
          this.spawnBouncingDebris(p, 0x475569, 4);
          this.pushWaterRipple(t.x, t.z, 1.55);
          this.damageNearbyProps(p, 5.6, 58.0);
          for (const f of this.getLivingFighters()) {
            if (Math.hypot(f.pos.x - t.x, f.pos.z - t.z) <= EVENT_STRIKES.harbor_storm.radius && f.pos.y < 6.0) {
              const dir = _vecC.set(f.pos.x - t.x, 0.58, f.pos.z - t.z).normalize();
              this.applyKaijuHit(f, 13.0, 17.0, 1.1, dir, null, 'Descarga', 1.35);
              this.applyStatusEffect(f, 'shock', 1.8);
            }
          }
        }
      }
    } else if (ev.kind === 'wave') {
      ev.waveZ += 12.2 * dt;
      ev.visual.root.position.z = ev.waveZ;
      if (Math.random() < dt * 16) {
        this.spawnSmokePlume(_vecA.set((Math.random() - 0.5) * 60, 4.4, ev.waveZ + 1.5), 0xeaf6fb, 1, 0.9, 3.2, 1.2, 0.7);
      }
      if (Math.random() < dt * 4.5) {
        this.pushWaterRipple((Math.random() - 0.5) * 32, ev.waveZ, 1.55);
      }
      if (this.biome) {
        for (const s of this.biome.structures) {
          if (s.collapseState === 'intact' && Math.abs(s.pos.z - ev.waveZ) <= 2.8) {
            this.damageStructure(s, s.pos, 32.0 * dt, _vecC.set(0, 0, 1));
          }
        }
      }
      for (const f of this.getLivingFighters()) {
        if (Math.abs(f.pos.z - ev.waveZ) <= 3.0 && f.pos.y <= 3.6 && f.wallSlamCooldown <= 0) {
          f.wallSlamCooldown = 0.65;
          const dir = _vecC.set(0, 0.35, 1).normalize();
          this.applyKaijuHit(f, 12.0, 19.0, 1.0, dir, null, 'Ola Gigante', 1.0);
        }
      }
    } else if (ev.kind === 'earthquake') {
      this.screenShake = Math.max(this.screenShake, 0.36);
      if (ev.timer >= EVENT_STRIKES.earthquake.at && !ev.triggered) {
        ev.triggered = true;
        this.sound.playBuildingCollapse();
        this.screenShake = 1.0;
        this.pushWaterRipple(0, 0, 2.1);
        // Snow shaken off the whole floor.
        for (let i = 0; i < 14; i++) {
          this.spawnSmokePlume(_vecA.set((Math.random() - 0.5) * 50, 0.6, (Math.random() - 0.5) * 50), 0xf1f6fb, 2, 1.8, 6.4, 3.4, 1.7);
        }
        this.spawnBouncingDebris(new THREE.Vector3(0, 1.8, 0), 0x78716c, 8);
        for (const f of this.getLivingFighters()) {
          if (f.isOnFloor) {
            this.applyKaijuHit(f, 14.0, 17.5, 0.9, _vecC.set(0, 1, 0), null, 'Terremoto', 1.0);
          }
        }
        if (this.biome) {
          for (const s of this.biome.structures) {
            if (s.collapseState === 'intact') {
              this.damageStructure(s, s.pos, 46.0);
            }
          }
        }
      }
    } else if (ev.kind === 'tornado') {
      ev.tornadoPos.addScaledVector(ev.tornadoDir, dt);
      if (Math.abs(ev.tornadoPos.x) > 22) ev.tornadoDir.x *= -1;
      if (Math.abs(ev.tornadoPos.z) > 22) ev.tornadoDir.z *= -1;
      ev.visual.root.position.copy(ev.tornadoPos);
      if (this.biome) {
        for (const s of this.biome.structures) {
          if (s.collapseState === 'intact' && Math.hypot(s.pos.x - ev.tornadoPos.x, s.pos.z - ev.tornadoPos.z) < 6.4) {
            this.damageStructure(s, s.pos, 44.0 * dt, ev.tornadoDir);
          }
        }
      }
      for (const f of this.getLivingFighters()) {
        const d = Math.hypot(f.pos.x - ev.tornadoPos.x, f.pos.z - ev.tornadoPos.z);
        if (d < TORNADO_REACH) {
          f.vel.y = Math.max(f.vel.y, 10.5);
          f.vel.x += (ev.tornadoPos.x - f.pos.x) * dt * 5.2;
          f.vel.z += (ev.tornadoPos.z - f.pos.z) * dt * 5.2;
          f.isOnFloor = false;
        }
      }
    }

    if (ev.timer >= ev.duration) {
      this.clearArenaEvent();
    }
  }

  private applyAdaptiveRendererSettings(): void {
    if (!this.renderer) return;
    const deviceRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const settings = getAdaptiveVisualSettings(this.adaptiveQualityLevel, this.isSoftwareGl, deviceRatio);
    this.renderer.setPixelRatio(settings.pixelRatio);
    // Phones share this level but not its power.
    if (!settings.glow || window.matchMedia('(pointer: coarse)').matches) {
      this.glow?.dispose();
      this.glow = null;
    } else this.glow ??= new Glow(this.renderer);
    this.renderer.shadowMap.enabled = settings.shadowsEnabled;
    this.renderer.shadowMap.type = settings.shadowMapType === 'pcf-soft' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    this.secondaryMotionQualityScale = settings.secondaryMotionScale;
    if (this.sunLight) {
      this.sunLight.castShadow = settings.shadowsEnabled;
      if (settings.shadowMapSize > 0) {
        this.sunLight.shadow.mapSize.set(settings.shadowMapSize, settings.shadowMapSize);
        this.sunLight.shadow.needsUpdate = true;
      }
    }
    if (this.rimLight) this.rimLight.intensity = 0.95 * settings.rimLightScale;
    const fighters = [this.player, this.enemy, ...this.extraFighters].filter((fighter): fighter is FighterEntity => Boolean(fighter));
    for (const fighter of fighters) {
      fighter.rig.reflectiveMaterials.forEach((material, index) => {
        material.envMapIntensity = (fighter.rig.baseReflectiveEnvIntensities[index] ?? material.envMapIntensity) * settings.reflectionScale;
      });
    }
  }

  private updateAdaptiveQuality(realDelta: number): void {
    const frameMs = realDelta * 1000;
    this.frameTimeAverage = THREE.MathUtils.lerp(this.frameTimeAverage, frameMs, 0.08);
    this.adaptiveQualityLabelTimer = Math.max(0, this.adaptiveQualityLabelTimer - realDelta);

    // Below about 45 FPS the player already feels it.
    if (this.frameTimeAverage > 22) {
      this.slowFrameDuration += realDelta;
      this.stableFrameDuration = 0;
    } else if (this.frameTimeAverage < 19) {
      this.stableFrameDuration += realDelta;
      this.slowFrameDuration = Math.max(0, this.slowFrameDuration - realDelta * 0.5);
    } else {
      this.slowFrameDuration = Math.max(0, this.slowFrameDuration - realDelta * 0.25);
      this.stableFrameDuration = 0;
    }

    // Hysteresis prevents quality from oscillating during short bursts.
    if (this.slowFrameDuration >= 2.5 && this.adaptiveQualityLevel > 0) {
      this.adaptiveQualityLevel = (this.adaptiveQualityLevel - 1) as 0 | 1 | 2;
      // Wait longer after each drop so the level does not bounce up and down.
      this.qualityRestoreDelay = Math.min(64, this.qualityRestoreDelay * 2);
      this.slowFrameDuration = 0;
      this.stableFrameDuration = 0;
      this.adaptiveQualityLabelTimer = 3;
      this.applyAdaptiveRendererSettings();
      console.warn(`[Kaiju Brawler] Calidad adaptativa reducida a nivel ${this.adaptiveQualityLevel}. Frame medio: ${this.frameTimeAverage.toFixed(1)} ms. Efectos: partículas=${this.particles.length}, humo=${this.smokeSprites.length}, proyectiles=${this.projectiles.length}, escombros=${this.debrisChunks.length}.`);
      this.pruneVisualEffectsToBudget();
    } else if (this.stableFrameDuration >= this.qualityRestoreDelay && this.adaptiveQualityLevel < 2) {
      this.adaptiveQualityLevel = (this.adaptiveQualityLevel + 1) as 0 | 1 | 2;
      this.stableFrameDuration = 0;
      this.adaptiveQualityLabelTimer = 3;
      this.applyAdaptiveRendererSettings();
      console.info(`[Kaiju Brawler] Calidad adaptativa restaurada a nivel ${this.adaptiveQualityLevel}.`);
    }
  }

  private trimOldest<T>(items: T[], maxCount: number, cleanup: (item: T) => void): void {
    while (items.length > maxCount) {
      const oldest = items.shift();
      if (oldest !== undefined) cleanup(oldest);
    }
  }

  private syncInstancedEffects(): void {
    effectTime.value = this.elapsedClock;
    const effects = this.getInstancedEffects();
    for (const effect of effects) effect.begin();
    for (const z of this.statusZones) {
      const { mesh } = this.puddleInstances[z.kind];
      const reach = mesh.geometry.getAttribute('puddleReach') as THREE.InstancedBufferAttribute;
      if (mesh.count < reach.count) reach.setXYZW(mesh.count, z.reach.x, z.reach.y, z.reach.z, z.reach.w);
      reach.needsUpdate = true;
      this.puddleInstances[z.kind].push(z.puddle);
    }
    for (const c of this.debrisChunks) this.chunkInstances[c.variant].push(c);
    for (const p of this.particles) {
      if (p.kind === 'shard') this.shardInstances[p.variant].push(p);
      else if (p.kind === 'ice') this.iceInstances.push(p);
      else if (p.kind === 'spark') this.sparkInstances.push(p);
      else {
        p.mesh.quaternion.copy(this.camera.quaternion);
        if (p.kind === 'drop') this.dropInstances.push(p);
        else this.glowInstances.push(p, _fxColor.copy(p.color).multiplyScalar(1 - p.life / p.maxLife));
      }
    }
    for (const { halo } of this.projectiles) {
      if (halo.mesh.scale.x <= 0) continue;
      halo.mesh.quaternion.copy(this.camera.quaternion);
      this.glowInstances.push(halo);
    }
    for (const effect of effects) effect.commit();
  }

  private pruneVisualEffectsToBudget(): void {
    const scale = this.adaptiveQualityLevel === 0 ? 0.45 : this.adaptiveQualityLevel === 1 ? 0.7 : 1;
    const trim = <T,>(items: T[], base: number, cleanup: (item: T) => void) =>
      this.trimOldest(items, Math.max(4, Math.floor(base * scale)), cleanup);

    trim(this.particles, 220, () => {});
    trim(this.shockRings, 32, (r) => {
      this.scene.remove(r.mesh);
      (r.mesh.material as THREE.Material).dispose();
    });
    trim(this.smokeSprites, 64, (smoke) => {
      this.scene.remove(smoke.sprite);
      smoke.sprite.material.dispose();
    });
    trim(this.heatHazeMeshes, 24, (haze) => {
      this.scene.remove(haze.mesh);
      haze.mat.dispose();
    });
    trim(this.afterimages, 24, (ghost) => {
      this.scene.remove(ghost.mesh);
      (ghost.mesh.material as THREE.Material).dispose();
    });
    trim(this.debrisChunks, 80, () => {});
    trim(this.trailArcs, 36, (arc) => {
      this.scene.remove(arc.mesh);
      arc.mesh.geometry.dispose();
      (arc.mesh.material as THREE.Material).dispose();
    });
    // These two do damage: how many there are must not depend on the graphics quality.
    this.trimOldest(this.projectiles, 72, (projectile) => {
      this.scene.remove(projectile.mesh);
      projectile.mesh.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          const material = child.material;
          if (Array.isArray(material)) material.forEach((item) => item.dispose());
          else material.dispose();
        }
      });
    });
    this.trimOldest(this.statusZones, 36, () => {});
  }

  private updateEffects(dt: number, realDelta: number): void {
    this.updateStructuresCollapse(dt, realDelta);
    this.updateStatusZones(dt);
    this.updateRootWaves(dt);
    this.updatePowerUps(dt);
    this.updateArenaEvents(dt);
    this.updateArenaWeather(realDelta);
    this.visualBudgetTimer -= realDelta;
    if (this.visualBudgetTimer <= 0) {
      this.visualBudgetTimer = 0.35;
      this.pruneVisualEffectsToBudget();
    }

    for (let i = this.floatingDamages.length - 1; i >= 0; i--) {
      const fd = this.floatingDamages[i];
      fd.life += realDelta;
      fd.worldPos.y += realDelta * 2.1;
      if (fd.life >= fd.maxLife) this.floatingDamages.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= GRAVITY * p.gravityScale * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      const t = p.life / p.maxLife;
      if (p.kind === 'shard' || p.kind === 'ice') {
        // Whole pieces that roll on the floor and only shrink away at the very end.
        if (this.bounceDebris(p.mesh.position, p.vel, dt, p.scaleStart * 0.2)) p.rotVel.multiplyScalar(0.6);
        p.mesh.scale.setScalar(p.scaleStart * Math.min(1, (1 - t) * 5));
      } else {
        p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.scaleStart, p.scaleEnd, t));
      }
    }

    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.life += realDelta;
      if (r.life >= r.maxLife) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.shockRings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(0.5, r.maxScale, 1 - Math.pow(1 - t, 3)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }

    for (let i = this.trailArcs.length - 1; i >= 0; i--) {
      const tr = this.trailArcs[i];
      tr.life += realDelta;
      if (tr.life >= tr.maxLife) {
        this.scene.remove(tr.mesh);
        tr.mesh.geometry.dispose();
        (tr.mesh.material as THREE.Material).dispose();
        this.trailArcs.splice(i, 1);
        continue;
      }
      const t = tr.life / tr.maxLife;
      tr.mesh.rotation.z += tr.spinSpeed * realDelta;
      if (tr.spinSpeed) tr.mesh.scale.setScalar(THREE.MathUtils.lerp(tr.maxScale * 0.65, tr.maxScale * 1.15, t));
      (tr.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
    }

    for (let i = this.smokeSprites.length - 1; i >= 0; i--) {
      const s = this.smokeSprites[i];
      s.life += realDelta;
      if (s.life >= s.maxLife) {
        this.scene.remove(s.sprite);
        (s.sprite.material as THREE.SpriteMaterial).dispose();
        this.smokeSprites.splice(i, 1);
        continue;
      }
      const t = s.life / s.maxLife;
      s.sprite.position.addScaledVector(s.vel, realDelta);
      s.vel.x *= 0.985;
      s.vel.z *= 0.985;
      const sc = THREE.MathUtils.lerp(s.scaleStart, s.scaleEnd, 1 - Math.pow(1 - t, 2));
      s.sprite.scale.setScalar(sc);
      const fade = t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8;
      (s.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, fade * s.baseOpacity);
    }

    for (let i = this.heatHazeMeshes.length - 1; i >= 0; i--) {
      const h = this.heatHazeMeshes[i];
      h.life += realDelta;
      if (h.life >= h.maxLife) {
        this.scene.remove(h.mesh);
        h.mat.dispose();
        this.heatHazeMeshes.splice(i, 1);
        continue;
      }
      h.mat.uniforms.uTime.value = this.elapsedClock;
      const t = h.life / h.maxLife;
      const fade = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      h.mat.uniforms.uIntensity.value = h.baseIntensity * Math.max(0, fade);
      h.mesh.quaternion.copy(this.camera.quaternion);
    }

    // Fade ghost afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life += realDelta;
      if (a.life >= a.maxLife) {
        this.scene.remove(a.mesh);
        (a.mesh.material as THREE.Material).dispose();
        this.afterimages.splice(i, 1);
        continue;
      }
      const t = a.life / a.maxLife;
      (a.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.42;
      a.mesh.scale.multiplyScalar(1 + realDelta * 0.42);
    }

    // Simulate bouncing persistent debris chunks
    for (const c of this.debrisChunks) {
      if (c.settled) continue;
      c.vel.y -= GRAVITY * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.rotVel.x * dt;
      c.mesh.rotation.y += c.rotVel.y * dt;
      c.mesh.rotation.z += c.rotVel.z * dt;
      if (this.bounceDebris(c.mesh.position, c.vel, dt, c.mesh.scale.y * 0.24)) {
        c.rotVel.multiplyScalar(0.68);
        if (Math.abs(c.vel.y) < 1.25 && Math.hypot(c.vel.x, c.vel.z) < 0.85) {
          c.settled = true;
          c.vel.set(0, 0, 0);
        }
      } else if (c.mesh.position.y < -16) {
        c.settled = true;
      }
    }
    this.syncInstancedEffects();
    this.drawFuryBeams();

    // Update orbital laser relic beams
    for (let i = this.orbitalBeams.length - 1; i >= 0; i--) {
      const b = this.orbitalBeams[i];
      b.timer += dt;
      if (!b.fired) {
        b.x = THREE.MathUtils.lerp(b.x, b.target.pos.x, Math.min(1, dt * 2.2));
        b.z = THREE.MathUtils.lerp(b.z, b.target.pos.z, Math.min(1, dt * 2.2));
        b.group.position.set(b.x, 0, b.z);
        if (b.timer >= 1.15) {
          b.fired = true;
          this.sound.playOrbitalBeam();
          this.screenShake = Math.max(this.screenShake, 0.95);
          this.triggerImpactFlash('#fb7185');
          const p = _vecA.set(b.x, 0.8, b.z);
          this.spawnShockRing(p, 0xf43f5e, 9.2, 0.48);
          this.spawnSmokePlume(p, 0x374151, 9, 2.0, 6.6, 3.6, 1.6);
          this.spawnHeatHaze(p, 8.8, 2.0, 0xf43f5e, 1.05);
          this.spawnGroundDecal(b.x, b.z, 'scorch', 6.4);
          this.spawnBouncingDebris(p, 0x3b2f2f, 6);
          this.damageNearbyProps(p, 6.0, 95.0);
          for (const f of this.getLivingFighters()) {
            if (f === b.caster) continue;
            if (Math.hypot(f.pos.x - b.x, f.pos.z - b.z) <= 5.6) {
              const dir = _vecC.set(f.pos.x - b.x, 0.72, f.pos.z - b.z).normalize();
              this.applyKaijuHit(f, 24.0, 22.0, 1.38, dir, b.caster, 'Rayo Orbital', 2.0);
              this.applyStatusEffect(f, 'burn', 2.6);
            }
          }
        }
      }
      const mat = b.beamMesh.material as THREE.MeshBasicMaterial;
      if (b.fired) {
        const fade = Math.max(0, 1 - (b.timer - 1.15) / 0.55);
        mat.opacity = fade * 0.88;
        b.beamMesh.scale.set(0.6 + fade * 0.65, 1, 0.6 + fade * 0.65);
      } else {
        mat.opacity = 0.08 + Math.sin(b.timer * 18) * 0.05;
      }
      if (b.timer >= 1.72) {
        this.scene.remove(b.group);
        b.group.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.geometry.dispose();
            const m = c.material;
            if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
            else m.dispose();
          }
        });
        this.orbitalBeams.splice(i, 1);
      }
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDelta;
      if (this.bannerTimer <= 0) {
        this.eventBanner = null;
        this.emitSnapshot();
      }
    }
  }

  private computeProjectedOverlays(): {
    floatingDamages: FloatingDamageItem[];
    offscreenIndicators: OffscreenIndicator[];
  } {
    const floatingDamages: FloatingDamageItem[] = [];
    for (const fd of this.floatingDamages) {
      _projVec.copy(fd.worldPos).project(this.camera);
      if (_projVec.z > 1) continue;
      const sx = (_projVec.x * 0.5 + 0.5) * 100;
      const sy = (-_projVec.y * 0.5 + 0.5) * 100;
      const t = fd.life / fd.maxLife;
      floatingDamages.push({
        id: fd.id,
        text: fd.text,
        color: fd.color,
        screenX: THREE.MathUtils.clamp(sx, 4, 96),
        screenY: THREE.MathUtils.clamp(sy, 6, 90),
        opacity: Math.max(0, 1 - t * t),
        scale: t < 0.16 ? 0.7 + (t / 0.16) * 0.45 : 1.0,
      });
    }

    const offscreenIndicators: OffscreenIndicator[] = [];
    if (this.phase === 'playing') {
      const fighters = this.getLivingFighters().map((f, idx) => ({
        f,
        label:
          this.gameMode === 'online'
            ? f === this.me ? 'TÚ' : 'RIVAL'
            : f.id === 'player'
            ? 'P1'
            : f.id === 'enemy'
              ? this.gameMode === 'local_2p'
                ? 'P2'
                : this.gameMode === 'practice'
                  ? 'DMY'
                  : 'CPU'
              : `C${idx + 1}`,
      }));
      for (const item of fighters) {
        const { f, label } = item;
        _projVec.set(f.pos.x, f.pos.y + 1.4, f.pos.z).project(this.camera);
        const off =
          _projVec.z > 1 ||
          Math.abs(_projVec.x) > 0.96 ||
          Math.abs(_projVec.y) > 0.92;
        if (!off) continue;

        let dx = _projVec.x;
        let dy = -_projVec.y;
        if (_projVec.z > 1) {
          dx = -dx;
          dy = -dy;
        }
        const angleRad = Math.atan2(dy, dx);
        const clampedX = THREE.MathUtils.clamp(dx * 46 + 50, 6, 94);
        const clampedY = THREE.MathUtils.clamp(dy * 42 + 50, 12, 86);
        const distToEdge = Math.round(
          Math.max(0, Math.max(Math.abs(f.pos.x) - ARENA_HALF_W, Math.abs(f.pos.z) - ARENA_HALF_D, 0))
        );
        offscreenIndicators.push({
          id: f.id,
          label,
          color: f.species.accentColor,
          screenX: clampedX,
          screenY: clampedY,
          angleDeg: (angleRad * 180) / Math.PI,
          distanceMeters: distToEdge,
        });
      }
    }

    return { floatingDamages, offscreenIndicators };
  }

  /** Fractions of the window, from the bottom and from the top, covered by the HUD. Only the camera may use them. */
  public setHudFraction(fraction: number, topFraction = 0): void {
    this.hudFraction = fraction;
    this.hudTopFraction = topFraction;
  }

  private frameFighters(): DynamicCameraFrame {
    return calculateDynamicCameraFrame(this.getLivingFighters().map((f) => f.pos), BLAST_HALF_W, {
      aspect: this.camera.aspect,
      hudFraction: this.hudFraction,
      // The bar of a clash of beams takes the top of the window.
      hudTopFraction: this.beamClash ? Math.max(this.hudTopFraction, 0.24) : this.hudTopFraction,
    });
  }

  private updateCamera(realDelta: number): void {
    if (this.phase === 'select') {
      if (this.lobbyScreen === 'fighters' && this.player) {
        const dist = 9.4 * this.previewZoom;
        _camTargetPos.set(
          this.player.pos.x + 1.4 * this.previewZoom,
          this.player.pos.y + 3.55 * THREE.MathUtils.lerp(0.92, 1.08, (this.previewZoom - 0.72) / 0.73),
          this.player.pos.z + dist,
        );
        _camTargetLook.set(this.player.pos.x, this.player.pos.y + 2.05, this.player.pos.z);
      } else {
        this.orbitAngle += realDelta * 0.14;
        const r = 34.0;
        _camTargetPos.set(Math.sin(this.orbitAngle) * r, 14.5, Math.cos(this.orbitAngle) * r);
        _camTargetLook.set(0, 2.5, -2.0);
      }
    } else if (this.phase === 'match_over' && !this.killCamActive && !this.koSlowMoActive) {
      const champ =
        this.getAllFighters().find((f) => f.id === this.winnerFighterId) ??
        (this.winner === 'enemy' ? this.enemy : this.player);
      this.victoryOrbitAngle += realDelta * 0.72;
      const vr = 9.8;
      _camTargetPos.set(
        champ.pos.x + Math.sin(this.victoryOrbitAngle) * vr,
        champ.pos.y + 3.25 + Math.sin(this.victoryOrbitAngle * 0.6) * 0.55,
        champ.pos.z + Math.cos(this.victoryOrbitAngle) * vr
      );
      _camTargetLook.set(champ.pos.x, champ.pos.y + 2.15, champ.pos.z);
    } else if (this.introTimer > 0) {
      const introSpan = this.gameMode === 'challenge' ? 1.85 : 2.65;
      const p = 1.0 - THREE.MathUtils.clamp(this.introTimer / introSpan, 0, 1);
      // Smooth dramatic zoom-in sweep from rival across to player, pulling back to combat framing
      if (p < 0.42) {
        const t = p / 0.42;
        const focus = this.enemy ? this.enemy.pos : _camCurrentLook;
        _camTargetPos.set(
          focus.x + THREE.MathUtils.lerp(7.5, 4.2, t),
          focus.y + THREE.MathUtils.lerp(3.2, 4.2, t),
          focus.z + THREE.MathUtils.lerp(8.5, 11.5, t)
        );
        _camTargetLook.set(focus.x, focus.y + 2.25, focus.z);
      } else if (p < 0.78) {
        const t = (p - 0.42) / 0.36;
        const focus = this.player ? this.player.pos : _camCurrentLook;
        _camTargetPos.set(
          focus.x + THREE.MathUtils.lerp(-7.2, -3.5, t),
          focus.y + THREE.MathUtils.lerp(3.1, 4.5, t),
          focus.z + THREE.MathUtils.lerp(8.2, 12.2, t)
        );
        _camTargetLook.set(focus.x, focus.y + 2.2, focus.z);
      } else {
        const t = (p - 0.78) / 0.22;
        const frame = this.frameFighters();
        _camTargetPos.set(
          THREE.MathUtils.lerp(-3.5 + this.player.pos.x, frame.x, t),
          THREE.MathUtils.lerp(4.5, frame.y, t),
          THREE.MathUtils.lerp(12.2 + this.player.pos.z, frame.z, t)
        );
        _camTargetLook.set(
          THREE.MathUtils.lerp(this.player.pos.x, frame.lookX, t),
          THREE.MathUtils.lerp(this.player.pos.y + 2.2, frame.lookY, t),
          THREE.MathUtils.lerp(this.player.pos.z, frame.lookZ, t)
        );
      }
    } else if (this.finisherSlowMoActive) {
      _camTargetPos.set(this.finisherFocusPos.x + 2.2, Math.max(4.6, this.finisherFocusPos.y + 4.8), this.finisherFocusPos.z + 10.5);
      _camTargetLook.set(this.finisherFocusPos.x, this.finisherFocusPos.y + 1.8, this.finisherFocusPos.z);
    } else if (this.clashSlowMoActive) {
      _camTargetPos.set(this.clashMidPos.x * 0.72, Math.max(5.5, this.clashMidPos.y + 6.5), this.clashMidPos.z * 0.72 + 14.5);
      _camTargetLook.copy(this.clashMidPos);
    } else if (this.ultimateActive && this.ultimateCaster) {
      const c = this.ultimateCaster;
      // Far enough to show the whole blast, from the usual side, aimed low so the HUD cards do not cover it.
      _camTargetPos.set(c.pos.x + 2.5, c.pos.y + 10.5, c.pos.z + 19.0);
      _camTargetLook.set(c.pos.x, c.pos.y, c.pos.z + 2.5);
    } else if (this.koSlowMoActive) {
      _camTargetPos.set(this.koSlowMoPos.x * 0.72, Math.max(5.5, this.koSlowMoPos.y + 7.5), this.koSlowMoPos.z * 0.72 + 16.0);
      _camTargetLook.copy(this.koSlowMoPos);
    } else if (this.killCamActive) {
      if (this.killCamVariant === 'final') {
        const frame = this.frameFighters();
        _camTargetPos.set(frame.x + 1.8, frame.y + 1.2, frame.z + 4.0);
        _camTargetLook.set(frame.lookX, frame.lookY, frame.lookZ);
      } else {
        _camTargetPos.set(this.killCamImpactPos.x + 2.5, this.killCamImpactPos.y + 4.8, this.killCamImpactPos.z + 11.5);
        _camTargetLook.copy(this.killCamImpactPos);
      }
    } else {
      const frame = this.frameFighters();
      _camTargetPos.set(frame.x, frame.y, frame.z);
      _camTargetLook.set(frame.lookX, frame.lookY, frame.lookZ);
    }

    const smooth = this.isSoftwareGl ? 0.35 : 1 - Math.exp(-5.5 * realDelta);
    this.camera.position.lerp(_camTargetPos, smooth);
    _camCurrentLook.lerp(_camTargetLook, smooth);

    if (this.screenShake > 0.01) {
      const mag = this.screenShake * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.screenShake = Math.max(0, this.screenShake - realDelta * 3.2);
    }

    const targetFov =
      this.phase === 'playing' && this.me
        ? this.me.combatState === CombatState.DODGING
          ? 53.5
          : this.me.isSprinting
            ? 51.5
            : FIGHT_FOV
        : FIGHT_FOV;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, realDelta * 8));
      this.camera.updateProjectionMatrix();
    }

    this.camera.lookAt(_camCurrentLook);
  }

  private buildFighterSnapshot(f: FighterEntity): FighterSnapshot {
    const profile = CHARACTER_PROFILES[f.species.speciesId];
    return {
      id: f.id,
      species: f.species,
      damagePercent: f.damagePercent,
      shieldHealth: f.shieldHealth,
      maxShieldHealth: f.maxShieldHealth,
      dashEnergy: Math.round(f.dashEnergy),
      maxDashEnergy: f.maxDashEnergy,
      combatState: f.combatState,
      stocks: f.stocks,
      kos: f.kos,
      comboCount: f.comboCount,
      airComboCount: f.airComboCount,
      currentMoveLabel: f.currentMoveLabel,
      lastHitLabel: f.lastHitLabel,
      jumpsRemaining: f.jumpsRemaining,
      recoveryAvailable: f.recoveryAvailable,
      isGrabbing: f.grabTarget !== null,
      grabHoldRemaining: Math.max(0, f.grabHoldTimer),
      isGrappled: f.combatState === CombatState.GRABBED,
      grappleEscapePercent: THREE.MathUtils.clamp((f.grappleEscapeProgress / getGrappleEscapeThreshold(f.species.speciesId)) * 100, 0, 100),
      grappleGripPercent: THREE.MathUtils.clamp(f.grabGripStrength, 0, 100),
      activeBalance: Math.round(f.activeRagdoll.balance),
      activeRagdollMode: f.activeRagdoll.mode,
      activeStatus: f.activeStatus,
      statusRemaining: Math.max(0, f.statusTimer),
      frostLayers: f.frostLayers,
      overdrive: f.overdrive,
      rooted: this.isRooted(f),
      snareRemaining: f.snareTimer,
      heat: f.heat,
      heatState: f.moltenTimer > 0 ? 'molten' : f.coolingTimer > 0 ? 'cooling' : 'warming',
      grabCooldown: f.grabCooldown,
      specialCooldown: f.specialCooldown,
      heavyCooldown: f.heavyCooldown,
      furyMeter: Math.round(f.furyMeter),
      carryingRubble: f.carryingRubble,
      nearRubble: !f.carryingRubble && this.findNearestRubble(f) !== null,
      ledgeHangRemaining: Math.max(0, f.ledgeHangTimer),
      ultimateName: profile.ultimateName,
      isBoss: f.isBoss,
      skinId: f.skinId,
      shieldBuffRemaining: Math.max(0, f.shieldBuffTimer),
      tauntCooldown: f.tauntCooldown,
      isTaunting: f.tauntTimer > 0,
      canBurstBreaker:
        (f.combatState === CombatState.HITSTUN || f.combatState === CombatState.LAUNCHED) &&
        f.furyMeter >= 35,
      reflectShieldRemaining: Math.max(0, f.reflectShieldTimer),
      teamId: f.teamId,
      eliminated: f.eliminated,
      staggerMeter: Math.round(f.staggerMeter),
      staggeredRemaining: f.combatState === CombatState.STAGGERED ? Math.max(0, f.stateTimer) : 0,
      comboDamage: Math.round(f.comboDamage),
      advantageLabel: f.advantageLabel,
      hitFlashActive: f.hitFlashTimer > 0,
      inkBlindRemaining: Math.max(0, f.inkBlindTimer),
    };
  }

  private emitSnapshot(): void {
    const structs = this.biome?.structures ?? [];
    const { floatingDamages, offscreenIndicators } = this.computeProjectedOverlays();
    const timeRemaining =
      this.matchRules.timeLimitSeconds > 0 && this.gameMode !== 'practice'
        ? Math.max(0, this.matchRules.timeLimitSeconds - this.matchTime)
        : null;
    const introLabel =
      this.introTimer > 0.45
        ? String(Math.ceil(this.introTimer - 0.35))
        : this.introTimer > 0
          ? '¡LUCHA!'
          : null;
    const activeChallenge: ChallengeDef | null =
      this.gameMode === 'challenge' ? getChallengeById(this.selectedChallengeId) : null;
    const challengeProgress =
      activeChallenge?.targetKind === 'demolish'
        ? this.buildingsDemolishedThisMatch
        : activeChallenge?.targetKind === 'damage'
          ? Math.round(this.playerDamageDealt)
          : this.player.kos;

    const me = this.me;
    const rival = me === this.player ? this.enemy : this.player;
    this.onSnapshot({
      phase: this.phase,
      gameMode: this.gameMode,
      cpuDifficulty: this.cpuDifficulty,
      matchRules: this.matchRules,
      arcadeStage: this.arcadeStage,
      arcadeCompleted: this.arcadeCompleted,
      survivalWave: this.survivalWave,
      tournamentState: this.tournamentState ? { ...this.tournamentState } : null,
      activeChallenge,
      challengeProgress,
      suddenDeathActive: this.suddenDeathActive,
      practiceBehavior: this.practiceBehavior,
      arenaId: this.selectedArenaId,
      arenaName: this.selectedArena.name,
      timeOfDay: this.timeOfDay,
      timeOfDayLabel: this.getTimeOfDayLabel(),
      introTimer: this.introTimer,
      introLabel,
      clashSlowMoActive: this.clashSlowMoActive,
      player: this.buildFighterSnapshot(me),
      enemy: this.buildFighterSnapshot(rival),
      fighters: this.getAllFighters().map((f) => this.buildFighterSnapshot(f)),
      winnerTeam: this.winnerTeam,
      winnerFighterId: this.winnerFighterId,
      matchTime: this.matchTime,
      timeRemaining,
      winner: this.winner && ((this.winner === 'player') === (me === this.player) ? 'player' : 'enemy'),
      matchSummary: this.matchSummary,
      killCamActive: this.killCamActive,
      ultimateActive: this.ultimateActive,
      beamClash: this.describeBeamClash(me),
      koSlowMoActive: this.koSlowMoActive,
      finisherSlowMoActive: this.finisherSlowMoActive,
      weatherLabel: this.biome?.weatherLabel ?? '',
      activeEventLabel: this.activeEvent?.label ?? null,
      buildingsRemaining: structs.filter((s) => s.collapseState === 'intact').length,
      buildingsTotal: structs.length,
      hazardsRemaining: this.hazards.filter((h) => h.alive).length,
      selectedMutation: this.selectedMutation,
      eventBanner: this.eventBanner,
      impactFlashSeq: this.impactFlashSeq,
      impactFlashColor: this.impactFlashColor,
      floatingDamages,
      offscreenIndicators,
      detectedGamepads: this.detectedGamepads,
      p1InputLabel: formatInputSourceLabel(this.p1Source),
      p2InputLabel:
        this.gameMode === 'local_2p'
          ? formatInputSourceLabel(this.p2Source)
          : this.gameMode === 'practice'
            ? 'Dummy'
            : `CPU · ${this.cpuDifficulty === 'easy' ? 'Fácil' : this.cpuDifficulty === 'normal' ? 'Normal' : this.cpuDifficulty === 'hard' ? 'Difícil' : 'Pesadilla'}`,
      muted: this.sound.muted,
      autoPausedIdle: this.autoPausedIdle,
      online: this.online && {
        status: this.online.lock.diverged
          ? 'diverged'
          : this.online.loading
            ? 'loading'
            : !this.online.started
              ? 'rival_loading'
              : this.online.lock.stalled && this.phase === 'playing'
                ? 'waiting'
                : 'ok',
        delay: this.online.lock.delay,
        stalledSteps: this.online.lock.stalledSteps,
      },
      webglError: this.webglError,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  /** Runs as many fixed steps as this refresh owes, or none while an input of the rival is missing. */
  private advanceOnline(realDelta: number): void {
    const { lock, started } = this.online!;
    if (!started) {
      this.updateCamera(realDelta);
      this.inputManager.endFrame();
      return;
    }
    const steps = lock.stepsDue(realDelta);
    let done = 0;
    while (done < steps && this.phase === 'playing' && lock.canStep()) {
      const local = this.inputManager.readPlayerFrame(this.p1Source, true, true);
      this.inputManager.endFrame();
      this.advance(STEP, lock.take(encodeInput(local)));
      // A computer that draws less often must still see the bones where the last step left them.
      this.player.rig.root.updateMatrixWorld(true);
      this.enemy.rig.root.updateMatrixWorld(true);
      lock.check(() => this.hashFight());
      done += 1;
    }
    if (done === 0) this.inputManager.holdFrame();
  }

  /** One step of the game, without drawing it. Online both players' inputs come in `inputs`. */
  private advance(realDelta: number, inputs?: [number, number]): void {
    this.elapsedClock += realDelta;
    this.killCamCooldown = Math.max(0, this.killCamCooldown - realDelta);
    this.updateKillCam(realDelta);
    const dt = realDelta * this.timeScale;

    if (this.biome) {
      this.biome.updateAmbient(this.elapsedClock, realDelta);
    }

    // Subtle atmospheric lighting dynamics (cloud drift & distant lightning in City / Mountains / Harbor)
    if (this.selectedArenaId === 'city' || this.selectedArenaId === 'mountains' || this.selectedArenaId === 'harbor') {
      this.lightningTimer -= realDelta;
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 7.5 + Math.random() * 9.0;
        this.hemiLight.intensity = this.baseHemiIntensity + 1.35;
      } else {
        this.hemiLight.intensity = THREE.MathUtils.lerp(
          this.hemiLight.intensity,
          this.baseHemiIntensity + Math.sin(this.elapsedClock * 0.45) * 0.08,
          Math.min(1, realDelta * 6.5)
        );
      }
    } else {
      this.sunLight.intensity =
        this.baseSunIntensity + Math.sin(this.elapsedClock * 0.35) * 0.14;
    }

    const furyMusic =
      this.phase === 'playing' &&
      (this.suddenDeathActive || this.getLivingFighters().some((f) => f.furyMeter >= 75));
    this.sound.setMusicState(this.selectedArenaId, this.phase === 'playing', furyMusic);

    if (this.phase === 'playing') {
      this.clashCooldown = Math.max(0, this.clashCooldown - realDelta);
      if (this.introTimer > 0) {
        this.introTimer = Math.max(0, this.introTimer - realDelta);
        const step = this.introTimer > 0.45 ? Math.ceil(this.introTimer - 0.35) : 0;
        if (step !== this.introLastStep) {
          this.introLastStep = step;
          this.sound.playCountdownTick(step === 0);
          if (step === 0) {
            this.postBanner('¡LUCHA!', '#4ade80');
            this.sound.playRoar(this.player.species.speciesId, 0.9);
            window.setTimeout(() => {
              if (this.phase === 'playing') {
                this.sound.playRoar(this.enemy.species.speciesId, 0.85);
              }
            }, 220);
          }
          this.emitSnapshot();
        }
        this.getAllFighters().forEach((f, idx) => {
          f.rig.bodyGroup.position.y = Math.sin(this.elapsedClock * 3.0 + idx * 1.1) * 0.08;
        });
        this.inputManager.endFrame();
      } else if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - realDelta);
        // The fighters are frozen, not the players: presses wait.
        if (!inputs) this.inputManager.holdFrame();
        else this.online?.lock.hold(inputs);
      } else {
        // The clock waits for a clash of beams, so time never runs out in the middle of one.
        if (!this.beamClash) this.matchTime += realDelta;
        if (this.suddenDeathActive) {
          this.suddenDeathTimer += realDelta;
          this.suddenDeathBombTimer -= realDelta;
          if (this.suddenDeathTimer >= 6.0 && this.suddenDeathBombTimer <= 0) {
            this.suddenDeathBombTimer = 6.5;
            const bx = (this.simRandom() - 0.5) * 28;
            const bz = (this.simRandom() - 0.5) * 28;
            const bp = _vecA.set(bx, 0.8, bz);
            this.sound.playExplosion();
            this.spawnBurst(bp, 0xf43f5e, 18, 13, false);
            this.spawnSmokePlume(bp, 0x374151, 6, 1.6, 5.2, 3.0, 1.4);
            this.spawnHeatHaze(bp, 6.2, 1.5, 0xf43f5e, 0.9);
            this.spawnShockRing(bp, 0xf43f5e, 6.0, 0.4);
            this.spawnGroundDecal(bx, bz, 'scorch', 5.6);
            this.spawnBouncingDebris(bp, 0x3b2f2f, 5);
            this.pushWaterRipple(bx, bz, 1.4);
            for (const f of this.getLivingFighters()) {
              if (Math.hypot(f.pos.x - bx, f.pos.z - bz) <= 5.6) {
                const dir = _vecC.set(f.pos.x - bx, 0.65, f.pos.z - bz).normalize();
                this.applyKaijuHit(f, 18.0, 22.0, 1.35, dir, null, 'Muerte Súbita', 1.2);
              }
            }
          }
        } else if (
          this.matchRules.timeLimitSeconds > 0 &&
          this.gameMode !== 'practice' &&
          this.matchTime >= this.matchRules.timeLimitSeconds
        ) {
          if (this.gameMode !== 'challenge' && !this.isMultiFighterMode() &&
              this.player.stocks === this.enemy.stocks) {
            this.startSuddenDeath();
          } else if (this.isMultiFighterMode()) {
            const living = this.getLivingFighters();
            if (this.gameMode === 'team_2v2') {
              const scoreTeam = (teamId: 0 | 1) => {
                const members = living.filter((fighter) => fighter.teamId === teamId);
                return {
                  stocks: members.reduce((sum, fighter) => sum + fighter.stocks, 0),
                  damage: members.reduce((sum, fighter) => sum + fighter.damagePercent, 0),
                  kos: members.reduce((sum, fighter) => sum + fighter.kos, 0),
                  members,
                };
              };
              const team0 = scoreTeam(0);
              const team1 = scoreTeam(1);
              const team0Wins =
                team0.stocks > team1.stocks ||
                (team0.stocks === team1.stocks && team0.damage < team1.damage) ||
                (team0.stocks === team1.stocks && team0.damage === team1.damage && team0.kos > team1.kos);
              const winningTeam = (team0Wins ? 0 : 1) as 0 | 1;
              const winningMembers = team0Wins ? team0.members : team1.members;
              const winnerFighter = [...winningMembers].sort(
                (a, b) => b.stocks - a.stocks || a.damagePercent - b.damagePercent
              )[0] ?? (winningTeam === 0 ? this.player : this.enemy);
              this.winnerTeam = winningTeam;
              this.winnerFighterId = winnerFighter.id;
              this.finishMatch(winningTeam === 0 ? 'player' : 'enemy');
            } else {
              const winnerFighter = [...living].sort(
                (a, b) => b.stocks - a.stocks || a.damagePercent - b.damagePercent || b.kos - a.kos
              )[0] ?? this.player;
              this.winnerTeam = winnerFighter.teamId;
              this.winnerFighterId = winnerFighter.id;
              this.finishMatch(winnerFighter.isPlayer ? 'player' : 'enemy');
            }
          } else {
            const pWins =
              this.player.stocks > this.enemy.stocks ||
              (this.player.stocks === this.enemy.stocks && this.player.damagePercent <= this.enemy.damagePercent);
            this.finishMatch(pWins ? 'player' : 'enemy');
          }
        }
        const sharedKeyboard =
          this.gameMode === 'local_2p' &&
          this.p1Source.kind === 'keyboard_p1' &&
          this.p2Source.kind === 'keyboard_p2';

        if (inputs && this.online) {
          const [hostFrame, guestFrame] = this.online.lock.release(inputs);
          this.applyActionFrame(this.player, hostFrame, dt);
          this.applyActionFrame(this.enemy, guestFrame, dt);
        } else if (!this.player.eliminated) {
          const p1Frame = this.inputManager.readPlayerFrame(
            this.p1Source,
            !sharedKeyboard,
            this.gameMode !== 'local_2p'
          );
          const hasHumanInput =
            Math.hypot(p1Frame.moveX, p1Frame.moveZ) > 0.15 ||
            p1Frame.attackJustPressed ||
            p1Frame.heavyJustPressed ||
            p1Frame.specialJustPressed ||
            p1Frame.verticalJustPressed ||
            p1Frame.grabJustPressed ||
            p1Frame.dodgeJustPressed ||
            p1Frame.jumpJustPressed ||
            p1Frame.guardHeld ||
            p1Frame.ultimateJustPressed ||
            p1Frame.tauntJustPressed ||
            p1Frame.runHeld;
          if (hasHumanInput) {
            this.inactivityTimer = 0;
          } else if (this.gameMode !== 'practice' && this.gameMode !== 'local_2p' && this.introTimer <= 0) {
            this.inactivityTimer += realDelta;
            if (this.inactivityTimer >= 60) {
              this.inactivityTimer = 0;
              this.autoPausedIdle = true;
              this.phase = 'paused';
              this.emitSnapshot();
            }
          }
          this.applyActionFrame(this.player, p1Frame, dt);
        }

        if (!inputs && !this.enemy.eliminated) {
          if (this.gameMode === 'local_2p') {
            const p2Frame = this.inputManager.readPlayerFrame(this.p2Source, false, false);
            this.applyActionFrame(this.enemy, p2Frame, dt);
          } else {
            this.handleEnemyAI(this.enemy, this.findNearestEnemy(this.enemy), dt);
          }
        }

        for (const ef of this.extraFighters) {
          if (!ef.eliminated) {
            this.handleEnemyAI(ef, this.findNearestEnemy(ef), dt);
          }
        }

        this.checkAttackClash();
        this.updateFuryBeams(dt);
        this.platformTime += dt;
        this.movePlatforms();
        for (const f of this.getLivingFighters()) {
          if (f.respawnInvulnTimer > 0) {
            f.respawnInvulnTimer = Math.max(0, f.respawnInvulnTimer - realDelta);
            this.syncFighterInvulnerability(f);
          }
          this.updateFighterPhysics(f, dt);
        }
        // Sync all anatomical grips only after both fighters have evaluated
        // their current animation and bodyGroup recoil/squash transforms.
        for (const f of this.getLivingFighters()) this.syncClassicCharacterGrip(f);
        this.stepJoltInteractions(dt);
        this.updateProjectiles(dt);
        this.inputManager.endFrame();
      }

      this.envRefreshTimer += realDelta;
      if (!this.isSoftwareGl && this.envRefreshTimer >= 1.8) {
        this.envRefreshTimer = 0;
        this.reflectionFace = 0;
      }
      this.stepDynamicReflections();
    } else {
      this.inputManager.endFrame();
      if (this.phase === 'select' && this.lobbyScreen === 'fighters') {
        this.player.rig.bodyGroup.position.y = Math.sin(this.elapsedClock * 2.5) * 0.08;
        this.enemy.rig.bodyGroup.position.y = Math.sin(this.elapsedClock * 2.5 + 1.4) * 0.08;
        if (Math.abs(this.previewAngularVel) > 0.001) {
          this.previewYawOffset += this.previewAngularVel * realDelta;
          this.previewAngularVel *= Math.exp(-3.6 * realDelta);
        } else if (this.previewSpinEnabled) {
          this.previewYawOffset += realDelta * 0.72;
        }
        this.player.rig.root.rotation.y = this.player.yaw + this.previewYawOffset;
      } else if (this.phase === 'match_over') {
        for (const f of this.getAllFighters()) if (!f.eliminated) this.showOutcome(f, dt);
      }
    }

    const menuActive = this.phase === 'select' && this.lobbyScreen === 'menu';
    if (!menuActive) {
      this.updateEffects(dt, realDelta);
      this.updateImpactDebugVisuals(realDelta);
      this.updateCamera(realDelta);
    }
  }

  private tick = (now = performance.now()): void => {
    if (this.disposed || !this.renderer) return;
    this.updatePerfHud(now - this.lastTimestamp);
    const realDelta = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    this.updateAdaptiveQuality(realDelta);
    this.inputManager.pollGamepadsMeta();

    if (this.online && this.phase === 'playing') this.advanceOnline(realDelta);
    else this.advance(realDelta);

    if (this.phase !== 'select' || this.lobbyScreen !== 'menu') {
      this.renderer.shadowMap.needsUpdate = this.renderer.shadowMap.enabled;
      this.renderWaterPlanarReflection();
      this.sky.update(this.elapsedClock);
      this.renderer.render(this.scene, this.camera);
      this.glow?.render();
    }

    this.snapshotTimer += realDelta;
    if (this.snapshotTimer >= 0.05) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    this.endOnlineMatch();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    if (this.touchGuardTimeout !== null) {
      window.clearTimeout(this.touchGuardTimeout);
      this.touchGuardTimeout = null;
    }
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('error', this.handleRuntimeError);
    window.removeEventListener('unhandledrejection', this.handleUnhandledRejection);
    window.removeEventListener('keydown', this.handleImpactDebugHotkey);
    window.removeEventListener('keydown', this.handlePerfHudHotkey);
    this.impactDebugHud?.remove();
    this.perfHud?.remove();
    this.perfHud = null;
    this.beamVisuals?.dispose();
    if (this.sparkInstances) this.getInstancedEffects().forEach((effect) => effect.dispose());
    this.effectSamples?.traverse((child) => {
      if (child instanceof THREE.Mesh) (child.material as THREE.Material).dispose();
    });
    this.impactDebugHud = null;
    this.renderer?.domElement.removeEventListener('webglcontextlost', this.handleWebGLContextLost);
    this.renderer?.domElement.removeEventListener('webglcontextrestored', this.handleWebGLContextRestored);
    if (this.detachInput) this.detachInput();
    this.clearProjectiles();
    this.clearStatusZones();
    this.clearPowerUps();
    this.clearArenaEvent();
    this.clearTrailArcs();
    this.clearSmokeAndHaze();
    this.clearGroundDecals();
    this.clearAfterimages();
    this.clearDebrisChunks();
    this.clearOrbitalBeams();
    this.sound.stopMusic();
    this.joltPrototype.dispose();
    this.disposeFighter(this.player);
    this.disposeFighter(this.enemy);
    for (const ef of this.extraFighters) this.disposeFighter(ef);
    this.extraFighters = [];
    if (this.biome) this.biome.dispose();
    if (this.weatherPoints) {
      this.scene.remove(this.weatherPoints);
      this.weatherPoints.geometry.dispose();
      (this.weatherPoints.material as THREE.Material).dispose();
      this.weatherPoints = null;
      this.weatherVel = null;
    }
    if (this.skyTex) this.skyTex.dispose();
    this.sky.dispose();
    this.smokeTex.dispose();
    this.glowTex.dispose();
    this.crackTex.dispose();
    this.scorchTex.dispose();
    if (this.studioEnvMap) this.studioEnvMap.dispose();
    this.arenaEnvironment?.dispose();
    this.glow?.dispose();
    this.cubeRenderTarget.dispose();
    this.waterReflectTarget.dispose();
    this.sharedDebrisGeo.dispose();
    this.sharedSparkGeo.dispose();
    this.sharedRingGeo.dispose();
    if (this.puddleInstances) Object.values(this.puddleInstances).forEach(({ mesh }) => mesh.geometry.dispose());
    this.sharedHazeGeo.dispose();
    this.sharedDecalGeo.dispose();
    this.sharedAfterimageGeo.dispose();
    this.sharedChunkGeo.dispose();
    this.sharedStunStarGeo.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
