import type { KaijuSpecies } from '../types';

export interface GrappleEscapeInput {
  action: 'attack' | 'grab' | 'heavy' | 'dodge' | 'jump' | 'special' | 'move' | 'guard';
  victimWeight: number;
  attackerWeight: number;
  victimSpeciesId: KaijuSpecies['speciesId'];
  attackerSpeciesId: KaijuSpecies['speciesId'];
}

const SPECIES_GRAPPLE_RESISTANCE: Record<KaijuSpecies['speciesId'], number> = {
  pyroclast: 1.04,
  mecha_kong: 1.12,
  bramble_titan: 1.16,
  cyber_drake: 0.92,
  frost_yeti: 1.18,
  abyss_kraken: 0.98,
};

const ACTION_ESCAPE_GAIN: Record<GrappleEscapeInput['action'], number> = {
  attack: 8.5,
  grab: 10.5,
  heavy: 15,
  dodge: 11.5,
  jump: 9,
  special: 17,
  move: 1.7,
  guard: 0.7,
};

/**
 * Escape progress is weighted by the victim's leverage and species strength.
 * A small character can still escape, but needs more deliberate inputs against
 * a heavier opponent. Inputs are edge-triggered except move/guard resistance.
 */
export function getGrappleEscapeGain(input: GrappleEscapeInput): number {
  const victimWeight = Math.max(1, input.victimWeight);
  const attackerWeight = Math.max(1, input.attackerWeight);
  const leverage = Math.sqrt(victimWeight / attackerWeight);
  const species = SPECIES_GRAPPLE_RESISTANCE[input.victimSpeciesId] ?? 1;
  const actionGain = ACTION_ESCAPE_GAIN[input.action];
  return Math.max(0.25, actionGain * Math.min(1.28, Math.max(0.72, leverage)) * species);
}

export function getGrappleGripDrain(input: {
  escapeProgress: number;
  attackerSpeciesId: KaijuSpecies['speciesId'];
  victimSpeciesId: KaijuSpecies['speciesId'];
  attackerWeight: number;
  victimWeight: number;
  bracing: boolean;
}): number {
  const attackerStrength = SPECIES_GRAPPLE_RESISTANCE[input.attackerSpeciesId] ?? 1;
  const victimStrength = SPECIES_GRAPPLE_RESISTANCE[input.victimSpeciesId] ?? 1;
  const massRatio = Math.sqrt(Math.max(1, input.victimWeight) / Math.max(1, input.attackerWeight));
  const resistance = Math.min(1.35, Math.max(0.72, massRatio)) * victimStrength / attackerStrength;
  const braceScale = input.bracing ? 0.52 : 1;
  return (3.2 + input.escapeProgress * 0.055) * resistance * braceScale;
}

export function getGrappleEscapeThreshold(speciesId: KaijuSpecies['speciesId']): number {
  const strength = SPECIES_GRAPPLE_RESISTANCE[speciesId] ?? 1;
  return 100 * THREE_SAFE_CLAMP(strength, 0.9, 1.2);
}

function THREE_SAFE_CLAMP(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function isGrappleInputAction(action: GrappleEscapeInput['action']): boolean {
  return action === 'attack' || action === 'grab' || action === 'heavy' || action === 'dodge' || action === 'jump' || action === 'special';
}
