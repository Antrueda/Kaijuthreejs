import * as THREE from 'three';
import type { ArenaId } from '../types';
import { applySurface, createMagmaMaterial } from './effectMaterials';
import type { EffectModels } from './effectModels';

export type ArenaEventKind = 'airstrike' | 'wave' | 'earthquake' | 'tornado' | 'volcano_eruption' | 'harbor_storm';

export const EVENT_BY_ARENA: Record<ArenaId, ArenaEventKind> = {
  city: 'airstrike', beach: 'wave', mountains: 'earthquake', farm: 'tornado', volcano: 'volcano_eruption', harbor: 'harbor_storm',
};

/** When the blow lands, and how far from each target it reaches. The marks on the floor show this same radius. */
export const EVENT_STRIKES = {
  airstrike: { at: 1.9, radius: 5.6 },
  volcano_eruption: { at: 1.85, radius: 5.3 },
  harbor_storm: { at: 1.65, radius: 5.4 },
  earthquake: { at: 1.5 },
} as const;

export interface EventVisual {
  root: THREE.Object3D;
  /** Seconds since the event started. */
  update: (timer: number) => void;
}

type Target = { x: number; z: number };

const FALL_SECONDS = 1.1;

function overlay(color: number, additive = false): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0x000000, emissive: color, roughness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

/** Danger area: its rim is the real reach of the blow, and the inside fills up until it lands. */
function createMark(radius: number, color: number, progress: THREE.IUniform<number>): THREE.Mesh {
  const material = overlay(color);
  material.polygonOffset = true;
  material.polygonOffsetFactor = -3;
  applySurface(material, {
    key: 'event-mark',
    uniforms: { uProgress: progress, uRadius: { value: radius } },
    common: 'uniform float uProgress;\nuniform float uRadius;',
    color: `
float r = length(vLocal.xz) / uRadius;
if (r > 1.0) discard;
float smoke = texture2D(uNoise, vLocal.xz * 0.16 + uTime * 0.06).r;
float rim = smoothstep(0.9, 0.95, r);
float dashes = step(0.35, fract(atan(vLocal.z, vLocal.x) * 1.9099 + uTime * 0.35));
float filled = 1.0 - smoothstep(uProgress - 0.08, uProgress, r);
float pulse = 0.75 + 0.25 * sin(uTime * (10.0 + 14.0 * uProgress));
float strength = max(rim * (0.55 + 0.45 * dashes), filled * (0.12 + 0.5 * smoke) * pulse);
diffuseColor = vec4(0.0, 0.0, 0.0, strength * 0.9);`,
    glow: 'totalEmissiveRadiance = emissive * (0.8 + rim * 0.7);',
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), material);
  mesh.position.y = 0.14;
  return mesh;
}

/** Fire left behind by something that falls along -Y. */
function createFallTrail(color: number, width: number, length: number): THREE.Mesh {
  const material = overlay(color, true);
  applySurface(material, {
    key: 'event-trail',
    uniforms: { uLength: { value: length } },
    common: 'uniform float uLength;',
    color: `
float along = vLocal.y / uLength;
float flame = texture2D(uNoise, vec2(vLocal.x * 0.35 + vLocal.z * 0.35, vLocal.y * 0.12 - uTime * 2.6)).r;
diffuseColor = vec4(0.0, 0.0, 0.0, smoothstep(along * 0.9, along * 0.9 + 0.35, flame) * (1.0 - along));`,
    // Soft sides: it must read as fire, not as a tube.
    glow: `
diffuseColor.a *= pow(abs(dot(normalize(vViewPosition), normal)), 1.6);
totalEmissiveRadiance = mix(emissive * 0.7, vec3(0.9, 0.5, 0.12), pow(1.0 - along, 3.0));`,
  });
  return new THREE.Mesh(new THREE.CylinderGeometry(width * 0.15, width, length, 12, 6, true).translate(0, length / 2, 0), material);
}

