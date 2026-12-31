import { CombatState, FighterSnapshot, StatusEffectType } from '../game/types';

interface FighterHUDCardProps {
  fighter: FighterSnapshot;
  sideLabel: string;
  inputLabel?: string;
  maxStocks?: number;
  align: 'left' | 'right';
  compact?: boolean;
  highContrast?: boolean;
  teamLabel?: 'AZUL' | 'ROJO';
  /** Name and input device, only while the fight is being introduced. */
  showName?: boolean;
}

/** Flames over the box's top edge when fury is ready: left edge %, height %, start delay in seconds. */
const FLAMES = [
  [0, 34, -0.1], [11, 52, -0.5], [23, 40, -0.3], [35, 62, -0.7], [48, 44, -0.2], [60, 56, -0.6], [73, 36, -0.4],
];

function getDamageColor(pct: number, highContrast?: boolean): string {
  if (pct >= 130) return highContrast ? 'text-rose-300' : 'text-red-400';
  if (pct >= 80) return highContrast ? 'text-amber-300' : 'text-orange-400';
  if (pct >= 40) return 'text-amber-300';
  return 'text-white';
}

function getStatusMeta(status: StatusEffectType): { label: string; colorClass: string } {
  switch (status) {
    case 'burn':
      return { label: 'Quemadura', colorClass: 'text-orange-400' };
    case 'poison':
      return { label: 'Veneno', colorClass: 'text-emerald-400' };
    case 'shock':
      return { label: 'Sobrecarga', colorClass: 'text-sky-300' };
    case 'freeze':
      return { label: 'Congelado', colorClass: 'text-cyan-300' };
    case 'ink':
      return { label: 'Tinta', colorClass: 'text-purple-300' };
  }
}

interface HUDMeter {
  label: string;
  pct: number;
  color: string;
}

interface HUDNote {
  text: string;
  colorClass: string;
}

/** The one situational meter worth showing now, most urgent first; null when all is normal. */
export function getUrgentMeter(f: FighterSnapshot): HUDMeter | null {
  const shieldPct = (f.shieldHealth / f.maxShieldHealth) * 100;
  const dashEnergy = f.dashEnergy ?? 100;
  if (f.eliminated) return null;
  if (f.isGrappled) return { label: 'ESCAPE', pct: f.grappleEscapePercent, color: '#34d399' };
  if (f.isGrabbing) return { label: 'SUJECIÓN', pct: f.grappleGripPercent, color: '#fbbf24' };
  if (f.combatState === CombatState.STAGGERED) return { label: '¡REMATE!', pct: 100, color: '#fde047' };
  if (f.combatState === CombatState.SHIELD_BROKEN) return { label: 'ESCUDO ROTO', pct: shieldPct, color: '#f87171' };
  if (f.combatState === CombatState.SHIELDING || shieldPct < 50) {
    return { label: 'ESCUDO', pct: shieldPct, color: '#38bdf8' };
  }
  if (f.staggerMeter >= 60) return { label: 'ATURDIMIENTO', pct: f.staggerMeter, color: '#f59e0b' };
  if (f.activeRagdollMode === 'falling' && f.activeBalance < 40) {
    return { label: 'EQUILIBRIO', pct: f.activeBalance, color: '#fb923c' };
  }
  if (dashEnergy < 35) {
    return { label: 'DASH', pct: (dashEnergy / Math.max(1, f.maxDashEnergy || 100)) * 100, color: '#94a3b8' };
  }
  return null;
}

