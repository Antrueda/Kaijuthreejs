import type { GameSnapshot } from '../game/types';

/** The push of two fury beams: who is ahead, by how many presses, and the seconds left. */
export function BeamClashBar({ clash, prompt }: { clash: NonNullable<GameSnapshot['beamClash']>; prompt: string }) {
  const { first, second, front, remaining, mine } = clash;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-16 short:top-14 portrait:top-48 z-20 flex flex-col items-center gap-1.5 px-4">
      <div className="w-full max-w-md">
        <div className="text-center font-display text-xl short:hidden font-black tracking-wider text-yellow-200 [text-shadow:0_2px_8px_#000]">¡CHOQUE DE RAYOS!</div>
        <div className="flex items-end justify-between font-display text-sm font-bold text-white [text-shadow:0_1px_3px_#000]">
          <span>{first.name} {first.presses}</span>
          <span className="text-2xl leading-none text-amber-300">{Math.ceil(remaining)}</span>
          <span>{second.presses} {second.name}</span>
        </div>
        <div className="mt-1 flex h-4 overflow-hidden rounded-full border-2 border-white/80 bg-slate-950">
          <div style={{ width: `${front * 100}%`, backgroundColor: first.color }} />
          <div className="w-1 bg-white" />
          <div className="flex-1" style={{ backgroundColor: second.color }} />
        </div>
      </div>
      {mine && (
        <div className="animate-pulse rounded-lg bg-amber-400 px-4 py-1.5 font-display text-base font-black text-slate-950">{prompt}</div>
      )}
    </div>
  );
}