function createBomb(): THREE.Group {
  const bomb = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0x3d4a3a, roughness: 0.45, metalness: 0.6 });
  const band = new THREE.MeshStandardMaterial({ color: 0xd9a514, roughness: 0.5, metalness: 0.3 });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    bomb.add(mesh);
  };
  const outline = [[0, -1.9], [0.3, -1.75], [0.62, -1.2], [0.72, -0.4], [0.68, 0.5], [0.42, 1.35], [0.26, 1.7], [0, 1.7]];
  add(new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 20), steel);
  add(new THREE.CylinderGeometry(0.735, 0.735, 0.22, 20, 1, true).translate(0, -0.35, 0), band);
  for (const turn of [0, Math.PI / 2]) add(new THREE.BoxGeometry(1.7, 0.95, 0.07).translate(0, 1.75, 0).rotateY(turn), steel);
  add(new THREE.CylinderGeometry(0.87, 0.87, 0.4, 16, 1, true).translate(0, 2.05, 0), band);
  return bomb;
}

/** Rocks or bombs that reach their marks exactly when the engine deals the damage. */
function createFalling(targets: readonly Target[], kind: 'airstrike' | 'volcano_eruption', models: EffectModels | null): EventVisual {
  const root = new THREE.Group();
  const { at, radius } = EVENT_STRIKES[kind];
  const progress = { value: 0 };
  const lava = kind === 'volcano_eruption';
  // From behind the arena and not from straight above, where the camera would not see them come.
  const from = lava ? new THREE.Vector3(10, 27, -44) : new THREE.Vector3(3, 25, -36);
  const up = from.clone().normalize();
  const drops = targets.map((target) => {
    const mark = createMark(radius, lava ? 0xff5a1f : 0xef2f2f, progress);
    mark.position.x = target.x;
    mark.position.z = target.z;
    const drop = new THREE.Group();
    drop.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    let body: THREE.Object3D;
    if (lava) {
      // A copy, because the event throws its geometries away when it ends.
      const shape = models?.geometries.get('penasco')?.clone() ?? new THREE.IcosahedronGeometry(0.5, 1);
      body = new THREE.Mesh(shape, createMagmaMaterial(models?.atlas ?? null));
      body.scale.setScalar(3.4);
      drop.add(createFallTrail(0xff5a10, 1.75, 11));
    } else {
      body = createBomb();
      body.scale.setScalar(1.25);
    }
    drop.add(body);
    root.add(mark, drop);
    return { target, mark, drop, body };
  });
  return {
    root,
    update: (timer) => {
      progress.value = Math.min(1, timer / at);
      const left = Math.max(0, (at - timer) / FALL_SECONDS);
      for (const { target, mark, drop, body } of drops) {
        mark.visible = timer < at;
        drop.visible = timer < at && left <= 1;
        drop.position.copy(from).multiplyScalar(left);
        drop.position.x += target.x;
        drop.position.z += target.z;
        if (lava) body.rotation.set(timer * 5, timer * 3, 0);
      }
    },
  };
}

/** Jagged path from the clouds to the floor, with a few branches. */
function createBolt(): THREE.Group {
  const bolt = new THREE.Group();
  const core = new THREE.MeshBasicMaterial({ color: 0xf2fbff, fog: false });
  const halo = new THREE.MeshBasicMaterial({
    color: 0x2f8dff, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
  const draw = (points: THREE.Vector3[], width: number) => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]));
    bolt.add(
      new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 3, width, 5), core),
      new THREE.Mesh(new THREE.TubeGeometry(path, points.length * 3, width * 3.6, 6), halo),
    );
  };
  const jag = (size: number) => (Math.random() - 0.5) * size;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 13; i++) points.push(new THREE.Vector3(i ? jag(3.4) : 0, i * 3.2, i ? jag(3.4) : 0));
  draw(points, 0.13);
  for (const start of [4, 6, 9]) {
    const branch = [points[start]];
    const side = new THREE.Vector3(jag(4), -1.9, jag(4));
    for (let i = 0; i < 4; i++) branch.push(branch[i].clone().add(side).add(new THREE.Vector3(jag(1.6), 0, jag(1.6))));
    draw(branch, 0.08);
  }
  return bolt;
}

