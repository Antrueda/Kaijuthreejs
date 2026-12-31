export enum CombatState {
  NORMAL = 'NORMAL',
  PARRYING = 'PARRYING',
  SHIELDING = 'SHIELDING',
  SHIELD_BROKEN = 'SHIELD_BROKEN',
  DODGING = 'DODGING',
  HITSTUN = 'HITSTUN',
  LAUNCHED = 'LAUNCHED',
  GRABBED = 'GRABBED',
  KNOCKED_DOWN = 'KNOCKED_DOWN',
  GETTING_UP = 'GETTING_UP',
  HANGING_ON_LEDGE = 'HANGING_ON_LEDGE',
  STAGGERED = 'STAGGERED',
}

export enum MutationEffectType {
  BOOST_KNOCKBACK = 'BOOST_KNOCKBACK',
  BUILDING_DEMOLISHER = 'BUILDING_DEMOLISHER',
  EXPLOSIVE_THROWS = 'EXPLOSIVE_THROWS',
  PARRY_SHOCKWAVE = 'PARRY_SHOCKWAVE',
  SUPER_ARMOR_WEIGHT = 'SUPER_ARMOR_WEIGHT',
}

export type ArenaId = 'city' | 'beach' | 'mountains' | 'farm' | 'volcano' | 'harbor';

export type GameMode =
  | 'versus'
  | 'local_2p'
  | 'online'
  | 'practice'
  | 'arcade'
  | 'survival'
  | 'tournament'
  | 'challenge'
  | 'ffa_4'
  | 'team_2v2';

export type ChallengeMedal = 'gold' | 'silver' | 'bronze';

export interface ChallengeDef {
  id: string;
  title: string;
  description: string;
  arenaId: ArenaId;
  enemySpecies: KaijuSpecies['speciesId'];
  cpuDifficulty: CpuDifficulty;
  targetKind: 'demolish' | 'ko' | 'damage';
  targetCount: number;
  goldSeconds: number;
  silverSeconds: number;
  bronzeSeconds: number;
}

export interface ChallengeRecord {
  medal: ChallengeMedal;
  bestSeconds: number;
}

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type CpuDifficulty = 'easy' | 'normal' | 'hard' | 'nightmare';

export type PracticeDummyBehavior = 'idle' | 'shield' | 'attack';

export type GamepadVendor = 'xbox' | 'playstation' | 'nintendo' | 'generic';

export type PlayerInputSource =
  | { kind: 'keyboard_p1' }
  | { kind: 'keyboard_p2' }
  | { kind: 'touch_p1' }
  | { kind: 'gamepad'; index: number; vendor: GamepadVendor; label: string };

export interface DetectedGamepad {
  index: number;
  id: string;
  vendor: GamepadVendor;
  label: string;
}

export type StatusEffectType = 'burn' | 'poison' | 'shock' | 'freeze' | 'ink';

export type StructureShape = 'box' | 'cylinder';

export type StructureStyle =
  | 'skyscraper'
  | 'stepped_tower'
  | 'glass_block'
  | 'water_tower'
  | 'lighthouse'
  | 'beach_cabin'
  | 'sea_rock'
  | 'alpine_pillar'
  | 'mountain_lodge'
  | 'barn'
  | 'silo'
  | 'hay_shed'
  | 'obsidian_spire'
  | 'volcano_vent'
  | 'crane_tower'
  | 'container_stack'
  | 'harbor_warehouse';

export interface ArenaStructureSpec {
  x: number;
  z: number;
  shape: StructureShape;
  style: StructureStyle;
  width: number;
  depth: number;
  height: number;
  maxHealth: number;
  reflective?: boolean;
  /** Name of this building in the arena's modelUrl: `<model>_0`, `_1`, `_2` and `_escombros`. */
  model?: string;
}

export type PlatformStyle =
  | 'wood' | 'rock' | 'snow' | 'basalt' | 'hay' | 'metal' | 'concrete' | 'container' | 'boat' | 'basket' | 'wagon';

export interface ArenaPlatformSpec {
  x: number;
  z: number;
  width: number;
  depth: number;
  /** Height of the walkable top. */
  top: number;
  style: PlatformStyle;
  /** Jumped through from below and open underneath. Otherwise the sides are solid all the way down. */
  thin?: boolean;
  /** Height of the drawn body below the top. Default: down to the floor. */
  drop?: number;
  /** Swings `x`, `y`, `z` metres to each side of the spot; `orbit` turns x and y into a wheel. */
  move?: { x?: number; y?: number; z?: number; period: number; phase?: number; orbit?: boolean };
  /** A train: once per `period` it crosses from -reach to reach along z in `seconds`; parked at `z` when events are off. */
  pass?: { reach: number; seconds: number; period: number };
  /** Node in the arena's modelUrl for a moving platform. Still ones are all in its `plataformas` node. */
  model?: string;
}

export interface ArenaHazardSpec {
  x: number;
  z: number;
  blastRadius: number;
  blastDamage: number;
}

