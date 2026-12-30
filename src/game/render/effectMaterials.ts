import * as THREE from 'three';

const NOISE_SIZE = 128;
let noiseTexture: THREE.DataTexture | null = null;

/** Seamless cloud noise, one pattern per channel, stretched to the full 0..1 range. */
function getNoiseTexture(): THREE.DataTexture {
  if (noiseTexture) return noiseTexture;
  const data = new Uint8Array(NOISE_SIZE * NOISE_SIZE * 4);
  const values = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  for (let channel = 0; channel < 4; channel++) {
    values.fill(0);
    for (let cells = 4, weight = 1; cells <= 32; cells *= 2, weight *= 0.5) {
      const lattice = Float32Array.from({ length: cells * cells }, Math.random);
      for (let y = 0; y < NOISE_SIZE; y++) {
        const v = (y / NOISE_SIZE) * cells;
        const y0 = Math.floor(v);
        const ty = THREE.MathUtils.smoothstep(v - y0, 0, 1);
        const row = y0 * cells;
        const nextRow = ((y0 + 1) % cells) * cells;
        for (let x = 0; x < NOISE_SIZE; x++) {
          const u = (x / NOISE_SIZE) * cells;
          const x0 = Math.floor(u);
          const x1 = (x0 + 1) % cells;
          const tx = THREE.MathUtils.smoothstep(u - x0, 0, 1);
          values[y * NOISE_SIZE + x] += weight * THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(lattice[row + x0], lattice[row + x1], tx),
            THREE.MathUtils.lerp(lattice[nextRow + x0], lattice[nextRow + x1], tx),
            ty,
          );
        }
      }
    }
    let min = Infinity;
    let max = -Infinity;
    for (const v of values) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    values.forEach((v, i) => { data[i * 4 + channel] = ((v - min) / (max - min)) * 255; });
  }
  noiseTexture = new THREE.DataTexture(data, NOISE_SIZE, NOISE_SIZE);
  noiseTexture.wrapS = noiseTexture.wrapT = THREE.RepeatWrapping;
  noiseTexture.magFilter = THREE.LinearFilter;
  noiseTexture.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTexture.generateMipmaps = true;
  noiseTexture.needsUpdate = true;
  return noiseTexture;
}

/** Seconds since the match engine started; every effect material reads this one. */
export const effectTime = { value: 0 };

interface SurfaceCode {
  key: string;
  uniforms?: Record<string, THREE.IUniform>;
  /** GLSL functions available to the snippets below. */
  common?: string;
  vertexCommon?: string;
  vertex?: string;
  /** Sets `diffuseColor`; runs after the instance or vertex colour is applied. */
  color?: string;
  roughness?: string;
  normal?: string;
  /** Sets `totalEmissiveRadiance`, which starts as the material's emissive colour. */
  glow?: string;
}

/** Keeps three's lights, shadows, fog and reflections, and swaps only the surface. */
export function applySurface(material: THREE.MeshStandardMaterial, code: SurfaceCode): void {
  material.customProgramCacheKey = () => `effect-${code.key}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: getNoiseTexture() };
    shader.uniforms.uTime = effectTime;
    Object.assign(shader.uniforms, code.uniforms);
    const shared = '#include <common>\nuniform sampler2D uNoise;\nuniform float uTime;\nvarying vec3 vLocal;\n';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', shared + (code.vertexCommon ?? ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLocal = position;\n${code.vertex ?? ''}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', shared)
      .replace('void main() {', `${code.common ?? ''}\nvoid main() {`)
      .replace('#include <color_fragment>', code.color ?? '#include <color_fragment>')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${code.roughness ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${code.normal ?? ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${code.glow ?? ''}`);
  };
}

export type PuddleKind = 'lava' | 'spores' | 'ink';

/** Flat square that a puddle is drawn on; its edge is irregular and stays close to radius 1. */
export function createPuddleGeometry(capacity: number): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(2.5, 2.5).rotateX(-Math.PI / 2);
  // Per puddle, how far it may reach towards -x, +x, -z and +z before its platform ends.
  const reach = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  reach.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('puddleReach', reach);
  return geometry;
}

