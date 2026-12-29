import { useState } from 'react';
import { ArrowLeft, BookOpen, Check, Copy, Globe, Settings } from 'lucide-react';
import { ARENAS } from '../game/arenas';
import { normalizeRoomCode, type OnlineRoomState } from '../game/net/room';
import { ROSTER } from '../game/roster';
import type { ArenaId, DetectedGamepad, KaijuSpecies, MatchRules, PlayerInputSource } from '../game/types';
import { parseSource, serializeSource } from './RosterSelectOverlay';

interface OnlineLobbyProps {
  room: OnlineRoomState | null;
  inviteCode: string;
  detectedGamepads: DetectedGamepad[];
  inputSource: PlayerInputSource;
  onSelectInput: (source: PlayerInputSource) => void;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onPickKaiju: (id: KaijuSpecies['speciesId']) => void;
  onPickArena: (id: ArenaId) => void;
  onPickRules: (rules: MatchRules) => void;
  onToggleReady: () => void;
  onOpenCommands: () => void;
  onOpenSettings: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

const FIELD = 'w-full rounded-lg bg-[#0b111b] border border-white/15 px-3 py-2 text-sm text-white disabled:opacity-60';
const PRIMARY =
  'w-full py-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-display font-bold text-base transition-colors cursor-pointer disabled:cursor-default';
const SECONDARY =
  'flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d141f]/90 border border-white/15 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap cursor-pointer';

function CopyLink({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}${window.location.pathname}?sala=${code}`;
  return (
    <div className="flex gap-2">
      <input readOnly aria-label="Enlace de la sala" value={link} onFocus={(e) => e.target.select()} className={FIELD} />
      <button
        type="button"
        onClick={(e) => {
          // Pages opened from another computer on the network (http) have no clipboard API.
          const field = e.currentTarget.previousElementSibling as HTMLInputElement;
          if (navigator.clipboard) void navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false));
          else { field.select(); setCopied(document.execCommand('copy')); }
        }}
        className={SECONDARY}
      >
        {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
        {copied ? 'Copiado' : 'Copiar enlace'}
      </button>
    </div>
  );
}

export function OnlineLobby(props: OnlineLobbyProps) {
  const { room } = props;
  const [typed, setTyped] = useState(props.inviteCode);
  const code = normalizeRoomCode(typed);
  const rivalName = ROSTER.find((s) => s.speciesId === room?.rival.kaiju)?.monsterName;

  return (
    <div className="absolute inset-0 z-30 overflow-y-auto bg-[#060a12] text-slate-100">
      <div className="mx-auto w-full max-w-3xl px-5 py-6 space-y-6">
        <header className="flex items-center justify-between gap-3">
          <button type="button" onClick={props.onClose} className={SECONDARY}>
            <ArrowLeft className="w-4 h-4" /> Menú
          </button>
          <h1 className="flex items-center gap-2 font-display text-2xl font-bold text-white">
            <Globe className="w-5 h-5 text-emerald-400" /> Online
          </h1>
          <div className="flex gap-2">
            <button type="button" onClick={props.onOpenCommands} aria-label="Lista de comandos" className={SECONDARY}>
              <BookOpen className="w-4 h-4 text-amber-400" />
            </button>
            <button type="button" onClick={props.onOpenSettings} aria-label="Ajustes" className={SECONDARY}>
              <Settings className="w-4 h-4 text-amber-400" />
            </button>
          </div>
        </header>

        {(!room || room.status === 'closed') && (
          <>
            {room?.error && (
              <p role="alert" className="rounded-lg border border-rose-400/40 bg-rose-950/50 px-4 py-3 text-sm text-rose-100">
                {room.error}
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <section className="rounded-xl border border-white/15 bg-[#0d141f] p-5 space-y-4">
                <h2 className="font-display text-lg font-bold text-white">Crear una sala</h2>
                <p className="text-sm text-slate-300">Te damos un enlace para que se lo mandes a tu amigo.</p>
                <button type="button" onClick={props.onCreate} className={PRIMARY}>Crear sala</button>
              </section>
              <form
                className="rounded-xl border border-white/15 bg-[#0d141f] p-5 space-y-4"
                onSubmit={(e) => { e.preventDefault(); props.onJoin(code); }}
              >
                <h2 className="font-display text-lg font-bold text-white">Unirme a una sala</h2>
                <input
                  aria-label="Código de la sala"
                  placeholder="Código, por ejemplo K7M2P"
                  autoComplete="off"
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  className={`${FIELD} uppercase tracking-widest`}
                />
                <button type="submit" disabled={code.length !== 5} className={PRIMARY}>Unirme</button>
              </form>
            </div>
          </>
        )}

        {room && (room.status === 'opening' || room.status === 'joining') && (
          <p role="status" className="py-16 text-center text-slate-300">
            {room.status === 'opening' ? 'Creando la sala…' : `Entrando en la sala ${room.code}…`}
          </p>
        )}

        {room?.status === 'waiting' && (
          <section className="rounded-xl border border-white/15 bg-[#0d141f] p-6 space-y-4 text-center">
            <p className="text-sm text-slate-300">Código de la sala</p>
            <p data-testid="room-code" className="font-display text-5xl font-bold tracking-[0.25em] text-amber-300">{room.code}</p>
            <CopyLink code={room.code} />
            <p role="status" className="text-sm text-slate-300">Esperando a tu amigo. Deja esta pestaña abierta.</p>
          </section>
        )}

        {room?.status === 'connected' && (
          <>
            {room.notice && <p role="status" className="rounded-lg border border-white/15 bg-[#0d141f] px-4 py-3 text-sm">{room.notice}</p>}
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-slate-200">Tu kaiju</h2>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {ROSTER.map((s) => (
                  <button
                    key={s.speciesId}
                    type="button"
                    aria-pressed={room.mine.kaiju === s.speciesId}
                    onClick={() => props.onPickKaiju(s.speciesId)}
                    className={`overflow-hidden rounded-lg border-2 bg-[#0d141f] cursor-pointer ${
                      room.mine.kaiju === s.speciesId ? 'border-amber-400' : 'border-white/10 hover:border-white/40'
                    }`}
                  >
                    <img src={s.portraitSrc} alt="" className="aspect-square w-full object-cover" />
                    <span className="block px-1 py-1.5 text-xs font-semibold text-white truncate">{s.monsterName}</span>
                  </button>
                ))}
              </div>
            </section>

            <section className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1.5 text-xs text-slate-300">
                Escenario {!room.isHost && '(lo elige tu rival)'}
                <select
                  disabled={!room.isHost}
                  value={room.arenaId}
                  onChange={(e) => props.onPickArena(e.target.value as ArenaId)}
                  className={FIELD}
                >
                  {ARENAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-300">
                Vidas {!room.isHost && '(las elige tu rival)'}
                <select
                  disabled={!room.isHost}
                  value={room.rules.stocks}
                  onChange={(e) => props.onPickRules({ ...room.rules, stocks: Number(e.target.value) as MatchRules['stocks'] })}
                  className={FIELD}
                >
                  {[1, 3, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="space-y-1.5 text-xs text-slate-300">
                Tus controles
                <select
                  value={serializeSource(props.inputSource)}
                  onChange={(e) => props.onSelectInput(parseSource(e.target.value, props.detectedGamepads, props.inputSource))}
                  className={FIELD}
                >
                  <option value="keyboard_p1">Teclado y ratón</option>
                  <option value="touch_p1">Táctil</option>
                  {props.detectedGamepads.map((p) => <option key={p.index} value={`gamepad:${p.index}`}>{p.label}</option>)}
                </select>
              </label>
            </section>

            <section className="rounded-xl border border-white/15 bg-[#0d141f] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  Tu rival lleva a <strong className="text-white">{rivalName}</strong>
                  {room.rival.ready ? <span className="text-emerald-400"> · Listo</span> : <span className="text-slate-400"> · Eligiendo</span>}
                </span>
                <span className="text-slate-300 font-mono-tabular">Conexión: {room.pingMs} ms</span>
              </div>
              <button type="button" onClick={props.onToggleReady} className={PRIMARY}>
                {room.mine.ready ? 'Esperando a tu rival… (pulsa para cancelar)' : '¡Listo!'}
              </button>
              <p className="text-xs text-slate-400">
                El combate empieza cuando los dos estéis listos. Online no hay mutaciones ni pausa.
              </p>
            </section>
          </>
        )}

        {room && room.status !== 'closed' && (
          <button type="button" onClick={props.onLeaveRoom} className={`${SECONDARY} mx-auto`}>Salir de la sala</button>
        )}
      </div>
    </div>
  );
}
