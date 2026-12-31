import * as THREE from 'three';
import type { ArenaId } from '../types';

/**
 * Real clouds around the arena. The picture only holds the shape of the clouds, in grey; the colours come from the
 * sky gradient of the arena and the time of day, so each picture serves for day, sunset and night.
 */
export class Sky {
  private readonly uniforms = {
    uGradient: { value: null as THREE.Texture | null },
    uClouds: { value: null as THREE.Texture | null },
    uDrift: { value: 0 },
    uStrength: { value: 0 },
  };
  readonly mesh = new THREE.Mesh(
    new THREE.SphereGeometry(1, 32, 16),
    new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: `
        varying vec3 vDir;
        uniform sampler2D uGradient, uClouds;
        uniform float uDrift, uStrength;
        void main() {
          vec3 dir = normalize(vDir);
          float height = asin(clamp(dir.y, -1.0, 1.0));
          // The bottom of the gradient is the ground colour, so the horizon sits a little above it.
          vec3 sky = texture2D(uGradient, vec2(0.5, 0.15 + 0.85 * clamp(height / 0.95, -0.17, 1.0))).rgb;
          vec3 horizon = texture2D(uGradient, vec2(0.5, 0.18)).rgb;
          // Taking the angle per pixel leaves a seam in the mipmaps, so the level is fixed.
          float turn = atan(dir.z, dir.x) / 6.2831853 + 0.5 + uDrift;
          float shape = textureLod(uClouds, vec2(turn, clamp(height / 1.08, 0.0, 1.0)), 0.0).g * 2.0 - 1.0;
          shape *= uStrength * smoothstep(-0.01, 0.06, height) * smoothstep(1.05, 0.75, height);
          vec3 lit = mix(sky, mix(horizon, vec3(1.0), 0.45), 0.75) * (0.35 + 0.65 * smoothstep(0.0, 0.35, dot(horizon + sky, vec3(0.33))));
          vec3 color = shape > 0.0 ? mix(sky, max(sky, lit), shape * 0.85) : sky * (1.0 + shape * 0.38);
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );

  constructor() {
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  /** The gradient belongs to the caller, who disposes it. */
  setColors(gradient: THREE.Texture): void {
    this.uniforms.uGradient.value = gradient;
  }

  setArena(arena: ArenaId): void {
    this.uniforms.uStrength.value = 0;
    this.uniforms.uClouds.value?.dispose();
    const clouds = new THREE.TextureLoader().load(`/assets/skies/${arena}.webp`, () => {
      if (this.uniforms.uClouds.value === clouds) this.uniforms.uStrength.value = 1;
    });
    clouds.wrapS = THREE.RepeatWrapping;
    clouds.generateMipmaps = false;
    clouds.minFilter = THREE.LinearFilter;
    this.uniforms.uClouds.value = clouds;
  }

  update(seconds: number): void {
    this.uniforms.uDrift.value = (seconds * 0.0006) % 1;
  }

  dispose(): void {
    this.uniforms.uClouds.value?.dispose();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
