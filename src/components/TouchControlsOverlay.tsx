import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronsUp,
  Flame,
  Grab,
  Hammer,
  Megaphone,
  Shield,
  Sword,
  Unlink,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';

type TouchAction =
  | 'attack' | 'heavy' | 'special' | 'grab' | 'vertical' | 'dodge' | 'jump' | 'ultimate' | 'taunt' | 'burst';
type TouchButton = TouchAction | 'guard';

interface TouchControlsOverlayProps {
  ultimateReady: boolean;
  burstReady?: boolean;
  tauntReady?: boolean;
  onMove: (x: number, z: number) => void;
  onGuard: (held: boolean) => void;
  onRun: (held: boolean) => void;
  onJumpHold: (held: boolean) => void;
  onVerticalHold: (held: boolean) => void;
  onAction: (action: TouchAction) => void;
}

const LOOK: Record<TouchButton, { label: string; icon: LucideIcon; color: string }> = {
  attack: { label: 'Combo', icon: Sword, color: 'bg-slate-100/75 border-white text-slate-950' },
  heavy: { label: 'Fuerte', icon: Hammer, color: 'bg-amber-500/75 border-amber-200 text-slate-950' },
  special: { label: 'Especial', icon: Zap, color: 'bg-sky-500/75 border-sky-200 text-slate-950' },
  jump: { label: 'Salto', icon: ChevronsUp, color: 'bg-emerald-500/75 border-emerald-200 text-slate-950' },
  guard: { label: 'Escudo', icon: Shield, color: 'bg-[#0d141f]/70 border-sky-300/70 text-sky-100' },
  dodge: { label: 'Dash', icon: Wind, color: 'bg-[#0d141f]/70 border-sky-300/70 text-sky-100' },
  grab: { label: 'Agarre', icon: Grab, color: 'bg-[#0d141f]/70 border-white/50 text-white' },
  vertical: { label: 'Vertical', icon: ArrowUpDown, color: 'bg-rose-500/75 border-rose-200 text-slate-950' },
  taunt: { label: 'Rugido', icon: Megaphone, color: 'bg-[#0d141f]/70 border-white/40 text-slate-200' },
  ultimate: { label: '¡Furia!', icon: Flame, color: 'bg-amber-400 border-amber-100 text-slate-950' },
  burst: { label: 'Romper', icon: Unlink, color: 'bg-sky-300 border-white text-slate-950' },
};

/** Centre of each button from the bottom right corner (left corner when x is negative) and its diameter, in pixels. */
const LAYOUT: Record<TouchButton, [x: number, y: number, size: number]> = {
  attack: [56, 60, 84], jump: [138, 40, 62], heavy: [126, 110, 62], special: [58, 146, 62], vertical: [46, 208, 58],
  guard: [198, 62, 50], dodge: [184, 126, 50], grab: [118, 178, 50],
  ultimate: [184, 190, 62], burst: [184, 190, 62], taunt: [-32, 196, 44],
};

const STICK_RADIUS = 48;
/** Pushing the thumb well past the ring runs; walking never does it by accident. */
const RUN_DISTANCE = STICK_RADIUS * 1.6;
const STICK_HOME = { x: 84, y: 84 };

