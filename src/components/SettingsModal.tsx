import { useEffect, useMemo, useState } from 'react';
import { Download, Eye, Keyboard, RotateCcw, Settings, Volume2, X } from 'lucide-react';
import { buildGameDataExport, downloadGameDataJson } from '../game/exportGameData';
import {
  DEFAULT_ACCESSIBILITY_SETTINGS,
  DEFAULT_AUDIO_SETTINGS,
  DEFAULT_KEY_BINDINGS,
  formatKeyCode,
} from '../game/settingsStore';
import { AccessibilitySettings, AudioSettings, KeyBindings, RebindableKeys } from '../game/types';

interface SettingsModalProps {
  audio: AudioSettings;
  keys: KeyBindings;
  accessibility: AccessibilitySettings;
  onChangeAudio: (next: AudioSettings) => void;
  onChangeKeys: (next: KeyBindings) => void;
  onChangeAccessibility: (next: AccessibilitySettings) => void;
  onClose: () => void;
}

type BindingAction = keyof RebindableKeys;

const ACTION_ROWS: { id: BindingAction; label: string }[] = [
  { id: 'attack', label: 'Ataque rápido' },
  { id: 'heavy', label: 'Golpe fuerte' },
  { id: 'special', label: 'Especial' },
  { id: 'vertical', label: 'Golpe arriba / abajo' },
  { id: 'grab', label: 'Agarre / Roca' },
  { id: 'dodge', label: 'Esquiva' },
  { id: 'jump', label: 'Salto' },
  { id: 'guard', label: 'Parada / Escudo' },
  { id: 'ultimate', label: 'Definitiva (Furia)' },
  { id: 'taunt', label: 'Rugido / Provocación' },
  { id: 'run', label: 'Correr (mantener)' },
];

const AUDIO_CHANNELS: { id: keyof AudioSettings; label: string; desc: string }[] = [
  { id: 'master', label: 'Volumen Maestro', desc: 'Nivel general de todos los efectos y música' },
  { id: 'music', label: 'Música Dinámica', desc: 'Banda sonora adaptativa por escenario y Furia' },
  { id: 'combat', label: 'Combate e Impactos', desc: 'Golpes, agarres, saltos y especiales' },
  { id: 'events', label: 'Explosiones y Eventos', desc: 'Derrumbes, definitivas y peligros de mapa' },
  { id: 'ui', label: 'Interfaz y Paradas', desc: 'Paradas, KOs, cápsulas y avisos' },
];

