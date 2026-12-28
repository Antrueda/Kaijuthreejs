import * as THREE from 'three';

export interface FlakeMaterialOptions {
  color: number;
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  emissive?: number;
  emissiveIntensity?: number;
  flakeScale?: number;
  flakeIntensity?: number;
  flakeColor?: number;
  map?: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
  emissiveMap?: THREE.Texture;
  envMap?: THREE.Texture | null;
  envMapIntensity?: number;
}

export function createClearcoatFlakeMaterial(opts: FlakeMaterialOptions): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.28,
    metalness: opts.metalness ?? 0.78,
    clearcoat: opts.clearcoat ?? 1.0,
    clearcoatRoughness: opts.clearcoatRoughness ?? 0.08,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    map: opts.map ?? null,
    normalMap: opts.normalMap ?? null,
    roughnessMap: opts.roughnessMap ?? null,
    emissiveMap: opts.emissiveMap ?? null,
    envMap: opts.envMap ?? null,
    envMapIntensity: opts.envMapIntensity ?? 1.25,
  });

  const flakeScale = opts.flakeScale ?? 28.0;
  const flakeIntensity = opts.flakeIntensity ?? 0.36;
  const fColor = new THREE.Color(opts.flakeColor ?? 0xffffff);

  mat.customProgramCacheKey = () => `clearcoat-flake-${flakeScale.toFixed(1)}-${flakeIntensity.toFixed(2)}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFlakeScale = { value: flakeScale };
    shader.uniforms.uFlakeIntensity = { value: flakeIntensity };
    shader.uniforms.uFlakeColor = { value: fColor };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vFlakeWorldPos;
varying vec3 vFlakeWorldNorm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
vec4 flakeWp = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  flakeWp = instanceMatrix * flakeWp;
#endif
flakeWp = modelMatrix * flakeWp;
vFlakeWorldPos = flakeWp.xyz;
vFlakeWorldNorm = normalize( mat3( modelMatrix ) * objectNormal );`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uFlakeScale;
uniform float uFlakeIntensity;
uniform vec3 uFlakeColor;
varying vec3 vFlakeWorldPos;
varying vec3 vFlakeWorldNorm;

float kbHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 flakeCell = floor(vFlakeWorldPos * uFlakeScale);
float flakeSeed = kbHash31(flakeCell);
float flakeSeed2 = kbHash31(flakeCell + 19.37);
vec3 flakeViewDir = normalize(cameraPosition - vFlakeWorldPos);
vec3 flakeRandNorm = normalize(vFlakeWorldNorm + (vec3(flakeSeed, flakeSeed2, fract(flakeSeed * 7.1)) - 0.5) * 0.42);
float flakeSpec = pow(max(dot(reflect(-flakeViewDir, flakeRandNorm), normalize(vec3(0.45, 0.85, 0.35))), 0.0), 18.0);
float flakeMask = step(0.58, flakeSeed);
diffuseColor.rgb += uFlakeColor * flakeSpec * flakeMask * uFlakeIntensity;`
      );
  };

  return mat;
}

export interface CausticWaterOptions {
  deepColor: number;
  shallowColor: number;
  causticColor: number;
  sunDir: [number, number, number];
  waveAmp?: number;
  causticScale?: number;
  opacity?: number;
  /** What the surface mirrors at grazing angles. Default: pale daylight. */
  skyColor?: THREE.ColorRepresentation;
  reflectionTexture?: THREE.Texture | null;
  hasPlanarReflection?: boolean;
}

/**
 * Custom GLSL water shader featuring:
 * - Animated sine wave surface ripples
 * - Dual-layer procedural Voronoi-style water caustics
 * - Fresnel sky/planar reflection blending
 * - Sun specular glints
 */
export function createCausticWaterMaterial(opts: CausticWaterOptions): THREE.ShaderMaterial {
  const emptyRipples = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0));
  return new THREE.ShaderMaterial({
    transparent: (opts.opacity ?? 1.0) < 1.0,
    uniforms: {
      uTime: { value: 0 },
      uDeepColor: { value: new THREE.Color(opts.deepColor) },
      uShallowColor: { value: new THREE.Color(opts.shallowColor) },
      uCausticColor: { value: new THREE.Color(opts.causticColor) },
      uSunDir: { value: new THREE.Vector3(...opts.sunDir).normalize() },
      uWaveAmp: { value: opts.waveAmp ?? 0.24 },
      uCausticScale: { value: opts.causticScale ?? 0.16 },
      uOpacity: { value: opts.opacity ?? 1.0 },
      uSkyColor: { value: opts.skyColor === undefined ? new THREE.Vector3(0.86, 0.93, 1.0) : new THREE.Color(opts.skyColor) },
      uReflectionMap: { value: opts.reflectionTexture ?? null },
      uHasPlanar: { value: opts.hasPlanarReflection ? 1.0 : 0.0 },
      uTextureMatrix: { value: new THREE.Matrix4() },
      uRipples: { value: emptyRipples },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uWaveAmp;
      uniform mat4 uTextureMatrix;
      uniform vec4 uRipples[8];
      varying vec3 vWorldPos;
      varying vec4 vReflCoord;
      varying float vWave;
      varying float vRipple;

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        float w1 = sin(worldPos.x * 0.14 + uTime * 1.45) * cos(worldPos.z * 0.11 + uTime * 1.1);
        float w2 = sin((worldPos.x - worldPos.z) * 0.22 - uTime * 1.8) * 0.45;
        float disp = (w1 + w2) * uWaveAmp;

        float ripSum = 0.0;
        for (int i = 0; i < 8; i++) {
          vec4 rip = uRipples[i];
          float age = uTime - rip.z;
          if (age > 0.0 && age < 4.5 && rip.w > 0.001) {
            float d = length(worldPos.xz - rip.xy);
            float front = age * 9.5;
            float ringEnv = exp(-pow(d - front, 2.0) * 0.11) * exp(-age * 0.72) * rip.w;
            ripSum += sin((d - front) * 2.2) * ringEnv;
          }
        }
        disp += ripSum * 0.55;

        worldPos.y += disp;
        vWorldPos = worldPos.xyz;
        vWave = w1 + w2;
        vRipple = ripSum;
        vReflCoord = uTextureMatrix * worldPos;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uCausticColor;
      uniform vec3 uSunDir;
      uniform float uCausticScale;
      uniform float uOpacity;
      uniform vec3 uSkyColor;
      uniform sampler2D uReflectionMap;
      uniform float uHasPlanar;
      uniform vec4 uRipples[8];

      varying vec3 vWorldPos;
      varying vec4 vReflCoord;
      varying float vWave;
      varying float vRipple;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      // Crisp cellular caustic pattern
      float causticCell(vec2 uv, float t) {
        vec2 gv = fract(uv) - 0.5;
        vec2 id = floor(uv);
        float minDist = 1.0;
        for (int y = -1; y <= 1; y++) {
          for (int x = -1; x <= 1; x++) {
            vec2 offs = vec2(float(x), float(y));
            float h = hash21(id + offs);
            vec2 p = offs + sin(vec2(h * 6.283, h * 12.1) + t) * 0.36;
            minDist = min(minDist, length(gv - p));
          }
        }
        return pow(clamp(minDist, 0.0, 1.0), 3.2);
      }

      void main() {
        vec2 uv = vWorldPos.xz * uCausticScale;
        float c1 = causticCell(uv + vec2(uTime * 0.08, uTime * 0.05), uTime * 1.15);
        float c2 = causticCell(uv * 1.35 - vec2(uTime * 0.06, -uTime * 0.07), uTime * 0.9);
        float caustics = clamp((c1 + c2) * 0.78, 0.0, 1.0);

        // Perturbed normal from base wave + dynamic concentric ripple derivatives
        float nx = cos(vWorldPos.x * 0.14 + uTime * 1.45) * 0.16 + cos((vWorldPos.x - vWorldPos.z) * 0.22 - uTime * 1.8) * 0.08;
        float nz = sin(vWorldPos.z * 0.11 + uTime * 1.1) * 0.16 - cos((vWorldPos.x - vWorldPos.z) * 0.22 - uTime * 1.8) * 0.08;
        float ripFoam = 0.0;
        for (int i = 0; i < 8; i++) {
          vec4 rip = uRipples[i];
          float age = uTime - rip.z;
          if (age > 0.0 && age < 4.5 && rip.w > 0.001) {
            vec2 dv = vWorldPos.xz - rip.xy;
            float d = length(dv) + 0.001;
            float front = age * 9.5;
            float env = exp(-pow(d - front, 2.0) * 0.14) * exp(-age * 0.72) * rip.w;
            float slope = cos((d - front) * 2.4) * env * 0.65;
            nx += (dv.x / d) * slope;
            nz += (dv.y / d) * slope;
            ripFoam += smoothstep(0.18, 0.68, abs(sin((d - front) * 2.4)) * env);
          }
        }

        vec3 N = normalize(vec3(nx, 1.0, nz));
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

        vec3 base = mix(uDeepColor, uShallowColor, clamp(vWave * 0.35 + 0.5, 0.0, 1.0));
        base += uCausticColor * caustics * 0.42;

        // Planar reflection sampling with wave + ripple distortion
        vec3 reflColor = mix(uShallowColor * 1.25, uSkyColor, fresnel);
        if (uHasPlanar > 0.5 && vReflCoord.w > 0.001) {
          vec2 projUv = vReflCoord.xy / vReflCoord.w;
          projUv += vec2(nx, nz) * 0.09;
          projUv = clamp(projUv, 0.01, 0.99);
          vec3 sampled = texture2D(uReflectionMap, projUv).rgb;
          reflColor = mix(reflColor, sampled, 0.82);
        }

        vec3 color = mix(base, reflColor, clamp(fresnel * 0.72 + 0.14, 0.0, 0.88));

        // Concentric ripple crest foam
        color = mix(color, vec3(0.92, 0.98, 1.0), clamp(ripFoam * 0.62 + max(vRipple, 0.0) * 0.25, 0.0, 0.78));

        // Sun specular glint
        vec3 H = normalize(uSunDir + V);
        float spec = pow(max(dot(N, H), 0.0), 64.0);
        color += vec3(1.0, 0.96, 0.86) * spec * 1.1;

        gl_FragColor = vec4(color, uOpacity);
      }
    `,
  });
}

/**
 * Rising thermal heat-haze distortion billboard shader for lava zones,
 * fiery explosions, and Pyroclast heavy/ultimate attacks.
 */
export function createHeatHazeMaterial(tintHex = 0xffb36b): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.75 },
      uTint: { value: new THREE.Color(tintHex) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uTint;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv - vec2(0.5, 0.5);
        float radial = smoothstep(0.5, 0.12, length(p * vec2(1.05, 0.92)));
        float bottomFade = smoothstep(0.0, 0.24, vUv.y);
        float topFade = smoothstep(1.0, 0.35, vUv.y);

        float w1 = sin(vUv.y * 20.0 - uTime * 7.2 + sin(vUv.x * 12.0 + uTime * 3.4) * 1.8);
        float w2 = sin(vUv.y * 34.0 - uTime * 11.0 - vUv.x * 15.0);
        float shimmer = clamp((w1 * 0.6 + w2 * 0.4) * 0.5 + 0.5, 0.0, 1.0);
        float streak = pow(shimmer, 2.4);

        float alpha = radial * bottomFade * topFade * streak * 0.42 * uIntensity;
        vec3 col = mix(uTint, vec3(1.0, 0.96, 0.85), streak * 0.55);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}