function createStorm(targets: readonly Target[]): EventVisual {
  const root = new THREE.Group();
  const { at, radius } = EVENT_STRIKES.harbor_storm;
  const progress = { value: 0 };
  const strikes = targets.map((target) => {
    const mark = createMark(radius, 0x38bdf8, progress);
    mark.position.x = target.x;
    mark.position.z = target.z;
    const bolts = [createBolt(), createBolt()];
    for (const bolt of bolts) bolt.position.set(target.x, 0, target.z);
    root.add(mark, ...bolts);
    return { mark, bolts };
  });
  return {
    root,
    update: (timer) => {
      progress.value = Math.min(1, timer / at);
      const since = timer - at;
      for (const { mark, bolts } of strikes) {
        mark.visible = since < 0;
        // Two shapes in turn with a dark gap, like a real strike.
        bolts[0].visible = since >= 0 && since < 0.13;
        bolts[1].visible = since >= 0.18 && since < 0.42;
      }
    },
  };
}

/** Breaker with a curling lip; it travels towards +Z and hits from 3 m behind its middle to 3 m ahead. */
function createWave(): EventVisual {
  const profile = [
    [-6.2, 0], [-4.4, 0.7], [-2.7, 2], [-1.2, 3.5], [0.1, 4.6], [1.1, 4.95], [2, 4.6], [2.5, 3.8], [2.2, 3.5], [1.6, 3.3], [1.1, 2.6],
    [1, 1.7], [1.3, 0.9], [2, 0.35], [3.4, 0],
  ];
  const across = 72;
  const vertices: number[] = [];
  const index: number[] = [];
  profile.forEach(([z, y], row) => {
    for (let i = 0; i <= across; i++) {
      vertices.push((i / across - 0.5) * 66, y, z);
      if (row > 0 && i > 0) {
        const b = row * (across + 1) + i;
        const a = b - across - 1;
        index.push(a - 1, b - 1, a, a, b - 1, b);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ roughness: 0.16, metalness: 0.05, transparent: true, side: THREE.DoubleSide });
  applySurface(material, {
    key: 'event-wave',
    vertex: `
float swell = sin(position.x * 0.21 + uTime * 1.1) * 0.5 + sin(position.x * 0.53 - uTime * 1.7) * 0.3;
transformed.y *= 0.94 + swell * 0.16;
transformed.z += swell * 0.7 * smoothstep(0.0, 4.0, position.y) + sin(position.x * 1.3 + uTime * 4.0) * 0.1;`,
    common: `
float foam(vec3 p) {
  float slow = texture2D(uNoise, vec2(p.x * 0.041, (p.y + p.z) * 0.12 - uTime * 0.22)).r;
  float fine = texture2D(uNoise, vec2(p.x * 0.137, (p.y - p.z) * 0.22 + uTime * 0.5)).g;
  float lip = smoothstep(3.5, 4.9, p.y) * 0.75;
  float toe = (1.0 - smoothstep(0.0, 1.3, p.y)) * 0.8 * step(0.0, p.z);
  float streaks = smoothstep(0.6, 0.85, texture2D(uNoise, vec2(p.x * 0.083, p.y * 0.05 - uTime * 0.2)).b) * 0.4;
  return smoothstep(0.62, 0.85, slow * 0.45 + fine * 0.35 + max(max(lip, toe), streaks));
}`,
    color: `
float white = foam(vLocal);
float tall = clamp(vLocal.y / 4.9, 0.0, 1.0);
diffuseColor.rgb = mix(mix(vec3(0.004, 0.09, 0.16), vec3(0.03, 0.42, 0.46), tall * tall), vec3(0.9, 0.96, 0.98), white);
diffuseColor.a = mix(0.9, 1.0, white) * smoothstep(-6.2, -4.6, vLocal.z);`,
    roughness: 'roughnessFactor = mix(0.16, 0.9, white);',
    normal: `
vec2 ripple = vec2(texture2D(uNoise, vLocal.xy * 0.22 + uTime * 0.12).r, texture2D(uNoise, vLocal.xz * 0.24 - uTime * 0.1).g) - 0.5;
normal = normalize(normal + (viewMatrix * vec4(ripple.x, 0.0, ripple.y, 0.0)).xyz * 0.7);`,
    // Light through the thin top of the water.
    glow: 'totalEmissiveRadiance = vec3(0.01, 0.2, 0.2) * pow(tall, 3.0) * (1.0 - white) + vec3(0.12) * white;',
  });
  const root = new THREE.Mesh(geometry, material);
  root.receiveShadow = true;
  return { root, update: () => {} };
}

const TORNADO_HEIGHT = 18;
/** Whoever is closer than this gets lifted; the dust on the floor covers the same circle. */
export const TORNADO_REACH = 7;

function createTornado(models: EffectModels | null): EventVisual {
  const root = new THREE.Group();
  const widthAt = (y: number) => 0.9 + 5.6 * (y / TORNADO_HEIGHT) ** 1.7;
  const lean = (y: number, time: number) => Math.sin(time * 1.6 + y * 0.32) * y * 0.055;
  const shells: THREE.Mesh[] = [];
  for (const [scale, turn, dense, color] of [[0.62, 1.7, 0.95, 0x6e5b45], [1, 1, 0.8, 0x9c8668], [1.28, 0.62, 0.42, 0xc2ad8c]]) {
    const geometry = new THREE.CylinderGeometry(1, 1, TORNADO_HEIGHT, 36, 26, true).translate(0, TORNADO_HEIGHT / 2, 0);
    const position = geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      const w = widthAt(position.getY(i)) * scale;
      position.setX(i, position.getX(i) * w);
      position.setZ(i, position.getZ(i) * w);
    }
    geometry.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ color, roughness: 1, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    applySurface(material, {
      key: 'event-tornado',
      uniforms: { uTurn: { value: turn }, uDense: { value: dense } },
      vertex: 'transformed.x += sin(uTime * 1.6 + position.y * 0.32) * position.y * 0.055;',
      common: 'uniform float uTurn;\nuniform float uDense;',
      color: `
float around = atan(vLocal.z, vLocal.x) / 6.2831853;
float up = vLocal.y / ${TORNADO_HEIGHT.toFixed(1)};
// textureLod: the seam of the angle would pick a blurry mip and show as a line.
float bands = textureLod(uNoise, vec2(around * 2.0 + up * 1.6 + uTime * uTurn, up * 1.4 - uTime * 0.25), 0.0).r;
float wisps = textureLod(uNoise, vec2(around * 5.0 + up * 4.0 + uTime * uTurn * 1.6, up * 3.0 - uTime * 0.4), 0.0).g;
float dust = bands * 0.65 + wisps * 0.35;
diffuseColor.rgb *= 0.55 + dust * 0.9;
diffuseColor.a = uDense * smoothstep(0.26, 0.62, dust) * (1.0 - smoothstep(0.72, 1.0, up));`,
    });
    const shell = new THREE.Mesh(geometry, material);
    shells.push(shell);
    root.add(shell);
  }

  const dust = new THREE.MeshStandardMaterial({ color: 0xb79d78, roughness: 1, transparent: true, depthWrite: false });
  applySurface(dust, {
    key: 'event-dust',
    color: `
float r = length(vLocal.xz) / ${TORNADO_REACH.toFixed(1)};
float spin = uTime * 3.2 + r * 5.0;
vec2 q = mat2(cos(spin), -sin(spin), sin(spin), cos(spin)) * vLocal.xz;
float puff = texture2D(uNoise, q * 0.11).r * 0.6 + texture2D(uNoise, q * 0.27).g * 0.4;
diffuseColor.a = smoothstep(0.3, 0.7, puff) * (1.0 - smoothstep(0.75, 1.0, r)) * 0.85;`,
  });
  for (const [y, scale] of [[0.18, 1], [0.8, 0.72], [1.5, 0.46]]) {
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(TORNADO_REACH * 2, TORNADO_REACH * 2).rotateX(-Math.PI / 2), dust);
    disc.position.y = y;
    disc.scale.setScalar(scale);
    root.add(disc);
  }

  // Straw, planks and stones carried round the funnel.
  const straw = new THREE.MeshStandardMaterial({ color: 0xd8ab45, roughness: 0.95 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x7a4f2c, roughness: 0.9 });
  const stone = new THREE.MeshStandardMaterial({ color: 0x9a8a74, roughness: 0.95, map: models?.atlas.map ?? null });
  const debris = Array.from({ length: 26 }, (_, i) => {
    const kind = i % 4;
    const geometry = kind === 0 ? new THREE.BoxGeometry(1.9, 0.09, 0.32)
      : kind === 1 ? models?.geometries.get('roca_1')?.clone() ?? new THREE.IcosahedronGeometry(0.4, 0)
        : new THREE.BoxGeometry(0.95, 0.06, 0.06);
    const mesh = new THREE.Mesh(geometry, kind === 0 ? wood : kind === 1 ? stone : straw);
    mesh.castShadow = kind < 2;
    if (kind === 1) mesh.scale.setScalar(0.75);
    root.add(mesh);
    return { mesh, seed: i * 2.399, rise: 0.09 + (i % 5) * 0.022, speed: 3.6 + (i % 3) * 0.9 };
  });
  return {
    root,
    update: (timer) => {
      // Matches the shader's clock closely enough: the lean is slow.
      for (const { mesh, seed, rise, speed } of debris) {
        const y = 0.5 + ((seed * 0.37 + timer * rise * 2.4) % 1) * (TORNADO_HEIGHT * 0.72);
        const angle = seed + timer * speed;
        const r = widthAt(y) * 1.15 + 0.5;
        mesh.position.set(Math.cos(angle) * r + lean(y, timer) * 0.5, y, Math.sin(angle) * r);
        mesh.rotation.set(timer * 4 + seed, -angle, timer * 3 + seed);
      }
    },
  };
}

