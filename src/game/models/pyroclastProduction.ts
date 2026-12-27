import * as THREE from 'three';

export interface PyroclastProductionMaterials {
  obsidian: THREE.MeshStandardMaterial;
  plate: THREE.MeshStandardMaterial;
  magma: THREE.MeshStandardMaterial;
}

export interface PyroclastProductionOptions {
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  materials: PyroclastProductionMaterials;
  secondaryMotion: Array<{
    group: THREE.Group;
    axis: 'x' | 'y' | 'z';
    amplitude: number;
    frequency: number;
    phase: number;
    baseRotation: number;
    kind?: 'appendage' | 'fur' | 'scale' | 'vine' | 'tentacle' | 'crystal';
  }>;
  disposables: Array<{ dispose: () => void }>;
}

function mesh(
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  castShadow = true,
): THREE.Mesh {
  disposables.push(geometry, material);
  const result = new THREE.Mesh(geometry, material);
  result.castShadow = castShadow;
  result.receiveShadow = true;
  return result;
}

/** A deterministic, gently displaced high-resolution ellipsoid used as the creature's sculpted base form. */
function sculptedEllipsoidGeometry(
  segments = 32,
  rings = 24,
  roughness = 0.018,
  seed = 1,
): THREE.BufferGeometry {
  const geometry = new THREE.SphereGeometry(1, segments, rings);
  const position = geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const noise =
      Math.sin((x * 7.3 + y * 4.1 + z * 5.7) * seed) * 0.42 +
      Math.sin((x * 13.1 - y * 8.7 + z * 9.2) * (seed + 0.37)) * 0.2 +
      Math.cos((x * 17.4 + y * 11.2 - z * 6.8) * (seed + 0.81)) * 0.12;
    const factor = 1 + roughness * noise;
    position.setXYZ(i, x * factor, y * factor, z * factor);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

function addEllipsoid(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  position: THREE.Vector3,
  scale: THREE.Vector3,
  seed = 1,
  segments = 28,
  rings = 20,
): THREE.Mesh {
  const part = mesh(sculptedEllipsoidGeometry(segments, rings, 0.022, seed), material, disposables);
  part.position.copy(position);
  part.scale.copy(scale);
  parent.add(part);
  return part;
}

function addHorn(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  points: THREE.Vector3[],
  radius: number,
): void {
  const curve = new THREE.CatmullRomCurve3(points);
  const horn = mesh(new THREE.TubeGeometry(curve, 18, radius, 7, false), material, disposables);
  parent.add(horn);
  const tip = mesh(new THREE.ConeGeometry(radius * 0.72, radius * 2.2, 7), material, disposables);
  tip.position.copy(points[points.length - 1]);
  tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(1).normalize());
  parent.add(tip);
}

function addClaw(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  position: THREE.Vector3,
  direction: THREE.Vector3,
  length: number,
  radius: number,
): void {
  const claw = mesh(new THREE.ConeGeometry(radius, length, 7), material, disposables);
  claw.position.copy(position).addScaledVector(direction, length * 0.28);
  claw.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
  parent.add(claw);
}

function addFrontArmorScales(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  center: THREE.Vector3,
  radii: THREE.Vector3,
  rows: number,
  columns: number,
  seed: number,
  secondaryMotion: PyroclastProductionOptions['secondaryMotion'],
): void {
  let index = 0;
  for (let row = 0; row < rows; row++) {
    const v = -0.72 + (row / Math.max(1, rows - 1)) * 1.44;
    for (let col = 0; col < columns; col++) {
      const u = -0.88 + (col / Math.max(1, columns - 1)) * 1.76 + (row % 2) * 0.07;
      const inside = Math.max(0.08, 1 - u * u - v * v);
      const normal = new THREE.Vector3(u / radii.x, v / radii.y, Math.sqrt(inside) / radii.z).normalize();
      const point = new THREE.Vector3(
        center.x + u * radii.x,
        center.y + v * radii.y,
        center.z + Math.sqrt(inside) * radii.z,
      );
      const plateGroup = new THREE.Group();
      plateGroup.position.copy(point).addScaledVector(normal, 0.012);
      plateGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      const plate = mesh(new THREE.SphereGeometry(1, 10, 7), material, disposables);
      const variation = ((row * 11 + col * 7 + seed) % 5) * 0.012;
      plate.scale.set(0.105 + variation, 0.075 + variation * 0.45, 0.032);
      plate.rotation.z = ((row + col + seed) % 2 ? 1 : -1) * 0.11;
      plateGroup.add(plate);
      parent.add(plateGroup);
      if (index % 7 === 0) {
        secondaryMotion.push({
          group: plateGroup,
          axis: 'z',
          amplitude: 0.009,
          frequency: 4.6 + (row % 3) * 0.35,
          phase: index * 0.61 + seed,
          baseRotation: plateGroup.rotation.z,
          kind: 'scale',
        });
      }
      index++;
    }
  }
}

