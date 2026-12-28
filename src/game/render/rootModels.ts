import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const material = new THREE.MeshStandardMaterial({
  color: 0x3a2618, emissive: 0x0b2e16, emissiveIntensity: 0.3, roughness: 0.9, metalness: 0, flatShading: true,
});

/** A knotty root through `points`, thick at the start and sharp at the end. */
function root(points: THREE.Vector3[], radius: number, segments = 9): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const sides = 5;
  const tube = new THREE.TubeGeometry(curve, segments, radius, sides);
  const position = tube.attributes.position;
  const point = new THREE.Vector3();
  const centre = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const ring = Math.floor(i / (sides + 1));
    curve.getPointAt(ring / segments, centre);
    point.fromBufferAttribute(position, i).sub(centre)
      .multiplyScalar(Math.max(0.03, 1 - ring / segments) * (1 + 0.2 * Math.sin(ring * 2.3 + (i % (sides + 1)))))
      .add(centre);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  tube.computeVertexNormals();
  return tube;
}

const around = (angle: number, radius: number, y: number): THREE.Vector3 =>
  new THREE.Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius);

/** Roots that climb around the legs and waist of a caught rival. */
const cage = mergeGeometries(Array.from({ length: 6 }, (_, i) => {
  const start = (i / 6) * Math.PI * 2;
  const turn = i % 2 ? 1 : -1;
  return root([
    around(start, 1.7, -0.15), around(start + turn * 0.35, 1.25, 0.35), around(start + turn * 1.0, 1.0, 0.9),
    around(start + turn * 1.8, 0.92, 1.4), around(start + turn * 2.5, 0.8, 1.75 + (i % 3) * 0.25),
  ], 0.19, 12);
}));

/** Roots that spread over the ground from the feet of a planted Bramble Titan. */
const spread = mergeGeometries(Array.from({ length: 11 }, (_, i) => {
  const angle = (i / 11) * Math.PI * 2 + Math.sin(i * 5.1) * 0.16;
  const reach = 2.1 + 0.7 * Math.abs(Math.sin(i * 2.7));
  return root([
    around(angle, 0.5, 0.2), around(angle + 0.12, reach * 0.45, 0.22), around(angle - 0.08, reach * 0.75, 0.08), around(angle + 0.1, reach, -0.03),
  ], 0.13);
}));

/** A bunch of pointed roots bursting out of the ground. */
export const rootSpikeGeometry = mergeGeometries(Array.from({ length: 5 }, (_, i) => {
  const angle = i * 2.4;
  const lean = i === 0 ? 0.12 : 0.5;
  const height = i === 0 ? 2.3 : 1.1 + 0.5 * Math.abs(Math.sin(i * 3.3));
  return root([
    around(angle, 0.16 * i * 0.6, -0.4), around(angle, lean * 0.5 + 0.1 * i * 0.4, height * 0.45), around(angle + 0.5, lean + 0.05 * i, height),
  ], i === 0 ? 0.3 : 0.2, 6);
}));
export const rootMaterial = material;

/** Two children that ride on a fighter: the grip of a caught rival and the roots of a planted Bramble Titan. */
export function buildRootShell(): THREE.Group {
  const shell = new THREE.Group();
  shell.add(new THREE.Mesh(cage, material), new THREE.Mesh(spread, material));
  shell.visible = false;
  return shell;
}

/** Both values ease from 0 to 1. */
export function poseRootShell(shell: THREE.Group, snared: number, planted: number): void {
  const [grip, base] = shell.children;
  grip.visible = snared > 0.02;
  base.visible = planted > 0.02;
  shell.visible = grip.visible || base.visible;
  grip.scale.set(1.75 - 0.35 * snared, Math.max(0.02, 1.15 * snared), 1.75 - 0.35 * snared);
  base.scale.set(Math.max(0.02, planted), 0.4 + 0.6 * planted, Math.max(0.02, planted));
}
