import type { KaijuSpecies } from '../types';

/** What sets one kaiju's kit apart from the shared one. */
export interface KaijuMoves {
  /** Multipliers over the shared basic hits. */
  damage: number;
  reach: number;
  /** Clips that replace the shared ones, without the species prefix. */
  heavyClip: string | null;
  specialClip: string;
  ultimateClip: string | null;
  /** How far an overloaded (shock) rival can be pulled into a grab; 0 if it cannot. */
  magneticReach: number;
}

const SHARED: KaijuMoves = {
  damage: 1, reach: 1, heavyClip: null, specialClip: 'Special_Magma_Meteor', ultimateClip: null, magneticReach: 0,
};

const OWN: Partial<Record<KaijuSpecies['speciesId'], Partial<KaijuMoves>>> = {
  pyroclast: { heavyClip: 'Special_Tectonic_Eruption' },
  // Hits harder but shorter: rivals that keep away are its weak point.
  mecha_kong: {
    damage: 1.05, reach: 0.95, specialClip: 'Special_Tesla', ultimateClip: 'Ultimate', magneticReach: 14,
  },
};

export function getKaijuMoves(speciesId: KaijuSpecies['speciesId']): KaijuMoves {
  return { ...SHARED, ...OWN[speciesId] };
}

/** Seconds that an overloaded rival takes to reach Mecha-Kong's hands. */
export const MAGNETIC_PULL_TIME = 0.22;