/** Cracks that spread over the whole floor, because the quake hits everyone who stands on something. */
function createQuake(): EventVisual {
  const { at } = EVENT_STRIKES.earthquake;
  const progress = { value: 0 };
  const fade = { value: 1 };
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff, emissive: 0xffa21a, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3,
  });
  applySurface(material, {
    key: 'event-quake',
    uniforms: { uProgress: progress, uFade: fade },
    common: `
uniform float uProgress;
uniform float uFade;
vec2 corner(vec2 cell) {
  return fract(sin(vec2(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)))) * 43758.5453);
}
// Distance to the border between broken plates.
float plates(vec2 p) {
  vec2 base = floor(p), f = fract(p), nearest = vec2(0.0);
  float best = 8.0, border = 8.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 r = vec2(x, y) + corner(base + vec2(x, y)) - f;
    if (dot(r, r) < best) { best = dot(r, r); nearest = r; }
  }
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec2 r = vec2(x, y) + corner(base + vec2(x, y)) - f;
    if (dot(r - nearest, r - nearest) > 0.0001) border = min(border, dot(0.5 * (nearest + r), normalize(r - nearest)));
  }
  return border;
}`,
    color: `
vec2 ground = vLocal.xz;
float jitter = texture2D(uNoise, ground * 0.11).r;
float gap = plates(ground * 0.15 + (jitter - 0.5) * 0.35);
float front = uProgress * 46.0 - length(ground) - jitter * 7.0;
float open = smoothstep(0.0, 7.0, front) * uFade;
float width = 0.045 * open * (0.4 + jitter);
float crack = 1.0 - smoothstep(width * 0.55, width + 0.004, gap);
float rim = (1.0 - smoothstep(width, width + 0.05 * open + 0.004, gap)) * (1.0 - crack);
diffuseColor = vec4(mix(vec3(0.8, 0.88, 0.96), vec3(0.015, 0.025, 0.045), crack), max(crack, rim * 0.6) * step(0.001, open));`,
    // Amber until it hits, so that it reads as a warning.
    glow: `
float edge = crack * (1.0 - smoothstep(0.0, width * 0.7, gap));
totalEmissiveRadiance = emissive * (crack - edge) * 0.9 * (1.0 - smoothstep(0.98, 1.0, uProgress)) * (0.6 + 0.4 * sin(uTime * 16.0));`,
  });
  const root = new THREE.Mesh(new THREE.PlaneGeometry(59, 59).rotateX(-Math.PI / 2), material);
  root.position.y = 0.1;
  root.receiveShadow = true;
  return {
    root,
    update: (timer) => {
      progress.value = Math.min(1, timer / at);
      fade.value = 1 - THREE.MathUtils.smoothstep(timer, at + 0.9, at + 1.5);
    },
  };
}

export function createEventVisual(kind: ArenaEventKind, targets: readonly Target[], models: EffectModels | null): EventVisual {
  switch (kind) {
    case 'airstrike':
    case 'volcano_eruption':
      return createFalling(targets, kind, models);
    case 'harbor_storm':
      return createStorm(targets);
    case 'wave':
      return createWave();
    case 'tornado':
      return createTornado(models);
    case 'earthquake':
      return createQuake();
  }
}
