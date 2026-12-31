import type { ArenaPlatformSpec } from './types';

/** A platform during a match. `y` is the walkable top; d* is how far it moved this frame. */
export interface PlatformState {
  spec: ArenaPlatformSpec;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}

interface Point {
  x: number;
  y: number;
  z: number;
}

/** Same step height that lets a fighter walk up onto a roof edge. */
export const STEP_UP = 1.15;
const FOOT_RADIUS = 0.55;
const BODY_RADIUS = 0.95;

function placeAt(p: PlatformState, time: number, trainsRun: boolean): void {
  const { x, z, top, move, pass } = p.spec;
  p.x = x;
  p.y = top;
  p.z = z;
  if (pass && trainsRun) {
    // Hidden at the start of each period, so the first train gives time to look around.
    const into = (time % pass.period) - (pass.period - pass.seconds);
    p.z = pass.reach * (Math.max(0, into / pass.seconds) * 2 - 1);
  }
  if (!move) return;
  const angle = (time / move.period + (move.phase ?? 0)) * Math.PI * 2;
  p.x += (move.x ?? 0) * (move.orbit ? Math.cos(angle) : Math.sin(angle));
  p.y += (move.y ?? 0) * Math.sin(angle);
  p.z += (move.z ?? 0) * Math.sin(angle);
}

export function canMove(p: PlatformState): boolean {
  return Boolean(p.spec.move || p.spec.pass);
}

export function createPlatforms(specs: readonly ArenaPlatformSpec[]): PlatformState[] {
  return specs.map((spec) => {
    const p: PlatformState = { spec, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
    placeAt(p, 0, false);
    return p;
  });
}

export function stepPlatforms(platforms: readonly PlatformState[], time: number, trainsRun = true): void {
  for (const p of platforms) {
    if (!canMove(p)) continue;
    const { x, y, z } = p;
    placeAt(p, time, trainsRun);
    p.dx = p.x - x;
    p.dy = p.y - y;
    p.dz = p.z - z;
    // Going back into the first tunnel, or being parked, is not a ride.
    if (p.spec.pass && Math.abs(p.dz) > 5) p.dz = 0;
  }
}

/** Seconds until the front of a running train reaches `z`; negative once it has, null when no train is coming. */
export function trainArrival(p: PlatformState, z: number): number | null {
  const { pass, depth } = p.spec;
  if (!pass || p.dz <= 0) return null;
  return (z - p.z - depth / 2) / ((pass.reach * 2) / pass.seconds);
}

/** Trains run on a viaduct: what is under their floor is free. */
function passesUnder(p: PlatformState, y: number): boolean {
  return p.spec.pass !== undefined && y < p.y - (p.spec.drop ?? 0) - 0.3;
}

function covers(p: PlatformState, x: number, z: number, margin: number): boolean {
  return Math.abs(x - p.x) < p.spec.width / 2 + margin && Math.abs(z - p.z) < p.spec.depth / 2 + margin;
}

/** Highest platform a fighter with feet at `pos` can stand on. */
export function findPlatformSupport(platforms: readonly PlatformState[], pos: Point): PlatformState | null {
  let best: PlatformState | null = null;
  for (const p of platforms) {
    if (pos.y >= p.y - STEP_UP && covers(p, pos.x, pos.z, FOOT_RADIUS) && (!best || p.y > best.y)) best = p;
  }
  return best;
}

/** Side of a solid platform the body is pushing into, with the way out; null when free. */
export function findPlatformWall(
  platforms: readonly PlatformState[],
  pos: Point
): { platform: PlatformState; nx: number; nz: number; x: number; z: number } | null {
  for (const p of platforms) {
    if (p.spec.thin || passesUnder(p, pos.y) || pos.y >= p.y - STEP_UP || !covers(p, pos.x, pos.z, BODY_RADIUS)) continue;
    const reachX = p.spec.width / 2 + BODY_RADIUS;
    const reachZ = p.spec.depth / 2 + BODY_RADIUS;
    const nx = Math.sign(pos.x - p.x) || 1;
    const nz = Math.sign(pos.z - p.z) || 1;
    return reachX - Math.abs(pos.x - p.x) < reachZ - Math.abs(pos.z - p.z)
      ? { platform: p, nx, nz: 0, x: p.x + nx * reachX, z: pos.z }
      : { platform: p, nx: 0, nz, x: pos.x, z: p.z + nz * reachZ };
  }
  return null;
}

/** Platform that a point moving down or sideways has just entered (projectiles, ragdolls). */
export function findPlatformHit(platforms: readonly PlatformState[], pos: Point, previousY: number): PlatformState | null {
  let best: PlatformState | null = null;
  for (const p of platforms) {
    if (pos.y >= p.y || (p.spec.thin && previousY < p.y) || passesUnder(p, pos.y) || !covers(p, pos.x, pos.z, 0)) continue;
    if (!best || p.y > best.y) best = p;
  }
  return best;
}
