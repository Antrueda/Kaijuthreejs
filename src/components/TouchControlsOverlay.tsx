import React, { useRef, useState } from 'react';

interface TouchControlsOverlayProps {
  ultimateReady: boolean;
  burstReady?: boolean;
  tauntReady?: boolean;
  onMove: (x: number, z: number) => void;
  onGuard: (held: boolean) => void;
  onRun: (held: boolean) => void;
  onJumpHold: (held: boolean) => void;
  onVerticalHold: (held: boolean) => void;
  onAction: (
    action: 'attack' | 'heavy' | 'special' | 'grab' | 'vertical' | 'dodge' | 'jump' | 'ultimate' | 'taunt' | 'burst'
  ) => void;
}

const MAX_RADIUS = 40;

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
  const padRef = useRef<HTMLDivElement>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [thumb, setThumb] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [guardActive, setGuardActive] = useState(false);
  const [runActive, setRunActive] = useState(false);

  const updateFromClientPoint = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(MAX_RADIUS, dist);
    const angle = dist > 0.001 ? Math.atan2(dy, dx) : 0;
    const tx = Math.cos(angle) * clamped;
    const ty = Math.sin(angle) * clamped;
    setThumb({ x: tx, y: ty });
    onMove(tx / MAX_RADIUS, ty / MAX_RADIUS);
  };

  const handlePadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClientPoint(e.clientX, e.clientY);
  };

  const handlePadEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setThumb({ x: 0, y: 0 });
    onMove(0, 0);
  };

  const fireAction = (
    e: React.PointerEvent<HTMLButtonElement>,
    action: 'attack' | 'heavy' | 'special' | 'grab' | 'vertical' | 'dodge' | 'jump' | 'ultimate' | 'taunt' | 'burst'
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onAction(action);
  };

  const handleRunDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setRunActive(true);
    onRun(true);
  };

  const handleRunEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setRunActive(false);
    onRun(false);
  };

  const handleGuardDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    setGuardActive(true);
    onGuard(true);
  };

  const handleGuardEnd = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setGuardActive(false);
    onGuard(false);
  };

  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-24 sm:bottom-20 z-20 flex items-end justify-between px-4 sm:px-6 select-none touch-none"
      aria-label="Controles táctiles"
    >
      {/* Left Virtual Joystick */}
      <div className="pointer-events-auto flex flex-col items-center gap-2">
        <div
          ref={padRef}
          onPointerDown={handlePadDown}
          onPointerMove={handlePadMove}
          onPointerUp={handlePadEnd}
          onPointerCancel={handlePadEnd}
          className="relative w-28 h-28 rounded-full bg-[#0d141f]/80 border border-white/20 flex items-center justify-center touch-none cursor-grab active:cursor-grabbing"
          role="application"
          aria-label="Joystick de movimiento"
        >
          <div className="absolute w-14 h-14 rounded-full border border-white/10 pointer-events-none" />
          <div className="absolute inset-x-3 top-1/2 h-px bg-white/10 pointer-events-none" />
          <div className="absolute inset-y-3 left-1/2 w-px bg-white/10 pointer-events-none" />
          <div
            className="w-11 h-11 rounded-full bg-amber-500/90 border border-amber-200/80 shadow-md pointer-events-none"
            style={{ transform: `translate(${thumb.x}px, ${thumb.y}px)` }}
          />
        </div>
        <button
          type="button"
          onPointerDown={handleRunDown}
          onPointerUp={handleRunEnd}
          onPointerCancel={handleRunEnd}
          onLostPointerCapture={handleRunEnd}
          className={`min-w-[112px] min-h-[42px] px-4 rounded-lg border text-xs font-bold tracking-wide touch-none cursor-pointer transition-colors ${
            runActive
              ? 'bg-amber-400 border-amber-100 text-slate-950'
              : 'bg-[#0d141f]/85 border-amber-400/40 text-amber-200 active:bg-amber-400 active:text-slate-950'
          }`}
        >
          {runActive ? 'CORRIENDO' : 'MANTENER: CORRER'}
        </button>
      </div>

      {/* Right Action Cluster (all >= 44px touch targets) */}
      <div className="pointer-events-auto flex flex-col items-end gap-2 touch-none">
        <div className="flex items-center gap-2">
          {burstReady && (
            <button
              type="button"
              onPointerDown={(e) => fireAction(e, 'burst')}
              className="min-h-[44px] px-3.5 rounded-lg bg-sky-400 border border-sky-100 text-xs font-display font-bold tracking-wide text-slate-950 active:bg-sky-200 whitespace-nowrap touch-none cursor-pointer"
            >
              Rompe-Combos (-35%)
            </button>
          )}
          {ultimateReady && (
            <button
              type="button"
              onPointerDown={(e) => fireAction(e, 'ultimate')}
              className="min-h-[44px] px-4 rounded-lg bg-amber-400 border border-amber-100 text-xs font-display font-bold tracking-wide text-slate-950 active:bg-amber-200 whitespace-nowrap touch-none cursor-pointer"
            >
              Definitiva (100%)
            </button>
          )}
        </div>
        {/* Utility row: Taunt, Guard, Dodge, Grab, Vertical */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, 'taunt')}
            disabled={!tauntReady}
            className={`min-w-[54px] min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap touch-none ${
              tauntReady
                ? 'bg-sky-600/85 border-sky-300/60 text-white active:bg-sky-400 active:text-slate-950 cursor-pointer'
                : 'bg-[#0d141f]/55 border-white/10 text-slate-500 cursor-not-allowed'
            }`}
          >
            Rugido
          </button>
          <button
            type="button"
            onPointerDown={handleGuardDown}
            onPointerUp={handleGuardEnd}
            onPointerCancel={handleGuardEnd}
            className={`min-w-[54px] min-h-[44px] px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap transition-colors touch-none cursor-pointer ${
              guardActive
                ? 'bg-sky-500 border-sky-200 text-slate-950'
                : 'bg-[#0d141f]/82 border-sky-400/40 text-sky-200 active:bg-sky-500 active:text-slate-950'
            }`}
          >
            Escudo
          </button>
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, 'dodge')}
            className="min-w-[54px] min-h-[44px] px-2.5 rounded-lg bg-[#0d141f]/82 border border-sky-400/45 text-[11px] font-bold text-sky-200 active:bg-sky-400 active:text-slate-950 whitespace-nowrap touch-none cursor-pointer"
          >
            Dash
          </button>
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, 'grab')}
            className="min-w-[54px] min-h-[44px] px-2.5 rounded-lg bg-[#0d141f]/82 border border-white/20 text-[11px] font-semibold text-slate-100 active:bg-slate-600 whitespace-nowrap touch-none cursor-pointer"
          >
            Agarre
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onVerticalHold(true);
              fireAction(e, 'vertical');
            }}
            onPointerUp={() => onVerticalHold(false)}
            onPointerCancel={() => onVerticalHold(false)}
            onLostPointerCapture={() => onVerticalHold(false)}
            className="min-w-[54px] min-h-[44px] px-2.5 rounded-lg bg-emerald-600/85 border border-emerald-300/60 text-[11px] font-bold text-slate-950 active:bg-emerald-400 whitespace-nowrap touch-none cursor-pointer"
          >
            Arriba / Abajo
          </button>
        </div>

        {/* Primary combat row: Attack, Heavy, Special, Jump */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, 'attack')}
            className="min-w-[60px] min-h-[52px] px-3 rounded-xl bg-[#0d141f]/85 border border-white/25 text-xs font-bold text-white active:bg-slate-600 whitespace-nowrap touch-none cursor-pointer"
          >
            Combo
          </button>
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, 'heavy')}
            className="min-w-[60px] min-h-[52px] px-3 rounded-xl bg-amber-500/90 border border-amber-200/70 text-xs font-bold text-slate-950 active:bg-amber-300 whitespace-nowrap touch-none cursor-pointer"
          >
            Fuerte
          </button>
          <button
            type="button"
            onPointerDown={(e) => fireAction(e, 'special')}
            className="min-w-[60px] min-h-[52px] px-3 rounded-xl bg-sky-500/90 border border-sky-200/70 text-xs font-bold text-slate-950 active:bg-sky-300 whitespace-nowrap touch-none cursor-pointer"
          >
            Especial
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              onJumpHold(true);
              fireAction(e, 'jump');
            }}
            onPointerUp={() => onJumpHold(false)}
            onPointerCancel={() => onJumpHold(false)}
            onLostPointerCapture={() => onJumpHold(false)}
            className="min-w-[58px] min-h-[52px] px-3 rounded-xl bg-slate-800/90 border border-white/25 text-xs font-bold text-slate-100 active:bg-slate-600 whitespace-nowrap touch-none cursor-pointer"
          >
            Salto
          </button>
        </div>
      </div>
    </div>
  );
}
