import * as THREE from 'three';
import { attachArenaModel } from './arenaModels';
import { buildPlatformModel } from './platformModels';
import { canMove, createPlatforms, trainArrival, type PlatformState } from './platforms';
import { createCausticWaterMaterial, createClearcoatFlakeMaterial } from './shaders';
import { createArenaFloorPBR, createBuildingFacadeTexture, createBuildingNormalTexture } from './textures';
import { ArenaDefinition, ArenaStructureSpec } from './types';

export type StructureCollapseState = 'intact' | 'falling' | 'rubble';

export interface BuiltStructure {
  group: THREE.Group;
  pivotGroup: THREE.Group;
  bodyMesh: THREE.Mesh;
  rubbleGroup: THREE.Group;
  textures: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  normalMaps: [THREE.CanvasTexture, THREE.CanvasTexture, THREE.CanvasTexture];
  spec: ArenaStructureSpec;
  pos: THREE.Vector3;
  halfW: number;
  halfD: number;
  radius: number;
  height: number;
  health: number;
  maxHealth: number;
  damageLevel: 0 | 1 | 2;
  alive: boolean;
  collapseState: StructureCollapseState;
  fallAxis: THREE.Vector3;
  fallDir: THREE.Vector3;
  fallAngle: number;
  fallSpeed: number;
  fallDustDone: boolean;
  rubbleHeight: number;
  rubbleRadius: number;
  rubbleChunksLeft: number;
  rubbleBeacon: THREE.Mesh;
  shakeTimer: number;
  /** Blender models for damage levels 0, 1 and 2, once loaded. */
  stages: THREE.Object3D[] | null;
}

export interface WaterSurfaceInfo {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  waterY: number;
}

export interface BuiltBiome {
  root: THREE.Group;
  structures: BuiltStructure[];
  platforms: PlatformState[];
  reflectiveMaterials: THREE.MeshStandardMaterial[];
  waterMeshes: WaterSurfaceInfo[];
  weatherLabel: string;
  pushWaterRipple: (x: number, z: number, strength?: number) => void;
  updateAmbient: (time: number, dt: number) => void;
  /** Resolves when the arena's Blender models are in place; null without them. */
  modelReady: Promise<void> | null;
  dispose: () => void;
}

function getFacadeVariant(
  style: ArenaStructureSpec['style']
): 'skyscraper' | 'glass_block' | 'lighthouse' | 'barn' | 'silo' | 'rock' | 'wood' {
  switch (style) {
    case 'lighthouse':
      return 'lighthouse';
    case 'barn':
      return 'barn';
    case 'silo':
    case 'water_tower':
      return 'silo';
    case 'sea_rock':
    case 'alpine_pillar':
    case 'obsidian_spire':
    case 'volcano_vent':
      return 'rock';
    case 'beach_cabin':
    case 'mountain_lodge':
    case 'hay_shed':
      return 'wood';
    case 'glass_block':
    case 'container_stack':
      return 'glass_block';
    default:
      return 'skyscraper';
  }
}

