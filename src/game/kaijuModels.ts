import * as THREE from 'three';
import { createClearcoatFlakeMaterial } from './shaders';
import { KaijuSpecies } from './types';
import { buildPyroclastProductionModel } from './models/pyroclastProduction';


interface PyroclastSurfaceTextureSet {
  obsidianColor: THREE.Texture;
  obsidianNormal: THREE.Texture;
  obsidianRoughness: THREE.Texture;
  obsidianEmissive: THREE.Texture;
  basaltColor: THREE.Texture;
  basaltNormal: THREE.Texture;
  basaltRoughness: THREE.Texture;
}

// Shared, image-backed maps are loaded once and intentionally outlive individual
// fighter rigs; each rig owns its materials, while these GPU textures are shared.
let pyroclastSurfaceTextureSet: PyroclastSurfaceTextureSet | null = null;
function getPyroclastSurfaceTextures(): PyroclastSurfaceTextureSet {
  if (pyroclastSurfaceTextureSet) return pyroclastSurfaceTextureSet;
  const loader = new THREE.TextureLoader();
  const load = (file: string, color = false): THREE.Texture => {
    const texture = loader.load(`/assets/kaiju/pyroclast/textures/${file}`);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  pyroclastSurfaceTextureSet = {
    obsidianColor: load('obsidian_basecolor.png', true),
    obsidianNormal: load('obsidian_normal.png'),
    obsidianRoughness: load('obsidian_roughness.png'),
    obsidianEmissive: load('obsidian_emissive.png', true),
    basaltColor: load('basalt_basecolor.png', true),
    basaltNormal: load('basalt_normal.png'),
    basaltRoughness: load('basalt_roughness.png'),
  };
  return pyroclastSurfaceTextureSet;
}

export interface SecondaryRigMotion {
  group: THREE.Group;
  axis: 'x' | 'y' | 'z';
  amplitude: number;
  frequency: number;
  phase: number;
  baseRotation: number;
  kind?: 'appendage' | 'fur' | 'scale' | 'vine' | 'tentacle' | 'crystal';
}

export interface FacialBrowRig {
  group: THREE.Group;
  side: number;
  baseY: number;
}

export interface KaijuRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group | null;
  expressionEyes: THREE.Mesh[];
  expressionEyeMaterials: THREE.MeshStandardMaterial[];
  expressionBrows: FacialBrowRig[];
  expressionAccentColor: number;
  secondaryMotion: SecondaryRigMotion[];
  tentacleJoints: THREE.Group[][];
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  tail: THREE.Group | null;
  wings: THREE.Group | null;
  shieldMesh: THREE.Mesh;
  parryRing: THREE.Mesh;
  attackFlash: THREE.Mesh;
  heavyChargeAura: THREE.Mesh;
  recoveryAura: THREE.Mesh;
  grabArrow: THREE.Group;
  hitFlashMaterials: THREE.MeshStandardMaterial[];
  reflectiveMaterials: THREE.MeshPhysicalMaterial[];
  baseEmissiveColors: number[];
  baseReflectiveEnvIntensities: number[];
  disposables: Array<{ dispose: () => void }>;
}

function addFurTufts(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  center: THREE.Vector3,
  count: number,
  spread: THREE.Vector3,
  seed = 1,
  secondaryMotion?: SecondaryRigMotion[],
  motionStride = 4,
): void {
  // Lightweight, individually visible fur clumps. Their varied lean and length
  // break up the old smooth primitive silhouette without requiring a particle system.
  for (let i = 0; i < count; i++) {
    const a = i * 2.399963 + seed * 0.71;
    const v = ((i * 37 + seed * 13) % 101) / 100;
    const tuft = trackMesh(
      new THREE.ConeGeometry(0.045 + v * 0.035, 0.22 + v * 0.2, 5),
      material,
      disposables,
      true,
      true
    );
    const tuftPosition = new THREE.Vector3(
      center.x + Math.cos(a) * spread.x * (0.35 + v * 0.65),
      center.y + Math.sin(a * 1.7) * spread.y * (0.35 + v * 0.65),
      center.z + Math.sin(a) * spread.z * (0.35 + v * 0.65)
    );
    const tuftRotation = new THREE.Euler(0.25 + Math.sin(a) * 0.5, a, Math.cos(a) * 0.55);
    if (secondaryMotion && i % Math.max(1, motionStride) === 0) {
      // Only a bounded subset of clumps receives its own pivot. This gives the
      // Yeti visible fur lag without creating a per-strand simulation.
      const pivot = new THREE.Group();
      pivot.position.copy(tuftPosition);
      pivot.rotation.copy(tuftRotation);
      tuft.position.set(0, 0, 0);
      pivot.add(tuft);
      parent.add(pivot);
      secondaryMotion.push({
        group: pivot, axis: 'z', amplitude: 0.025 + v * 0.018,
        frequency: 3.4 + v * 2.2, phase: a + seed, baseRotation: 0, kind: 'fur',
      });
    } else {
      tuft.position.copy(tuftPosition);
      tuft.rotation.copy(tuftRotation);
      parent.add(tuft);
    }
  }
}

function addScalePlates(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  rows: number,
  columns: number,
  width: number,
  height: number,
  z: number,
  yStart: number,
  seed = 0,
  secondaryMotion?: SecondaryRigMotion[],
  motionStride = 5,
): void {
  // Overlapping flattened plates create a readable reptilian scale pattern.
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const offset = row % 2 ? width * 0.48 : 0;
      const plate = trackMesh(
        new THREE.SphereGeometry(1, 7, 5),
        material,
        disposables,
        true,
        true
      );
      plate.scale.set(width * (0.28 + ((row + col + seed) % 3) * 0.035), height, 0.045);
      const platePosition = new THREE.Vector3(
        -width * (columns - 1) * 0.5 + col * width + offset,
        yStart - row * height * 1.55,
        z,
      );
      const plateRotation = ((col + row + seed) % 2 ? 1 : -1) * 0.12;
      if (secondaryMotion && (row * columns + col) % Math.max(1, motionStride) === 0) {
        const pivot = new THREE.Group();
        pivot.position.copy(platePosition);
        plate.position.set(0, 0, 0);
        plate.rotation.z = plateRotation;
        pivot.add(plate);
        parent.add(pivot);
        secondaryMotion.push({
          group: pivot, axis: 'z', amplitude: 0.012 + ((row + col + seed) % 3) * 0.004,
          frequency: 5.2 + (row % 2) * 0.8, phase: (row * columns + col) * 0.71 + seed,
          baseRotation: 0, kind: 'scale',
        });
      } else {
        plate.position.copy(platePosition);
        plate.rotation.z = plateRotation;
        parent.add(plate);
      }
    }
  }
}

