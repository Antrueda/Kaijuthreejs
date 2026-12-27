import type { KaijuSpecies } from '../types';

export type ActiveRagdollMode = 'balanced' | 'off_balance' | 'falling' | 'downed' | 'recovering';

export interface ActiveRagdollState {
  mode: ActiveRagdollMode;
  balance: number;
  pitch: number;
  roll: number;
  pitchVelocity: number;
  rollVelocity: number;
  impactEnergy: number;
  pendingKnockdown: boolean;
  downTimer: number;
  recoveryTimer: number;
  recoveryRequested: boolean;
  wasGrounded: boolean;
  lastImpulseX: number;
  lastImpulseZ: number;
}

export interface ActiveRagdollStepInput {
  dt: number;
  grounded: boolean;
  horizontalSpeed: number;
  weight: number;
  speciesId: KaijuSpecies['speciesId'];
}

export interface ActiveRagdollPose {
  mode: ActiveRagdollMode;
  pitch: number;
  roll: number;
  headPitch: number;
  leftArmBrace: number;
  rightArmBrace: number;
  leftLegBend: number;
  rightLegBend: number;
  balance: number;
  enteredDowned: boolean;
  exitedDowned: boolean;
}

const SPECIES_STABILITY: Record<KaijuSpecies['speciesId'], number> = {
  pyroclast: 1.02,
  mecha_kong: 1.12,
  bramble_titan: 1.18,
  cyber_drake: 0.94,
  frost_yeti: 1.2,
  abyss_kraken: 0.9,
};

export function createActiveRagdollState(): ActiveRagdollState {
  return {
    mode: 'balanced', balance: 100, pitch: 0, roll: 0,
    pitchVelocity: 0, rollVelocity: 0, impactEnergy: 0,
    pendingKnockdown: false, downTimer: 0, recoveryTimer: 0,
    recoveryRequested: false, wasGrounded: true, lastImpulseX: 0, lastImpulseZ: 0,
  };
}

/** Convert a hit impulse into body torque and loss of balance. */
export function applyActiveRagdollImpulse(
  state: ActiveRagdollState,
  input: {
    directionX: number;
    directionY: number;
    directionZ: number;
    knockbackSpeed: number;
    damage: number;
    weight: number;
    speciesId: KaijuSpecies['speciesId'];
    contactPart?: string;
    forceKnockdown?: boolean;
  },
): void {
  const stability = SPECIES_STABILITY[input.speciesId] ?? 1;
  const massProtection = Math.sqrt(Math.max(60, input.weight) / 100);
  const energy = (Math.max(0, input.knockbackSpeed) * 0.72 + Math.max(0, input.damage) * 0.38) / (stability * massProtection);
  const horizontalLength = Math.hypot(input.directionX, input.directionZ) || 1;
  const localX = input.directionX / horizontalLength;
  const localZ = input.directionZ / horizontalLength;
  const hitHead = input.contactPart === 'head';
  const hitLeg = input.contactPart === 'left_leg' || input.contactPart === 'right_leg' || input.contactPart === 'lower';

  state.impactEnergy = Math.min(40, state.impactEnergy + energy);
  state.balance = Math.max(0, state.balance - energy * (hitHead ? 1.18 : hitLeg ? 1.28 : 0.94));
  state.pitchVelocity += THREE_SAFE_CLAMP(localZ * energy * 0.007, -0.9, 0.9) * (hitHead ? 1.22 : 1);
  state.rollVelocity += THREE_SAFE_CLAMP(-localX * energy * 0.009, -0.95, 0.95);
  state.lastImpulseX = localX;
  state.lastImpulseZ = localZ;

  if (input.forceKnockdown || energy >= 23 || (state.balance <= 12 && energy >= 13)) {
    state.pendingKnockdown = true;
  } else if (energy >= 7) {
    state.mode = 'off_balance';
  }
}

export function requestActiveRagdollRecovery(state: ActiveRagdollState): boolean {
  if (state.mode !== 'downed') return false;
  state.recoveryRequested = true;
  return true;
}

