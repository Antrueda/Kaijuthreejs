import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw, Users, Volume2, VolumeX } from 'lucide-react';
import { FighterHUDCard } from './components/FighterHUDCard';
import { RosterSelectOverlay } from './components/RosterSelectOverlay';
import { KaijuArenaEngine } from './game/engine';
import { MUTATIONS, ROSTER } from './game/roster';
import { GameSnapshot, KaijuMutation, KaijuSpecies } from './game/types';

function formatMatchTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<KaijuArenaEngine | null>(null);
  const [snap, setSnap] = useState<GameSnapshot | null>(null);
  const [playerId, setPlayerId] = useState<KaijuSpecies['speciesId']>(ROSTER[0].speciesId);
  const [enemyId, setEnemyId] = useState<KaijuSpecies['speciesId']>(ROSTER[1].speciesId);
  const [mutation, setMutation] = useState<KaijuMutation>(MUTATIONS[0]);
  const [controlsOpen, setControlsOpen] = useState(true);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new KaijuArenaEngine(mountRef.current, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectPlayer = (id: KaijuSpecies['speciesId']) => {
    setPlayerId(id);
    engineRef.current?.setSelection(id, enemyId, mutation);
  };

  const handleSelectEnemy = (id: KaijuSpecies['speciesId']) => {
    setEnemyId(id);
    engineRef.current?.setSelection(playerId, id, mutation);
  };

  const handleSelectMutation = (m: KaijuMutation) => {
    setMutation(m);
    engineRef.current?.setSelection(playerId, enemyId, m);
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0b1018]">
      {/* Dedicated isolated WebGL mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Kill-Cam subtle edge flash */}
      {snap?.killCamActive && (
        <div
          key={snap.eventBanner?.seq}
          className="pointer-events-none absolute inset-0 z-10 border-4 border-amber-400/80 killcam-flash"
        />
      )}

      {/* WebGL fallback error notice */}
      {snap?.webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0b1018] p-6">
          <div className="max-w-md bg-slate-900 border border-white/15 rounded-xl p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-white mb-2">3D View Unavailable</h2>
            <p className="text-sm text-slate-300">{snap.webglError}</p>
          </div>
        </div>
      )}

      {/* Roster / Pre-Match screen */}
      {snap && snap.phase === 'select' && !snap.webglError && (
        <RosterSelectOverlay
          playerId={playerId}
          enemyId={enemyId}
          mutation={mutation}
          onSelectPlayer={handleSelectPlayer}
          onSelectEnemy={handleSelectEnemy}
          onSelectMutation={handleSelectMutation}
          onStart={() => engineRef.current?.startMatch()}
        />
      )}

      {/* In-Match Minimal HUD */}
      {snap && snap.phase !== 'select' && !snap.webglError && (
        <>
          {/* Top bar */}
          <div className="absolute top-0 inset-x-0 z-20 flex items-center justify-between gap-4 px-4 sm:px-6 py-3 pointer-events-none">
            <div className="flex items-center gap-3 bg-[#0d141f]/88 border border-white/12 rounded-lg px-3.5 py-1.5 pointer-events-auto">
              <span className="font-display text-base font-bold text-white whitespace-nowrap">
                KaijuBrawler
              </span>
              <span aria-hidden="true" className="text-slate-600">·</span>
              <span className="text-xs text-slate-300 whitespace-nowrap">
                Towers <span className="font-mono-tabular text-white">{snap.buildingsRemaining}/{snap.buildingsTotal}</span>
              </span>
            </div>

            <div className="bg-[#0d141f]/88 border border-white/12 rounded-lg px-4 py-1.5 font-mono-tabular text-sm font-bold text-slate-100 pointer-events-auto">
              {formatMatchTime(snap.matchTime)}
            </div>

            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                onClick={() => engineRef.current?.toggleMute()}
                aria-label={snap.muted ? 'Unmute audio' : 'Mute audio'}
                className="p-2 rounded-lg bg-[#0d141f]/88 border border-white/12 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {snap.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                onClick={() => engineRef.current?.togglePause()}
                aria-label={snap.phase === 'paused' ? 'Resume match' : 'Pause match'}
                className="p-2 rounded-lg bg-[#0d141f]/88 border border-white/12 text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {snap.phase === 'paused' ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                onClick={() => engineRef.current?.returnToSelect()}
                className="hidden sm:flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d141f]/88 border border-white/12 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" />
                Roster
              </button>
            </div>
          </div>

          {/* Event banner (PARRY, DEFLECT, KILL CAM, SHD BREAK, KO) */}
          {snap.eventBanner && snap.phase === 'playing' && (
            <div className="pointer-events-none absolute top-16 inset-x-0 z-20 flex justify-center">
              <div
                key={snap.eventBanner.seq}
                className="font-display text-2xl sm:text-3xl font-bold tracking-wider drop-shadow-[0_3px_12px_rgba(0,0,0,0.85)]"
                style={{ color: snap.eventBanner.color }}
              >
                {snap.eventBanner.text}
              </div>
            </div>
          )}

          {/* Bottom-center dual fighter HUD + collapsible controls strip */}
          <div className="absolute bottom-3 inset-x-0 z-20 flex flex-col items-center gap-2 px-3 pointer-events-none">
            <div className="flex items-stretch justify-center gap-3 sm:gap-5 flex-wrap sm:flex-nowrap pointer-events-auto">
              <FighterHUDCard fighter={snap.player} sideLabel="P1" align="left" />
              <FighterHUDCard fighter={snap.enemy} sideLabel="CPU" align="right" />
            </div>

            <div className="flex flex-col items-center pointer-events-auto">
              <button
                onClick={() => setControlsOpen((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-medium text-slate-300 bg-[#0d141f]/88 border border-white/12 rounded-t-md hover:text-white cursor-pointer"
              >
                {controlsOpen ? (
                  <>
                    Hide Controls <ChevronDown className="w-3 h-3" />
                  </>
                ) : (
                  <>
                    Show Controls <ChevronUp className="w-3 h-3" />
                  </>
                )}
              </button>
              {controlsOpen && (
                <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-3.5 py-1.5 bg-[#0d141f]/88 border border-white/12 rounded-lg text-[11px] text-slate-300">
                  <span><strong className="text-white">WASD</strong> Move</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span><strong className="text-white">Space</strong> Jump</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span><strong className="text-white">Click / J</strong> Melee</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span><strong className="text-white">Right-Click / K</strong> Special</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span><strong className="text-white">Shift</strong> Parry / Shield</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span><strong className="text-white">Ctrl / L</strong> Dodge</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span><strong className="text-white">F</strong> Grab Throw</span>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="text-amber-300">{snap.selectedMutation.title}</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Pause Modal */}
      {snap?.phase === 'paused' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-xs bg-[#0e1622] border border-white/15 rounded-xl p-6 text-center">
            <h2 className="font-display text-2xl font-bold text-white mb-4">Paused</h2>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => engineRef.current?.togglePause()}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                onClick={() => engineRef.current?.startMatch()}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors cursor-pointer"
              >
                Restart Match
              </button>
              <button
                onClick={() => engineRef.current?.returnToSelect()}
                className="w-full py-2.5 bg-transparent border border-white/15 hover:bg-white/5 text-slate-200 font-medium rounded-lg transition-colors cursor-pointer"
              >
                Change Fighter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match Over Modal */}
      {snap?.phase === 'match_over' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-sm bg-[#0e1622] border border-white/15 rounded-xl p-6 text-center">
            <p className="text-xs text-slate-400 mb-1">Match Complete · {formatMatchTime(snap.matchTime)}</p>
            <h2 className="font-display text-4xl font-bold text-white mb-3">
              {snap.winner === 'player' ? 'Victory' : 'Defeat'}
            </h2>
            <p className="text-sm text-slate-300 mb-5">
              {snap.player.species.monsterName} ({snap.player.kos} KO) vs{' '}
              {snap.enemy.species.monsterName} ({snap.enemy.kos} KO)
            </p>
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => engineRef.current?.startMatch()}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Rematch
              </button>
              <button
                onClick={() => engineRef.current?.returnToSelect()}
                className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-medium rounded-lg transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Roster
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
