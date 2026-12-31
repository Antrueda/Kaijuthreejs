import type { ImpactZone } from './impactReaction';

export interface ContactVector3 {
  x: number;
  y: number;
  z: number;
}

export interface ContactScale {
  x: number;
  y: number;
  z: number;
}

export type ImpactAnatomicalPart =
  | 'head'
  | 'torso'
  | 'pelvis'
  | 'leftArm'
  | 'rightArm'
  | 'leftLeg'
  | 'rightLeg'
  | 'tail'
  | 'leftWing'
  | 'rightWing'
  | 'tentacle';

export interface ContactQuaternion {
  x: number;
  y: number;
  z: number;
  w: number;
}

/** A world-space hurt volume sampled from the fighter's animated rig. */
export interface KaijuWorldHurtVolume {
  part: ImpactAnatomicalPart;
  zone: ImpactZone;
  side: -1 | 1;
  /** Stable appendage slot; for Kraken tentacles this is chainIndex * 3 + segmentIndex. */
  partIndex?: number;
  center: ContactVector3;
  radius: ContactScale;
  quaternion: ContactQuaternion;
}

export interface KaijuContactPoint {
  point: ContactVector3;
  normal: ContactVector3;
  zone: ImpactZone;
  part: ImpactAnatomicalPart;
  side: -1 | 1;
  partIndex?: number;
  distance: number;
}

interface HurtVolume {
  zone: ImpactZone;
  part: ImpactAnatomicalPart;
  center: ContactVector3;
  radius: ContactVector3;
}

const BASE_HURT_VOLUMES: HurtVolume[] = [
  { zone: 'head', part: 'head', center: { x: 0, y: 2.72, z: 0.04 }, radius: { x: 0.48, y: 0.46, z: 0.5 } },
  { zone: 'torso', part: 'torso', center: { x: 0, y: 1.48, z: 0 }, radius: { x: 0.76, y: 0.72, z: 0.62 } },
  { zone: 'lower', part: 'pelvis', center: { x: 0, y: 0.68, z: 0 }, radius: { x: 0.59, y: 0.58, z: 0.58 } },
];

const SPECIES_HURT_SCALE: Record<string, ContactScale> = {
  pyroclast: { x: 1.06, y: 1.02, z: 1.05 },
  mecha_kong: { x: 1.12, y: 1.02, z: 1.08 },
  bramble_titan: { x: 1.1, y: 1.06, z: 1.04 },
  cyber_drake: { x: 0.92, y: 1.05, z: 1.02 },
  frost_yeti: { x: 1.14, y: 1.04, z: 1.08 },
  abyss_kraken: { x: 1.08, y: 1.08, z: 1.12 },
};

const DEFAULT_SCALE: ContactScale = { x: 1, y: 1, z: 1 };

interface SurfaceSample {
  offset: ContactVector3;
  normal: ContactVector3;
}

function closestEllipsoidSurface(point: ContactVector3, radius: ContactScale): SurfaceSample {
  const rx = Math.max(1e-4, Math.abs(radius.x));
  const ry = Math.max(1e-4, Math.abs(radius.y));
  const rz = Math.max(1e-4, Math.abs(radius.z));
  const dx = point.x;
  const dy = point.y;
  const dz = point.z;
  const normalizedDistanceSq = Math.pow(dx / rx, 2) + Math.pow(dy / ry, 2) + Math.pow(dz / rz, 2);
  let offset: ContactVector3;

  if (normalizedDistanceSq > 1 + 1e-7) {
    const a2 = rx * rx;
    const b2 = ry * ry;
    const c2 = rz * rz;
    const equation = (lambda: number): number =>
      (a2 * dx * dx) / Math.pow(lambda + a2, 2) +
      (b2 * dy * dy) / Math.pow(lambda + b2, 2) +
      (c2 * dz * dz) / Math.pow(lambda + c2, 2);
    let low = 0;
    let high = Math.max(rx * Math.abs(dx), ry * Math.abs(dy), rz * Math.abs(dz), 1e-3);
    while (equation(high) > 1 && high < 1e8) high *= 2;
    for (let iteration = 0; iteration < 48; iteration++) {
      const mid = (low + high) * 0.5;
      if (equation(mid) > 1) low = mid;
      else high = mid;
    }
    offset = {
      x: (a2 * dx) / (high + a2),
      y: (b2 * dy) / (high + b2),
      z: (c2 * dz) / (high + c2),
    };
  } else {
    const radialScale = normalizedDistanceSq > 1e-8 ? 1 / Math.sqrt(normalizedDistanceSq) : 0;
    if (radialScale > 0) {
      offset = { x: dx * radialScale, y: dy * radialScale, z: dz * radialScale };
    } else {
      const smallestRadius = Math.min(rx, ry, rz);
      offset = smallestRadius === rx ? { x: rx, y: 0, z: 0 }
        : smallestRadius === ry ? { x: 0, y: ry, z: 0 }
          : { x: 0, y: 0, z: rz };
    }
  }

  const gradient = { x: offset.x / (rx * rx), y: offset.y / (ry * ry), z: offset.z / (rz * rz) };
  const length = Math.hypot(gradient.x, gradient.y, gradient.z) || 1;
  return { offset, normal: { x: gradient.x / length, y: gradient.y / length, z: gradient.z / length } };
}