function addCurvedTentacle(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  position: THREE.Vector3,
  side: number,
  phase: number
): THREE.Group[] {
  // Three nested pivots create a genuinely articulated tentacle rather than
  // rotating one rigid curved tube. Each link carries its own suckers.
  const root = new THREE.Group();
  root.position.copy(position);
  root.rotation.y = phase * 0.08;
  parent.add(root);
  const joints: THREE.Group[] = [root];
  const lengths = [0.38, 0.34, 0.3];
  let cursor = root;
  const suckerGeo = new THREE.SphereGeometry(0.064, 8, 6);

  lengths.forEach((length, index) => {
    const segment = trackMesh(
      new THREE.CylinderGeometry(0.075 - index * 0.012, 0.09 - index * 0.012, length, 8),
      material,
      disposables,
      false,
      true
    );
    segment.position.set(0, -length * 0.5, 0);
    cursor.add(segment);

    for (let row = 0; row < 2; row++) {
      const sucker = trackMesh(suckerGeo.clone(), material, disposables, false, false);
      sucker.scale.set(1.1, 0.28, 1.25);
      sucker.position.set(side * (0.074 - index * 0.01), -length * (0.34 + row * 0.34), 0.035);
      cursor.add(sucker);
    }

    if (index < lengths.length - 1) {
      const next = new THREE.Group();
      next.position.set(side * (0.045 + index * 0.025), -length, 0.015);
      cursor.add(next);
      joints.push(next);
      cursor = next;
    }
  });
  return joints;
}

function createArticulatedJaw(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  position: THREE.Vector3,
  size: THREE.Vector3,
  fangMaterial?: THREE.Material
): THREE.Group {
  const jaw = new THREE.Group();
  jaw.position.copy(position);
  const plate = trackMesh(new THREE.BoxGeometry(size.x, size.y, size.z), material, disposables, true, true);
  plate.position.set(0, -size.y * 0.22, size.z * 0.42);
  jaw.add(plate);
  if (fangMaterial) {
    const fangGeometry = new THREE.ConeGeometry(0.045, 0.16, 5);
    for (const side of [-1, 1]) {
      const fang = trackMesh(fangGeometry.clone(), fangMaterial, disposables, false, false);
      fang.position.set(side * size.x * 0.28, size.y * 0.05, size.z * 0.78);
      fang.rotation.x = Math.PI;
      jaw.add(fang);
    }
  }
  parent.add(jaw);
  return jaw;
}

function addVineWrap(
  parent: THREE.Group,
  material: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  side: number,
  secondaryMotion?: SecondaryRigMotion[],
): void {
  const vineGroup = new THREE.Group();
  parent.add(vineGroup);
  if (secondaryMotion) secondaryMotion.push({ group: vineGroup, axis: 'z', amplitude: 0.018, frequency: 2.2, phase: side * 0.7, baseRotation: 0, kind: 'vine' });
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const angle = t * Math.PI * 3.2 + side * 0.5;
    points.push(new THREE.Vector3(Math.cos(angle) * 0.22, -0.12 - t * 1.02, 0.12 + Math.sin(angle) * 0.18));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const vine = trackMesh(new THREE.TubeGeometry(curve, 32, 0.045, 5, false), material, disposables, true, true);
  vineGroup.add(vine);

  const thornGeo = new THREE.ConeGeometry(0.07, 0.2, 5);
  [0.22, 0.54, 0.82].forEach((t, index) => {
    const thorn = trackMesh(thornGeo.clone(), material, disposables);
    thorn.position.copy(curve.getPointAt(t));
    thorn.rotation.set(0.25, index * 1.7, side > 0 ? -0.55 : 0.55);
    vineGroup.add(thorn);
  });
}

function trackMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  castShadow = true,
  receiveShadow = true
): THREE.Mesh {
  disposables.push(geo, mat);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  return mesh;
}

