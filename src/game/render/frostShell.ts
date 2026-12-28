import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const material = new THREE.MeshStandardMaterial({
  color: 0x3fb4e6, emissive: 0x0f6fa8, emissiveIntensity: 0.4, roughness: 0.2, metalness: 0,
  transparent: true, opacity: 0.8, flatShading: true,
});
const blockMaterial = material.clone();
blockMaterial.opacity = 0.34;
blockMaterial.depthWrite = false;

/** A ring of leaning ice crystals at one height of the body. */
function crystalRing(count: number, radius: number, y: number, size: number, turn: number): THREE.BufferGeometry {
  const up = new THREE.Vector3(0, 1, 0);
  return mergeGeometries(Array.from({ length: count }, (_, i) => {
    const angle = turn + (i / count) * Math.PI * 2 + Math.sin(i * 7.3 + turn) * 0.25;
    const length = size * (0.75 + 0.5 * Math.abs(Math.sin(i * 3.1 + turn)));
    const lean = new THREE.Vector3(Math.sin(angle) * 0.62, 1, Math.cos(angle) * 0.62).normalize();
    return new THREE.ConeGeometry(length * 0.2, length, 5, 1)
      .translate(0, length * 0.4, 0)
      .applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, lean))
      .translate(Math.sin(angle) * radius, y, Math.cos(angle) * radius);
  }));
}

const layers = [
  crystalRing(9, 0.82, 0, 0.8, 0),
  mergeGeometries([crystalRing(8, 0.72, 1.15, 0.85, 0.4), crystalRing(6, 0.62, 1.95, 0.75, 1.1)]),
  mergeGeometries([crystalRing(10, 1.25, 0, 1.5, 0.2), crystalRing(7, 1.0, 1.5, 1.2, 0.7), crystalRing(5, 0.55, 2.7, 1.0, 0.3)]),
];
const block = new THREE.IcosahedronGeometry(1, 1).scale(1.45, 1.9, 1.35).translate(0, 1.7, 0);

/** Ice that grows on a rival: one child per frost layer, the last one with the solid block of a frozen rival. */
export function buildFrostShell(): THREE.Group {
  const shell = new THREE.Group();
  layers.forEach((geometry) => shell.add(new THREE.Mesh(geometry, material)));
  shell.children[2].add(new THREE.Mesh(block, blockMaterial));
  shell.visible = false;
  return shell;
}

/** `frost` counts layers and eases, so each layer pops out of the body instead of appearing. */
export function poseFrostShell(shell: THREE.Group, frost: number): void {
  shell.visible = frost > 0.02;
  shell.children.forEach((layer, i) => {
    const grown = THREE.MathUtils.clamp(frost - i, 0, 1);
    layer.visible = grown > 0.02;
    layer.scale.setScalar(0.6 + 0.4 * grown);
  });
}
