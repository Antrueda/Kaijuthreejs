import { planStrikeClip } from '../combat/strikeTiming';
import * as THREE from 'three';
import { SkinDamage } from '../render/skinDamage';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { KaijuRig } from '../kaijuModels';
import { LimpBody } from './limpBody';
import { PRODUCTION_CHARACTER_ASSETS } from '../models/productionAssetManifest';
import { applyPyroclastPerformance, type PyroclastPerformanceFrame } from './pyroclastPerformance';
import { diveStage, hitClip, hitReaction, type PyroclastRuntimeFrame } from './pyroclastRuntime';

export type ProductionGlbSpecies =
  | 'mecha_kong'
  | 'frost_yeti'
  | 'bramble_titan'
  | 'cyber_drake'
  | 'abyss_kraken';

export type Stage12GlbSpecies = ProductionGlbSpecies;

const CLIP_PREFIX_BY_SPECIES: Record<ProductionGlbSpecies, string> = {
  mecha_kong: 'MechaKong',
  frost_yeti: 'FrostYeti',
  bramble_titan: 'BrambleTitan',
  cyber_drake: 'CyberDrake',
  abyss_kraken: 'AbyssKraken',
};

interface SpeciesOverlayProfile {
  tailWaveAmp: number;
  tailWaveFreq: number;
  overlayScale: number;
}

const SPECIES_OVERLAY_PROFILES: Record<ProductionGlbSpecies, SpeciesOverlayProfile> = {
  mecha_kong: { tailWaveAmp: 0.06, tailWaveFreq: 2.2, overlayScale: 0.92 },
  frost_yeti: { tailWaveAmp: 0.08, tailWaveFreq: 2.4, overlayScale: 0.96 },
  bramble_titan: { tailWaveAmp: 0.05, tailWaveFreq: 1.8, overlayScale: 0.85 },
  cyber_drake: { tailWaveAmp: 0.14, tailWaveFreq: 4.2, overlayScale: 0.98 },
  abyss_kraken: { tailWaveAmp: 0.20, tailWaveFreq: 3.6, overlayScale: 1.0 },
};

const SHARED_BONES = [
  'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
  'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
  'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
  'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
  'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
  'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
] as const;

const gltfCache = new Map<string, Promise<GLTF>>();

function loadSpeciesGltf(url: string): Promise<GLTF> {
  const existing = gltfCache.get(url);
  if (existing) return existing;
  const promise = new GLTFLoader().loadAsync(url).catch((error: unknown) => {
    gltfCache.delete(url);
    throw error;
  });
  gltfCache.set(url, promise);
  return promise;
}

function hideProceduralMeshes(bodyGroup: THREE.Group): void {
  bodyGroup.traverse((object) => {
    const candidate = object as THREE.Mesh;
    if (!candidate.isMesh || candidate.userData.keepVisibleWithPyroclast) return;
    candidate.visible = false;
  });
}

function attackSuffix(pose: PyroclastRuntimeFrame['attackPose']): string {
  switch (pose) {
    case 'jab': return 'Attack_Jab';
    case 'cross': return 'Attack_Claw_Cross';
    case 'finisher': return 'Attack_Finisher';
    case 'uppercut': return 'Attack_Uppercut';
    case 'sweep': return 'Attack_Tail_Sweep';
    case 'lunge': return 'Attack_Lunge';
    case 'airspin': return 'Attack_Airspin';
    case 'meteor': return 'Special_Magma_Meteor';
    case 'heavy': return 'Attack_Heavy_Slam';
    case 'recovery': return 'Air_Recovery';
    case 'grab': return 'Grab_Reach';
    case 'taunt': return 'Roar_Threat';
    default: return 'Attack_Claw_Cross';
  }
}

/**
 * Reusable Stage 13 skinned GLB runtime controller for Mecha-Kong, Frost Yeti,
 * Bramble Titan, Cyber-Drake, and Abyss Kraken. Applies species-unique GLB clips
 * plus a species-tuned additive secondary-motion and Active Ragdoll overlay.
 */