/** Per kind: `height` shapes the relief, and the rest colours it. `p` is the place inside the puddle. */
const PUDDLES: Record<PuddleKind, { height: string; color: string; roughness: string; glow: string }> = {
  lava: {
    height: `
  float warp = texture2D(uNoise, p * 0.3 + seed + uTime * 0.018).r;
  float plates = texture2D(uNoise, p * 0.42 + seed.yx + warp * 0.16 - uTime * 0.012).g;
  detail = smoothstep(0.015, 0.13, abs(plates - 0.5));
  return body * (0.55 + 0.45 * detail);`,
    color: 'mix(vec3(0.16, 0.03, 0.01), vec3(0.035, 0.026, 0.024), detail)',
    roughness: 'mix(0.35, 0.9, detail)',
    glow: `
  float heat = (1.0 - detail) * (1.0 - vColor.r * 0.45) + (1.0 - smoothstep(0.0, 0.5, body)) * 0.3;
  heat += 0.12 * texture2D(uNoise, vLocal.xz * 0.5 + uTime * 0.05).b;
  totalEmissiveRadiance = vec3(1.15, 0.13, 0.004) * heat + vec3(0.5, 0.3, 0.03) * heat * heat * heat;`,
  },
  spores: {
    height: `
  float swell = texture2D(uNoise, p * 0.35 + seed + uTime * 0.02).r;
  vec2 cell = p * 3.6 + seed * 20.0;
  vec2 id = floor(cell);
  float rnd = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5);
  float phase = fract(uTime * (0.45 + rnd * 0.5) + rnd * 7.0);
  float size = 0.42 * smoothstep(0.0, 0.8, phase) * step(phase, 0.93) * step(0.35, rnd);
  float bubble = sqrt(max(0.0, size * size - dot(fract(cell) - 0.5, fract(cell) - 0.5)));
  detail = bubble * 2.4;
  return body * (0.6 + 0.25 * swell + bubble * 1.3);`,
    color: 'mix(vec3(0.012, 0.075, 0.008), vec3(0.1, 0.27, 0.02), clamp(detail + (1.0 - body) * 0.5, 0.0, 1.0))',
    roughness: '0.22',
    glow: 'totalEmissiveRadiance = vec3(0.03, 0.22, 0.012) * (0.25 + detail * 0.7 + (1.0 - body) * 0.9);',
  },
  ink: {
    height: `
  float a = texture2D(uNoise, p * 0.32 + seed + uTime * 0.03).r;
  float b = texture2D(uNoise, p * 0.55 + seed.yx - uTime * 0.025 + a * 0.12).g;
  detail = b;
  return body * (0.7 + 0.3 * b);`,
    color: 'mix(vec3(0.006, 0.004, 0.014), vec3(0.03, 0.012, 0.07), detail)',
    roughness: '0.12',
    glow: `
  float sheen = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.0);
  totalEmissiveRadiance = vec3(0.16, 0.03, 0.42) * (sheen * 0.12 + (1.0 - smoothstep(0.0, 0.75, body)) * 0.55);`,
  },
};

/**
 * One material draws every puddle of a kind. The instance colour carries data:
 * r = age from 0 to 1, g = random seed, b = how far it has spread from 0 to 1.
 */
export function createPuddleMaterial(kind: PuddleKind): THREE.MeshStandardMaterial {
  const puddle = PUDDLES[kind];
  const material = new THREE.MeshStandardMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    envMapIntensity: 0.6,
  });
  applySurface(material, {
    key: `puddle-${kind}`,
    vertexCommon: 'attribute vec4 puddleReach;\nvarying vec4 vReach;\n',
    vertex: 'vReach = puddleReach;',
    common: `
varying vec4 vReach;
float puddle(vec2 p, out float body, out float detail) {
  vec2 seed = vec2(vColor.g * 7.31, vColor.g * 3.17);
  float r = length(p);
  float shore = texture2D(uNoise, p * 0.2 + seed).r * 0.5 + texture2D(uNoise, p * 0.5 + seed).g * 0.3;
  float inside = vColor.b * (0.66 + shore * 0.68) - r;
  float drop = texture2D(uNoise, p * 0.85 + seed.yx).b - 0.66;
  inside = max(inside, min(drop, vColor.b * 1.18 - r));
  inside = min(inside, min(min(p.x + vReach.x, vReach.y - p.x), min(p.y + vReach.z, vReach.w - p.y)));
  body = smoothstep(0.0, 0.16, inside);
  ${puddle.height}
}`,
    color: `
float body, detail, sideBody, sideDetail;
float level = puddle(vLocal.xz, body, detail);
if (body < 0.01) discard;
const float STEP = 0.025;
vec2 slope = vec2(
  puddle(vLocal.xz + vec2(STEP, 0.0), sideBody, sideDetail),
  puddle(vLocal.xz + vec2(0.0, STEP), sideBody, sideDetail)) - level;
diffuseColor = vec4(${puddle.color}, smoothstep(0.0, 0.3, body) * (1.0 - smoothstep(0.8, 1.0, vColor.r)) * 0.96);`,
    roughness: `roughnessFactor = ${puddle.roughness};`,
    normal: 'normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x * 4.5, 1.0, -slope.y * 4.5)), 0.0)).xyz);',
    glow: puddle.glow,
  });
  return material;
}

