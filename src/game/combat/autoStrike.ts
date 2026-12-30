/** What the phone's single attack button sees when it is pressed. Distances in metres. */
export interface AutoStrikeView {
  onFloor: boolean;
  /** Horizontal distance to the nearest rival, and how much higher it is. */
  distance: number;
  above: number;
  facing: boolean;
  rivalDamage: number;
  /** The rival cannot answer, or this kaiju's kit has its moment now. */
  opening: boolean;
  comboStep: number;
  /** Its last blow was an uppercut: another one straight away would only repeat itself. */
  justUppercut: boolean;
  comboReach: number;
  heavyReach: number;
  heavyReady: boolean;
  grabbing: boolean;
  steering: boolean;
}

/** From this damage on it goes for the knockout: heavy blows, and combos that send the rival out instead of up. */
const FINISH_DAMAGE = 95;

/** Picks the normal attack that fits. It only chooses a button, so online it travels like any other press. */
export function pickAutoStrike(v: AutoStrikeView): 'attack' | 'heavy' | 'vertical' {
  // With a direction it throws the rival there; without one it slams it down.
  if (v.grabbing) return v.steering ? 'attack' : 'vertical';
  if (!v.onFloor) return v.above < -1.2 && v.distance <= 4.6 ? 'vertical' : 'attack';
  const near = v.distance <= v.comboReach;
  if (Math.abs(v.above) > 1.6) return near && v.above > 0 && !v.justUppercut ? 'vertical' : 'attack';
  const knockout = v.rivalDamage >= FINISH_DAMAGE;
  if (v.heavyReady && v.facing && v.distance <= v.heavyReach && (v.opening || (v.comboStep === 0 && (knockout || !near)))) return 'heavy';
  if (v.comboStep === 2 && near && !knockout && !v.justUppercut) return 'vertical';
  return 'attack';
}