export function buildKaijuRig(species: KaijuSpecies, envMap: THREE.Texture | null = null): KaijuRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.4, 0);
  bodyGroup.add(headGroup);
  let jawGroup: THREE.Group | null = null;
  const secondaryMotion: SecondaryRigMotion[] = [];
  const tentacleJoints: THREE.Group[][] = [];
  const expressionEyes: THREE.Mesh[] = [];
  const expressionEyeMaterials: THREE.MeshStandardMaterial[] = [];
  const expressionBrows: FacialBrowRig[] = [];

  // Per-species facial lighting follows each concept-art palette. The actual eye
  // shapes remain species-authored; these small lenses add readable expression.
  const faceConfig: Record<KaijuSpecies['speciesId'], { x: number; y: number; z: number; accent: number }> = {
    pyroclast: { x: 0.22, y: 0.08, z: 0.675, accent: 0xff5a24 },
    mecha_kong: { x: 0.18, y: 0.02, z: 0.675, accent: 0x59eaff },
    bramble_titan: { x: 0.20, y: 0.06, z: 0.585, accent: 0x9bfa55 },
    cyber_drake: { x: 0.13, y: 0.14, z: 0.465, accent: 0x49eeff },
    frost_yeti: { x: 0.22, y: 0.10, z: 0.625, accent: 0xa7edff },
    abyss_kraken: { x: 0.22, y: -0.02, z: 0.545, accent: 0x50f0e7 },
  };
  const expressionAccentColor = faceConfig[species.speciesId].accent;

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  let tail: THREE.Group | null = null;
  let wings: THREE.Group | null = null;

  const disposables: Array<{ dispose: () => void }> = [];
  const hitFlashMaterials: THREE.MeshStandardMaterial[] = [];
  const reflectiveMaterials: THREE.MeshPhysicalMaterial[] = [];

  const registerMat = <T extends THREE.MeshStandardMaterial>(mat: T): T => {
    hitFlashMaterials.push(mat);
    if (mat instanceof THREE.MeshPhysicalMaterial) {
      reflectiveMaterials.push(mat);
    }
    return mat;
  };

  if (species.speciesId === 'pyroclast') {
    const surfaceTextures = getPyroclastSurfaceTextures();
    const obsidianMat = registerMat(
      createClearcoatFlakeMaterial({
        // The generated albedo already carries the charcoal/obsidian palette.
        color: 0xffffff,
        roughness: 0.78,
        metalness: 0.34,
        clearcoat: 0.82,
        clearcoatRoughness: 0.2,
        flakeScale: 30,
        flakeIntensity: 0.34,
        flakeColor: 0xff8744,
        map: surfaceTextures.obsidianColor,
        normalMap: surfaceTextures.obsidianNormal,
        roughnessMap: surfaceTextures.obsidianRoughness,
        emissiveMap: surfaceTextures.obsidianEmissive,
        emissive: 0xffffff,
        emissiveIntensity: 1.25,
        envMap,
        envMapIntensity: 1.05,
      })
    );
    const plateMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0xffffff,
        roughness: 0.68,
        metalness: 0.42,
        clearcoat: 0.92,
        clearcoatRoughness: 0.15,
        flakeScale: 34,
        flakeIntensity: 0.42,
        flakeColor: 0xffa24a,
        map: surfaceTextures.basaltColor,
        normalMap: surfaceTextures.basaltNormal,
        roughnessMap: surfaceTextures.basaltRoughness,
        envMap,
        envMapIntensity: 1.2,
      })
    );
    const magmaMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xff6418,
        emissive: 0xff3b08,
        emissiveIntensity: 2.0,
        roughness: 0.28,
        metalness: 0.08,
      })
    );

    const productionModel = buildPyroclastProductionModel({
      bodyGroup,
      headGroup,
      leftArm,
      rightArm,
      leftLeg,
      rightLeg,
      materials: { obsidian: obsidianMat, plate: plateMat, magma: magmaMat },
      secondaryMotion,
      disposables,
    });
    jawGroup = productionModel.jawGroup;
    tail = productionModel.tail;
  } else if (species.speciesId === 'mecha_kong') {
    const steelMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0x677688,
        roughness: 0.22,
        metalness: 0.92,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        flakeScale: 34,
        flakeIntensity: 0.46,
        flakeColor: 0x7ce8ff,
        envMap,
        envMapIntensity: 1.45,
      })
    );
    const darkFrameMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x222832,
        roughness: 0.55,
        metalness: 0.65,
      })
    );
    const energyMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x26a6ff,
        emissive: 0x1688ff,
        emissiveIntensity: 1.75,
        roughness: 0.2,
        metalness: 0.1,
      })
    );

    const legGeo = new THREE.BoxGeometry(0.46, 0.85, 0.54);
    const lLeg = trackMesh(legGeo, darkFrameMat, disposables);
    lLeg.position.set(0, 0.425, 0);
    leftLeg.position.set(-0.48, 0, 0);
    leftLeg.add(lLeg);
    bodyGroup.add(leftLeg);

    const rLeg = trackMesh(legGeo.clone(), darkFrameMat, disposables);
    rLeg.position.set(0, 0.425, 0);
    rightLeg.position.set(0.48, 0, 0);
    rightLeg.add(rLeg);
    bodyGroup.add(rightLeg);

    const chest = trackMesh(new THREE.BoxGeometry(1.56, 1.24, 1.12), steelMat, disposables);
    chest.position.set(0, 1.44, 0.05);
    bodyGroup.add(chest);

    const waist = trackMesh(new THREE.CylinderGeometry(0.48, 0.54, 0.4, 10), darkFrameMat, disposables);
    waist.position.set(0, 0.9, 0);
    bodyGroup.add(waist);

    const reactor = trackMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16), energyMat, disposables, false);
    reactor.rotation.x = Math.PI / 2;
    reactor.position.set(0, 1.56, 0.62);
    bodyGroup.add(reactor);
    const chestRivetGeo = new THREE.SphereGeometry(0.055, 8, 6);
    for (const side of [-1, 1]) {
      for (const y of [1.12, 1.78]) {
        const rivet = trackMesh(chestRivetGeo.clone(), energyMat, disposables, false);
        rivet.position.set(side * 0.58, y, 0.61);
        bodyGroup.add(rivet);
      }
    }

    const pylonGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.72, 8);
    const lPylon = trackMesh(pylonGeo, steelMat, disposables);
    lPylon.position.set(-0.62, 2.28, -0.18);
    const lCoil = trackMesh(new THREE.TorusGeometry(0.2, 0.055, 8, 16), energyMat, disposables, false);
    lCoil.rotation.x = Math.PI / 2;
    lCoil.position.set(-0.62, 2.48, -0.18);
    bodyGroup.add(lPylon, lCoil);

    const rPylon = trackMesh(pylonGeo.clone(), steelMat, disposables);
    rPylon.position.set(0.62, 2.28, -0.18);
    const rCoil = trackMesh(new THREE.TorusGeometry(0.2, 0.055, 8, 16), energyMat, disposables, false);
    rCoil.rotation.x = Math.PI / 2;
    rCoil.position.set(0.62, 2.48, -0.18);
    bodyGroup.add(rPylon, rCoil);

    const head = trackMesh(new THREE.BoxGeometry(0.76, 0.72, 0.78), steelMat, disposables);
    head.position.set(0, -0.06, 0.22);
    headGroup.add(head);

    const visor = trackMesh(new THREE.BoxGeometry(0.62, 0.16, 0.1), energyMat, disposables, false);
    visor.position.set(0, 0.02, 0.6);
    headGroup.add(visor);
    jawGroup = createArticulatedJaw(headGroup, darkFrameMat, disposables, new THREE.Vector3(0, -0.3, 0.52), new THREE.Vector3(0.58, 0.2, 0.34), energyMat);

    const foreGeo = new THREE.BoxGeometry(0.56, 0.85, 0.56);
    const lUpper = trackMesh(new THREE.BoxGeometry(0.4, 0.64, 0.42), darkFrameMat, disposables);
    lUpper.position.set(0, -0.22, 0);
    const lFore = trackMesh(foreGeo, steelMat, disposables);
    lFore.position.set(0, -0.78, 0.14);
    const lKnuckle = trackMesh(new THREE.BoxGeometry(0.58, 0.18, 0.22), energyMat, disposables, false);
    lKnuckle.position.set(0, -1.04, 0.36);
    leftArm.position.set(-1.06, 1.88, 0.08);
    leftArm.add(lUpper, lFore, lKnuckle);
    bodyGroup.add(leftArm);

    const rUpper = trackMesh(new THREE.BoxGeometry(0.4, 0.64, 0.42), darkFrameMat, disposables);
    rUpper.position.set(0, -0.22, 0);
    const rFore = trackMesh(foreGeo.clone(), steelMat, disposables);
    rFore.position.set(0, -0.78, 0.14);
    const rKnuckle = trackMesh(new THREE.BoxGeometry(0.58, 0.18, 0.22), energyMat, disposables, false);
    rKnuckle.position.set(0, -1.04, 0.36);
    rightArm.position.set(1.06, 1.88, 0.08);
    rightArm.add(rUpper, rFore, rKnuckle);
    bodyGroup.add(rightArm);

    // Separate knuckle and finger blocks make the gorilla fists read as articulated machinery.
    const fingerGeo = new THREE.BoxGeometry(0.13, 0.28, 0.16);
    for (const arm of [leftArm, rightArm]) {
      const handed = arm === leftArm ? -1 : 1;
      for (let finger = 0; finger < 3; finger++) {
        const digit = trackMesh(fingerGeo.clone(), steelMat, disposables);
        digit.position.set((finger - 1) * 0.17, -1.12, 0.38);
        digit.rotation.x = -0.22;
        arm.add(digit);
      }
      const thumb = trackMesh(new THREE.BoxGeometry(0.16, 0.3, 0.16), steelMat, disposables);
      thumb.position.set(handed * 0.34, -0.96, 0.28);
      thumb.rotation.z = handed * 0.5;
      arm.add(thumb);
    }
  } else if (species.speciesId === 'bramble_titan') {
    const barkMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x453b2c,
        roughness: 0.94,
        metalness: 0.04,
      })
    );
    const mossMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x2f6b36,
        roughness: 0.85,
        metalness: 0.05,
      })
    );
    const sporeMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0x33e64d,
        emissive: 0x1fd13e,
        emissiveIntensity: 1.15,
        roughness: 0.16,
        metalness: 0.25,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        flakeScale: 20,
        flakeIntensity: 0.45,
        flakeColor: 0xbaffc9,
        envMap,
      })
    );

    const legGeo = new THREE.CylinderGeometry(0.38, 0.56, 0.95, 7);
    const lLeg = trackMesh(legGeo, barkMat, disposables);
    lLeg.position.set(0, 0.475, 0);
    leftLeg.position.set(-0.52, 0, 0);
    leftLeg.add(lLeg);
    bodyGroup.add(leftLeg);

    const rLeg = trackMesh(legGeo.clone(), barkMat, disposables);
    rLeg.position.set(0, 0.475, 0);
    rightLeg.position.set(0.52, 0, 0);
    rightLeg.add(rLeg);
    bodyGroup.add(rightLeg);

    const torso = trackMesh(new THREE.DodecahedronGeometry(0.95, 0), mossMat, disposables);
    torso.scale.set(1.05, 0.92, 0.82);
    torso.position.set(0, 1.56, 0);
    bodyGroup.add(torso);

    const chestBark = trackMesh(new THREE.BoxGeometry(1.18, 0.88, 0.34), barkMat, disposables);
    chestBark.position.set(0, 1.52, 0.48);
    bodyGroup.add(chestBark);
    const barkRidgeGeo = new THREE.CylinderGeometry(0.045, 0.09, 0.72, 5);
    for (let i = 0; i < 9; i++) {
      const ridge = trackMesh(barkRidgeGeo.clone(), barkMat, disposables);
      ridge.position.set(-0.52 + i * 0.13, 1.52 + Math.sin(i * 0.8) * 0.12, 0.68);
      ridge.rotation.z = Math.sin(i * 0.7) * 0.28;
      bodyGroup.add(ridge);
    }

    const sporeGeo = new THREE.SphereGeometry(0.24, 10, 8);
    [-0.78, 0.78].forEach((side) => {
      const shoulder = trackMesh(new THREE.BoxGeometry(0.68, 0.54, 0.68), barkMat, disposables);
      shoulder.position.set(side, 2.06, 0);
      bodyGroup.add(shoulder);

      const pod = trackMesh(sporeGeo.clone(), sporeMat, disposables, false);
      pod.position.set(side * 1.02, 2.38, 0.08);
      bodyGroup.add(pod);

      const pod2 = trackMesh(sporeGeo.clone(), sporeMat, disposables, false);
      pod2.scale.setScalar(0.65);
      pod2.position.set(side * 0.76, 2.48, -0.2);
      bodyGroup.add(pod2);
    });

    const head = trackMesh(new THREE.BoxGeometry(0.76, 0.76, 0.74), barkMat, disposables);
    head.position.set(0, 0.02, 0.16);
    headGroup.add(head);

    const eyeGeo = new THREE.SphereGeometry(0.08, 8, 8);
    const eyeL = trackMesh(eyeGeo, sporeMat, disposables, false);
    eyeL.position.set(-0.2, 0.06, 0.53);
    const eyeR = trackMesh(eyeGeo.clone(), sporeMat, disposables, false);
    eyeR.position.set(0.2, 0.06, 0.53);
    headGroup.add(eyeL, eyeR);
    jawGroup = createArticulatedJaw(headGroup, barkMat, disposables, new THREE.Vector3(0, -0.28, 0.4), new THREE.Vector3(0.62, 0.22, 0.36), mossMat);

    const hornGeo = new THREE.ConeGeometry(0.14, 0.92, 5);
    const hL = trackMesh(hornGeo, barkMat, disposables);
    hL.position.set(-0.46, 0.54, 0.02);
    hL.rotation.z = 0.72;
    const hR = trackMesh(hornGeo.clone(), barkMat, disposables);
    hR.position.set(0.46, 0.54, 0.02);
    hR.rotation.z = -0.72;
    headGroup.add(hL, hR);

    const clubGeo = new THREE.CylinderGeometry(0.26, 0.44, 1.15, 7);
    const lArm = trackMesh(clubGeo, barkMat, disposables);
    lArm.position.set(0, -0.5, 0.08);
    leftArm.position.set(-1.08, 1.9, 0.05);
    leftArm.add(lArm);
    bodyGroup.add(leftArm);

    const rArm = trackMesh(clubGeo.clone(), barkMat, disposables);
    rArm.position.set(0, -0.5, 0.08);
    rightArm.position.set(1.08, 1.9, 0.05);
    rightArm.add(rArm);
    bodyGroup.add(rightArm);
    addVineWrap(leftArm, mossMat, disposables, -1, secondaryMotion);
    addVineWrap(rightArm, mossMat, disposables, 1, secondaryMotion);
  } else if (species.speciesId === 'frost_yeti') {
    // Yeti Glacial: massive snowy fur torso + jagged glowing cyan ice crystal spikes
    const furMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
    const furHighlightMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xf1f7ff, roughness: 0.92, metalness: 0.02 }));
    const furShadowMat = registerMat(new THREE.MeshStandardMaterial({ color: 0xb9cce0, roughness: 0.96, metalness: 0.01 }));
    const hideMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.78,
        metalness: 0.16,
      })
    );
    const iceMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0x7dd3fc,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.15,
        roughness: 0.1,
        metalness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        flakeScale: 24,
        flakeIntensity: 0.5,
        flakeColor: 0xe0f2fe,
        envMap,
      })
    );

    const legGeo = new THREE.BoxGeometry(0.56, 0.92, 0.62);
    const lLeg = trackMesh(legGeo, furMat, disposables);
    lLeg.position.set(0, 0.46, 0);
    leftLeg.position.set(-0.56, 0, 0);
    leftLeg.add(lLeg);
    bodyGroup.add(leftLeg);

    const rLeg = trackMesh(legGeo.clone(), furMat, disposables);
    rLeg.position.set(0, 0.46, 0);
    rightLeg.position.set(0.56, 0, 0);
    rightLeg.add(rLeg);
    bodyGroup.add(rightLeg);

    const torso = trackMesh(new THREE.DodecahedronGeometry(1.06, 0), furMat, disposables);
    torso.scale.set(1.16, 0.96, 0.86);
    torso.position.set(0, 1.56, 0);
    bodyGroup.add(torso);
    addFurTufts(bodyGroup, furMat, disposables, new THREE.Vector3(0, 1.58, 0), 58, new THREE.Vector3(0.98, 0.76, 0.72), 11, secondaryMotion, 4);

    const chest = trackMesh(new THREE.BoxGeometry(1.12, 0.84, 0.34), hideMat, disposables);
    chest.position.set(0, 1.52, 0.52);
    bodyGroup.add(chest);

    // Shoulder crystal spikes
    const spikeGeo = new THREE.ConeGeometry(0.22, 1.12, 5);
    [-0.92, 0.92].forEach((side) => {
      const sh = trackMesh(new THREE.SphereGeometry(0.56, 10, 8), furMat, disposables);
      sh.position.set(side, 2.08, 0.02);
      bodyGroup.add(sh);
      addFurTufts(bodyGroup, furMat, disposables, new THREE.Vector3(side, 2.08, 0.04), 16, new THREE.Vector3(0.42, 0.38, 0.42), side > 0 ? 17 : 19, secondaryMotion, 4);

      const sp1 = trackMesh(spikeGeo.clone(), iceMat, disposables, false);
      sp1.position.set(side * 1.18, 2.66, -0.06);
      sp1.rotation.z = side > 0 ? -0.45 : 0.45;
      bodyGroup.add(sp1);

      const sp2 = trackMesh(spikeGeo.clone(), iceMat, disposables, false);
      sp2.scale.setScalar(0.7);
      sp2.position.set(side * 0.84, 2.74, -0.28);
      sp2.rotation.set(-0.28, 0, side > 0 ? -0.26 : 0.26);
      bodyGroup.add(sp2);
    });

    const head = trackMesh(new THREE.BoxGeometry(0.82, 0.78, 0.76), furMat, disposables);
    head.position.set(0, 0.08, 0.16);
    headGroup.add(head);

    const brow = trackMesh(new THREE.BoxGeometry(0.86, 0.22, 0.42), hideMat, disposables);
    brow.position.set(0, 0.24, 0.38);
    headGroup.add(brow);

    const eyeGeo = new THREE.SphereGeometry(0.085, 8, 8);
    const eyeL = trackMesh(eyeGeo, iceMat, disposables, false);
    eyeL.position.set(-0.22, 0.1, 0.56);
    const eyeR = trackMesh(eyeGeo.clone(), iceMat, disposables, false);
    eyeR.position.set(0.22, 0.1, 0.56);
    headGroup.add(eyeL, eyeR);
    jawGroup = createArticulatedJaw(headGroup, hideMat, disposables, new THREE.Vector3(0, -0.31, 0.42), new THREE.Vector3(0.68, 0.24, 0.38), iceMat);

    const armGeo = new THREE.BoxGeometry(0.54, 1.24, 0.58);
    const fistIceGeo = new THREE.ConeGeometry(0.28, 0.55, 5);
    const lArm = trackMesh(armGeo, furMat, disposables);
    lArm.position.set(0, -0.52, 0.1);
    const lFist = trackMesh(fistIceGeo, iceMat, disposables, false);
    lFist.position.set(0, -1.16, 0.28);
    lFist.rotation.x = Math.PI * 0.65;
    leftArm.position.set(-1.14, 1.92, 0.08);
    leftArm.add(lArm, lFist);
    bodyGroup.add(leftArm);

    const rArm = trackMesh(armGeo.clone(), furMat, disposables);
    rArm.position.set(0, -0.52, 0.1);
    const rFist = trackMesh(fistIceGeo.clone(), iceMat, disposables, false);
    rFist.position.set(0, -1.16, 0.28);
    rFist.rotation.x = Math.PI * 0.65;
    rightArm.position.set(1.14, 1.92, 0.08);
    rightArm.add(rArm, rFist);
    bodyGroup.add(rightArm);
    addFurTufts(leftArm, furHighlightMat, disposables, new THREE.Vector3(0, -0.58, 0.08), 28, new THREE.Vector3(0.34, 0.58, 0.32), 31, secondaryMotion, 4);
    addFurTufts(rightArm, furShadowMat, disposables, new THREE.Vector3(0, -0.58, 0.08), 28, new THREE.Vector3(0.34, 0.58, 0.32), 37, secondaryMotion, 4);
    addFurTufts(leftLeg, furShadowMat, disposables, new THREE.Vector3(0, 0.48, 0), 18, new THREE.Vector3(0.3, 0.45, 0.3), 41, secondaryMotion, 4);
    addFurTufts(rightLeg, furHighlightMat, disposables, new THREE.Vector3(0, 0.48, 0), 18, new THREE.Vector3(0.3, 0.45, 0.3), 43, secondaryMotion, 4);
  } else if (species.speciesId === 'abyss_kraken') {
    // Kraken Abisal: dark indigo chitinous armor + bioluminescent cyan-violet tentacle crests
    const chitinMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0x312e81,
        roughness: 0.24,
        metalness: 0.56,
        clearcoat: 0.9,
        clearcoatRoughness: 0.1,
        flakeScale: 26,
        flakeIntensity: 0.42,
        flakeColor: 0x38bdf8,
        envMap,
      })
    );
    const bioVioletMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0xa855f7,
        emissiveIntensity: 1.45,
        roughness: 0.18,
        metalness: 0.2,
      })
    );
    const bioCyanMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.5,
        roughness: 0.16,
        metalness: 0.2,
      })
    );

    const legGeo = new THREE.CylinderGeometry(0.32, 0.48, 0.92, 7);
    const lLeg = trackMesh(legGeo, chitinMat, disposables);
    lLeg.position.set(0, 0.46, 0);
    leftLeg.position.set(-0.46, 0, 0);
    leftLeg.add(lLeg);
    bodyGroup.add(leftLeg);

    const rLeg = trackMesh(legGeo.clone(), chitinMat, disposables);
    rLeg.position.set(0, 0.46, 0);
    rightLeg.position.set(0.46, 0, 0);
    rightLeg.add(rLeg);
    bodyGroup.add(rightLeg);

    const torso = trackMesh(new THREE.CylinderGeometry(0.84, 0.58, 1.38, 8), chitinMat, disposables);
    torso.position.set(0, 1.56, 0);
    bodyGroup.add(torso);

    const core = trackMesh(new THREE.OctahedronGeometry(0.3, 0), bioCyanMat, disposables, false);
    core.position.set(0, 1.62, 0.64);
    bodyGroup.add(core);

    const head = trackMesh(new THREE.ConeGeometry(0.62, 1.24, 7), chitinMat, disposables);
    head.position.set(0, 0.32, 0.08);
    headGroup.add(head);

    const eyeGeo = new THREE.SphereGeometry(0.085, 8, 8);
    const eyeL = trackMesh(eyeGeo, bioVioletMat, disposables, false);
    eyeL.position.set(-0.22, -0.02, 0.48);
    const eyeR = trackMesh(eyeGeo.clone(), bioVioletMat, disposables, false);
    eyeR.position.set(0.22, -0.02, 0.48);
    headGroup.add(eyeL, eyeR);
    jawGroup = createArticulatedJaw(headGroup, chitinMat, disposables, new THREE.Vector3(0, -0.3, 0.43), new THREE.Vector3(0.62, 0.22, 0.38), bioCyanMat);

    // Tentacle crest tendrils curving behind shoulders and jaw
    const tendrilGeo = new THREE.ConeGeometry(0.14, 1.28, 6);
    [-0.78, -0.45, 0.45, 0.78].forEach((tx, idx) => {
      const mat = idx % 2 === 0 ? bioVioletMat : bioCyanMat;
      const t = trackMesh(tendrilGeo.clone(), mat, disposables, false);
      t.position.set(tx, 2.28, -0.32 - (idx === 1 || idx === 2 ? 0.14 : 0));
      t.rotation.set(-0.68, 0, tx * 0.62);
      bodyGroup.add(t);
    });

    // Four independent face-to-chest tentacles provide the defining Kraken silhouette.
    [-0.3, -0.1, 0.1, 0.3].forEach((x, index) => {
      const side = x < 0 ? -1 : 1;
      const material = index % 2 === 0 ? bioVioletMat : bioCyanMat;
      const joints = addCurvedTentacle(
        bodyGroup, material, disposables, new THREE.Vector3(x, 2.18, 0.58),
        side * (index < 2 ? 1 : 0.78), index * 0.9
      );
      tentacleJoints.push(joints);
      joints.forEach((joint, jointIndex) => {
        secondaryMotion.push({
          group: joint, axis: 'z', amplitude: 0.12 + jointIndex * 0.045 + (index % 2) * 0.025,
          frequency: 2.15 + index * 0.16 + jointIndex * 0.38, phase: index * 1.1 + jointIndex * 0.75, baseRotation: 0, kind: 'tentacle',
        });
      });
    });

    const armGeo = new THREE.CylinderGeometry(0.22, 0.34, 1.24, 7);
    const whipGeo = new THREE.ConeGeometry(0.16, 0.85, 6);
    const lArm = trackMesh(armGeo, chitinMat, disposables);
    lArm.position.set(0, -0.5, 0.12);
    const lWhip = trackMesh(whipGeo, bioCyanMat, disposables, false);
    lWhip.position.set(0, -1.08, 0.36);
    lWhip.rotation.x = Math.PI * 0.58;
    leftArm.position.set(-0.98, 1.94, 0.08);
    leftArm.add(lArm, lWhip);
    bodyGroup.add(leftArm);
    const suckerGeo = new THREE.TorusGeometry(0.075, 0.025, 5, 9);
    for (let i = 0; i < 5; i++) {
      const sucker = trackMesh(suckerGeo.clone(), bioVioletMat, disposables, false);
      sucker.position.set(0.08, -0.82 - i * 0.105, 0.48);
      sucker.rotation.x = Math.PI / 2;
      leftArm.add(sucker);
    }

    const rArm = trackMesh(armGeo.clone(), chitinMat, disposables);
    rArm.position.set(0, -0.5, 0.12);
    const rWhip = trackMesh(whipGeo.clone(), bioVioletMat, disposables, false);
    rWhip.position.set(0, -1.08, 0.36);
    rWhip.rotation.x = Math.PI * 0.58;
    rightArm.position.set(0.98, 1.94, 0.08);
    rightArm.add(rArm, rWhip);
    bodyGroup.add(rightArm);
    for (let i = 0; i < 5; i++) {
      const sucker = trackMesh(suckerGeo.clone(), bioCyanMat, disposables, false);
      sucker.position.set(-0.08, -0.82 - i * 0.105, 0.48);
      sucker.rotation.x = Math.PI / 2;
      rightArm.add(sucker);
    }

    tail = new THREE.Group();
    tail.position.set(0, 1.1, -0.45);
    const tail1 = trackMesh(new THREE.ConeGeometry(0.24, 1.6, 6), bioVioletMat, disposables, false);
    tail1.rotation.x = -Math.PI * 0.45;
    tail1.position.set(-0.26, 0.12, -0.7);
    const tail2 = trackMesh(new THREE.ConeGeometry(0.24, 1.6, 6), bioCyanMat, disposables, false);
    tail2.rotation.x = -Math.PI * 0.45;
    tail2.position.set(0.26, 0.12, -0.7);
    tail.add(tail1, tail2);
    bodyGroup.add(tail);
    secondaryMotion.push({ group: tail, axis: 'x', amplitude: 0.14, frequency: 2.7, phase: 1.2, baseRotation: 0, kind: 'appendage' });
  } else {
    // Cyber-Drake: sleek clearcoat pearl-titanium mecha-wyvern
    const titaniumMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0xe2ecf5,
        roughness: 0.16,
        metalness: 0.88,
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        flakeScale: 38,
        flakeIntensity: 0.52,
        flakeColor: 0x67f0ff,
        envMap,
        envMapIntensity: 1.55,
      })
    );
    const frameMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c2430,
        roughness: 0.5,
        metalness: 0.72,
      })
    );
    const plasmaMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x1af2ff,
        emissive: 0x00d8ff,
        emissiveIntensity: 1.75,
        roughness: 0.15,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    );

    const legGeo = new THREE.BoxGeometry(0.28, 0.92, 0.34);
    const lLeg = trackMesh(legGeo, frameMat, disposables);
    lLeg.position.set(0, 0.46, 0);
    leftLeg.position.set(-0.36, 0, 0);
    leftLeg.add(lLeg);
    bodyGroup.add(leftLeg);

    const rLeg = trackMesh(legGeo.clone(), frameMat, disposables);
    rLeg.position.set(0, 0.46, 0);
    rightLeg.position.set(0.36, 0, 0);
    rightLeg.add(rLeg);
    bodyGroup.add(rightLeg);

    const torso = trackMesh(new THREE.ConeGeometry(0.68, 1.48, 6), titaniumMat, disposables);
    torso.rotation.x = Math.PI;
    torso.scale.set(1.05, 1, 0.76);
    torso.position.set(0, 1.56, 0);
    bodyGroup.add(torso);

    const coreStrip = trackMesh(new THREE.BoxGeometry(0.22, 0.85, 0.12), plasmaMat, disposables, false);
    coreStrip.position.set(0, 1.58, 0.45);
    bodyGroup.add(coreStrip);

    const head = trackMesh(new THREE.ConeGeometry(0.38, 1.04, 4), titaniumMat, disposables);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.08, 0.34);
    headGroup.add(head);

    const visor = trackMesh(new THREE.BoxGeometry(0.42, 0.12, 0.24), plasmaMat, disposables, false);
    visor.position.set(0, 0.14, 0.32);
    headGroup.add(visor);
    jawGroup = createArticulatedJaw(headGroup, frameMat, disposables, new THREE.Vector3(0, -0.24, 0.52), new THREE.Vector3(0.38, 0.14, 0.28), plasmaMat);

    const finGeo = new THREE.BoxGeometry(0.1, 0.65, 0.2);
    const fL = trackMesh(finGeo, frameMat, disposables);
    fL.position.set(-0.24, 0.38, -0.05);
    fL.rotation.set(-0.55, 0, 0.25);
    const fR = trackMesh(finGeo.clone(), frameMat, disposables);
    fR.position.set(0.24, 0.38, -0.05);
    fR.rotation.set(-0.55, 0, -0.25);
    headGroup.add(fL, fR);

    const armGeo = new THREE.BoxGeometry(0.22, 0.82, 0.24);
    const lArm = trackMesh(armGeo, frameMat, disposables);
    lArm.position.set(0, -0.32, 0.12);
    leftArm.position.set(-0.62, 1.88, 0.08);
    leftArm.add(lArm);
    bodyGroup.add(leftArm);

    const rArm = trackMesh(armGeo.clone(), frameMat, disposables);
    rArm.position.set(0, -0.32, 0.12);
    rightArm.position.set(0.62, 1.88, 0.08);
    rightArm.add(rArm);
    bodyGroup.add(rightArm);

    wings = new THREE.Group();
    wings.position.set(0, 1.92, -0.32);
    const wingBladeGeo = new THREE.BoxGeometry(1.65, 0.68, 0.08);
    const wingFrameGeo = new THREE.BoxGeometry(1.75, 0.16, 0.14);

    const lWing = trackMesh(wingBladeGeo, plasmaMat, disposables, false);
    lWing.position.set(-0.98, 0.22, -0.18);
    lWing.rotation.set(0.15, 0.22, 0.34);
    const lSpar = trackMesh(wingFrameGeo, frameMat, disposables);
    lSpar.position.set(-0.96, 0.48, -0.16);
    lSpar.rotation.set(0.15, 0.22, 0.34);

    const rWing = trackMesh(wingBladeGeo.clone(), plasmaMat, disposables, false);
    rWing.position.set(0.98, 0.22, -0.18);
    rWing.rotation.set(0.15, -0.22, -0.34);
    const rSpar = trackMesh(wingFrameGeo.clone(), frameMat, disposables);
    rSpar.position.set(0.96, 0.48, -0.16);
    rSpar.rotation.set(0.15, -0.22, -0.34);

    wings.add(lWing, lSpar, rWing, rSpar);
    bodyGroup.add(wings);

    tail = new THREE.Group();
    tail.position.set(0, 1.12, -0.38);
    const tailSeg = trackMesh(new THREE.ConeGeometry(0.2, 1.65, 5), frameMat, disposables);
    tailSeg.rotation.x = -Math.PI * 0.46;
    tailSeg.position.set(0, 0.0, -0.78);
    tail.add(tailSeg);
    bodyGroup.add(tail);
    secondaryMotion.push({ group: tail, axis: 'x', amplitude: 0.1, frequency: 3.8, phase: 0.7, baseRotation: 0, kind: 'appendage' });
    addScalePlates(bodyGroup, titaniumMat, disposables, 4, 6, 0.16, 0.09, 0.47, 1.98, 21, secondaryMotion, 6);
    addScalePlates(leftArm, titaniumMat, disposables, 3, 2, 0.13, 0.08, 0.18, -0.08, 22, secondaryMotion, 3);
    addScalePlates(rightArm, titaniumMat, disposables, 3, 2, 0.13, 0.08, 0.18, -0.08, 23, secondaryMotion, 3);
  }

  // Cinematic face pass: independent glowing eye lenses and movable brow plates.
  // This is deliberately low-poly and bounded to six rigs, so it remains cheap in FFA.
  const face = faceConfig[species.speciesId];
  const browMat = new THREE.MeshStandardMaterial({
    color: species.speciesId === 'frost_yeti' ? 0xd8e5e9 : species.speciesId === 'bramble_titan' ? 0x302d20 : 0x171b20,
    roughness: 0.78,
    metalness: species.speciesId === 'mecha_kong' || species.speciesId === 'cyber_drake' ? 0.72 : 0.12,
  });
  for (const side of [-1, 1]) {
    const eyeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(face.accent).multiplyScalar(0.72),
      emissive: face.accent,
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.12,
    });
    const eye = trackMesh(new THREE.SphereGeometry(0.064, 10, 8), eyeMat, disposables, false, false);
    eye.scale.set(1.15, 0.78, 0.42);
    eye.position.set(side * face.x, face.y, face.z);
    headGroup.add(eye);
    expressionEyes.push(eye);
    expressionEyeMaterials.push(eyeMat);

    const browGroup = new THREE.Group();
    browGroup.position.set(side * face.x, face.y + 0.145, face.z - 0.015);
    browGroup.rotation.z = side * 0.12;
    const brow = trackMesh(new THREE.BoxGeometry(0.27, 0.075, 0.105), browMat.clone(), disposables, true, true);
    brow.position.x = side * -0.018;
    brow.rotation.z = side * 0.035;
    browGroup.add(brow);
    headGroup.add(browGroup);
    expressionBrows.push({ group: browGroup, side, baseY: browGroup.position.y });
  }
  disposables.push(browMat);

  const shieldGeo = new THREE.SphereGeometry(1.0, 20, 16);
  const shieldMat = new THREE.MeshStandardMaterial({
    color: 0x33b2ff,
    emissive: 0x1a8cff,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.36,
    roughness: 0.12,
    metalness: 0.1,
    depthWrite: false,
  });
  const shieldMesh = trackMesh(shieldGeo, shieldMat, disposables, false, false);
  shieldMesh.position.set(0, 1.35, 0);
  shieldMesh.visible = false;
  shieldMesh.renderOrder = 4;
  root.add(shieldMesh);

  const parryGeo = new THREE.TorusGeometry(1.48, 0.1, 10, 32);
  const parryMat = new THREE.MeshBasicMaterial({
    color: 0xffe066,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const parryRing = trackMesh(parryGeo, parryMat, disposables, false, false);
  parryRing.position.set(0, 1.38, 0);
  parryRing.visible = false;
  parryRing.renderOrder = 5;
  root.add(parryRing);

  const attackGeo = new THREE.RingGeometry(0.95, 2.35, 20, 1, -Math.PI * 0.45, Math.PI * 0.9);
  const attackMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(species.accentColor),
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const attackFlash = trackMesh(attackGeo, attackMat, disposables, false, false);
  attackFlash.rotation.x = -Math.PI / 2;
  attackFlash.rotation.z = -Math.PI / 2;
  attackFlash.position.set(0, 1.45, 1.25);
  attackFlash.visible = false;
  attackFlash.renderOrder = 5;
  root.add(attackFlash);

  const heavyAuraGeo = new THREE.TorusGeometry(1.65, 0.12, 8, 28);
  const heavyAuraMat = new THREE.MeshBasicMaterial({
    color: 0xff5a1f,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  const heavyChargeAura = trackMesh(heavyAuraGeo, heavyAuraMat, disposables, false, false);
  heavyChargeAura.rotation.x = Math.PI / 2;
  heavyChargeAura.position.set(0, 0.35, 0);
  heavyChargeAura.visible = false;
  heavyChargeAura.renderOrder = 5;
  root.add(heavyChargeAura);

  const recoveryAuraGeo = new THREE.ConeGeometry(1.55, 2.8, 16, 1, true);
  const recoveryAuraMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(species.accentColor),
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const recoveryAura = trackMesh(recoveryAuraGeo, recoveryAuraMat, disposables, false, false);
  recoveryAura.rotation.x = Math.PI;
  recoveryAura.position.set(0, 1.35, 0);
  recoveryAura.visible = false;
  recoveryAura.renderOrder = 5;
  root.add(recoveryAura);

  // World-space directional arrow shown during the 1-second grab hold (points along local +Z)
  const grabArrow = new THREE.Group();
  grabArrow.position.set(0, 0.28, 0);
  grabArrow.visible = false;
  const arrowMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const arrowShaft = trackMesh(new THREE.BoxGeometry(0.42, 0.14, 2.8), arrowMat, disposables, false, false);
  arrowShaft.position.set(0, 0, 2.1);
  arrowShaft.renderOrder = 6;
  const arrowHead = trackMesh(new THREE.ConeGeometry(0.76, 1.45, 4), arrowMat, disposables, false, false);
  arrowHead.rotation.x = Math.PI / 2;
  arrowHead.rotation.y = Math.PI / 4;
  arrowHead.position.set(0, 0, 4.05);
  arrowHead.renderOrder = 6;
  const arrowRing = trackMesh(new THREE.TorusGeometry(1.75, 0.08, 6, 28), arrowMat, disposables, false, false);
  arrowRing.rotation.x = Math.PI / 2;
  arrowRing.renderOrder = 6;
  grabArrow.add(arrowShaft, arrowHead, arrowRing);
  root.add(grabArrow);

  const baseEmissiveColors = hitFlashMaterials.map((m) => m.emissive.getHex());
  const baseReflectiveEnvIntensities = reflectiveMaterials.map((m) => m.envMapIntensity);

  return {
    root,
    bodyGroup,
    headGroup,
    jawGroup,
    expressionEyes,
    expressionEyeMaterials,
    expressionBrows,
    expressionAccentColor,
    secondaryMotion,
    tentacleJoints,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    tail,
    wings,
    shieldMesh,
    parryRing,
    attackFlash,
    heavyChargeAura,
    recoveryAura,
    grabArrow,
    hitFlashMaterials,
    reflectiveMaterials,
    baseEmissiveColors,
    baseReflectiveEnvIntensities,
    disposables,
  };
}

export function applySkinToRig(
  rig: KaijuRig,
  skin: { bodyTint: string; accentHex: string; emissiveHex: string; unlockedByDefault?: boolean }
): void {
  if (skin.unlockedByDefault) return;
  const bodyTint = new THREE.Color(skin.bodyTint);
  const accentCol = new THREE.Color(skin.accentHex);
  const emissiveCol = new THREE.Color(skin.emissiveHex);

  for (let i = 0; i < rig.hitFlashMaterials.length; i++) {
    const mat = rig.hitFlashMaterials[i];
    const hasEmissive = rig.baseEmissiveColors[i] !== 0 && mat.emissiveIntensity > 0.25;
    if (hasEmissive) {
      mat.color.copy(accentCol);
      mat.emissive.copy(emissiveCol);
      rig.baseEmissiveColors[i] = emissiveCol.getHex();
    } else {
      mat.color.multiply(bodyTint);
      mat.emissive.copy(emissiveCol).multiplyScalar(0.18);
      rig.baseEmissiveColors[i] = mat.emissive.getHex();
    }
  }
}
