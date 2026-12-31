import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronsUp,
  Flame,
  Grab,
  Megaphone,
  Shield,
  Sword,
  Unlink,
  Wind,
  Zap,
  type LucideIcon,
} from 'lucide-react';

type TouchAction = 'special' | 'grab' | 'dodge' | 'jump' | 'ultimate' | 'taunt' | 'burst';
type TouchButton = TouchAction | 'guard' | 'attack';

interface TouchControlsOverlayProps {
  ultimateReady: boolean;
  /** Two beams are pushing each other: the fury button grows and every tap counts. */
  clashing?: boolean;
  burstReady?: boolean;
  tauntReady?: boolean;
  onMove: (x: number, z: number) => void;
  onGuard: (held: boolean) => void;
  onRun: (held: boolean) => void;
  onJumpHold: (held: boolean) => void;
  onUltimateHold: (held: boolean) => void;
  /** The single attack button: once when pressed, then again and again while it is held. */
  onAttack: (repeat: boolean) => void;
  onAttackEnd: () => void;
  onAction: (action: TouchAction) => void;
}

const LOOK: Record<TouchButton, { label: string; icon: LucideIcon; color: string }> = {
  attack: { label: 'Ataque', icon: Sword, color: 'bg-slate-100/75 border-white text-slate-950' },
  special: { label: 'Especial', icon: Zap, color: 'bg-sky-500/75 border-sky-200 text-slate-950' },
  jump: { label: 'Salto', icon: ChevronsUp, color: 'bg-emerald-500/75 border-emerald-200 text-slate-950' },
  guard: { label: 'Escudo', icon: Shield, color: 'bg-[#0d141f]/70 border-sky-300/70 text-sky-100' },
  dodge: { label: 'Dash', icon: Wind, color: 'bg-[#0d141f]/70 border-sky-300/70 text-sky-100' },
  grab: { label: 'Agarre', icon: Grab, color: 'bg-[#0d141f]/70 border-white/50 text-white' },
  taunt: { label: 'Rugido', icon: Megaphone, color: 'bg-[#0d141f]/70 border-white/40 text-slate-200' },
  ultimate: { label: '¡Furia!', icon: Flame, color: 'bg-amber-400 border-amber-100 text-slate-950' },
  burst: { label: 'Romper', icon: Unlink, color: 'bg-sky-300 border-white text-slate-950' },
};

/** Centre of each button from the bottom right corner (left corner when x is negative) and its diameter, in pixels. */
const LAYOUT: Record<TouchButton, [x: number, y: number, size: number]> = {
  attack: [62, 66, 96], jump: [152, 42, 66], special: [142, 118, 66],
  dodge: [70, 160, 56], grab: [134, 188, 52], guard: [214, 74, 54],
  ultimate: [208, 142, 62], burst: [208, 142, 62], taunt: [-32, 196, 44],
};

const CLASH_BUTTON: [number, number, number] = [228, 160, 104];

const STICK_RADIUS = 48;
/** Pushing the thumb well past the ring runs; walking never does it by accident. */
const RUN_DISTANCE = STICK_RADIUS * 1.6;
/** Milliseconds between presses while the attack button is held; the fight itself decides when each blow lands. */
const ATTACK_REPEAT = 130;
const STICK_HOME = { x: 84, y: 84 };

export function TouchControlsOverlay({
  ultimateReady,
  clashing = false,
  burstReady = false,
  tauntReady = true,
  onMove,
  onGuard,
  onRun,
  onJumpHold,
  onUltimateHold,
  onAttack,
  onAttackEnd,
  onAction,
}: TouchControlsOverlayProps) {
  const stick = useRef<{ id: number; x: number; y: number } | null>(null);
  /** Where the ring is while the thumb is down, inside the touch area; null puts it back in its corner. */
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);
  const [thumb, setThumb] = useState({ x: 0, y: 0 });
  const attackRepeat = useRef(0);
  const [running, setRunning] = useState(false);

  const stopAttack = () => {
    window.clearInterval(attackRepeat.current);
    onAttackEnd();
  };

  const release = () => {
    onMove(0, 0);
    onRun(false);
    onGuard(false);
    onJumpHold(false);
    onUltimateHold(false);
    stopAttack();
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
    if (id === 'ultimate') onUltimateHold(true);
    if (id === 'attack') {
      window.clearInterval(attackRepeat.current);
      attackRepeat.current = window.setInterval(() => onAttack(true), ATTACK_REPEAT);
      return onAttack(false);
    }
    onAction(id);
  };

  const lift = (id: TouchButton) => {
    if (id === 'guard') onGuard(false);
    if (id === 'jump') onJumpHold(false);
    if (id === 'ultimate') onUltimateHold(false);
    if (id === 'attack') stopAttack();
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
        if (id === 'ultimate' && !clashing && (!ultimateReady || burstReady)) return null;
        const [x, y, size] = id === 'ultimate' && clashing ? CLASH_BUTTON : LAYOUT[id];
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
