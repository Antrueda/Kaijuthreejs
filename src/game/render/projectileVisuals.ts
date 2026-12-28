import * as THREE from 'three';
import type { KaijuSpecies } from '../types';
import {
  createEnergyMaterial, createIceMaterial, createInkBlobMaterial, createMagmaMaterial, createSeedMaterial,
} from './effectMaterials';
import type { EffectModels } from './effectModels';

type SpeciesId = KaijuSpecies['speciesId'];

/** What a shot leaves behind. `additive` glows; otherwise it is an opaque droplet. */
export interface TrailStyle {
  color: number;
  additive: boolean;
  perSecond: number;
  size: number;
  life: number;
  /** Side speed, and gravity as a fraction of the world's (negative rises). */
  spread: number;
  gravity: number;
  /** Width of the light around the shot; 0 for none. */
  halo: number;
}

export const PROJECTILE_TRAILS: Record<SpeciesId | 'rubble', TrailStyle> = {
  pyroclast: { color: 0xff5a10, additive: true, perSecond: 46, size: 1.5, life: 0.42, spread: 1.6, gravity: -0.12, halo: 4.2 },
  mecha_kong: { color: 0x3fb4ff, additive: true, perSecond: 46, size: 1.1, life: 0.24, spread: 2.6, gravity: 0, halo: 3.6 },
  bramble_titan: { color: 0x6dff4a, additive: true, perSecond: 38, size: 0.75, life: 0.6, spread: 1.7, gravity: 0.06, halo: 2.5 },
  frost_yeti: { color: 0x4fb4f0, additive: true, perSecond: 52, size: 1.0, life: 0.4, spread: 1.1, gravity: 0.08, halo: 2.6 },
  abyss_kraken: { color: 0x12081f, additive: false, perSecond: 46, size: 0.8, life: 0.45, spread: 1.5, gravity: 0.5, halo: 0 },
  cyber_drake: { color: 0x1ae6ff, additive: true, perSecond: 42, size: 0.75, life: 0.2, spread: 0.4, gravity: 0, halo: 1.6 },
  rubble: { color: 0x9a9184, additive: false, perSecond: 16, size: 0.4, life: 0.5, spread: 1.4, gravity: 0.25, halo: 0 },
};

/** Fallback shape while effects.glb loads or if it fails, and the ball of the energy shots. */
const ball = new THREE.SphereGeometry(0.5, 24, 16);

/** The shot looks along +Z, which is where its owner faces. Caller disposes the materials. */
export function createProjectileVisual(
  speciesId: SpeciesId,
  models: EffectModels | null,
  envMap: THREE.Texture | null,
  scale = 1
): THREE.Group {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry | undefined, material: THREE.Material, x: number, y = x, z = x) => {
    const mesh = new THREE.Mesh(geometry ?? ball, material);
    mesh.scale.set(x * scale, y * scale, z * scale);
    group.add(mesh);
  };
  const core = () => new THREE.MeshBasicMaterial({ color: 0xffffff });
  const shape = (name: string) => models?.geometries.get(name);
  switch (speciesId) {
    case 'pyroclast':
      add(shape('penasco'), createMagmaMaterial(models?.atlas ?? null), 2.0);
      break;
    case 'mecha_kong':
      add(ball, core(), 0.5);
      add(ball, createEnergyMaterial(0x1f9dff), 1.5);
      break;
    case 'bramble_titan':
      add(shape('semilla'), createSeedMaterial(), 1.75);
      break;
    case 'frost_yeti':
      add(shape('lanza_hielo'), createIceMaterial(envMap), 3.1);
      break;
    case 'abyss_kraken':
      add(ball, createInkBlobMaterial(envMap), 1.45);
      break;
    case 'cyber_drake':
      add(ball, core(), 0.2, 0.2, 1.1);
      add(ball, createEnergyMaterial(0x00d8ff), 0.7, 0.7, 2.1);
      break;
  }
  return group;
}
