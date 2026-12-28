import * as THREE from 'three';
import type { PlatformState } from './platforms';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { BuiltStructure } from './arenaBuilder';

const cache = new Map<string, Promise<THREE.Group>>();

/** Arena models stay cached for the whole session, so changing arenas never downloads them twice. */
function loadArenaModel(url: string): Promise<THREE.Group> {
  const existing = cache.get(url);
  if (existing) return existing;
  const promise = new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(url)
    .then(({ scene }) => {
      // Signs and street lamps glow with their own colour, whatever the light.
      const glow = new THREE.MeshBasicMaterial({ name: 'Neon', vertexColors: true });
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh && (child.material as THREE.Material).name === 'Neon') child.material = glow;
      });
      return scene;
    })
    .catch((error: unknown) => {
      cache.delete(url);
      throw error;
    });
  cache.set(url, promise);
  return promise;
}

export function showDamageStage(s: BuiltStructure): void {
  s.stages?.forEach((stage, level) => {
    stage.visible = level === s.damageLevel;
  });
}

/**
 * Swaps an arena's primitive buildings, floor and backdrop for its Blender models.
 * Collision, health and collapse keep using the spec, so the match can already be running.
 */
export async function attachArenaModel(
  url: string,
  root: THREE.Group,
  structures: BuiltStructure[],
  platforms: PlatformState[],
  platformGroups: THREE.Group[],
  replaced: THREE.Object3D[],
  reflectiveMaterials: THREE.MeshStandardMaterial[],
  envMap: THREE.Texture | null,
  isDisposed: () => boolean
): Promise<void> {
  const model = await loadArenaModel(url);
  if (isDisposed()) return;

  const take = (name: string, castShadow: boolean): THREE.Object3D => {
    const source = model.getObjectByName(name);
    if (!source) throw new Error(`${url} has no "${name}"`);
    const copy = source.clone();
    copy.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.castShadow = castShadow;
      child.receiveShadow = true;
      const material = child.material as THREE.MeshStandardMaterial;
      if ((material.name === 'Ventana' || material.name === 'Charco') && !reflectiveMaterials.includes(material)) {
        material.envMap = envMap;
        reflectiveMaterials.push(material);
      }
    });
    return copy;
  };

  // Take every piece first: a missing one leaves the primitive arena whole.
  const floor = take('suelo', false);
  const backdrop = take('fondo', false);
  const stillPlatforms = take('plataformas', true);
  const movingPlatforms = platforms.map((p) => (p.spec.model ? take(p.spec.model, true) : null));
  const parts = structures.map((s) => ({
    s,
    stages: [0, 1, 2].map((level) => take(`${s.spec.model}_${level}`, true)),
    rubble: take(`${s.spec.model}_escombros`, true),
  }));

  for (const object of replaced) object.visible = false;
  root.add(floor, backdrop, stillPlatforms);
  movingPlatforms.forEach((model, i) => model && platformGroups[i].add(model));
  for (const { s, stages, rubble } of parts) {
    for (const child of s.pivotGroup.children) child.visible = false;
    for (const child of s.rubbleGroup.children) child.visible = child === s.rubbleBeacon;
    s.pivotGroup.add(...stages);
    s.rubbleGroup.add(rubble);
    s.stages = stages;
    showDamageStage(s);
  }
}
