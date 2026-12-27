import { ACHIEVEMENTS } from './achievements';
import { ARENAS } from './arenas';
import { CHALLENGES } from './challenges';
import { MASTERY_MISSIONS, MASTERY_RANKS } from './mastery';
import { PRODUCTION_CHARACTER_ASSETS } from './models/productionAssetManifest';
import { CHARACTER_PROFILES, UNIVERSAL_COMMANDS } from './movelist';
import { loadProgress } from './progressStore';
import { MUTATIONS, ROSTER } from './roster';
import { loadSettings, SavedSettings } from './settingsStore';
import { SKINS } from './skins';

export interface KaijuMigrationExport {
  schemaVersion: '1.0.0';
  app: 'KaijuBrawler';
  stage: '13';
  exportedAt: string;
  summary: {
    kaijuCount: number;
    glbProductionCount: number;
    arenasCount: number;
    mutationsCount: number;
    skinsCount: number;
    challengesCount: number;
    achievementsCount: number;
    totalAnimationClips: number;
  };
  roster: Array<Omit<(typeof ROSTER)[number], 'portraitSrc'> & { portraitAsset: string }>;
  arenas: typeof ARENAS;
  mutations: typeof MUTATIONS;
  skins: typeof SKINS;
  challenges: typeof CHALLENGES;
  achievements: typeof ACHIEVEMENTS;
  mastery: {
    ranks: typeof MASTERY_RANKS;
    missions: typeof MASTERY_MISSIONS;
  };
  movelist: {
    universal: typeof UNIVERSAL_COMMANDS;
    bySpecies: typeof CHARACTER_PROFILES;
  };
  productionAssets: typeof PRODUCTION_CHARACTER_ASSETS;
  combatConstants: {
    arenaSizeMeters: [number, number];
    suddenDeathPercent: number;
    burstBreakerFuryCost: number;
    elementalStatuses: string[];
    elementalReactions: Array<{ pair: [string, string]; label: string; bonusDamagePercent: number }>;
    activeRagdoll: {
      modes: string[];
      speciesStability: Record<string, number>;
      downThresholdEnergy: number;
      offBalanceThresholdEnergy: number;
      baseDownSeconds: number;
      manualRecoverySeconds: number;
      naturalRecoverySeconds: number;
    };
    joltHybridLab: {
      supportedSpecies1v1: string[];
      fixedStepSeconds: number;
      maxSubsteps: number;
      maxAnchorDisplacementMeters: number;
      characterCapsuleRadius: number;
      characterRootToCenter: number;
    };
  };
  localState: {
    progress: ReturnType<typeof loadProgress>;
    audio: SavedSettings['audio'];
    rules: SavedSettings['rules'];
    accessibility: SavedSettings['accessibility'];
    keyBindings: SavedSettings['keys'];
  };
}

export function buildGameDataExport(): KaijuMigrationExport {
  const assetsList = Object.values(PRODUCTION_CHARACTER_ASSETS).filter(Boolean);
  const totalAnimationClips = assetsList.reduce(
    (sum, asset) => sum + (asset?.animationClips?.length ?? 0),
    0
  );
  const savedSettings = loadSettings();

  return {
    schemaVersion: '1.0.0',
    app: 'KaijuBrawler',
    stage: '13',
    exportedAt: new Date().toISOString(),
    summary: {
      kaijuCount: ROSTER.length,
      glbProductionCount: assetsList.length,
      arenasCount: ARENAS.length,
      mutationsCount: MUTATIONS.length,
      skinsCount: SKINS.length,
      challengesCount: CHALLENGES.length,
      achievementsCount: ACHIEVEMENTS.length,
      totalAnimationClips,
    },
    roster: ROSTER.map(({ portraitSrc, ...rest }) => ({
      ...rest,
      portraitAsset: typeof portraitSrc === 'string' ? portraitSrc : '',
    })),
    arenas: ARENAS,
    mutations: MUTATIONS,
    skins: SKINS,
    challenges: CHALLENGES,
    achievements: ACHIEVEMENTS,
    mastery: {
      ranks: MASTERY_RANKS,
      missions: MASTERY_MISSIONS,
    },
    movelist: {
      universal: UNIVERSAL_COMMANDS,
      bySpecies: CHARACTER_PROFILES,
    },
    productionAssets: PRODUCTION_CHARACTER_ASSETS,
    combatConstants: {
      arenaSizeMeters: [60, 60],
      suddenDeathPercent: 150,
      burstBreakerFuryCost: 35,
      elementalStatuses: ['burn', 'poison', 'shock', 'freeze', 'ink'],
      elementalReactions: [
        { pair: ['burn', 'shock'], label: 'SOBRECARGA', bonusDamagePercent: 12 },
        { pair: ['burn', 'poison'], label: 'COMBUSTIÓN TÓXICA', bonusDamagePercent: 14 },
        { pair: ['shock', 'poison'], label: 'CORTOCIRCUITO ÁCIDO', bonusDamagePercent: 12 },
        { pair: ['burn', 'freeze'], label: 'FRACTURA CRIO', bonusDamagePercent: 11 },
        { pair: ['shock', 'freeze'], label: 'FRACTURA CRIO', bonusDamagePercent: 11 },
        { pair: ['burn', 'ink'], label: 'IGNICIÓN ABISAL', bonusDamagePercent: 11 },
      ],
      activeRagdoll: {
        modes: ['balanced', 'off_balance', 'falling', 'downed', 'recovering'],
        speciesStability: {
          pyroclast: 1.02,
          mecha_kong: 1.12,
          bramble_titan: 1.18,
          cyber_drake: 0.94,
          frost_yeti: 1.2,
          abyss_kraken: 0.9,
        },
        downThresholdEnergy: 23,
        offBalanceThresholdEnergy: 7,
        baseDownSeconds: 1.28,
        manualRecoverySeconds: 0.42,
        naturalRecoverySeconds: 0.68,
      },
      joltHybridLab: {
        supportedSpecies1v1: [
          'pyroclast',
          'mecha_kong',
          'frost_yeti',
          'bramble_titan',
          'cyber_drake',
          'abyss_kraken',
        ],
        fixedStepSeconds: 1 / 60,
        maxSubsteps: 1,
        maxAnchorDisplacementMeters: 0.95,
        characterCapsuleRadius: 0.68,
        characterRootToCenter: 1.42,
      },
    },
    localState: {
      progress: loadProgress(),
      audio: savedSettings.audio,
      rules: savedSettings.rules,
      accessibility: savedSettings.accessibility,
      keyBindings: savedSettings.keys,
    },
  };
}

export function downloadGameDataJson(): { filename: string; bytes: number; summary: KaijuMigrationExport['summary'] } {
  const payload = buildGameDataExport();
  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `kaijubrawler-stage13-export-${dateStamp}.json`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, bytes: blob.size, summary: payload.summary };
}
