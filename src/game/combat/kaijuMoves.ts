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
  /** How far an overloaded (shock) rival can be pulled into a grab; 0 if it cannot. */
  magneticReach: number;
  /** How far the heavy blow catches rivals and hauls them in; 0 if it does not. Inked rivals are caught from further. */
  pullReach: number;
  inkedPullReach: number;
  /** Damage every half second to a held rival; half of it heals the holder. */
  squeeze: number;
}

const SHARED: KaijuMoves = {
  speed: 1, damage: 1, reach: 1, heavyClip: null, specialClip: 'Special_Launch', ultimateClip: null, magneticReach: 0,
  pullReach: 0, inkedPullReach: 0, squeeze: 0,
};

const OWN: Partial<Record<KaijuSpecies['speciesId'], Partial<KaijuMoves>>> = {
  pyroclast: { heavyClip: 'Special_Tectonic_Eruption' },
  // Hits harder but shorter: rivals that keep away are its weak point.
  mecha_kong: {
    damage: 1.05, reach: 0.95, specialClip: 'Special_Tesla', ultimateClip: 'Ultimate', magneticReach: 14,
  },
  // Whips reach far but hurt less: it wins by dragging rivals in and wearing them down.
  abyss_kraken: {
    speed: 1.05, damage: 0.9, reach: 1.3, ultimateClip: 'Ultimate', pullReach: 7.5, inkedPullReach: 11, squeeze: 3,
  },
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
