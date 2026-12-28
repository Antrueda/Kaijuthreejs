import { Zap } from 'lucide-react';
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

function getStateLabel(state: CombatState): string | null {
  switch (state) {
    case CombatState.PARRYING:
      return 'Parada';
    case CombatState.SHIELDING:
      return 'Escudo';
    case CombatState.SHIELD_BROKEN:
      return 'Escudo Roto';
    case CombatState.DODGING:
      return 'Esquiva';
    case CombatState.HITSTUN:
      return 'Aturdido';
    case CombatState.STAGGERED:
      return '¡REMÁTALO!';
    case CombatState.LAUNCHED:
      return 'Lanzado';
    case CombatState.GRABBED:
      return 'Agarrado';
    case CombatState.KNOCKED_DOWN:
      return 'Derribado';
    case CombatState.GETTING_UP:
      return 'Levantándose';
    case CombatState.HANGING_ON_LEDGE:
      return 'En el Borde';
    default:
      return null;
  }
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
  const stateLabel = getStateLabel(fighter.combatState);
  const statusMeta = fighter.activeStatus ? getStatusMeta(fighter.activeStatus) : null;
  const shieldPct = Math.max(0, Math.min(100, (fighter.shieldHealth / fighter.maxShieldHealth) * 100));
  const dashEnergyMax = Math.max(1, fighter.maxDashEnergy || 100);
  const dashEnergyPct = Math.max(0, Math.min(100, ((fighter.dashEnergy ?? 100) / dashEnergyMax) * 100));
  const dashReady = (fighter.dashEnergy ?? 100) >= 35;
  const furyPct = Math.max(0, Math.min(100, fighter.furyMeter));
  const staggerPct = Math.max(0, Math.min(100, fighter.staggerMeter));
  const furyReady = furyPct >= 100;
  const isDanger = fighter.damagePercent >= 120 || fighter.stocks === 1;
  const isStaggered = fighter.combatState === CombatState.STAGGERED;
  const grappleEscapePct = Math.max(0, Math.min(100, fighter.grappleEscapePercent));
  const grappleGripPct = Math.max(0, Math.min(100, fighter.grappleGripPercent));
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
      className={`flex items-center ${compact ? 'gap-2 px-2.5 py-1.5 min-w-[168px] sm:min-w-[196px]' : 'gap-3 px-3 py-2.5 min-w-[244px] sm:min-w-[292px]'} ${cardBg} border ${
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
            <>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden sm:inline text-[10px] text-slate-400 truncate max-w-[92px]">
                {inputLabel}
              </span>
            </>
          )}
        </div>

        <div
          className={`flex items-baseline gap-2 mt-0.5 ${
            align === 'right' ? 'justify-end flex-row-reverse' : 'justify-start'
          }`}
        >
          <span
            className={`font-display ${compact ? 'text-2xl' : 'text-3xl'} leading-none font-bold font-mono-tabular ${getDamageColor(
              fighter.damagePercent,
              highContrast
            )}`}
          >
            {Math.round(fighter.damagePercent)}%
          </span>
          {fighter.comboCount >= 2 ? (
            <span
              className={`text-[11px] font-bold font-mono-tabular whitespace-nowrap ${
                fighter.airComboCount >= 2 ? 'text-sky-300' : 'text-amber-300'
              }`}
            >
              {fighter.airComboCount >= 2 ? 'AÉREO ' : ''}
              {fighter.comboCount}× {compact ? '' : `(${fighter.comboDamage}%)`}
            </span>
          ) : stateLabel ? (
            <span
              className={`text-[11px] font-bold whitespace-nowrap ${
                isStaggered ? 'text-yellow-300' : 'text-sky-300'
              }`}
            >
              {stateLabel}
            </span>
          ) : null}
          {!compact && fighter.advantageLabel && (
            <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black tracking-wide whitespace-nowrap">
              {fighter.advantageLabel}
            </span>
          )}
        </div>

        {/* Shield Bar + Stocks */}
        <div
          className={`flex items-center gap-2 mt-1 ${
            align === 'right' ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${shieldPct}%`,
                backgroundColor: fighter.combatState === CombatState.SHIELD_BROKEN ? '#ef4444' : '#38bdf8',
              }}
            />
          </div>
          <div className="flex items-center gap-1 shrink-0" aria-label={`${fighter.stocks} vidas`}>
            {Array.from({ length: stockSlots }).map((_, idx) => (
              <span
                key={idx}
                className="w-2.5 h-2.5 rounded-sm border border-white/30"
                style={{
                  backgroundColor: idx < fighter.stocks ? fighter.species.primaryColor : 'rgba(255,255,255,0.08)',
                }}
              />
            ))}
          </div>
        </div>

        {/* Fury Meter Bar */}
        <div
          className={`flex items-center gap-2 mt-1 ${
            align === 'right' ? 'flex-row-reverse' : 'flex-row'
          }`}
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
          {!compact && (
            <span
              className={`text-[10px] font-mono-tabular font-bold whitespace-nowrap shrink-0 ${
                furyReady ? 'text-amber-300' : 'text-slate-400'
              }`}
            >
              {furyReady ? 'FURIA LISTA' : `Furia ${furyPct}%`}
            </span>
          )}
        </div>

        {/* Dash / Dodge Energy Bar */}
        <div
          className={`flex items-center gap-2 mt-1 ${
            align === 'right' ? 'flex-row-reverse' : 'flex-row'
          }`}
          aria-label={`Energía de dash ${Math.round(dashEnergyPct)} por ciento`}
        >
          <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${dashEnergyPct}%`,
                backgroundColor: dashReady ? '#38bdf8' : '#64748b',
              }}
            />
          </div>
          {!compact && (
            <span
              className={`flex items-center gap-1 text-[10px] font-mono-tabular font-semibold whitespace-nowrap shrink-0 ${
                dashReady ? 'text-sky-300' : 'text-slate-500'
              }`}
            >
              <Zap className="w-2.5 h-2.5" aria-hidden="true" />
              {dashReady ? `Dash ${Math.round(dashEnergyPct)}%` : 'Recarg.'}
            </span>
          )}
        </div>

        {/* Stagger Bar */}
        {!compact && (
          <div
            className={`flex items-center gap-2 mt-1 ${
              align === 'right' ? 'flex-row-reverse' : 'flex-row'
            }`}
          >
            <div className="flex-1 h-1 bg-slate-800 rounded-sm overflow-hidden">
              <div
                className="h-full transition-[width] duration-100"
                style={{
                  width: `${isStaggered ? 100 : staggerPct}%`,
                  backgroundColor: isStaggered ? '#fde047' : '#f59e0b',
                }}
              />
            </div>
            <span
              className={`text-[9px] font-mono-tabular font-semibold whitespace-nowrap shrink-0 ${
                isStaggered ? 'text-yellow-300 font-bold' : 'text-slate-400'
              }`}
            >
              {isStaggered ? '¡REMATE!' : `Aturd. ${staggerPct}%`}
            </span>
          </div>
        )}

        {!compact && fighter.isGrappled && (
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[9px] font-bold text-emerald-300 whitespace-nowrap">ESCAPE</span>
            <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
              <div className="h-full bg-emerald-400 transition-[width] duration-75" style={{ width: `${grappleEscapePct}%` }} />
            </div>
            <span className="text-[9px] text-emerald-200 font-mono-tabular">{Math.round(grappleEscapePct)}%</span>
          </div>
        )}
        {!compact && fighter.isGrabbing && (
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[9px] font-bold text-amber-300 whitespace-nowrap">SUJECIÓN</span>
            <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
              <div className="h-full bg-amber-400 transition-[width] duration-75" style={{ width: `${grappleGripPct}%` }} />
            </div>
            <span className="text-[9px] text-amber-200 font-mono-tabular">{Math.round(grappleGripPct)}%</span>
          </div>
        )}
        {!compact && (fighter.activeRagdollMode === 'off_balance' || fighter.activeRagdollMode === 'falling') && (
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[9px] font-bold text-orange-300 whitespace-nowrap">EQUILIBRIO</span>
            <div className="flex-1 h-1.5 bg-slate-800 rounded-sm overflow-hidden">
              <div className="h-full bg-orange-400 transition-[width] duration-75" style={{ width: `${fighter.activeBalance}%` }} />
            </div>
            <span className="text-[9px] text-orange-200 font-mono-tabular">{fighter.activeBalance}%</span>
          </div>
        )}
        {!compact && (
          <div
            className={`flex items-center gap-2 mt-1 text-[10px] font-mono-tabular text-slate-400 flex-wrap ${
              align === 'right' ? 'justify-end' : 'justify-start'
            }`}
          >
            <span className={fighter.jumpsRemaining > 0 ? 'text-slate-200' : 'text-slate-600'}>
              Saltos {fighter.jumpsRemaining}/2
            </span>
            <span aria-hidden="true">·</span>
            <span className={fighter.recoveryAvailable ? 'text-emerald-400' : 'text-slate-600'}>
              {fighter.recoveryAvailable ? 'Recup. Lista' : 'Recup. Usada'}
            </span>
            {fighter.carryingRubble && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 font-semibold whitespace-nowrap">Roca lista</span>
              </>
            )}
            {!fighter.carryingRubble && fighter.nearRubble && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-200 whitespace-nowrap">F: Escombro</span>
              </>
            )}
            {fighter.shieldBuffRemaining > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-sky-300 font-semibold whitespace-nowrap">
                  Escudo+ {fighter.shieldBuffRemaining.toFixed(1)}s
                </span>
              </>
            )}
            {fighter.reflectShieldRemaining > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-cyan-300 font-semibold whitespace-nowrap">
                  Reflejo {fighter.reflectShieldRemaining.toFixed(1)}s
                </span>
              </>
            )}
            {fighter.overdrive > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold whitespace-nowrap text-cyan-300">Sobremarcha ×{fighter.overdrive}</span>
              </>
            )}
            {(fighter.rooted || fighter.snareRemaining > 0) && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold whitespace-nowrap text-green-300">
                  {fighter.snareRemaining > 0 ? `Enredado ${fighter.snareRemaining.toFixed(1)}s` : 'Arraigado'}
                </span>
              </>
            )}
            {(fighter.heat > 0 || fighter.heatState !== 'warming') && (
              <>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold whitespace-nowrap ${fighter.heatState === 'cooling' ? 'text-slate-300' : fighter.heatState === 'molten' ? 'text-yellow-300' : 'text-orange-400'}`}>
                  {fighter.heatState === 'cooling' ? 'Enfriándose' : fighter.heatState === 'molten' ? '¡Al rojo vivo!' : `Calor ${Math.round(fighter.heat)}%`}
                </span>
              </>
            )}
            {fighter.frostLayers > 0 && fighter.activeStatus !== 'freeze' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold whitespace-nowrap text-cyan-200">Escarcha {fighter.frostLayers}/3</span>
              </>
            )}
            {statusMeta && (
              <>
                <span aria-hidden="true">·</span>
                <span className={`font-semibold whitespace-nowrap ${statusMeta.colorClass}`}>
                  {statusMeta.label} {fighter.statusRemaining.toFixed(1)}s
                </span>
              </>
            )}
            {fighter.isGrabbing && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-300 font-semibold whitespace-nowrap">
                  Lanzar {fighter.grabHoldRemaining.toFixed(1)}s
                </span>
              </>
            )}
            {fighter.combatState === CombatState.HANGING_ON_LEDGE && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-sky-300 font-semibold whitespace-nowrap">
                  Borde {fighter.ledgeHangRemaining.toFixed(1)}s
                </span>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