export class ProductionGlbRuntimeController {
  public readonly speciesId: ProductionGlbSpecies;
  public readonly visualRoot: THREE.Group;
  private readonly prefix: string;
  private readonly profile: SpeciesOverlayProfile;
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly clips = new Map<string, THREE.AnimationClip>();
  private readonly ownedMaterials: THREE.Material[] = [];
  public readonly damage: SkinDamage;
  private readonly baseMaterialStates: Array<{ mat: THREE.MeshStandardMaterial; emissiveHex: number; emissiveIntensity: number }> = [];
  private readonly rig: KaijuRig;
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly limpBody: LimpBody;
  private readonly hands = new Map<string, THREE.Object3D>();
  private readonly preOverlayPose = new Map<string, { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }>();
  private currentKey = '';
  private currentAction: THREE.AnimationAction | null = null;
  private oneShotActive = false;
  private oneShotFinished = false;
  private previousGrounded = true;
  private wasDiving = false;
  private jumpTakeoffActive = false;
  private attackProgressPrevious = 0;
  private lastAttackSequence = 0;
  private lastJumpSequence = 0;
  private lastImpactWeight = 0;
  private hasReceivedFirstFrame = false;
  private overlayStrength = 0;
  private readonly syncPosition = new THREE.Vector3();
  private readonly syncQuaternion = new THREE.Quaternion();
  private readonly parentQuaternion = new THREE.Quaternion();
  private readonly leftHandWorld = new THREE.Vector3();
  private readonly rightHandWorld = new THREE.Vector3();

