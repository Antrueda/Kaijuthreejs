import * as THREE from 'three';
import type { ImpactZone } from './impactReaction';
import type { KaijuWorldHurtVolume } from './impactContact';

export interface ImpactDebugVolumeDefinition {
  zone: ImpactZone;
  center: THREE.Vector3;
  radius: THREE.Vector3;
  color: number;
}

export interface ImpactDebugRig {
  volumesGroup: THREE.Group;
  contactGroup: THREE.Group;
  volumes: THREE.Mesh[];
  anatomyVolumesGroup: THREE.Group;
  anatomyVolumes: THREE.Mesh[];
  marker: THREE.Mesh;
  normalArrow: THREE.ArrowHelper;
}

const SPECIES_SCALE: Record<string, THREE.Vector3> = {
  pyroclast: new THREE.Vector3(1.06, 1.02, 1.05),
  mecha_kong: new THREE.Vector3(1.12, 1.02, 1.08),
  bramble_titan: new THREE.Vector3(1.1, 1.06, 1.04),
  cyber_drake: new THREE.Vector3(0.92, 1.05, 1.02),
  frost_yeti: new THREE.Vector3(1.14, 1.04, 1.08),
  abyss_kraken: new THREE.Vector3(1.08, 1.08, 1.12),
};

export const IMPACT_DEBUG_VOLUMES: ImpactDebugVolumeDefinition[] = [
  { zone: 'head', center: new THREE.Vector3(0, 2.72, 0.04), radius: new THREE.Vector3(0.48, 0.46, 0.5), color: 0x4ade80 },
  { zone: 'torso', center: new THREE.Vector3(0, 1.48, 0), radius: new THREE.Vector3(0.76, 0.72, 0.62), color: 0xfbbf24 },
  { zone: 'lower', center: new THREE.Vector3(0, 0.68, 0), radius: new THREE.Vector3(0.59, 0.58, 0.58), color: 0x38bdf8 },
];

export function createImpactDebugRig(
  root: THREE.Group,
  scene: THREE.Scene,
  bodyGroup: THREE.Group,
  speciesId: string,
): ImpactDebugRig {
  const volumesGroup = new THREE.Group();
  volumesGroup.name = 'impact-debug-volumes';
  root.add(volumesGroup);

  const speciesScale = SPECIES_SCALE[speciesId] ?? new THREE.Vector3(1, 1, 1);
  const volumes = IMPACT_DEBUG_VOLUMES.map((definition) => {
    const material = new THREE.MeshBasicMaterial({
      color: definition.color,
      wireframe: true,
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), material);
    mesh.name = `hurt-volume-${definition.zone}`;
    mesh.renderOrder = 1001;
    mesh.scale.set(
      definition.radius.x * speciesScale.x * bodyGroup.scale.x,
      definition.radius.y * speciesScale.y * bodyGroup.scale.y,
      definition.radius.z * speciesScale.z * bodyGroup.scale.z,
    );
    mesh.position.set(
      bodyGroup.position.x + definition.center.x * bodyGroup.scale.x,
      bodyGroup.position.y + definition.center.y * bodyGroup.scale.y,
      bodyGroup.position.z + definition.center.z * bodyGroup.scale.z,
    );
    volumesGroup.add(mesh);
    return mesh;
  });

  // Animated appendage hurt volumes are drawn in world space so each debug
  // ellipsoid follows the exact arm/leg/tail/wing/tentacle pivot sampled by combat.
  const anatomyVolumesGroup = new THREE.Group();
  anatomyVolumesGroup.name = 'impact-debug-anatomy-volumes';
  anatomyVolumesGroup.visible = false;
  scene.add(anatomyVolumesGroup);
  const anatomyVolumes: THREE.Mesh[] = [];
  for (let i = 0; i < 24; i++) {
    const material = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: 0.88,
      depthTest: false,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 9), material);
    mesh.name = `hurt-volume-appendage-${i}`;
    mesh.renderOrder = 1002;
    mesh.visible = false;
    anatomyVolumesGroup.add(mesh);
    anatomyVolumes.push(mesh);
  }

  // Contact markers live in world space, so knockback does not make the marker
  // slide along with the victim after the actual impact has happened.
  const contactGroup = new THREE.Group();
  contactGroup.name = 'impact-debug-contact';
  contactGroup.visible = false;
  scene.add(contactGroup);
  const markerMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    depthTest: false,
    depthWrite: false,
  });
  const marker = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), markerMaterial);
  marker.name = 'impact-contact-point';
  marker.renderOrder = 1010;
  contactGroup.add(marker);

  const normalArrow = new THREE.ArrowHelper(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(),
    0.9,
    0xffffff,
    0.24,
    0.14,
  );
  normalArrow.name = 'impact-contact-normal';
  normalArrow.line.renderOrder = 1010;
  normalArrow.cone.renderOrder = 1010;
  const arrowMaterials = [normalArrow.line.material, normalArrow.cone.material];
  for (const entry of arrowMaterials) {
    const materials = Array.isArray(entry) ? entry : [entry];
    for (const material of materials) {
      material.depthTest = false;
      material.depthWrite = false;
    }
  }
  contactGroup.add(normalArrow);

  updateImpactDebugVolumes({ volumesGroup, contactGroup, volumes, anatomyVolumesGroup, anatomyVolumes, marker, normalArrow }, bodyGroup, speciesId);
  return { volumesGroup, contactGroup, volumes, anatomyVolumesGroup, anatomyVolumes, marker, normalArrow };
}

