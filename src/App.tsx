import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Smartphone,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CommandListModal } from './components/CommandListModal';
import { BeamClashBar } from './components/BeamClashBar';
import { ControlsHelp, getControlRows } from './components/ControlsHelp';
import { FighterHUDCard } from './components/FighterHUDCard';
import { FullscreenButton } from './components/FullscreenButton';
import { OnlineLobby } from './components/OnlineLobby';
import { ProgressModal } from './components/ProgressModal';
import { LobbyScreen, RosterSelectOverlay } from './components/RosterSelectOverlay';
import { SettingsModal } from './components/SettingsModal';
import { TouchControlsOverlay } from './components/TouchControlsOverlay';
import { ARENAS } from './game/arenas';
import { CHALLENGES, getChallengeLabel } from './game/challenges';
import { KaijuArenaEngine } from './game/engine';
import { loadProgress } from './game/progressStore';
import { normalizeRoomCode, OnlineRoom, type OnlineRoomState } from './game/net/room';
import { MUTATIONS, ROSTER } from './game/roster';
import { getFaceButtonLabels } from './game/inputManager';
import { formatKeyCode, loadSettings, saveSettings } from './game/settingsStore';
import {
  AccessibilitySettings,
  ArenaId,
  AudioSettings,
  CpuDifficulty,
  GameMode,
  GameSnapshot,
  KaijuMutation,
  KaijuSpecies,
  KeyBindings,
  MatchRules,
  PlayerInputSource,
  PlayerProgress,
  PracticeDummyBehavior,
} from './game/types';

function formatMatchTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const DIFFICULTY_LABEL: Record<CpuDifficulty, string> = {
  easy: 'Fácil',
  normal: 'Normal',
  hard: 'Difícil',
  nightmare: 'Pesadilla',
};

function detectTouchSupport(): boolean {
  if (typeof window === 'undefined') return false;
  // A PC with a touch screen still plays with keyboard or gamepad: only the main pointer counts.
  return window.matchMedia('(pointer: coarse)').matches;
}