export function stepActiveRagdoll(
  state: ActiveRagdollState,
  input: ActiveRagdollStepInput,
): ActiveRagdollPose {
  const dt = Math.max(0, Math.min(0.05, input.dt));
  const wasDowned = state.mode === 'downed' || state.mode === 'recovering';
  let enteredDowned = false;
  let exitedDowned = false;
  const stability = SPECIES_STABILITY[input.speciesId] ?? 1;

  state.impactEnergy = Math.max(0, state.impactEnergy - dt * 8.5);
  if (!input.grounded) {
    if (state.pendingKnockdown || state.balance < 18) state.mode = 'falling';
  } else if (state.pendingKnockdown && state.mode !== 'downed' && state.mode !== 'recovering') {
    state.mode = 'downed';
    state.pendingKnockdown = false;
    state.downTimer = 1.28 + Math.min(0.52, state.impactEnergy * 0.012);
    state.pitch = Math.sign(state.lastImpulseZ || 1) * 0.95;
    state.roll = Math.sign(state.lastImpulseX || 1) * 0.28;
    state.pitchVelocity = 0;
    state.rollVelocity = 0;
    enteredDowned = true;
  }

  if (state.mode === 'downed') {
    state.downTimer = Math.max(0, state.downTimer - dt);
    if (state.downTimer <= 0 || state.recoveryRequested) {
      state.mode = 'recovering';
      state.recoveryTimer = state.recoveryRequested ? 0.42 : 0.68;
      state.recoveryRequested = false;
    }
  } else if (state.mode === 'recovering') {
    state.recoveryTimer = Math.max(0, state.recoveryTimer - dt);
    const progress = 1 - state.recoveryTimer / 0.68;
    state.pitch = THREE_SAFE_LERP(state.pitch, 0, Math.min(1, dt * (3.5 + progress * 5)));
    state.roll = THREE_SAFE_LERP(state.roll, 0, Math.min(1, dt * (3.5 + progress * 5)));
    if (state.recoveryTimer <= 0) {
      state.mode = 'balanced';
      state.balance = Math.max(55, state.balance);
      state.pitch = 0;
      state.roll = 0;
      state.pitchVelocity = 0;
      state.rollVelocity = 0;
      state.impactEnergy = 0;
      exitedDowned = true;
    }
  } else {
    const spring = state.mode === 'falling' ? 2.6 : 7.8 * stability;
    const damping = state.mode === 'falling' ? 2.1 : 5.2;
    const movementCounter = Math.min(1, input.horizontalSpeed / 9);
    state.pitchVelocity += (-state.pitch * spring - state.pitchVelocity * damping) * dt;
    state.rollVelocity += (-state.roll * spring - state.rollVelocity * damping) * dt;
    state.pitch += state.pitchVelocity * dt;
    state.roll += state.rollVelocity * dt;
    state.pitch = THREE_SAFE_CLAMP(state.pitch, -1.15, 1.15);
    state.roll = THREE_SAFE_CLAMP(state.roll, -0.82, 0.82);

    if (state.mode === 'falling' && input.grounded && state.balance < 22) {
      state.pendingKnockdown = true;
    } else if (state.mode === 'falling' && input.grounded && state.balance >= 22) {
      state.mode = 'off_balance';
    } else if (state.mode === 'off_balance' && Math.abs(state.pitch) < 0.08 && Math.abs(state.roll) < 0.08 && state.impactEnergy < 1.5) {
      state.mode = 'balanced';
      state.balance = Math.min(100, state.balance + dt * (5.5 + movementCounter * 3));
    } else if (state.mode === 'balanced') {
      state.balance = Math.min(100, state.balance + dt * 7.5);
    }
    if (input.grounded) state.balance = Math.min(100, state.balance + dt * 1.2);
  }

  state.wasGrounded = input.grounded;
  const downedWeight = state.mode === 'downed' ? 1 : state.mode === 'recovering' ? 1 - state.recoveryTimer / 0.68 : 0;
  const brace = state.mode === 'off_balance' || state.mode === 'falling' ? Math.min(1, state.impactEnergy / 18) : 0;
  const pose: ActiveRagdollPose = {
    mode: state.mode,
    pitch: state.pitch + downedWeight * 0.72,
    roll: state.roll + downedWeight * 0.18,
    headPitch: -state.pitch * 0.34 - downedWeight * 0.18,
    leftArmBrace: -brace * (state.lastImpulseX >= 0 ? 0.72 : 0.38) - downedWeight * 0.2,
    rightArmBrace: -brace * (state.lastImpulseX < 0 ? 0.72 : 0.38) - downedWeight * 0.2,
    leftLegBend: brace * 0.42 + downedWeight * 0.58,
    rightLegBend: brace * 0.36 + downedWeight * 0.52,
    balance: state.balance,
    enteredDowned,
    exitedDowned,
  };
  return pose;
}

function THREE_SAFE_CLAMP(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function THREE_SAFE_LERP(a: number, b: number, alpha: number): number {
  return a + (b - a) * alpha;
}
