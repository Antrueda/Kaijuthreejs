/**
 * Smash-style knockback calculation.
 *
 * Damage is expressed as the target's percentage after the hit has been
 * applied. Higher accumulated damage therefore increases launch strength.
 */
export interface KnockbackInput {
  damagePercent: number;
  effectiveDamage: number;
  targetWeight: number;
  baseKnockback: number;
  scaling: number;
  weightBonus?: number;
  multiplier?: number;
}

export function calculateKnockbackSpeed({
  damagePercent,
  effectiveDamage,
  targetWeight,
  baseKnockback,
  scaling,
  weightBonus = 100,
  multiplier = 1,
}: KnockbackInput): number {
  const safePercent = Math.max(0, Math.min(999, damagePercent));
  const safeDamage = Math.max(0, effectiveDamage);
  const weightFactor = 200 / Math.max(1, targetWeight + weightBonus);
  const percentScale = safePercent / 10 + (safePercent * safeDamage) / 20;
  const rawSpeed = (baseKnockback + percentScale * scaling * 0.14) * weightFactor * multiplier;
  return Math.max(0, Number.isFinite(rawSpeed) ? rawSpeed : 0);
}