export function updateImpactDebugVolumes(
  debugRig: ImpactDebugRig,
  bodyGroup: THREE.Group,
  speciesId: string,
): void {
  const speciesScale = SPECIES_SCALE[speciesId] ?? new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < debugRig.volumes.length; i++) {
    const definition = IMPACT_DEBUG_VOLUMES[i];
    const mesh = debugRig.volumes[i];
    mesh.position.set(
      bodyGroup.position.x + definition.center.x * bodyGroup.scale.x,
      bodyGroup.position.y + definition.center.y * bodyGroup.scale.y,
      bodyGroup.position.z + definition.center.z * bodyGroup.scale.z,
    );
    mesh.scale.set(
      definition.radius.x * speciesScale.x * bodyGroup.scale.x,
      definition.radius.y * speciesScale.y * bodyGroup.scale.y,
      definition.radius.z * speciesScale.z * bodyGroup.scale.z,
    );
  }
}

export function setImpactDebugVisible(debugRig: ImpactDebugRig, visible: boolean): void {
  debugRig.volumesGroup.visible = visible;
  debugRig.anatomyVolumesGroup.visible = visible;
  if (!visible) debugRig.contactGroup.visible = false;
}

export function updateImpactDebugAnatomyVolumes(
  debugRig: ImpactDebugRig,
  hurtVolumes: readonly KaijuWorldHurtVolume[],
): void {
  const hasAnimatedHeadVolume = hurtVolumes.some((volume) => volume.part === 'head');
  if (debugRig.volumes[0]) debugRig.volumes[0].visible = !hasAnimatedHeadVolume;
  for (let i = 0; i < debugRig.anatomyVolumes.length; i++) {
    const mesh = debugRig.anatomyVolumes[i];
    const volume = hurtVolumes[i];
    if (!volume) {
      mesh.visible = false;
      continue;
    }
    mesh.visible = true;
    mesh.position.set(volume.center.x, volume.center.y, volume.center.z);
    mesh.scale.set(volume.radius.x, volume.radius.y, volume.radius.z);
    mesh.quaternion.set(volume.quaternion.x, volume.quaternion.y, volume.quaternion.z, volume.quaternion.w);
    const color = volume.zone === 'head' ? 0x4ade80 : volume.zone === 'torso' ? 0xfbbf24 : 0x38bdf8;
    (mesh.material as THREE.MeshBasicMaterial).color.setHex(color);
    mesh.name = `hurt-volume-${volume.part}`;
  }
}

export function setImpactDebugContact(
  debugRig: ImpactDebugRig,
  point: THREE.Vector3,
  normal: THREE.Vector3,
  zone: ImpactZone,
): void {
  const color = zone === 'head' ? 0x4ade80 : zone === 'torso' ? 0xfbbf24 : 0x38bdf8;
  debugRig.contactGroup.visible = true;
  debugRig.marker.position.copy(point);
  (debugRig.marker.material as THREE.MeshBasicMaterial).color.setHex(color);
  debugRig.normalArrow.position.copy(point);
  debugRig.normalArrow.setDirection(normal.clone().normalize());
  debugRig.normalArrow.setColor(color);
}

export function disposeImpactDebugRig(debugRig: ImpactDebugRig): void {
  debugRig.volumesGroup.parent?.remove(debugRig.volumesGroup);
  debugRig.anatomyVolumesGroup.parent?.remove(debugRig.anatomyVolumesGroup);
  debugRig.contactGroup.parent?.remove(debugRig.contactGroup);
  for (const mesh of debugRig.volumes) {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
  for (const mesh of debugRig.anatomyVolumes) {
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
  debugRig.marker.geometry.dispose();
  (debugRig.marker.material as THREE.Material).dispose();
  debugRig.normalArrow.line.geometry.dispose();
  const lineMaterials = Array.isArray(debugRig.normalArrow.line.material)
    ? debugRig.normalArrow.line.material
    : [debugRig.normalArrow.line.material];
  const coneMaterials = Array.isArray(debugRig.normalArrow.cone.material)
    ? debugRig.normalArrow.cone.material
    : [debugRig.normalArrow.cone.material];
  lineMaterials.forEach((material) => material.dispose());
  debugRig.normalArrow.cone.geometry.dispose();
  coneMaterials.forEach((material) => material.dispose());
}
