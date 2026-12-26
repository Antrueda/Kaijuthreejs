import { KaijuMasteryStats, KaijuSpecies, MasteryRankId } from './types';

export interface MasteryRankDef {
  id: MasteryRankId;
  label: string;
  minXp: number;
  color: string;
  rewardLabel: string;
}

export interface MasteryMissionDef {
  id: string;
  label: string;
  target: number;
  xpReward: number;
  statKey: keyof Pick<KaijuMasteryStats, 'wins' | 'kos' | 'finishers' | 'elementalReactions' | 'bestCombo'>;
}

export const MASTERY_RANKS: MasteryRankDef[] = [
  { id: 'bronce', label: 'Bronce', minXp: 0, color: '#cd7f32', rewardLabel: 'Emblema inicial' },
  { id: 'plata', label: 'Plata', minXp: 160, color: '#cbd5e1', rewardLabel: 'Aura de impacto' },
  { id: 'oro', label: 'Oro', minXp: 420, color: '#fbbf24', rewardLabel: 'Título: Titán Dorado' },
  { id: 'diamante', label: 'Diamante', minXp: 820, color: '#38bdf8', rewardLabel: 'Borde de HUD Élite' },
  { id: 'leyenda', label: 'Leyenda', minXp: 1400, color: '#c084fc', rewardLabel: 'Corona de Kaiju' },
];

export const MASTERY_MISSIONS: MasteryMissionDef[] = [
  { id: 'wins_3', label: 'Logra 3 victorias', target: 3, xpReward: 120, statKey: 'wins' },
  { id: 'kos_8', label: 'Consigue 8 KOs', target: 8, xpReward: 150, statKey: 'kos' },
  { id: 'finisher_2', label: 'Ejecuta 2 Remates', target: 2, xpReward: 180, statKey: 'finishers' },
  { id: 'react_3', label: 'Provoca 3 reacciones', target: 3, xpReward: 140, statKey: 'elementalReactions' },
  { id: 'combo_5', label: 'Alcanza un combo 5×', target: 5, xpReward: 160, statKey: 'bestCombo' },
];

export const SPECIES_LIST: KaijuSpecies['speciesId'][] = [
  'pyroclast',
  'mecha_kong',
  'bramble_titan',
  'cyber_drake',
  'frost_yeti',
  'abyss_kraken',
];

export function createEmptyMasteryStats(): KaijuMasteryStats {
  return {
    xp: 0,
    matches: 0,
    wins: 0,
    kos: 0,
    damageDealt: 0,
    finishers: 0,
    elementalReactions: 0,
    bestCombo: 0,
  };
}

export function createDefaultMasteryMap(): Record<KaijuSpecies['speciesId'], KaijuMasteryStats> {
  return {
    pyroclast: createEmptyMasteryStats(),
    mecha_kong: createEmptyMasteryStats(),
    bramble_titan: createEmptyMasteryStats(),
    cyber_drake: createEmptyMasteryStats(),
    frost_yeti: createEmptyMasteryStats(),
    abyss_kraken: createEmptyMasteryStats(),
  };
}

export function getMasteryRank(xp: number): {
  current: MasteryRankDef;
  next: MasteryRankDef | null;
  progressPct: number;
} {
  let current = MASTERY_RANKS[0];
  let next: MasteryRankDef | null = MASTERY_RANKS[1];
  for (let i = 0; i < MASTERY_RANKS.length; i++) {
    if (xp >= MASTERY_RANKS[i].minXp) {
      current = MASTERY_RANKS[i];
      next = MASTERY_RANKS[i + 1] ?? null;
    }
  }
  if (!next) {
    return { current, next: null, progressPct: 100 };
  }
  const span = Math.max(1, next.minXp - current.minXp);
  const progressPct = Math.max(0, Math.min(100, ((xp - current.minXp) / span) * 100));
  return { current, next, progressPct };
}

export function applyMatchMastery(
  stats: KaijuMasteryStats,
  opts: {
    won: boolean;
    kos: number;
    damageDealt: number;
    finishers: number;
    elementalReactions: number;
    bestCombo: number;
  }
): { xpGained: number; rankUp: MasteryRankId | null } {
  const prevRank = getMasteryRank(stats.xp).current.id;
  const beforeCompleted = MASTERY_MISSIONS.filter((m) => stats[m.statKey] >= m.target).map((m) => m.id);

  stats.matches += 1;
  if (opts.won) stats.wins += 1;
  stats.kos += opts.kos;
  stats.damageDealt += Math.round(opts.damageDealt);
  stats.finishers += opts.finishers;
  stats.elementalReactions += opts.elementalReactions;
  stats.bestCombo = Math.max(stats.bestCombo, opts.bestCombo);

  let xpGained = (opts.won ? 75 : 35) + opts.kos * 20 + opts.finishers * 25 + opts.elementalReactions * 15;
  for (const m of MASTERY_MISSIONS) {
    if (!beforeCompleted.includes(m.id) && stats[m.statKey] >= m.target) {
      xpGained += m.xpReward;
    }
  }

  stats.xp += xpGained;
  const nextRank = getMasteryRank(stats.xp).current.id;
  return {
    xpGained,
    rankUp: nextRank !== prevRank ? nextRank : null,
  };
}
