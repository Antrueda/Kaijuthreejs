import { createDefaultMasteryMap, createEmptyMasteryStats, SPECIES_LIST } from './mastery';
import { MUTATIONS } from './roster';
import { DEFAULT_SKIN_IDS, SKINS } from './skins';
import {
  CpuDifficulty,
  KaijuMutation,
  KaijuSkin,
  KaijuSpecies,
  MatchHistoryEntry,
  PlayerProgress,
} from './types';

const STORAGE_KEY = 'kaiju_brawler_progress_v1';

const DIFFICULTY_RANK: Record<CpuDifficulty, number> = {
  easy: 1,
  normal: 2,
  hard: 3,
  nightmare: 4,
};

export const DEFAULT_UNLOCKED_MUTATIONS = ['boost_knockback', 'super_armor_weight'];

export function createDefaultProgress(): PlayerProgress {
  return {
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    totalKos: 0,
    buildingsDemolished: 0,
    successfulParries: 0,
    grabThrows: 0,
    bestCombo: 0,
    arcadeCompletions: 0,
    arcadeBestTime: null,
    survivalBestWave: 0,
    tournamentsWon: 0,
    clashesTriggered: 0,
    tauntsUsed: 0,
    highestDifficultyBeaten: {
      pyroclast: null,
      mecha_kong: null,
      bramble_titan: null,
      cyber_drake: null,
      frost_yeti: null,
      abyss_kraken: null,
    },
    unlockedMutations: [...DEFAULT_UNLOCKED_MUTATIONS],
    unlockedSkins: [...DEFAULT_SKIN_IDS],
    unlockedAchievements: [],
    matchHistory: [],
    challengeRecords: {},
    mastery: createDefaultMasteryMap(),
  };
}