export function TouchControlsOverlay({
  ultimateReady,
  burstReady = false,
  tauntReady = true,
  onMove,
  onGuard,
  onRun,
  onJumpHold,
  onVerticalHold,
  onAction,
}: TouchControlsOverlayProps) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  /** Where the ring is while the thumb is down, inside the touch area; null puts it back in its corner. */
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);
  const [thumb, setThumb] = useState({ x: 0, y: 0 });
  const [running, setRunning] = useState(false);

  const release = () => {
    onMove(0, 0);
    onRun(false);
    onGuard(false);
    onJumpHold(false);
    onVerticalHold(false);
  };
  const releaseRef = useRef(release);
  releaseRef.current = release;
  // The pause and the end of the fight remove the buttons without any "finger up".
  useEffect(() => () => releaseRef.current(), []);

  const moveStick = (e: React.PointerEvent<HTMLDivElement>) => {
    const from = stick.current;
    if (!from || from.id !== e.pointerId) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    const dist = Math.hypot(dx, dy);
    const k = Math.min(1, STICK_RADIUS / Math.max(dist, 0.001));
    setThumb({ x: dx * k, y: dy * k });
    onMove((dx * k) / STICK_RADIUS, (dy * k) / STICK_RADIUS);
    const run = dist > RUN_DISTANCE;
    if (run !== running) {
      setRunning(run);
      if (run) onRun(true);
      else onRun(false);
    }
  };

  const startStick = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (stick.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const area = e.currentTarget.getBoundingClientRect();
    stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    setBase({ x: e.clientX - area.left, y: e.clientY - area.top });
  };

  const endStick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    setBase(null);
    setThumb({ x: 0, y: 0 });
    setRunning(false);
    onMove(0, 0);
    onRun(false);
  };

  const press = (e: React.PointerEvent<HTMLButtonElement>, id: TouchButton) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (id === 'guard') return onGuard(true);
    if (id === 'jump') onJumpHold(true);
    if (id === 'vertical') onVerticalHold(true);
    onAction(id);
  };

  const lift = (id: TouchButton) => {
    if (id === 'guard') onGuard(false);
    if (id === 'jump') onJumpHold(false);
    if (id === 'vertical') onVerticalHold(false);
  };

  const ring = base ? { left: base.x, top: base.y } : { left: STICK_HOME.x, bottom: STICK_HOME.y - STICK_RADIUS };

  return (
    <div className="pointer-events-none absolute inset-0 z-20 select-none touch-none" aria-label="Controles táctiles">
      {/* The stick appears under the thumb, anywhere in this area */}
      <div
        onPointerDown={startStick}
        onPointerMove={moveStick}
        onPointerUp={endStick}
        onPointerCancel={endStick}
        className="pointer-events-auto absolute left-0 bottom-0 w-[38%] h-[58%] touch-none"
        role="application"
        aria-label="Palanca de movimiento: empuja más lejos para correr"
      >
        <div
          className={`absolute flex items-center justify-center rounded-full border-2 pointer-events-none ${
            running ? 'bg-amber-400/25 border-amber-300' : 'bg-[#0d141f]/45 border-white/35'
          }`}
          style={{
            ...ring,
            width: STICK_RADIUS * 2,
            height: STICK_RADIUS * 2,
            marginLeft: -STICK_RADIUS,
            marginTop: base ? -STICK_RADIUS : undefined,
          }}
        >
          <div
            className="w-12 h-12 rounded-full bg-amber-500/90 border border-amber-200"
            style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)` }}
          />
          {running && (
            <span className="absolute -top-5 text-[11px] font-bold text-amber-300 drop-shadow-[0_1px_2px_#000]">CORRER</span>
          )}
        </div>
      </div>

      {(Object.keys(LAYOUT) as TouchButton[]).map((id) => {
        if (id === 'burst' && !burstReady) return null;
        if (id === 'ultimate' && (!ultimateReady || burstReady)) return null;
        const [x, y, size] = LAYOUT[id];
        const { label, icon: Icon, color } = LOOK[id];
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            disabled={id === 'taunt' && !tauntReady}
            onPointerDown={(e) => press(e, id)}
            onPointerUp={() => lift(id)}
            onPointerCancel={() => lift(id)}
            onLostPointerCapture={() => lift(id)}
            className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 touch-none active:brightness-150 active:scale-95 disabled:opacity-40 ${color}`}
            style={{ [x < 0 ? 'left' : 'right']: Math.abs(x) - size / 2, bottom: y - size / 2, width: size, height: size }}
          >
            <Icon style={{ width: size * 0.36, height: size * 0.36 }} />
            <span className={`font-bold leading-none mt-0.5 ${size >= 60 ? 'text-[11px]' : 'text-[9px]'}`}>{label}</span>
          </button>
        );
      })}
    </div>
  );
}
