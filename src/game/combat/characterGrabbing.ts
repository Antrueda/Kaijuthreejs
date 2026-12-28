import * as THREE from 'three';

/** Species tuning for the first phase of character-grab acquisition. */
export interface CharacterGrabProfile {
  /** Maximum horizontal root-to-root acquisition distance, in world units. */
  reach: number;
  /** Minimum forward-facing dot product. 0.25 is a broad, but still frontal, arc. */
  minFacingDot: number;
  /** Reject targets whose root height differs too much from the attacker. */
  maxVerticalDelta: number;
}

export interface CharacterGrabCandidateState {
  id: string;
  position: THREE.Vector3;
  combatState: string;
  eliminated: boolean;
  invulnerable: boolean;
  alreadyGrabbed: boolean;
  holdingAnother: boolean;
}

export interface CharacterGrabCandidateEvaluation {
  distance: number;
  horizontalDistance: number;
  facingDot: number;
  score: number;
}

const PROFILES: Record<string, CharacterGrabProfile> = {
  pyroclast: { reach: 3.55, minFacingDot: 0.16, maxVerticalDelta: 2.8 },
  mecha_kong: { reach: 3.65, minFacingDot: 0.14, maxVerticalDelta: 2.95 },
  bramble_titan: { reach: 3.5, minFacingDot: 0.14, maxVerticalDelta: 2.85 },
  cyber_drake: { reach: 3.35, minFacingDot: 0.2, maxVerticalDelta: 3.0 },
  frost_yeti: { reach: 3.75, minFacingDot: 0.12, maxVerticalDelta: 2.95 },
  abyss_kraken: { reach: 3.55, minFacingDot: 0.12, maxVerticalDelta: 2.9 },
};

const UNGRABBABLE_STATES = new Set([
  'DODGING',
  'GRABBED',
  'LAUNCHED',
  'HANGING_ON_LEDGE',
  'KNOCKED_DOWN',
  'GETTING_UP',
]);

export function getCharacterGrabProfile(speciesId: string): CharacterGrabProfile {
  return { ...(PROFILES[speciesId] ?? PROFILES.pyroclast) };
}

/**
 * Evaluate a possible victim using distance, vertical separation, and the
 * attacker's actual facing. Hostility/team filtering remains owned by engine.ts.
 */
export function evaluateCharacterGrabCandidate(
  attackerPosition: THREE.Vector3,
  attackerYaw: number,
  attackerSpeciesId: string,
  candidate: CharacterGrabCandidateState,
  /** Above 0 the grab pulls from this distance and also catches rivals in mid-flight. */
  magneticReach = 0,
): CharacterGrabCandidateEvaluation | null {
  if (candidate.eliminated || candidate.invulnerable || candidate.alreadyGrabbed || candidate.holdingAnother) return null;
  if (UNGRABBABLE_STATES.has(candidate.combatState) && !(magneticReach > 0 && candidate.combatState === 'LAUNCHED')) return null;

  const profile = getCharacterGrabProfile(attackerSpeciesId);
  const dx = candidate.position.x - attackerPosition.x;
  const dy = candidate.position.y - attackerPosition.y;
  const dz = candidate.position.z - attackerPosition.z;
  const horizontalDistance = Math.hypot(dx, dz);
  const distance = Math.hypot(horizontalDistance, dy);
  if (horizontalDistance > Math.max(profile.reach, magneticReach) || Math.abs(dy) > profile.maxVerticalDelta * (magneticReach > 0 ? 2 : 1)) return null;

  const inverseDistance = horizontalDistance > 1e-5 ? 1 / horizontalDistance : 0;
  const forwardX = Math.sin(attackerYaw);
  const forwardZ = Math.cos(attackerYaw);
  const facingDot = horizontalDistance > 1e-5
    ? (forwardX * dx + forwardZ * dz) * inverseDistance
    : 1;
  if (facingDot < profile.minFacingDot) return null;

  // Prefer a nearby, centered target without allowing a slightly farther target
  // directly in front to be consistently starved by a target at the arc edge.
  const score = horizontalDistance * 1.18 + Math.abs(dy) * 0.42 + (1 - facingDot) * 0.62;
  return { distance, horizontalDistance, facingDot, score };
}
