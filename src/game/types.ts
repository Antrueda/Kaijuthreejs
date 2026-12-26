export enum CombatState {
  NORMAL = 'NORMAL',
  PARRYING = 'PARRYING',
  SHIELDING = 'SHIELDING',
  SHIELD_BROKEN = 'SHIELD_BROKEN',
  DODGING = 'DODGING',
  HITSTUN = 'HITSTUN',
  LAUNCHED = 'LAUNCHED',
  GRABBED = 'GRABBED',
  HANGING_ON_LEDGE = 'HANGING_ON_LEDGE',
}

export enum MutationEffectType {
  BOOST_KNOCKBACK = 'BOOST_KNOCKBACK',
  BUILDING_DEMOLISHER = 'BUILDING_DEMOLISHER',
  EXPLOSIVE_THROWS = 'EXPLOSIVE_THROWS',
  PARRY_SHOCKWAVE = 'PARRY_SHOCKWAVE',
  SUPER_ARMOR_WEIGHT = 'SUPER_ARMOR_WEIGHT',
}

export interface KaijuSpecies {
  speciesId: 'pyroclast' | 'mecha_kong' | 'bramble_titan' | 'cyber_drake';
  monsterName: string;
  archetype: string;
  baseWeight: number;
  walkSpeed: number;
  jumpVelocity: number;
  airControl: number;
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
}

export type GamePhase = 'select' | 'playing' | 'paused' | 'match_over';

export interface FighterSnapshot {
  id: string;
  species: KaijuSpecies;
  damagePercent: number;
  shieldHealth: number;
  maxShieldHealth: number;
  combatState: CombatState;
  stocks: number;
  kos: number;
  lastHitLabel: string;
  grabCooldown: number;
  specialCooldown: number;
}

export interface GameSnapshot {
  phase: GamePhase;
  player: FighterSnapshot;
  enemy: FighterSnapshot;
  matchTime: number;
  winner: 'player' | 'enemy' | null;
  killCamActive: boolean;
  buildingsRemaining: number;
  buildingsTotal: number;
  hazardsRemaining: number;
  selectedMutation: KaijuMutation;
  eventBanner: { text: string; color: string; seq: number } | null;
  muted: boolean;
  webglError: string | null;
}
