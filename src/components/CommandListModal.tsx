import { useState } from 'react';
import { Gamepad2, X } from 'lucide-react';
import { getFaceButtonLabels, getVendorDisplayName } from '../game/inputManager';
import { CHARACTER_PROFILES, CommandEntry, UNIVERSAL_COMMANDS } from '../game/movelist';
import { ROSTER } from '../game/roster';
import { GamepadVendor, KaijuSpecies } from '../game/types';

interface CommandListModalProps {
  initialSpeciesId: KaijuSpecies['speciesId'];
  onClose: () => void;
}

const CATEGORIES: CommandEntry['category'][] = ['Básico', 'Direccional', 'Aéreo', 'Recuperación', 'Defensa'];
const VENDORS: GamepadVendor[] = ['xbox', 'playstation', 'nintendo'];

export function CommandListModal({ initialSpeciesId, onClose }: CommandListModalProps) {
  const [selectedId, setSelectedId] = useState<KaijuSpecies['speciesId']>(initialSpeciesId);
  const [activeTab, setActiveTab] = useState<'commands' | 'character' | 'gamepads'>('commands');
  const [selectedVendor, setSelectedVendor] = useState<GamepadVendor>('xbox');

  const species = ROSTER.find((s) => s.speciesId === selectedId) ?? ROSTER[0];
  const profile = CHARACTER_PROFILES[selectedId];
  const gpLabels = getFaceButtonLabels(selectedVendor);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Lista de Comandos y Habilidades"
    >
      <div className="w-full max-w-3xl max-h-[86vh] flex flex-col bg-[#0e1622] border border-white/15 rounded-xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div>
            <h2 className="font-display text-xl font-bold text-white leading-tight">
              Lista de Comandos y Habilidades
            </h2>
            <p className="text-xs text-slate-400">
              Teclado P1 / P2, controles Xbox, PlayStation, Nintendo y kits únicos por Kaiju
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar lista de comandos"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-2 px-5 py-2.5 border-b border-white/10 bg-[#0b121c] flex-wrap">
          <button
            onClick={() => setActiveTab('commands')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'commands'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            Comandos (P1 y P2)
          </button>
          <button
            onClick={() => setActiveTab('character')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'character'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            Habilidades por Kaiju
          </button>
          <button
            onClick={() => setActiveTab('gamepads')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'gamepads'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800/80 text-slate-300 hover:text-white'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            Mandos
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {activeTab === 'commands' &&
            CATEGORIES.map((category) => {
              const items = UNIVERSAL_COMMANDS.filter((c) => c.category === category);
              if (items.length === 0) return null;
              return (
                <section key={category}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-2">
                    {category}
                  </h3>
                  <div className="divide-y divide-white/8 border border-white/10 rounded-lg overflow-hidden bg-slate-900/60">
                    {items.map((cmd) => (
                      <div
                        key={cmd.name}
                        className="flex flex-col md:flex-row md:items-center justify-between gap-2 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-white">{cmd.name}</div>
                          <p className="text-xs text-slate-400 leading-snug">{cmd.description}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <kbd className="px-2 py-1 rounded bg-slate-800 border border-white/15 font-mono-tabular text-[11px] font-semibold text-amber-200 whitespace-nowrap">
                            P1: {cmd.input}
                          </kbd>
                          <kbd className="px-2 py-1 rounded bg-slate-900 border border-sky-400/30 font-mono-tabular text-[11px] font-semibold text-sky-200 whitespace-nowrap">
                            P2: {cmd.p2Input}
                          </kbd>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })}

          {activeTab === 'character' && (
            <div className="space-y-4">
              {/* Kaiju selector tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ROSTER.map((k) => {
                  const active = k.speciesId === selectedId;
                  return (
                    <button
                      key={k.speciesId}
                      onClick={() => setSelectedId(k.speciesId)}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-800 text-white border-amber-400'
                          : 'bg-slate-900/70 text-slate-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <img
                        src={k.portraitSrc}
                        alt={k.monsterName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded object-cover shrink-0"
                      />
                      <span className="font-display text-xs font-bold leading-tight truncate">
                        {k.monsterName}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Selected Kaiju dossier */}
              <div className="flex flex-col sm:flex-row gap-4 p-4 rounded-xl bg-slate-900/75 border border-white/10">
                <img
                  src={species.portraitSrc}
                  alt={species.monsterName}
                  referrerPolicy="no-referrer"
                  className="w-28 h-28 rounded-lg object-cover border shrink-0"
                  style={{ borderColor: `${species.primaryColor}88` }}
                />
                <div className="flex-1 min-w-0 space-y-2.5">
                  <div>
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <h3 className="font-display text-2xl font-bold text-white">{species.monsterName}</h3>
                      <span className="text-xs font-medium text-slate-400">{species.archetype}</span>
                    </div>
                    <p className="text-xs text-slate-300 mt-0.5">{profile.passiveTrait}</p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="px-2.5 py-1.5 rounded bg-slate-950/70 border border-white/10">
                      <div className="text-slate-400">Peso</div>
                      <div className="font-mono-tabular font-bold text-white text-sm">{species.baseWeight}</div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-slate-950/70 border border-white/10">
                      <div className="text-slate-400">Velocidad</div>
                      <div className="font-mono-tabular font-bold text-white text-sm">{species.walkSpeed}</div>
                    </div>
                    <div className="px-2.5 py-1.5 rounded bg-slate-950/70 border border-white/10">
                      <div className="text-slate-400">Control Aéreo</div>
                      <div className="font-mono-tabular font-bold text-white text-sm">
                        {Math.round(species.airControl * 100)}%
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-lg bg-slate-900/70 border border-white/10 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-sky-400">Proyectil Único</span>
                    <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-white/15 font-mono-tabular text-[11px] text-amber-200 whitespace-nowrap">
                      K / Num 2
                    </kbd>
                  </div>
                  <div className="text-sm font-semibold text-white">{profile.specialName}</div>
                  <p className="text-xs text-slate-400 leading-snug">{profile.specialDesc}</p>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900/70 border border-white/10 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Golpe Fuerte</span>
                    <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-white/15 font-mono-tabular text-[11px] text-amber-200 whitespace-nowrap">
                      U / Num 3
                    </kbd>
                  </div>
                  <div className="text-sm font-semibold text-white">{profile.heavyName}</div>
                  <p className="text-xs text-slate-400 leading-snug">{profile.heavyDesc}</p>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900/70 border border-white/10 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-rose-400">Efecto de Estado</span>
                    <span className="text-[11px] font-medium text-slate-400">Pasivo</span>
                  </div>
                  <div className="text-sm font-semibold text-white">{profile.statusName}</div>
                  <p className="text-xs text-slate-400 leading-snug">{profile.statusDesc}</p>
                </div>

                <div className="p-3.5 rounded-lg bg-slate-900/70 border border-white/10 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">Recuperación</span>
                    <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-white/15 font-mono-tabular text-[11px] text-amber-200 whitespace-nowrap">
                      Espacio (3.º)
                    </kbd>
                  </div>
                  <div className="text-sm font-semibold text-white">{profile.recoveryName}</div>
                  <p className="text-xs text-slate-400 leading-snug">{profile.recoveryDesc}</p>
                </div>

                <div className="sm:col-span-2 p-3.5 rounded-lg bg-amber-950/35 border border-amber-400/35 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-300">Definitiva de Furia (100%)</span>
                    <kbd className="px-2 py-0.5 rounded bg-slate-800 border border-amber-400/40 font-mono-tabular text-[11px] text-amber-200 whitespace-nowrap">
                      Q / R · Num 6
                    </kbd>
                  </div>
                  <div className="text-sm font-semibold text-white">{profile.ultimateName}</div>
                  <p className="text-xs text-slate-300 leading-snug">{profile.ultimateDesc}</p>
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-900/50 border border-white/10">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Fortalezas</span>
                <p className="text-xs text-slate-300 mt-1">{profile.strengths}</p>
              </div>
            </div>
          )}

          {activeTab === 'gamepads' && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                {VENDORS.map((v) => {
                  const active = v === selectedVendor;
                  return (
                    <button
                      key={v}
                      onClick={() => setSelectedVendor(v)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-slate-800 text-white border-amber-400'
                          : 'bg-slate-900/70 text-slate-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {getVendorDisplayName(v)}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-slate-400">
                Conecta tu mando por USB o Bluetooth y pulsa cualquier botón para que aparezca en el selector de entrada de P1 o P2.
              </p>

              <div className="divide-y divide-white/8 border border-white/10 rounded-lg overflow-hidden bg-slate-900/65">
                {[
                  { action: 'Mover / Apuntar lanzamiento', keyLabel: 'Stick Izq / Cruceta' },
                  { action: 'Correr (mantener)', keyLabel: gpLabels.run },
                  { action: 'Saltar / Doble salto / Recuperación (3.º)', keyLabel: gpLabels.jump },
                  { action: 'Combo rápido (3 golpes) / Direccional', keyLabel: gpLabels.attack },
                  { action: 'Proyectil único', keyLabel: gpLabels.special },
                  { action: 'Uppercut (en suelo) / Meteoro (en el aire)', keyLabel: gpLabels.vertical },
                  { action: 'Golpe fuerte único', keyLabel: gpLabels.heavy },
                  { action: 'Agarre (1 s) y lanzamiento', keyLabel: gpLabels.grab },
                  { action: 'Esquiva / Esquiva aérea', keyLabel: gpLabels.dodge },
                  { action: 'Parada (0.18 s) / Escudo', keyLabel: gpLabels.guard },
                  { action: 'Definitiva de Furia (100%)', keyLabel: gpLabels.ultimate },
                  { action: 'Rugido / Provocación (+9% Furia)', keyLabel: selectedVendor === 'playstation' ? 'Share' : selectedVendor === 'nintendo' ? '-' : 'View' },
                  { action: 'Pausa', keyLabel: 'Start / Options / +' },
                ].map((row) => (
                  <div key={row.action} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <span className="text-sm text-slate-200">{row.action}</span>
                    <kbd className="px-2.5 py-1 rounded bg-slate-800 border border-white/15 font-mono-tabular text-[11px] font-bold text-amber-200 whitespace-nowrap">
                      {row.keyLabel}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end px-5 py-3 border-t border-white/10 bg-[#0b121c]">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}