function addMagmaVeins(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
): void {
  const paths = [
    [[-0.08, 2.02, 0.53], [-0.18, 1.88, 0.6], [-0.10, 1.72, 0.64], [-0.29, 1.58, 0.59]],
    [[0.04, 2.05, 0.54], [0.17, 1.91, 0.61], [0.11, 1.74, 0.65], [0.29, 1.60, 0.59]],
    [[-0.22, 1.75, 0.63], [-0.38, 1.67, 0.58], [-0.46, 1.52, 0.51]],
    [[0.20, 1.77, 0.63], [0.38, 1.66, 0.58], [0.47, 1.50, 0.5]],
    [[-0.04, 1.51, 0.63], [0.02, 1.39, 0.64], [-0.12, 1.29, 0.59]],
    [[0.06, 1.4, 0.64], [0.2, 1.28, 0.58], [0.15, 1.17, 0.54]],
  ];
  for (const path of paths) {
    const curve = new THREE.CatmullRomCurve3(path.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    parent.add(mesh(new THREE.TubeGeometry(curve, 16, 0.025, 6, false), material, disposables, false));
  }
}

export function buildPyroclastProductionModel(options: PyroclastProductionOptions): {
  jawGroup: THREE.Group;
  tail: THREE.Group;
} {
  const {
    bodyGroup, headGroup, leftArm, rightArm, leftLeg, rightLeg,
    materials, secondaryMotion, disposables,
  } = options;
  const { obsidian, plate, magma } = materials;

  // Preserve the shared rig contract: limbs stay under their dedicated pivots.
  leftLeg.position.set(-0.46, 0, 0);
  rightLeg.position.set(0.46, 0, 0);
  leftArm.position.set(-0.92, 1.9, 0.05);
  rightArm.position.set(0.92, 1.9, 0.05);
  bodyGroup.add(leftLeg, rightLeg, leftArm, rightArm);

  // Body silhouette: a forward-heavy reptilian torso, broad shoulders and a low center of mass.
  addEllipsoid(bodyGroup, obsidian, disposables, new THREE.Vector3(0, 0.98, -0.02), new THREE.Vector3(0.62, 0.36, 0.48), 3);
  addEllipsoid(bodyGroup, obsidian, disposables, new THREE.Vector3(0, 1.53, 0), new THREE.Vector3(0.86, 0.75, 0.58), 5, 40, 28);
  addEllipsoid(bodyGroup, plate, disposables, new THREE.Vector3(0, 1.73, 0.47), new THREE.Vector3(0.69, 0.43, 0.15), 7, 32, 20);
  addEllipsoid(bodyGroup, obsidian, disposables, new THREE.Vector3(0, 2.02, -0.05), new THREE.Vector3(0.72, 0.34, 0.48), 9);
  addMagmaVeins(bodyGroup, magma, disposables);
  addFrontArmorScales(bodyGroup, plate, disposables, new THREE.Vector3(0, 1.55, 0), new THREE.Vector3(0.88, 0.74, 0.59), 5, 9, 2, secondaryMotion);

  // Shoulder armor and neck plates form the jagged silhouette from the concept art.
  for (const side of [-1, 1]) {
    addEllipsoid(bodyGroup, obsidian, disposables, new THREE.Vector3(side * 0.78, 1.99, 0.02), new THREE.Vector3(0.42, 0.39, 0.44), side + 12);
    const pauldron = mesh(new THREE.DodecahedronGeometry(0.42, 1), plate, disposables);
    pauldron.position.set(side * 0.82, 2.13, 0.13);
    pauldron.scale.set(1.05, 0.72, 0.9);
    pauldron.rotation.z = -side * 0.24;
    bodyGroup.add(pauldron);
    addHorn(bodyGroup, plate, disposables, [
      new THREE.Vector3(side * 0.76, 2.27, -0.02),
      new THREE.Vector3(side * 1.02, 2.48, -0.13),
      new THREE.Vector3(side * 1.13, 2.63, -0.31),
    ], 0.075);
  }

  // Heavy digitigrade legs with broad feet and three obsidian talons each.
  for (const [leg, side] of [[leftLeg, -1], [rightLeg, 1]] as const) {
    addEllipsoid(leg, obsidian, disposables, new THREE.Vector3(0, 0.59, -0.01), new THREE.Vector3(0.39, 0.57, 0.39), side * 14);
    addEllipsoid(leg, obsidian, disposables, new THREE.Vector3(0, 0.38, 0.04), new THREE.Vector3(0.30, 0.36, 0.32), side * 15);
    addEllipsoid(leg, plate, disposables, new THREE.Vector3(0, 0.18, 0.31), new THREE.Vector3(0.34, 0.17, 0.43), side * 16);
    for (let toe = -1; toe <= 1; toe++) {
      const x = toe * 0.19;
      addEllipsoid(leg, obsidian, disposables, new THREE.Vector3(x, 0.16, 0.57), new THREE.Vector3(0.105, 0.10, 0.22), toe + side * 4);
      addClaw(leg, plate, disposables, new THREE.Vector3(x, 0.155, 0.72), new THREE.Vector3(0, -0.10, 1), 0.24, 0.075);
    }
    addFrontArmorScales(leg, plate, disposables, new THREE.Vector3(0, 0.57, 0), new THREE.Vector3(0.39, 0.55, 0.36), 3, 4, side + 22, secondaryMotion);
  }

  // Head anatomy: skull, tapered muzzle, cheek armor, brow ridges, horns and a hinged jaw.
  addEllipsoid(headGroup, obsidian, disposables, new THREE.Vector3(0, 0.03, 0.14), new THREE.Vector3(0.43, 0.35, 0.44), 17, 36, 26);
  addEllipsoid(headGroup, plate, disposables, new THREE.Vector3(0, -0.09, 0.43), new THREE.Vector3(0.34, 0.21, 0.34), 18, 28, 18);
  for (const side of [-1, 1]) {
    addEllipsoid(headGroup, obsidian, disposables, new THREE.Vector3(side * 0.34, -0.04, 0.23), new THREE.Vector3(0.19, 0.22, 0.26), side * 18);
    const brow = addEllipsoid(headGroup, plate, disposables, new THREE.Vector3(side * 0.22, 0.20, 0.48), new THREE.Vector3(0.24, 0.085, 0.13), side * 19);
    brow.rotation.z = -side * 0.16;
    addEllipsoid(headGroup, obsidian, disposables, new THREE.Vector3(side * 0.22, 0.08, 0.49), new THREE.Vector3(0.13, 0.115, 0.075), side * 20);
    addHorn(headGroup, plate, disposables, [
      new THREE.Vector3(side * 0.28, 0.23, 0.02),
      new THREE.Vector3(side * 0.40, 0.40, -0.02),
      new THREE.Vector3(side * 0.35, 0.53, -0.16),
    ], 0.075);
    const nostril = mesh(new THREE.SphereGeometry(0.035, 8, 6), magma, disposables, false);
    nostril.position.set(side * 0.12, -0.065, 0.72);
    headGroup.add(nostril);
  }
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.23, 0.31);
  addEllipsoid(jawGroup, plate, disposables, new THREE.Vector3(0, -0.045, 0.12), new THREE.Vector3(0.32, 0.12, 0.25), 23, 26, 16);
  for (let tooth = -2; tooth <= 2; tooth++) {
    const x = tooth * 0.115;
    addClaw(jawGroup, magma, disposables, new THREE.Vector3(x, 0.035, 0.28), new THREE.Vector3(0, 1, 0.18), 0.13, 0.038);
  }
  headGroup.add(jawGroup);

  // Broad arms and fists keep the brawler silhouette while making the limbs organic instead of box-like.
  for (const [arm, side] of [[leftArm, -1], [rightArm, 1]] as const) {
    addEllipsoid(arm, obsidian, disposables, new THREE.Vector3(0, -0.30, 0.02), new THREE.Vector3(0.26, 0.44, 0.30), side * 27);
    addEllipsoid(arm, obsidian, disposables, new THREE.Vector3(0, -0.69, 0.10), new THREE.Vector3(0.29, 0.34, 0.32), side * 28);
    addEllipsoid(arm, plate, disposables, new THREE.Vector3(0, -0.95, 0.22), new THREE.Vector3(0.31, 0.23, 0.32), side * 29);
    for (let digit = -1; digit <= 1; digit++) {
      const x = digit * 0.16;
      addEllipsoid(arm, obsidian, disposables, new THREE.Vector3(x, -1.08, 0.36), new THREE.Vector3(0.10, 0.15, 0.13), digit + side * 30);
      addClaw(arm, plate, disposables, new THREE.Vector3(x, -1.18, 0.43), new THREE.Vector3(0, -0.35, 1), 0.18, 0.06);
    }
    addHorn(arm, plate, disposables, [
      new THREE.Vector3(side * 0.18, -0.26, -0.08),
      new THREE.Vector3(side * 0.30, -0.12, -0.18),
      new THREE.Vector3(side * 0.34, 0.02, -0.24),
    ], 0.055);
  }

  // Curved, segmented tail with a heavier base and a tapered armored tip.
  const tail = new THREE.Group();
  tail.position.set(0, 1.03, -0.46);
  tail.rotation.x = -0.08;
  bodyGroup.add(tail);
  const tailSegments = [
    { p: new THREE.Vector3(0, -0.02, -0.28), s: new THREE.Vector3(0.30, 0.29, 0.42), r: 0.3 },
    { p: new THREE.Vector3(0, -0.10, -0.70), s: new THREE.Vector3(0.23, 0.22, 0.38), r: 0.24 },
    { p: new THREE.Vector3(0.02, -0.18, -1.06), s: new THREE.Vector3(0.16, 0.16, 0.34), r: 0.18 },
    { p: new THREE.Vector3(0.04, -0.25, -1.36), s: new THREE.Vector3(0.08, 0.09, 0.30), r: 0.12 },
  ];
  tailSegments.forEach((segment, index) => {
    const part = addEllipsoid(tail, index === 0 ? obsidian : plate, disposables, segment.p, segment.s, 40 + index);
    part.rotation.x = -0.12 - index * 0.08;
    const ridge = mesh(new THREE.ConeGeometry(segment.r, 0.32 - index * 0.035, 6), index % 2 ? plate : obsidian, disposables);
    ridge.position.set(segment.p.x, segment.p.y + segment.s.y * 0.78, segment.p.z - 0.02);
    ridge.rotation.x = Math.PI;
    tail.add(ridge);
  });
  const tailTip = mesh(new THREE.ConeGeometry(0.14, 0.52, 6), plate, disposables);
  tailTip.position.set(0.04, -0.28, -1.68);
  tailTip.rotation.x = -Math.PI / 2 - 0.1;
  tail.add(tailTip);
  secondaryMotion.push({ group: tail, axis: 'x', amplitude: 0.1, frequency: 2.8, phase: 0.42, baseRotation: tail.rotation.x, kind: 'appendage' });

  // Large dorsal obsidian spikes run from the neck to the tail root.
  const dorsalRows = [
    { x: 0, y: 2.24, z: -0.43, h: 0.52, r: 0.18 },
    { x: 0, y: 1.96, z: -0.52, h: 0.45, r: 0.16 },
    { x: 0, y: 1.66, z: -0.56, h: 0.38, r: 0.14 },
    { x: 0, y: 1.38, z: -0.51, h: 0.31, r: 0.12 },
  ];
  dorsalRows.forEach((spike, index) => {
    const fin = mesh(new THREE.ConeGeometry(spike.r, spike.h, 7), index % 2 ? plate : obsidian, disposables);
    fin.position.set(spike.x, spike.y + spike.h * 0.4, spike.z);
    fin.rotation.x = -0.48;
    bodyGroup.add(fin);
  });

  return { jawGroup, tail };
}
