import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ArenaId } from '../types';

/** Pieces of effects.glb, all about one unit long and sharing one rock/concrete atlas. */
export interface EffectModels {
  geometries: ReadonlyMap<string, THREE.BufferGeometry>;
  atlas: THREE.MeshStandardMaterial;
  /** The explosive barrel, standing on the floor. */
  barrel: THREE.Mesh;
}

interface DebrisSet {
  /** Large pieces that bounce and stay on the floor. */
  chunks: [string, string, string];
  /** Small pieces of a burst. */
  shards: [string, string];
  /** The one a kaiju lifts and throws. */
  boulder: string;
  tint: number;
}

const rock = (tint: number): DebrisSet => ({
  chunks: ['roca_0', 'roca_1', 'roca_2'], shards: ['roca_1', 'roca_2'], boulder: 'penasco', tint,
});
const concrete = (tint: number): DebrisSet => ({
  chunks: ['hormigon_0', 'hormigon_1', 'hormigon_2'], shards: ['hormigon_1', 'hormigon_3'], boulder: 'hormigon_0', tint,
});

export const DEBRIS_BY_ARENA: Record<ArenaId, DebrisSet> = {
  city: concrete(0xb4b9be),
  harbor: concrete(0xa3adb6),
  beach: rock(0xe6cfa6),
  mountains: rock(0xbcc8d6),
  farm: rock(0xc4a986),
  volcano: rock(0x75625e),
};

let models: Promise<EffectModels> | null = null;

export function loadEffectModels(): Promise<EffectModels> {
  const loader = new GLTFLoader();
  models ??= Promise.all([loader.loadAsync('/assets/effects/effects.glb'), loader.loadAsync('/assets/effects/barrel.glb')])
    .then(([{ scene }, { scene: barrelScene }]) => {
      const geometries = new Map<string, THREE.BufferGeometry>();
      let atlas: THREE.MeshStandardMaterial | null = null;
      scene.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        geometries.set(child.name, child.geometry);
        if (child.material.name === 'Escombro') atlas = child.material;
      });
      if (!atlas) throw new Error('effects.glb has no "Escombro" material');
      return { geometries, atlas, barrel: barrelScene.getObjectByName('Barrel_01') as THREE.Mesh };
    })
    .catch((error: unknown) => {
      models = null;
      throw error;
    });
  return models;
}

export function getEffectGeometry(source: EffectModels, name: string): THREE.BufferGeometry {
  const geometry = source.geometries.get(name);
  if (!geometry) throw new Error(`effects.glb has no "${name}"`);
  return geometry;
}
