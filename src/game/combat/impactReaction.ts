import type { ImpactAnatomicalPart } from './impactContact';

/**
 * Lightweight visual hit-reaction cues.
 *
 * Uses anatomical contact regions when available and retains move/trajectory
 * inference for environmental and legacy hits that have no contact sample.
 * These cues only drive visual reactions; damage and knockback stay unchanged.
 */
export type ImpactZone = 'head' | 'torso' | 'lower';

export interface ImpactReactionCue {
  zone: ImpactZone;
  side: -1 | 1;
  intensity: number;
  duration: number;
  part: ImpactAnatomicalPart;
  partIndex: number;
}

export interface ImpactReactionInput {
  moveLabel: string;
  attackerHeightDelta: number;
  launchDirectionY: number;
  localSide: number;
  knockbackSpeed: number;
  contactZone?: ImpactZone;
  contactPart?: ImpactAnatomicalPart;
  contactPartIndex?: number;
}

export function resolveImpactReactionCue({
  moveLabel,
  attackerHeightDelta,
  launchDirectionY,
  localSide,
  knockbackSpeed,
  contactZone,
  contactPart,
  contactPartIndex,
}: ImpactReactionInput): ImpactReactionCue {
  const label = moveLabel.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const headStrike = /uppercut|mordida|bite|cabeza|head|jaw|mandibula|orbital/.test(label) || attackerHeightDelta > 1.15;
  const lowerStrike = /barrido|sweep|cola|tail|pierna|leg|terremoto|meteor|avalancha|earthquake/.test(label);
  const inferredZone: ImpactZone = headStrike ? 'head' : lowerStrike ? 'lower' : launchDirectionY < -0.22 ? 'head' : 'torso';
  const zone: ImpactZone = contactZone ?? inferredZone;
  const intensity = Math.min(1.25, Math.max(0.2, knockbackSpeed / 22));
  const duration = Math.min(0.62, Math.max(0.2, 0.2 + knockbackSpeed / 75));

  return {
    zone,
    side: localSide < 0 ? -1 : 1,
    intensity,
    duration,
    part: contactPart ?? (zone === 'head' ? 'head' : zone === 'lower' ? 'pelvis' : 'torso'),
    partIndex: Number.isFinite(contactPartIndex) ? Math.max(0, Math.floor(contactPartIndex as number)) : 0,
  };
}