/** Short texts that matter right now, most important first. The card shows only the first ones. */
export function getNotes(f: FighterSnapshot): HUDNote[] {
  if (f.eliminated) return [];
  const notes: HUDNote[] = [];
  const add = (show: unknown, text: string, colorClass: string) => {
    if (show) notes.push({ text, colorClass });
  };
  const status = f.activeStatus ? getStatusMeta(f.activeStatus) : null;
  add(f.comboCount >= 2, `${f.airComboCount >= 2 ? 'AÉREO ' : ''}${f.comboCount}×`, f.airComboCount >= 2 ? 'text-sky-300' : 'text-amber-300');
  add(f.combatState === CombatState.STAGGERED, '¡REMÁTALO!', 'text-yellow-300');
  if (status) add(true, `${status.label} ${f.statusRemaining.toFixed(1)}s`, status.colorClass);
  add(f.snareRemaining > 0, `Enredado ${f.snareRemaining.toFixed(1)}s`, 'text-green-300');
  add(f.combatState === CombatState.HANGING_ON_LEDGE, `Borde ${f.ledgeHangRemaining.toFixed(1)}s`, 'text-sky-300');
  add(f.heatState === 'molten', '¡Al rojo vivo!', 'text-yellow-300');
  add(f.heatState === 'cooling', 'Enfriándose', 'text-slate-300');
  add(f.overdrive > 0, `Sobremarcha ×${f.overdrive}`, 'text-cyan-300');
  add(f.frostLayers > 0 && f.activeStatus !== 'freeze', `Escarcha ${f.frostLayers}/3`, 'text-cyan-200');
  add(f.snareRemaining <= 0 && f.rooted, 'Arraigado', 'text-green-300');
  add(f.reflectShieldRemaining > 0, `Reflejo ${f.reflectShieldRemaining.toFixed(1)}s`, 'text-cyan-300');
  add(f.shieldBuffRemaining > 0, `Escudo+ ${f.shieldBuffRemaining.toFixed(1)}s`, 'text-sky-300');
  add(f.advantageLabel && f.comboCount < 2, f.advantageLabel ?? '', 'text-amber-300');
  add(!f.recoveryAvailable, 'Sin recuperación', 'text-rose-300');
  add(f.heatState === 'warming' && f.heat >= 60, `Calor ${Math.round(f.heat)}%`, 'text-orange-400');
  add(f.carryingRubble, 'Roca lista', 'text-amber-300');
  add(f.id === 'player' && !f.carryingRubble && f.nearRubble, 'F: Escombro', 'text-amber-200');
  return notes;
}

/**
 * One square per fighter: portrait, percentage and lives, with the fury filling its border clockwise.
 * The room beside it stays empty until something happens, so nothing moves when a text appears.
 */
