import * as THREE from 'three';
import { createClearcoatFlakeMaterial } from './shaders';
import { KaijuSpecies } from './types';

export interface KaijuRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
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
  disposables: Array<{ dispose: () => void }>;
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
    const obsidianMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0x2a2524,
        roughness: 0.56,
        metalness: 0.28,
        clearcoat: 0.65,
        clearcoatRoughness: 0.22,
        flakeScale: 24,
        flakeIntensity: 0.42,
        flakeColor: 0xff8c42,
        envMap,
        envMapIntensity: 0.9,
      })
    );
    const plateMat = registerMat(
      createClearcoatFlakeMaterial({
        color: 0x3b2f2c,
        roughness: 0.45,
        metalness: 0.42,
        clearcoat: 0.85,
        clearcoatRoughness: 0.14,
        flakeScale: 30,
        flakeIntensity: 0.5,
        flakeColor: 0xffaa44,
        envMap,
        envMapIntensity: 1.1,
      })
    );
    const magmaMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xff590d,
        emissive: 0xff4500,
        emissiveIntensity: 1.6,
        roughness: 0.35,
        metalness: 0.05,
      })
    );

    const legGeo = new THREE.CylinderGeometry(0.32, 0.42, 0.95, 8);
    const lLeg = trackMesh(legGeo, obsidianMat, disposables);
    lLeg.position.set(0, 0.475, 0);
    leftLeg.position.set(-0.46, 0, 0);
    leftLeg.add(lLeg);
    bodyGroup.add(leftLeg);

    const rLeg = trackMesh(legGeo.clone(), obsidianMat, disposables);
    rLeg.position.set(0, 0.475, 0);
    rightLeg.position.set(0.46, 0, 0);
    rightLeg.add(rLeg);
    bodyGroup.add(rightLeg);

    const torso = trackMesh(new THREE.BoxGeometry(1.38, 1.32, 1.04), obsidianMat, disposables);
    torso.position.set(0, 1.48, 0);
    bodyGroup.add(torso);

    const core = trackMesh(new THREE.BoxGeometry(0.86, 0.62, 0.18), magmaMat, disposables, false);
    core.position.set(0, 1.56, 0.52);
    bodyGroup.add(core);

    const pauldronGeo = new THREE.ConeGeometry(0.48, 0.68, 5);
    const lPauld = trackMesh(pauldronGeo, plateMat, disposables);
    lPauld.position.set(-0.82, 2.08, 0);
    lPauld.rotation.z = 0.45;
    bodyGroup.add(lPauld);

    const rPauld = trackMesh(pauldronGeo.clone(), plateMat, disposables);
    rPauld.position.set(0.82, 2.08, 0);
    rPauld.rotation.z = -0.45;
    bodyGroup.add(rPauld);

    const head = trackMesh(new THREE.BoxGeometry(0.82, 0.72, 0.88), obsidianMat, disposables);
    head.position.set(0, 2.42, 0.18);
    bodyGroup.add(head);

    const jaw = trackMesh(new THREE.BoxGeometry(0.7, 0.24, 0.72), magmaMat, disposables, false);
    jaw.position.set(0, 2.12, 0.34);
    bodyGroup.add(jaw);

    const eyeGeo = new THREE.BoxGeometry(0.18, 0.1, 0.1);
    const eyeL = trackMesh(eyeGeo, magmaMat, disposables, false);
    eyeL.position.set(-0.22, 2.48, 0.61);
    const eyeR = trackMesh(eyeGeo.clone(), magmaMat, disposables, false);
    eyeR.position.set(0.22, 2.48, 0.61);
    bodyGroup.add(eyeL, eyeR);

    const spineGeo = new THREE.ConeGeometry(0.18, 0.78, 4);
    [2.32, 1.85, 1.4].forEach((y, i) => {
      const spine = trackMesh(spineGeo.clone(), i % 2 === 0 ? magmaMat : plateMat, disposables);
      spine.position.set(0, y, -0.58 - i * 0.08);
      spine.rotation.x = -0.85;
      spine.scale.setScalar(1.05 - i * 0.12);
      bodyGroup.add(spine);
    });

    const armGeo = new THREE.BoxGeometry(0.42, 0.98, 0.44);
    const lArm = trackMesh(armGeo, obsidianMat, disposables);
    lArm.position.set(0, -0.35, 0.1);
    const lFist = trackMesh(new THREE.BoxGeometry(0.54, 0.42, 0.56), magmaMat, disposables);
    lFist.position.set(0, -0.82, 0.18);
    leftArm.position.set(-0.92, 1.9, 0.05);
    leftArm.add(lArm, lFist);
    bodyGroup.add(leftArm);

    const rArm = trackMesh(armGeo.clone(), obsidianMat, disposables);
    rArm.position.set(0, -0.35, 0.1);
    const rFist = trackMesh(new THREE.BoxGeometry(0.54, 0.42, 0.56), magmaMat, disposables);
    rFist.position.set(0, -0.82, 0.18);
    rightArm.position.set(0.92, 1.9, 0.05);
    rightArm.add(rArm, rFist);
    bodyGroup.add(rightArm);

    tail = new THREE.Group();
    tail.position.set(0, 1.0, -0.45);
    const tailSeg = trackMesh(new THREE.ConeGeometry(0.32, 1.45, 6), obsidianMat, disposables);
    tailSeg.rotation.x = -Math.PI * 0.48;
    tailSeg.position.set(0, -0.05, -0.68);
    tail.add(tailSeg);
    bodyGroup.add(tail);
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
    head.position.set(0, 2.34, 0.22);
    bodyGroup.add(head);

    const visor = trackMesh(new THREE.BoxGeometry(0.62, 0.16, 0.1), energyMat, disposables, false);
    visor.position.set(0, 2.42, 0.6);
    bodyGroup.add(visor);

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
    head.position.set(0, 2.42, 0.16);
    bodyGroup.add(head);

    const eyeGeo = new THREE.SphereGeometry(0.08, 8, 8);
    const eyeL = trackMesh(eyeGeo, sporeMat, disposables, false);
    eyeL.position.set(-0.2, 2.46, 0.53);
    const eyeR = trackMesh(eyeGeo.clone(), sporeMat, disposables, false);
    eyeR.position.set(0.2, 2.46, 0.53);
    bodyGroup.add(eyeL, eyeR);

    const hornGeo = new THREE.ConeGeometry(0.14, 0.92, 5);
    const hL = trackMesh(hornGeo, barkMat, disposables);
    hL.position.set(-0.46, 2.94, 0.02);
    hL.rotation.z = 0.72;
    const hR = trackMesh(hornGeo.clone(), barkMat, disposables);
    hR.position.set(0.46, 2.94, 0.02);
    hR.rotation.z = -0.72;
    bodyGroup.add(hL, hR);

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
  } else if (species.speciesId === 'frost_yeti') {
    // Yeti Glacial: massive snowy fur torso + jagged glowing cyan ice crystal spikes
    const furMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        roughness: 0.9,
        metalness: 0.04,
      })
    );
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

    const chest = trackMesh(new THREE.BoxGeometry(1.12, 0.84, 0.34), hideMat, disposables);
    chest.position.set(0, 1.52, 0.52);
    bodyGroup.add(chest);

    // Shoulder crystal spikes
    const spikeGeo = new THREE.ConeGeometry(0.22, 1.12, 5);
    [-0.92, 0.92].forEach((side) => {
      const sh = trackMesh(new THREE.SphereGeometry(0.56, 10, 8), furMat, disposables);
      sh.position.set(side, 2.08, 0.02);
      bodyGroup.add(sh);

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
    head.position.set(0, 2.48, 0.16);
    bodyGroup.add(head);

    const brow = trackMesh(new THREE.BoxGeometry(0.86, 0.22, 0.42), hideMat, disposables);
    brow.position.set(0, 2.64, 0.38);
    bodyGroup.add(brow);

    const eyeGeo = new THREE.SphereGeometry(0.085, 8, 8);
    const eyeL = trackMesh(eyeGeo, iceMat, disposables, false);
    eyeL.position.set(-0.22, 2.5, 0.56);
    const eyeR = trackMesh(eyeGeo.clone(), iceMat, disposables, false);
    eyeR.position.set(0.22, 2.5, 0.56);
    bodyGroup.add(eyeL, eyeR);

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
    head.position.set(0, 2.72, 0.08);
    bodyGroup.add(head);

    const eyeGeo = new THREE.SphereGeometry(0.085, 8, 8);
    const eyeL = trackMesh(eyeGeo, bioVioletMat, disposables, false);
    eyeL.position.set(-0.22, 2.38, 0.48);
    const eyeR = trackMesh(eyeGeo.clone(), bioVioletMat, disposables, false);
    eyeR.position.set(0.22, 2.38, 0.48);
    bodyGroup.add(eyeL, eyeR);

    // Tentacle crest tendrils curving behind shoulders and jaw
    const tendrilGeo = new THREE.ConeGeometry(0.14, 1.28, 6);
    [-0.78, -0.45, 0.45, 0.78].forEach((tx, idx) => {
      const mat = idx % 2 === 0 ? bioVioletMat : bioCyanMat;
      const t = trackMesh(tendrilGeo.clone(), mat, disposables, false);
      t.position.set(tx, 2.28, -0.32 - (idx === 1 || idx === 2 ? 0.14 : 0));
      t.rotation.set(-0.68, 0, tx * 0.62);
      bodyGroup.add(t);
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

    const rArm = trackMesh(armGeo.clone(), chitinMat, disposables);
    rArm.position.set(0, -0.5, 0.12);
    const rWhip = trackMesh(whipGeo.clone(), bioVioletMat, disposables, false);
    rWhip.position.set(0, -1.08, 0.36);
    rWhip.rotation.x = Math.PI * 0.58;
    rightArm.position.set(0.98, 1.94, 0.08);
    rightArm.add(rArm, rWhip);
    bodyGroup.add(rightArm);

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
    head.position.set(0, 2.48, 0.34);
    bodyGroup.add(head);

    const visor = trackMesh(new THREE.BoxGeometry(0.42, 0.12, 0.24), plasmaMat, disposables, false);
    visor.position.set(0, 2.54, 0.32);
    bodyGroup.add(visor);

    const finGeo = new THREE.BoxGeometry(0.1, 0.65, 0.2);
    const fL = trackMesh(finGeo, frameMat, disposables);
    fL.position.set(-0.24, 2.78, -0.05);
    fL.rotation.set(-0.55, 0, 0.25);
    const fR = trackMesh(finGeo.clone(), frameMat, disposables);
    fR.position.set(0.24, 2.78, -0.05);
    fR.rotation.set(-0.55, 0, -0.25);
    bodyGroup.add(fL, fR);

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
  }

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

  return {
    root,
    bodyGroup,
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
