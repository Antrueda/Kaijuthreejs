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
type SlideDirection = 'up' | 'left';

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
interface Layout {
  buttons: Partial<Record<TouchButton, [x: number, y: number, size: number]>>;
  slides?: Partial<Record<TouchButton, Partial<Record<SlideDirection, TouchAction>>>>;
}

const LAYOUTS: Record<'a' | 'b' | 'c', Layout> = {
  a: {
    buttons: {
      attack: [56, 60, 84], jump: [138, 40, 62], heavy: [126, 110, 62], special: [58, 146, 62],
      guard: [198, 62, 50], dodge: [184, 126, 50], grab: [118, 178, 50], vertical: [46, 208, 58],
      ultimate: [184, 190, 62], burst: [184, 190, 62], taunt: [-32, 196, 44],
    },
  },
  b: {
    buttons: {
      jump: [106, 40, 66], attack: [174, 100, 66], special: [38, 100, 66], heavy: [106, 156, 66],
      guard: [38, 206, 50], dodge: [100, 220, 50], grab: [162, 220, 50], vertical: [182, 32, 58],
      ultimate: [216, 168, 62], burst: [216, 168, 62], taunt: [-32, 196, 44],
    },
  },
  c: {
    buttons: {
      attack: [62, 66, 100], jump: [160, 46, 74], special: [60, 168, 74], guard: [146, 134, 60],
      ultimate: [146, 206, 62], burst: [146, 206, 62], taunt: [-32, 196, 44],
    },
    slides: { attack: { up: 'vertical', left: 'heavy' }, special: { up: 'grab' }, jump: { left: 'dodge' } },
  },
};

const STICK_RADIUS = 48;
/** Pushing the thumb well past the ring runs; walking never does it by accident. */
const RUN_DISTANCE = STICK_RADIUS * 1.6;
const SLIDE_DISTANCE = 26;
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
  const slide = useRef<Partial<Record<TouchButton, { x: number; y: number }>>>({});
  /** Where the ring is while the thumb is down, inside the touch area; null puts it back in its corner. */
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);
  const [thumb, setThumb] = useState({ x: 0, y: 0 });
  const [running, setRunning] = useState(false);
  const layoutId = new URLSearchParams(window.location.search).get('botones');
  const layout = LAYOUTS[layoutId === 'b' || layoutId === 'c' ? layoutId : 'a'];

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

  const fire = (action: TouchAction) => {
    if (action === 'vertical') onVerticalHold(true);
    onAction(action);
  };

  const press = (e: React.PointerEvent<HTMLButtonElement>, id: TouchButton) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    if (id === 'guard') return onGuard(true);
    if (id === 'jump') onJumpHold(true);
    if (layout.slides?.[id]) slide.current[id] = { x: e.clientX, y: e.clientY };
    else fire(id);
  };

  // A slide counts as soon as it is recognised, so its blow can also be held.
  const slideTo = (e: React.PointerEvent<HTMLButtonElement>, id: TouchButton) => {
    const from = slide.current[id];
    if (!from) return;
    const dx = e.clientX - from.x;
    const dy = e.clientY - from.y;
    if (Math.hypot(dx, dy) < SLIDE_DISTANCE) return;
    const direction: SlideDirection | null = Math.abs(dy) >= Math.abs(dx) ? (dy < 0 ? 'up' : null) : dx < 0 ? 'left' : null;
    const action = direction && layout.slides?.[id]?.[direction];
    if (!action) return;
    delete slide.current[id];
    fire(action);
  };

  const lift = (e: React.PointerEvent<HTMLButtonElement>, id: TouchButton) => {
    if (id === 'guard') return onGuard(false);
    if (id === 'jump') onJumpHold(false);
    if (id === 'vertical' || Object.values(layout.slides?.[id] ?? {}).includes('vertical')) onVerticalHold(false);
    if (!slide.current[id]) return;
    delete slide.current[id];
    if (e.type === 'pointerup') onAction(id);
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

      {(Object.keys(layout.buttons) as TouchButton[]).map((id) => {
        if (id === 'burst' && !burstReady) return null;
        if (id === 'ultimate' && (!ultimateReady || burstReady)) return null;
        const [x, y, size] = layout.buttons[id]!;
        const { label, icon: Icon, color } = LOOK[id];
        const slides = layout.slides?.[id];
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            disabled={id === 'taunt' && !tauntReady}
            onPointerDown={(e) => press(e, id)}
            onPointerMove={(e) => slideTo(e, id)}
            onPointerUp={(e) => lift(e, id)}
            onPointerCancel={(e) => lift(e, id)}
            onLostPointerCapture={(e) => lift(e, id)}
            className={`pointer-events-auto absolute flex flex-col items-center justify-center rounded-full border-2 touch-none active:brightness-150 active:scale-95 disabled:opacity-40 ${color}`}
            style={{ [x < 0 ? 'left' : 'right']: Math.abs(x) - size / 2, bottom: y - size / 2, width: size, height: size }}
          >
            <Icon style={{ width: size * 0.36, height: size * 0.36 }} />
            <span className={`font-bold leading-none mt-0.5 ${size >= 60 ? 'text-[11px]' : 'text-[9px]'}`}>{label}</span>
            {slides?.up && (
              <span className="absolute -top-4 text-[10px] font-bold text-white whitespace-nowrap drop-shadow-[0_1px_2px_#000]">
                ↑ {LOOK[slides.up].label}
              </span>
            )}
            {slides?.left && (
              <span className="absolute z-10 right-[88%] top-0 text-[10px] font-bold text-white whitespace-nowrap drop-shadow-[0_1px_2px_#000]">
                ← {LOOK[slides.left].label}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