/** Glow follows the emissive colour, so a deflected shot can change colour. */
const FACING = 'float facing = abs(dot(normalize(vViewPosition), normal));\n';

export function createMagmaMaterial(atlas: THREE.MeshStandardMaterial | null): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0x4a3a36, emissive: 0xff4a08, roughness: 0.9, map: atlas?.map ?? null, normalMap: atlas?.normalMap ?? null,
  });
  applySurface(material, {
    key: 'magma',
    glow: `
float veins = texture2D(uNoise, vLocal.xy * 0.8 + vLocal.z * 0.55 + uTime * 0.02).r;
float heat = 1.0 - smoothstep(0.0, 0.17, abs(veins - 0.5));
totalEmissiveRadiance = emissive * (0.3 + heat * 3.2) + vec3(1.0, 0.75, 0.3) * heat * heat * heat * 1.6;`,
  });
  return material;
}

export function createIceMaterial(envMap: THREE.Texture | null): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0x4aa3d8, emissive: 0x1688e0, roughness: 0.12, metalness: 0.1, envMap, envMapIntensity: 0.8, flatShading: true,
  });
  applySurface(material, {
    key: 'ice',
    glow: `${FACING}
float frost = texture2D(uNoise, vLocal.xy * 1.7 + vLocal.z).r;
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.9, 1.0), smoothstep(0.5, 0.85, frost) * 0.55);
totalEmissiveRadiance = emissive * (0.12 + pow(1.0 - facing, 2.0) * 0.9);`,
  });
  return material;
}

export function createSeedMaterial(): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x5dff3a, roughness: 0.55, vertexColors: true });
  applySurface(material, {
    key: 'seed',
    color: `
float bark = texture2D(uNoise, vLocal.xz * 1.6 + vLocal.y * 1.3).g;
diffuseColor.rgb = mix(vec3(0.05, 0.075, 0.02), vec3(0.17, 0.2, 0.055), bark);`,
    glow: 'totalEmissiveRadiance = emissive * vColor.r * (1.7 + 0.7 * sin(uTime * 14.0));',
  });
  return material;
}

export function createInkBlobMaterial(envMap: THREE.Texture | null): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0x0b0618, emissive: 0x8b3df0, roughness: 0.06, envMap, envMapIntensity: 1.5,
  });
  applySurface(material, {
    key: 'ink-blob',
    vertex: `
transformed += normal * 0.13 * (sin(position.x * 7.0 + uTime * 17.0) + sin(position.y * 8.0 - uTime * 13.0) + sin(position.z * 6.0 + uTime * 15.0)) * length(position);`,
    glow: `${FACING}totalEmissiveRadiance = emissive * (0.05 + pow(1.0 - facing, 2.2) * 1.6);`,
  });
  return material;
}

/** Shell of a ball of energy: bright rim and moving filaments over an empty middle. */
export function createEnergyMaterial(color: number): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({
    color: 0x000000, emissive: color, roughness: 1, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  applySurface(material, {
    key: 'energy',
    glow: `${FACING}
float flow = texture2D(uNoise, vLocal.xy * 1.1 + vec2(uTime * 0.9, vLocal.z)).r;
float arcs = 1.0 - smoothstep(0.0, 0.09, abs(flow - 0.5));
totalEmissiveRadiance = emissive * (pow(1.0 - facing, 1.8) * 1.1 + arcs * 1.5) + vec3(arcs * arcs * 0.5);`,
  });
  return material;
}

/** Camera-facing soft dot. Additive ones fade by darkening, the others by shrinking. */
export function createDotMaterial(map: THREE.Texture, additive: boolean): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
