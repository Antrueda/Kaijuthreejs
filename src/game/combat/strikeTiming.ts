export type StrikePose = 'jab' | 'cross' | 'finisher' | 'uppercut' | 'sweep' | 'lunge' | 'airspin' | 'meteor';

/** Seconds from the button press to the damage. Heavier blows take longer. */
export const STRIKE_DELAY: Record<StrikePose, number> = {
  jab: 0.06,
  cross: 0.07,
  airspin: 0.07,
  uppercut: 0.08,
  lunge: 0.08,
  sweep: 0.09,
  meteor: 0.1,
  finisher: 0.12,
};
/** A held rival is lifted first, then thrown or smashed when the clip gets there. */
export const GRAB_THROW_DELAY = 0.16;
export const GRAB_SLAM_DELAY = 0.26;
/** The heavy blow winds up during its charge and lands when the charge ends. */
export const HEAVY_CHARGE = 0.22;

/** Where each clip touches the rival, as a fraction of its length. Measured on hand and tail paths. */
const CLIP_CONTACT: Record<string, number> = {
  Attack_Jab: 0.34,
  Attack_Claw_Cross: 0.57,
  Attack_Finisher: 0.3,
  Attack_Uppercut: 0.55,
  Attack_Tail_Sweep: 0.48,
  Attack_Lunge: 0.37,
  Attack_Airspin: 0.4,
  Attack_Heavy_Slam: 0.41,
  Special_Magma_Meteor: 0.283,
  Special_Launch: 0,
  Grab_Throw: 0.386,
  Grab_Slam: 0.366,
  Special_Tesla: 0.32,
  Ultimate: 0.19,
  Special_Tectonic_Eruption: 0.6,
};

/** Start point and speed that make a clip reach its contact exactly when the damage lands. */
export function planStrikeClip(suffix: string, clipDuration: number, attackDuration: number, delay: number) {
  const contact = (CLIP_CONTACT[suffix] ?? 0.35) * clipDuration;
  const desired = Math.max(0.24, Math.min(clipDuration, Math.max(0.28, attackDuration * 1.08)));
  const natural = Math.min(1.72, Math.max(0.78, clipDuration / desired));
  const rate = delay > 0 ? Math.max(0.78, Math.min(natural, contact / delay)) : natural;
  return { rate, startTime: Math.max(0, contact - delay * rate), contact };
}
