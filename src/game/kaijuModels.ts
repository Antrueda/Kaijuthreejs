import * as THREE from 'three';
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
  hitFlashMaterials: THREE.MeshStandardMaterial[];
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

export function buildKaijuRig(species: KaijuSpecies): KaijuRig {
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

  const registerMat = (mat: THREE.MeshStandardMaterial) => {
    hitFlashMaterials.push(mat);
    return mat;
  };

  if (species.speciesId === 'pyroclast') {
    const obsidianMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x2a2626,
        roughness: 0.88,
        metalness: 0.14,
      })
    );
    const plateMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b302d,
        roughness: 0.72,
        metalness: 0.25,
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

    // Legs (bottom-grounded at y=0)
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

    // Bulky torso
    const torso = trackMesh(new THREE.BoxGeometry(1.38, 1.32, 1.04), obsidianMat, disposables);
    torso.position.set(0, 1.48, 0);
    bodyGroup.add(torso);

    // Glowing magma chest core
    const core = trackMesh(new THREE.BoxGeometry(0.86, 0.62, 0.18), magmaMat, disposables, false);
    core.position.set(0, 1.56, 0.52);
    bodyGroup.add(core);

    // Jagged obsidian shoulder pauldrons
    const pauldronGeo = new THREE.ConeGeometry(0.48, 0.68, 5);
    const lPauld = trackMesh(pauldronGeo, plateMat, disposables);
    lPauld.position.set(-0.82, 2.08, 0);
    lPauld.rotation.z = 0.45;
    bodyGroup.add(lPauld);

    const rPauld = trackMesh(pauldronGeo.clone(), plateMat, disposables);
    rPauld.position.set(0.82, 2.08, 0);
    rPauld.rotation.z = -0.45;
    bodyGroup.add(rPauld);

    // Head & fierce jaw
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

    // Dorsal magma spines
    const spineGeo = new THREE.ConeGeometry(0.18, 0.78, 4);
    [2.32, 1.85, 1.4].forEach((y, i) => {
      const spine = trackMesh(spineGeo.clone(), i % 2 === 0 ? magmaMat : plateMat, disposables);
      spine.position.set(0, y, -0.58 - i * 0.08);
      spine.rotation.x = -0.85;
      spine.scale.setScalar(1.05 - i * 0.12);
      bodyGroup.add(spine);
    });

    // Heavy arms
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

    // Tail
    tail = new THREE.Group();
    tail.position.set(0, 1.0, -0.45);
    const tailSeg = trackMesh(new THREE.ConeGeometry(0.32, 1.45, 6), obsidianMat, disposables);
    tailSeg.rotation.x = -Math.PI * 0.48;
    tailSeg.position.set(0, -0.05, -0.68);
    tail.add(tailSeg);
    bodyGroup.add(tail);
  } else if (species.speciesId === 'mecha_kong') {
    const steelMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x5c6878,
        roughness: 0.34,
        metalness: 0.82,
      })
    );
    const darkFrameMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x242a34,
        roughness: 0.62,
        metalness: 0.55,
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

    // Armored legs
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

    // Wide barrel chest
    const chest = trackMesh(new THREE.BoxGeometry(1.56, 1.24, 1.12), steelMat, disposables);
    chest.position.set(0, 1.44, 0.05);
    bodyGroup.add(chest);

    // Waist cylinder
    const waist = trackMesh(new THREE.CylinderGeometry(0.48, 0.54, 0.4, 10), darkFrameMat, disposables);
    waist.position.set(0, 0.9, 0);
    bodyGroup.add(waist);

    // Glowing arc reactor core
    const reactor = trackMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.14, 16), energyMat, disposables, false);
    reactor.rotation.x = Math.PI / 2;
    reactor.position.set(0, 1.56, 0.62);
    bodyGroup.add(reactor);

    // Twin shoulder Tesla pylons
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

    // Armored gorilla head & glowing visor
    const head = trackMesh(new THREE.BoxGeometry(0.76, 0.72, 0.78), steelMat, disposables);
    head.position.set(0, 2.34, 0.22);
    bodyGroup.add(head);

    const visor = trackMesh(new THREE.BoxGeometry(0.62, 0.16, 0.1), energyMat, disposables, false);
    visor.position.set(0, 2.42, 0.6);
    bodyGroup.add(visor);

    // Giant hydraulic forearms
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
      new THREE.MeshStandardMaterial({
        color: 0x33e64d,
        emissive: 0x1fd13e,
        emissiveIntensity: 1.5,
        roughness: 0.28,
        metalness: 0.08,
      })
    );

    // Wide root legs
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

    // Hulking mossy torso
    const torso = trackMesh(new THREE.DodecahedronGeometry(0.95, 0), mossMat, disposables);
    torso.scale.set(1.05, 0.92, 0.82);
    torso.position.set(0, 1.56, 0);
    bodyGroup.add(torso);

    // Chest armor bark slab
    const chestBark = trackMesh(new THREE.BoxGeometry(1.18, 0.88, 0.34), barkMat, disposables);
    chestBark.position.set(0, 1.52, 0.48);
    bodyGroup.add(chestBark);

    // Bioluminescent spore clusters on shoulders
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

    // Head & gnarled antler horns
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

    // Massive club arms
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
  } else {
    // Cyber-Drake: sleek aerodynamic winged mecha-wyvern
    const titaniumMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0xdce6f0,
        roughness: 0.28,
        metalness: 0.72,
      })
    );
    const frameMat = registerMat(
      new THREE.MeshStandardMaterial({
        color: 0x1e2631,
        roughness: 0.55,
        metalness: 0.65,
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

    // Sleek digitigrade legs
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

    // Angled aerodynamic fuselage
    const torso = trackMesh(new THREE.ConeGeometry(0.68, 1.48, 6), titaniumMat, disposables);
    torso.rotation.x = Math.PI;
    torso.scale.set(1.05, 1, 0.76);
    torso.position.set(0, 1.56, 0);
    bodyGroup.add(torso);

    const coreStrip = trackMesh(new THREE.BoxGeometry(0.22, 0.85, 0.12), plasmaMat, disposables, false);
    coreStrip.position.set(0, 1.58, 0.45);
    bodyGroup.add(coreStrip);

    // Elongated dragon head & twin crest fins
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

    // Razor arms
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

    // Swept energy wings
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

    // Tail
    tail = new THREE.Group();
    tail.position.set(0, 1.12, -0.38);
    const tailSeg = trackMesh(new THREE.ConeGeometry(0.2, 1.65, 5), frameMat, disposables);
    tailSeg.rotation.x = -Math.PI * 0.46;
    tailSeg.position.set(0, 0.0, -0.78);
    tail.add(tailSeg);
    bodyGroup.add(tail);
  }

  // Translucent blue shield sphere (mirrors kaiju_character.tscn ShieldMesh)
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

  // Parry gold flash ring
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

  // Melee attack swipe arc indicator
  const attackGeo = new THREE.RingGeometry(0.95, 2.15, 18, 1, -Math.PI * 0.42, Math.PI * 0.84);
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
  attackFlash.position.set(0, 1.45, 1.2);
  attackFlash.visible = false;
  attackFlash.renderOrder = 5;
  root.add(attackFlash);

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
    hitFlashMaterials,
    baseEmissiveColors,
    disposables,
  };
}
