import { planStrikeClip } from '../combat/strikeTiming';
import * as THREE from 'three';
import { SkinDamage } from '../render/skinDamage';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { KaijuRig } from '../kaijuModels';
import { LimpBody, type LimpBodyFrame } from './limpBody';
import type { CombatState } from '../types';
import { applyPyroclastPerformance, type PyroclastPerformanceFrame } from './pyroclastPerformance';

type AttackPose = 'jab' | 'cross' | 'finisher' | 'uppercut' | 'sweep' | 'lunge' | 'airspin' | 'meteor' | 'heavy' | 'recovery' | 'grab' | 'taunt' | 'none';

export interface PyroclastRuntimeFrame {
  dt: number;
  combatState: CombatState;
  grounded: boolean;
  horizontalSpeed: number;
  walkSpeed: number;
  sprinting: boolean;
  /** Wings open and jump held (Cyber-Drake). */
  gliding?: boolean;
  /** Plunging behind a downward blow. */
  diving?: boolean;
  /** Set once the match is over: clip that shows who won. */
  matchOutcome?: 'Victory' | 'Defeat' | null;
  verticalSpeed: number;
  dodgeSide: -1 | 1;
  dodgeDirection: 'left' | 'right' | 'forward' | 'backward';
  jumpSequence: number;
  attackPose: AttackPose;
  attackProgress: number;
  attackDuration: number;
  attackActive: boolean;
  taunting: boolean;
  squashX: number;
  squashY: number;
  squashZ: number;
  timeSeconds: number;
  gaitPhase: number;
  localVelocityX: number;
  localVelocityZ: number;
  attackSide: number;
  specialActive: boolean;
  /** Clip suffix that replaces the one of attackPose. */
  attackClip: string | null;
  attackSequence: number;
  strikeDelay: number;
  moveLabel: string;
  isGrabbing: boolean;
  isGrabbed: boolean;
  ragdollMode: 'balanced' | 'off_balance' | 'falling' | 'downed' | 'recovering';
  ragdollPitch: number;
  ragdollRoll: number;
  ragdollHeadPitch: number;
  ragdollLeftArmBrace: number;
  ragdollRightArmBrace: number;
  ragdollLeftLegBend: number;
  ragdollRightLegBend: number;
  grabProgress: number;
  grabTargetPart: string | null;
  grabContactSide: -1 | 1;
  carryingRubble: boolean;
  landingRecovery: number;
  impactReactWeight: number;
  impactZone: 'head' | 'torso' | 'lower';
  impactSide: -1 | 1;
  limpBody: LimpBodyFrame;
}

let sharedGltfPromise: Promise<GLTF> | null = null;
const ASSET_URL = '/assets/kaiju/pyroclast/pyroclast_optimized.glb';
const clampProgress = (value: number): number => THREE.MathUtils.clamp(value, 0, 1);

function loadSharedGltf(): Promise<GLTF> {
  if (!sharedGltfPromise) {
    sharedGltfPromise = new GLTFLoader().loadAsync(ASSET_URL).catch((error: unknown) => {
      sharedGltfPromise = null;
      throw error;
    });
  }
  return sharedGltfPromise!;
}

/** What a plunge shows: the blow first (null), then the fall, then the crash into the floor. */
export function diveStage(frame: PyroclastRuntimeFrame, wasDiving: boolean): 'fall' | 'crash' | null {
  if (frame.combatState !== 'NORMAL' || frame.carryingRubble || frame.isGrabbing) return null;
  if (frame.grounded) return wasDiving ? 'crash' : null;
  const blowShowing = frame.attackActive && frame.attackProgress * frame.attackDuration < frame.strikeDelay + 0.06;
  return frame.diving && !blowShowing ? 'fall' : null;
}

/** The clip for a blow, by where it lands and the side struck. */
export function hitClip(frame: PyroclastRuntimeFrame): string {
  const zone = { head: 'Hit_Head_L', torso: 'Hit_Recoil', lower: 'Hit_Low_L' }[frame.impactZone];
  return frame.impactSide < 0 ? zone : `${zone.replace(/_L$/, '')}_R`;
}

/**
 * A blow that does not send the kaiju flying: start its reaction, or let it finish.
 * It goes on after the stun, through the short hop, until the player does something else.
 */
