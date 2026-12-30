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
}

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

export function FighterHUDCard({
  fighter,
  sideLabel,
  inputLabel,
  maxStocks,
  align,
  compact = false,
  highContrast = false,
  teamLabel,
}: FighterHUDCardProps) {
  const furyPct = Math.max(0, Math.min(100, fighter.furyMeter));
  const furyReady = furyPct >= 100;
  const isDanger = fighter.damagePercent >= 120 || fighter.stocks === 1;
  const isStaggered = fighter.combatState === CombatState.STAGGERED;
  const meter = getUrgentMeter(fighter);
  const notes = getNotes(fighter).slice(0, compact ? 1 : 2);
  const stockSlots = Math.max(1, maxStocks ?? Math.max(3, fighter.stocks));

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

  const cardBg = highContrast ? 'bg-[#05080f]/96' : 'bg-[#0d141f]/90';
  const cardBorder = isStaggered
    ? 'border-yellow-300'
    : furyReady
      ? 'border-amber-400'
      : isDanger && !fighter.eliminated
        ? 'border-rose-500/85'
        : highContrast
          ? 'border-white/55'
          : 'border-white/15';

  return (
    <div
      className={`flex items-center ${compact ? 'gap-2 px-2.5 py-1.5 w-[172px] md:w-[236px] max-w-full min-w-0' : 'gap-3 px-3 py-2.5 w-[300px] max-w-full'} ${cardBg} border ${
        highContrast ? 'border-2' : ''
      } rounded-lg ${cardBorder} ${fighter.eliminated ? 'opacity-55' : ''} ${
        align === 'right' ? 'flex-row-reverse text-right' : 'flex-row text-left'
      }`}
    >
      <div
        className={`relative shrink-0 rounded-md overflow-hidden bg-slate-900 border transition-transform duration-75 ${
          compact ? 'w-11 h-11' : 'w-14 h-14'
        } ${fighter.hitFlashActive ? 'scale-105 -rotate-3' : isStaggered ? 'rotate-2' : ''}`}
        style={{
          borderColor: fighter.hitFlashActive
            ? '#ef4444'
            : isStaggered
              ? '#fde047'
              : isDanger
                ? '#f43f5e'
                : `${fighter.species.primaryColor}aa`,
        }}
      >
        <img
          src={fighter.species.portraitSrc}
          alt={fighter.species.monsterName}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover transition-[filter] duration-75 ${portraitFilter}`}
        />
        {fighter.hitFlashActive && (
          <div className="absolute inset-0 bg-red-500/35 pointer-events-none" />
        )}
        {fighter.activeStatus === 'freeze' && (
          <div className="absolute inset-0 bg-cyan-300/25 pointer-events-none" />
        )}
        {fighter.activeStatus === 'ink' && (
          <div className="absolute inset-0 bg-purple-950/55 pointer-events-none" />
        )}
        {fighter.eliminated && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/55 text-[10px] font-black text-rose-400">
            KO
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div
          className={`flex items-center gap-1.5 text-xs text-slate-300 ${
            align === 'right' ? 'justify-end' : 'justify-start'
          }`}
        >
          <span className="font-semibold text-white whitespace-nowrap">{sideLabel}</span>
          {teamLabel && (
            <span
              className={`px-1 py-0.2 rounded text-[9px] font-bold whitespace-nowrap ${
                teamLabel === 'AZUL' ? 'bg-sky-500 text-slate-950' : 'bg-rose-500 text-white'
              }`}
            >
              {teamLabel}
            </span>
          )}
          {fighter.isBoss && (
            <span className="px-1.5 py-0.5 rounded bg-rose-600 text-[10px] font-bold tracking-wider text-white whitespace-nowrap">
              JEFE
            </span>
          )}
          {!compact && <span aria-hidden="true">·</span>}
          <span className="truncate">{fighter.species.monsterName}</span>
          {!compact && inputLabel && (
            <span className="hidden sm:inline text-[11px] text-slate-400 truncate max-w-[92px]">{inputLabel}</span>
          )}
          <span
            className={`flex items-center ${compact ? 'gap-0.5' : 'gap-1'} shrink-0 ${align === 'right' ? 'order-first mr-auto' : 'ml-auto'}`}
            role="img"
            aria-label={`${fighter.stocks} vidas`}
          >
            {Array.from({ length: stockSlots }).map((_, idx) => (
              <span
                key={idx}
                className={`${compact ? 'w-2 h-2' : 'w-2.5 h-2.5'} rounded-sm border border-white/30`}
                style={{
                  backgroundColor: idx < fighter.stocks ? fighter.species.primaryColor : 'rgba(255,255,255,0.08)',
                }}
              />
            ))}
          </span>
        </div>

        <div className={`flex items-center gap-2.5 mt-0.5 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
          <span
            className={`font-display ${compact ? 'text-2xl' : 'text-4xl'} leading-none font-bold font-mono-tabular ${getDamageColor(
              fighter.damagePercent,
              highContrast
            )}`}
          >
            {Math.round(fighter.damagePercent)}%
          </span>
          <div className="min-w-0 flex flex-col text-[11px] leading-tight font-bold font-mono-tabular">
            {notes.map((note) => (
              <span key={note.text} className={`truncate ${note.colorClass}`}>
                {note.text}
              </span>
            ))}
          </div>
        </div>

        {/* Fury: a plain bar until it is ready to use */}
        <div
          className={`flex items-center gap-2 mt-1 h-3 ${align === 'right' ? 'flex-row-reverse' : ''}`}
          role="img"
          aria-label={`Furia ${furyPct} por ciento`}
        >
          <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${furyPct}%`,
                backgroundColor: furyReady ? '#fbbf24' : fighter.species.primaryColor,
              }}
            />
          </div>
          {furyReady && (
            <span className="text-[11px] leading-none font-bold whitespace-nowrap text-amber-300">
              {compact ? 'LISTA' : 'FURIA LISTA'}
            </span>
          )}
        </div>

        {/* One situational meter; its height is reserved so the card never jumps */}
        <div className={`flex items-center gap-2 h-3 ${align === 'right' ? 'flex-row-reverse' : ''}`}>
          {meter && (
            <>
              <span className="text-[10px] leading-none font-bold whitespace-nowrap" style={{ color: meter.color }}>
                {meter.label}
              </span>
              <div className="flex-1 h-1 bg-slate-800 rounded-sm overflow-hidden">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{ width: `${Math.max(0, Math.min(100, meter.pct))}%`, backgroundColor: meter.color }}
                />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
