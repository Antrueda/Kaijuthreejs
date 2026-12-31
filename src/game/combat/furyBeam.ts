import type { KaijuSpecies, StatusEffectType } from '../types';

/** The fury button held this long is a beam; let go sooner it is the ultimate. */
export const BEAM_HOLD = 0.2;
/** Seconds gathering energy before the shot: the rival's time to answer. */
export const BEAM_CHARGE = 0.7;
/** The shot lasts while the button is held, within these limits. */
export const BEAM_FIRE_MIN = 0.55;
export const BEAM_FIRE_MAX = 1.6;
export const BEAM_RANGE = 46;
/** A guard raised within this many seconds before the beam arrives turns it away. Any other guard only blocks. */
export const BEAM_DEFLECT_WINDOW = 0.1;
export const BEAM_SHIELD_DRAIN = 45;
export const CLASH_TIME = 7;
export const CLASH_WIN_DAMAGE = 26;
export const CLASH_TIE_DAMAGE = 10;
/** Rivals closer than this slide apart while their beams push. */
export const CLASH_DISTANCE = 13;

export interface BeamStyle {
  name: string;
  /** The pose it holds while it shoots. */
  clip: string;
  /** How high above its feet it comes out: mouth, hands or chest, in metres. */
  height: number;
  /** Metres. */
  radius: number;
  /** Metres per second. */
  speed: number;
  /** While the rival is inside, and when the beam ends. */
  damagePerSecond: number;
  damage: number;
  knockback: number;
  status: StatusEffectType | null;
  statusTime: number;
  core: number;
  edge: number;
  /** How much its outline shakes, and how tightly its streaks wind around it. */
  roughness: number;
  twist: number;
}

export const BEAM_STYLES: Record<KaijuSpecies['speciesId'], BeamStyle> = {
  pyroclast: {
    name: 'Aliento del Volcán', clip: 'Special_Launch', height: 2.4, radius: 1.15, speed: 42, damagePerSecond: 9, damage: 15, knockback: 18,
    status: 'burn', statusTime: 3.2, core: 0xfff3b0, edge: 0xff4a08, roughness: 0.34, twist: 0.6,
  },
  mecha_kong: {
    name: 'Cañón Tesla', clip: 'Special_Magma_Meteor', height: 1.75, radius: 0.9, speed: 54, damagePerSecond: 9, damage: 14, knockback: 18,
    status: 'shock', statusTime: 2.6, core: 0xffffff, edge: 0x1f8dff, roughness: 0.2, twist: 3,
  },
  bramble_titan: {
    name: 'Rayo Solar', clip: 'Grab_Hold', height: 1.85, radius: 1.05, speed: 40, damagePerSecond: 9, damage: 14, knockback: 17,
    status: 'poison', statusTime: 3.6, core: 0xfcffc2, edge: 0x3fce1e, roughness: 0.14, twist: 1.6,
  },
  // The thinnest and fastest: hardest to answer, easiest to sidestep.
  cyber_drake: {
    name: 'Láser Hipersónico', clip: 'Attack_Lunge', height: 2.0, radius: 0.6, speed: 74, damagePerSecond: 8, damage: 13, knockback: 17,
    status: null, statusTime: 0, core: 0xffffff, edge: 0x00c8f0, roughness: 0.05, twist: 5,
  },
  // Its cold comes from the kit: each unguarded hit leaves a layer of frost.
  frost_yeti: {
    name: 'Aurora Polar', clip: 'Grab_Hold', height: 1.85, radius: 1.1, speed: 44, damagePerSecond: 9, damage: 15, knockback: 17,
    status: null, statusTime: 0, core: 0xffffff, edge: 0x7ab8ff, roughness: 0.24, twist: 1,
  },
  abyss_kraken: {
    name: 'Torrente Abisal', clip: 'Grab_Hold', height: 1.85, radius: 1.1, speed: 42, damagePerSecond: 9, damage: 14, knockback: 17,
    status: 'ink', statusTime: 2.6, core: 0x1a0833, edge: 0xb23cff, roughness: 0.3, twist: 2.2,
  },
};

/** Presses per second of the CPU in a clash. A person with one finger makes 6 or 7. */
export const CPU_CLASH_RATE = { easy: 3.5, normal: 5, hard: 6.5, nightmare: 8 } as const;

/** Where the beams meet, from 0 (at the first fighter) to 1 (at the second). It never reaches either before time runs out. */
export function clashFront(first: number, second: number): number {
  return 0.5 + Math.max(-0.36, Math.min(0.36, (first - second) * 0.03));
}