function rotateByQuaternion(vector: ContactVector3, quaternion: ContactQuaternion): ContactVector3 {
  const qx = quaternion.x;
  const qy = quaternion.y;
  const qz = quaternion.z;
  const qw = quaternion.w;
  const tx = 2 * (qy * vector.z - qz * vector.y);
  const ty = 2 * (qz * vector.x - qx * vector.z);
  const tz = 2 * (qx * vector.y - qy * vector.x);
  return {
    x: vector.x + qw * tx + (qy * tz - qz * ty),
    y: vector.y + qw * ty + (qz * tx - qx * tz),
    z: vector.z + qw * tz + (qx * ty - qy * tx),
  };
}


/**
 * Resolves contact against core body volumes and optional animated appendage
 * volumes. Dynamic volumes are sampled from the current rig pose by the engine,
 * so arms, legs, tails, wings and tentacles follow their actual pivots.
 */
export function resolveKaijuContactPoint(
  attackOrigin: ContactVector3,
  targetOrigin: ContactVector3,
  targetYaw: number,
  speciesId: string,
  targetScale: ContactScale = DEFAULT_SCALE,
  dynamicVolumes: readonly KaijuWorldHurtVolume[] = [],
): KaijuContactPoint {
  const cosYaw = Math.cos(targetYaw);
  const sinYaw = Math.sin(targetYaw);
  const safeScale = {
    x: Math.max(0.1, Math.abs(targetScale.x)),
    y: Math.max(0.1, Math.abs(targetScale.y)),
    z: Math.max(0.1, Math.abs(targetScale.z)),
  };
  const speciesScale = SPECIES_HURT_SCALE[speciesId] ?? DEFAULT_SCALE;
  const worldDx = attackOrigin.x - targetOrigin.x;
  const worldDy = attackOrigin.y - targetOrigin.y;
  const worldDz = attackOrigin.z - targetOrigin.z;
  const localAttack = {
    x: (cosYaw * worldDx - sinYaw * worldDz) / safeScale.x,
    y: worldDy / safeScale.y,
    z: (sinYaw * worldDx + cosYaw * worldDz) / safeScale.z,
  };
  const rotateCore = (vector: ContactVector3): ContactVector3 => ({
    x: safeScale.x * (cosYaw * vector.x + sinYaw * vector.z),
    y: safeScale.y * vector.y,
    z: safeScale.z * (-sinYaw * vector.x + cosYaw * vector.z),
  });

  let best: KaijuContactPoint | null = null;
  const hasAnimatedHeadVolume = dynamicVolumes.some((volume) => volume.part === 'head');
  for (const volume of BASE_HURT_VOLUMES) {
    // When the engine supplies the live head pivot, do not retain a second
    // stationary head ellipsoid at the bind pose.
    if (hasAnimatedHeadVolume && volume.part === 'head') continue;
    const center = {
      x: targetOrigin.x + safeScale.x * (cosYaw * volume.center.x + sinYaw * volume.center.z),
      y: targetOrigin.y + safeScale.y * volume.center.y,
      z: targetOrigin.z + safeScale.z * (-sinYaw * volume.center.x + cosYaw * volume.center.z),
    };
    // The core volumes use local coordinates, with their species-specific body proportions.
    const radius = {
      x: volume.radius.x * speciesScale.x,
      y: volume.radius.y * speciesScale.y,
      z: volume.radius.z * speciesScale.z,
    };
    const sample = closestEllipsoidSurface({
      x: localAttack.x - volume.center.x,
      y: localAttack.y - volume.center.y,
      z: localAttack.z - volume.center.z,
    }, radius);
    const localSurface = {
      x: volume.center.x + sample.offset.x,
      y: volume.center.y + sample.offset.y,
      z: volume.center.z + sample.offset.z,
    };
    const worldSurface = rotateCore(localSurface);
    const worldNormal = {
      x: cosYaw * (sample.normal.x / safeScale.x) + sinYaw * (sample.normal.z / safeScale.z),
      y: sample.normal.y / safeScale.y,
      z: -sinYaw * (sample.normal.x / safeScale.x) + cosYaw * (sample.normal.z / safeScale.z),
    };
    const normalLength = Math.hypot(worldNormal.x, worldNormal.y, worldNormal.z) || 1;
    const candidate: KaijuContactPoint = {
      point: {
        x: targetOrigin.x + worldSurface.x,
        y: targetOrigin.y + worldSurface.y,
        z: targetOrigin.z + worldSurface.z,
      },
      normal: { x: worldNormal.x / normalLength, y: worldNormal.y / normalLength, z: worldNormal.z / normalLength },
      zone: volume.zone,
      part: volume.part,
      side: localSurface.x < -0.015 ? -1 : 1,
      distance: 0,
    };
    candidate.distance = Math.hypot(
      attackOrigin.x - candidate.point.x,
      attackOrigin.y - candidate.point.y,
      attackOrigin.z - candidate.point.z,
    );
    // `center` is intentionally computed here as an explicit world-space sanity reference.
    void center;
    if (!best || candidate.distance < best.distance) best = candidate;
  }

  for (const volume of dynamicVolumes) {
    const safeRadius = {
      x: Math.max(1e-4, Math.abs(volume.radius.x)),
      y: Math.max(1e-4, Math.abs(volume.radius.y)),
      z: Math.max(1e-4, Math.abs(volume.radius.z)),
    };
    const inverse = { x: -volume.quaternion.x, y: -volume.quaternion.y, z: -volume.quaternion.z, w: volume.quaternion.w };
    const delta = {
      x: attackOrigin.x - volume.center.x,
      y: attackOrigin.y - volume.center.y,
      z: attackOrigin.z - volume.center.z,
    };
    const localPoint = rotateByQuaternion(delta, inverse);
    const sample = closestEllipsoidSurface(localPoint, safeRadius);
    const worldOffset = rotateByQuaternion(sample.offset, volume.quaternion);
    const worldNormal = rotateByQuaternion(sample.normal, volume.quaternion);
    const normalLength = Math.hypot(worldNormal.x, worldNormal.y, worldNormal.z) || 1;
    const point = {
      x: volume.center.x + worldOffset.x,
      y: volume.center.y + worldOffset.y,
      z: volume.center.z + worldOffset.z,
    };
    const candidate: KaijuContactPoint = {
      point,
      normal: { x: worldNormal.x / normalLength, y: worldNormal.y / normalLength, z: worldNormal.z / normalLength },
      zone: volume.zone,
      part: volume.part,
      side: volume.side,
      partIndex: volume.partIndex,
      distance: Math.hypot(attackOrigin.x - point.x, attackOrigin.y - point.y, attackOrigin.z - point.z),
    };
    if (!best || candidate.distance < best.distance) best = candidate;
  }

  return best ?? {
    point: { x: targetOrigin.x, y: targetOrigin.y + 1.4, z: targetOrigin.z },
    normal: { x: 0, y: 0, z: 1 },
    zone: 'torso',
    part: 'torso',
    side: 1,
    distance: 0,
  };
}

export { BASE_HURT_VOLUMES, SPECIES_HURT_SCALE };