export function buildArenaBiome(
  arena: ArenaDefinition,
  maxAniso: number,
  envMap: THREE.Texture | null
): BuiltBiome {
  const root = new THREE.Group();
  const structures: BuiltStructure[] = [];
  const reflectiveMaterials: THREE.MeshStandardMaterial[] = [];
  const replacedByModel: THREE.Object3D[] = [];
  let disposed = false;
  const waterMeshes: WaterSurfaceInfo[] = [];
  const disposables: Array<{ dispose: () => void }> = [];
  const animatedCallbacks: Array<(time: number, dt: number) => void> = [];

  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // --- Playable 60x60 biome plateau with fBm procedural albedo + normal + roughness ---
  const floorPBR = createArenaFloorPBR(arena.id, maxAniso);
  track(floorPBR.map);
  track(floorPBR.normalMap);
  track(floorPBR.roughnessMap);

  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: floorPBR.map,
      normalMap: floorPBR.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: floorPBR.roughnessMap,
      roughness: 1.0,
      metalness: arena.id === 'city' ? 0.14 : 0.04,
    })
  );

  const sideColor =
    arena.id === 'beach'
      ? 0xc2a06b
      : arena.id === 'mountains'
        ? 0x4b5563
        : arena.id === 'farm'
          ? 0x5c4a30
          : arena.id === 'volcano'
            ? 0x2b1410
            : arena.id === 'harbor'
              ? 0x162235
              : 0x262d37;
  const sideMat = track(new THREE.MeshStandardMaterial({ color: sideColor, roughness: 0.92, metalness: 0.08 }));
  const groundGeo = track(new THREE.BoxGeometry(60, 1.8, 60));
  const ground = new THREE.Mesh(groundGeo, [sideMat, sideMat, floorMat, sideMat, sideMat, sideMat]);
  ground.position.set(0, -0.9, 0);
  ground.receiveShadow = true;
  root.add(ground);

  // Subtle rim marking for the 60x60 blast edge
  const rimMat = track(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(arena.accentColor),
      transparent: true,
      opacity: 0.3,
    })
  );
  const rimN = new THREE.Mesh(track(new THREE.BoxGeometry(60.4, 0.16, 0.24)), rimMat);
  rimN.position.set(0, 0.02, -30.1);
  const rimS = rimN.clone();
  rimS.position.z = 30.1;
  const rimW = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.16, 60.4)), rimMat);
  rimW.position.set(-30.1, 0.02, 0);
  const rimE = rimW.clone();
  rimE.position.x = 30.1;
  root.add(rimN, rimS, rimW, rimE);

  // Shared procedural normal maps across 3 structural damage levels
  const norm0 = track(createBuildingNormalTexture(maxAniso, 0));
  const norm1 = track(createBuildingNormalTexture(maxAniso, 1));
  const norm2 = track(createBuildingNormalTexture(maxAniso, 2));

  // --- Platforms: solid blocks, one-way decks and moving pieces ---
  const platforms = createPlatforms(arena.platforms);
  const platformGroups = platforms.map((p) => {
    const group = buildPlatformModel(p.spec, track);
    group.position.set(p.x, p.y, p.z);
    root.add(group);
    if (arena.modelUrl) replacedByModel.push(...group.children);
    return group;
  });
  animatedCallbacks.push(() => {
    platforms.forEach((p, i) => canMove(p) && platformGroups[i].position.set(p.x, p.y, p.z));
  });

  // Red lights along the track blink from the moment a train leaves its tunnel until its tail has passed.
  const train = platforms.find((p) => p.spec.pass);
  if (train) {
    const lamp = track(new THREE.MeshBasicMaterial({ color: 0xff2a1a }));
    const lampGeometry = track(new THREE.BoxGeometry(0.16, 0.16, 1.1));
    const lamps = new THREE.Group();
    for (const side of [-2.35, 2.35]) {
      for (let z = -27; z <= 27; z += 6) {
        const mesh = new THREE.Mesh(lampGeometry, lamp);
        mesh.position.set(train.x + side, train.y - (train.spec.drop ?? 0) - 0.1, z);
        lamps.add(mesh);
      }
    }
    root.add(lamps);
    animatedCallbacks.push((time) => {
      const coming = trainArrival(train, 30 + train.spec.depth);
      lamps.visible = coming !== null && coming > 0 && Math.sin(time * 14) > -0.2;
    });
  }

  // --- Destructible Structures (varied box & cylinder silhouettes, 3 crack tiers) ---
  for (const spec of arena.structures) {
    const variant = getFacadeVariant(spec.style);
    const tex0 = track(createBuildingFacadeTexture(maxAniso, 0, variant));
    const tex1 = track(createBuildingFacadeTexture(maxAniso, 1, variant));
    const tex2 = track(createBuildingFacadeTexture(maxAniso, 2, variant));

    const bodyMat = spec.reflective
      ? track(
          createClearcoatFlakeMaterial({
            color: 0xffffff,
            map: tex0,
            normalMap: norm0,
            roughness: spec.style === 'silo' || spec.style === 'water_tower' ? 0.18 : 0.24,
            metalness: spec.style === 'silo' || spec.style === 'water_tower' ? 0.88 : 0.52,
            clearcoat: 1.0,
            clearcoatRoughness: 0.08,
            flakeScale: 16,
            flakeIntensity: 0.28,
            envMap,
            envMapIntensity: 1.35,
          })
        )
      : track(
          new THREE.MeshStandardMaterial({
            map: tex0,
            normalMap: norm0,
            normalScale: new THREE.Vector2(0.85, 0.85),
            roughness: spec.style === 'sea_rock' || spec.style === 'alpine_pillar' ? 0.88 : 0.72,
            metalness: 0.12,
          })
        );

    if (bodyMat instanceof THREE.MeshPhysicalMaterial) {
      reflectiveMaterials.push(bodyMat);
    }

    const group = new THREE.Group();
    group.position.set(spec.x, 0, spec.z);

    // Pivot hinged at bottom-center (0, 0, 0) so rotating around fallAxis topples cleanly
    const pivotGroup = new THREE.Group();
    group.add(pivotGroup);

    let bodyMesh: THREE.Mesh;
    if (spec.shape === 'cylinder') {
      const topR =
        spec.style === 'lighthouse'
          ? spec.width * 0.34
          : spec.style === 'sea_rock' || spec.style === 'alpine_pillar'
            ? spec.width * 0.4
            : spec.width * 0.5;
      const botR = spec.width * 0.5;
      const geo = track(new THREE.CylinderGeometry(topR, botR, spec.height, spec.style === 'sea_rock' ? 7 : 18));
      bodyMesh = new THREE.Mesh(geo, bodyMat);
      bodyMesh.position.y = spec.height * 0.5;
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      pivotGroup.add(bodyMesh);

      if (spec.style === 'lighthouse') {
        const deck = new THREE.Mesh(
          track(new THREE.CylinderGeometry(topR + 0.35, topR + 0.2, 0.35, 16)),
          sideMat
        );
        deck.position.y = spec.height;
        const lanternMat = track(
          new THREE.MeshStandardMaterial({ color: 0xfff5c0, emissive: 0xffd166, emissiveIntensity: 1.8 })
        );
        const lantern = new THREE.Mesh(track(new THREE.CylinderGeometry(topR * 0.65, topR * 0.65, 1.1, 12)), lanternMat);
        lantern.position.y = spec.height + 0.72;
        const dome = new THREE.Mesh(
          track(new THREE.ConeGeometry(topR * 0.9, 1.15, 12)),
          track(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.4 }))
        );
        dome.position.y = spec.height + 1.8;
        pivotGroup.add(deck, lantern, dome);
      } else if (spec.style === 'silo' || spec.style === 'water_tower') {
        const domeMat = track(
          createClearcoatFlakeMaterial({
            color: 0xcbd5e1,
            roughness: 0.16,
            metalness: 0.92,
            clearcoat: 1.0,
            flakeScale: 24,
            flakeIntensity: 0.32,
            envMap,
          })
        );
        reflectiveMaterials.push(domeMat);
        const dome = new THREE.Mesh(track(new THREE.SphereGeometry(topR, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), domeMat);
        dome.position.y = spec.height;
        pivotGroup.add(dome);
      } else if (spec.style === 'alpine_pillar') {
        const snowCap = new THREE.Mesh(
          track(new THREE.CylinderGeometry(topR * 0.92, topR * 1.04, 0.48, 7)),
          track(new THREE.MeshStandardMaterial({ color: 0xeef5fc, roughness: 0.65 }))
        );
        snowCap.position.y = spec.height;
        pivotGroup.add(snowCap);
      }
    } else {
      // Multi-story modular building stack with recessed concrete slab cornices, inner core & rooftop props
      const isUrban =
        spec.style === 'skyscraper' || spec.style === 'stepped_tower' || spec.style === 'glass_block';
      const moduleCount = isUrban ? Math.max(2, Math.min(4, Math.round(spec.height / 4.2))) : 1;
      const slabMat = track(
        new THREE.MeshStandardMaterial({
          color: spec.style === 'glass_block' ? 0x1e293b : 0x334155,
          roughness: 0.78,
          metalness: spec.style === 'glass_block' ? 0.45 : 0.18,
        })
      );
      const coreMat = track(
        new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.92, metalness: 0.1 })
      );

      if (isUrban) {
        const floorH = spec.height / moduleCount;
        // Exposed concrete elevator core inside the modular stack for layered structural depth
        const core = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.56, spec.height * 0.96, spec.depth * 0.56)),
          coreMat
        );
        core.position.y = spec.height * 0.48;
        pivotGroup.add(core);

        let primaryMesh: THREE.Mesh | null = null;
        for (let m = 0; m < moduleCount; m++) {
          const inset = m === moduleCount - 1 && spec.style === 'stepped_tower' ? 0.84 : 1.0 - m * 0.025;
          const segW = spec.width * inset;
          const segD = spec.depth * inset;
          const segH = floorH * 0.91;
          const segMesh = new THREE.Mesh(track(new THREE.BoxGeometry(segW, segH, segD)), bodyMat);
          segMesh.position.y = m * floorH + segH * 0.5;
          segMesh.castShadow = true;
          segMesh.receiveShadow = true;
          pivotGroup.add(segMesh);
          if (!primaryMesh) primaryMesh = segMesh;

          // Recessed modular floor cornice band separating stacked modules
          const band = new THREE.Mesh(
            track(new THREE.BoxGeometry(segW + 0.28, floorH * 0.11, segD + 0.28)),
            slabMat
          );
          band.position.y = (m + 1) * floorH - floorH * 0.05;
          band.castShadow = true;
          band.receiveShadow = true;
          pivotGroup.add(band);
        }
        bodyMesh = primaryMesh!;
      } else {
        const geo = track(new THREE.BoxGeometry(spec.width, spec.height, spec.depth));
        bodyMesh = new THREE.Mesh(geo, bodyMat);
        bodyMesh.position.y = spec.height * 0.5;
        bodyMesh.castShadow = true;
        bodyMesh.receiveShadow = true;
        pivotGroup.add(bodyMesh);
      }

      const acMat = track(
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.48, metalness: 0.55 })
      );
      if (spec.style === 'skyscraper') {
        const parapet = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.94 + 0.28, 0.45, spec.depth * 0.94 + 0.28)),
          slabMat
        );
        parapet.position.y = spec.height + 0.22;
        const hvac1 = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.24, 0.65, spec.depth * 0.22)),
          acMat
        );
        hvac1.position.set(-spec.width * 0.2, spec.height + 0.65, spec.depth * 0.16);
        const hvac2 = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.18, 0.52, spec.depth * 0.18)),
          acMat
        );
        hvac2.position.set(spec.width * 0.22, spec.height + 0.58, -spec.depth * 0.16);
        const spire = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.08, 0.26, 3.4, 8)),
          track(new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.25 }))
        );
        spire.position.y = spec.height + 2.1;
        const beacon = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.18, 8, 8)),
          track(new THREE.MeshBasicMaterial({ color: 0xff3b3b }))
        );
        beacon.position.y = spec.height + 3.82;
        pivotGroup.add(parapet, hvac1, hvac2, spire, beacon);
      } else if (spec.style === 'stepped_tower') {
        const tier = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.62, 2.2, spec.depth * 0.62)),
          bodyMat
        );
        tier.position.y = spec.height + 1.1;
        tier.castShadow = true;
        const tierCap = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.66, 0.28, spec.depth * 0.66)),
          slabMat
        );
        tierCap.position.y = spec.height + 2.28;
        const dish = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.45, 0.12, 0.5, 8)),
          acMat
        );
        dish.position.set(spec.width * 0.14, spec.height + 2.6, 0);
        dish.rotation.z = -0.35;
        pivotGroup.add(tier, tierCap, dish);
      } else if (
        spec.style === 'barn' ||
        spec.style === 'mountain_lodge' ||
        spec.style === 'beach_cabin' ||
        spec.style === 'hay_shed'
      ) {
        const roofColor =
          spec.style === 'barn'
            ? 0x5c1a1b
            : spec.style === 'mountain_lodge'
              ? 0xdfe9f3
              : spec.style === 'beach_cabin'
                ? 0xd9a05b
                : 0x6b5c3e;
        const roofGeo = track(new THREE.ConeGeometry(Math.max(spec.width, spec.depth) * 0.72, 2.1, 4));
        const roof = new THREE.Mesh(
          roofGeo,
          track(new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.82 }))
        );
        roof.rotation.y = Math.PI * 0.25;
        roof.position.y = spec.height + 1.05;
        roof.castShadow = true;
        pivotGroup.add(roof);
      } else {
        const roof = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.96 + 0.25, 0.36, spec.depth * 0.96 + 0.25)),
          slabMat
        );
        roof.position.y = spec.height + 0.18;
        const acUnit = new THREE.Mesh(
          track(new THREE.BoxGeometry(spec.width * 0.22, 0.55, spec.depth * 0.22)),
          acMat
        );
        acUnit.position.set(0, spec.height + 0.58, 0);
        pivotGroup.add(roof, acUnit);
      }
    }

    // Persistent walkable rubble mound revealed once the collapsing structure hits ground
    const rubbleGroup = new THREE.Group();
    rubbleGroup.visible = false;
    const rubbleRadius = Math.max(spec.width, spec.depth) * 0.62;
    const rubbleHeight = THREE.MathUtils.clamp(spec.height * 0.14, 0.9, 1.45);
    const rubbleTone =
      spec.style === 'barn'
        ? 0x6e2d2d
        : spec.style === 'beach_cabin' || spec.style === 'mountain_lodge' || spec.style === 'hay_shed'
          ? 0x7a5c3d
          : spec.style === 'silo' || spec.style === 'water_tower'
            ? 0x7f8ea3
            : 0x5c6672;
    const rubbleMat = track(
      new THREE.MeshStandardMaterial({
        color: rubbleTone,
        roughness: 0.92,
        metalness: spec.reflective ? 0.32 : 0.08,
      })
    );
    const moundGeo = track(new THREE.CylinderGeometry(rubbleRadius * 0.62, rubbleRadius * 1.15, rubbleHeight, 9));
    const mound = new THREE.Mesh(moundGeo, rubbleMat);
    mound.position.y = rubbleHeight * 0.5;
    mound.receiveShadow = true;
    mound.castShadow = true;
    rubbleGroup.add(mound);

    const chunkGeo = track(new THREE.DodecahedronGeometry(0.68, 0));
    const slabGeo = track(new THREE.BoxGeometry(1.15, 0.42, 0.9));
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + (spec.x * 0.17);
      const dist = rubbleRadius * (0.45 + (i % 3) * 0.36);
      const piece = new THREE.Mesh(i % 2 === 0 ? chunkGeo : slabGeo, rubbleMat);
      const sy = 0.55 + ((i * 7) % 5) * 0.16;
      piece.position.set(Math.cos(a) * dist, sy * 0.38, Math.sin(a) * dist);
      piece.rotation.set((i * 0.8) % 1.4, a, (i * 0.5) % 1.1);
      piece.scale.setScalar(0.85 + (i % 3) * 0.25);
      piece.castShadow = true;
      piece.receiveShadow = true;
      rubbleGroup.add(piece);
    }
    // Subtle glowing pickable boulder beacon atop rubble mound
    const rubbleBeacon = new THREE.Mesh(
      chunkGeo,
      track(
        new THREE.MeshStandardMaterial({
          color: rubbleTone,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.45,
          roughness: 0.85,
        })
      )
    );
    rubbleBeacon.position.set(0, rubbleHeight + 0.65, 0);
    rubbleBeacon.scale.setScalar(1.05);
    rubbleGroup.add(rubbleBeacon);
    group.add(rubbleGroup);

    root.add(group);
    structures.push({
      group,
      pivotGroup,
      bodyMesh,
      rubbleGroup,
      textures: [tex0, tex1, tex2],
      normalMaps: [norm0, norm1, norm2],
      spec,
      pos: new THREE.Vector3(spec.x, 0, spec.z),
      halfW: spec.width * 0.5,
      halfD: spec.depth * 0.5,
      radius: spec.width * 0.5,
      height: spec.height,
      health: spec.maxHealth,
      maxHealth: spec.maxHealth,
      damageLevel: 0,
      alive: true,
      collapseState: 'intact',
      fallAxis: new THREE.Vector3(1, 0, 0),
      fallDir: new THREE.Vector3(0, 0, 1),
      fallAngle: 0,
      fallSpeed: 0,
      fallDustDone: false,
      rubbleHeight,
      rubbleRadius,
      rubbleChunksLeft: 3,
      rubbleBeacon,
      shakeTimer: 0,
      stages: null,
    });
  }

  // --- Biome-specific living world backdrop, caustic planar water & animated props ---
  if (arena.id === 'city') {
    const waterMat = track(
      createCausticWaterMaterial({
        deepColor: 0x0c2238,
        shallowColor: 0x1a4f73,
        causticColor: 0x7fd8ff,
        sunDir: arena.sunPos,
        waveAmp: 0.22,
        causticScale: 0.14,
        opacity: 1.0,
      })
    );
    const waterGeo = track(new THREE.PlaneGeometry(520, 520, 48, 48));
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -8.5;
    root.add(water);
    waterMeshes.push({ mesh: water, mat: waterMat, waterY: -8.5 });

    // Distant skyline silhouettes expanded for 60x60 plateau
    const skyGeo = track(new THREE.BoxGeometry(1, 1, 1));
    const skyMat = track(new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.78, metalness: 0.25 }));
    const count = 48;
    const skyline = new THREE.InstancedMesh(skyGeo, skyMat, count);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.sin(i * 2.7) * 0.05;
      const r = 82 + ((i * 19) % 46);
      const w = 7 + ((i * 7) % 11);
      const h = 22 + ((i * 23) % 52);
      dummy.position.set(Math.cos(a) * r, -8.5 + h * 0.5, Math.sin(a) * r);
      dummy.scale.set(w, h, 7 + ((i * 11) % 9));
      dummy.rotation.y = a + Math.PI * 0.5;
      dummy.updateMatrix();
      skyline.setMatrixAt(i, dummy.matrix);
      const shade = 0.8 + ((i * 13) % 8) * 0.04;
      tint.setRGB(shade * 0.86, shade * 0.92, shade);
      skyline.setColorAt(i, tint);
    }
    skyline.instanceMatrix.needsUpdate = true;
    if (skyline.instanceColor) skyline.instanceColor.needsUpdate = true;
    skyline.computeBoundingSphere();
    root.add(skyline);
    replacedByModel.push(skyline);

    // Orbiting glowing traffic lights around the outer ring
    const trafficCount = 28;
    const trafficGeo = track(new THREE.BoxGeometry(1.2, 0.35, 0.55));
    const trafficMat = track(new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    const traffic = new THREE.InstancedMesh(trafficGeo, trafficMat, trafficCount);
    traffic.frustumCulled = false;
    root.add(traffic);
    animatedCallbacks.push((time) => {
      for (let i = 0; i < trafficCount; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const speed = 0.12 + (i % 4) * 0.03;
        const a = (i / trafficCount) * Math.PI * 2 + time * speed * dir;
        const rad = 46 + (i % 3) * 5;
        dummy.position.set(Math.cos(a) * rad, -6.5, Math.sin(a) * rad);
        dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        traffic.setMatrixAt(i, dummy.matrix);
      }
      traffic.instanceMatrix.needsUpdate = true;
    });
  } else if (arena.id === 'beach') {
    // Caustic planar-reflective ocean surrounding the beach plateau
    const oceanGeo = track(new THREE.PlaneGeometry(520, 520, 56, 56));
    const oceanMat = track(
      createCausticWaterMaterial({
        deepColor: 0x055180,
        shallowColor: 0x1aa8d9,
        causticColor: 0xc2f6ff,
        sunDir: arena.sunPos,
        waveAmp: 0.32,
        causticScale: 0.18,
        opacity: 1.0,
      })
    );
    const ocean = new THREE.Mesh(oceanGeo, oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -3.4;
    root.add(ocean);
    waterMeshes.push({ mesh: ocean, mat: oceanMat, waterY: -3.4 });

    // Swaying coastal palm trees around the 60x60 perimeter
    const palmGroups: THREE.Group[] = [];
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x7c5333, roughness: 0.9 }));
    const leafMat = track(new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.72, side: THREE.DoubleSide }));
    [
      [-26.5, -26.0],
      [26.8, -25.2],
      [-27.0, 25.0],
      [26.2, 25.8],
      [6.5, -27.2],
      [-8.0, 27.0],
    ].forEach(([px, pz], idx) => {
      const p = new THREE.Group();
      p.position.set(px, 0, pz);
      const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.46, 6.8, 7)), trunkMat);
      trunk.position.y = 3.4;
      trunk.rotation.z = idx % 2 === 0 ? 0.14 : -0.14;
      trunk.castShadow = true;
      p.add(trunk);
      for (let f = 0; f < 5; f++) {
        const frond = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 0.12, 0.82)), leafMat);
        const ang = (f / 5) * Math.PI * 2;
        frond.position.set(Math.cos(ang) * 1.55, 6.8, Math.sin(ang) * 1.55);
        frond.rotation.set(0.22, -ang, -0.35);
        p.add(frond);
      }
      root.add(p);
      palmGroups.push(p);
      replacedByModel.push(p);
    });

    // Orbiting seagulls
    const birds: THREE.Group[] = [];
    const birdMat = track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    for (let i = 0; i < 8; i++) {
      const bird = new THREE.Group();
      const wingL = new THREE.Mesh(track(new THREE.BoxGeometry(1.15, 0.08, 0.25)), birdMat);
      wingL.position.x = -0.5;
      const wingR = wingL.clone();
      wingR.position.x = 0.5;
      bird.add(wingL, wingR);
      root.add(bird);
      birds.push(bird);
    }

    animatedCallbacks.push((time) => {
      const modelled = root.getObjectByName('plataformas')?.children.filter((c) => c.name.startsWith('palmera'));
      (modelled ?? palmGroups).forEach((p, idx) => {
        p.rotation.z = Math.sin(time * 1.6 + idx) * 0.04;
      });
      birds.forEach((b, i) => {
        const a = time * (0.3 + i * 0.035) + i * 0.9;
        const r = 24 + (i % 3) * 9;
        b.position.set(Math.cos(a) * r, 12.5 + Math.sin(time * 1.8 + i) * 1.8, Math.sin(a) * r);
        b.rotation.y = -a + Math.PI * 0.5;
        b.children[0].rotation.z = Math.sin(time * 9 + i) * 0.35;
        b.children[1].rotation.z = -Math.sin(time * 9 + i) * 0.35;
      });
    });
  } else if (arena.id === 'mountains') {
    // Distant alpine peaks ring around expanded 60x60 plateau
    const peakGeo = track(new THREE.ConeGeometry(1, 1, 6));
    const peakMat = track(new THREE.MeshStandardMaterial({ color: 0x5c6b7a, roughness: 0.92 }));
    const snowMat = track(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 }));
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const r = 96 + (i % 3) * 18;
      const h = 48 + ((i * 17) % 32);
      const peak = new THREE.Mesh(peakGeo, peakMat);
      peak.scale.set(28, h, 28);
      peak.position.set(Math.cos(a) * r, -14 + h * 0.5, Math.sin(a) * r);
      root.add(peak);
      const cap = new THREE.Mesh(peakGeo, snowMat);
      cap.scale.set(13, h * 0.4, 13);
      cap.position.set(Math.cos(a) * r, -14 + h * 0.8, Math.sin(a) * r);
      root.add(cap);
      replacedByModel.push(peak, cap);
    }

    // Pine trees along 60x60 perimeter
    const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x1e4d3a, roughness: 0.86 }));
    const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.95 }));
    for (let i = 0; i < 18; i++) {
      const side = i % 4;
      const t = (i / 18 - 0.5) * 48;
      const px = side < 2 ? t : side === 2 ? -27.2 : 27.2;
      const pz = side < 2 ? (side === 0 ? -27.2 : 27.2) : t;
      const tree = new THREE.Group();
      tree.position.set(px, 0, pz);
      const tr = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.34, 2.5, 6)), trunkMat);
      tr.position.y = 1.25;
      const c1 = new THREE.Mesh(track(new THREE.ConeGeometry(1.9, 3.8, 7)), pineMat);
      c1.position.y = 3.5;
      const c2 = new THREE.Mesh(track(new THREE.ConeGeometry(1.35, 2.9, 7)), snowMat);
      c2.position.y = 5.4;
      tree.add(tr, c1, c2);
      root.add(tree);
      replacedByModel.push(tree);
    }

    // Drifting snow particles covering full 60x60 arena
    const snowCount = 120;
    const snowGeo = track(new THREE.BufferGeometry());
    const snowPos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      snowPos[i * 3] = (Math.random() - 0.5) * 68;
      snowPos[i * 3 + 1] = Math.random() * 24;
      snowPos[i * 3 + 2] = (Math.random() - 0.5) * 68;
    }
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
    const snowPts = new THREE.Points(
      snowGeo,
      track(new THREE.PointsMaterial({ color: 0xffffff, size: 0.3, transparent: true, opacity: 0.85 }))
    );
    root.add(snowPts);
    animatedCallbacks.push((_time, dt) => {
      const attr = snowGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < snowCount; i++) {
        let y = attr.getY(i) - dt * 2.4;
        let x = attr.getX(i) + Math.sin(i + y * 0.4) * dt * 0.7;
        if (y < 0) y = 24;
        if (x > 34) x = -34;
        attr.setXY(i, x, y);
      }
      attr.needsUpdate = true;
    });
  } else if (arena.id === 'farm') {
    // Farm: lush valley, wooden windmill, swaying crops, drifting clouds, AND caustic farm pond
    const valleyMat = track(new THREE.MeshStandardMaterial({ color: 0x5c7d3b, roughness: 0.94 }));
    const valley = new THREE.Mesh(track(new THREE.PlaneGeometry(520, 520)), valleyMat);
    valley.rotation.x = -Math.PI / 2;
    valley.position.y = -3.8;
    root.add(valley);
    replacedByModel.push(valley);

    // Scenic farm pond with animated caustics & planar reflection at front-south meadow
    const pondMat = track(
      createCausticWaterMaterial({
        deepColor: 0x11495c,
        shallowColor: 0x2a8da1,
        causticColor: 0xb8f3ff,
        sunDir: arena.sunPos,
        waveAmp: 0.055,
        causticScale: 0.42,
        opacity: 0.94,
      })
    );
    const pondGeo = track(new THREE.PlaneGeometry(16, 10, 24, 16));
    const pond = new THREE.Mesh(pondGeo, pondMat);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(-1.0, 0.06, 21.5);
    root.add(pond);
    waterMeshes.push({ mesh: pond, mat: pondMat, waterY: 0.06 });

    // Stone border pebbles around the farm pond
    const stoneMat = track(new THREE.MeshStandardMaterial({ color: 0x7c8085, roughness: 0.9 }));
    const stoneGeo = track(new THREE.DodecahedronGeometry(0.65, 0));
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2;
      const sx = -1.0 + Math.cos(ang) * 8.2;
      const sz = 21.5 + Math.sin(ang) * 5.2;
      const rock = new THREE.Mesh(stoneGeo, stoneMat);
      rock.position.set(sx, 0.14, sz);
      rock.scale.set(1.2, 0.52, 0.9 + (i % 3) * 0.2);
      rock.rotation.y = ang;
      root.add(rock);
      replacedByModel.push(rock);
    }

    // Classic wooden farm windmill at perimeter corner
    const mill = new THREE.Group();
    mill.position.set(-25.0, 0, -25.0);
    const tower = new THREE.Mesh(
      track(new THREE.CylinderGeometry(1.0, 2.0, 11.5, 8)),
      track(new THREE.MeshStandardMaterial({ color: 0x8d5b34, roughness: 0.88 }))
    );
    tower.position.y = 5.75;
    tower.castShadow = true;
    const hub = new THREE.Group();
    hub.position.set(0, 9.0, 1.1);
    const bladeMat = track(new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.72 }));
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 5.8, 0.14)), bladeMat);
      arm.position.set(0, 2.9, 0);
      const pivot = new THREE.Group();
      pivot.rotation.z = (i * Math.PI) / 2;
      pivot.add(arm);
      hub.add(pivot);
    }
    mill.add(tower, hub);
    root.add(mill);
    replacedByModel.push(mill);

    // Instanced golden wheat / corn crop stalks swaying gently along left & right meadows
    const cropCount = 128;
    const cropGeo = track(new THREE.BoxGeometry(0.28, 1.2, 0.28));
    const cropMat = track(new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.84 }));
    const crops = new THREE.InstancedMesh(cropGeo, cropMat, cropCount);
    const dummy = new THREE.Object3D();
    const coords: Array<[number, number]> = [];
    for (let i = 0; i < cropCount; i++) {
      const side = i < 64 ? -1 : 1;
      const idx = i % 64;
      const row = Math.floor(idx / 8);
      const col = idx % 8;
      const cx = side * (20.8 + row * 1.0);
      const cz = -4.0 + col * 1.25;
      coords.push([cx, cz]);
      dummy.position.set(cx, 0.6, cz);
      dummy.scale.set(1, 0.85 + ((i * 7) % 5) * 0.08, 1);
      dummy.updateMatrix();
      crops.setMatrixAt(i, dummy.matrix);
    }
    crops.instanceMatrix.needsUpdate = true;
    crops.computeBoundingSphere();
    root.add(crops);
    replacedByModel.push(crops);

    // Drifting puffy clouds
    const cloudMat = track(new THREE.MeshBasicMaterial({ color: 0xfff8eb, transparent: true, opacity: 0.82 }));
    const clouds: THREE.Group[] = [];
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Group();
      const s1 = new THREE.Mesh(track(new THREE.SphereGeometry(3.2, 10, 8)), cloudMat);
      const s2 = new THREE.Mesh(track(new THREE.SphereGeometry(2.3, 10, 8)), cloudMat);
      s2.position.set(2.7, -0.3, 0);
      const s3 = new THREE.Mesh(track(new THREE.SphereGeometry(2.5, 10, 8)), cloudMat);
      s3.position.set(-2.5, -0.4, 0.2);
      c.add(s1, s2, s3);
      c.position.set((i - 3) * 20, 24 + (i % 3) * 3.5, -46 - (i % 2) * 14);
      root.add(c);
      clouds.push(c);
    }

    animatedCallbacks.push((time) => {
      const modelled = root.getObjectByName('plataformas')?.children;
      const blades = modelled?.find((c) => c.name === 'aspas') ?? hub;
      const basket = platforms.find((p) => p.spec.move?.orbit);
      if (basket) blades.rotation.z = Math.atan2(basket.y + 0.4 - mill.position.y - hub.position.y, basket.x - mill.position.x);
      clouds.forEach((c, i) => {
        c.position.x += 0.025 + (i % 2) * 0.015;
        if (c.position.x > 75) c.position.x = -75;
      });
      if (modelled) {
        for (const row of modelled) {
          if (row.name.startsWith('trigo')) row.rotation.z = Math.sin(time * 2.2 + row.position.x * 0.5) * 0.1;
        }
        const wagon = platforms.findIndex((p) => p.spec.model === 'carreta');
        platformGroups[wagon].getObjectByName('carreta')?.children.forEach((c) => {
          if (c.name.startsWith('rueda')) c.rotation.z = -platforms[wagon].x / 0.55;
        });
        return;
      }
      for (let i = 0; i < cropCount; i++) {
        const [cx, cz] = coords[i];
        dummy.position.set(cx, 0.6, cz);
        dummy.rotation.set(0, 0, Math.sin(time * 2.2 + cx * 0.5 + cz * 0.3) * 0.14);
        dummy.scale.set(1, 0.85 + ((i * 7) % 5) * 0.08, 1);
        dummy.updateMatrix();
        crops.setMatrixAt(i, dummy.matrix);
      }
      crops.instanceMatrix.needsUpdate = true;
    });
  } else if (arena.id === 'volcano') {
    // Boiling molten lava sea surrounding the volcanic caldera plateau
    const lavaMat = track(
      createCausticWaterMaterial({
        deepColor: 0x591206,
        shallowColor: 0xc93a0e,
        causticColor: 0xffd166,
        sunDir: arena.sunPos,
        waveAmp: 0.28,
        causticScale: 0.14,
        opacity: 1.0,
        skyColor: 0xff7a2e,
      })
    );
    const lavaGeo = track(new THREE.PlaneGeometry(520, 520, 48, 48));
    const lava = new THREE.Mesh(lavaGeo, lavaMat);
    lava.rotation.x = -Math.PI / 2;
    lava.position.y = -4.2;
    root.add(lava);
    waterMeshes.push({ mesh: lava, mat: lavaMat, waterY: -4.2 });

    // Jagged obsidian volcanic rim peaks
    const peakGeo = track(new THREE.ConeGeometry(1, 1, 6));
    const rockMat = track(new THREE.MeshStandardMaterial({ color: 0x261614, roughness: 0.88, metalness: 0.18 }));
    const glowMat = track(new THREE.MeshBasicMaterial({ color: 0xff5a1f }));
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 84 + (i % 3) * 20;
      const h = 38 + ((i * 19) % 34);
      const peak = new THREE.Mesh(peakGeo, rockMat);
      peak.scale.set(24, h, 24);
      peak.position.set(Math.cos(a) * r, -10 + h * 0.5, Math.sin(a) * r);
      root.add(peak);
      replacedByModel.push(peak);
      if (i % 4 === 0) {
        const cap = new THREE.Mesh(track(new THREE.CylinderGeometry(2.6, 5.2, 2.2, 8)), glowMat);
        cap.position.set(Math.cos(a) * r, -10 + h + 0.2, Math.sin(a) * r);
        root.add(cap);
        replacedByModel.push(cap);
      }
    }
    // Glowing lava pools along perimeter corners
    const poolGeo = track(new THREE.CircleGeometry(3.2, 16));
    const poolMat = track(new THREE.MeshBasicMaterial({ color: 0xff5a1f, transparent: true, opacity: 0.82 }));
    [
      [-23.5, -21.5],
      [23.5, -21.5],
      [-23.5, 21.5],
      [23.5, 21.5],
    ].forEach(([px, pz]) => {
      const pool = new THREE.Mesh(poolGeo, poolMat);
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(px, 0.05, pz);
      root.add(pool);
      replacedByModel.push(pool);
    });
  } else if (arena.id === 'harbor') {
    // Deep reflective night harbor sea
    const seaMat = track(
      createCausticWaterMaterial({
        deepColor: 0x041224,
        shallowColor: 0x0d3659,
        causticColor: 0x38bdf8,
        sunDir: arena.sunPos,
        waveAmp: 0.24,
        causticScale: 0.16,
        opacity: 1.0,
      })
    );
    const seaGeo = track(new THREE.PlaneGeometry(520, 520, 48, 48));
    const sea = new THREE.Mesh(seaGeo, seaMat);
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -3.8;
    root.add(sea);
    waterMeshes.push({ mesh: sea, mat: seaMat, waterY: -3.8 });

    // Distant illuminated harbor cranes & neon beacons
    const craneMat = track(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.72 }));
    const cyanGlow = track(new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    const amberGlow = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
    const beaconMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const z = -22 + (i % 3) * 22;
      const crane = new THREE.Group();
      crane.position.set(side * 42, -3.5, z);
      const mast = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 24, 2.4)), craneMat);
      mast.position.y = 12;
      const boom = new THREE.Mesh(track(new THREE.BoxGeometry(18, 1.4, 1.4)), craneMat);
      boom.position.set(-side * 7, 22, 0);
      const light = new THREE.Mesh(track(new THREE.SphereGeometry(0.65, 8, 8)), i % 2 === 0 ? cyanGlow : amberGlow);
      light.position.set(-side * 15, 22.8, 0);
      crane.add(mast, boom, light);
      root.add(crane);
      replacedByModel.push(crane);
      beaconMeshes.push(light);
    }

    // Perimeter neon dock bollards
    const bollardGeo = track(new THREE.BoxGeometry(0.7, 1.8, 0.7));
    for (let i = -24; i <= 24; i += 12) {
      const b1 = new THREE.Mesh(bollardGeo, craneMat);
      b1.position.set(i, 0.9, 28.6);
      const cap1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.8, 0.25, 0.8)), cyanGlow);
      cap1.position.set(i, 1.88, 28.6);
      root.add(b1, cap1);
      replacedByModel.push(b1, cap1);
    }

    animatedCallbacks.push((time) => {
      beaconMeshes.forEach((b, i) => {
        b.scale.setScalar(0.85 + Math.sin(time * 4.5 + i * 1.3) * 0.28);
      });
    });
  }

  // --- Biome-specific ambient weather particle system ---
  const weatherLabel =
    arena.id === 'city'
      ? 'Lluvia y bruma'
      : arena.id === 'beach'
        ? 'Brisa marina'
        : arena.id === 'mountains'
          ? 'Ventisca alpina'
          : arena.id === 'volcano'
            ? 'Ceniza y brasas'
            : arena.id === 'harbor'
              ? 'Niebla nocturna'
              : 'Polen y luciérnagas';

  const spriteCanvas = document.createElement('canvas');
  spriteCanvas.width = 64;
  spriteCanvas.height = 64;
  const sCtx = spriteCanvas.getContext('2d');
  if (sCtx) {
    if (arena.id === 'city' || arena.id === 'harbor') {
      const grad = sCtx.createLinearGradient(32, 4, 32, 60);
      grad.addColorStop(0, 'rgba(186,230,253,0)');
      grad.addColorStop(0.5, 'rgba(186,230,253,0.85)');
      grad.addColorStop(1, 'rgba(186,230,253,0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(29, 2, 6, 60);
    } else {
      const grad = sCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.45, 'rgba(255,255,255,0.65)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      sCtx.fillStyle = grad;
      sCtx.fillRect(0, 0, 64, 64);
    }
  }
  const weatherTex = track(new THREE.CanvasTexture(spriteCanvas));

  const wCount = arena.id === 'city' || arena.id === 'harbor' ? 280 : arena.id === 'mountains' ? 320 : 190;
  const wPos = new Float32Array(wCount * 3);
  const wSpeed = new Float32Array(wCount * 3);
  for (let i = 0; i < wCount; i++) {
    wPos[i * 3] = (Math.random() - 0.5) * 76;
    wPos[i * 3 + 1] = Math.random() * 28 + 0.5;
    wPos[i * 3 + 2] = (Math.random() - 0.5) * 76;

    if (arena.id === 'city' || arena.id === 'harbor') {
      wSpeed[i * 3] = -2.4 - Math.random() * 1.2;
      wSpeed[i * 3 + 1] = -20.0 - Math.random() * 8.0;
      wSpeed[i * 3 + 2] = 0.8 + Math.random() * 0.5;
    } else if (arena.id === 'mountains') {
      wSpeed[i * 3] = 4.2 + Math.random() * 2.5;
      wSpeed[i * 3 + 1] = -3.6 - Math.random() * 2.0;
      wSpeed[i * 3 + 2] = 1.6 + Math.random() * 1.2;
    } else if (arena.id === 'volcano') {
      // Rising glowing embers
      wSpeed[i * 3] = (Math.random() - 0.5) * 2.2;
      wSpeed[i * 3 + 1] = 2.6 + Math.random() * 3.4;
      wSpeed[i * 3 + 2] = (Math.random() - 0.5) * 2.2;
    } else if (arena.id === 'beach') {
      wSpeed[i * 3] = 2.6 + Math.random() * 1.4;
      wSpeed[i * 3 + 1] = 0.6 + Math.random() * 0.9;
      wSpeed[i * 3 + 2] = 1.2 + Math.random() * 1.2;
    } else {
      // Farm golden fireflies / pollen
      wSpeed[i * 3] = (Math.random() - 0.5) * 1.2;
      wSpeed[i * 3 + 1] = 0.3 + Math.random() * 0.6;
      wSpeed[i * 3 + 2] = (Math.random() - 0.5) * 1.2;
    }
  }

  const weatherGeo = track(new THREE.BufferGeometry());
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
  const weatherColor =
    arena.id === 'city'
      ? 0xb8dcff
      : arena.id === 'harbor'
        ? 0x67e8f9
        : arena.id === 'mountains'
          ? 0xf1f5f9
          : arena.id === 'volcano'
            ? 0xff7b29
            : arena.id === 'beach'
              ? 0xe0f7ff
              : 0xfde047;
  const weatherMat = track(
    new THREE.PointsMaterial({
      map: weatherTex,
      color: weatherColor,
      size:
        arena.id === 'city' || arena.id === 'harbor'
          ? 1.1
          : arena.id === 'mountains'
            ? 0.58
            : arena.id === 'volcano' || arena.id === 'farm'
              ? 0.68
              : 0.45,
      transparent: true,
      opacity:
        arena.id === 'city' || arena.id === 'harbor'
          ? 0.52
          : arena.id === 'mountains'
            ? 0.78
            : arena.id === 'volcano'
              ? 0.85
              : 0.6,
      depthWrite: false,
      blending:
        arena.id === 'farm' || arena.id === 'volcano' ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
  );
  const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
  weatherPoints.frustumCulled = false;
  root.add(weatherPoints);

  animatedCallbacks.push((time, dt) => {
    const attr = weatherGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < wCount; i++) {
      const i3 = i * 3;
      arr[i3] += wSpeed[i3] * dt + (arena.id === 'farm' ? Math.sin(time * 1.6 + i) * dt * 0.65 : 0);
      arr[i3 + 1] += wSpeed[i3 + 1] * dt + (arena.id === 'farm' ? Math.cos(time * 1.3 + i * 0.7) * dt * 0.4 : 0);
      arr[i3 + 2] += wSpeed[i3 + 2] * dt;

      if (arr[i3 + 1] < 0.2) {
        arr[i3 + 1] = 28;
        arr[i3] = (Math.random() - 0.5) * 76;
        arr[i3 + 2] = (Math.random() - 0.5) * 76;
      } else if (arr[i3 + 1] > 28) {
        arr[i3 + 1] = 0.6;
      }
      if (arr[i3] > 38) arr[i3] = -38;
      if (arr[i3] < -38) arr[i3] = 38;
      if (arr[i3 + 2] > 38) arr[i3 + 2] = -38;
      if (arr[i3 + 2] < -38) arr[i3 + 2] = 38;
    }
    attr.needsUpdate = true;

    // Gentle hover/spin on pickable rubble beacons
    for (const s of structures) {
      if (s.collapseState === 'rubble' && s.rubbleChunksLeft > 0) {
        s.rubbleBeacon.visible = true;
        s.rubbleBeacon.rotation.y = time * 1.9 + s.pos.x;
        s.rubbleBeacon.position.y = s.rubbleHeight + 0.62 + Math.sin(time * 3.8 + s.pos.z) * 0.12;
      } else {
        s.rubbleBeacon.visible = false;
      }
    }
  });

  // Ring buffer of 8 dynamic water ripples fed into all caustic water shaders
  let currentTime = 0;
  let rippleWriteIdx = 0;
  const ripplePool: THREE.Vector4[] = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0));
  const pushWaterRipple = (x: number, z: number, strength = 1.0) => {
    ripplePool[rippleWriteIdx].set(x, z, currentTime, Math.min(2.2, Math.max(0.25, strength)));
    rippleWriteIdx = (rippleWriteIdx + 1) % 8;
    for (const w of waterMeshes) {
      const u = w.mat.uniforms.uRipples?.value as THREE.Vector4[] | undefined;
      if (u && u.length === 8) {
        for (let i = 0; i < 8; i++) u[i].copy(ripplePool[i]);
      }
    }
  };

  const modelReady = arena.modelUrl
    ? attachArenaModel(arena.modelUrl, root, structures, platforms, platformGroups, replacedByModel, reflectiveMaterials, envMap, () => disposed).then(() => {
        // The modelled floor takes y = 0; the box stays as the cliff underneath it.
        ground.position.y -= 0.04;
      })
    : null;

  return {
    root,
    structures,
    platforms,
    reflectiveMaterials,
    waterMeshes,
    weatherLabel,
    pushWaterRipple,
    modelReady,
    updateAmbient: (time: number, dt: number) => {
      currentTime = time;
      for (const fn of animatedCallbacks) fn(time, dt);
    },
    dispose: () => {
      disposed = true;
      disposables.forEach((d) => d.dispose());
    },
  };
}
