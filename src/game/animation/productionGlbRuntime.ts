import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { KaijuRig } from '../kaijuModels';
import { PRODUCTION_CHARACTER_ASSETS } from '../models/productionAssetManifest';
import { applyPyroclastPerformance, type PyroclastPerformanceFrame } from './pyroclastPerformance';
import type { PyroclastRuntimeFrame } from './pyroclastRuntime';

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
  idleLean: number;
  sprintLean: number;
  headCounter: number;
  tailWaveAmp: number;
  tailWaveFreq: number;
  wingFlapAmp?: number;
  armSwayAmp: number;
  overlayScale: number;
}

const SPECIES_OVERLAY_PROFILES: Record<ProductionGlbSpecies, SpeciesOverlayProfile> = {
  mecha_kong: { idleLean: 0.06, sprintLean: 0.14, headCounter: -0.06, tailWaveAmp: 0.06, tailWaveFreq: 2.2, armSwayAmp: 0.08, overlayScale: 0.92 },
  frost_yeti: { idleLean: 0.08, sprintLean: 0.12, headCounter: -0.05, tailWaveAmp: 0.08, tailWaveFreq: 2.4, armSwayAmp: 0.10, overlayScale: 0.96 },
  bramble_titan: { idleLean: 0.03, sprintLean: 0.08, headCounter: -0.03, tailWaveAmp: 0.05, tailWaveFreq: 1.8, armSwayAmp: 0.06, overlayScale: 0.85 },
  cyber_drake: { idleLean: 0.14, sprintLean: 0.24, headCounter: -0.14, tailWaveAmp: 0.14, tailWaveFreq: 4.2, wingFlapAmp: 0.16, armSwayAmp: 0.05, overlayScale: 0.98 },
  abyss_kraken: { idleLean: 0.05, sprintLean: 0.12, headCounter: -0.04, tailWaveAmp: 0.20, tailWaveFreq: 3.6, armSwayAmp: 0.13, overlayScale: 1.0 },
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
  private readonly baseMaterialStates: Array<{ mat: THREE.MeshStandardMaterial; emissiveHex: number; emissiveIntensity: number }> = [];
  private readonly rig: KaijuRig;
  private readonly bones = new Map<string, THREE.Object3D>();
  private readonly preOverlayPose = new Map<string, { position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }>();
  private currentKey = '';
  private currentAction: THREE.AnimationAction | null = null;
  private oneShotActive = false;
  private oneShotFinished = false;
  private previousGrounded = true;
  private jumpTakeoffActive = false;
  private attackProgressPrevious = 0;
  private lastJumpSequence = 0;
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

    this.mixer = new THREE.AnimationMixer(clonedScene);
    this.mixer.addEventListener('finished', (event) => {
      if (event.action === this.currentAction) this.oneShotFinished = true;
    });
    for (const clip of source.animations) {
      this.clips.set(clip.name, clip);
      this.actions.set(clip.name, this.mixer.clipAction(clip));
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
    const std = cloned as THREE.MeshStandardMaterial;
    if (skin) {
      if (std.color && skin.bodyTint) std.color.multiply(new THREE.Color(skin.bodyTint));
      if (std.emissive && skin.emissiveHex && std.emissiveIntensity > 0.25) {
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

  private play(name: string, loop: boolean, timeScale = 1, forceRestart = false): void {
    const clampedRate = THREE.MathUtils.clamp(timeScale, 0.78, 1.72);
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
      next.crossFadeFrom(previous, blend, false);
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

  private chooseAction(frame: PyroclastRuntimeFrame): void {
    const justLeftGround = this.previousGrounded && !frame.grounded;
    const justLanded = !this.previousGrounded && frame.grounded;
    const jumpTriggered = frame.jumpSequence !== this.lastJumpSequence;
    this.lastJumpSequence = frame.jumpSequence;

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
      if (this.currentKey !== this.clip('Hit_Launched')) this.play(this.clip('Hit_Launched'), true, 0.78);
      return;
    }
    if (frame.combatState === 'GETTING_UP') {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Jump_Land')) this.playOneShotForDuration(this.clip('Jump_Land'), 0.68);
      return;
    }
    if (frame.isGrabbed) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Grabbed_Struggle')) this.play(this.clip('Grabbed_Struggle'), true, 1.0);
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

    const label = frame.moveLabel.toLowerCase();
    if (frame.attackActive && (label.includes('lanzamiento') || label.includes('roca lanzada'))) {
      const name = label.includes('roca') ? this.clip('Rubble_Throw') : this.clip('Grab_Throw');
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

    if (!frame.grounded && (frame.combatState === 'LAUNCHED' || frame.combatState === 'HITSTUN' || frame.combatState === 'SHIELD_BROKEN')) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Hit_Launched')) this.play(this.clip('Hit_Launched'), true, 1.0);
      return;
    }

    if (frame.combatState === 'HITSTUN' || frame.combatState === 'STAGGERED' || frame.combatState === 'SHIELD_BROKEN') {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== this.clip('Hit_Recoil')) this.play(this.clip('Hit_Recoil'), false, 1.0, true);
      return;
    }

    if (frame.taunting || frame.attackPose === 'taunt') {
      if (this.currentKey !== this.clip('Roar_Threat')) this.play(this.clip('Roar_Threat'), false, 1.0, true);
      return;
    }

    if (frame.attackActive) {
      this.jumpTakeoffActive = false;
      const useEruption = label.includes('erupci') || label.includes('terremoto') || label.includes('ventisca') || label.includes('raíc') || label.includes('marea');
      const name = frame.specialActive
        ? this.clip(useEruption ? 'Special_Tectonic_Eruption' : 'Special_Magma_Meteor')
        : this.clip(attackSuffix(frame.attackPose));
      const restarted = frame.attackProgress + 0.18 < this.attackProgressPrevious;
      if (this.currentKey !== name || restarted) {
        const nominal = this.clips.get(name)?.duration ?? 0.72;
        const desired = THREE.MathUtils.clamp(frame.attackDuration * 1.08, 0.28, nominal);
        this.play(name, false, nominal / Math.max(0.24, desired), true);
      }
      this.attackProgressPrevious = frame.attackProgress;
      return;
    }
    this.attackProgressPrevious = 0;

    if (this.oneShotActive && !this.oneShotFinished && !justLeftGround && !justLanded) return;
    if (this.oneShotActive && this.oneShotFinished) this.oneShotActive = false;

    if (justLanded) {
      this.jumpTakeoffActive = false;
      this.play(this.clip('Jump_Land'), false, 1.0, true);
      return;
    }
    if (!frame.grounded) {
      if (jumpTriggered || justLeftGround) {
        this.jumpTakeoffActive = true;
        this.play(this.clip('Jump_Takeoff'), false, 1.0, true);
        return;
      }
      if (this.jumpTakeoffActive && !this.oneShotFinished) return;
      this.jumpTakeoffActive = false;
      this.play(this.clip('Jump_Air'), true, 1.0);
      return;
    }
    this.jumpTakeoffActive = false;

    const moving = frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09);
    if (moving && frame.sprinting) {
      const rate = THREE.MathUtils.clamp(frame.horizontalSpeed / Math.max(1, frame.walkSpeed * 1.52), 0.94, 1.28);
      this.play(this.clip('Gait_Sprint'), true, rate);
    } else if (moving) {
      const rate = THREE.MathUtils.clamp(frame.horizontalSpeed / Math.max(1, frame.walkSpeed), 0.86, 1.18);
      this.play(this.clip('Gait_Heavy_Walk'), true, rate);
    } else {
      this.play(this.clip('Idle_Threat'), true, 1);
    }
  }

  private applySpeciesPersonalityAccent(frame: PyroclastRuntimeFrame): void {
    const t = frame.timeSeconds;
    const p = this.profile;
    const moving = frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09);
    const isDodging = frame.combatState === 'DODGING';
    const lean = moving && frame.sprinting ? p.sprintLean * 1.45 : p.idleLean;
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
        const fidgetWindow = Math.max(0, Math.sin(t * 0.55));
        const idleActive = !moving && !frame.attackActive && !frame.isGrabbing && frame.grounded;
        const headLook = idleActive ? Math.sin(t * 1.15) * 0.16 * fidgetWindow : Math.sin(t * 1.9) * 0.03;
        const chestBreath = idleActive ? Math.sin(t * 2.1) * 0.045 : 0;
        const sprintPump = moving && frame.sprinting ? Math.sin(frame.gaitPhase * 2) * 0.07 : 0;
        addRot('Spine_Upper', lean * 0.65 + chestBreath + sprintPump, idleActive ? Math.sin(t * 0.9) * 0.07 * fidgetWindow : 0, 0);
        addRot('Neck', p.headCounter * 0.55, headLook * 0.45, 0);
        addRot('Head', p.headCounter * 0.45 - chestBreath * 0.6, headLook, idleActive ? Math.sin(t * 0.72) * 0.05 * fidgetWindow : 0);

        if (idleActive) {
          if (this.speciesId === 'frost_yeti') {
            // Chest puff + arctic threat sway
            const thump = Math.max(0, Math.sin(t * 4.4)) * fidgetWindow * 0.16;
            addRot('Shoulder.L', -thump, 0, 0.08 * fidgetWindow);
            addRot('Shoulder.R', -thump, 0, -0.08 * fidgetWindow);
          } else if (this.speciesId === 'bramble_titan') {
            // Slow living canopy sway
            const sway = Math.sin(t * 1.05) * 0.06;
            addRot('Spine_Lower', 0, 0, sway);
            addRot('Chest', 0, sway * 0.9, -sway * 0.5);
          } else if (this.speciesId === 'mecha_kong') {
            // Hydraulic shoulder lock check
            const vent = Math.max(0, Math.sin(t * 2.6)) * fidgetWindow * 0.11;
            addRot('Shoulder.L', 0, -vent, -vent * 0.6);
            addRot('Shoulder.R', 0, vent, vent * 0.6);
          } else if (this.speciesId === 'abyss_kraken') {
            // Undulating mantle/neck rhythm
            addRot('Spine_Upper', Math.sin(t * 2.4) * 0.05, Math.cos(t * 1.8) * 0.08, 0);
          }
        }
      }
    }

    const tailBoost = isDodging ? 1.65 : moving && frame.sprinting ? 1.45 : 1.0;
    const waveFreq = p.tailWaveFreq * (moving && frame.sprinting ? 1.35 : 1.0);
    const wave = Math.sin(t * waveFreq);
    addRot('Tail_01', 0, wave * p.tailWaveAmp * 0.65 * tailBoost, 0);
    addRot('Tail_02', 0, Math.sin(t * waveFreq - 0.65) * p.tailWaveAmp * tailBoost, 0);
    addRot('Tail_03', 0, Math.sin(t * waveFreq - 1.25) * p.tailWaveAmp * 1.15 * tailBoost, 0);

    if (p.wingFlapAmp) {
      const freq = isDodging ? 11.0 : !frame.grounded ? 8.2 : frame.sprinting ? 7.2 : 2.8;
      const amp = isDodging ? p.wingFlapAmp * 1.7 : !frame.grounded ? p.wingFlapAmp * 1.65 : p.wingFlapAmp * (frame.sprinting ? 1.25 : 0.65);
      const flap = Math.sin(t * freq) * amp;
      addRot('Shoulder.L', 0, 0, flap);
      addRot('Shoulder.R', 0, 0, -flap);
    } else if (!frame.attackActive && !frame.isGrabbing && !isDodging) {
      const swayMult = moving && frame.sprinting ? 1.65 : 1.0;
      const sway = Math.sin(t * (moving && frame.sprinting ? 5.2 : 2.8)) * p.armSwayAmp * swayMult;
      addRot('Forearm.L', -Math.abs(sway) * 0.45, sway * 0.35, 0);
      addRot('Forearm.R', -Math.abs(sway) * 0.45, -sway * 0.35, 0);
    }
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
    this.syncCollisionPivots();
    this.previousGrounded = frame.grounded;
  }

  public getRubbleCarryAnchorBone(): THREE.Object3D | null {
    return this.bones.get('Chest') ?? this.bones.get('Spine_Upper') ?? null;
  }

  public getRightHandWorldPose(positionOut: THREE.Vector3, quaternionOut: THREE.Quaternion): boolean {
    const hand = this.bones.get('Hand.R');
    if (!hand) return false;
    hand.updateWorldMatrix(true, false);
    hand.getWorldPosition(positionOut);
    hand.getWorldQuaternion(quaternionOut);
    return true;
  }

  public getTwoHandWorldPosition(positionOut: THREE.Vector3): boolean {
    const left = this.bones.get('Hand.L');
    const right = this.bones.get('Hand.R');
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