export function SettingsModal({
  audio,
  keys,
  accessibility,
  onChangeAudio,
  onChangeKeys,
  onChangeAccessibility,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<'audio' | 'keys' | 'accessibility' | 'data'>('audio');
  const [listening, setListening] = useState<{ player: 'p1' | 'p2'; action: BindingAction } | null>(
    null
  );
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const exportSummary = useMemo(() => buildGameDataExport().summary, []);

  useEffect(() => {
    if (!listening) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setListening(null);
        return;
      }
      const next: KeyBindings = {
        p1: { ...keys.p1 },
        p2: { ...keys.p2 },
      };
      next[listening.player][listening.action] = e.code;
      onChangeKeys(next);
      setListening(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listening, keys, onChangeKeys]);

  const handleChannel = (channel: keyof AudioSettings, value: number) => {
    onChangeAudio({ ...audio, [channel]: value });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de Audio y Controles"
    >
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col bg-[#0e1622] border border-white/15 rounded-xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Settings className="w-5 h-5 text-amber-400 shrink-0" />
            <div>
              <h2 className="font-display text-xl font-bold text-white leading-tight">Ajustes</h2>
              <p className="text-xs text-slate-400">
                Volumen por canal y remapeo de teclas para P1 y P2
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-white/10 bg-[#0b121c]">
          <button
            type="button"
            onClick={() => {
              setListening(null);
              setTab('audio');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              tab === 'audio'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            Audio
          </button>
          <button
            type="button"
            onClick={() => setTab('keys')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              tab === 'keys'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            Controles
          </button>
          <button
            type="button"
            onClick={() => {
              setListening(null);
              setTab('accessibility');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              tab === 'accessibility'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Eye className="w-4 h-4" />
            Accesibilidad
          </button>
          <button
            type="button"
            onClick={() => {
              setListening(null);
              setTab('data');
            }}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer min-h-[40px] ${
              tab === 'data'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-900 text-slate-300 hover:text-white border border-white/10'
            }`}
          >
            <Download className="w-4 h-4" />
            Datos JSON
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'audio' ? (
            <div className="space-y-4">
              {AUDIO_CHANNELS.map((ch) => {
                const pct = Math.round(audio[ch.id] * 100);
                return (
                  <div
                    key={ch.id}
                    className="p-3.5 rounded-lg bg-slate-900/75 border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-white">{ch.label}</div>
                        <div className="text-xs text-slate-400">{ch.desc}</div>
                      </div>
                      <span className="font-mono-tabular text-sm font-bold text-amber-300 w-12 text-right">
                        {pct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={pct}
                      aria-label={ch.label}
                      onChange={(e) => handleChannel(ch.id, Number(e.target.value) / 100)}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </div>
                );
              })}
            </div>
          ) : tab === 'accessibility' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-slate-900/75 border border-white/10 flex items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold text-white">Modo Alto Contraste</div>
                  <div className="text-xs text-slate-400">
                    Bordes más marcados y fondos más oscuros en tarjetas de combate y HUD
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onChangeAccessibility({ ...accessibility, highContrast: !accessibility.highContrast })
                  }
                  className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                    accessibility.highContrast
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-800 text-slate-200 border border-white/15 hover:bg-slate-700'
                  }`}
                >
                  {accessibility.highContrast ? 'Activado' : 'Desactivado'}
                </button>
              </div>

              <div className="p-4 rounded-lg bg-slate-900/75 border border-white/10 space-y-2.5">
                <div>
                  <div className="text-sm font-semibold text-white">Escala del HUD</div>
                  <div className="text-xs text-slate-400">
                    Ajusta el tamaño de las tarjetas de luchador y barras durante el combate
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {([0.85, 1, 1.15, 1.3] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onChangeAccessibility({ ...accessibility, hudScale: s })}
                      className={`py-2.5 rounded-lg text-xs font-bold font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                        accessibility.hudScale === s
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-800 text-slate-300 border border-white/10 hover:text-white'
                      }`}
                    >
                      {Math.round(s * 100)}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : tab === 'data' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-lg bg-slate-900/75 border border-white/10 space-y-3">
                <div>
                  <div className="text-sm font-semibold text-white">
                    Exportar datos de KaijuBrawler (JSON)
                  </div>
                  <div className="text-xs text-slate-400">
                    Descarga un paquete estructurado con especies, arenas, movimientos, manifiestos GLB/PBR, fórmulas de combate y tu progreso local para migrar a Unity, Godot o Unreal.
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-2.5 rounded-md bg-slate-950/70 border border-white/10">
                    <div className="font-mono-tabular text-base font-bold text-amber-300">
                      {exportSummary.kaijuCount}
                    </div>
                    <div className="text-[11px] text-slate-400">Kaiju</div>
                  </div>
                  <div className="p-2.5 rounded-md bg-slate-950/70 border border-white/10">
                    <div className="font-mono-tabular text-base font-bold text-sky-300">
                      {exportSummary.glbProductionCount}/{exportSummary.kaijuCount}
                    </div>
                    <div className="text-[11px] text-slate-400">GLB + PBR</div>
                  </div>
                  <div className="p-2.5 rounded-md bg-slate-950/70 border border-white/10">
                    <div className="font-mono-tabular text-base font-bold text-emerald-300">
                      {exportSummary.totalAnimationClips}
                    </div>
                    <div className="text-[11px] text-slate-400">Clips</div>
                  </div>
                  <div className="p-2.5 rounded-md bg-slate-950/70 border border-white/10">
                    <div className="font-mono-tabular text-base font-bold text-violet-300">
                      {exportSummary.arenasCount}
                    </div>
                    <div className="text-[11px] text-slate-400">Arenas</div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const res = downloadGameDataJson();
                      setExportStatus(
                        `Descargado ${res.filename} (${Math.max(1, Math.round(res.bytes / 1024))} KB)`
                      );
                    }}
                    className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Download className="w-4 h-4" />
                    Descargar JSON de migración
                  </button>
                  {exportStatus && (
                    <span className="text-xs font-medium text-emerald-300">{exportStatus}</span>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Haz clic en una tecla y presiona la nueva tecla deseada. Pulsa{' '}
                <strong className="text-slate-200">Esc</strong> para cancelar.
                {listening && (
                  <span className="ml-2 font-semibold text-amber-300">
                    Esperando tecla para {listening.player.toUpperCase()}...
                  </span>
                )}
              </p>

              <div className="border border-white/10 rounded-lg overflow-hidden bg-slate-900/65">
                <div className="grid grid-cols-12 gap-2 px-3.5 py-2 border-b border-white/10 text-[11px] font-bold uppercase tracking-wider text-slate-400 bg-slate-950/60">
                  <div className="col-span-4">Acción</div>
                  <div className="col-span-4 text-center text-amber-300">Jugador 1</div>
                  <div className="col-span-4 text-center text-sky-300">Jugador 2</div>
                </div>
                <div className="divide-y divide-white/8">
                  {ACTION_ROWS.map((row) => {
                    const isListeningP1 =
                      listening?.player === 'p1' && listening.action === row.id;
                    const isListeningP2 =
                      listening?.player === 'p2' && listening.action === row.id;
                    return (
                      <div
                        key={row.id}
                        className="grid grid-cols-12 gap-2 items-center px-3.5 py-2"
                      >
                        <div className="col-span-4 text-xs font-medium text-slate-200">
                          {row.label}
                        </div>
                        <div className="col-span-4 flex justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              setListening(isListeningP1 ? null : { player: 'p1', action: row.id })
                            }
                            className={`w-full max-w-[140px] min-h-[38px] px-2.5 py-1 rounded-md border text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              isListeningP1
                                ? 'bg-amber-500 border-amber-300 text-slate-950'
                                : 'bg-slate-800 border-white/15 text-slate-100 hover:border-amber-400/60'
                            }`}
                          >
                            {isListeningP1 ? 'Pulsa tecla...' : formatKeyCode(keys.p1[row.id])}
                          </button>
                        </div>
                        <div className="col-span-4 flex justify-center">
                          <button
                            type="button"
                            onClick={() =>
                              setListening(isListeningP2 ? null : { player: 'p2', action: row.id })
                            }
                            className={`w-full max-w-[140px] min-h-[38px] px-2.5 py-1 rounded-md border text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              isListeningP2
                                ? 'bg-sky-500 border-sky-300 text-slate-950'
                                : 'bg-slate-800 border-white/15 text-slate-100 hover:border-sky-400/60'
                            }`}
                          >
                            {isListeningP2 ? 'Pulsa tecla...' : formatKeyCode(keys.p2[row.id])}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3 border-t border-white/10 bg-[#0b121c]">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                setListening(null);
                onChangeKeys({
                  p1: { ...DEFAULT_KEY_BINDINGS.p1 },
                  p2: { ...DEFAULT_KEY_BINDINGS.p2 },
                });
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 hover:bg-white/5 text-xs font-medium text-slate-300 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar controles
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeAudio({ ...DEFAULT_AUDIO_SETTINGS });
                onChangeAccessibility({ ...DEFAULT_ACCESSIBILITY_SETTINGS });
              }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 hover:bg-white/5 text-xs font-medium text-slate-300 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar audio y HUD
            </button>
          </div>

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
