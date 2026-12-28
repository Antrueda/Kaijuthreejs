import type { KaijuSpecies } from '../types';

/** What sets one kaiju's kit apart from the shared one. */
export interface KaijuMoves {
  /** Multipliers over the shared basic hits. */
  speed: number;
  damage: number;
  reach: number;
  /** Clips that replace the shared ones, without the species prefix. */
  heavyClip: string | null;
  specialClip: string;
  ultimateClip: string | null;
  /** How far the ultimate hits, in metres; its shock ring grows to the same size. */
  ultimateReach: number;
  /** How far an overloaded (shock) rival can be pulled into a grab; 0 if it cannot. */
  magneticReach: number;
  /** How far the heavy blow catches rivals and hauls them in; 0 if it does not. Inked rivals are caught from further. */
  pullReach: number;
  inkedPullReach: number;
  /** Damage every half second to a held rival; half of it heals the holder. */
  squeeze: number;
  /** Its unguarded hits leave a layer of frost (see FROST_LAYERS). */
  frost: boolean;
  /** Seconds it can glide per jump by holding the jump button; 0 if it cannot. */
  glideTime: number;
  /** Each blow it lands in the air gives it another jump and dodge, and speeds it up (see OVERDRIVE_MAX). */
  overdrive: boolean;
  /** Blows given and taken heat it up until it glows (see HEAT_MAX). */
  heat: boolean;
  /** How far its heavy blow sends roots along the ground; it also takes root by standing still (see ROOT_TIME). 0 if it does not. */
  rootReach: number;
}

const SHARED: KaijuMoves = {
  speed: 1, damage: 1, reach: 1, heavyClip: null, specialClip: 'Special_Launch', ultimateClip: null, ultimateReach: 9, magneticReach: 0,
  pullReach: 0, inkedPullReach: 0, squeeze: 0, frost: false, glideTime: 0, overdrive: false, heat: false,
  rootReach: 0,
};

const OWN: Partial<Record<KaijuSpecies['speciesId'], Partial<KaijuMoves>>> = {
  pyroclast: { speed: 0.85, damage: 1.25, heavyClip: 'Special_Tectonic_Eruption', ultimateClip: 'Ultimate', ultimateReach: 9.5, heat: true },
  // Hits harder but shorter: rivals that keep away are its weak point.
  mecha_kong: {
    damage: 1.05, reach: 0.95, specialClip: 'Special_Tesla', ultimateClip: 'Ultimate', magneticReach: 14,
  },
  // Whips reach far but hurt less: it wins by dragging rivals in and wearing them down.
  abyss_kraken: {
    speed: 1.05, damage: 0.9, reach: 1.3, ultimateClip: 'Ultimate', ultimateReach: 10, pullReach: 7.5, inkedPullReach: 11, squeeze: 3,
  },
  // Fast and light: it lives in the air, and must land many small cuts.
  cyber_drake: {
    speed: 1.3, damage: 0.73, reach: 0.95, ultimateClip: 'Ultimate', glideTime: 2.4, overdrive: true,
  },
  // Slow and heavy: it plants itself, poisons and holds rivals instead of chasing them.
  bramble_titan: { speed: 0.8, damage: 1.15, reach: 1.1, ultimateClip: 'Ultimate', rootReach: 9 },
  // Slow to start: it needs three cold hits before the big one.
  frost_yeti: { speed: 0.85, damage: 0.82, reach: 0.95, ultimateClip: 'Ultimate', ultimateReach: 9.5, frost: true },
};

export function getKaijuMoves(speciesId: KaijuSpecies['speciesId']): KaijuMoves {
  return { ...SHARED, ...OWN[speciesId] };
}

/** Seconds from the grab button until an overloaded rival is in Mecha-Kong's hands. */
export const MAGNETIC_PULL_TIME = 0.42;
/** The rival flies during this last part; before it, the ray only locks on. */
export const MAGNETIC_FLIGHT_TIME = 0.24;

/** Seconds that Kraken's tentacles take to haul a rival in once they close. */
export const ABYSSAL_PULL_TIME = 0.24;

/** Falling speed while gliding (m/s) and walking speed gained. */
export const GLIDE_FALL = 1.7;
export const GLIDE_SPEED = 1.25;
/** Aerial blows that count towards Cyber-Drake's overdrive, the speed each adds and how long it lasts. */
export const OVERDRIVE_MAX = 3;
export const OVERDRIVE_SPEED = 0.08;
export const OVERDRIVE_TIME = 4;
/** Glide seconds given back by an aerial blow. */
export const OVERDRIVE_GLIDE = 0.8;

/** Pyroclast's heat: gained per point of damage given and taken, and per half second on its own lava. */
export const HEAT_MAX = 100;
export const HEAT_PER_DAMAGE_DEALT = 1.2;
export const HEAT_PER_DAMAGE_TAKEN = 0.8;
export const HEAT_ON_LAVA = 6;
/** Seconds without gaining heat until it starts to cool, and how much it loses per second. */
export const HEAT_GRACE = 3;
export const HEAT_FADE = 10;
/** Red hot: seconds it lasts, damage it adds and seconds its blows burn. */
export const MOLTEN_TIME = 5;
export const MOLTEN_DAMAGE = 1.15;
export const MOLTEN_BURN = 2;
/** The crust hardens again afterwards: seconds, and walking speed meanwhile. */
export const COOLING_TIME = 3;
export const COOLING_SPEED = 0.82;

/** Bramble Titan: seconds standing still until it takes root, damage healed per second then, and weight gained. */
export const ROOT_TIME = 0.9;
export const ROOT_HEAL = 1.5;
export const ROOT_WEIGHT = 1.35;
/** Rooted, its line of roots reaches this much further. */
export const ROOTED_REACH = 1.3;
export const ROOT_WAVE_SPEED = 30;
/** Seconds a poisoned rival is held by the roots, and seconds afterwards without being held again. */
export const SNARE_TIME = 1.2;
export const SNARE_IMMUNITY = 4;

/** Cold hits that freeze a rival solid. */
export const FROST_LAYERS = 3;
/** Seconds without cold hits until the first layer melts; the others follow one per second. */
export const FROST_FADE = 3;
/** Walking speed lost with each layer. */
export const FROST_SLOW = 0.08;
export const FROZEN_TIME = 1;
/** Seconds after thawing without new frost, so nobody is frozen twice in a row. */
export const FROST_IMMUNITY = 5;
/** The Yeti's heavy blow against a frozen rival. */
export const SHATTER_DAMAGE = 1.3;
/** Seconds of a hug per layer. */
export const FROST_HUG_STEP = 0.6;
/** Hits credited to the Yeti that are not cold: a throw must send the hugged rival flying, not freeze it. */
export const COLDLESS_HITS = new Set(['Roca Lanzada', 'Proyectil Desviado', 'Reflejo', 'Onda Parada', 'Rayo Orbital', 'Era Glacial', 'Lanzamiento', 'Lanz. Explosivo', 'Derribo de agarre']);
