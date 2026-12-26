/**
 * Camera framing helpers for the 3D arena.
 * Pure math only: no Three.js dependency, safe to unit-test independently.
 */
export interface CameraFighterPoint {
  x: number;
  y: number;
  z: number;
}

export interface DynamicCameraFrame {
  x: number;
  y: number;
  z: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  separation: number;
}

/** Frames every living fighter and clamps the focus to the arena's blast bounds. */
export function calculateDynamicCameraFrame(
  fighters: readonly CameraFighterPoint[],
  bounds = 42,
): DynamicCameraFrame {
  if (fighters.length === 0) {
    return { x: 0, y: 14, z: 34, lookX: 0, lookY: 2, lookZ: 0, separation: 0 };
  }

  let sx = 0, sy = 0, sz = 0;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const f of fighters) {
    sx += f.x; sy += f.y; sz += f.z;
    minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x);
    minZ = Math.min(minZ, f.z); maxZ = Math.max(maxZ, f.z);
  }

  const count = fighters.length;
  const midX = clamp((sx / count) * 0.78, -bounds, bounds);
  const midY = Math.max(1.8, (sy / count) * 0.8 + 1.6);
  const midZ = clamp((sz / count) * 0.65, -bounds, bounds);
  const separation = Math.max(maxX - minX, maxZ - minZ);
  const zoomZ = clamp(22 + separation * 0.58, 22.5, 49);
  const zoomY = clamp(12 + separation * 0.3, 12.5, 26);

  return {
    x: clamp(midX * 0.92, -bounds, bounds),
    y: midY + zoomY,
    z: clamp((sz / count) * 0.58 + zoomZ, -bounds - 12, bounds + 12),
    lookX: midX,
    lookY: midY,
    lookZ: midZ,
    separation,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}