export interface ArenaDefinition {
  id: ArenaId;
  name: string;
  subtitle: string;
  accentColor: string;
  fogColor: number;
  fogDensity: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  rimColor: number;
  /** Blender-made buildings, floor and backdrop. Every structure then needs a `model`. */
  modelUrl?: string;
  structures: ArenaStructureSpec[];
  hazards: ArenaHazardSpec[];
  platforms: ArenaPlatformSpec[];
  /** Ring-out distance from the centre in x and z. Default 42. */
  blast?: [number, number];
}

export interface KaijuSpecies {
  speciesId: 'pyroclast' | 'mecha_kong' | 'bramble_titan' | 'cyber_drake' | 'frost_yeti' | 'abyss_kraken';
  monsterName: string;
  archetype: string;
  baseWeight: number;
  walkSpeed: number;
  jumpVelocity: number;
  airControl: number;
  /** Multiplies damage and knockback of every hit this fighter lands. Default 1. */
  attackPower?: number;
  primaryColor: string;
  accentColor: string;
  portraitSrc: string;
  unlockedByDefault: boolean;
}

export interface KaijuMutation {
  mutationId: string;
  title: string;
  description: string;
  effectType: MutationEffectType;
  magnitude: number;
  unlockRequirementLabel?: string;
}

export interface MatchRules {
  stocks: 1 | 3 | 5;
  timeLimitSeconds: 0 | 90 | 180 | 300;
  itemsEnabled: boolean;
  eventsEnabled: boolean;
  initialFury: 0 | 50 | 100;
}

export interface KaijuSkin {
  skinId: string;
  speciesId: KaijuSpecies['speciesId'];
  name: string;
  bodyTint: string;
  accentHex: string;
  emissiveHex: string;
  unlockRequirementLabel: string;
  unlockedByDefault?: boolean;
}

export type PowerUpType = 'heal' | 'fury' | 'shield' | 'orbital_laser' | 'reflect_shield';

export interface AudioSettings {
  master: number; // 0..1
  combat: number; // 0..1
  events: number; // 0..1
  ui: number;     // 0..1
  music: number;  // 0..1
}

export interface AccessibilitySettings {
  highContrast: boolean;
  hudScale: 0.85 | 1 | 1.15 | 1.3;
}

export type MasteryRankId = 'bronce' | 'plata' | 'oro' | 'diamante' | 'leyenda';

export interface KaijuMasteryStats {
  xp: number;
  matches: number;
  wins: number;
  kos: number;
  damageDealt: number;
  finishers: number;
  elementalReactions: number;
  bestCombo: number;
}

export interface RebindableKeys {
  attack: string;
  heavy: string;
  special: string;
  vertical: string;
  grab: string;
  dodge: string;
  jump: string;
  guard: string;
  ultimate: string;
  taunt: string;
  run: string;
}

export interface KeyBindings {
  p1: RebindableKeys;
  p2: RebindableKeys;
}

export interface TournamentMatch {
  stage: 'semi1' | 'semi2' | 'final';
  a: KaijuSpecies['speciesId'];
  b: KaijuSpecies['speciesId'];
  winner: KaijuSpecies['speciesId'] | null;
}

