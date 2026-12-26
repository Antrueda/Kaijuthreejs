import { MUTATIONS, ROSTER } from '../game/roster';
import { KaijuMutation, KaijuSpecies } from '../game/types';

interface RosterSelectOverlayProps {
  playerId: KaijuSpecies['speciesId'];
  enemyId: KaijuSpecies['speciesId'];
  mutation: KaijuMutation;
  onSelectPlayer: (id: KaijuSpecies['speciesId']) => void;
  onSelectEnemy: (id: KaijuSpecies['speciesId']) => void;
  onSelectMutation: (m: KaijuMutation) => void;
  onStart: () => void;
}

export function RosterSelectOverlay({
  playerId,
  enemyId,
  mutation,
  onSelectPlayer,
  onSelectEnemy,
  onSelectMutation,
  onStart,
}: RosterSelectOverlayProps) {
  const playerSpecies = ROSTER.find((s) => s.speciesId === playerId) ?? ROSTER[0];
  const enemySpecies = ROSTER.find((s) => s.speciesId === enemyId) ?? ROSTER[1];

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 pointer-events-none">
      {/* Top title mark */}
      <header className="flex items-start justify-between gap-4 pointer-events-auto">
        <div>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
            KaijuBrawler
          </h1>
          <p className="text-sm text-slate-200/90 mt-1 drop-shadow-[0_1px_6px_rgba(0,0,0,0.75)]">
            3D urban arena fighter · Destructible towers · Parry deflection · Kill-Cam
          </p>
        </div>

        <button
          onClick={onStart}
          className="px-6 py-3 bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-base tracking-wide rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          Start Match
        </button>
      </header>

      {/* Bottom selection bar keeping the 3D arena clear in the middle */}
      <div className="w-full max-w-[1040px] mx-auto bg-[#0b111b]/92 border border-white/15 rounded-xl p-4 pointer-events-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          {/* Fighter cards */}
          <div className="lg:col-span-8">
            <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
              <span className="font-semibold text-slate-200">Select Fighter (Player 1)</span>
              <span>
                {playerSpecies.monsterName} · {playerSpecies.archetype} · WT{' '}
                <span className="font-mono-tabular">{playerSpecies.baseWeight}</span>
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {ROSTER.map((s) => {
                const isP1 = s.speciesId === playerId;
                const isCpu = s.speciesId === enemyId;
                return (
                  <button
                    key={s.speciesId}
                    onClick={() => onSelectPlayer(s.speciesId)}
                    className={`group relative flex flex-col text-left rounded-lg overflow-hidden border transition-colors cursor-pointer bg-slate-900/90 ${
                      isP1 ? 'border-amber-400' : 'border-white/10 hover:border-white/30'
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                      <img
                        src={s.portraitSrc}
                        alt={s.monsterName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                      <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/85 to-transparent" />
                      <div className="absolute bottom-1.5 left-2 right-2 flex items-end justify-between">
                        <span className="font-display text-sm font-bold text-white leading-tight truncate">
                          {s.monsterName}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between px-2 py-1.5 text-[11px] text-slate-400">
                      <span className="truncate">{s.archetype}</span>
                      <span className="font-mono-tabular shrink-0">
                        {isP1 ? 'P1' : isCpu ? 'CPU' : `SPD ${s.walkSpeed}`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rival + Mutation selectors */}
          <div className="lg:col-span-4 flex flex-col gap-2.5">
            <div>
              <label htmlFor="cpu-select" className="block text-xs text-slate-400 mb-1">
                CPU Opponent
              </label>
              <select
                id="cpu-select"
                value={enemySpecies.speciesId}
                onChange={(e) => onSelectEnemy(e.target.value as KaijuSpecies['speciesId'])}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-slate-100 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                {ROSTER.map((s) => (
                  <option key={s.speciesId} value={s.speciesId}>
                    {s.monsterName} ({s.archetype})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="mutation-select" className="block text-xs text-slate-400 mb-1">
                Player 1 Mutation
              </label>
              <select
                id="mutation-select"
                value={mutation.mutationId}
                onChange={(e) => {
                  const found = MUTATIONS.find((m) => m.mutationId === e.target.value);
                  if (found) onSelectMutation(found);
                }}
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-sm text-slate-100 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                {MUTATIONS.map((m) => (
                  <option key={m.mutationId} value={m.mutationId}>
                    {m.title}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-400 mt-1 leading-snug">{mutation.description}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