/** Room the controls help needs at each side of the health cards. */
const HELP_SIDE_WIDTH = 320;

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<KaijuArenaEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const [initialSettings] = useState(() => loadSettings());
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(initialSettings.audio);
  const [keyBindings, setKeyBindings] = useState<KeyBindings>(initialSettings.keys);
  const [matchRules, setMatchRules] = useState<MatchRules>(initialSettings.rules);
  const [accessibility, setAccessibility] = useState<AccessibilitySettings>(initialSettings.accessibility);
  const [arenaId, setArenaId] = useState<ArenaId>(ARENAS[0].id);
  const [gameMode, setGameMode] = useState<GameMode>('versus');
  const [selectedChallengeId, setSelectedChallengeId] = useState<string>(CHALLENGES[0].id);
  const [cpuDifficulty, setCpuDifficulty] = useState<CpuDifficulty>('normal');
  const [playerId, setPlayerId] = useState<KaijuSpecies['speciesId']>(ROSTER[0].speciesId);
  const [playerSkinId, setPlayerSkinId] = useState<string>(`${ROSTER[0].speciesId}_default`);
  const [enemyId, setEnemyId] = useState<KaijuSpecies['speciesId']>(ROSTER[1].speciesId);
  const [mutation, setMutation] = useState<KaijuMutation>(MUTATIONS[0]);
  const [p1Source, setP1Source] = useState<PlayerInputSource>(() =>
    detectTouchSupport() ? { kind: 'touch_p1' } : { kind: 'keyboard_p1' }
  );
  const [p2Source, setP2Source] = useState<PlayerInputSource>({ kind: 'keyboard_p2' });
  const [touchEnabled, setTouchEnabled] = useState<boolean>(() => detectTouchSupport());
  const [controlsOpen, setControlsOpen] = useState(true);
  const [helpBeside, setHelpBeside] = useState(false);
  const [commandsOpen, setCommandsOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lobbyScreen, setLobbyScreen] = useState<LobbyScreen>('menu');
  const [flashActive, setFlashActive] = useState(false);
  const lastFlashSeqRef = useRef(0);
  const hudCardsRef = useRef<HTMLDivElement>(null);
  const roomRef = useRef<OnlineRoom | null>(null);
  const [room, setRoom] = useState<OnlineRoomState | null>(null);
  const [inviteCode] = useState(() => normalizeRoomCode(new URLSearchParams(window.location.search).get('sala') ?? ''));
  const [onlineOpen, setOnlineOpen] = useState(() => new URLSearchParams(window.location.search).has('sala'));

  useEffect(() => {
    if (!mountRef.current) return;
    let engine: KaijuArenaEngine;
    try {
      engine = new KaijuArenaEngine(
        mountRef.current,
        (next) => {
          setSnap(next);
        },
        (nextProgress) => {
          setProgress(nextProgress);
        }
      );
    } catch (error) {
      setEngineError(
        error instanceof Error ? error.message : 'No se pudo iniciar el motor gráfico.'
      );
      return;
    }
    setEngineError(null);
    engineRef.current = engine;
    engine.setCpuDifficulty(cpuDifficulty);
    engine.setMatchRules(matchRules);
    engine.setAudioSettings(audioSettings);
    engine.setKeyBindings(keyBindings);
    engine.setPlayerInputSource('p1', p1Source);
    engine.setPlayerInputSource('p2', p2Source);
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sharedScreen = snap?.gameMode === 'local_2p';
  const sharedKeyboard = sharedScreen && p1Source.kind === 'keyboard_p1' && p2Source.kind === 'keyboard_p2';
  const clashButton = (source: PlayerInputSource, player: 'p1' | 'p2') =>
    source.kind === 'gamepad' ? getFaceButtonLabels(source.vendor).attack : formatKeyCode(keyBindings[player].ultimate);
  const clashPrompt = touchEnabled
    ? '¡Pulsa Furia sin parar!'
    : `¡Pulsa ${clashButton(p1Source, 'p1')}${sharedScreen ? ` (P1) o ${clashButton(p2Source, 'p2')} (P2)` : ''} sin parar!`;
  const p1Help = getControlRows(p1Source, keyBindings.p1, { sharedKeyboard, glides: snap?.player.species.speciesId === 'cyber_drake' });
  const p2Help = getControlRows(p2Source, keyBindings.p2, { sharedKeyboard });

  // On a phone the cards and the clock go to the top, because the thumbs need the bottom.
  const phoneHud = touchEnabled || window.innerWidth < 768 || window.innerHeight < 500;

  const fourFighters = snap?.gameMode === 'ffa_4' || snap?.gameMode === 'team_2v2';
  const phoneInfoRow =
    phoneHud && !!snap && (snap.suddenDeathActive || ['online', 'practice', 'arcade', 'survival', 'tournament', 'challenge'].includes(snap.gameMode));

  // The cards move with the window, their size setting and the controls strip, so measure them after every render.
  useEffect(() => {
    const cards = hudCardsRef.current?.getBoundingClientRect();
    if (!cards) return;
    if (!phoneHud) {
      engineRef.current?.setHudFraction(1 - cards.top / window.innerHeight);
      setHelpBeside(!sharedScreen && (window.innerWidth - cards.width) / 2 >= HELP_SIDE_WIDTH);
    } else {
      // Held upright, the buttons fill the whole width; held sideways, only the corners.
      const upright = window.innerHeight > window.innerWidth;
      engineRef.current?.setHudFraction(touchEnabled ? (upright ? 230 / window.innerHeight : 0.1) : 0, cards.bottom / window.innerHeight);
    }
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, select');
      const bound = Object.values(keyBindings.p1).includes('KeyH');
      // On a shared keyboard H is player 2's heavy blow; there the button hides the help.
      if (e.code === 'KeyH' && !e.repeat && !typing && !bound && !sharedScreen) setControlsOpen((v) => !v);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keyBindings, sharedScreen]);

  // Series modes overwrite the engine's rival, arena and difficulty; restore the menu's choice.
  useEffect(() => {
    if (snap?.phase !== 'select') return;
    engineRef.current?.setSelection(playerId, enemyId, mutation, arenaId, playerSkinId);
    engineRef.current?.setCpuDifficulty(cpuDifficulty);
    engineRef.current?.setMatchRules(matchRules);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap?.phase]);

  const handleOpenRoom = (code: string | null) => {
    roomRef.current?.leave();
    const initial: OnlineRoomState = {
      status: code === null ? 'opening' : 'joining',
      isHost: code === null,
      code: code ?? '',
      error: null,
      notice: null,
      pingMs: 0,
      mine: { kaiju: playerId, ready: false },
      rival: { kaiju: enemyId, ready: false },
      arenaId,
      rules: matchRules,
    };
    setRoom(initial);
    const created: OnlineRoom = new OnlineRoom(initial, {
      // A room that was left may still have callbacks on their way.
      onChange: (next) => { if (roomRef.current === created) setRoom(next); },
      onStart: (config, link) => {
        setCommandsOpen(false);
        setProgressOpen(false);
        engineRef.current?.startOnlineMatch(config, link);
      },
      onBegin: () => engineRef.current?.beginOnlineMatch(),
      onPacket: (packet) => engineRef.current?.receiveOnlinePacket(packet),
      onRivalQuitMatch: () => {
        if (engineRef.current?.isFightingOnline()) {
          engineRef.current.returnToSelect();
          created.notify('Tu rival ha dejado el combate y ha vuelto a la sala.');
        } else {
          created.notify('Tu rival ha vuelto a la sala.');
        }
      },
    });
    roomRef.current = created;
  };

  const handleLeaveRoom = () => {
    roomRef.current?.leave();
    roomRef.current = null;
    setRoom(null);
    if (snap?.phase !== 'select') engineRef.current?.returnToSelect();
  };

  const handleBackToRoom = () => {
    roomRef.current?.quitMatch();
    engineRef.current?.returnToSelect();
  };

  useEffect(() => {
    if (inviteCode) handleOpenRoom(inviteCode);
    return () => roomRef.current?.leave();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistSettings = (
    audio: AudioSettings,
    keys: KeyBindings,
    rules: MatchRules,
    acc: AccessibilitySettings = accessibility
  ) => {
    saveSettings({ audio, keys, rules, accessibility: acc });
  };

  const handleChangeAudio = (next: AudioSettings) => {
    setAudioSettings(next);
    persistSettings(next, keyBindings, matchRules);
    engineRef.current?.setAudioSettings(next);
  };

  const handleChangeKeys = (next: KeyBindings) => {
    setKeyBindings(next);
    persistSettings(audioSettings, next, matchRules);
    engineRef.current?.setKeyBindings(next);
  };

  const handleSelectMatchRules = (next: MatchRules) => {
    setMatchRules(next);
    persistSettings(audioSettings, keyBindings, next);
    engineRef.current?.setMatchRules(next);
  };

  const handleChangeAccessibility = (next: AccessibilitySettings) => {
    setAccessibility(next);
    persistSettings(audioSettings, keyBindings, matchRules, next);
  };

  const handleSelectArena = (id: ArenaId) => {
    setArenaId(id);
    engineRef.current?.setSelection(playerId, enemyId, mutation, id, playerSkinId);
  };

  const handleSelectMode = (mode: GameMode) => {
    setGameMode(mode);
    engineRef.current?.setGameMode(mode);
  };

  const handleSelectChallenge = (id: string) => {
    setSelectedChallengeId(id);
    engineRef.current?.setChallenge(id);
  };

  const handleSelectDifficulty = (diff: CpuDifficulty) => {
    setCpuDifficulty(diff);
    engineRef.current?.setCpuDifficulty(diff);
  };

  const handleSelectPlayer = (id: KaijuSpecies['speciesId']) => {
    const defaultSkin = `${id}_default`;
    setPlayerId(id);
    setPlayerSkinId(defaultSkin);
    engineRef.current?.setSelection(id, enemyId, mutation, arenaId, defaultSkin);
  };

  const handleSelectPlayerSkin = (skinId: string) => {
    setPlayerSkinId(skinId);
    engineRef.current?.setSelection(playerId, enemyId, mutation, arenaId, skinId);
  };

  const handleRandomArena = () => {
    const candidates = ARENAS.filter((a) => a.id !== arenaId);
    const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? ARENAS[0];
    handleSelectArena(pick.id);
  };

  const handleRandomPlayer = () => {
    const candidates = ROSTER.filter((s) => s.speciesId !== playerId);
    const pick = candidates[Math.floor(Math.random() * candidates.length)] ?? ROSTER[0];
    handleSelectPlayer(pick.speciesId);
  };

  const handlePreviewPlayer = () => {
    engineRef.current?.focusPlayerPreview();
  };

  const handleChangeLobbyScreen = (screen: LobbyScreen) => {
    setLobbyScreen(screen);
    engineRef.current?.setLobbyScreen(screen);
  };

  // Anime speed lines & impact flash synced to engine impactFlashSeq
  useEffect(() => {
    if (!snap || snap.impactFlashSeq === lastFlashSeqRef.current) return;
    lastFlashSeqRef.current = snap.impactFlashSeq;
    setFlashActive(true);
    const id = window.setTimeout(() => setFlashActive(false), 185);
    return () => window.clearTimeout(id);
  }, [snap?.impactFlashSeq]);

  const handleSelectEnemy = (id: KaijuSpecies['speciesId']) => {
    setEnemyId(id);
    engineRef.current?.setSelection(playerId, id, mutation, arenaId, playerSkinId);
  };

  const handleSelectMutation = (m: KaijuMutation) => {
    setMutation(m);
    engineRef.current?.setSelection(playerId, enemyId, m, arenaId, playerSkinId);
  };

  const handleSelectP1Source = (src: PlayerInputSource) => {
    setP1Source(src);
    if (src.kind === 'touch_p1') setTouchEnabled(true);
    engineRef.current?.setPlayerInputSource('p1', src);
  };

  const handleSelectP2Source = (src: PlayerInputSource) => {
    setP2Source(src);
    engineRef.current?.setPlayerInputSource('p2', src);
  };

  const handlePracticeBehavior = (behavior: PracticeDummyBehavior) => {
    engineRef.current?.setPracticeBehavior(behavior);
  };

  const handleResetProgress = () => {
    engineRef.current?.resetAllProgress();
    const defaultSkin = `${playerId}_default`;
    setMutation(MUTATIONS[0]);
    setPlayerSkinId(defaultSkin);
    engineRef.current?.setSelection(playerId, enemyId, MUTATIONS[0], arenaId, defaultSkin);
  };

  // Instant quick rematch / advance hotkey on match_over
  useEffect(() => {
    if (snap?.phase !== 'match_over' || commandsOpen || progressOpen || settingsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.code !== 'Space') return;
      if (e.repeat) return;
      e.preventDefault();
      if (snap.gameMode === 'online') {
        roomRef.current?.setPick({ ready: true });
      } else if (snap.gameMode === 'arcade' && snap.winner === 'player' && snap.arcadeStage < 4) {
        engineRef.current?.advanceArcadeStage();
      } else if (snap.gameMode === 'survival' && snap.winner === 'player') {
        engineRef.current?.advanceSurvivalWave();
      } else if (
        snap.gameMode === 'tournament' &&
        snap.winner === 'player' &&
        snap.tournamentState?.currentRound === 'final'
      ) {
        engineRef.current?.advanceTournamentRound();
      } else {
        engineRef.current?.startMatch(snap.gameMode);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snap, commandsOpen, progressOpen, settingsOpen]);

  // The guest starts on the right of the arena, so their card goes on the right too.
  const isGuest = snap?.gameMode === 'online' && room?.isHost === false;

  const matchOverTitle =
    snap?.gameMode === 'team_2v2'
      ? snap.winnerTeam === 0
        ? '¡Gana Equipo Azul!'
        : '¡Gana Equipo Rojo!'
      : snap?.gameMode === 'ffa_4'
        ? snap.winner === 'player'
          ? '¡Campeón de la Arena!'
          : `¡Gana ${snap.fighters.find((f) => f.id === snap.winnerFighterId)?.species.monsterName ?? 'Rival'}!`
        : snap?.gameMode === 'challenge'
          ? snap.winner === 'player'
            ? '¡Reto Superado!'
            : 'Reto Fallido'
          : snap?.arcadeCompleted
            ? '¡Campeón Arcade!'
            : snap?.gameMode === 'tournament' &&
                snap.winner === 'player' &&
                snap.tournamentState?.currentRound === 'done'
              ? '¡Campeón del Torneo!'
              : snap?.gameMode === 'survival' && snap.winner === 'player'
                ? `¡Oleada ${snap.survivalWave} Superada!`
                : snap?.gameMode === 'local_2p'
                  ? snap.winner === 'player'
                    ? '¡Gana P1!'
                    : '¡Gana P2!'
                  : snap?.winner === 'player'
                    ? 'Victoria'
                    : 'Derrota';

  const getSpeciesName = (id: KaijuSpecies['speciesId']) =>
    ROSTER.find((r) => r.speciesId === id)?.monsterName ?? id;

  if (engineError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0b1018] px-6 text-slate-100">
        <div className="w-full max-w-lg rounded-xl border border-rose-400/30 bg-slate-900 p-6 text-center">
          <h1 className="mb-2 text-2xl font-bold text-white">No se pudo iniciar Kaiju Brawler</h1>
          <p className="text-sm text-slate-300">{engineError}</p>
          <p className="mt-3 text-xs text-slate-400">
            Comprueba que tu navegador tenga WebGL 2 habilitado y que los controladores gráficos estén actualizados.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-screen h-dvh overflow-hidden bg-[#0b1018]">
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {(snap?.killCamActive ||
        snap?.ultimateActive ||
        snap?.koSlowMoActive ||
        snap?.clashSlowMoActive ||
        snap?.finisherSlowMoActive) && (
        <div
          key={`${snap.eventBanner?.seq}-${snap.finisherSlowMoActive ? 'f' : snap.ultimateActive ? 'u' : snap.koSlowMoActive ? 'k' : snap.clashSlowMoActive ? 'cl' : 'c'}`}
          className={`pointer-events-none absolute inset-0 z-10 border-4 killcam-flash ${
            snap.finisherSlowMoActive
              ? 'border-yellow-300'
              : snap.clashSlowMoActive
                ? 'border-yellow-300/95'
                : snap.ultimateActive
                  ? 'border-amber-300/90'
                  : snap.koSlowMoActive
                    ? 'border-rose-400/90'
                    : 'border-amber-400/80'
          }`}
        />
      )}

      {/* Kraken Abisal Ink Blind Splatter */}
      {snap && snap.phase === 'playing' && snap.player.inkBlindRemaining > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            background:
              'radial-gradient(circle at 22% 30%, rgba(15,8,28,0.88) 0%, transparent 32%), radial-gradient(circle at 78% 68%, rgba(28,12,48,0.86) 0%, transparent 34%), radial-gradient(circle at 50% 50%, rgba(10,4,20,0.45) 0%, rgba(15,8,28,0.88) 92%)',
          }}
        />
      )}

      {/* Low-HP danger crimson vignette */}
      {snap && snap.phase === 'playing' && snap.player.damagePercent >= 130 && !snap.player.eliminated && (
        <div
          className="pointer-events-none fixed inset-0 z-10"
          style={{
            boxShadow: 'inset 0 0 90px rgba(239, 68, 68, 0.36)',
          }}
        />
      )}

      {/* Cinematic 3-2-1 Intro Countdown */}
      {snap && snap.phase === 'playing' && snap.introLabel && (
        <div className="pointer-events-none fixed inset-0 z-25 flex items-center justify-center">
          <div
            key={snap.introLabel}
            className="font-display text-6xl sm:text-9xl short:text-6xl font-black tracking-tight text-amber-300 drop-shadow-[0_6px_28px_rgba(0,0,0,0.92)]"
          >
            {snap.introLabel}
          </div>
        </div>
      )}

      {/* 3D → 2D Floating Damage Numbers */}
      {snap && snap.phase === 'playing' && snap.floatingDamages.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-15 overflow-hidden">
          {snap.floatingDamages.map((fd) => (
            <span
              key={fd.id}
              className="absolute font-display text-lg sm:text-xl font-bold font-mono-tabular whitespace-nowrap drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)]"
              style={{
                left: `${fd.screenX}%`,
                top: `${fd.screenY}%`,
                color: fd.color,
                opacity: fd.opacity,
                transform: `translate(-50%, -50%) scale(${fd.scale})`,
              }}
            >
              {fd.text}
            </span>
          ))}
        </div>
      )}

      {/* Off-Screen Blast-Zone Indicator Arrows */}
      {snap && snap.phase === 'playing' && snap.offscreenIndicators.length > 0 && (
        <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
          {snap.offscreenIndicators.map((ind) => (
            <div
              key={ind.id}
              className="absolute flex flex-col items-center gap-0.5"
              style={{
                left: `${ind.screenX}%`,
                top: `${ind.screenY}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              <div
                className="w-0 h-0 border-l-[9px] border-r-[9px] border-b-[15px] border-l-transparent border-r-transparent"
                style={{
                  borderBottomColor: ind.color,
                  transform: `rotate(${ind.angleDeg + 90}deg)`,
                }}
              />
              <div
                className="px-1.5 py-0.5 rounded bg-[#0b111b]/90 border border-white/20 text-[10px] font-bold font-mono-tabular whitespace-nowrap"
                style={{ color: ind.color }}
              >
                {ind.label} {Math.round(ind.distanceMeters)}m
              </div>
            </div>
          ))}
        </div>
      )}

      {snap?.webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b1018] p-6">
          <div className="max-w-md bg-slate-900 border border-white/15 rounded-xl p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-white mb-2">Vista 3D no disponible</h2>
            <p className="text-sm text-slate-300">{snap.webglError}</p>
          </div>
        </div>
      )}

      {snap && snap.phase === 'select' && !snap.webglError && (
        <RosterSelectOverlay
          lobbyScreen={lobbyScreen}
          onChangeLobbyScreen={handleChangeLobbyScreen}
          arenaId={arenaId}
          gameMode={gameMode}
          cpuDifficulty={cpuDifficulty}
          matchRules={matchRules}
          selectedChallengeId={selectedChallengeId}
          playerId={playerId}
          playerSkinId={playerSkinId}
          enemyId={enemyId}
          mutation={mutation}
          progress={progress}
          detectedGamepads={snap.detectedGamepads}
          p1Source={p1Source}
          p2Source={p2Source}
          onSelectArena={handleSelectArena}
          onSelectMode={handleSelectMode}
          onSelectDifficulty={handleSelectDifficulty}
          onSelectMatchRules={handleSelectMatchRules}
          onSelectChallenge={handleSelectChallenge}
          onSelectPlayer={handleSelectPlayer}
          onSelectPlayerSkin={handleSelectPlayerSkin}
          onSelectEnemy={handleSelectEnemy}
          onSelectMutation={handleSelectMutation}
          onSelectP1Source={handleSelectP1Source}
          onSelectP2Source={handleSelectP2Source}
          onOpenOnline={() => setOnlineOpen(true)}
          onOpenCommands={() => setCommandsOpen(true)}
          onOpenProgress={() => setProgressOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onRandomArena={handleRandomArena}
          onRandomPlayer={handleRandomPlayer}
          onPreviewPlayer={handlePreviewPlayer}
          onPreviewSpinChange={(enabled) => engineRef.current?.setPreviewSpin(enabled)}
          onPreviewNudge={(delta) => engineRef.current?.nudgePreviewYaw(delta)}
          onPreviewDragVelocity={(vel) => engineRef.current?.setPreviewAngularVelocity(vel)}
          onPreviewZoomChange={(zoom) => engineRef.current?.setPreviewZoom(zoom)}
          onPreviewReset={() => engineRef.current?.resetPreviewView()}
          onStart={() => engineRef.current?.startMatch(gameMode)}
        />
      )}

      {/* Anime radial speed lines & impact flash overlay */}
      {flashActive && snap && snap.phase === 'playing' && (
        <div
          className="fixed inset-0 z-10 pointer-events-none overflow-hidden"
          style={{
            background: `radial-gradient(circle, transparent 42%, ${snap.impactFlashColor}38 100%)`,
          }}
        >
          <svg className="w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            {Array.from({ length: 24 }).map((_, i) => {
              const ang = (i / 24) * Math.PI * 2;
              const x1 = 50 + Math.cos(ang) * 34;
              const y1 = 50 + Math.sin(ang) * 34;
              const x2 = 50 + Math.cos(ang) * 78;
              const y2 = 50 + Math.sin(ang) * 78;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={i % 2 === 0 ? '#ffffff' : snap.impactFlashColor}
                  strokeWidth={i % 3 === 0 ? '0.65' : '0.35'}
                  strokeOpacity="0.82"
                />
              );
            })}
          </svg>
        </div>
      )}

      {snap && snap.phase !== 'select' && !snap.webglError && (
        <>
          {/* Top Bar */}
          <div
            className={`absolute top-0 z-20 flex items-center pointer-events-none ${phoneHud && fourFighters ? 'landscape:top-[88px]' : ''} ${
              phoneHud
                ? 'left-1/2 -translate-x-1/2 w-[330px] flex-wrap justify-center gap-1.5 py-2'
                : 'inset-x-0 justify-between gap-2.5 px-3 sm:px-6 py-3'
            }`}
          >
            <div
              className={`items-center gap-2.5 bg-[#0d141f]/90 border border-white/12 rounded-lg px-3 pointer-events-auto ${
                phoneHud ? `order-last py-1 [&>[aria-hidden]]:hidden ${phoneInfoRow && snap.gameMode !== 'practice' ? 'flex' : 'hidden'}` : 'flex py-1.5'
              }`}
            >
              <span className={`font-display text-sm sm:text-base font-bold text-white whitespace-nowrap ${phoneHud ? 'hidden' : ''}`}>
                {snap.arenaName}
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className={`text-xs text-slate-300 whitespace-nowrap ${phoneHud ? 'hidden' : ''}`}>
                Estructuras{' '}
                <span className="font-mono-tabular text-white">
                  {snap.buildingsRemaining}/{snap.buildingsTotal}
                </span>
              </span>
              {snap.weatherLabel && !phoneHud && (
                <>
                  <span aria-hidden="true" className="hidden md:inline text-slate-600">·</span>
                  <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap">
                    {snap.weatherLabel} · {snap.timeOfDayLabel}
                  </span>
                </>
              )}
              {snap.gameMode === 'practice' && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-xs font-semibold text-sky-400 whitespace-nowrap">Práctica</span>
                </>
              )}
              {snap.gameMode === 'local_2p' && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-xs font-semibold text-emerald-400 whitespace-nowrap">2P Local</span>
                </>
              )}
              {snap.gameMode === 'online' && room && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span
                    title={`Ida y vuelta hasta tu rival. Los botones responden ${Math.round(((snap.online?.delay ?? 0) * 1000) / 60)} ms después.`}
                    className={`text-xs font-semibold whitespace-nowrap font-mono-tabular ${
                      room.pingMs < 90 ? 'text-emerald-400' : room.pingMs < 170 ? 'text-amber-300' : 'text-rose-400'
                    }`}
                  >
                    Online {room.pingMs} ms
                  </span>
                </>
              )}
              {snap.gameMode === 'versus' && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline text-slate-600">·</span>
                  <span className="hidden sm:inline text-xs font-semibold text-amber-300 whitespace-nowrap">
                    CPU {DIFFICULTY_LABEL[snap.cpuDifficulty]}
                  </span>
                </>
              )}
              {snap.gameMode === 'arcade' && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-xs font-semibold text-amber-300 whitespace-nowrap font-mono-tabular">
                    Etapa {snap.arcadeStage}/4
                  </span>
                </>
              )}
              {snap.gameMode === 'survival' && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-xs font-semibold text-rose-400 whitespace-nowrap font-mono-tabular">
                    Oleada {snap.survivalWave}
                  </span>
                </>
              )}
              {snap.gameMode === 'tournament' && snap.tournamentState && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-xs font-semibold text-violet-300 whitespace-nowrap">
                    {snap.tournamentState.currentRound === 'final' ? 'Gran Final' : 'Semifinal'}
                  </span>
                </>
              )}
              {snap.gameMode === 'challenge' && snap.activeChallenge && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-xs font-semibold text-amber-300 whitespace-nowrap font-mono-tabular">
                    {snap.activeChallenge.title} · {snap.challengeProgress}/{snap.activeChallenge.targetCount}
                    {snap.activeChallenge.targetKind === 'damage' ? '%' : ''}
                  </span>
                </>
              )}
              {snap.suddenDeathActive && (
                <>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-xs font-bold text-rose-400 whitespace-nowrap">
                    MUERTE SÚBITA 150%
                  </span>
                </>
              )}
            </div>

            {snap.gameMode === 'practice' ? (
              <div className={`${phoneHud ? 'order-last flex' : 'hidden md:flex'} items-center gap-1.5 bg-[#0d141f]/92 border border-sky-400/30 rounded-lg p-1 pointer-events-auto`}>
                <span className={`${phoneHud ? 'hidden' : ''} px-2 text-[11px] font-semibold text-slate-400 whitespace-nowrap`}>Dummy:</span>
                {(['idle', 'shield', 'attack'] as PracticeDummyBehavior[]).map((b) => {
                  const label = b === 'idle' ? 'Quieto' : b === 'shield' ? 'Escudo' : 'Atacar';
                  const active = snap.practiceBehavior === b;
                  return (
                    <button
                      key={b}
                      onClick={() => handlePracticeBehavior(b)}
                      className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        active ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
                <button
                  onClick={() => engineRef.current?.resetPracticeArena()}
                  className="flex items-center gap-1 px-2.5 py-1 ml-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reiniciar
                </button>
              </div>
            ) : (
              <div
                className={`bg-[#0d141f]/90 border rounded-lg px-4 py-1.5 font-mono-tabular text-sm font-bold pointer-events-auto ${
                  snap.timeRemaining !== null && snap.timeRemaining <= 20
                    ? 'border-amber-400 text-amber-300'
                    : 'border-white/12 text-slate-100'
                }`}
              >
                {snap.timeRemaining !== null
                  ? formatMatchTime(snap.timeRemaining)
                  : formatMatchTime(snap.matchTime)}
              </div>
            )}

            <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
              <button
                onClick={() => setTouchEnabled((v) => !v)}
                aria-label={touchEnabled ? 'Ocultar controles táctiles' : 'Mostrar controles táctiles'}
                title="Controles táctiles"
                className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                  touchEnabled
                    ? 'bg-amber-500 border-amber-300 text-slate-950'
                    : 'bg-[#0d141f]/90 border-white/12 text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Smartphone className="w-4 h-4" />
              </button>
              <FullscreenButton className="p-2 rounded-lg bg-[#0d141f]/90 border border-white/12 hover:bg-slate-800 transition-colors cursor-pointer" />
              <button
                onClick={() => setSettingsOpen(true)}
                aria-label="Ajustes"
                title="Ajustes"
                className="p-2 rounded-lg bg-[#0d141f]/90 border border-white/12 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-amber-400" />
              </button>
              <button
                onClick={() => setCommandsOpen(true)}
                aria-label="Lista de comandos"
                className={`${phoneHud ? 'hidden' : 'flex'} items-center gap-1.5 px-2.5 py-2 rounded-lg bg-[#0d141f]/90 border border-white/12 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer`}
              >
                <BookOpen className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Comandos</span>
              </button>
              <button
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={snap.muted ? 'Activar audio' : 'Silenciar audio'}
                className={`${phoneHud ? 'hidden' : ''} p-2 rounded-lg bg-[#0d141f]/90 border border-white/12 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer`}
              >
                {snap.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              {snap.gameMode !== 'online' && (
              <button
                onClick={() => engineRef.current?.togglePause()}
                aria-label={snap.phase === 'paused' ? 'Reanudar' : 'Pausar'}
                className="p-2 rounded-lg bg-[#0d141f]/90 border border-white/12 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {snap.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              )}
              <button
                onClick={() => (snap.gameMode === 'online' ? handleBackToRoom() : engineRef.current?.returnToSelect())}
                className={`${phoneHud ? (snap.gameMode === 'online' ? 'flex' : 'hidden') : 'hidden sm:flex'} items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d141f]/90 border border-white/12 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer`}
              >
                <Users className="w-3.5 h-3.5" />
                {snap.gameMode === 'online' ? (phoneHud ? 'Salir' : 'Salir a la sala') : 'Escenario'}
              </button>
            </div>
          </div>

          {/* Active Map Event Badge */}
          {snap.activeEventLabel && snap.phase === 'playing' && (
            <div className={`pointer-events-none absolute top-14 ${phoneHud ? 'portrait:mt-28' : ''} inset-x-0 z-20 flex justify-center`}>
              <div className="px-3.5 py-1 rounded-md bg-rose-600/95 border border-rose-300/60 text-xs font-bold uppercase tracking-wider text-white">
                {snap.activeEventLabel}
              </div>
            </div>
          )}

          {/* Transient event banner */}
          {snap.eventBanner && !snap.beamClash && snap.phase === 'playing' && (
            <div className={`pointer-events-none absolute top-20 ${phoneHud ? 'portrait:mt-28' : ''} inset-x-0 z-20 flex justify-center`}>
              <div
                key={snap.eventBanner.seq}
                className="font-display text-2xl sm:text-3xl font-bold tracking-wider drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)]"
                style={{ color: snap.eventBanner.color }}
              >
                {snap.eventBanner.text}
              </div>
            </div>
          )}

          {/* Active Grab / Rubble Prompt */}
          {(snap.player.isGrabbing || snap.enemy.isGrabbing || snap.player.carryingRubble) &&
            snap.phase === 'playing' && (
              <div className={`pointer-events-none absolute top-28 ${phoneHud ? 'portrait:mt-28' : ''} inset-x-0 z-20 flex justify-center`}>
                <div className="px-4 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-display text-sm font-bold tracking-wide">
                  {snap.player.isGrabbing
                    ? `${snap.gameMode === 'online' ? 'Tú' : 'P1'}: Lánzalo, salta con él o estréllalo (${snap.player.grabHoldRemaining.toFixed(1)}s)`
                    : snap.enemy.isGrabbing
                      ? `${snap.gameMode === 'online' ? 'Rival' : 'P2'}: Lánzalo, salta con él o estréllalo (${snap.enemy.grabHoldRemaining.toFixed(1)}s)`
                      : touchEnabled ? 'Apunta con la palanca y pulsa Agarre para lanzar la roca' : 'P1: Apunta con WASD y pulsa F / J / U para lanzar la roca'}
                </div>
              </div>
            )}

          {snap.beamClash && snap.phase === 'playing' && <BeamClashBar clash={snap.beamClash} prompt={clashPrompt} />}

          {/* Virtual Touch Controls */}
          {touchEnabled && snap.phase === 'playing' && (
            <TouchControlsOverlay
              ultimateReady={snap.player.furyMeter >= 100}
              clashing={snap.beamClash?.mine}
              burstReady={snap.player.canBurstBreaker}
              tauntReady={snap.player.tauntCooldown <= 0}
              onMove={(x, z) => engineRef.current?.setTouchJoystick(x, z)}
              onGuard={(held) => engineRef.current?.setTouchGuard(held)}
              onRun={(held) => engineRef.current?.setTouchRun(held)}
              onJumpHold={(held) => engineRef.current?.setTouchJump(held)}
              onUltimateHold={(held) => engineRef.current?.setTouchUltimate(held)}
              onAttack={(repeat) => engineRef.current?.pressAutoStrike(repeat)}
              onAttackEnd={() => engineRef.current?.setTouchVertical(false)}
              onAction={(action) => engineRef.current?.triggerActionButton(action)}
            />
          )}

          {/* Bottom-center fighter HUD (2 or 4 fighters) + accessibility scale */}
          <div
            className={`absolute inset-x-0 flex flex-col items-center gap-2 px-3 pointer-events-none ${
              phoneHud ? `z-10 top-2 ${phoneInfoRow ? 'portrait:top-[88px]' : 'portrait:top-[52px]'}` : 'z-20 bottom-3'
            }`}
          >
            <div
              ref={hudCardsRef}
              className={
                phoneHud
                  ? `grid w-full grid-cols-2 gap-1.5 [&>:nth-child(even)]:justify-self-end ${fourFighters ? 'landscape:grid-cols-4' : ''}`
                  : 'flex items-stretch justify-center gap-2.5 sm:gap-4 flex-wrap pointer-events-auto origin-bottom'
              }
              style={phoneHud ? { zoom: accessibility.hudScale } : { transform: `scale(${accessibility.hudScale})` }}
            >
              {fourFighters ? (
                snap.fighters.map((f, idx) => (
                  <FighterHUDCard
                    key={f.id}
                    fighter={f}
                    sideLabel={f.id === 'player' ? 'P1' : `CPU${idx}`}
                    maxStocks={snap.matchRules.stocks}
                    align={idx % 2 === 0 ? 'left' : 'right'}
                    compact={phoneHud}
                    showName={!!snap.introLabel}
                    highContrast={accessibility.highContrast}
                    teamLabel={
                      snap.gameMode === 'team_2v2' ? (f.teamId === 0 ? 'AZUL' : 'ROJO') : undefined
                    }
                  />
                ))
              ) : (
                <div className={`flex gap-2.5 sm:gap-4 ${phoneHud ? 'col-span-2 justify-between' : ''} ${isGuest ? 'flex-row-reverse' : ''}`}>
                  <FighterHUDCard
                    fighter={snap.player}
                    sideLabel={snap.gameMode === 'online' ? 'TÚ' : 'P1'}
                    inputLabel={snap.introLabel ? snap.p1InputLabel : undefined}
                    maxStocks={snap.gameMode === 'practice' ? 3 : snap.matchRules.stocks}
                    align={isGuest ? 'right' : 'left'}
                    highContrast={accessibility.highContrast}
                    compact={phoneHud}
                    showName={!!snap.introLabel}
                  />
                  <FighterHUDCard
                    fighter={snap.enemy}
                    sideLabel={
                      snap.gameMode === 'practice'
                        ? 'DUMMY'
                        : snap.gameMode === 'local_2p'
                          ? 'P2'
                          : snap.gameMode === 'online'
                            ? 'RIVAL'
                            : 'CPU'
                    }
                    inputLabel={
                      !snap.introLabel
                        ? undefined
                        : snap.gameMode === 'local_2p'
                          ? snap.p2InputLabel
                          : snap.gameMode === 'versus' || snap.gameMode === 'arcade'
                            ? DIFFICULTY_LABEL[snap.cpuDifficulty]
                            : undefined
                    }
                    maxStocks={snap.gameMode === 'practice' ? 3 : snap.matchRules.stocks}
                    align={isGuest ? 'left' : 'right'}
                    highContrast={accessibility.highContrast}
                    compact={phoneHud}
                    showName={!!snap.introLabel}
                  />
                </div>
              )}
            </div>

            {!touchEnabled && !phoneHud && (
              <>
                {controlsOpen && helpBeside && (
                  <>
                    <ControlsHelp rows={p1Help.move} className="absolute bottom-0 left-3 grid grid-cols-[auto_auto] gap-x-3 gap-y-1" />
                    <ControlsHelp rows={p1Help.strike} className="absolute bottom-0 right-3 grid grid-cols-[auto_auto] gap-x-3 gap-y-1" />
                  </>
                )}
                {controlsOpen && !helpBeside && (
                  <div className="flex flex-wrap justify-center gap-2">
                    <ControlsHelp
                      rows={[...p1Help.move, ...p1Help.strike]}
                      title={sharedScreen ? 'P1' : undefined}
                      className={`flex flex-wrap justify-center gap-x-3 gap-y-1 ${sharedScreen ? 'max-w-[560px]' : ''}`}
                    />
                    {sharedScreen && (
                      <ControlsHelp
                        rows={[...p2Help.move, ...p2Help.strike]}
                        title="P2"
                        className="flex flex-wrap justify-center gap-x-3 gap-y-1 max-w-[560px]"
                      />
                    )}
                  </div>
                )}
                <button
                  onClick={(e) => {
                    setControlsOpen((v) => !v);
                    e.currentTarget.blur(); // Otherwise the jump key would press it again.
                  }}
                  className={`pointer-events-auto px-2 py-0.5 text-[11px] font-medium text-slate-300 bg-[#0d141f]/90 border border-white/12 rounded-md hover:text-white cursor-pointer ${
                    helpBeside ? `absolute left-3 ${controlsOpen ? 'bottom-[104px]' : 'bottom-0'}` : ''
                  }`}
                >
                  {sharedScreen ? '' : 'H · '}
                  {controlsOpen ? 'Ocultar controles' : 'Ver controles'}
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* Pause Modal */}
      {snap?.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-xs short:max-w-xl max-h-full overflow-y-auto bg-[#0e1622] border border-white/15 rounded-xl p-6 short:p-4 text-center">
            <h2 className="font-display text-2xl font-bold text-white mb-2">Pausa</h2>
            {snap.autoPausedIdle && (
              <p className="text-xs text-sky-300 mb-3 leading-relaxed">
                Partida pausada automáticamente tras 60 segundos sin actividad para evitar reinicios o derrotas accidentales.
              </p>
            )}
            <div className="flex flex-col short:grid short:grid-cols-2 gap-2.5">
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Reanudar
              </button>
              <button
                onClick={() => setCommandsOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-amber-400" />
                Lista de Comandos
              </button>
              <button
                onClick={() => setProgressOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trophy className="w-4 h-4 text-amber-400" />
                Progreso y Mutaciones
              </button>
              <button
                onClick={() => setSettingsOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Settings className="w-4 h-4 text-amber-400" />
                Ajustes de Audio y Teclas
              </button>
              <button
                onClick={() => engineRef.current?.startMatch(snap.gameMode)}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {snap.gameMode === 'practice' ? 'Reiniciar Práctica' : 'Reiniciar Combate'}
              </button>
              <button
                onClick={() => engineRef.current?.returnToSelect()}
                className="w-full py-2.5 bg-transparent border border-white/15 hover:bg-white/5 text-slate-200 font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Cambiar Escenario / Luchador
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match Over Modal */}
      {snap?.phase === 'match_over' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-md max-h-full overflow-y-auto bg-[#0e1622] border border-white/15 rounded-xl p-6 short:p-4 text-center space-y-4 short:space-y-2">
            <div>
              <p className="text-xs text-slate-400 mb-1">
                {snap.arenaName} · {formatMatchTime(snap.matchTime)}
                {snap.gameMode === 'versus' ? ` · CPU ${DIFFICULTY_LABEL[snap.cpuDifficulty]}` : ''}
              </p>
              <h2 className="font-display text-4xl font-bold text-white">{matchOverTitle}</h2>
              <p className="text-sm text-slate-300 mt-1">
                {snap.player.species.monsterName} ({snap.player.kos} KO) vs{' '}
                {snap.enemy.species.monsterName} ({snap.enemy.kos} KO)
              </p>
            </div>

            {snap.matchSummary && snap.matchSummary.challengeMedalEarned && (
              <div className="p-3 rounded-lg bg-amber-950/60 border border-amber-400/50 flex items-center justify-between gap-2 text-xs">
                <span className="font-bold uppercase tracking-wider text-amber-300">
                  Medalla obtenida: {getChallengeLabel(snap.matchSummary.challengeMedalEarned)}
                </span>
                <span className="font-mono-tabular font-bold text-white">
                  {snap.matchSummary.challengeTimeSeconds?.toFixed(1)}s
                </span>
              </div>
            )}

            {snap.matchSummary && (
              <div className="grid grid-cols-2 gap-2 text-left text-xs">
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="text-slate-400">Daño infligido {snap.gameMode === 'online' ? 'por ti' : 'P1'}</div>
                  <div className="font-mono-tabular font-bold text-base text-amber-300">
                    {Math.round(snap.matchSummary.playerDamageDealt)}%
                  </div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="text-slate-400">
                    Daño infligido {snap.gameMode === 'local_2p' ? 'P2' : snap.gameMode === 'online' ? 'por tu rival' : 'CPU'}
                  </div>
                  <div className="font-mono-tabular font-bold text-base text-sky-300">
                    {Math.round(snap.matchSummary.enemyDamageDealt)}%
                  </div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="text-slate-400">Estructuras derrumbadas</div>
                  <div className="font-mono-tabular font-bold text-base text-white">
                    {snap.matchSummary.buildingsDemolishedThisMatch}
                  </div>
                </div>
                <div className="px-3 py-2 rounded-lg bg-slate-900/80 border border-white/10">
                  <div className="text-slate-400">Mejor combo</div>
                  <div className="font-mono-tabular font-bold text-base text-emerald-400">
                    {snap.matchSummary.bestComboThisMatch}×
                  </div>
                </div>
              </div>
            )}

            {snap.matchSummary && (snap.matchSummary.masteryXpGained ?? 0) > 0 && (
              <div className="px-3 py-2 rounded-lg bg-slate-900/90 border border-amber-400/40 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-amber-300">
                  Maestría · {snap.player.species.monsterName}
                  {snap.matchSummary.masteryRankUp
                    ? ` · ¡Rango ${snap.matchSummary.masteryRankUp.toUpperCase()}!`
                    : ''}
                </span>
                <span className="font-mono-tabular font-bold text-emerald-400">
                  +{snap.matchSummary.masteryXpGained} XP
                </span>
              </div>
            )}

            {snap.matchSummary && snap.matchSummary.newlyUnlockedMutations.length > 0 && (
              <div className="p-3 rounded-lg bg-emerald-950/60 border border-emerald-400/40 text-left space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                  <Trophy className="w-3.5 h-3.5" />
                  ¡Nueva mutación desbloqueada!
                </div>
                {snap.matchSummary.newlyUnlockedMutations.map((m) => (
                  <div key={m.mutationId} className="text-xs text-slate-100">
                    <strong className="text-white">{m.title}</strong> — {m.description}
                  </div>
                ))}
              </div>
            )}

            {snap.gameMode === 'tournament' && snap.tournamentState && (
              <div className="p-3 rounded-lg bg-slate-900/85 border border-violet-400/35 text-left text-xs space-y-1.5">
                <div className="font-bold uppercase tracking-wider text-violet-300">Cuadro del Torneo</div>
                <div className="flex justify-between gap-2 text-slate-300">
                  <span>SF1: {getSpeciesName(snap.tournamentState.semi1.a)} vs {getSpeciesName(snap.tournamentState.semi1.b)}</span>
                  <span className="font-semibold text-emerald-400">{snap.tournamentState.semi1.winner ? getSpeciesName(snap.tournamentState.semi1.winner) : '—'}</span>
                </div>
                <div className="flex justify-between gap-2 text-slate-300">
                  <span>SF2: {getSpeciesName(snap.tournamentState.semi2.a)} vs {getSpeciesName(snap.tournamentState.semi2.b)}</span>
                  <span className="font-semibold text-emerald-400">{snap.tournamentState.semi2.winner ? getSpeciesName(snap.tournamentState.semi2.winner) : '—'}</span>
                </div>
                {snap.tournamentState.final && (
                  <div className="flex justify-between gap-2 text-white border-t border-white/10 pt-1">
                    <span>Final: {getSpeciesName(snap.tournamentState.final.a)} vs {getSpeciesName(snap.tournamentState.final.b)}</span>
                    <span className="font-bold text-amber-300">{snap.tournamentState.champion ? getSpeciesName(snap.tournamentState.champion) : 'Pendiente'}</span>
                  </div>
                )}
              </div>
            )}

            {snap.matchSummary && snap.matchSummary.newlyUnlockedAchievements.length > 0 && (
              <div className="p-3 rounded-lg bg-violet-950/60 border border-violet-400/40 text-left space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
                  <Trophy className="w-3.5 h-3.5" />
                  ¡Nuevo logro desbloqueado!
                </div>
                {snap.matchSummary.newlyUnlockedAchievements.map((a) => (
                  <div key={a.id} className="text-xs text-slate-100">
                    <strong className="text-white">{a.title}</strong> — {a.description}
                  </div>
                ))}
              </div>
            )}

            {snap.matchSummary && snap.matchSummary.newlyUnlockedSkins.length > 0 && (
              <div className="p-3 rounded-lg bg-amber-950/60 border border-amber-400/40 text-left space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                  <Trophy className="w-3.5 h-3.5" />
                  ¡Nuevo aspecto desbloqueado!
                </div>
                {snap.matchSummary.newlyUnlockedSkins.map((s) => (
                  <div key={s.skinId} className="text-xs text-slate-100 flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-sm border border-white/30 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${s.accentHex}, ${s.emissiveHex})`,
                      }}
                    />
                    <strong className="text-white">{s.name}</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              {snap.gameMode === 'online' ? (
                <button
                  onClick={() => roomRef.current?.setPick({ ready: !room?.mine.ready })}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  {room?.mine.ready ? 'Esperando al rival…' : room?.rival.ready ? 'Aceptar revancha' : 'Revancha (Enter)'}
                </button>
              ) : snap.gameMode === 'arcade' && snap.winner === 'player' && snap.arcadeStage < 4 ? (
                <button
                  onClick={() => engineRef.current?.advanceArcadeStage()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Siguiente Etapa ({snap.arcadeStage + 1}/4)
                </button>
              ) : snap.gameMode === 'survival' && snap.winner === 'player' ? (
                <button
                  onClick={() => engineRef.current?.advanceSurvivalWave()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-rose-500 hover:bg-rose-400 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Siguiente Oleada ({snap.survivalWave + 1})
                </button>
              ) : snap.gameMode === 'tournament' &&
                snap.winner === 'player' &&
                snap.tournamentState?.currentRound === 'final' ? (
                <button
                  onClick={() => engineRef.current?.advanceTournamentRound()}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-violet-500 hover:bg-violet-400 text-white font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  Ir a la Gran Final
                </button>
              ) : (
                <button
                  onClick={() => engineRef.current?.startMatch(snap.gameMode)}
                  className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Revancha (Enter)
                </button>
              )}
              <button
                onClick={() => (snap.gameMode === 'online' ? handleBackToRoom() : engineRef.current?.returnToSelect())}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Users className="w-4 h-4" />
                {snap.gameMode === 'online' ? 'Volver a la sala' : 'Mapas'}
              </button>
            </div>
          </div>
        </div>
      )}

      {onlineOpen && snap?.phase === 'select' && (
        <OnlineLobby
          room={room}
          inviteCode={inviteCode}
          detectedGamepads={snap.detectedGamepads}
          inputSource={p1Source}
          onSelectInput={handleSelectP1Source}
          onCreate={() => handleOpenRoom(null)}
          onJoin={handleOpenRoom}
          onPickKaiju={(kaiju) => roomRef.current?.setPick({ kaiju, ready: false })}
          onPickArena={(id) => roomRef.current?.setArena(id)}
          onPickRules={(rules) => roomRef.current?.setRules(rules)}
          onToggleReady={() => roomRef.current?.setPick({ ready: !room?.mine.ready })}
          onOpenCommands={() => setCommandsOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onLeaveRoom={handleLeaveRoom}
          onClose={() => {
            handleLeaveRoom();
            setOnlineOpen(false);
          }}
        />
      )}

      {snap?.gameMode === 'online' && snap.phase !== 'select' && room && (
        room.status === 'closed' || snap.online?.status === 'diverged' ? (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
            <div role="alert" className="w-full max-w-sm bg-[#0e1622] border border-white/15 rounded-xl p-6 text-center space-y-4">
              <h2 className="font-display text-2xl font-bold text-white">Combate interrumpido</h2>
              <p className="text-sm text-slate-300">
                {room.error ?? 'Las dos pantallas han dejado de mostrar la misma pelea. Volved a la sala y empezad otra.'}
              </p>
              <button
                onClick={() => (room.status === 'closed' ? handleLeaveRoom() : engineRef.current?.returnToSelect())}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-lg cursor-pointer"
              >
                {room.status === 'closed' ? 'Salir' : 'Volver a la sala'}
              </button>
            </div>
          </div>
        ) : snap.online && snap.online.status !== 'ok' && snap.phase === 'playing' ? (
          <div role="status" className="pointer-events-none absolute inset-x-0 top-1/3 z-30 flex justify-center">
            <div className="px-5 py-2.5 rounded-lg bg-[#0d141f]/95 border border-white/15 text-sm font-semibold text-white">
              {snap.online.status === 'loading' ? 'Cargando el combate…' : 'Esperando a tu rival…'}
            </div>
          </div>
        ) : null
      )}

      {/* Command List Modal */}
      {commandsOpen && (
        <CommandListModal
          initialSpeciesId={playerId}
          onClose={() => setCommandsOpen(false)}
        />
      )}

      {/* Progress & Mutations Modal */}
      {progressOpen && (
        <ProgressModal
          progress={progress}
          onResetProgress={handleResetProgress}
          onClose={() => setProgressOpen(false)}
        />
      )}

      {/* Audio, Key Rebinding & Accessibility Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          audio={audioSettings}
          keys={keyBindings}
          accessibility={accessibility}
          onChangeAudio={handleChangeAudio}
          onChangeKeys={handleChangeKeys}
          onChangeAccessibility={handleChangeAccessibility}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </div>
  );
}
