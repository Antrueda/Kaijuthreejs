import { emptyActionFrame, type PlayerActionFrame } from '../inputManager';

/**
 * Both browsers run the same fight, 60 steps a second, from the same two inputs per step.
 * An input travels as one integer and takes effect `delay` steps after it is pressed, so it
 * has time to arrive. A step whose rival input is missing waits.
 */
export const STEP = 1 / 60;
const STICK_STEPS = 15;
/** Steps between two comparisons of the fight's state. */
const CHECK_EVERY = 30;
const HEADER = 6;
const MAX_PACKET_INPUTS = 600;

const FLAGS = [
  'upHeld', 'downHeld', 'leftHeld', 'rightHeld', 'guardHeld', 'jumpHeld', 'runHeld', 'verticalHeld',
  'guardJustPressed', 'jumpJustPressed', 'attackJustPressed', 'heavyJustPressed', 'specialJustPressed',
  'verticalJustPressed', 'grabJustPressed', 'dodgeJustPressed', 'ultimateJustPressed', 'tauntJustPressed',
  'ultimateHeld',
] as const satisfies readonly (keyof PlayerActionFrame)[];

/** Mask of the presses, which last one step, as opposed to what is held down. */
const PRESSES = FLAGS.reduce((mask, name, i) => (name.endsWith('JustPressed') ? mask | (1 << (i + 10)) : mask), 0);

export function encodeInput(frame: PlayerActionFrame): number {
  const stick = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * STICK_STEPS) + STICK_STEPS;
  return FLAGS.reduce(
    (bits, name, i) => (frame[name] ? bits | (1 << (i + 10)) : bits),
    stick(frame.moveX) | (stick(frame.moveZ) << 5)
  );
}

export function decodeInput(bits: number): PlayerActionFrame {
  const frame = emptyActionFrame();
  frame.moveX = Math.min(1, ((bits & 31) - STICK_STEPS) / STICK_STEPS);
  frame.moveZ = Math.min(1, (((bits >> 5) & 31) - STICK_STEPS) / STICK_STEPS);
  FLAGS.forEach((name, i) => { frame[name] = Boolean(bits & (1 << (i + 10))); });
  return frame;
}

const NO_INPUT = encodeInput(emptyActionFrame());