export interface TournamentState {
  playerSpecies: KaijuSpecies['speciesId'];
  semi1: TournamentMatch;
  semi2: TournamentMatch;
  final: TournamentMatch | null;
  currentRound: 'semi1' | 'final' | 'done';
  champion: KaijuSpecies['speciesId'] | null;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export interface MatchHistoryEntry {
  id: string;
  mode: GameMode;
  arenaName: string;
  timeOfDay: TimeOfDay;
  playerSpecies: KaijuSpecies['speciesId'];
  enemySpecies: KaijuSpecies['speciesId'];
  won: boolean;
  matchTime: number;
  kos: number;
  bestCombo: number;
  dateISO: string;
}

export interface PlayerProgress {
  matchesPlayed: number;
  wins: number;
  losses: number;
  totalKos: number;
  buildingsDemolished: number;
  successfulParries: number;
  grabThrows: number;
  bestCombo: number;
  arcadeCompletions: number;
  arcadeBestTime: number | null;
  survivalBestWave: number;
  tournamentsWon: number;
  clashesTriggered: number;
  tauntsUsed: number;
  highestDifficultyBeaten: Record<KaijuSpecies['speciesId'], CpuDifficulty | null>;
  unlockedMutations: string[];
  unlockedSkins: string[];
  unlockedAchievements: string[];
  matchHistory: MatchHistoryEntry[];
  challengeRecords: Record<string, ChallengeRecord>;
  mastery: Record<KaijuSpecies['speciesId'], KaijuMasteryStats>;
}

export interface FloatingDamageItem {
  id: number;
  text: string;
  color: string;
  screenX: number; // 0..100 %
  screenY: number; // 0..100 %
  opacity: number; // 0..1
  scale: number;
}

export interface OffscreenIndicator {
  id: string;
  label: string;
  color: string;
  screenX: number; // % clamped near viewport edges
  screenY: number;
  angleDeg: number; // CSS rotation pointing toward fighter
  distanceMeters: number;
}

export type GamePhase = 'select' | 'playing' | 'paused' | 'match_over';

export interface FighterSnapshot {
  id: string;
  species: KaijuSpecies;
  damagePercent: number;
  shieldHealth: number;
  maxShieldHealth: number;
  dashEnergy: number;
  maxDashEnergy: number;
  combatState: CombatState;
  stocks: number;
  kos: number;
  comboCount: number;
  airComboCount: number;
  currentMoveLabel: string;
  lastHitLabel: string;
  jumpsRemaining: number;
  recoveryAvailable: boolean;
  isGrabbing: boolean;
  grabHoldRemaining: number;
  isGrappled: boolean;
  grappleEscapePercent: number;
  grappleGripPercent: number;
  activeBalance: number;
  activeRagdollMode: 'balanced' | 'off_balance' | 'falling' | 'downed' | 'recovering';
  activeStatus: StatusEffectType | null;
  statusRemaining: number;
  frostLayers: number;
  overdrive: number;
  rooted: boolean;
  snareRemaining: number;
  heat: number;
  heatState: 'warming' | 'molten' | 'cooling';
  grabCooldown: number;
  specialCooldown: number;
  heavyCooldown: number;
  furyMeter: number; // 0..100
  carryingRubble: boolean;
  nearRubble: boolean;
  ledgeHangRemaining: number;
  ultimateName: string;
  isBoss: boolean;
  skinId: string;
  shieldBuffRemaining: number;
  tauntCooldown: number;
  isTaunting: boolean;
  canBurstBreaker: boolean;
  reflectShieldRemaining: number;
  teamId: 0 | 1;
  eliminated: boolean;
  staggerMeter: number; // 0..100
  staggeredRemaining: number;
  comboDamage: number;
  advantageLabel: string | null;
  hitFlashActive: boolean;
  inkBlindRemaining: number;
}

export interface MatchSummary {
  winner: 'player' | 'enemy';
  playerDamageDealt: number;
  enemyDamageDealt: number;
  buildingsDemolishedThisMatch: number;
  bestComboThisMatch: number;
  newlyUnlockedMutations: KaijuMutation[];
  newlyUnlockedSkins: KaijuSkin[];
  newlyUnlockedAchievements: AchievementDef[];
  challengeMedalEarned?: ChallengeMedal | null;
  challengeTimeSeconds?: number | null;
  masteryXpGained?: number;
  masteryRankUp?: MasteryRankId | null;
  finishersThisMatch?: number;
  reactionsThisMatch?: number;
}

export interface OnlineSnapshot {
  status: 'loading' | 'rival_loading' | 'ok' | 'waiting' | 'diverged';
  /** Steps of 1/60 s between a press and its effect. */
  delay: number;
  stalledSteps: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  gameMode: GameMode;
  cpuDifficulty: CpuDifficulty;
  matchRules: MatchRules;
  arcadeStage: number; // 1..4
  arcadeCompleted: boolean;
  survivalWave: number;
  tournamentState: TournamentState | null;
  activeChallenge: ChallengeDef | null;
  challengeProgress: number;
  suddenDeathActive: boolean;
  practiceBehavior: PracticeDummyBehavior;
  arenaId: ArenaId;
  arenaName: string;
  timeOfDay: TimeOfDay;
  timeOfDayLabel: string;
  introTimer: number;
  introLabel: string | null;
  clashSlowMoActive: boolean;
  player: FighterSnapshot;
  enemy: FighterSnapshot;
  fighters: FighterSnapshot[];
  winnerTeam?: 0 | 1 | null;
  winnerFighterId?: string | null;
  matchTime: number;
  timeRemaining: number | null;
  winner: 'player' | 'enemy' | null;
  matchSummary: MatchSummary | null;
  killCamActive: boolean;
  ultimateActive: boolean;
  /** Two fury beams pushing each other: `front` is where they meet, from 0 (at `first`) to 1 (at `second`). */
  beamClash: {
    remaining: number;
    front: number;
    first: { name: string; color: string; presses: number };
    second: { name: string; color: string; presses: number };
    mine: boolean;
  } | null;
  koSlowMoActive: boolean;
  finisherSlowMoActive: boolean;
  weatherLabel: string;
  activeEventLabel: string | null;
  buildingsRemaining: number;
  buildingsTotal: number;
  hazardsRemaining: number;
  selectedMutation: KaijuMutation;
  eventBanner: { text: string; color: string; seq: number } | null;
  impactFlashSeq: number;
  impactFlashColor: string;
  floatingDamages: FloatingDamageItem[];
  offscreenIndicators: OffscreenIndicator[];
  detectedGamepads: DetectedGamepad[];
  p1InputLabel: string;
  p2InputLabel: string;
  muted: boolean;
  autoPausedIdle?: boolean;
  online: OnlineSnapshot | null;
  webglError: string | null;
}
