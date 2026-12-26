import { AchievementDef, PlayerProgress } from './types';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_blood',
    title: 'Primera Victoria',
    description: 'Gana tu primer combate contra la CPU o en torneo.',
  },
  {
    id: 'combo_master',
    title: 'Furia Encadenada',
    description: 'Logra un combo de 5 golpes o más.',
  },
  {
    id: 'demolition_crew',
    title: 'Demolición Total',
    description: 'Derrumba 5 estructuras en combate.',
  },
  {
    id: 'iron_guard',
    title: 'Reflejos de Acero',
    description: 'Ejecuta 3 paradas perfectas exitosas.',
  },
  {
    id: 'clash_spark',
    title: 'Choque de Titanes',
    description: 'Provoca un Clash chocando ataques al mismo tiempo.',
  },
  {
    id: 'alpha_roar',
    title: 'Rugido Alfa',
    description: 'Usa tu provocación / rugido 3 veces para cargar furia.',
  },
  {
    id: 'wave_survivor',
    title: 'Superviviente',
    description: 'Alcanza la oleada 3 o superior en Supervivencia.',
  },
  {
    id: 'tournament_champ',
    title: 'Campeón del Torneo',
    description: 'Gana un Torneo local de 4 Kaiju.',
  },
  {
    id: 'arcade_legend',
    title: 'Leyenda Arcade',
    description: 'Completa las 4 etapas del Modo Arcade.',
  },
  {
    id: 'nightmare_slayer',
    title: 'Pesadilla Superada',
    description: 'Derrota a la CPU en dificultad Pesadilla.',
  },
];

export function evaluateNewAchievements(progress: PlayerProgress): AchievementDef[] {
  const newlyUnlocked: AchievementDef[] = [];

  const grant = (id: string) => {
    if (!progress.unlockedAchievements.includes(id)) {
      progress.unlockedAchievements.push(id);
      const def = ACHIEVEMENTS.find((a) => a.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  if (progress.wins >= 1) grant('first_blood');
  if (progress.bestCombo >= 5) grant('combo_master');
  if (progress.buildingsDemolished >= 5) grant('demolition_crew');
  if (progress.successfulParries >= 3) grant('iron_guard');
  if (progress.clashesTriggered >= 1) grant('clash_spark');
  if (progress.tauntsUsed >= 3) grant('alpha_roar');
  if (progress.survivalBestWave >= 3) grant('wave_survivor');
  if (progress.tournamentsWon >= 1) grant('tournament_champ');
  if (progress.arcadeCompletions >= 1) grant('arcade_legend');
  if (Object.values(progress.highestDifficultyBeaten).some((d) => d === 'nightmare')) {
    grant('nightmare_slayer');
  }

  return newlyUnlocked;
}
