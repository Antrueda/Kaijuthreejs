import * as THREE from 'three';
import type { ImpactZone } from '../combat/impactReaction';

/** What shows under the skin: `cut` colours the cracks, `burn` the skin around them, `glow` is the light inside. */
interface WoundStyle { cut: number; burn: number; glow: number; grain: [number, number, number]; metal: number }

const WOUNDS: Record<string, WoundStyle> = {
  Pyroclast: { cut: 0xff5a12, burn: 0x120c0a, glow: 2.2, grain: [3, 3, 3], metal: 0 },
  MechaKong: { cut: 0xd9dde2, burn: 0x17130f, glow: 0, grain: [2.2, 9, 2.2], metal: 1 },
  FrostYeti: { cut: 0x12405f, burn: 0x2f4054, glow: 0, grain: [4, 2, 4], metal: 0 },
  BrambleTitan: { cut: 0xe0b070, burn: 0x1d1510, glow: 0, grain: [5, 1.6, 5], metal: 0 },
  CyberDrake: { cut: 0x35e6ff, burn: 0x14171c, glow: 1.6, grain: [2.2, 7, 2.2], metal: 1 },
  AbyssKraken: { cut: 0xc4609c, burn: 0x1c1030, glow: 0, grain: [2.4, 5, 2.4], metal: 0 },
};
/** Parts that give light or are not skin stay clean. */
const NOT_SKIN = /Glow|Eyes|Lava|Energy|Core|Wings|Leaves/;

/**
 * The fight shows on the skin: burnt patches with cracks that open where the kaiju was hit and spread as its
 * damage goes up. Drawn by the shader over the skin at rest, so it needs no textures and follows the body.
 */
export class SkinDamage {
  private readonly taken: Record<ImpactZone, number> = { head: 0, torso: 0, lower: 0 };
  private percent = 0;
  private readonly wear: THREE.IUniform<THREE.Vector3> = { value: new THREE.Vector3() };
  private readonly style: WoundStyle;

  constructor(prefix: string) {
    this.style = WOUNDS[prefix];
  }

  /** `percent` is the damage the kaiju carries now and `zone` where the last blow landed. */
  update(percent: number, zone: ImpactZone): void {
    if (percent === this.percent) return;
    if (percent > this.percent) this.taken[zone] += percent - this.percent;
    else for (const key of ['head', 'torso', 'lower'] as const) this.taken[key] *= percent / this.percent;
    this.percent = percent;
    const wearOf = (key: ImpactZone) => Math.min(1, percent / 300 + this.taken[key] / 100);
    this.wear.value.set(wearOf('lower'), wearOf('torso'), wearOf('head'));
  }

  apply(material: THREE.Material): void {
    if (NOT_SKIN.test(material.name)) return;
    const { cut, burn, glow, grain, metal } = this.style;
    material.customProgramCacheKey = () => 'skin-damage';
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, {
        uWear: this.wear,
        uCut: { value: new THREE.Color(cut) },
        uBurn: { value: new THREE.Color(burn) },
        uGrain: { value: new THREE.Vector3(...grain) },
        uCutLight: { value: new THREE.Vector2(glow, metal) },
      });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vSkinAt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkinAt = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vSkinAt;
          uniform vec3 uWear, uCut, uBurn, uGrain;
          uniform vec2 uCutLight;
          float woundHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
          float woundNoise(vec3 p) {
            vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(mix(woundHash(i), woundHash(i + vec3(1,0,0)), f.x), mix(woundHash(i + vec3(0,1,0)), woundHash(i + vec3(1,1,0)), f.x), f.y),
              mix(mix(woundHash(i + vec3(0,0,1)), woundHash(i + vec3(1,0,1)), f.x), mix(woundHash(i + vec3(0,1,1)), woundHash(i + vec3(1,1,1)), f.x), f.y), f.z);
          }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float wound = 0.0, cut = 0.0;
          float wear = mix(mix(uWear.x, uWear.y, smoothstep(0.9, 1.3, vSkinAt.y)), uWear.z, smoothstep(2.0, 2.4, vSkinAt.y));
          if (wear > 0.01) {
            vec3 at = vSkinAt + 17.0;
            float patchy = woundNoise(at * 2.1) * 0.65 + woundNoise(at * 6.3) * 0.35;
            float edge = mix(0.82, 0.37, wear);
            wound = smoothstep(edge, edge + 0.12, patchy);
            // Slanted so that the marks read as claws and tears, not as rings around the body.
            vec3 along = vec3(at.x + at.y * 0.35, at.y - at.x * 0.55, at.z) * uGrain;
            float line = abs(woundNoise(along) + 0.35 * woundNoise(along * 2.7) - 0.67);
            cut = smoothstep(0.045, 0.012, line) * smoothstep(edge - 0.02, edge + 0.08, patchy);
            diffuseColor.rgb = mix(diffuseColor.rgb, uBurn, wound * 0.75);
            diffuseColor.rgb = mix(diffuseColor.rgb, uCut, cut);
          }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.95, wound * 0.8), 0.4, cut * uCutLight.y);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = totalEmissiveRadiance * (1.0 - 0.5 * wound) + uCut * uCutLight.x * cut;');
    };
  }
}
