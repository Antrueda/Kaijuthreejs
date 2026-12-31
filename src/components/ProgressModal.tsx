import { useState } from 'react';
import { Award, Crown, History, Lock, Medal, RotateCcw, Trophy, Unlock, X } from 'lucide-react';
import { ACHIEVEMENTS } from '../game/achievements';
import { CHALLENGES, getChallengeLabel } from '../game/challenges';
import { getMasteryRank, MASTERY_MISSIONS } from '../game/mastery';
import { getMutationProgressInfo, isMutationUnlocked, isSkinUnlocked } from '../game/progressStore';
import { MUTATIONS, ROSTER } from '../game/roster';
import { SKINS } from '../game/skins';
import { CpuDifficulty, GameMode, PlayerProgress, TimeOfDay } from '../game/types';

interface ProgressModalProps {
  progress: PlayerProgress;
  onResetProgress: () => void;
  onClose: () => void;
}

const DIFFICULTY_LABEL: Record<CpuDifficulty, string> = {
  easy: 'Fácil',
  normal: 'Normal',
  hard: 'Difícil',
  nightmare: 'Pesadilla',
};

const MODE_LABEL: Record<GameMode, string> = {
  versus: 'Versus CPU',
  arcade: 'Arcade',
  survival: 'Supervivencia',
  tournament: 'Torneo',
  challenge: 'Reto',
  local_2p: '2P Local',
  online: 'Online',
  practice: 'Práctica',
  ffa_4: '4 Kaiju FFA',
  team_2v2: 'Equipos 2v2',
};

const TIME_LABEL: Record<TimeOfDay, string> = {
  day: 'Día',
  sunset: 'Atardecer',
  night: 'Noche',
};

