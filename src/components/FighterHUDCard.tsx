import { CombatState, FighterSnapshot } from '../game/types';

interface FighterHUDCardProps {
  fighter: FighterSnapshot;
  sideLabel: string;
  align: 'left' | 'right';
}

function getDamageColor(pct: number): string {
  if (pct >= 130) return 'text-red-400';
  if (pct >= 80) return 'text-orange-400';
  if (pct >= 40) return 'text-amber-300';
  return 'text-slate-100';
}

function getStateLabel(state: CombatState): string | null {
  switch (state) {
    case CombatState.PARRYING:
      return 'Parry';
    case CombatState.SHIELDING:
      return 'Shield';
    case CombatState.SHIELD_BROKEN:
      return 'Shield Broken';
    case CombatState.DODGING:
      return 'Dodge';
    case CombatState.HITSTUN:
      return 'Hitstun';
    case CombatState.LAUNCHED:
      return 'Launched';
    case CombatState.GRABBED:
      return 'Grabbed';
    default:
      return null;
  }
}

export function FighterHUDCard({ fighter, sideLabel, align }: FighterHUDCardProps) {
  const stateLabel = getStateLabel(fighter.combatState);
  const shieldPct = Math.max(0, Math.min(100, (fighter.shieldHealth / fighter.maxShieldHealth) * 100));

  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 bg-[#0d141f]/90 border border-white/15 rounded-lg min-w-[235px] sm:min-w-[268px] ${
        align === 'right' ? 'flex-row-reverse text-right' : 'flex-row text-left'
      }`}
    >
      <div
        className="relative w-14 h-14 shrink-0 rounded-md overflow-hidden bg-slate-900 border"
        style={{ borderColor: `${fighter.species.primaryColor}88` }}
      >
        <img
          src={fighter.species.portraitSrc}
          alt={fighter.species.monsterName}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      <div className="flex-1 min-w-0">
        <div
          className={`flex items-center gap-2 text-xs text-slate-400 ${
            align === 'right' ? 'justify-end' : 'justify-start'
          }`}
        >
          <span className="font-semibold text-slate-200 whitespace-nowrap">{sideLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="truncate">{fighter.species.monsterName}</span>
        </div>

        <div
          className={`flex items-baseline gap-2 mt-0.5 ${
            align === 'right' ? 'justify-end flex-row-reverse' : 'justify-start'
          }`}
        >
          <span
            className={`font-display text-3xl leading-none font-bold font-mono-tabular ${getDamageColor(
              fighter.damagePercent
            )}`}
          >
            {Math.round(fighter.damagePercent)}%
          </span>
          {stateLabel && (
            <span className="text-xs font-medium text-amber-300 whitespace-nowrap">
              {stateLabel}
            </span>
          )}
        </div>

        {/* Shield health bar + stocks */}
        <div
          className={`flex items-center gap-2 mt-1.5 ${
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
          <div className="flex items-center gap-1 shrink-0" aria-label={`${fighter.stocks} stocks left`}>
            {[0, 1, 2].map((idx) => (
              <span
                key={idx}
                className="w-2.5 h-2.5 rounded-sm border border-white/25"
                style={{
                  backgroundColor: idx < fighter.stocks ? fighter.species.primaryColor : 'rgba(255,255,255,0.08)',
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
