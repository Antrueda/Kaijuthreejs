import type { KaijuSpecies } from '../types';

/** How the CPU fights with each kaiju. The difficulty sets how well it does it; this sets what it prefers. */
export interface CpuStyle {
  /** Share of the fight (0 to 1) it waits for an opening instead of pressing, and the distance it keeps then. */
  patience: number;
  keep: number;
  /** Multipliers over the difficulty's chances. */
  attack: number;
  heavy: number;
  special: number;
  grab: number;
  guard: number;
  dash: number;
  /** Tendency to come in jumping (0 to 1). */
  air: number;
  /** When it runs to get close. */
  sprint: 'always' | 'opening' | 'never';
}

export const CPU_STYLES: Record<KaijuSpecies['speciesId'], CpuStyle> = {
  // Never lets go: trades blows to heat up, and only steps back while its crust hardens.
  pyroclast: { patience: 0.08, keep: 7, attack: 1.35, heavy: 1.2, special: 0.7, grab: 0.8, guard: 0.6, dash: 1.4, air: 0.1, sprint: 'always' },
  // Shoots until the rival is overloaded, then pulls them into its hands.
  mecha_kong: { patience: 0.35, keep: 9, attack: 0.9, heavy: 0.9, special: 1.6, grab: 2.2, guard: 1, dash: 0.9, air: 0.1, sprint: 'opening' },
  // Stands its ground, poisons from afar and waits for the rival to walk into its roots.
  bramble_titan: { patience: 0.65, keep: 8, attack: 1, heavy: 1.7, special: 1.6, grab: 1, guard: 1.4, dash: 0.4, air: 0.05, sprint: 'never' },
  // Comes from the air, strikes and leaves again.
  cyber_drake: { patience: 0.4, keep: 9, attack: 1.1, heavy: 0.8, special: 1.1, grab: 0.4, guard: 0.5, dash: 1.1, air: 1, sprint: 'opening' },
  // Advances behind its guard, and once the frost takes hold it does not stop.
  frost_yeti: { patience: 0.25, keep: 5, attack: 1.2, heavy: 0.8, special: 0.9, grab: 1.7, guard: 1.5, dash: 0.8, air: 0.1, sprint: 'opening' },
  // Keeps out of reach with its ink, and hauls in whoever is stained.
  abyss_kraken: { patience: 0.5, keep: 8, attack: 0.9, heavy: 1.5, special: 1.5, grab: 1.4, guard: 0.8, dash: 0.6, air: 0.15, sprint: 'opening' },
};