export function loadProgress(): PlayerProgress {
  const fallback = createDefaultProgress();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const unlocked = Array.isArray(parsed.unlockedMutations)
      ? Array.from(new Set([...DEFAULT_UNLOCKED_MUTATIONS, ...parsed.unlockedMutations]))
      : [...DEFAULT_UNLOCKED_MUTATIONS];
    const unlockedSkins = Array.isArray(parsed.unlockedSkins)
      ? Array.from(new Set([...DEFAULT_SKIN_IDS, ...parsed.unlockedSkins]))
      : [...DEFAULT_SKIN_IDS];
    const unlockedAchievements = Array.isArray(parsed.unlockedAchievements)
      ? Array.from(new Set(parsed.unlockedAchievements))
      : [];
    const matchHistory = Array.isArray(parsed.matchHistory) ? parsed.matchHistory.slice(0, 15) : [];
    return {
      matchesPlayed: Math.max(0, Number(parsed.matchesPlayed) || 0),
      wins: Math.max(0, Number(parsed.wins) || 0),
      losses: Math.max(0, Number(parsed.losses) || 0),
      totalKos: Math.max(0, Number(parsed.totalKos) || 0),
      buildingsDemolished: Math.max(0, Number(parsed.buildingsDemolished) || 0),
      successfulParries: Math.max(0, Number(parsed.successfulParries) || 0),
      grabThrows: Math.max(0, Number(parsed.grabThrows) || 0),
      bestCombo: Math.max(0, Number(parsed.bestCombo) || 0),
      arcadeCompletions: Math.max(0, Number(parsed.arcadeCompletions) || 0),
      arcadeBestTime:
        typeof parsed.arcadeBestTime === 'number' && parsed.arcadeBestTime > 0
          ? parsed.arcadeBestTime
          : null,
      survivalBestWave: Math.max(0, Number(parsed.survivalBestWave) || 0),
      tournamentsWon: Math.max(0, Number(parsed.tournamentsWon) || 0),
      clashesTriggered: Math.max(0, Number(parsed.clashesTriggered) || 0),
      tauntsUsed: Math.max(0, Number(parsed.tauntsUsed) || 0),
      highestDifficultyBeaten: {
        pyroclast: parsed.highestDifficultyBeaten?.pyroclast ?? null,
        mecha_kong: parsed.highestDifficultyBeaten?.mecha_kong ?? null,
        bramble_titan: parsed.highestDifficultyBeaten?.bramble_titan ?? null,
        cyber_drake: parsed.highestDifficultyBeaten?.cyber_drake ?? null,
        frost_yeti: parsed.highestDifficultyBeaten?.frost_yeti ?? null,
        abyss_kraken: parsed.highestDifficultyBeaten?.abyss_kraken ?? null,
      },
      unlockedMutations: unlocked,
      unlockedSkins,
      unlockedAchievements,
      matchHistory,
      challengeRecords:
        parsed.challengeRecords && typeof parsed.challengeRecords === 'object'
          ? parsed.challengeRecords
          : {},
      mastery: SPECIES_LIST.reduce((acc, sid) => {
        const src = parsed.mastery?.[sid];
        const base = createEmptyMasteryStats();
        acc[sid] = src
          ? {
              xp: Math.max(0, Number(src.xp) || 0),
              matches: Math.max(0, Number(src.matches) || 0),
              wins: Math.max(0, Number(src.wins) || 0),
              kos: Math.max(0, Number(src.kos) || 0),
              damageDealt: Math.max(0, Number(src.damageDealt) || 0),
              finishers: Math.max(0, Number(src.finishers) || 0),
              elementalReactions: Math.max(0, Number(src.elementalReactions) || 0),
              bestCombo: Math.max(0, Number(src.bestCombo) || 0),
            }
          : base;
        return acc;
      }, createDefaultMasteryMap()),
    };
  } catch {
    return fallback;
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function resetProgress(): PlayerProgress {
  const fresh = createDefaultProgress();
  saveProgress(fresh);
  return fresh;
}

export function isMutationUnlocked(progress: PlayerProgress, mutationId: string): boolean {
  return progress.unlockedMutations.includes(mutationId);
}

export function isSkinUnlocked(progress: PlayerProgress, skinId: string): boolean {
  return progress.unlockedSkins.includes(skinId);
}

export function getMutationProgressInfo(
  progress: PlayerProgress,
  mutationId: string
): { current: number; target: number; label: string } {
  switch (mutationId) {
    case 'building_demolisher':
      return {
        current: Math.min(3, progress.buildingsDemolished),
        target: 3,
        label: `Derrumba 3 estructuras (${Math.min(3, progress.buildingsDemolished)}/3)`,
      };
    case 'explosive_throws': {
      const throwsProg = Math.min(3, progress.grabThrows);
      const winsProg = Math.min(2, progress.wins);
      if (winsProg >= 2 || throwsProg >= 3) {
        return { current: 1, target: 1, label: 'Completado' };
      }
      return {
        current: throwsProg,
        target: 3,
        label: `3 lanzamientos con agarre (${throwsProg}/3) o 2 victorias (${winsProg}/2)`,
      };
    }
    case 'parry_shockwave': {
      const hasHardWin = Object.values(progress.highestDifficultyBeaten).some(
        (d) => d && DIFFICULTY_RANK[d] >= DIFFICULTY_RANK.hard
      );
      const parryProg = Math.min(3, progress.successfulParries);
      if (hasHardWin || parryProg >= 3) {
        return { current: 1, target: 1, label: 'Completado' };
      }
      return {
        current: parryProg,
        target: 3,
        label: `3 paradas exitosas (${parryProg}/3) o vence en Difícil`,
      };
    }
    default:
      return { current: 1, target: 1, label: 'Disponible desde el inicio' };
  }
}

export function evaluateNewMutationUnlocks(progress: PlayerProgress): KaijuMutation[] {
  const newlyUnlocked: KaijuMutation[] = [];

  const grant = (id: string) => {
    if (!progress.unlockedMutations.includes(id)) {
      progress.unlockedMutations.push(id);
      const found = MUTATIONS.find((m) => m.mutationId === id);
      if (found) newlyUnlocked.push(found);
    }
  };

  if (progress.buildingsDemolished >= 3) grant('building_demolisher');
  if (progress.grabThrows >= 3 || progress.wins >= 2) grant('explosive_throws');

  const beatHardOrAbove = Object.values(progress.highestDifficultyBeaten).some(
    (d) => d && DIFFICULTY_RANK[d] >= DIFFICULTY_RANK.hard
  );
  if (progress.successfulParries >= 3 || beatHardOrAbove) grant('parry_shockwave');

  return newlyUnlocked;
}

export function evaluateNewSkinUnlocks(progress: PlayerProgress): KaijuSkin[] {
  const newlyUnlocked: KaijuSkin[] = [];

  const grant = (skinId: string) => {
    if (!progress.unlockedSkins.includes(skinId)) {
      progress.unlockedSkins.push(skinId);
      const found = SKINS.find((s) => s.skinId === skinId);
      if (found) newlyUnlocked.push(found);
    }
  };

  if (progress.wins >= 1) grant('pyroclast_obsidian');
  if (progress.buildingsDemolished >= 3) grant('mecha_kong_gold');
  if (progress.wins >= 2) {
    grant('bramble_titan_frost');
    grant('frost_yeti_aurora');
  }
  if (progress.bestCombo >= 5) {
    grant('cyber_drake_violet');
    grant('abyss_kraken_coral');
  }
  if (progress.arcadeCompletions >= 1) {
    grant('pyroclast_plasma');
    grant('mecha_kong_crimson');
    grant('bramble_titan_magma');
    grant('cyber_drake_hyper');
    grant('frost_yeti_blood');
    grant('abyss_kraken_void');
  }

  return newlyUnlocked;
}

export function recordDifficultyWin(
  progress: PlayerProgress,
  speciesId: KaijuSpecies['speciesId'],
  difficulty: CpuDifficulty
): void {
  const prev = progress.highestDifficultyBeaten[speciesId];
  if (!prev || DIFFICULTY_RANK[difficulty] > DIFFICULTY_RANK[prev]) {
    progress.highestDifficultyBeaten[speciesId] = difficulty;
  }
}

export function recordMatchHistory(
  progress: PlayerProgress,
  entry: Omit<MatchHistoryEntry, 'id' | 'dateISO'>
): void {
  const full: MatchHistoryEntry = {
    ...entry,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    dateISO: new Date().toISOString(),
  };
  progress.matchHistory = [full, ...progress.matchHistory].slice(0, 15);
}
