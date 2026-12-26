import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Crown,
  Flame,
  Gamepad2,
  MapPin,
  Medal,
  RotateCw,
  Settings,
  Shuffle,
  Swords,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import { ARENAS } from '../game/arenas';
import { CHALLENGES, getChallengeLabel } from '../game/challenges';
import { getMasteryRank } from '../game/mastery';
import { getMutationProgressInfo, isMutationUnlocked, isSkinUnlocked } from '../game/progressStore';
import { MUTATIONS, ROSTER } from '../game/roster';
import { getSkinsForSpecies } from '../game/skins';
import {
  ArenaId,
  CpuDifficulty,
  DetectedGamepad,
  GameMode,
  KaijuMutation,
  KaijuSpecies,
  MatchRules,
  PlayerInputSource,
  PlayerProgress,
} from '../game/types';

export type LobbyScreen = 'menu' | 'fighters' | 'arena';

interface RosterSelectOverlayProps {
  lobbyScreen: LobbyScreen;
  onChangeLobbyScreen: (screen: LobbyScreen) => void;
  arenaId: ArenaId;
  gameMode: GameMode;
  cpuDifficulty: CpuDifficulty;
  matchRules: MatchRules;
  selectedChallengeId: string;
  playerId: KaijuSpecies['speciesId'];
  playerSkinId: string;
  enemyId: KaijuSpecies['speciesId'];
  mutation: KaijuMutation;
  progress: PlayerProgress;
  detectedGamepads: DetectedGamepad[];
  p1Source: PlayerInputSource;
  p2Source: PlayerInputSource;
  onSelectArena: (id: ArenaId) => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectDifficulty: (diff: CpuDifficulty) => void;
  onSelectMatchRules: (rules: MatchRules) => void;
  onSelectChallenge: (challengeId: string) => void;
  onSelectPlayer: (id: KaijuSpecies['speciesId']) => void;
  onSelectPlayerSkin: (skinId: string) => void;
  onSelectEnemy: (id: KaijuSpecies['speciesId']) => void;
  onSelectMutation: (m: KaijuMutation) => void;
  onSelectP1Source: (src: PlayerInputSource) => void;
  onSelectP2Source: (src: PlayerInputSource) => void;
  onOpenCommands: () => void;
  onOpenProgress: () => void;
  onOpenSettings: () => void;
  onRandomArena: () => void;
  onRandomPlayer: () => void;
  onPreviewPlayer: () => void;
  onStart: () => void;
}

const MODE_CARDS: {
  id: GameMode;
  title: string;
  subtitle: string;
  accent: string;
  icon: typeof Swords;
}[] = [
  { id: 'versus', title: 'Versus CPU', subtitle: 'Elige Kaiju y escenario', accent: '#f59e0b', icon: Swords },
  { id: 'local_2p', title: '2P Local', subtitle: 'Dos jugadores en pantalla', accent: '#10b981', icon: Users },
  { id: 'ffa_4', title: '4 Kaiju FFA', subtitle: 'Todos contra todos', accent: '#ef4444', icon: Flame },
  { id: 'team_2v2', title: 'Equipos 2v2', subtitle: 'Azul vs Rojo con CPU', accent: '#0ea5e9', icon: Users },
  { id: 'practice', title: 'Práctica', subtitle: 'Prueba combos y definitivas', accent: '#38bdf8', icon: Target },
  { id: 'arcade', title: 'Arcade', subtitle: '4 etapas hasta el jefe', accent: '#fb923c', icon: Flame },
  { id: 'survival', title: 'Oleadas', subtitle: 'Supervivencia infinita', accent: '#f43f5e', icon: Gamepad2 },
  { id: 'tournament', title: 'Torneo', subtitle: 'Eliminación directa', accent: '#a78bfa', icon: Crown },
  { id: 'challenge', title: 'Retos', subtitle: 'Medallas oro/plata/bronce', accent: '#fbbf24', icon: Medal },
];

