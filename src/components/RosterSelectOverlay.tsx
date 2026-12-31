import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Crown,
  Flame,
  Gamepad2,
  Globe,
  MapPin,
  Medal,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Settings,
  Shuffle,
  Swords,
  Target,
  Trophy,
  Users,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FullscreenButton } from './FullscreenButton';
import heroKeyArt from '../assets/images/kaijubrawler_hero_keyart_1798403527005.jpg';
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
  onOpenOnline: () => void;
  onOpenCommands: () => void;
  onOpenProgress: () => void;
  onOpenSettings: () => void;
  onRandomArena: () => void;
  onRandomPlayer: () => void;
  onPreviewPlayer: () => void;
  onPreviewSpinChange: (enabled: boolean) => void;
  onPreviewNudge: (deltaRadians: number) => void;
  onPreviewDragVelocity: (vel: number) => void;
  onPreviewZoomChange: (zoom: number) => void;
  onPreviewReset: () => void;
  onStart: () => void;
}

const MODE_CARDS: {
  id: GameMode;
  title: string;
  subtitle: string;
  accent: string;
  icon: typeof Swords;
}[] = [
  { id: 'versus', title: 'Versus CPU', subtitle: 'Combate clásico contra IA', accent: '#f59e0b', icon: Swords },
  { id: 'local_2p', title: '2P Local', subtitle: 'Dos jugadores en pantalla', accent: '#10b981', icon: Users },
  { id: 'ffa_4', title: '4 Kaiju FFA', subtitle: 'Todos contra todos', accent: '#ef4444', icon: Flame },
  { id: 'team_2v2', title: 'Equipos 2v2', subtitle: 'Azul vs Rojo con IA', accent: '#0ea5e9', icon: Users },
  { id: 'practice', title: 'Práctica', subtitle: 'Combos, dash y definitivas', accent: '#38bdf8', icon: Target },
  { id: 'arcade', title: 'Arcade', subtitle: '4 etapas hasta el jefe', accent: '#fb923c', icon: Flame },
  { id: 'survival', title: 'Oleadas', subtitle: 'Supervivencia infinita', accent: '#f43f5e', icon: Gamepad2 },
  { id: 'tournament', title: 'Torneo', subtitle: 'Eliminación directa', accent: '#a78bfa', icon: Crown },
  { id: 'challenge', title: 'Retos', subtitle: 'Medallas oro, plata y bronce', accent: '#fbbf24', icon: Medal },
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

export function serializeSource(src: PlayerInputSource): string {
  if (src.kind === 'gamepad') return `gamepad:${src.index}`;
  return src.kind;
}

export function parseSource(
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
  onOpenOnline,
  onOpenCommands,
  onOpenProgress,
  onOpenSettings,
  onRandomArena,
  onRandomPlayer,
  onPreviewSpinChange,
  onPreviewNudge,
  onPreviewDragVelocity,
  onPreviewZoomChange,
  onPreviewReset,
  onStart,
}: RosterSelectOverlayProps) {
  const [heroImgError, setHeroImgError] = useState(false);
  const [spinEnabled, setSpinEnabled] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{ active: boolean; pointerId: number | null; lastX: number; lastTime: number; vel: number }>({
    active: false,
    pointerId: null,
    lastX: 0,
    lastTime: 0,
    vel: 0,
  });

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
                : 'Iniciar Combate';

  const enemyLabel =
    gameMode === 'local_2p'
      ? 'Jugador 2'
      : gameMode === 'practice'
        ? 'Dummy de Práctica'
        : 'Rival CPU';

  const handleToggleSpin = () => {
    const next = !spinEnabled;
    setSpinEnabled(next);
    onPreviewSpinChange(next);
  };

  const handleZoomStep = (delta: number) => {
    const next = Math.max(0.72, Math.min(1.45, Math.round((zoom + delta) * 100) / 100));
    setZoom(next);
    onPreviewZoomChange(next);
  };

  const handleResetView = () => {
    setSpinEnabled(true);
    setZoom(1.0);
    onPreviewReset();
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastTime: performance.now(),
      vel: 0,
    };
    setIsDragging(true);
    onPreviewDragVelocity(0);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    const now = performance.now();
    const dt = Math.max(0.008, (now - state.lastTime) / 1000);
    const dx = e.clientX - state.lastX;
    const deltaYaw = dx * 0.011;
    state.lastX = e.clientX;
    state.lastTime = now;
    state.vel = deltaYaw / dt;
    onPreviewNudge(deltaYaw);
  };

  const handleStagePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;
    state.active = false;
    state.pointerId = null;
    setIsDragging(false);
    if (Math.abs(state.vel) > 0.25) {
      onPreviewDragVelocity(Math.max(-6.5, Math.min(6.5, state.vel * 0.72)));
    }
  };

  const handleStageWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    handleZoomStep(e.deltaY > 0 ? 0.09 : -0.09);
  };

  const utilityButtons = (
    <>
      <FullscreenButton className="px-3 py-2 bg-[#0b111b]/88 hover:bg-slate-800 border border-white/15 rounded-lg transition-colors shrink-0 cursor-pointer" />
      <button
        type="button"
        onClick={onOpenProgress}
        aria-label="Progreso"
        className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/88 hover:bg-slate-800 border border-white/15 text-slate-100 font-semibold text-xs sm:text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Trophy className="w-4 h-4 text-amber-400" />
        <span className="hidden lg:inline">Progreso</span>
      </button>
      <button
        type="button"
        onClick={onOpenCommands}
        aria-label="Comandos"
        className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/88 hover:bg-slate-800 border border-white/15 text-slate-100 font-semibold text-xs sm:text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <BookOpen className="w-4 h-4 text-amber-400" />
        <span className="hidden lg:inline">Comandos</span>
      </button>
      <button
        type="button"
        onClick={onOpenSettings}
        aria-label="Ajustes"
        className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/88 hover:bg-slate-800 border border-white/15 text-slate-100 font-semibold text-xs sm:text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Settings className="w-4 h-4 text-amber-400" />
        <span className="hidden lg:inline">Ajustes</span>
      </button>
    </>
  );

  // =========================================================================
  // SCREEN 1: DEDICATED START SCREEN (Generated Key Art, No Live 3D Map)
  // =========================================================================
  if (lobbyScreen === 'menu') {
    return (
      <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto bg-[#060a12] text-slate-100">
        {/* Background Key Art with CSS fallback */}
        <div
          className="fixed inset-0 z-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 22% 38%, rgba(245,158,11,0.28), transparent 46%), radial-gradient(circle at 78% 36%, rgba(56,189,248,0.26), transparent 48%), #060a12',
          }}
        >
          {!heroImgError && (
            <img
              src={heroKeyArt}
              alt="Enfrentamiento de titanes Kaiju en puerto en tormenta"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgError(true)}
              className="w-full h-full object-cover object-center opacity-90"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#060a12]/72 via-[#060a12]/42 to-[#060a12]/96" />
          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#060a12] via-[#060a12]/80 to-transparent" />
        </div>

        {/* Clean 3-zone top bar */}
        <header className="relative z-10 flex items-center justify-between gap-2 sm:gap-4 px-5 sm:px-8 py-4 border-b border-white/10">
          <span className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            KaijuBrawler
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-200">
            <button
              type="button"
              onClick={onOpenProgress}
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Progreso
            </button>
            <button
              type="button"
              onClick={onOpenCommands}
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Comandos
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Ajustes
            </button>
          </nav>
          <div className="flex items-center gap-2 shrink-0">
            <FullscreenButton className="p-2 rounded-lg bg-[#0b111b]/88 hover:bg-slate-800 border border-white/15 transition-colors cursor-pointer" />
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Ajustes"
              className="md:hidden p-2 rounded-lg bg-[#0b111b]/88 border border-white/15 cursor-pointer"
            >
              <Settings className="w-4 h-4 text-amber-400" />
            </button>
            <button
              type="button"
              onClick={() => {
                onSelectMode('versus');
                onChangeLobbyScreen('fighters');
              }}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Jugar ahora
            </button>
          </div>
        </header>

        {/* Hero title + balanced 3x3 mode grid */}
        <main className="relative z-10 w-full max-w-[1160px] mx-auto px-5 sm:px-8 pt-6 pb-8 flex flex-col justify-end flex-1 gap-7">
          <div className="max-w-2xl">
            <h1
              className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-white leading-[0.98]"
              style={{ textWrap: 'balance' }}
            >
              Combate de titanes en 3D
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl">
              6 Kaiju únicos · 6 escenarios destructibles · Correr con Shift · Dash direccional y definitivas
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onSelectMode('versus');
                  onChangeLobbyScreen('fighters');
                }}
                className="flex items-center gap-2 px-7 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base sm:text-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Swords className="w-5 h-5" />
                Jugar Versus
              </button>
              <button
                type="button"
                onClick={onOpenOnline}
                className="flex items-center gap-2 px-7 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-base sm:text-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Globe className="w-5 h-5" />
                Jugar online
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectMode('practice');
                  onChangeLobbyScreen('fighters');
                }}
                className="flex items-center gap-2 px-5 py-3 rounded-lg bg-[#0d141f]/88 hover:bg-slate-800 border border-white/20 text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap cursor-pointer"
              >
                <Target className="w-4 h-4 text-sky-400" />
                Entrenar en Práctica
              </button>
            </div>
          </div>

          <section aria-label="Modos de juego">
            <div className="mb-3 flex items-center justify-between gap-2 text-xs text-slate-300">
              <span className="font-semibold text-slate-200">Elige un modo de juego</span>
              <span className="hidden sm:inline text-slate-400">
                9 modos disponibles · Ctrl/L Dash · C Escudo
              </span>
            </div>
            {/* Balanced 3x3 grid — zero orphan cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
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
                    className={`group flex items-center gap-3.5 text-left px-4 py-3.5 rounded-xl bg-[#0b111b]/88 hover:bg-slate-800/95 border transition-colors cursor-pointer ${
                      isSelected ? 'border-amber-400' : 'border-white/15 hover:border-white/35'
                    }`}
                  >
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${m.accent}24`, color: m.accent }}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-base font-bold text-white leading-tight whitespace-nowrap truncate">
                        {m.title}
                      </div>
                      <div className="text-xs text-slate-400 leading-snug truncate mt-0.5">
                        {m.subtitle}
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-amber-300 transition-colors shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // SCREEN 2: COMFORTABLE FIGHTER SELECT (Roster Left · 360° Turntable · Right)
  // =========================================================================
  if (lobbyScreen === 'fighters') {
    const goesToArena = modeUsesArenaStep(gameMode);

    return (
      <div className="absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-5 short:p-2 pointer-events-none">
        <header className="flex flex-wrap items-center justify-between gap-2.5 pointer-events-auto">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onChangeLobbyScreen('menu')}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Inicio
            </button>
            <span className="font-display text-base sm:text-lg font-bold text-white whitespace-nowrap drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
              {currentModeInfo.title} · Elige tu Kaiju
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {utilityButtons}
            <button
              type="button"
              onClick={onRandomPlayer}
              className="flex items-center gap-1.5 px-3 py-2 bg-[#0b111b]/92 hover:bg-slate-800 border border-white/15 text-slate-100 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-3.5 h-3.5 text-amber-400" />
              Azar
            </button>
            {goesToArena ? (
              <button
                type="button"
                onClick={() => onChangeLobbyScreen('arena')}
                className="flex items-center gap-1.5 px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-sm sm:text-base rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Elegir escenario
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

        <div className="flex-1 flex items-stretch justify-between gap-4 my-3 short:my-1.5 min-h-0">
          {/* Left column: comfortable 6-Kaiju selector + active species stats */}
          <aside className="hidden lg:flex flex-col w-72 bg-[#0b111b]/90 border border-white/15 rounded-xl p-3.5 pointer-events-auto justify-between overflow-y-auto">
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">Plantel (6 Kaiju)</div>
              <div className="grid grid-cols-2 gap-2">
                {ROSTER.map((s) => {
                  const isP1 = s.speciesId === playerId;
                  const rank = getMasteryRank(progress.mastery[s.speciesId]?.xp ?? 0).current;
                  return (
                    <button
                      key={s.speciesId}
                      type="button"
                      onClick={() => onSelectPlayer(s.speciesId)}
                      className={`group flex flex-col text-left rounded-lg overflow-hidden border transition-colors cursor-pointer bg-slate-900/90 ${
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
                        <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/90 to-transparent" />
                        <span className="absolute bottom-1 left-2 right-2 font-display text-xs font-bold text-white leading-tight truncate">
                          {s.monsterName}
                        </span>
                      </div>
                      <div className="flex items-center justify-between px-2 py-1 text-[10px] text-slate-400">
                        <span className="truncate">{rank.label}</span>
                        <span className={`font-mono-tabular font-bold ${isP1 ? 'text-amber-300' : 'text-slate-500'}`}>
                          {isP1 ? 'P1' : s.walkSpeed}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 mt-3 border-t border-white/10 space-y-2 text-xs">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-display text-lg font-bold text-white truncate">{playerSpecies.monsterName}</span>
                <span className="text-[11px] text-amber-300 whitespace-nowrap">{playerSpecies.archetype}</span>
              </div>
              {[
                { label: 'Velocidad', value: playerSpecies.walkSpeed, max: 16 },
                { label: 'Salto', value: playerSpecies.jumpVelocity, max: 16 },
                { label: 'Peso', value: playerSpecies.baseWeight, max: 140 },
              ].map((stat) => (
                <div key={stat.label} className="space-y-0.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-300">
                    <span>{stat.label}</span>
                    <span className="font-mono-tabular font-bold text-white">{stat.value}</span>
                  </div>
                  <div className="h-1.5 w-full rounded-sm bg-slate-800 overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-200"
                      style={{
                        width: `${Math.min(100, (stat.value / stat.max) * 100)}%`,
                        backgroundColor: playerSpecies.primaryColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </aside>

          {/* Center open 3D turntable stage with unlimited drag-to-rotate & zoom */}
          <div
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerUp={handleStagePointerEnd}
            onPointerCancel={handleStagePointerEnd}
            onWheel={handleStageWheel}
            className={`flex-1 relative pointer-events-auto touch-none select-none flex flex-col justify-end items-center ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            aria-label="Vista 3D interactiva del Kaiju. Arrastra para girar."
          >
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="mb-1 flex short:hidden flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#0b111b]/88 border border-white/15 cursor-default"
            >
              <span className="hidden sm:inline text-[11px] text-slate-400 px-1.5">
                Arrastra para girar 360°
              </span>
              <button
                type="button"
                onClick={() => onPreviewNudge(-Math.PI / 5)}
                aria-label="Girar izquierda"
                className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-100 border border-white/10 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleToggleSpin}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  spinEnabled
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                    : 'bg-slate-900 border-white/15 text-slate-200 hover:bg-slate-800'
                }`}
              >
                {spinEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {spinEnabled ? 'Pausar giro' : 'Reanudar giro'}
              </button>
              <button
                type="button"
                onClick={() => onPreviewNudge(Math.PI / 5)}
                aria-label="Girar derecha"
                className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-100 border border-white/10 transition-colors cursor-pointer"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomStep(-0.14)}
                aria-label="Acercar"
                className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-100 border border-white/10 transition-colors cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomStep(0.14)}
                aria-label="Alejar"
                className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-100 border border-white/10 transition-colors cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                className="px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 border border-white/10 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                Centrar
              </button>
            </div>
          </div>

          {/* Right column: customization panel */}
          <aside className="hidden md:flex flex-col w-72 bg-[#0b111b]/90 border border-white/15 rounded-xl p-3.5 space-y-2.5 pointer-events-auto overflow-y-auto">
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
                className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
              >
                {playerSkins.map((skin) => {
                  const unlocked = isSkinUnlocked(progress, skin.skinId);
                  return (
                    <option key={skin.skinId} value={skin.skinId} disabled={!unlocked}>
                      {unlocked ? skin.name : `${skin.name} — ${skin.unlockRequirementLabel}`}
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
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
                >
                  {ROSTER.map((s) => (
                    <option key={s.speciesId} value={s.speciesId}>
                      {s.monsterName} · {s.archetype}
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
                className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
              >
                {MUTATIONS.map((m) => {
                  const unlocked = isMutationUnlocked(progress, m.mutationId);
                  const info = getMutationProgressInfo(progress, m.mutationId);
                  return (
                    <option key={m.mutationId} value={m.mutationId} disabled={!unlocked}>
                      {unlocked ? m.title : `${m.title} — ${info.label}`}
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
                        className={`px-2 py-1.5 rounded-md border text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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
                className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
              >
                <option value="keyboard_p1">Teclado P1 (WASD · Shift · C · Ctrl/L)</option>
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
                  className="w-full px-2.5 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-slate-100"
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
              <div className="space-y-1.5 pt-2 border-t border-white/10">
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

            <div className="pt-2 mt-auto border-t border-white/10 text-[11px] text-slate-400 leading-relaxed">
              Controles P1: <strong className="text-slate-200">Shift</strong> correr ·{' '}
              <strong className="text-slate-200">Ctrl/L</strong> dash ·{' '}
              <strong className="text-slate-200">C</strong> escudo
            </div>
          </aside>
        </div>

        {/* Compact portrait strip for tablet/mobile where the left sidebar is hidden */}
        <div className="lg:hidden w-full bg-[#0b111b]/92 border border-white/15 rounded-xl p-2.5 short:p-1.5 pointer-events-auto">
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {ROSTER.map((s) => {
              const isP1 = s.speciesId === playerId;
              return (
                <button
                  key={s.speciesId}
                  type="button"
                  onClick={() => onSelectPlayer(s.speciesId)}
                  className={`flex flex-col text-left rounded-lg overflow-hidden border transition-colors cursor-pointer bg-slate-900/90 ${
                    isP1 ? 'border-amber-400' : 'border-white/10'
                  }`}
                >
                  <div className="relative aspect-[4/3] short:aspect-auto short:h-14 w-full overflow-hidden bg-slate-950">
                    <img
                      src={s.portraitSrc}
                      alt={s.monsterName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover object-top short:object-[50%_35%]"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/90 to-transparent" />
                    <span className="absolute bottom-1 left-1.5 right-1.5 font-display text-[11px] font-bold text-white leading-tight truncate">
                      {s.monsterName}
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
  // SCREEN 3: ARENA SELECT (Versus, 2P Local, Practice, FFA, 2v2)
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
          <span className="font-display text-base sm:text-lg font-bold text-white whitespace-nowrap drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)]">
            {activeArena.name} · {playerSpecies.monsterName} vs {enemySpecies.monsterName}
          </span>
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
                  <MapPin className="w-3.5 h-3.5 shrink-0" style={{ color: a.accentColor }} />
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
                <option value={0}>Sin límite</option>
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