export function hitReaction(
  frame: PyroclastRuntimeFrame, newHit: boolean, showing: boolean, progress: number, jumped: boolean,
): 'start' | 'hold' | null {
  if (frame.combatState === 'HITSTUN') {
    if (newHit) return frame.verticalSpeed < 8 ? 'start' : null;
    return showing ? 'hold' : frame.grounded ? 'start' : null;
  }
  // Forwards only: right after landing it still slides back from the blow.
  const walksOff = frame.grounded && progress > 0.4 && frame.localVelocityZ > frame.walkSpeed * 0.45;
  return showing && progress < 1 && frame.combatState === 'NORMAL' && !frame.attackActive && !frame.taunting &&
    !frame.diving && !jumped && !walksOff ? 'hold' : null;
}

function clipNameForAttack(pose: AttackPose): string {
  switch (pose) {
    case 'jab': return 'Pyroclast_Attack_Jab';
    case 'cross': return 'Pyroclast_Attack_Claw_Cross';
    case 'finisher': return 'Pyroclast_Attack_Finisher';
    case 'uppercut': return 'Pyroclast_Attack_Uppercut';
    case 'sweep': return 'Pyroclast_Attack_Tail_Sweep';
    case 'lunge': return 'Pyroclast_Attack_Lunge';
    case 'airspin': return 'Pyroclast_Attack_Airspin';
    case 'meteor': return 'Pyroclast_Special_Magma_Meteor';
    case 'heavy': return 'Pyroclast_Attack_Heavy_Slam';
    case 'recovery': return 'Pyroclast_Air_Recovery';
    case 'grab': return 'Pyroclast_Grab_Reach';
    case 'taunt': return 'Pyroclast_Roar_Threat';
    default: return 'Pyroclast_Attack_Claw_Cross';
  }
}
function hideProceduralMeshes(bodyGroup: THREE.Group): void {
  bodyGroup.traverse((object) => {
    const candidate = object as THREE.Mesh;
    if (!candidate.isMesh || candidate.userData.keepVisibleWithPyroclast) return;
    candidate.visible = false;
  });
}

export class PyroclastRuntimeController {
  public readonly visualRoot: THREE.Group;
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
  private readonly syncPosition = new THREE.Vector3();
  private readonly syncQuaternion = new THREE.Quaternion();
  private readonly parentQuaternion = new THREE.Quaternion();
  private readonly leftHandWorld = new THREE.Vector3();
  private readonly rightHandWorld = new THREE.Vector3();
  private lastJumpSequence = 0;
  private lastImpactWeight = 0;
  private hasReceivedFirstFrame = false;
  private overlayStrength = 0;
  private glow = 1;