function formatBestTime(seconds: number | null): string {
  if (seconds === null) return '—';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function ProgressModal({ progress, onResetProgress, onClose }: ProgressModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [tab, setTab] = useState<'summary' | 'mastery' | 'achievements' | 'history' | 'unlocks'>('summary');

  const statItems = [
    { label: 'Partidas', value: progress.matchesPlayed },
    { label: 'Victorias', value: progress.wins, color: 'text-emerald-400' },
    { label: 'Derrotas', value: progress.losses, color: 'text-rose-400' },
    { label: 'KOs Totales', value: progress.totalKos, color: 'text-amber-300' },
    { label: 'Estructuras', value: progress.buildingsDemolished },
    { label: 'Mejor Combo', value: `${progress.bestCombo}×`, color: 'text-sky-300' },
    { label: 'Paradas', value: progress.successfulParries },
    { label: 'Lanzamientos', value: progress.grabThrows },
    { label: 'Arcades', value: progress.arcadeCompletions, color: 'text-amber-300' },
    { label: 'Mejor Arcade', value: formatBestTime(progress.arcadeBestTime), color: 'text-emerald-400' },
    { label: 'Mejor Oleada', value: progress.survivalBestWave, color: 'text-rose-300' },
    { label: 'Torneos', value: progress.tournamentsWon, color: 'text-violet-300' },
    { label: 'Choques', value: progress.clashesTriggered, color: 'text-yellow-300' },
    { label: 'Rugidos', value: progress.tauntsUsed, color: 'text-sky-300' },
  ];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Progreso, Logros e Historial"
    >
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-[#0e1622] border border-white/15 rounded-xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="font-display text-xl font-bold text-white leading-tight">
                Progreso, Logros e Historial
              </h2>
              <p className="text-xs text-slate-400">
                Guardado localmente en este navegador · Desbloquea mutaciones, aspectos y logros
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar progreso"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-white/10 bg-[#0b121c] flex-wrap">
          <button
            type="button"
            onClick={() => setTab('summary')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'summary'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            Resumen
          </button>
          <button
            type="button"
            onClick={() => setTab('mastery')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'mastery'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            Maestría
          </button>
          <button
            type="button"
            onClick={() => setTab('achievements')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'achievements'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Logros ({progress.unlockedAchievements.length}/{ACHIEVEMENTS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'history'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Historial ({progress.matchHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('unlocks')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'unlocks'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 border border-white/10 hover:text-white'
            }`}
          >
            Mutaciones y Aspectos
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {tab === 'summary' && (
            <>
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
                  Estadísticas de Combate
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {statItems.map((item) => (
                    <div
                      key={item.label}
                      className="px-3 py-2.5 rounded-lg bg-slate-900/75 border border-white/10"
                    >
                      <div className="text-[11px] text-slate-400">{item.label}</div>
                      <div className={`font-display text-xl font-bold font-mono-tabular ${item.color ?? 'text-white'}`}>
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
                  Mayor Dificultad CPU Superada
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ROSTER.map((k) => {
                    const beaten = progress.highestDifficultyBeaten[k.speciesId];
                    return (
                      <div
                        key={k.speciesId}
                        className="flex flex-col items-center text-center p-2.5 rounded-lg bg-slate-900/75 border border-white/10 gap-1.5"
                      >
                        <img
                          src={k.portraitSrc}
                          alt={k.monsterName}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded object-cover border"
                          style={{ borderColor: `${k.primaryColor}88` }}
                        />
                        <span className="font-display text-xs font-bold text-white truncate max-w-full">
                          {k.monsterName}
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            beaten ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {beaten ? DIFFICULTY_LABEL[beaten] : 'Sin victoria'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2 flex items-center gap-1.5">
                  <Medal className="w-3.5 h-3.5" />
                  Medallas en Retos Locales
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CHALLENGES.map((ch) => {
                    const rec = progress.challengeRecords?.[ch.id];
                    const medalCls =
                      rec?.medal === 'gold'
                        ? 'text-amber-300'
                        : rec?.medal === 'silver'
                          ? 'text-slate-200'
                          : rec?.medal === 'bronze'
                            ? 'text-orange-300'
                            : 'text-slate-500';
                    return (
                      <div
                        key={ch.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900/75 border border-white/10"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-white truncate">{ch.title}</div>
                          <div className="text-[10px] text-slate-400 font-mono-tabular">
                            Oro ≤{ch.goldSeconds}s · Plata ≤{ch.silverSeconds}s
                          </div>
                        </div>
                        <span className={`text-xs font-bold font-mono-tabular whitespace-nowrap ${medalCls}`}>
                          {rec ? `${getChallengeLabel(rec.medal)} · ${rec.bestSeconds.toFixed(1)}s` : 'Sin medalla'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {tab === 'mastery' && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ROSTER.map((k) => {
                const stats = progress.mastery[k.speciesId];
                const { current, next, progressPct } = getMasteryRank(stats.xp);
                return (
                  <div
                    key={k.speciesId}
                    className="p-3.5 rounded-lg bg-slate-900/80 border border-white/12 space-y-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={k.portraitSrc}
                        alt={k.monsterName}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-md object-cover border-2 shrink-0"
                        style={{ borderColor: current.color }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-white truncate">
                            {k.monsterName}
                          </span>
                          <span
                            className="px-2 py-0.5 rounded text-[10px] font-black uppercase whitespace-nowrap"
                            style={{ backgroundColor: `${current.color}28`, color: current.color, border: `1px solid ${current.color}88` }}
                          >
                            {current.label}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          Recompensa: <span className="text-slate-200">{current.rewardLabel}</span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
                            <div
                              className="h-full transition-[width] duration-150"
                              style={{ width: `${progressPct}%`, backgroundColor: current.color }}
                            />
                          </div>
                          <span className="text-[10px] font-mono-tabular text-slate-300 whitespace-nowrap">
                            {stats.xp} XP{next ? ` / ${next.minXp}` : ' MAX'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1 border-t border-white/8 pt-2">
                      {MASTERY_MISSIONS.map((m) => {
                        const val = Math.min(m.target, stats[m.statKey]);
                        const done = val >= m.target;
                        return (
                          <div key={m.id} className="flex items-center justify-between gap-2 text-[10px]">
                            <span className={done ? 'text-emerald-400 font-semibold' : 'text-slate-300'}>
                              {done ? '✓ ' : ''}{m.label}
                            </span>
                            <span className="font-mono-tabular text-slate-400 whitespace-nowrap">
                              {val}/{m.target} · +{m.xpReward} XP
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {tab === 'achievements' && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {ACHIEVEMENTS.map((ach) => {
                const unlocked = progress.unlockedAchievements.includes(ach.id);
                return (
                  <div
                    key={ach.id}
                    className={`flex items-start gap-3 p-3 rounded-lg border ${
                      unlocked
                        ? 'bg-emerald-950/35 border-emerald-400/40'
                        : 'bg-slate-900/70 border-white/10 opacity-75'
                    }`}
                  >
                    {unlocked ? (
                      <Award className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                    ) : (
                      <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
                    )}
                    <div className="min-w-0">
                      <div className={`text-sm font-semibold ${unlocked ? 'text-white' : 'text-slate-400'}`}>
                        {ach.title}
                      </div>
                      <p className="text-xs text-slate-400 leading-snug">{ach.description}</p>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {tab === 'history' && (
            <section>
              {progress.matchHistory.length === 0 ? (
                <div className="p-6 text-center rounded-lg bg-slate-900/65 border border-white/10 text-sm text-slate-400">
                  Aún no hay combates registrados. ¡Completa tu primera partida!
                </div>
              ) : (
                <div className="divide-y divide-white/8 border border-white/10 rounded-lg overflow-hidden bg-slate-900/65">
                  {progress.matchHistory.map((h) => {
                    const pName = ROSTER.find((r) => r.speciesId === h.playerSpecies)?.monsterName ?? h.playerSpecies;
                    const eName = ROSTER.find((r) => r.speciesId === h.enemySpecies)?.monsterName ?? h.enemySpecies;
                    return (
                      <div key={h.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`font-bold whitespace-nowrap ${
                                h.won ? 'text-emerald-400' : 'text-rose-400'
                              }`}
                            >
                              {h.won ? 'VICTORIA' : 'DERROTA'}
                            </span>
                            <span className="font-semibold text-white truncate">
                              {pName} vs {eName}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {MODE_LABEL[h.mode]} · {h.arenaName} ({TIME_LABEL[h.timeOfDay]})
                          </div>
                        </div>
                        <div className="text-right font-mono-tabular shrink-0 text-[11px] text-slate-300">
                          <div>{formatBestTime(h.matchTime)}</div>
                          <div className="text-amber-300">
                            {h.kos} KO · {h.bestCombo}×
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {tab === 'unlocks' && (
            <>
              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
                  Mutaciones ({progress.unlockedMutations.length}/{MUTATIONS.length})
                </h3>
                <div className="divide-y divide-white/8 border border-white/10 rounded-lg overflow-hidden bg-slate-900/65">
                  {MUTATIONS.map((m) => {
                    const unlocked = isMutationUnlocked(progress, m.mutationId);
                    const info = getMutationProgressInfo(progress, m.mutationId);
                    return (
                      <div
                        key={m.mutationId}
                        className="flex items-start justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          {unlocked ? (
                            <Unlock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className={`text-sm font-semibold ${unlocked ? 'text-white' : 'text-slate-400'}`}>
                              {m.title}
                            </div>
                            <p className="text-xs text-slate-400 leading-snug">{m.description}</p>
                            {!unlocked && (
                              <p className="text-[11px] text-amber-300 font-mono-tabular mt-0.5">
                                Requisito: {info.label}
                              </p>
                            )}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 text-[11px] font-semibold whitespace-nowrap ${
                            unlocked ? 'text-emerald-400' : 'text-slate-500'
                          }`}
                        >
                          {unlocked ? 'Desbloqueada' : 'Bloqueada'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section>
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
                  Aspectos Desbloqueables ({progress.unlockedSkins.length}/{SKINS.length})
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SKINS.map((skin) => {
                    const unlocked = isSkinUnlocked(progress, skin.skinId);
                    const species = ROSTER.find((r) => r.speciesId === skin.speciesId);
                    return (
                      <div
                        key={skin.skinId}
                        className="flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg bg-slate-900/75 border border-white/10"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-6 h-6 rounded-md border border-white/25 shrink-0"
                            style={{
                              background: `linear-gradient(135deg, ${skin.accentHex}, ${skin.emissiveHex})`,
                              opacity: unlocked ? 1 : 0.45,
                            }}
                          />
                          <div className="min-w-0">
                            <div
                              className={`text-xs font-semibold truncate ${
                                unlocked ? 'text-white' : 'text-slate-400'
                              }`}
                            >
                              {skin.name}
                            </div>
                            <div className="text-[11px] text-slate-400 truncate">
                              {species?.monsterName}
                              {!unlocked && ` · ${skin.unlockRequirementLabel}`}
                            </div>
                          </div>
                        </div>
                        {unlocked ? (
                          <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            </>
          )}
        </div>

        {/* Footer with inline reset confirmation */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-white/10 bg-[#0b121c]">
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rose-300 font-medium">¿Reiniciar todas las estadísticas y desbloqueos?</span>
              <button
                type="button"
                onClick={() => {
                  onResetProgress();
                  setConfirmReset(false);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 hover:bg-white/5 text-xs font-medium text-slate-300 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reiniciar progreso
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