const DIFFICULTIES: { id: CpuDifficulty; label: string }[] = [
  { id: 'easy', label: 'Fácil' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Difícil' },
  { id: 'nightmare', label: 'Pesadilla' },
];

function modeUsesArenaStep(mode: GameMode): boolean {
  return (
    mode === 'versus' ||
    mode === 'local_2p' ||
    mode === 'practice' ||
    mode === 'ffa_4' ||
    mode === 'team_2v2'
  );
}

function serializeSource(src: PlayerInputSource): string {
  if (src.kind === 'gamepad') return `gamepad:${src.index}`;
  return src.kind;
}

function parseSource(
  val: string,
  pads: DetectedGamepad[],
  fallback: PlayerInputSource
): PlayerInputSource {
  if (val === 'keyboard_p1') return { kind: 'keyboard_p1' };
  if (val === 'keyboard_p2') return { kind: 'keyboard_p2' };
  if (val === 'touch_p1') return { kind: 'touch_p1' };
  if (val.startsWith('gamepad:')) {
    const idx = Number(val.slice('gamepad:'.length));
    const pad = pads.find((p) => p.index === idx);
    if (pad) {
      return { kind: 'gamepad', index: pad.index, vendor: pad.vendor, label: pad.label };
    }
  }
  return fallback;
}

export function RosterSelectOverlay({
  lobbyScreen,
  onChangeLobbyScreen,
  arenaId,
  gameMode,
  cpuDifficulty,
  matchRules,
  selectedChallengeId,
  playerId,
  playerSkinId,
  enemyId,
  mutation,
  progress,
  detectedGamepads,
  p1Source,
  p2Source,
  onSelectArena,
  onSelectMode,
  onSelectDifficulty,
  onSelectMatchRules,
  onSelectChallenge,
  onSelectPlayer,
  onSelectPlayerSkin,
  onSelectEnemy,
  onSelectMutation,
  onSelectP1Source,
  onSelectP2Source,
  onOpenCommands,
  onOpenProgress,
  onOpenSettings,
  onRandomArena,
  onRandomPlayer,
  onPreviewPlayer,
  onStart,
}: RosterSelectOverlayProps) {
  const playerSpecies = ROSTER.find((s) => s.speciesId === playerId) ?? ROSTER[0];
  const enemySpecies = ROSTER.find((s) => s.speciesId === enemyId) ?? ROSTER[1];
  const activeArena = ARENAS.find((a) => a.id === arenaId) ?? ARENAS[0];
  const playerSkins = getSkinsForSpecies(playerId);
  const currentModeInfo = MODE_CARDS.find((m) => m.id === gameMode) ?? MODE_CARDS[0];

  const startLabel =
    gameMode === 'practice'
      ? 'Entrar a Práctica'
      : gameMode === 'local_2p'
        ? 'Iniciar 2P Local'
        : gameMode === 'arcade'
          ? 'Iniciar Arcade'
          : gameMode === 'survival'
            ? 'Iniciar Oleadas'
            : gameMode === 'tournament'
              ? 'Iniciar Torneo'
              : gameMode === 'challenge'
                ? 'Iniciar Reto'
                : '¡Iniciar Combate!';

  const enemyLabel =
    gameMode === 'local_2p'
      ? 'Jugador 2'
      : gameMode === 'practice'
        ? 'Dummy de Práctica'
        : 'Rival CPU';

  const utilityButtons = (
    <>
      <button
        type="button"
        onClick={onOpenProgress}
        className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 font-semibold text-xs sm:text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Trophy className="w-4 h-4 text-amber-400" />
        Progreso
      </button>
      <button
        type="button"
        onClick={onOpenCommands}
        className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 font-semibold text-xs sm:text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <BookOpen className="w-4 h-4 text-amber-400" />
        Comandos
      </button>
      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="Ajustes"
        className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 font-semibold text-xs sm:text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Settings className="w-4 h-4 text-amber-400" />
        <span className="hidden sm:inline">Ajustes</span>
      </button>
    </>
  );

  // =========================================================================
  // SCREEN 1: MAIN MENU (all game modes, open 3D arena showcase)
  // =========================================================================
  if (lobbyScreen === 'menu') {
    return (
      <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
        <header className="flex flex-wrap items-start justify-between gap-3 pointer-events-auto">
          <div>
            <h1 className="font-display text-4xl sm:text-6xl font-bold tracking-tight text-white drop-shadow-[0_3px_14px_rgba(0,0,0,0.85)]">
              KaijuBrawler
            </h1>
            <p className="text-xs sm:text-sm text-slate-100/90 mt-1 drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)]">
              6 Kaiju únicos · 6 escenarios interactivos · Reacciones elementales · Música dinámica
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">{utilityButtons}</div>
        </header>

        <div className="w-full max-w-[1160px] mx-auto pointer-events-auto">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-200 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]">
              Selecciona un modo de juego
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {MODE_CARDS.map((m) => {
              const Icon = m.icon;
              const isSelected = m.id === gameMode;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    onSelectMode(m.id);
                    onChangeLobbyScreen('fighters');
                  }}
                  className={`group flex flex-col items-start text-left p-3 rounded-xl bg-[#0b111b]/92 hover:bg-slate-800/95 border transition-colors cursor-pointer min-h-[96px] ${
                    isSelected ? 'border-amber-400' : 'border-white/15 hover:border-white/35'
                  }`}
                >
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center mb-2"
                    style={{ backgroundColor: `${m.accent}26`, color: m.accent }}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="font-display text-sm sm:text-base font-bold text-white leading-tight whitespace-nowrap">
                    {m.title}
                  </span>
                  <span className="text-[11px] text-slate-400 leading-snug mt-0.5">
                    {m.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 2: FIGHTER SELECT (zoomed 3D P1 preview in center + 6 Kaiju portraits)
  // =========================================================================
  if (lobbyScreen === 'fighters') {
    const goesToArena = modeUsesArenaStep(gameMode);

    return (
      <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
        <header className="flex flex-wrap items-center justify-between gap-2.5 pointer-events-auto">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChangeLobbyScreen('menu')}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Modos
            </button>
            <div className="px-3 py-1.5 rounded-lg bg-[#0b111b]/92 border border-white/15 flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: currentModeInfo.accent }}
              />
              <span className="font-display text-sm sm:text-base font-bold text-white whitespace-nowrap">
                {currentModeInfo.title} · Elige tu Kaiju
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onRandomPlayer}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-amber-400" />
              Azar
            </button>
            <button
              type="button"
              onClick={onPreviewPlayer}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5 text-sky-400" />
              Girar 3D
            </button>
            {goesToArena ? (
              <button
                type="button"
                onClick={() => onChangeLobbyScreen('arena')}
                className="flex items-center gap-1.5 px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm sm:text-base rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Elegir Escenario
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onStart}
                className="flex items-center gap-1.5 px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm sm:text-base rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {startLabel}
              </button>
            )}
          </div>
        </header>

        {/* Center stays completely OPEN so the zoomed rotating 3D Kaiju shines! */}
        <div className="flex-1 flex items-center justify-between gap-4 my-3 pointer-events-none">
          {/* Left compact P1 identity card with portrait */}
          <div className="hidden lg:flex flex-col w-60 bg-[#0b111b]/92 border border-white/15 rounded-xl overflow-hidden pointer-events-auto">
            <div className="relative aspect-[4/3] w-full bg-slate-950">
              <img
                src={playerSpecies.portraitSrc}
                alt={playerSpecies.monsterName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top"
              />
              <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#0b111b] to-transparent" />
              <div className="absolute bottom-2 left-3 right-3">
                <div className="font-display text-xl font-bold text-white leading-tight">
                  {playerSpecies.monsterName}
                </div>
                <div className="text-[11px] text-amber-300 font-semibold">
                  {playerSpecies.archetype}
                </div>
              </div>
            </div>
            <div className="p-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between text-slate-300">
                <span>Velocidad</span>
                <span className="font-mono-tabular font-bold text-white">{playerSpecies.walkSpeed}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Salto</span>
                <span className="font-mono-tabular font-bold text-white">{playerSpecies.jumpVelocity}</span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span>Peso</span>
                <span className="font-mono-tabular font-bold text-white">{playerSpecies.baseWeight}</span>
              </div>
            </div>
          </div>

          {/* Right compact customization drawer */}
          <div className="hidden md:flex flex-col w-72 bg-[#0b111b]/92 border border-white/15 rounded-xl p-3.5 space-y-2.5 pointer-events-auto ml-auto">
            <div>
              <label htmlFor="skin-select-d" className="block text-[11px] text-slate-400 mb-1">
                Aspecto P1
              </label>
              <select
                id="skin-select-d"
                value={playerSkinId}
                onChange={(e) => {
                  const chosen = e.target.value;
                  if (isSkinUnlocked(progress, chosen)) onSelectPlayerSkin(chosen);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
              >
                {playerSkins.map((skin) => {
                  const unlocked = isSkinUnlocked(progress, skin.skinId);
                  return (
                    <option key={skin.skinId} value={skin.skinId} disabled={!unlocked}>
                      {unlocked ? skin.name : `🔒 ${skin.name} — ${skin.unlockRequirementLabel}`}
                    </option>
                  );
                })}
              </select>
            </div>

            {gameMode !== 'arcade' && gameMode !== 'survival' && gameMode !== 'tournament' && gameMode !== 'challenge' && (
              <div>
                <label htmlFor="cpu-select-d" className="block text-[11px] text-slate-400 mb-1">
                  {enemyLabel}
                </label>
                <select
                  id="cpu-select-d"
                  value={enemySpecies.speciesId}
                  onChange={(e) => onSelectEnemy(e.target.value as KaijuSpecies['speciesId'])}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
                >
                  {ROSTER.map((s) => (
                    <option key={s.speciesId} value={s.speciesId}>
                      {s.monsterName} ({s.archetype})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="mutation-select-d" className="block text-[11px] text-slate-400 mb-1">
                Mutación ({progress.unlockedMutations.length}/{MUTATIONS.length})
              </label>
              <select
                id="mutation-select-d"
                value={mutation.mutationId}
                onChange={(e) => {
                  const found = MUTATIONS.find((m) => m.mutationId === e.target.value);
                  if (found && isMutationUnlocked(progress, found.mutationId)) onSelectMutation(found);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
              >
                {MUTATIONS.map((m) => {
                  const unlocked = isMutationUnlocked(progress, m.mutationId);
                  const info = getMutationProgressInfo(progress, m.mutationId);
                  return (
                    <option key={m.mutationId} value={m.mutationId} disabled={!unlocked}>
                      {unlocked ? m.title : `🔒 ${m.title} — ${info.label}`}
                    </option>
                  );
                })}
              </select>
            </div>

            {gameMode === 'versus' && (
              <div>
                <div className="text-[11px] text-slate-400 mb-1">Dificultad CPU</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {DIFFICULTIES.map((d) => {
                    const active = cpuDifficulty === d.id;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onSelectDifficulty(d.id)}
                        className={`px-2 py-1 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? d.id === 'nightmare'
                              ? 'bg-rose-500 border-rose-300 text-slate-950'
                              : 'bg-amber-500 border-amber-300 text-slate-950'
                            : 'bg-slate-900 border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="p1-input-d" className="block text-[11px] text-slate-400 mb-1">
                Control P1
              </label>
              <select
                id="p1-input-d"
                value={serializeSource(p1Source)}
                onChange={(e) =>
                  onSelectP1Source(parseSource(e.target.value, detectedGamepads, { kind: 'keyboard_p1' }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
              >
                <option value="keyboard_p1">Teclado P1 (WASD + J/K/U/F)</option>
                <option value="touch_p1">Controles Táctiles</option>
                {detectedGamepads.map((pad) => (
                  <option key={pad.index} value={`gamepad:${pad.index}`}>
                    {pad.label}
                  </option>
                ))}
              </select>
            </div>

            {gameMode === 'local_2p' && (
              <div>
                <label htmlFor="p2-input-d" className="block text-[11px] text-slate-400 mb-1">
                  Control P2
                </label>
                <select
                  id="p2-input-d"
                  value={serializeSource(p2Source)}
                  onChange={(e) =>
                    onSelectP2Source(parseSource(e.target.value, detectedGamepads, { kind: 'keyboard_p2' }))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
                >
                  <option value="keyboard_p2">Teclado P2 (Flechas + Num/I/O/H)</option>
                  {detectedGamepads.map((pad) => (
                    <option key={pad.index} value={`gamepad:${pad.index}`}>
                      {pad.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {gameMode === 'challenge' && (
              <div className="space-y-1.5 pt-1 border-t border-white/10">
                <div className="text-[11px] font-semibold text-amber-300">Selecciona Reto</div>
                <div className="grid grid-cols-1 gap-1.5 max-h-40 overflow-y-auto">
                  {CHALLENGES.map((ch) => {
                    const active = ch.id === selectedChallengeId;
                    const rec = progress.challengeRecords?.[ch.id];
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => onSelectChallenge(ch.id)}
                        className={`text-left px-2.5 py-1.5 rounded-lg border text-[11px] transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-800 border-amber-400 text-white'
                            : 'bg-slate-900/75 border-white/10 text-slate-300 hover:border-white/30'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 font-semibold">
                          <span className="truncate">{ch.title}</span>
                          {rec && (
                            <span className="font-mono-tabular text-[10px] text-amber-300">
                              {getChallengeLabel(rec.medal)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom 6-Kaiju portrait strip */}
        <div className="w-full max-w-[1160px] mx-auto bg-[#0b111b]/92 border border-white/15 rounded-xl p-3 pointer-events-auto">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {ROSTER.map((s) => {
              const isP1 = s.speciesId === playerId;
              const isP2 = s.speciesId === enemyId && goesToArena;
              const rank = getMasteryRank(progress.mastery[s.speciesId]?.xp ?? 0).current;
              return (
                <button
                  key={s.speciesId}
                  type="button"
                  onClick={() => onSelectPlayer(s.speciesId)}
                  className={`flex flex-col text-left rounded-lg overflow-hidden border transition-colors cursor-pointer bg-slate-900/90 ${
                    isP1 ? 'border-amber-400' : 'border-white/10 hover:border-white/35'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                    <img
                      src={s.portraitSrc}
                      alt={s.monsterName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top"
                    />
                    <span
                      className="absolute top-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-black/75"
                      style={{ color: rank.color, border: `1px solid ${rank.color}88` }}
                    >
                      {rank.label}
                    </span>
                    <div className="absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-black/90 to-transparent" />
                    <span className="absolute bottom-1 left-1.5 right-1.5 font-display text-xs sm:text-sm font-bold text-white leading-tight truncate">
                      {s.monsterName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-1.5 py-1 text-[10px] text-slate-400">
                    <span className="truncate">{s.archetype.split(' ')[0]}</span>
                    <span className={`font-mono-tabular font-bold shrink-0 ${isP1 ? 'text-amber-300' : isP2 ? 'text-sky-300' : 'text-slate-500'}`}>
                      {isP1 ? 'P1' : isP2 ? (gameMode === 'local_2p' ? 'P2' : gameMode === 'practice' ? 'DMY' : 'CPU') : `P${s.baseWeight}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 3: ARENA SELECT (Versus, 2P Local, Practice)
  // =========================================================================
  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-6 pointer-events-none">
      <header className="flex flex-wrap items-center justify-between gap-2.5 pointer-events-auto">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onChangeLobbyScreen('fighters')}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Personajes
          </button>
          <div className="px-3 py-1.5 rounded-lg bg-[#0b111b]/92 border border-white/15 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-display text-sm sm:text-base font-bold text-white whitespace-nowrap">
              {activeArena.name}
            </span>
            <span className="text-slate-500 hidden sm:inline">·</span>
            <span className="text-xs text-slate-300 hidden sm:inline whitespace-nowrap">
              {playerSpecies.monsterName} vs {enemySpecies.monsterName}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={onRandomArena}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5 text-amber-400" />
            Escenario al azar
          </button>
          <button
            type="button"
            onClick={onStart}
            className="px-6 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm sm:text-base tracking-wide rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            {startLabel}
          </button>
        </div>
      </header>

      <div className="w-full max-w-[1160px] mx-auto bg-[#0b111b]/92 border border-white/15 rounded-xl p-3.5 sm:p-4 pointer-events-auto space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {ARENAS.map((a) => {
            const active = a.id === arenaId;
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => onSelectArena(a.id)}
                className={`flex flex-col text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-white'
                    : 'bg-slate-900/75 text-slate-300 border-white/10 hover:border-white/35 hover:text-white'
                }`}
                style={active ? { borderColor: a.accentColor } : undefined}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-bold leading-tight whitespace-nowrap truncate">
                    {a.name}
                  </span>
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: a.accentColor }}
                  />
                </div>
                <span className="text-[11px] text-slate-400 leading-snug mt-1">{a.subtitle}</span>
              </button>
            );
          })}
        </div>

        {gameMode !== 'practice' && (
          <div className="border-t border-white/10 pt-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px]">
            <span className="font-semibold text-slate-300 whitespace-nowrap">Reglas</span>
            <label className="flex items-center gap-1.5 text-slate-400">
              <span>Vidas</span>
              <select
                value={matchRules.stocks}
                onChange={(e) =>
                  onSelectMatchRules({
                    ...matchRules,
                    stocks: Number(e.target.value) as MatchRules['stocks'],
                  })
                }
                className="px-2 py-1 rounded bg-slate-900 border border-white/15 text-slate-100 font-mono-tabular"
              >
                <option value={1}>1</option>
                <option value={3}>3</option>
                <option value={5}>5</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-slate-400">
              <span>Tiempo</span>
              <select
                value={matchRules.timeLimitSeconds}
                onChange={(e) =>
                  onSelectMatchRules({
                    ...matchRules,
                    timeLimitSeconds: Number(e.target.value) as MatchRules['timeLimitSeconds'],
                  })
                }
                className="px-2 py-1 rounded bg-slate-900 border border-white/15 text-slate-100 font-mono-tabular"
              >
                <option value={0}>∞</option>
                <option value={90}>1:30</option>
                <option value={180}>3:00</option>
                <option value={300}>5:00</option>
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-slate-400">
              <span>Furia inicial</span>
              <select
                value={matchRules.initialFury}
                onChange={(e) =>
                  onSelectMatchRules({
                    ...matchRules,
                    initialFury: Number(e.target.value) as MatchRules['initialFury'],
                  })
                }
                className="px-2 py-1 rounded bg-slate-900 border border-white/15 text-slate-100 font-mono-tabular"
              >
                <option value={0}>0%</option>
                <option value={50}>50%</option>
                <option value={100}>100%</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() =>
                onSelectMatchRules({ ...matchRules, itemsEnabled: !matchRules.itemsEnabled })
              }
              className={`px-2.5 py-1 rounded border font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                matchRules.itemsEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                  : 'bg-slate-900 border-white/10 text-slate-500'
              }`}
            >
              Cápsulas y Reliquias: {matchRules.itemsEnabled ? 'Sí' : 'No'}
            </button>
            <button
              type="button"
              onClick={() =>
                onSelectMatchRules({ ...matchRules, eventsEnabled: !matchRules.eventsEnabled })
              }
              className={`px-2.5 py-1 rounded border font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                matchRules.eventsEnabled
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-300'
                  : 'bg-slate-900 border-white/10 text-slate-500'
              }`}
            >
              Eventos: {matchRules.eventsEnabled ? 'Sí' : 'No'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