  constructor(
    speciesId: ProductionGlbSpecies,
    rig: KaijuRig,
    source: GLTF,
    skin?: { bodyTint?: string; accentHex?: string; emissiveHex?: string },
  ) {
    this.speciesId = speciesId;
    this.prefix = CLIP_PREFIX_BY_SPECIES[speciesId];
    this.profile = SPECIES_OVERLAY_PROFILES[speciesId];
    this.rig = rig;
    this.visualRoot = new THREE.Group();
    this.visualRoot.name = `${this.prefix}_Stage13_RuntimeVisual`;

    this.damage = new SkinDamage(this.prefix);
    const clonedScene = cloneSkeleton(source.scene);
    clonedScene.name = `${this.prefix}_Stage13_SkinnedModel`;
    clonedScene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => this.cloneMaterial(m, skin));
      } else if (mesh.material) {
        mesh.material = this.cloneMaterial(mesh.material, skin);
      }
    });
    this.visualRoot.add(clonedScene);
    rig.root.add(this.visualRoot);

    this.limpBody = new LimpBody(this.visualRoot);
    this.mixer = new THREE.AnimationMixer(clonedScene);
    this.mixer.addEventListener('finished', (event) => {
      if (event.action === this.currentAction) this.oneShotFinished = true;
    });
    for (const clip of source.animations) {
      this.clips.set(clip.name, clip);
      this.actions.set(clip.name, this.mixer.clipAction(clip));
    }

    // GLTFLoader drops the dot from node names ("Hand.R" is "HandR" in the scene).
    // shortcut: the additive layer below still only reaches the central bones; its limb accents were
    // tuned without ever being visible, so enable them only together with a visual review.
    for (const name of ['Hand.L', 'Hand.R']) {
      const hand = clonedScene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
      if (hand) this.hands.set(name, hand);
    }
    for (const name of SHARED_BONES) {
      const bone = clonedScene.getObjectByName(name);
      if (bone) {
        this.bones.set(name, bone);
        this.preOverlayPose.set(name, {
          position: bone.position.clone(),
          quaternion: bone.quaternion.clone(),
          scale: bone.scale.clone(),
        });
      }
    }

    hideProceduralMeshes(rig.bodyGroup);
    this.play(this.clip('Idle_Threat'), true, 1, true);
    this.visualRoot.scale.set(1, 1, 1);
    this.syncCollisionPivots();
  }

  private clip(suffix: string): string {
    return `${this.prefix}_${suffix}`;
  }

  private cloneMaterial(
    material: THREE.Material,
    skin?: { bodyTint?: string; accentHex?: string; emissiveHex?: string },
  ): THREE.Material {
    const cloned = material.clone();
    this.ownedMaterials.push(cloned);
    this.damage.apply(cloned);
    const std = cloned as THREE.MeshStandardMaterial;
    if (skin) {
      if (std.color && skin.bodyTint) std.color.multiply(new THREE.Color(skin.bodyTint));
      // Eyes keep their own colour whatever the skin glows with, and dull materials stay unlit.
      if (std.emissive?.getHex() && skin.emissiveHex && !material.name.includes('Eyes') && std.emissiveIntensity > 0.25) {
        std.emissive.set(skin.emissiveHex);
      }
    }
    if (std.emissive) {
      this.baseMaterialStates.push({
        mat: std,
        emissiveHex: std.emissive.getHex(),
        emissiveIntensity: std.emissiveIntensity ?? 1,
      });
    }
    return cloned;
  }

  /** The surroundings its skin reflects. */
  public setEnvironment(texture: THREE.Texture): void {
    for (const material of this.ownedMaterials as THREE.MeshStandardMaterial[]) {
      if (material.envMap === texture) return;
      material.envMap = texture;
    }
  }

  /** Apply real-time visual hit-flash and respawn invulnerability blink on skinned GLB meshes. */
  public setSurfaceFeedback(hitFlash: boolean, respawnInvuln: boolean, elapsedTime: number): void {
    const blinkOn = respawnInvuln && Math.sin(elapsedTime * 22) > 0;
    for (let i = 0; i < this.baseMaterialStates.length; i++) {
      const state = this.baseMaterialStates[i];
      if (hitFlash) {
        state.mat.emissive.setHex(0xffffff);
        state.mat.emissiveIntensity = Math.max(state.emissiveIntensity, 1.4);
      } else if (blinkOn) {
        state.mat.emissive.setHex(0x7dd3fc);
        state.mat.emissiveIntensity = Math.max(state.emissiveIntensity, 0.95);
      } else {
        state.mat.emissive.setHex(state.emissiveHex);
        state.mat.emissiveIntensity = state.emissiveIntensity;
      }
    }
  }

  private play(name: string, loop: boolean, timeScale = 1, forceRestart = false, startTime = 0, maxBlend = Infinity): void {
    const clampedRate = THREE.MathUtils.clamp(timeScale, name.includes('Gait_') ? 0.5 : 0.78, 1.72);
    if (!forceRestart && this.currentKey === name) {
      this.currentAction?.setEffectiveTimeScale(clampedRate);
      return;
    }
    const next = this.actions.get(name);
    if (!next) return;
    const previous = this.currentAction;
    const previousClip = previous?.getClip();
    const preserveGaitPhase = Boolean(
      previous && loop && name.includes('Gait_') && this.currentKey.includes('Gait_') && previousClip,
    );
    const normalizedPhase = preserveGaitPhase && previousClip
      ? (((previous!.time % previousClip.duration) + previousClip.duration) % previousClip.duration) / previousClip.duration
      : 0;

    next.reset();
    next.time = startTime;
    if (preserveGaitPhase) next.time = normalizedPhase * next.getClip().duration;
    next.enabled = true;
    next.paused = false;
    next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    next.clampWhenFinished = !loop;
    next.setEffectiveTimeScale(clampedRate);
    next.setEffectiveWeight(1);
    next.play();

    if (previous && previous !== next) {
      const isLocomotion = name.includes('Gait_') || this.currentKey.includes('Gait_');
      const effDuration = next.getClip().duration / Math.max(0.78, clampedRate);
      const blend = isLocomotion ? 0.22 : THREE.MathUtils.clamp(effDuration * (loop ? 0.22 : 0.18), 0.09, 0.18);
      next.crossFadeFrom(previous, Math.min(blend, maxBlend), false);
    }

    this.currentAction = next;
    this.currentKey = name;
    this.oneShotActive = !loop;
    this.oneShotFinished = false;
  }

  private playOneShotForDuration(name: string, duration: number): void {
    const clip = this.clips.get(name);
    const nominal = clip?.duration ?? duration;
    const rate = nominal / Math.max(0.24, duration * 1.08);
    this.play(name, false, THREE.MathUtils.clamp(rate, 0.78, 1.72), true);
  }

  private playStrike(frame: PyroclastRuntimeFrame): void {
    this.jumpTakeoffActive = false;
    const suffix = frame.attackClip ?? attackSuffix(frame.attackPose);
    const attackName = this.clip(suffix);
    if (this.currentKey !== attackName || frame.attackSequence !== this.lastAttackSequence) {
      const plan = planStrikeClip(suffix, this.clips.get(attackName)?.duration ?? 0.72, frame.attackDuration, frame.strikeDelay);
      this.play(attackName, false, plan.rate, true, plan.startTime, Math.max(0.045, frame.strikeDelay * 0.6));
    }
    this.lastAttackSequence = frame.attackSequence;
    this.attackProgressPrevious = frame.attackProgress;
  }

  private chooseAction(frame: PyroclastRuntimeFrame): void {
    const justLeftGround = this.previousGrounded && !frame.grounded;
    const justLanded = !this.previousGrounded && frame.grounded;
    const jumpTriggered = frame.jumpSequence !== this.lastJumpSequence;
    this.lastJumpSequence = frame.jumpSequence;
    // The weight only fades, so a rise is a new blow.
    const newHit = frame.impactReactWeight > this.lastImpactWeight + 0.001;
    this.lastImpactWeight = frame.impactReactWeight;

    if (frame.combatState === 'DODGING') {
      this.jumpTakeoffActive = false;
      const map = {
        left: this.clip('Dodge_Left'),
        right: this.clip('Dodge_Right'),
        forward: this.clip('Dodge_Forward'),
        backward: this.clip('Dodge_Backward'),
      };
      const name = map[frame.dodgeDirection];
      if (this.currentKey !== name) this.play(name, false, 1.38, true);
      return;
    }

    if (frame.combatState === 'KNOCKED_DOWN') {
      this.jumpTakeoffActive = false;
      this.play(this.clip('Hit_Launched'), true);
      // On the ground only a slow stir is left of the flailing.
      this.currentAction?.setEffectiveTimeScale(0.2);
      return;
    }
    if (frame.combatState === 'GETTING_UP') {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Get_Up')) this.playOneShotForDuration(this.clip('Get_Up'), 0.68);
      return;
    }
    if (frame.isGrabbed) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Grabbed_Struggle')) this.play(this.clip('Grabbed_Struggle'), true, 1.0);
      return;
    }
    const stage = diveStage(frame, this.wasDiving);
    this.wasDiving = Boolean(frame.diving);
    if (stage) {
      this.jumpTakeoffActive = false;
      if (stage === 'crash') this.play(this.clip('Dive_Land'), false, 1.3, true, 0, 0.04);
      else this.play(this.clip('Dive'), true, 1.0);
      return;
    }
    if (
      this.currentKey === this.clip('Dive_Land') && this.oneShotActive && !this.oneShotFinished && frame.grounded &&
      frame.combatState === 'NORMAL' && (!frame.attackActive || frame.attackSequence === this.lastAttackSequence)
    ) return;

    // A throw or slam starts while the rival is still held.
    if (frame.attackActive && frame.attackClip?.startsWith('Grab_')) {
      this.playStrike(frame);
      return;
    }
    if (frame.attackActive && frame.attackPose === 'grab') {
      const name = frame.carryingRubble ? this.clip('Pickup_Rubble') : this.clip('Grab_Reach');
      if (this.currentKey !== name) this.playOneShotForDuration(name, frame.attackDuration);
      return;
    }

    const grabShotPlaying = this.oneShotActive && !this.oneShotFinished &&
      (this.currentKey === this.clip('Grab_Reach') || this.currentKey === this.clip('Pickup_Rubble'));
    if (grabShotPlaying && (frame.isGrabbing || frame.carryingRubble)) return;

    if (frame.isGrabbing) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Grab_Hold')) this.play(this.clip('Grab_Hold'), true, 1.0);
      return;
    }
    if (frame.carryingRubble) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Carry_Rubble')) this.play(this.clip('Carry_Rubble'), true, 1.0);
      return;
    }

    if (frame.attackActive && frame.moveLabel.toLowerCase().includes('roca lanzada')) {
      const name = this.clip('Rubble_Throw');
      const restarted = frame.attackProgress + 0.18 < this.attackProgressPrevious;
      if (this.currentKey !== name || restarted) this.playOneShotForDuration(name, frame.attackDuration);
      this.attackProgressPrevious = frame.attackProgress;
      return;
    }

    if (frame.attackActive && frame.attackPose === 'recovery') {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Air_Recovery')) this.playOneShotForDuration(this.clip('Air_Recovery'), frame.attackDuration);
      return;
    }

    const showingHit = this.currentKey.includes('_Hit_') && !this.currentKey.endsWith('Hit_Launched');
    const hitProgress = showingHit && !this.oneShotFinished ? this.currentAction!.time / this.currentAction!.getClip().duration : 1;
    const reaction = hitReaction(frame, newHit, showingHit, hitProgress, jumpTriggered);
    if (reaction) {
      this.jumpTakeoffActive = false;
      if (reaction === 'start') this.play(this.clip(hitClip(frame)), false, 1, true, 0, 0.05);
      return;
    }

    if (!frame.grounded && (frame.combatState === 'LAUNCHED' || frame.combatState === 'HITSTUN' || frame.combatState === 'SHIELD_BROKEN')) {
      this.jumpTakeoffActive = false;
      this.play(this.clip('Hit_Launched'), true, 1.0);
      return;
    }

    if (frame.grounded && (frame.combatState === 'SHIELDING' || frame.combatState === 'PARRYING')) {
      this.jumpTakeoffActive = false;
      this.play(this.clip('Guard'), true, 1, false, 0, 0.08);
      return;
    }

    if (frame.combatState === 'STAGGERED' || frame.combatState === 'SHIELD_BROKEN') {
      this.jumpTakeoffActive = false;
      this.play(this.clip('Dizzy'), true);
      return;
    }

    if (frame.taunting || frame.attackPose === 'taunt') {
      if (this.currentKey !== this.clip('Roar_Threat')) this.play(this.clip('Roar_Threat'), false, 1.0, true);
      return;
    }

    if (frame.attackActive) {
      this.playStrike(frame);
      return;
    }
    this.attackProgressPrevious = 0;

    if (this.oneShotActive && !this.oneShotFinished && !justLeftGround && !justLanded && !frame.gliding) return;
    if (this.oneShotActive && this.oneShotFinished) this.oneShotActive = false;

    if (justLanded) {
      this.jumpTakeoffActive = false;
      this.play(this.clip('Jump_Land'), false, 1.0, true);
      return;
    }
    if (!frame.grounded) {
      if ((jumpTriggered || justLeftGround) && !frame.gliding) {
        this.jumpTakeoffActive = true;
        this.play(this.clip('Jump_Takeoff'), false, 1.0, true);
        return;
      }
      if (this.jumpTakeoffActive && !this.oneShotFinished && !frame.gliding) return;
      this.jumpTakeoffActive = false;
      this.play(this.clip(frame.gliding ? 'Glide' : 'Jump_Air'), true, 1.0);
      return;
    }
    this.jumpTakeoffActive = false;

    const moving = frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09);
    if (moving) {
      // The clips plant the foot at the full walk or sprint speed, so the rate follows the real speed.
      const sprintSpeed = frame.walkSpeed * 1.48;
      if (frame.sprinting) this.play(this.clip('Gait_Sprint'), true, frame.horizontalSpeed / sprintSpeed);
      else this.play(this.clip('Gait_Heavy_Walk'), true, frame.horizontalSpeed / frame.walkSpeed);
    } else if (frame.matchOutcome) {
      this.play(this.clip(frame.matchOutcome), true);
    } else {
      this.play(this.clip('Idle_Threat'), true, 1);
    }
  }

  private applySpeciesPersonalityAccent(frame: PyroclastRuntimeFrame): void {
    const t = frame.timeSeconds;
    const p = this.profile;
    const moving = frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09);
    const isDodging = frame.combatState === 'DODGING';
    const addRot = (name: string, x: number, y: number, z: number): void => {
      const bone = this.bones.get(name);
      if (!bone) return;
      bone.rotation.x += x;
      bone.rotation.y += y;
      bone.rotation.z += z;
    };

    if (!frame.isGrabbed && frame.combatState !== 'KNOCKED_DOWN') {
      if (isDodging) {
        // Unmistakable directional dash silhouette across the 40-bone torso chain.
        const pitch = frame.dodgeDirection === 'forward' ? 0.42 : frame.dodgeDirection === 'backward' ? -0.34 : 0.16;
        const roll = frame.dodgeDirection === 'left' ? 0.34 : frame.dodgeDirection === 'right' ? -0.34 : 0;
        const twist = frame.dodgeDirection === 'left' ? -0.22 : frame.dodgeDirection === 'right' ? 0.22 : 0;
        addRot('Pelvis', pitch * 0.35, twist * 0.45, roll * 0.35);
        addRot('Spine_Lower', pitch * 0.45, twist * 0.4, roll * 0.45);
        addRot('Spine_Upper', pitch * 0.38, twist * 0.35, roll * 0.4);
        addRot('Head', -pitch * 0.52, -twist * 0.3, -roll * 0.25);
        addRot('Shoulder.L', -0.28, 0, roll * 0.35);
        addRot('Shoulder.R', -0.28, 0, -roll * 0.35);
        addRot('Tail_01', -pitch * 0.3, 0, -roll * 0.45);
        addRot('Tail_02', -pitch * 0.25, 0, -roll * 0.35);
      } else {
        // Irregular glances, so the idle loop does not read as a loop.
        const idleActive = !moving && !frame.attackActive && !frame.isGrabbing && frame.grounded;
        const headLook = idleActive ? Math.sin(t * 1.15) * 0.16 * Math.max(0, Math.sin(t * 0.55)) : 0;
        addRot('Neck', 0, headLook * 0.45, 0);
        addRot('Head', 0, headLook, 0);
      }
    }

    const tailBoost = isDodging ? 1.65 : moving && frame.sprinting ? 1.45 : 1.0;
    const waveFreq = p.tailWaveFreq * (moving && frame.sprinting ? 1.35 : 1.0);
    const wave = Math.sin(t * waveFreq);
    addRot('Tail_01', 0, wave * p.tailWaveAmp * 0.65 * tailBoost, 0);
    addRot('Tail_02', 0, Math.sin(t * waveFreq - 0.65) * p.tailWaveAmp * tailBoost, 0);
    addRot('Tail_03', 0, Math.sin(t * waveFreq - 1.25) * p.tailWaveAmp * 1.15 * tailBoost, 0);
  }

  private restorePreOverlayPose(): void {
    for (const [name, saved] of this.preOverlayPose) {
      const bone = this.bones.get(name);
      if (!bone) continue;
      bone.position.copy(saved.position);
      bone.quaternion.copy(saved.quaternion);
      bone.scale.copy(saved.scale);
    }
  }

  private capturePreOverlayPose(): void {
    for (const [name, saved] of this.preOverlayPose) {
      const bone = this.bones.get(name);
      if (!bone) continue;
      saved.position.copy(bone.position);
      saved.quaternion.copy(bone.quaternion);
      saved.scale.copy(bone.scale);
    }
  }

  private syncCollisionPivots(): void {
    this.rig.bodyGroup.position.set(0, 0, 0);
    this.rig.bodyGroup.rotation.set(0, 0, 0);
    this.rig.bodyGroup.scale.set(1, 1, 1);
    this.rig.root.updateMatrixWorld(true);
    this.rig.bodyGroup.getWorldQuaternion(this.parentQuaternion).invert();

    const copyBone = (boneName: string, target: THREE.Group | null | undefined): void => {
      if (!target) return;
      const bone = this.bones.get(boneName);
      if (!bone) return;
      bone.getWorldPosition(this.syncPosition);
      this.rig.bodyGroup.worldToLocal(this.syncPosition);
      bone.getWorldQuaternion(this.syncQuaternion);
      target.position.copy(this.syncPosition);
      target.quaternion.copy(this.parentQuaternion).multiply(this.syncQuaternion);
    };
    copyBone('Head', this.rig.headGroup);
    copyBone('Shoulder.L', this.rig.leftArm);
    copyBone('Shoulder.R', this.rig.rightArm);
    copyBone('Hip.L', this.rig.leftLeg);
    copyBone('Hip.R', this.rig.rightLeg);
    copyBone('Tail_Base', this.rig.tail);
  }

  public update(frame: PyroclastRuntimeFrame): void {
    if (!this.hasReceivedFirstFrame) {
      this.previousGrounded = frame.grounded;
      this.lastJumpSequence = frame.jumpSequence;
      this.hasReceivedFirstFrame = true;
    }
    this.chooseAction(frame);
    this.limpBody.restore();
    this.restorePreOverlayPose();
    this.mixer.update(Math.max(0, frame.dt));
    const clipDuration = this.currentAction?.getClip().duration ?? 1;
    const clipProgress = this.currentAction
      ? THREE.MathUtils.clamp(this.currentAction.time / Math.max(0.001, clipDuration), 0, 1)
      : 0;
    this.capturePreOverlayPose();

    const targetOverlay = (frame.isGrabbed ? 0.88
      : frame.isGrabbing ? 0.90
        : frame.impactReactWeight > 0.03 ? 0.84
          : frame.attackActive || frame.specialActive ? 0.78
            : !frame.grounded ? 0.80
              : frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09) ? (frame.sprinting ? 0.82 : 0.72) : 0.44) * this.profile.overlayScale;
    this.overlayStrength = THREE.MathUtils.damp(this.overlayStrength, targetOverlay, 7, Math.max(0, frame.dt));
    applyPyroclastPerformance(this.bones, frame as PyroclastPerformanceFrame, clipProgress, this.overlayStrength);
    this.applySpeciesPersonalityAccent(frame);

    const activeWeight = frame.ragdollMode === 'balanced' ? 0.22
      : frame.ragdollMode === 'off_balance' || frame.ragdollMode === 'falling' ? 0.82
        : frame.ragdollMode === 'downed' ? 1 : 0.68;
    const addBoneRot = (name: string, x: number, y: number, z: number): void => {
      const bone = this.bones.get(name);
      if (!bone) return;
      bone.rotation.x += x * activeWeight;
      bone.rotation.y += y * activeWeight;
      bone.rotation.z += z * activeWeight;
    };
    addBoneRot('Spine_Lower', frame.ragdollPitch * 0.46, 0, frame.ragdollRoll * 0.34);
    addBoneRot('Spine_Upper', frame.ragdollPitch * 0.32, 0, frame.ragdollRoll * 0.42);
    addBoneRot('Head', frame.ragdollHeadPitch, 0, -frame.ragdollRoll * 0.18);
    addBoneRot('Shoulder.L', frame.ragdollLeftArmBrace * 0.34, 0, frame.ragdollRoll * 0.12);
    addBoneRot('UpperArm.L', frame.ragdollLeftArmBrace * 0.42, 0, frame.ragdollRoll * 0.16);
    addBoneRot('Shoulder.R', frame.ragdollRightArmBrace * 0.34, 0, -frame.ragdollRoll * 0.12);
    addBoneRot('UpperArm.R', frame.ragdollRightArmBrace * 0.42, 0, -frame.ragdollRoll * 0.16);
    addBoneRot('Hip.L', frame.ragdollLeftLegBend * 0.3, 0, frame.ragdollRoll * 0.08);
    addBoneRot('Knee.L', frame.ragdollLeftLegBend * 0.58, 0, 0);
    addBoneRot('Hip.R', frame.ragdollRightLegBend * 0.3, 0, -frame.ragdollRoll * 0.08);
    addBoneRot('Knee.R', frame.ragdollRightLegBend * 0.58, 0, 0);
    addBoneRot('Tail_Base', -frame.ragdollPitch * 0.22, 0, -frame.ragdollRoll * 0.2);

    const squashWeight = 0.7;
    this.visualRoot.scale.set(
      1 + (frame.squashX - 1) * squashWeight,
      1 + (frame.squashY - 1) * squashWeight,
      1 + (frame.squashZ - 1) * squashWeight,
    );
    this.limpBody.update(Math.max(0, frame.dt), frame.limpBody);
    this.syncCollisionPivots();
    this.previousGrounded = frame.grounded;
  }

  public getRubbleCarryAnchorBone(): THREE.Object3D | null {
    return this.bones.get('Chest') ?? this.bones.get('Spine_Upper') ?? null;
  }

  public getRightHandWorldPose(positionOut: THREE.Vector3, quaternionOut: THREE.Quaternion): boolean {
    const hand = this.hands.get('Hand.R');
    if (!hand) return false;
    hand.updateWorldMatrix(true, false);
    hand.getWorldPosition(positionOut);
    hand.getWorldQuaternion(quaternionOut);
    return true;
  }

  public getTwoHandWorldPosition(positionOut: THREE.Vector3): boolean {
    const left = this.hands.get('Hand.L');
    const right = this.hands.get('Hand.R');
    if (!left || !right) return false;
    left.updateWorldMatrix(true, false);
    right.updateWorldMatrix(true, false);
    left.getWorldPosition(this.leftHandWorld);
    right.getWorldPosition(this.rightHandWorld);
    positionOut.copy(this.leftHandWorld).add(this.rightHandWorld).multiplyScalar(0.5);
    positionOut.y += 0.08;
    return true;
  }

  public dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.visualRoot.children[0] ?? this.visualRoot);
    this.rig.root.remove(this.visualRoot);
    for (const material of this.ownedMaterials) material.dispose();
    this.actions.clear();
    this.clips.clear();
    this.bones.clear();
  }
}

export function isProductionGlbSpecies(speciesId: string): speciesId is ProductionGlbSpecies {
  return (
    speciesId === 'mecha_kong' ||
    speciesId === 'frost_yeti' ||
    speciesId === 'bramble_titan' ||
    speciesId === 'cyber_drake' ||
    speciesId === 'abyss_kraken'
  );
}

export const isStage12GlbSpecies = isProductionGlbSpecies;

export async function createProductionGlbRuntime(
  speciesId: ProductionGlbSpecies,
  rig: KaijuRig,
  skin?: { bodyTint?: string; accentHex?: string; emissiveHex?: string },
): Promise<ProductionGlbRuntimeController> {
  const asset = PRODUCTION_CHARACTER_ASSETS[speciesId];
  if (!asset) throw new Error(`Missing production asset manifest entry for ${speciesId}`);
  const gltf = await loadSpeciesGltf(asset.glbUrl);
  return new ProductionGlbRuntimeController(speciesId, rig, gltf, skin);
}