export function FighterHUDCard({
  fighter,
  sideLabel,
  inputLabel,
  maxStocks,
  align,
  compact = false,
  highContrast = false,
  teamLabel,
  showName = false,
}: FighterHUDCardProps) {
  const furyPct = Math.max(0, Math.min(100, fighter.furyMeter));
  const furyReady = furyPct >= 100 && !fighter.eliminated;
  const isStaggered = fighter.combatState === CombatState.STAGGERED;
  const meter = getUrgentMeter(fighter);
  const notes = getNotes(fighter).slice(0, compact ? 1 : 2);
  const stockSlots = Math.max(1, maxStocks ?? Math.max(3, fighter.stocks));
  const damage = Math.round(fighter.damagePercent);

  const portraitFilter = fighter.hitFlashActive
    ? 'brightness-150 saturate-150 contrast-125'
    : fighter.activeStatus === 'freeze'
      ? 'hue-rotate-[175deg] saturate-150 brightness-110'
      : fighter.activeStatus === 'ink'
        ? 'brightness-50 contrast-150 grayscale-[40%]'
        : isStaggered
          ? 'sepia-[45%] saturate-150'
          : fighter.eliminated
            ? 'grayscale brightness-50'
            : '';

  const tagColor =
    teamLabel === 'AZUL'
      ? 'bg-sky-500 text-slate-950'
      : teamLabel === 'ROJO' || fighter.isBoss
        ? 'bg-rose-600 text-white'
        : 'bg-black/75 text-white';
  const line = `max-w-full truncate rounded px-1.5 py-0.5 ${highContrast ? 'bg-black' : 'bg-black/70'}`;

  return (
    <div
      className={`flex items-start gap-2 ${align === 'right' ? 'flex-row-reverse text-right' : 'text-left'} ${
        fighter.eliminated ? 'opacity-55' : ''
      }`}
    >
      <div
        className="shrink-0"
        role="img"
        aria-label={`${sideLabel}, ${fighter.species.monsterName}: daño ${damage} %, ${fighter.stocks} vidas, furia ${
          furyReady ? 'lista' : `${Math.round(furyPct)} %`
        }`}
      >
        <div
          className={`relative ${compact ? 'w-14 h-14' : 'w-[84px] h-[84px]'} transition-transform duration-75 ${
            fighter.hitFlashActive ? 'scale-105 -rotate-3' : isStaggered ? 'rotate-2' : ''
          }`}
        >
          {furyReady && (
            <div className="fury-fire">
              {FLAMES.map(([left, size, delay]) => (
                <i key={left} style={{ left: `${left}%`, height: `${size}%`, animationDelay: `${delay}s` }} />
              ))}
            </div>
          )}
          <div
            className={`relative w-full h-full ${compact ? 'p-1 rounded-xl' : 'p-1.5 rounded-[18px]'} ${
              furyReady ? 'fury-ready' : ''
            } ${highContrast ? 'ring-2 ring-white' : ''}`}
            style={{ background: furyReady ? '#fde047' : `conic-gradient(#facc15, #d99a06 ${furyPct}%, #000 ${furyPct}%)` }}
          >
            <div className={`relative w-full h-full overflow-hidden bg-slate-900 ${compact ? 'rounded-lg' : 'rounded-xl'}`}>
              <img
                src={fighter.species.portraitSrc}
                alt=""
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-[filter] duration-75 ${portraitFilter}`}
              />
              {fighter.hitFlashActive && <div className="absolute inset-0 bg-red-500/35" />}
              {fighter.activeStatus === 'freeze' && <div className="absolute inset-0 bg-cyan-300/25" />}
              {fighter.activeStatus === 'ink' && <div className="absolute inset-0 bg-purple-950/55" />}
              <div className="absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/90 to-transparent" />
              <span
                className={`absolute top-0 left-0 rounded-br-md px-1 font-bold ${compact ? 'text-[9px] leading-[13px]' : 'text-[11px] leading-4'} ${tagColor}`}
              >
                {fighter.isBoss ? 'JEFE' : sideLabel}
              </span>
              <span
                className={`absolute inset-x-0 bottom-0.5 text-center leading-none font-bold font-mono-tabular tracking-tighter [text-shadow:0_0_3px_#000,0_1px_2px_#000] ${
                  compact ? 'text-lg' : 'text-[28px]'
                } ${fighter.eliminated ? 'text-rose-400' : getDamageColor(damage, highContrast)}`}
              >
                {fighter.eliminated ? 'KO' : `${damage}%`}
              </span>
            </div>
          </div>
        </div>

        <div className={`flex justify-center ${compact ? 'gap-1 mt-1' : 'gap-1.5 mt-1.5'}`}>
          {Array.from({ length: stockSlots }).map((_, idx) => (
            <span
              key={idx}
              className={`${compact ? 'w-2 h-2' : 'w-2.5 h-2.5'} rounded-full border ${
                idx < fighter.stocks ? 'bg-red-600 border-red-300/70' : 'bg-black/60 border-white/35'
              }`}
            />
          ))}
        </div>
      </div>

      <div
        className={`flex flex-col gap-1 font-bold leading-tight font-mono-tabular ${
          compact ? 'w-[96px] text-[10px]' : 'w-[124px] text-[11px]'
        } ${align === 'right' ? 'items-end' : 'items-start'}`}
      >
        {showName && <span className={`${line} text-white`}>{fighter.species.monsterName}</span>}
        {showName && !compact && inputLabel && <span className={`${line} whitespace-normal! text-slate-300`}>{inputLabel}</span>}
        {notes.map((note) => (
          <span key={note.text} className={`${line} ${note.colorClass}`}>
            {note.text}
          </span>
        ))}
        {meter && (
          <div className={`${line} w-full`}>
            <span style={{ color: meter.color }}>{meter.label}</span>
            <div className="h-1 my-0.5 bg-slate-700 rounded-sm overflow-hidden">
              <div
                className="h-full transition-[width] duration-75"
                style={{ width: `${Math.max(0, Math.min(100, meter.pct))}%`, backgroundColor: meter.color }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
