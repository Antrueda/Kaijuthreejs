export type SecondaryMotionKind = 'appendage' | 'fur' | 'scale' | 'vine' | 'tentacle' | 'crystal';

export interface SecondaryMotionInput {
  kind: SecondaryMotionKind;
  amplitude: number;
  frequency: number;
  phase: number;
  timeSeconds: number;
  gaitWeight: number;
  attackWeight: number;
  impactWeight: number;
  qualityScale: number;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * Bounded, deterministic secondary-motion sample shared by the six species.
 * Gait, attack, impact and adaptive quality modulate amplitude without allocating
 * scene objects or changing the authoritative collision rig.
 */
export function sampleSecondaryMotion(input: SecondaryMotionInput): number {
  const gait = clamp(input.gaitWeight, 0, 1);
  const attack = clamp(input.attackWeight, 0, 1);
  const impact = clamp(input.impactWeight, 0, 1.35);
  const quality = clamp(input.qualityScale, 0.35, 1.1);

  let drive: number;
  switch (input.kind) {
    case 'fur': drive = 0.22 + gait * 0.72 + attack * 0.34 + impact * 1.35; break;
    case 'scale': drive = 0.12 + gait * 0.2 + attack * 0.48 + impact * 1.08; break;
    case 'vine': drive = 0.2 + gait * 0.48 + attack * 0.56 + impact * 0.9; break;
    case 'tentacle': drive = 0.58 + gait * 0.64 + attack * 0.42 + impact * 0.82; break;
    case 'crystal': drive = 0.1 + gait * 0.16 + attack * 0.32 + impact * 0.72; break;
    default: drive = 0.42 + gait * 0.46 + attack * 0.78 + impact * 0.92; break;
  }
  const wave = Math.sin(input.timeSeconds * input.frequency + input.phase);
  return clamp(wave * input.amplitude * drive * quality, -0.22, 0.22);
}
