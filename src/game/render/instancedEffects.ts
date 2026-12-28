import * as THREE from 'three';

/** Sprites, rings and trails live here: the main camera sees them, water and cube reflections skip them. */
export const EFFECTS_LAYER = 1;

export interface InstancedEffectItem {
  /** Transform holder; it is never added to the scene. */
  mesh: THREE.Object3D;
  color: THREE.Color;
}

/** Draws every item of a list with one call instead of one mesh and one material each. */
export class InstancedEffect {
  public readonly mesh: THREE.InstancedMesh;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly capacity: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // Allocated up front so the shader is compiled once, with instance colours.
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    // Items are spread over the arena, so the shared bounding sphere is meaningless.
    this.mesh.frustumCulled = false;
  }

  public begin(): void {
    this.mesh.count = 0;
  }

  /** Both stay with their owner. */
  public setModel(geometry: THREE.BufferGeometry, material: THREE.Material): void {
    this.mesh.geometry = geometry;
    this.mesh.material = material;
  }

  public push(item: InstancedEffectItem, color = item.color): void {
    if (this.mesh.count >= this.capacity) return;
    item.mesh.updateMatrix();
    this.mesh.setMatrixAt(this.mesh.count, item.mesh.matrix);
    this.mesh.setColorAt(this.mesh.count, color);
    this.mesh.count += 1;
  }

  public commit(): void {
    this.mesh.visible = this.mesh.count > 0;
    if (!this.mesh.visible) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  /** The geometry is shared and stays with its owner. */
  public dispose(): void {
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