  constructor(rig: KaijuRig, source: GLTF, skin?: { bodyTint?: string; accentHex?: string; emissiveHex?: string }) {
    this.rig = rig;
    this.visualRoot = new THREE.Group();
    this.visualRoot.name = 'Pyroclast_11F_RuntimeVisual';
    this.damage = new SkinDamage('Pyroclast');
    const clonedScene = cloneSkeleton(source.scene);
    clonedScene.name = 'Pyroclast_11F_SkinnedModel';
    clonedScene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((material) => this.cloneMaterial(material, skin));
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
    const jointNames = [
      'Pelvis', 'Spine_Lower', 'Spine_Upper', 'Chest', 'Neck', 'Head', 'Jaw',
      'Shoulder.L', 'UpperArm.L', 'Forearm.L', 'Hand.L', 'Finger1.L', 'Finger2.L', 'Finger3.L',
      'Hip.L', 'Knee.L', 'Ankle.L', 'Toe1.L', 'Toe2.L', 'Toe3.L',
      'Shoulder.R', 'UpperArm.R', 'Forearm.R', 'Hand.R', 'Finger1.R', 'Finger2.R', 'Finger3.R',
      'Hip.R', 'Knee.R', 'Ankle.R', 'Toe1.R', 'Toe2.R', 'Toe3.R',
      'Tail_Base', 'Tail_01', 'Tail_02', 'Tail_03', 'Tail_04', 'Tail_Tip',
    ];
    // GLTFLoader drops the dot from node names ("Hand.R" is "HandR" in the scene).
    // shortcut: the additive layer below still only reaches the central bones; its limb accents were
    // tuned without ever being visible, so enable them only together with a visual review.
    for (const name of ['Hand.L', 'Hand.R']) {
      const hand = clonedScene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
      if (hand) this.hands.set(name, hand);
    }
    for (const name of jointNames) {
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
    this.play('Pyroclast_Idle_Threat', true, 1, true);
    this.visualRoot.scale.set(1, 1, 1);
    this.syncCollisionPivots();
  }

  private cloneMaterial(material: THREE.Material, skin?: { bodyTint?: string; accentHex?: string; emissiveHex?: string }): THREE.Material {
    const cloned = material.clone();
    this.ownedMaterials.push(cloned);
    this.damage.apply(cloned);
    const standard = cloned as THREE.MeshStandardMaterial;
    if (skin) {
      if (standard.color && skin.bodyTint) standard.color.multiply(new THREE.Color(skin.bodyTint));
      if (standard.emissive?.getHex() && skin.emissiveHex && !material.name.includes('Eyes')) {
        standard.emissive.set(skin.emissiveHex);
      }
    }
    if (standard.emissive) {
      this.baseMaterialStates.push({
        mat: standard,
        emissiveHex: standard.emissive.getHex(),
        emissiveIntensity: standard.emissiveIntensity ?? 1,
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

  /** Hit flash, respawn blink and, as `glow`, how hot the lava in the cracks is (1 is its usual light). */
  public setSurfaceFeedback(hitFlash: boolean, respawnInvuln: boolean, elapsedTime: number, glow = 1): void {
    this.glow = THREE.MathUtils.lerp(this.glow, glow, 0.08);
    const lava = this.glow * (1 + 0.09 * this.glow * Math.sin(elapsedTime * 7));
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
        state.mat.emissiveIntensity = state.emissiveIntensity * lava;
      }
    }
  }

  private play(name: string, loop: boolean, timeScale = 1, forceRestart = false, startTime = 0, maxBlend = Infinity): void {
    const clampedRate = THREE.MathUtils.clamp(timeScale, name.includes('Gait_') ? 0.5 : 0.78, 1.72);
    if (!forceRestart && this.currentKey === name) {
      // Gait calls arrive every frame. Update the active loop rate in place so
      // its foot cadence follows real movement speed instead of freezing at
      // the speed captured when the clip first started.
      this.currentAction?.setEffectiveTimeScale(clampedRate);
      return;
    }
    const next = this.actions.get(name);
    if (!next) return;
    const previous = this.currentAction;
    const previousClip = previous?.getClip();
    const preserveGaitPhase = Boolean(
      previous && loop && (name.includes('Gait_') && this.currentKey.includes('Gait_')) && previousClip,
    );
    const normalizedPhase = preserveGaitPhase && previousClip
      ? ((previous!.time % previousClip.duration) + previousClip.duration) % previousClip.duration / previousClip.duration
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
      const isLocomotionTransition = name.includes('Gait_') || this.currentKey.includes('Gait_');
      const effectiveClipDuration = next.getClip().duration / Math.max(0.78, clampedRate);
      const blendSeconds = isLocomotionTransition
        ? 0.22
        : THREE.MathUtils.clamp(effectiveClipDuration * (loop ? 0.22 : 0.18), 0.09, 0.18);
      next.crossFadeFrom(previous, Math.min(blendSeconds, maxBlend), false);
    }
    this.currentAction = next;
    this.currentKey = name;
    this.oneShotActive = !loop;
    this.oneShotFinished = false;
  }

  private playOneShotForDuration(name: string, duration: number): void {
    const clip = this.clips.get(name);
    const nominalDuration = clip?.duration ?? duration;
    const rate = nominalDuration / Math.max(0.24, duration * 1.08);
    this.play(name, false, THREE.MathUtils.clamp(rate, 0.78, 1.72), true);
  }

  private playStrike(frame: PyroclastRuntimeFrame): void {
    this.jumpTakeoffActive = false;
    const suffix = frame.attackClip ?? clipNameForAttack(frame.attackPose).replace('Pyroclast_', '');
    const attackName = `Pyroclast_${suffix}`;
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
      const dodgeNames = {
        left: 'Pyroclast_Dodge_Left', right: 'Pyroclast_Dodge_Right',
        forward: 'Pyroclast_Dodge_Forward', backward: 'Pyroclast_Dodge_Backward',
      };
      const dodgeName = dodgeNames[frame.dodgeDirection];
      if (this.currentKey !== dodgeName) this.play(dodgeName, false, 1.38, true);
      return;
    }

    // Active Ragdoll states interrupt locomotion clips and expose the full body
    // to the additive balance/recovery overlay below.
    if (frame.combatState === 'KNOCKED_DOWN') {
      this.jumpTakeoffActive = false;
      this.play('Pyroclast_Hit_Launched', true);
      // On the ground only a slow stir is left of the flailing.
      this.currentAction?.setEffectiveTimeScale(0.2);
      return;
    }
    if (frame.combatState === 'GETTING_UP') {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== 'Pyroclast_Get_Up') this.playOneShotForDuration('Pyroclast_Get_Up', 0.68);
      return;
    }

    // Victim state has priority over a stale attack timer: never let an interrupted
    // move continue playing while the fighter is being held by another Kaiju.
    if (frame.isGrabbed) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== 'Pyroclast_Grabbed_Struggle') {
        this.play('Pyroclast_Grabbed_Struggle', true, 1.0);
      }
      return;
    }

    const stage = diveStage(frame, this.wasDiving);
    this.wasDiving = Boolean(frame.diving);
    if (stage) {
      this.jumpTakeoffActive = false;
      if (stage === 'crash') this.play('Pyroclast_Dive_Land', false, 1.3, true, 0, 0.04);
      else this.play('Pyroclast_Dive', true, 1.0);
      return;
    }
    if (
      this.currentKey === 'Pyroclast_Dive_Land' && this.oneShotActive && !this.oneShotFinished && frame.grounded &&
      frame.combatState === 'NORMAL' && (!frame.attackActive || frame.attackSequence === this.lastAttackSequence)
    ) return;

    // A throw or slam starts while the rival is still held.
    if (frame.attackActive && frame.attackClip?.startsWith('Grab_')) {
      this.playStrike(frame);
      return;
    }
    // Start the reach/pickup action before the sustained grab/carry loop takes over.
    if (frame.attackActive && frame.attackPose === 'grab') {
      const pickup = frame.carryingRubble;
      const name = pickup ? 'Pyroclast_Pickup_Rubble' : 'Pyroclast_Grab_Reach';
      if (this.currentKey !== name) this.playOneShotForDuration(name, frame.attackDuration);
      return;
    }

    // Do not cut off the reach/pickup animation as soon as the state flips to
    // held/carrying. Let the authored one-shot complete, then transition into
    // the sustained hold/carry loop. This preserves contact and hand closure.
    const grabOneShotStillPlaying = this.oneShotActive && !this.oneShotFinished &&
      (this.currentKey === 'Pyroclast_Grab_Reach' || this.currentKey === 'Pyroclast_Pickup_Rubble');
    if (grabOneShotStillPlaying && (frame.isGrabbing || frame.carryingRubble)) return;

    if (frame.isGrabbing) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== 'Pyroclast_Grab_Hold') this.play('Pyroclast_Grab_Hold', true, 1.0);
      return;
    }

    if (frame.carryingRubble) {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== 'Pyroclast_Carry_Rubble') this.play('Pyroclast_Carry_Rubble', true, 1.0);
      return;
    }

    if (frame.attackActive && frame.moveLabel.toLowerCase().includes('roca lanzada')) {
      const throwName = 'Pyroclast_Rubble_Throw';
      const restarted = frame.attackProgress + 0.18 < this.attackProgressPrevious;
      if (this.currentKey !== throwName || restarted) this.playOneShotForDuration(throwName, frame.attackDuration);
      this.attackProgressPrevious = frame.attackProgress;
      return;
    }

    if (frame.attackActive && frame.attackPose === 'recovery') {
      this.jumpTakeoffActive = false;
      if (this.currentKey !== 'Pyroclast_Air_Recovery') {
        this.playOneShotForDuration('Pyroclast_Air_Recovery', frame.attackDuration);
      }
      return;
    }

    const showingHit = this.currentKey.includes('_Hit_') && !this.currentKey.endsWith('Hit_Launched');
    const hitProgress = showingHit && !this.oneShotFinished ? this.currentAction!.time / this.currentAction!.getClip().duration : 1;
    const reaction = hitReaction(frame, newHit, showingHit, hitProgress, jumpTriggered);
    if (reaction) {
      this.jumpTakeoffActive = false;
      if (reaction === 'start') this.play(`Pyroclast_${hitClip(frame)}`, false, 1, true, 0, 0.05);
      return;
    }

    if (!frame.grounded && (frame.combatState === 'LAUNCHED' || frame.combatState === 'HITSTUN' || frame.combatState === 'SHIELD_BROKEN')) {
      this.jumpTakeoffActive = false;
      this.play('Pyroclast_Hit_Launched', true, 1.0);
      return;
    }

    if (frame.grounded && (frame.combatState === 'SHIELDING' || frame.combatState === 'PARRYING')) {
      this.jumpTakeoffActive = false;
      this.play('Pyroclast_Guard', true, 1, false, 0, 0.08);
      return;
    }

    if (frame.combatState === 'STAGGERED' || frame.combatState === 'SHIELD_BROKEN') {
      this.jumpTakeoffActive = false;
      this.play('Pyroclast_Dizzy', true);
      return;
    }

    if (frame.taunting || frame.attackPose === 'taunt') {
      if (this.currentKey !== 'Pyroclast_Roar_Threat') this.play('Pyroclast_Roar_Threat', false, 1.0, true);
      return;
    }

    if (frame.attackActive) {
      this.playStrike(frame);
      return;
    }
    this.attackProgressPrevious = 0;

    if (this.oneShotActive && !this.oneShotFinished && !justLeftGround && !justLanded) return;
    if (this.oneShotActive && this.oneShotFinished) this.oneShotActive = false;

    if (justLanded) {
      this.jumpTakeoffActive = false;
      this.play('Pyroclast_Jump_Land', false, 1.0, true);
      return;
    }
    if (!frame.grounded) {
      if (jumpTriggered || justLeftGround) {
        this.jumpTakeoffActive = true;
        this.play('Pyroclast_Jump_Takeoff', false, 1.0, true);
        return;
      }
      if (this.jumpTakeoffActive && !this.oneShotFinished) return;
      this.jumpTakeoffActive = false;
      this.play('Pyroclast_Jump_Air', true, 1.0);
      return;
    }
    this.jumpTakeoffActive = false;

    const moving = frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09);
    if (moving) {
      // The clips plant the foot at the full walk or sprint speed, so the rate follows the real speed.
      const sprintSpeed = frame.walkSpeed * 1.62;
      if (frame.sprinting) this.play('Pyroclast_Gait_Sprint', true, frame.horizontalSpeed / sprintSpeed);
      else this.play('Pyroclast_Gait_Heavy_Walk', true, frame.horizontalSpeed / frame.walkSpeed);
    } else if (frame.matchOutcome) {
      this.play(`Pyroclast_${frame.matchOutcome}`, true);
    } else {
      this.play('Pyroclast_Idle_Threat', true, 1);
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

    const copyBoneTransform = (boneName: string, target: THREE.Group | null | undefined): void => {
      if (!target) return;
      const bone = this.bones.get(boneName);
      if (!bone) return;
      bone.getWorldPosition(this.syncPosition);
      this.rig.bodyGroup.worldToLocal(this.syncPosition);
      bone.getWorldQuaternion(this.syncQuaternion);
      target.position.copy(this.syncPosition);
      target.quaternion.copy(this.parentQuaternion).multiply(this.syncQuaternion);
    };
    copyBoneTransform('Head', this.rig.headGroup);
    copyBoneTransform('Shoulder.L', this.rig.leftArm);
    copyBoneTransform('Shoulder.R', this.rig.rightArm);
    copyBoneTransform('Hip.L', this.rig.leftLeg);
    copyBoneTransform('Hip.R', this.rig.rightLeg);
    copyBoneTransform('Tail_Base', this.rig.tail);
  }

  private getPerformanceOverlayStrength(frame: PyroclastRuntimeFrame): number {
    // Visible but bounded secondary motion: 11F's authored GLB remains the
    // pose source, while this layer adds weight transfer and follow-through.
    // Values are intentionally stronger than the first prototype pass, whose
    // 0.15-0.24 weights made connected body motion almost imperceptible.
    if (frame.isGrabbed) return 0.92;
    if (frame.isGrabbing) return 0.94;
    if (frame.impactReactWeight > 0.03) return 0.9;
    if (frame.carryingRubble) return 0.78;
    if (frame.specialActive) return 0.86;
    if (frame.attackActive) return 0.84;
    if (!frame.grounded) return 0.86;
    if (frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09)) {
      return frame.sprinting ? 0.9 : 0.78;
    }
    return 0.46;
  }

  public update(frame: PyroclastRuntimeFrame): void {
    if (!this.hasReceivedFirstFrame) {
      this.previousGrounded = frame.grounded;
      this.lastJumpSequence = frame.jumpSequence;
      this.hasReceivedFirstFrame = true;
    }
    this.chooseAction(frame);
    // Undo only last frame's additive layer so the mixer always evaluates from
    // its own authored pose. This prevents secondary motion accumulating drift.
    this.limpBody.restore();
    this.restorePreOverlayPose();
    // Advance the mixer exactly once. Gait speed is controlled by the action time scale;
    // do not also seek by gameplay phase, which would double-advance the walk/run cycle.
    this.mixer.update(Math.max(0, frame.dt));
    const clipDuration = this.currentAction?.getClip().duration ?? 1;
    const clipProgress = this.currentAction ? clampProgress(this.currentAction.time / Math.max(0.001, clipDuration)) : 0;
    // Snapshot the authored mixer pose BEFORE additive accents. Saving it afterwards
    // caused unkeyed joints to accumulate the overlay on every rendered frame.
    this.capturePreOverlayPose();
    // Apply the restrained, action-aware additive layer to the full skeleton.
    // It reconnects the pelvis/spine/limb/tail chain instead of excluding joints
    // merely because a clip keys them. Since the authored pose was captured
    // before this overlay, the correction is rebuilt from the mixer every frame.
    // Smooth the secondary layer across state changes. A hard strength switch
    // can make a limb pop even when the underlying GLB cross-fade is smooth.
    const targetOverlayStrength = this.getPerformanceOverlayStrength(frame);
    this.overlayStrength = THREE.MathUtils.damp(
      this.overlayStrength,
      targetOverlayStrength,
      frame.attackActive || frame.specialActive || frame.isGrabbing || frame.isGrabbed ? 9 : 5,
      Math.max(0, frame.dt),
    );
    applyPyroclastPerformance(
      this.bones,
      frame as PyroclastPerformanceFrame,
      clipProgress,
      this.overlayStrength,
    );
    const activeWeight = frame.ragdollMode === 'balanced' ? 0.22
      : frame.ragdollMode === 'off_balance' || frame.ragdollMode === 'falling' ? 0.82
        : frame.ragdollMode === 'downed' ? 1 : 0.68;
    const addBoneRotation = (name: string, x: number, y: number, z: number): void => {
      const bone = this.bones.get(name);
      if (!bone) return;
      bone.rotation.x += x * activeWeight;
      bone.rotation.y += y * activeWeight;
      bone.rotation.z += z * activeWeight;
    };
    addBoneRotation('Spine_Lower', frame.ragdollPitch * 0.46, 0, frame.ragdollRoll * 0.34);
    addBoneRotation('Spine_Upper', frame.ragdollPitch * 0.32, 0, frame.ragdollRoll * 0.42);
    addBoneRotation('Head', frame.ragdollHeadPitch, 0, -frame.ragdollRoll * 0.18);
    addBoneRotation('Shoulder.L', frame.ragdollLeftArmBrace * 0.34, 0, frame.ragdollRoll * 0.12);
    addBoneRotation('UpperArm.L', frame.ragdollLeftArmBrace * 0.42, 0, frame.ragdollRoll * 0.16);
    addBoneRotation('Shoulder.R', frame.ragdollRightArmBrace * 0.34, 0, -frame.ragdollRoll * 0.12);
    addBoneRotation('UpperArm.R', frame.ragdollRightArmBrace * 0.42, 0, -frame.ragdollRoll * 0.16);
    addBoneRotation('Hip.L', frame.ragdollLeftLegBend * 0.3, 0, frame.ragdollRoll * 0.08);
    addBoneRotation('Knee.L', frame.ragdollLeftLegBend * 0.58, 0, 0);
    addBoneRotation('Hip.R', frame.ragdollRightLegBend * 0.3, 0, -frame.ragdollRoll * 0.08);
    addBoneRotation('Knee.R', frame.ragdollRightLegBend * 0.58, 0, 0);
    addBoneRotation('Tail_Base', -frame.ragdollPitch * 0.22, 0, -frame.ragdollRoll * 0.2);

    const addExpressive = (name: string, x: number, y: number, z: number): void => {
      const bone = this.bones.get(name);
      if (!bone) return;
      bone.rotation.x += x;
      bone.rotation.y += y;
      bone.rotation.z += z;
    };
    const moving = frame.horizontalSpeed > Math.max(0.75, frame.walkSpeed * 0.09);
    const t = frame.timeSeconds;
    if (!frame.isGrabbed && frame.combatState !== 'KNOCKED_DOWN') {
      if (frame.combatState === 'DODGING') {
        const pitch = frame.dodgeDirection === 'forward' ? 0.44 : frame.dodgeDirection === 'backward' ? -0.34 : 0.16;
        const roll = frame.dodgeDirection === 'left' ? 0.34 : frame.dodgeDirection === 'right' ? -0.34 : 0;
        const twist = frame.dodgeDirection === 'left' ? -0.22 : frame.dodgeDirection === 'right' ? 0.22 : 0;
        addExpressive('Pelvis', pitch * 0.34, twist * 0.42, roll * 0.34);
        addExpressive('Spine_Lower', pitch * 0.42, twist * 0.35, roll * 0.42);
        addExpressive('Spine_Upper', pitch * 0.36, twist * 0.3, roll * 0.36);
        addExpressive('Head', -pitch * 0.5, -twist * 0.28, -roll * 0.22);
        addExpressive('Shoulder.L', -0.24, 0, roll * 0.3);
        addExpressive('Shoulder.R', -0.24, 0, -roll * 0.3);
      } else if (!moving && !frame.attackActive && !frame.isGrabbing && frame.grounded) {
        // Irregular glances, so the idle loop does not read as a loop.
        const headLook = Math.sin(t * 1.1) * 0.14 * Math.max(0, Math.sin(t * 0.58));
        addExpressive('Neck', 0, headLook * 0.6, 0);
        addExpressive('Head', 0, headLook, 0);
      }
    }
    // Keep impact squash readable but restrained on the skinned production model.
    // The legacy procedural rig retains the full physics-facing squash values.
    const squashWeight = 0.72;
    this.visualRoot.scale.set(
      1 + (frame.squashX - 1) * squashWeight,
      1 + (frame.squashY - 1) * squashWeight,
      1 + (frame.squashZ - 1) * squashWeight,
    );
    this.limpBody.update(Math.max(0, frame.dt), frame.limpBody);
    this.syncCollisionPivots();
    this.previousGrounded = frame.grounded;
  }

  /** Return the actual animated Hand.R bone for reach tests and hand-contact queries. */
  public getRightHandBone(): THREE.Object3D | null {
    return this.hands.get('Hand.R') ?? null;
  }

  /**
   * Return the animated chest frame used by the rubble carry attachment.
   * Hand.R is intentionally not used as the prop origin: its wrist is almost
   * one model unit to the character's right, which made a large boulder appear
   * outside the silhouette. The chest frame lets the palm meet the near-right
   * surface of a centered, forward-held boulder.
   */
  public getRubbleCarryAnchorBone(): THREE.Object3D | null {
    return this.bones.get('Chest') ?? this.bones.get('Spine_Upper') ?? null;
  }

  /** Read the animated production Hand.R bone in world space for physical attachments. */
  public getRightHandWorldPose(positionOut: THREE.Vector3, quaternionOut: THREE.Quaternion): boolean {
    const hand = this.hands.get('Hand.R');
    if (!hand) return false;
    hand.updateWorldMatrix(true, false);
    hand.getWorldPosition(positionOut);
    hand.getWorldQuaternion(quaternionOut);
    return true;
  }

  /** World-space midpoint between both animated palms for two-handed prop lifts. */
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

export async function createPyroclastRuntime(
  rig: KaijuRig,
  skin?: { bodyTint?: string; accentHex?: string; emissiveHex?: string },
): Promise<PyroclastRuntimeController> {
  const gltf = await loadSharedGltf();
  return new PyroclastRuntimeController(rig, gltf, skin);
}
