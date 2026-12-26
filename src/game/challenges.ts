import { ArenaId, ChallengeDef, ChallengeMedal, KaijuSpecies } from './types';

export const CHALLENGES: ChallengeDef[] = [
  {
    id: 'demolition_rush',
    title: 'Demolición Express',
    description: 'Derrumba 3 estructuras de la ciudad lo más rápido posible.',
    arenaId: 'city',
    enemySpecies: 'bramble_titan',
    cpuDifficulty: 'easy',
    targetKind: 'demolish',
    targetCount: 3,
    goldSeconds: 22,
    silverSeconds: 36,
    bronzeSeconds: 58,
  },
  {
    id: 'boss_blitz',
    title: 'Caza al Titán',
    description: 'Derrota a Pyroclast Jefe (1 vida) en las Montañas.',
    arenaId: 'mountains',
    enemySpecies: 'pyroclast',
    cpuDifficulty: 'hard',
    targetKind: 'ko',
    targetCount: 1,
    goldSeconds: 28,
    silverSeconds: 45,
    bronzeSeconds: 78,
  },
  {
    id: 'combo_trial',
    title: 'Tormenta de Daño',
    description: 'Inflige 120% de daño al rival en tiempo récord.',
    arenaId: 'beach',
    enemySpecies: 'mecha_kong',
    cpuDifficulty: 'normal',
    targetKind: 'damage',
    targetCount: 120,
    goldSeconds: 18,
    silverSeconds: 30,
    bronzeSeconds: 52,
  },
  {
    id: 'sudden_duel',
    title: 'Duelo a 150%',
    description: 'Ambos inician al 150% con 1 vida. ¡Consigue el KO primero!',
    arenaId: 'farm',
    enemySpecies: 'cyber_drake',
    cpuDifficulty: 'hard',
    targetKind: 'ko',
    targetCount: 1,
    goldSeconds: 14,
    silverSeconds: 24,
    bronzeSeconds: 45,
  },
];

export function evaluateChallengeMedal(challenge: ChallengeDef, seconds: number): ChallengeMedal {
  if (seconds <= challenge.goldSeconds) return 'gold';
  if (seconds <= challenge.silverSeconds) return 'silver';
  return 'bronze';
}

export function medalRank(medal: ChallengeMedal | null | undefined): number {
  if (medal === 'gold') return 3;
  if (medal === 'silver') return 2;
  if (medal === 'bronze') return 1;
  return 0;
}

export function getChallengeById(id: string): ChallengeDef {
  return CHALLENGES.find((c) => c.id === id) ?? CHALLENGES[0];
}

export function getChallengeLabel(medal: ChallengeMedal): string {
  if (medal === 'gold') return 'Oro';
  if (medal === 'silver') return 'Plata';
  return 'Bronce';
}

export type { ArenaId, KaijuSpecies };