/** Small seeded generator (mulberry32), so both sides roll the same items and arena events. */
export function seededRandom(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Steps an input waits: the one-way trip plus a margin for uneven arrival. */
export function delayForPing(pingMs: number): number {
  return Math.max(2, Math.min(12, Math.ceil(pingMs / 2 / (STEP * 1000) + 1.5)));
}

export class Lockstep {
  /** Next step to run. */
  public frame = 0;
  public stalled = false;
  public stalledSteps = 0;
  /** The two fights stopped matching, and stayed so for two checks in a row. */
  public diverged = false;
  private readonly inputs: [Map<number, number>, Map<number, number>] = [new Map(), new Map()];
  private sentUpTo: number;
  private receivedUpTo: number;
  private rivalHasUpTo: number;
  private rivalLead = 0;
  private accumulator = 0;
  /** Presses made while the fight was frozen by a hit, kept for the next live step. */
  private readonly heldPresses: [number, number] = [0, 0];
  private readonly checks = new Map<number, number>();
  private lastCheck: [number, number] = [-1, 0];
  private mismatches = 0;
  private lastRivalCheck = 0;

  constructor(
    private readonly matchId: number,
    public readonly localSlot: 0 | 1,
    public readonly delay: number,
    private readonly send: (packet: Int32Array) => void,
    private readonly getPingMs: () => number = () => 0
  ) {
    this.sentUpTo = this.receivedUpTo = this.rivalHasUpTo = delay - 1;
    for (let i = 0; i < delay; i++) this.inputs.forEach((queue) => queue.set(i, NO_INPUT));
  }

  /** How many steps this screen refresh owes. The side that is ahead runs up to 10 % slower until both are level. */
  public stepsDue(seconds: number): number {
    const lead = this.frame - (this.rivalLead + this.getPingMs() / 2000 / STEP);
    this.accumulator += seconds * (this.rivalLead > 0 ? 1 - Math.max(0, Math.min(5, lead - 0.5)) * 0.02 : 1);
    // Never owe more than a few steps: after a long wait the fight goes on, it does not fast-forward.
    this.accumulator = Math.min(this.accumulator, STEP * 4);
    const steps = Math.floor(this.accumulator / STEP + 1e-6);
    this.accumulator -= steps * STEP;
    return steps;
  }

  public canStep(): boolean {
    const ready = this.receivedUpTo >= this.frame;
    this.stalled = !ready;
    if (!ready) this.stalledSteps += 1;
    return ready && !this.diverged;
  }

  /** Records what the local player is pressing now, sends it and returns both players' inputs for this step. */
  public take(localBits: number): [number, number] {
    this.sentUpTo = this.frame + this.delay;
    this.inputs[this.localSlot].set(this.sentUpTo, localBits);
    this.sendInputs();
    const taken: [number, number] = [
      this.inputs[0].get(this.frame) ?? NO_INPUT,
      this.inputs[1].get(this.frame) ?? NO_INPUT,
    ];
    this.inputs[1 - this.localSlot].delete(this.frame);
    this.frame += 1;
    return taken;
  }

  public hold(inputs: [number, number]): void {
    inputs.forEach((bits, i) => { this.heldPresses[i] |= bits & PRESSES; });
  }

  public release(inputs: [number, number]): [PlayerActionFrame, PlayerActionFrame] {
    const frames = inputs.map((bits, i) => decodeInput(bits | this.heldPresses[i]));
    this.heldPresses.fill(0);
    return frames as [PlayerActionFrame, PlayerActionFrame];
  }

  /** Call after each step with a hash of the fight; `hash` only runs when a check is due. */
  public check(hash: () => number): void {
    if (this.frame % CHECK_EVERY !== 0) return;
    this.lastCheck = [this.frame, hash() | 0];
    this.compare(...this.lastCheck);
  }

  private compare(frame: number, hash: number): void {
    const other = this.checks.get(frame);
    if (other === undefined) {
      this.checks.set(frame, hash);
      return;
    }
    this.checks.delete(frame);
    this.mismatches = other === hash ? 0 : this.mismatches + 1;
    if (this.mismatches >= 2 && !this.diverged) {
      this.diverged = true;
      // This side stops here; the rival needs the last check to find out too.
      this.sendInputs();
    }
  }

  /** Every packet repeats what the rival has not confirmed, so a lost one does not hold up the rest. */
  private sendInputs(): void {
    const from = this.rivalHasUpTo + 1;
    const mine = this.inputs[this.localSlot];
    const packet = new Int32Array(HEADER + this.sentUpTo - from + 1);
    packet.set([this.matchId, this.frame, this.receivedUpTo, this.lastCheck[0], this.lastCheck[1], from]);
    for (let f = from; f <= this.sentUpTo; f++) packet[HEADER + f - from] = mine.get(f) ?? NO_INPUT;
    this.send(packet);
  }

  public receive(packet: Int32Array): void {
    if (packet.length < HEADER || packet.length > HEADER + MAX_PACKET_INPUTS) return;
    const [matchId, rivalFrame, confirmed, checkFrame, checkHash, from] = packet;
    if (matchId !== this.matchId) return;
    this.rivalLead = Math.max(this.rivalLead, rivalFrame);
    const mine = this.inputs[this.localSlot];
    if (confirmed > this.rivalHasUpTo && confirmed <= this.sentUpTo) this.rivalHasUpTo = confirmed;
    for (const f of mine.keys()) if (f <= this.rivalHasUpTo && f < this.frame) mine.delete(f);
    if (checkFrame > this.lastRivalCheck) {
      this.lastRivalCheck = checkFrame;
      this.compare(checkFrame, checkHash);
    }
    // Packets may arrive out of order; one that leaves a gap is repeated by a later one.
    if (from > this.receivedUpTo + 1) return;
    for (let f = this.receivedUpTo + 1; f < from + packet.length - HEADER; f++) {
      this.inputs[1 - this.localSlot].set(f, packet[HEADER + f - from]);
      this.receivedUpTo = f;
    }
  }
}

const ROUNDED = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'exp', 'log', 'pow', 'hypot'] as const;

/**
 * Browsers may disagree in the last digit of these functions, which would slowly split the two
 * fights. Rounded to 32 bits they agree. Returns the undo.
 */
export function useSharedMath(): () => void {
  const math = Math as unknown as Record<string, (...args: number[]) => number>;
  const originals = ROUNDED.map((name) => math[name]);
  ROUNDED.forEach((name, i) => {
    const original = originals[i];
    math[name] = (...args) => Math.fround(original(...args));
  });
  return () => ROUNDED.forEach((name, i) => { math[name] = originals[i]; });
}
