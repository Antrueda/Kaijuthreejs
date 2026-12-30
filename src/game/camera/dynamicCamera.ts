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

/** What the player really sees: the window's shape and the strip at the bottom covered by the HUD cards. */
export interface CameraView {
  aspect: number;
  /** Height of the covered strip, as a fraction of the window (0 to 1). */
  hudFraction: number;
  /** The same for the strip at the top, where phones show the cards. */
  hudTopFraction?: number;
}

/** Vertical field of view of the fight, in degrees. */
export const FIGHT_FOV = 48;
const MAX_DISTANCE = 64;
// Room each kaiju needs around its feet position, in metres.
const BODY_HALF_WIDTH = 2.6;
const BODY_HEIGHT = 5.2;

/** Follows the living fighters and keeps every one of them inside the part of the window the HUD leaves free. */
export function calculateDynamicCameraFrame(
  fighters: readonly CameraFighterPoint[],
  bounds: number,
  view: CameraView,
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
  // Closer follow towards the near edge, where the cards are; less towards the back, where tall buildings would fill the view.
  const midZ = clamp((sz / count) * (sz > 0 ? 0.85 : 0.62), -bounds, bounds);
  const separation = Math.max(maxX - minX, maxZ - minZ);
  const back = clamp(22 + separation * 0.58, 22.5, 49);
  const rise = clamp(12 + separation * 0.3, 12.5, 26);

  // Fixed view direction (0, -sin, -cos); only the distance and a slide of the camera are solved for.
  const distance = Math.hypot(back, rise);
  const sin = rise / distance;
  const cos = back / distance;
  const tan = Math.tan((FIGHT_FOV * Math.PI) / 360);
  const top = tan * Math.min(0.84, 0.95 - 2 * clamp(view.hudTopFraction ?? 0, 0, 0.35));
  const bottom = tan * (2 * clamp(view.hudFraction, 0, 0.55) - 0.95);
  const side = tan * view.aspect * 0.92;

  // For a camera at `distance`, the slides that keep every body point in view are those between low and high.
  let lowU = -Infinity, highU = Infinity, lowR = -Infinity, highR = Infinity;
  for (const f of fighters) {
    const x = clamp(f.x, -bounds, bounds) - midX;
    const z = clamp(f.z, -bounds, bounds) - midZ;
    const feet = clamp(f.y, -2, 28) - midY;
    for (const y of [feet, feet + BODY_HEIGHT]) {
      const up = y * cos - z * sin;
      const depth = distance - y * sin - z * cos;
      lowU = Math.max(lowU, up - top * depth);
      highU = Math.min(highU, up - bottom * depth);
      lowR = Math.max(lowR, x + BODY_HALF_WIDTH - side * depth);
      highR = Math.min(highR, x - BODY_HALF_WIDTH + side * depth);
    }
  }

  // Moving back widens both ranges in proportion, so the distance they need is exact.
  const extra = clamp(
    Math.max((lowU - highU) / (top - bottom), (lowR - highR) / (2 * side)),
    0,
    Math.max(0, MAX_DISTANCE - distance),
  );
  const slideU = nearestToZero(lowU - top * extra, highU - bottom * extra);
  const slideR = nearestToZero(lowR - side * extra, highR + side * extra);

  const lookX = midX + slideR;
  const lookY = midY + slideU * cos;
  const lookZ = midZ - slideU * sin;
  return {
    x: lookX,
    y: lookY + (distance + extra) * sin,
    z: lookZ + (distance + extra) * cos,
    lookX,
    lookY,
    lookZ,
    separation,
  };
}

/** The smallest slide inside the range, or its middle when the range is empty. */
function nearestToZero(low: number, high: number): number {
  return low > high ? (low + high) / 2 : clamp(0, low, high);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}
