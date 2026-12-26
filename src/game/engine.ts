import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SoundEngine } from './audio';
import { buildKaijuRig, KaijuRig } from './kaijuModels';
import { getSpeciesById, MUTATIONS } from './roster';
import {
  createArenaFloorTexture,
  createBuildingFacadeTexture,
  createContactShadowTexture,
  createHazardTexture,
  createSkyGradientTexture,
} from './textures';
import {
  CombatState,
  FighterSnapshot,
  GamePhase,
  GameSnapshot,
  KaijuMutation,
  KaijuSpecies,
  MutationEffectType,
} from './types';

// Exact constants from KaijuBrawler Godot project
const GRAVITY = 9.8 * 2.2; // 21.56 m/s^2
const ARENA_HALF_W = 20.0; // Ground BoxShape3D (40, 1, 40)
const ARENA_HALF_D = 20.0;
const BLAST_HALF_W = 30.0; // BlastZone BoxShape3D (60, 40, 60)
const BLAST_HALF_H = 20.0;
const BLAST_HALF_D = 30.0;
const STARTING_STOCKS = 3;

const KILL_CAM_SLOW_SCALE = 0.16;
const KILL_CAM_REAL_DURATION = 0.68;

// Pre-allocated math helpers to avoid GC churn inside the frame loop
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface FighterEntity {
  id: 'player' | 'enemy';
  isPlayer: boolean;
  species: KaijuSpecies;
  rig: KaijuRig;
  shadowDisc: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  isOnFloor: boolean;
  combatState: CombatState;
  damagePercent: number;
  weight: number;
  walkSpeed: number;
  jumpVelocity: number;
  airControl: number;
  shieldHealth: number;
  maxShieldHealth: number;
  canAirDodge: boolean;
  isInvulnerable: boolean;
  stateTimer: number;
  guardHeld: boolean;
  parryToShieldTimer: number;
  attackAnimTimer: number;
  attackCooldown: number;
  specialCooldown: number;
  grabCooldown: number;
  hitFlashTimer: number;
  walkPhase: number;
  stocks: number;
  kos: number;
  lastAttacker: FighterEntity | null;
  lastHitLabel: string;
  aiTimer: number;
  aiShieldTimer: number;
  aiStrafeSign: number;
}

interface BuildingEntity {
  mesh: THREE.Mesh;
  roofMesh: THREE.Mesh;
  pos: THREE.Vector3;
  halfW: number;
  height: number;
  halfD: number;
  health: number;
  maxHealth: number;
  damagedSwapped: boolean;
  alive: boolean;
  shakeTimer: number;
}

interface HazardEntity {
  group: THREE.Group;
  pos: THREE.Vector3;
  health: number;
  blastRadius: number;
  blastDamage: number;
  alive: boolean;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  dir: THREE.Vector3;
  speed: number;
  damage: number;
  knockback: number;
  shooter: FighterEntity;
  deflectCount: number;
  life: number;
  colorHex: number;
}

interface ParticleEntity {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  life: number;
  maxLife: number;
  gravityScale: number;
  scaleStart: number;
  scaleEnd: number;
}

interface ShockRingEntity {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxScale: number;
}

export class KaijuArenaEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: GameSnapshot) => void;
  private sound = new SoundEngine();

  private isSoftwareGl = false;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private frameId = 0;
  private lastTimestamp = 0;
  private disposed = false;

  private phase: GamePhase = 'select';
  private matchTime = 0;
  private winner: 'player' | 'enemy' | null = null;
  private selectedPlayerId: KaijuSpecies['speciesId'] = 'pyroclast';
  private selectedEnemyId: KaijuSpecies['speciesId'] = 'mecha_kong';
  private selectedMutation: KaijuMutation = MUTATIONS[0];

  // Kill-Cam Manager state (mirrors scripts/core/kill_cam_manager.gd)
  private killCamActive = false;
  private killCamElapsedReal = 0;
  private killCamImpactPos = new THREE.Vector3();
  private timeScale = 1.0;
  private screenShake = 0;
  private orbitAngle = 0.25;

  // Entities
  private player!: FighterEntity;
  private enemy!: FighterEntity;
  private buildings: BuildingEntity[] = [];
  private hazards: HazardEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private particles: ParticleEntity[] = [];
  private shockRings: ShockRingEntity[] = [];

  // Shared procedural textures & geometries
  private buildingTexHealthy!: THREE.CanvasTexture;
  private buildingTexDamaged!: THREE.CanvasTexture;
  private hazardTex!: THREE.CanvasTexture;
  private contactShadowTex!: THREE.CanvasTexture;
  private sharedDebrisGeo!: THREE.BoxGeometry;
  private sharedSparkGeo!: THREE.SphereGeometry;
  private sharedRingGeo!: THREE.RingGeometry;
  private sharedProjGeo!: THREE.SphereGeometry;

  // Banner event notifications
  private eventBanner: { text: string; color: string; seq: number } | null = null;
  private bannerTimer = 0;
  private bannerSeq = 0;
  private snapshotTimer = 0;
  private webglError: string | null = null;

  // Input state (matching project.godot input map)
  private keys = new Set<string>();
  private justPressed = new Set<string>();
  private guardJustReleased = false;

  constructor(container: HTMLElement, onSnapshot: (snap: GameSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;

    this.initScene();
    this.buildEnvironment();
    this.spawnArenaProps();
    this.spawnFighters();
    this.bindEvents();
    this.emitSnapshot();

    this.lastTimestamp = performance.now();
    this.tick(this.lastTimestamp);
  }

  private initScene(): void {
    this.isSoftwareGl = detectSoftwareWebGL();
    try {
      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      this.webglError = 'WebGL is unavailable in this browser context.';
      return;
    }

    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.webglError = 'WebGL rendering context was lost.';
      this.emitSnapshot();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.webglError = null;
      this.emitSnapshot();
    });

    this.scene = new THREE.Scene();
    const skyTex = createSkyGradientTexture();
    this.scene.background = skyTex;
    this.scene.fog = new THREE.FogExp2(0x3a4858, 0.0085);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 350);
    this.camera.position.set(0, 14, 24);
    this.camera.lookAt(0, 2, 0);
    _camCurrentLook.set(0, 2, 0);

    // 3-point dusk sunlight + cool sky/ground HemisphereLight
    const hemi = new THREE.HemisphereLight(0x9bc4ec, 0x3b3530, 0.9);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffcf9e, 2.35);
    sun.position.set(22, 34, 18);
    sun.castShadow = !this.isSoftwareGl;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -28;
    sun.shadow.camera.right = 28;
    sun.shadow.camera.top = 28;
    sun.shadow.camera.bottom = -28;
    sun.shadow.camera.near = 4;
    sun.shadow.camera.far = 95;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.025;
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x70b8ff, 0.95);
    rim.position.set(-20, 16, -24);
    this.scene.add(rim);

    // Shared procedural textures & reusable geometries
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.buildingTexHealthy = createBuildingFacadeTexture(maxAniso, false, '#4c5b6e');
    this.buildingTexDamaged = createBuildingFacadeTexture(maxAniso, true, '#3a3c42');
    this.hazardTex = createHazardTexture(maxAniso);
    this.contactShadowTex = createContactShadowTexture();
    this.sharedDebrisGeo = new THREE.BoxGeometry(0.55, 0.55, 0.55);
    this.sharedSparkGeo = new THREE.SphereGeometry(0.28, 7, 6);
    this.sharedRingGeo = new THREE.RingGeometry(0.75, 1.0, 28);
    this.sharedProjGeo = new THREE.SphereGeometry(0.62, 16, 12);
  }

  private buildEnvironment(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Main playable concrete plateau (exact 40x1x40 from test_arena.tscn, top surface at y=0)
    const floorTex = createArenaFloorTexture(maxAniso);
    const floorMat = new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.88,
      metalness: 0.08,
    });
    const sideMat = new THREE.MeshStandardMaterial({
      color: 0x262c35,
      roughness: 0.92,
      metalness: 0.12,
    });
    const groundGeo = new THREE.BoxGeometry(ARENA_HALF_W * 2, 1.2, ARENA_HALF_D * 2);
    const ground = new THREE.Mesh(groundGeo, [sideMat, sideMat, floorMat, sideMat, sideMat, sideMat]);
    ground.position.set(0, -0.6, 0);
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Heavy structural foundation pillars descending into the bay
    const pierMat = new THREE.MeshStandardMaterial({ color: 0x1d242d, roughness: 0.9, metalness: 0.15 });
    const pierGeo = new THREE.BoxGeometry(5, 14, 5);
    [
      [-15, -7.8, -15],
      [15, -7.8, -15],
      [-15, -7.8, 15],
      [15, -7.8, 15],
      [0, -7.8, 0],
    ].forEach(([x, y, z]) => {
      const pier = new THREE.Mesh(pierGeo, pierMat);
      pier.position.set(x, y, z);
      this.scene.add(pier);
    });

    // Subtle glowing blast-zone boundary frame beneath the platform rim
    const bzEdgeMat = new THREE.MeshBasicMaterial({
      color: 0xff6b35,
      transparent: true,
      opacity: 0.24,
    });
    const edgeN = new THREE.Mesh(new THREE.BoxGeometry(ARENA_HALF_W * 2 + 0.3, 0.12, 0.18), bzEdgeMat);
    edgeN.position.set(0, 0.02, -ARENA_HALF_D);
    const edgeS = edgeN.clone();
    edgeS.position.z = ARENA_HALF_D;
    const edgeW = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, ARENA_HALF_D * 2 + 0.3), bzEdgeMat);
    edgeW.position.set(-ARENA_HALF_W, 0.02, 0);
    const edgeE = edgeW.clone();
    edgeE.position.x = ARENA_HALF_W;
    this.scene.add(edgeN, edgeS, edgeW, edgeE);

    // Surrounding ocean bay surface so arena sits in a real coastal world
    const waterGeo = new THREE.PlaneGeometry(420, 420);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x162838,
      roughness: 0.26,
      metalness: 0.65,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = -8.5;
    this.scene.add(water);

    // Distant city skyline monoliths via InstancedMesh (perimeter depth)
    const skyBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const skyBoxMat = new THREE.MeshStandardMaterial({
      color: 0x263240,
      roughness: 0.78,
      metalness: 0.22,
    });
    const count = 42;
    const skyline = new THREE.InstancedMesh(skyBoxGeo, skyBoxMat, count);
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.sin(i * 3.1) * 0.06);
      const radius = 64 + ((i * 19) % 44);
      const w = 6 + ((i * 7) % 10);
      const h = 18 + ((i * 23) % 48);
      const d = 6 + ((i * 11) % 9);
      dummy.position.set(Math.cos(angle) * radius, -8.5 + h / 2, Math.sin(angle) * radius);
      dummy.scale.set(w, h, d);
      dummy.rotation.y = angle + Math.PI * 0.5;
      dummy.updateMatrix();
      skyline.setMatrixAt(i, dummy.matrix);
      const shade = 0.78 + ((i * 13) % 10) * 0.04;
      tint.setRGB(shade * 0.85, shade * 0.92, shade);
      skyline.setColorAt(i, tint);
    }
    skyline.instanceMatrix.needsUpdate = true;
    if (skyline.instanceColor) skyline.instanceColor.needsUpdate = true;
    skyline.computeBoundingSphere();
    this.scene.add(skyline);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private spawnArenaProps(): void {
    // Clear existing props
    for (const b of this.buildings) {
      this.scene.remove(b.mesh, b.roofMesh);
      b.mesh.geometry.dispose();
      (b.mesh.material as THREE.Material).dispose();
      b.roofMesh.geometry.dispose();
      (b.roofMesh.material as THREE.Material).dispose();
    }
    this.buildings = [];

    for (const h of this.hazards) {
      this.scene.remove(h.group);
    }
    this.hazards = [];

    // Exact central building from test_arena.tscn (0, 0, -8) + two flanking towers
    const buildingPositions: Array<[number, number, number]> = [
      [0, 0, -8.5],
      [-11.5, 0, -10.0],
      [11.5, 0, -10.0],
    ];
    for (const [x, y, z] of buildingPositions) {
      const mat = new THREE.MeshStandardMaterial({
        map: this.buildingTexHealthy,
        roughness: 0.62,
        metalness: 0.25,
      });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(4, 8, 4), mat);
      mesh.position.set(x, y + 4, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);

      const roofMat = new THREE.MeshStandardMaterial({
        color: 0x2a313a,
        roughness: 0.85,
        metalness: 0.2,
      });
      const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(4.24, 0.36, 4.24), roofMat);
      roofMesh.position.set(x, y + 8.18, z);
      roofMesh.castShadow = true;
      this.scene.add(roofMesh);

      this.buildings.push({
        mesh,
        roofMesh,
        pos: new THREE.Vector3(x, y, z),
        halfW: 2.0,
        height: 8.0,
        halfD: 2.0,
        health: 100.0,
        maxHealth: 100.0,
        damagedSwapped: false,
        alive: true,
        shakeTimer: 0,
      });
    }

    // Explosive energy barrels / arena hazards (mirrors scripts/arena/arena_hazard.gd)
    const hazardPositions: Array<[number, number, number]> = [
      [-8.0, 0, 5.5],
      [8.0, 0, 5.5],
    ];
    const bodyMat = new THREE.MeshStandardMaterial({
      map: this.hazardTex,
      roughness: 0.45,
      metalness: 0.52,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: 0xff6b2b,
      emissive: 0xff3b00,
      emissiveIntensity: 0.85,
      roughness: 0.3,
      metalness: 0.2,
    });
    for (const [x, y, z] of hazardPositions) {
      const group = new THREE.Group();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 2.2, 16), bodyMat.clone());
      cyl.position.y = 1.1;
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.72, 0.24, 16), capMat.clone());
      cap.position.y = 2.26;
      group.add(cyl, cap);
      group.position.set(x, y, z);
      this.scene.add(group);

      this.hazards.push({
        group,
        pos: new THREE.Vector3(x, y, z),
        health: 25.0,
        blastRadius: 8.0,
        blastDamage: 22.0,
        alive: true,
      });
    }
  }

  private createFighter(id: 'player' | 'enemy', species: KaijuSpecies, spawnX: number, yaw: number): FighterEntity {
    const rig = buildKaijuRig(species);
    rig.root.position.set(spawnX, 0, 0);
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);

    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    });
    const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(spawnX, 0.03, 0);
    this.scene.add(shadowDisc);

    const bonusWeight =
      id === 'player' && this.selectedMutation.effectType === MutationEffectType.SUPER_ARMOR_WEIGHT
        ? this.selectedMutation.magnitude
        : 0;

    return {
      id,
      isPlayer: id === 'player',
      species,
      rig,
      shadowDisc,
      pos: new THREE.Vector3(spawnX, 0, 0),
      vel: new THREE.Vector3(),
      yaw,
      isOnFloor: true,
      combatState: CombatState.NORMAL,
      damagePercent: 0,
      weight: species.baseWeight + bonusWeight,
      walkSpeed: species.walkSpeed,
      jumpVelocity: species.jumpVelocity,
      airControl: species.airControl,
      shieldHealth: 100,
      maxShieldHealth: 100,
      canAirDodge: true,
      isInvulnerable: false,
      stateTimer: 0,
      guardHeld: false,
      parryToShieldTimer: 0,
      attackAnimTimer: 0,
      attackCooldown: 0,
      specialCooldown: 0,
      grabCooldown: 0,
      hitFlashTimer: 0,
      walkPhase: 0,
      stocks: STARTING_STOCKS,
      kos: 0,
      lastAttacker: null,
      lastHitLabel: '',
      aiTimer: 0.25,
      aiShieldTimer: 0,
      aiStrafeSign: 1,
    };
  }

  private disposeFighter(fighter: FighterEntity | undefined): void {
    if (!fighter) return;
    this.scene.remove(fighter.rig.root, fighter.shadowDisc);
    fighter.rig.disposables.forEach((d) => d.dispose());
    fighter.shadowDisc.geometry.dispose();
    (fighter.shadowDisc.material as THREE.Material).dispose();
  }

  private spawnFighters(): void {
    this.disposeFighter(this.player);
    this.disposeFighter(this.enemy);
    this.player = this.createFighter('player', getSpeciesById(this.selectedPlayerId), -5.0, Math.PI * 0.5);
    this.enemy = this.createFighter('enemy', getSpeciesById(this.selectedEnemyId), 5.0, -Math.PI * 0.5);
  }

  private clearProjectiles(): void {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.projectiles = [];
  }

  // Public control API called by React UI
  public setSelection(
    playerId: KaijuSpecies['speciesId'],
    enemyId: KaijuSpecies['speciesId'],
    mutation: KaijuMutation
  ): void {
    this.selectedPlayerId = playerId;
    this.selectedEnemyId = enemyId;
    this.selectedMutation = mutation;
    this.spawnFighters();
    this.emitSnapshot();
  }

  public startMatch(): void {
    this.sound.unlock();
    this.clearProjectiles();
    this.spawnArenaProps();
    this.spawnFighters();
    this.matchTime = 0;
    this.winner = null;
    this.killCamActive = false;
    this.timeScale = 1.0;
    this.screenShake = 0;
    this.phase = 'playing';
    this.postBanner('FIGHT!', '#ffb347');
    this.emitSnapshot();
  }

  public togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.emitSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.lastTimestamp = performance.now();
      this.emitSnapshot();
    }
  }

  public returnToSelect(): void {
    this.clearProjectiles();
    this.killCamActive = false;
    this.timeScale = 1.0;
    this.phase = 'select';
    this.spawnArenaProps();
    this.spawnFighters();
    this.emitSnapshot();
  }

  public toggleMute(): void {
    this.sound.muted = !this.sound.muted;
    this.emitSnapshot();
  }

  public triggerTouchAction(action: 'attack' | 'special' | 'jump' | 'guard' | 'dodge' | 'grab'): void {
    this.sound.unlock();
    if (action === 'attack') this.justPressed.add('attack_normal');
    if (action === 'special') this.justPressed.add('attack_special');
    if (action === 'jump') this.justPressed.add('jump');
    if (action === 'dodge') this.justPressed.add('dodge');
    if (action === 'grab') this.justPressed.add('grab');
    if (action === 'guard') {
      this.justPressed.add('guard');
      this.keys.add('ShiftLeft');
      window.setTimeout(() => {
        this.keys.delete('ShiftLeft');
        this.guardJustReleased = true;
      }, 420);
    }
  }

  private postBanner(text: string, color: string): void {
    this.bannerSeq += 1;
    this.eventBanner = { text, color, seq: this.bannerSeq };
    this.bannerTimer = 1.35;
    this.emitSnapshot();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.container.addEventListener('mousedown', this.handleMouseDown);
    this.container.addEventListener('contextmenu', this.handleContextMenu);
  }

  private handleResize = (): void => {
    if (!this.renderer || this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    this.sound.unlock();
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.phase === 'playing' || this.phase === 'paused') {
        this.togglePause();
        return;
      }
    }
    if (!this.keys.has(e.code)) {
      this.keys.add(e.code);
      if (e.code === 'Space') this.justPressed.add('jump');
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.justPressed.add('guard');
      if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'KeyL') this.justPressed.add('dodge');
      if (e.code === 'KeyF') this.justPressed.add('grab');
      if (e.code === 'KeyJ') this.justPressed.add('attack_normal');
      if (e.code === 'KeyK') this.justPressed.add('attack_special');
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      this.guardJustReleased = true;
    }
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    if ((e.target as HTMLElement)?.closest('button')) return;
    this.sound.unlock();
    if (e.button === 0) this.justPressed.add('attack_normal');
    if (e.button === 2) this.justPressed.add('attack_special');
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private spawnBurst(pos: THREE.Vector3, colorHex: number, count: number, speed = 10, isDebris = false): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: isDebris ? 0x000000 : colorHex,
        emissiveIntensity: isDebris ? 0 : 1.1,
        roughness: isDebris ? 0.85 : 0.35,
      });
      const mesh = new THREE.Mesh(isDebris ? this.sharedDebrisGeo : this.sharedSparkGeo, mat);
      mesh.position.copy(pos);
      const angle = Math.random() * Math.PI * 2;
      const elev = Math.random() * 0.85 + 0.15;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const vel = new THREE.Vector3(Math.cos(angle) * spd, elev * spd, Math.sin(angle) * spd);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel,
        rotVel: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9, (Math.random() - 0.5) * 9),
        life: 0,
        maxLife: isDebris ? 0.85 + Math.random() * 0.45 : 0.35 + Math.random() * 0.25,
        gravityScale: isDebris ? 1.0 : 0.3,
        scaleStart: isDebris ? 0.8 + Math.random() * 0.9 : 0.7 + Math.random() * 0.6,
        scaleEnd: 0.05,
      });
    }
  }

  private spawnShockRing(pos: THREE.Vector3, colorHex: number, maxScale = 4.5, duration = 0.32): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.sharedRingGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, Math.max(0.12, pos.y + 0.4), pos.z);
    this.scene.add(mesh);
    this.shockRings.push({
      mesh,
      life: 0,
      maxLife: duration,
      maxScale,
    });
  }

  // Exact KillCamManager logic from scripts/core/kill_cam_manager.gd
  private triggerKillCam(impactPos: THREE.Vector3): void {
    if (this.killCamActive) return;
    this.killCamActive = true;
    this.killCamElapsedReal = 0;
    this.killCamImpactPos.copy(impactPos);
    this.timeScale = KILL_CAM_SLOW_SCALE;
    this.screenShake = 1.0;
    this.sound.playKillCam();
    this.spawnShockRing(impactPos, 0xffd166, 7.2, 0.48);
    this.postBanner('KILL CAM!', '#ff6b4a');
  }

  private updateKillCam(realDelta: number): void {
    if (!this.killCamActive) return;
    this.killCamElapsedReal += realDelta;
    const blendStart = KILL_CAM_REAL_DURATION * 0.75;
    if (this.killCamElapsedReal >= blendStart) {
      const t = THREE.MathUtils.clamp(
        (this.killCamElapsedReal - blendStart) / (KILL_CAM_REAL_DURATION - blendStart),
        0,
        1
      );
      this.timeScale = THREE.MathUtils.lerp(KILL_CAM_SLOW_SCALE, 1.0, t);
    }
    if (this.killCamElapsedReal >= KILL_CAM_REAL_DURATION) {
      this.killCamActive = false;
      this.timeScale = 1.0;
    }
  }

  private performDodge(f: FighterEntity): void {
    if (!f.isOnFloor && !f.canAirDodge) return;
    if (!f.isOnFloor) f.canAirDodge = false;
    f.combatState = CombatState.DODGING;
    f.isInvulnerable = true;
    f.stateTimer = 0.28;
    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    f.vel.x += fwdX * 14.0;
    f.vel.z += fwdZ * 14.0;
    this.sound.playDodge();
    this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.0, f.pos.z), 0xcceeff, 6, 6, false);
  }

  private performMeleeAttack(f: FighterEntity): void {
    if (f.attackCooldown > 0) return;
    f.attackCooldown = 0.34;
    f.attackAnimTimer = 0.22;
    f.rig.attackFlash.visible = true;

    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const attackPos = _vecA.set(f.pos.x + fwdX * 2.35, f.pos.y + 1.25, f.pos.z + fwdZ * 2.35);

    const other = f.isPlayer ? this.enemy : this.player;
    const distToOther = attackPos.distanceTo(_vecB.set(other.pos.x, other.pos.y + 1.25, other.pos.z));
    if (distToOther <= 2.9) {
      const kbBoost =
        f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BOOST_KNOCKBACK
          ? this.selectedMutation.magnitude
          : 1.0;
      const launchDir = _vecC
        .set(other.pos.x - f.pos.x, 0, other.pos.z - f.pos.z)
        .normalize()
        .multiplyScalar(0.8);
      launchDir.y = 0.6;
      launchDir.normalize();
      this.applyKaijuHit(other, 12.0, 12.0, 0.9 * kbBoost, launchDir, f, 'Melee');
    }

    // Check buildings & hazards (damage_floor = 25.0)
    const demolishMult =
      f.isPlayer && this.selectedMutation.effectType === MutationEffectType.BUILDING_DEMOLISHER
        ? this.selectedMutation.magnitude
        : 1.0;
    this.damageNearbyProps(attackPos, 2.8, 25.0 * demolishMult);
  }

  private performGrabThrow(f: FighterEntity): void {
    if (f.grabCooldown > 0) return;
    f.grabCooldown = 1.1;
    f.attackAnimTimer = 0.26;

    const other = f.isPlayer ? this.enemy : this.player;
    const dist = f.pos.distanceTo(other.pos);
    if (dist > 3.9) {
      this.sound.playDodge();
      return;
    }

    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const throwDir = _vecC.set(fwdX * 0.85, 0.55, fwdZ * 0.85).normalize();
    const explosive = f.isPlayer && this.selectedMutation.effectType === MutationEffectType.EXPLOSIVE_THROWS;

    if (explosive) {
      this.sound.playExplosion();
      this.spawnBurst(_vecA.set(other.pos.x, other.pos.y + 1.4, other.pos.z), 0xff6b2b, 16, 14, false);
      this.spawnShockRing(other.pos, 0xff7b29, 5.5, 0.36);
      this.damageNearbyProps(other.pos, 4.5, 45.0);
    }

    this.applyKaijuHit(
      other,
      explosive ? 18.0 : 14.0,
      explosive ? 18.0 : 15.0,
      explosive ? 1.15 : 1.0,
      throwDir,
      f,
      explosive ? 'Explosive Throw' : 'Throw'
    );
    this.postBanner(explosive ? 'EXPLOSIVE THROW' : 'GRAB THROW', f.species.accentColor);
  }

  private performSpecialProjectile(f: FighterEntity): void {
    if (f.specialCooldown > 0) return;
    f.specialCooldown = 0.95;
    f.attackAnimTimer = 0.2;

    const colorHex = new THREE.Color(f.species.primaryColor).getHex();
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    const mesh = new THREE.Mesh(this.sharedProjGeo, mat);
    const fwdX = Math.sin(f.yaw);
    const fwdZ = Math.cos(f.yaw);
    const dir = new THREE.Vector3(fwdX, 0, fwdZ).normalize();
    const pos = new THREE.Vector3(f.pos.x + fwdX * 1.9, f.pos.y + 1.55, f.pos.z + fwdZ * 1.9);
    mesh.position.copy(pos);
    this.scene.add(mesh);

    this.projectiles.push({
      mesh,
      pos,
      dir,
      speed: 24.0, // kaiju_projectile.gd
      damage: 12.0,
      knockback: 13.0,
      shooter: f,
      deflectCount: 0,
      life: 3.0,
      colorHex,
    });
    this.sound.playProjectileFire();
  }

  private damageNearbyProps(center: THREE.Vector3, radius: number, amount: number): void {
    for (const b of this.buildings) {
      if (!b.alive) continue;
      const dx = Math.max(0, Math.abs(center.x - b.pos.x) - b.halfW);
      const dz = Math.max(0, Math.abs(center.z - b.pos.z) - b.halfD);
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        b.health -= amount;
        b.shakeTimer = 0.22;
        this.spawnBurst(
          _vecB.set(b.pos.x, Math.min(center.y, b.height), b.pos.z),
          0x8f9aa8,
          6,
          8,
          true
        );
        if (!b.damagedSwapped && b.health <= b.maxHealth * 0.5 && b.health > 0) {
          b.damagedSwapped = true;
          (b.mesh.material as THREE.MeshStandardMaterial).map = this.buildingTexDamaged;
          (b.mesh.material as THREE.MeshStandardMaterial).needsUpdate = true;
        }
        if (b.health <= 0) {
          b.alive = false;
          b.mesh.visible = false;
          b.roofMesh.visible = false;
          this.screenShake = Math.max(this.screenShake, 0.55);
          this.sound.playExplosion();
          this.spawnBurst(_vecB.set(b.pos.x, 3.5, b.pos.z), 0x6f7b8a, 18, 13, true);
          this.spawnShockRing(b.pos, 0xcbd5e1, 6.0, 0.4);
          this.postBanner('TOWER COLLAPSED', '#cbd5e1');
        }
      }
    }

    for (const h of this.hazards) {
      if (!h.alive) continue;
      const dist = center.distanceTo(_vecB.set(h.pos.x, h.pos.y + 1.1, h.pos.z));
      if (dist <= radius + 1.1) {
        h.health -= amount;
        this.spawnBurst(_vecB.set(h.pos.x, h.pos.y + 1.4, h.pos.z), 0xff8c2b, 5, 7, false);
        if (h.health <= 0) {
          this.detonateHazard(h);
        }
      }
    }
  }

  // Exact ArenaHazard detonation from scripts/arena/arena_hazard.gd
  private detonateHazard(h: HazardEntity): void {
    h.alive = false;
    h.group.visible = false;
    this.sound.playExplosion();
    this.screenShake = Math.max(this.screenShake, 0.85);
    const origin = _vecB.set(h.pos.x, h.pos.y + 1.2, h.pos.z);
    this.spawnBurst(origin, 0xff5a1f, 22, 16, false);
    this.spawnBurst(origin, 0x2f333a, 10, 12, true);
    this.spawnShockRing(h.pos, 0xff6b2b, h.blastRadius, 0.45);
    this.postBanner('HAZARD BLAST!', '#ff6b2b');

    for (const f of [this.player, this.enemy]) {
      const dist = f.pos.distanceTo(h.pos);
      if (dist <= h.blastRadius) {
        const dir = _vecC
          .set(f.pos.x - h.pos.x, 0, f.pos.z - h.pos.z)
          .normalize()
          .multiplyScalar(0.8);
        if (dir.lengthSq() < 0.01) dir.set(0, 0, 1);
        dir.y = 0.6;
        dir.normalize();
        this.applyKaijuHit(f, h.blastDamage, 20.0, 1.2, dir, null, 'Hazard');
      }
    }
  }

  // Exact Smash-style knockback formula from scripts/characters/kaiju_character.gd
  private applyKaijuHit(
    target: FighterEntity,
    damage: number,
    baseKb: number,
    kbScaling: number,
    direction: THREE.Vector3,
    attacker: FighterEntity | null,
    label: string
  ): void {
    if (target.isInvulnerable || damage <= 0) return;

    if (target.combatState === CombatState.PARRYING) {
      this.sound.playParry();
      this.spawnShockRing(target.pos, 0xffe066, 4.2, 0.28);
      this.postBanner('PARRY!', '#ffe066');
      if (
        target.isPlayer &&
        this.selectedMutation.effectType === MutationEffectType.PARRY_SHOCKWAVE &&
        attacker
      ) {
        const pushDir = _vecC.set(attacker.pos.x - target.pos.x, 0.4, attacker.pos.z - target.pos.z).normalize();
        this.applyKaijuHit(attacker, 6.0, this.selectedMutation.magnitude, 0.6, pushDir, target, 'Shockwave');
      }
      return;
    }

    if (target.combatState === CombatState.SHIELDING) {
      target.shieldHealth = Math.max(0, target.shieldHealth - damage * 1.25);
      this.sound.playHit(0.5);
      this.spawnBurst(_vecA.set(target.pos.x, target.pos.y + 1.4, target.pos.z), 0x4db8ff, 6, 6, false);
      if (target.shieldHealth <= 0) {
        this.triggerShieldBreak(target);
      }
      return;
    }

    target.lastAttacker = attacker;
    target.lastHitLabel = label;
    target.damagePercent = THREE.MathUtils.clamp(target.damagePercent + damage, 0, 999);
    target.hitFlashTimer = 0.14;

    const weightFactor = 200.0 / (target.weight + 100.0);
    const percentScale = target.damagePercent / 10.0 + (target.damagePercent * damage) / 20.0;
    const kbSpeed = (baseKb + percentScale * kbScaling * 0.14) * weightFactor;

    target.vel.copy(direction).normalize().multiplyScalar(kbSpeed);
    target.combatState = kbSpeed >= 15.0 ? CombatState.LAUNCHED : CombatState.HITSTUN;
    target.stateTimer = THREE.MathUtils.clamp(kbSpeed / 35.0, 0.18, 0.85);
    target.isOnFloor = false;

    this.sound.playHit(THREE.MathUtils.clamp(kbSpeed / 18.0, 0.6, 2.2));
    this.screenShake = Math.max(this.screenShake, THREE.MathUtils.clamp(kbSpeed / 32.0, 0.18, 0.72));
    this.spawnBurst(
      _vecA.set(target.pos.x, target.pos.y + 1.4, target.pos.z),
      attacker ? new THREE.Color(attacker.species.accentColor).getHex() : 0xffaa44,
      kbSpeed >= 20 ? 14 : 8,
      kbSpeed >= 20 ? 13 : 8,
      false
    );

    if (kbSpeed >= 26.0) {
      this.triggerKillCam(_vecA.set(target.pos.x, target.pos.y + 1.4, target.pos.z));
    }
  }

  private triggerShieldBreak(f: FighterEntity): void {
    f.shieldHealth = 0;
    f.guardHeld = false;
    f.combatState = CombatState.SHIELD_BROKEN;
    f.stateTimer = 3.5;
    f.vel.y = 14.0;
    f.isOnFloor = false;
    this.sound.playShieldBreak();
    this.spawnBurst(_vecA.set(f.pos.x, f.pos.y + 1.4, f.pos.z), 0x66c2ff, 18, 12, false);
    this.postBanner('SHIELD BREAK!', '#66c2ff');
  }

  private handlePlayerInput(f: FighterEntity): void {
    if (this.justPressed.has('guard')) {
      f.guardHeld = true;
      if (f.isOnFloor && f.combatState === CombatState.NORMAL && f.shieldHealth >= 15.0) {
        f.combatState = CombatState.PARRYING;
        f.stateTimer = 0.18;
        f.parryToShieldTimer = 0.18;
      }
    }
    if (this.guardJustReleased) {
      f.guardHeld = false;
      if (f.combatState === CombatState.SHIELDING) {
        f.combatState = CombatState.NORMAL;
      }
    }

    if (this.justPressed.has('dodge') && f.combatState === CombatState.NORMAL) {
      this.performDodge(f);
    }
    if (this.justPressed.has('attack_normal') && f.combatState === CombatState.NORMAL) {
      this.performMeleeAttack(f);
    }
    if (this.justPressed.has('attack_special') && f.combatState === CombatState.NORMAL) {
      this.performSpecialProjectile(f);
    }
    if (this.justPressed.has('grab') && f.combatState === CombatState.NORMAL) {
      this.performGrabThrow(f);
    }

    if (f.combatState === CombatState.NORMAL || f.combatState === CombatState.DODGING) {
      let ix = 0;
      let iz = 0;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iz -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iz += 1;

      const len = Math.hypot(ix, iz);
      if (len > 0) {
        ix /= len;
        iz /= len;
        const accel = f.isOnFloor ? 0.25 : 0.25 * f.airControl;
        f.vel.x = THREE.MathUtils.lerp(f.vel.x, ix * f.walkSpeed, accel);
        f.vel.z = THREE.MathUtils.lerp(f.vel.z, iz * f.walkSpeed, accel);
        const targetYaw = Math.atan2(ix, iz);
        let diff = targetYaw - f.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        f.yaw += diff * 0.22;
      } else if (f.combatState === CombatState.NORMAL && f.isOnFloor) {
        f.vel.x = Math.abs(f.vel.x) < f.walkSpeed * 0.2 ? 0 : f.vel.x - Math.sign(f.vel.x) * f.walkSpeed * 0.2;
        f.vel.z = Math.abs(f.vel.z) < f.walkSpeed * 0.2 ? 0 : f.vel.z - Math.sign(f.vel.z) * f.walkSpeed * 0.2;
      }

      if (this.justPressed.has('jump') && f.isOnFloor) {
        f.vel.y = f.jumpVelocity;
        f.isOnFloor = false;
        this.sound.playJump();
      }
    }

    this.justPressed.clear();
    this.guardJustReleased = false;
  }

  private handleEnemyAI(ai: FighterEntity, target: FighterEntity, dt: number): void {
    ai.aiTimer -= dt;
    if (ai.aiShieldTimer > 0) {
      ai.aiShieldTimer -= dt;
      if (ai.aiShieldTimer <= 0 && ai.combatState === CombatState.SHIELDING) {
        ai.guardHeld = false;
        ai.combatState = CombatState.NORMAL;
      }
    }

    if (ai.combatState !== CombatState.NORMAL) return;

    const offEdge = Math.abs(ai.pos.x) > ARENA_HALF_W - 2.2 || Math.abs(ai.pos.z) > ARENA_HALF_D - 2.2;
    let moveX = target.pos.x - ai.pos.x;
    let moveZ = target.pos.z - ai.pos.z;
    const dist = Math.hypot(moveX, moveZ);

    // Recover back to arena center if near/past blast edge
    if (offEdge) {
      moveX = -ai.pos.x;
      moveZ = -ai.pos.z;
      if (!ai.isOnFloor && ai.pos.y < -1 && ai.canAirDodge) {
        this.performDodge(ai);
      } else if (ai.isOnFloor && Math.random() < 0.06) {
        ai.vel.y = ai.jumpVelocity;
        ai.isOnFloor = false;
      }
    }

    const mLen = Math.hypot(moveX, moveZ) || 1;
    const dirX = moveX / mLen;
    const dirZ = moveZ / mLen;

    // Face target
    const targetYaw = Math.atan2(dirX, dirZ);
    let diff = targetYaw - ai.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ai.yaw += diff * 0.14;

    if (dist > 3.1 || offEdge) {
      ai.vel.x = THREE.MathUtils.lerp(ai.vel.x, dirX * ai.walkSpeed * 0.88, 0.15);
      ai.vel.z = THREE.MathUtils.lerp(ai.vel.z, dirZ * ai.walkSpeed * 0.88, 0.15);
    } else {
      ai.vel.x = THREE.MathUtils.lerp(ai.vel.x, -dirZ * ai.aiStrafeSign * ai.walkSpeed * 0.4, 0.12);
      ai.vel.z = THREE.MathUtils.lerp(ai.vel.z, dirX * ai.aiStrafeSign * ai.walkSpeed * 0.4, 0.12);
    }

    // Reactive projectile parry attempt
    for (const p of this.projectiles) {
      if (p.shooter === ai) continue;
      if (p.pos.distanceTo(ai.pos) < 4.5 && ai.isOnFloor && Math.random() < 0.18) {
        ai.combatState = CombatState.PARRYING;
        ai.stateTimer = 0.2;
        ai.parryToShieldTimer = 0.2;
        return;
      }
    }

    if (ai.aiTimer <= 0) {
      ai.aiTimer = 0.35 + Math.random() * 0.45;
      ai.aiStrafeSign = Math.random() < 0.5 ? -1 : 1;
      const roll = Math.random();
      if (dist <= 3.7 && roll < 0.62) {
        this.performMeleeAttack(ai);
      } else if (dist > 6.0 && dist < 24.0 && roll < 0.58) {
        this.performSpecialProjectile(ai);
      } else if (dist <= 3.3 && roll < 0.8) {
        this.performGrabThrow(ai);
      } else if (roll < 0.9 && ai.isOnFloor && ai.shieldHealth > 35) {
        ai.guardHeld = true;
        ai.combatState = CombatState.PARRYING;
        ai.stateTimer = 0.18;
        ai.parryToShieldTimer = 0.18;
        ai.aiShieldTimer = 0.65;
      } else if (dist > 4.5 && roll >= 0.9 && ai.isOnFloor) {
        ai.vel.y = ai.jumpVelocity;
        ai.isOnFloor = false;
      }
    }
  }

  private updateFighterPhysics(f: FighterEntity, dt: number): void {
    f.attackCooldown = Math.max(0, f.attackCooldown - dt);
    f.specialCooldown = Math.max(0, f.specialCooldown - dt);
    f.grabCooldown = Math.max(0, f.grabCooldown - dt);
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.attackAnimTimer = Math.max(0, f.attackAnimTimer - dt);

    if (f.stateTimer > 0) {
      f.stateTimer -= dt;
      if (f.stateTimer <= 0) {
        f.isInvulnerable = false;
        if (f.combatState === CombatState.SHIELD_BROKEN) {
          f.shieldHealth = f.maxShieldHealth * 0.5;
        }
        if (f.combatState !== CombatState.SHIELDING) {
          f.combatState = CombatState.NORMAL;
        }
      }
    }

    if (f.guardHeld && f.combatState === CombatState.PARRYING) {
      f.parryToShieldTimer -= dt;
      if (f.parryToShieldTimer <= 0 && f.isOnFloor) {
        f.combatState = CombatState.SHIELDING;
      }
    }

    // Shield drain/regen (exact constants from kaiju_character.gd)
    if (f.combatState === CombatState.SHIELDING) {
      f.shieldHealth = Math.max(0, f.shieldHealth - 11.0 * dt);
      if (f.shieldHealth <= 0) this.triggerShieldBreak(f);
    } else if (f.combatState !== CombatState.SHIELD_BROKEN) {
      f.shieldHealth = Math.min(f.maxShieldHealth, f.shieldHealth + 14.0 * dt);
    }

    // Apply gravity
    if (!f.isOnFloor) {
      f.vel.y -= GRAVITY * dt;
    }

    // Integrate position
    f.pos.addScaledVector(f.vel, dt);

    // Ground collision check (40x40 urban plateau at y = 0)
    const onPlateau = Math.abs(f.pos.x) <= ARENA_HALF_W + 0.55 && Math.abs(f.pos.z) <= ARENA_HALF_D + 0.55;
    if (onPlateau && f.pos.y <= 0 && f.vel.y <= 0 && f.pos.y >= -1.8) {
      f.pos.y = 0;
      f.vel.y = 0;
      f.isOnFloor = true;
      f.canAirDodge = true;
      if (f.combatState === CombatState.LAUNCHED) {
        f.combatState = CombatState.NORMAL;
      }
    } else if (!onPlateau || f.pos.y > 0.05) {
      f.isOnFloor = false;
    }

    // Solid collision push against living buildings
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (f.pos.y >= b.height) continue;
      const minX = b.pos.x - (b.halfW + 0.85);
      const maxX = b.pos.x + (b.halfW + 0.85);
      const minZ = b.pos.z - (b.halfD + 0.85);
      const maxZ = b.pos.z + (b.halfD + 0.85);
      if (f.pos.x > minX && f.pos.x < maxX && f.pos.z > minZ && f.pos.z < maxZ) {
        const dxL = Math.abs(f.pos.x - minX);
        const dxR = Math.abs(maxX - f.pos.x);
        const dzF = Math.abs(f.pos.z - minZ);
        const dzB = Math.abs(maxZ - f.pos.z);
        const minPen = Math.min(dxL, dxR, dzF, dzB);
        if (minPen === dxL) f.pos.x = minX;
        else if (minPen === dxR) f.pos.x = maxX;
        else if (minPen === dzF) f.pos.z = minZ;
        else f.pos.z = maxZ;
      }
    }

    // Blast Zone Ring-Out check (exact 60x40x60 bounds from test_arena.tscn / blast_zone.gd)
    if (
      Math.abs(f.pos.x) > BLAST_HALF_W ||
      Math.abs(f.pos.y) > BLAST_HALF_H ||
      Math.abs(f.pos.z) > BLAST_HALF_D
    ) {
      this.handleRingOut(f);
    }

    // Update rig transform & animations
    f.rig.root.position.copy(f.pos);
    f.rig.root.rotation.y = f.yaw;

    const horizSpeed = Math.hypot(f.vel.x, f.vel.z);
    if (f.isOnFloor && horizSpeed > 0.6 && f.combatState === CombatState.NORMAL) {
      f.walkPhase += dt * horizSpeed * 1.15;
    }
    const swing = Math.sin(f.walkPhase) * Math.min(0.65, horizSpeed * 0.06);
    f.rig.leftLeg.rotation.x = swing;
    f.rig.rightLeg.rotation.x = -swing;

    if (f.attackAnimTimer > 0) {
      f.rig.rightArm.rotation.x = -1.45;
      f.rig.leftArm.rotation.x = -0.35;
      f.rig.attackFlash.visible = f.attackAnimTimer > 0.06;
    } else {
      f.rig.rightArm.rotation.x = -swing * 0.65;
      f.rig.leftArm.rotation.x = swing * 0.65;
      f.rig.attackFlash.visible = false;
    }

    if (f.rig.wings) {
      f.rig.wings.rotation.x = Math.sin(performance.now() * 0.006) * (f.isOnFloor ? 0.08 : 0.24);
    }
    if (f.rig.tail) {
      f.rig.tail.rotation.y = Math.sin(performance.now() * 0.004 + (f.isPlayer ? 0 : 1.5)) * 0.2;
    }

    // Launch tumble / shield broken wobble
    if (f.combatState === CombatState.LAUNCHED) {
      f.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(f.rig.bodyGroup.rotation.x, 0.55, 0.15);
    } else if (f.combatState === CombatState.SHIELD_BROKEN) {
      f.rig.bodyGroup.rotation.z = Math.sin(performance.now() * 0.015) * 0.2;
      f.rig.bodyGroup.rotation.x = 0.25;
    } else {
      f.rig.bodyGroup.rotation.x = THREE.MathUtils.lerp(f.rig.bodyGroup.rotation.x, 0, 0.2);
      f.rig.bodyGroup.rotation.z = THREE.MathUtils.lerp(f.rig.bodyGroup.rotation.z, 0, 0.2);
    }

    // Shield sphere & parry ring visibility (mirrors kaiju_character.gd _update_shield)
    const ratio = THREE.MathUtils.clamp(f.shieldHealth / f.maxShieldHealth, 0, 1);
    f.rig.shieldMesh.visible = f.combatState === CombatState.SHIELDING;
    const shieldScale = THREE.MathUtils.lerp(0.55, 2.2, ratio);
    f.rig.shieldMesh.scale.setScalar(shieldScale);
    f.rig.parryRing.visible = f.combatState === CombatState.PARRYING;
    if (f.rig.parryRing.visible) {
      f.rig.parryRing.rotation.z += dt * 10;
    }

    // Hit flash emissive pulse
    for (let i = 0; i < f.rig.hitFlashMaterials.length; i++) {
      const m = f.rig.hitFlashMaterials[i];
      if (f.hitFlashTimer > 0) {
        m.emissive.setHex(0xffffff);
      } else {
        m.emissive.setHex(f.rig.baseEmissiveColors[i]);
      }
    }

    // Ground contact shadow projection
    f.shadowDisc.visible = onPlateau;
    f.shadowDisc.position.set(f.pos.x, 0.03, f.pos.z);
    const sScale = THREE.MathUtils.clamp(1.0 - f.pos.y * 0.045, 0.35, 1.0);
    f.shadowDisc.scale.setScalar(sScale);
  }

  private handleRingOut(f: FighterEntity): void {
    this.sound.playRingOut();
    this.screenShake = 1.0;
    const scorer = f.isPlayer ? this.enemy : this.player;
    scorer.kos += 1;
    f.stocks = Math.max(0, f.stocks - 1);

    // Respawn matching blast_zone.gd: Vector3(0, 5, 0), velocity ZERO, damage 0%
    f.pos.set(0, 5.0, 0);
    f.vel.set(0, 0, 0);
    f.damagePercent = 0;
    f.shieldHealth = f.maxShieldHealth;
    f.combatState = CombatState.NORMAL;
    f.isInvulnerable = true;
    f.stateTimer = 1.1;
    this.spawnShockRing(_vecA.set(0, 0.5, 0), new THREE.Color(f.species.primaryColor).getHex(), 6.5, 0.45);

    if (f.stocks <= 0) {
      this.winner = f.isPlayer ? 'enemy' : 'player';
      this.phase = 'match_over';
      this.postBanner(this.winner === 'player' ? 'VICTORY!' : 'DEFEAT', this.winner === 'player' ? '#4ade80' : '#f87171');
    } else {
      this.postBanner(`${f.species.monsterName.toUpperCase()} KO!`, '#ff5c5c');
    }
    this.emitSnapshot();
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.pos.addScaledVector(p.dir, p.speed * dt);
      p.mesh.position.copy(p.pos);

      let remove = p.life <= 0 || p.pos.length() > 55;

      // Fighter collision + parry deflect (exact kaiju_projectile.gd formula)
      for (const f of [this.player, this.enemy]) {
        if (remove || f === p.shooter) continue;
        const dist = p.pos.distanceTo(_vecA.set(f.pos.x, f.pos.y + 1.35, f.pos.z));
        if (dist <= 1.65) {
          if (f.combatState === CombatState.PARRYING && p.deflectCount < 5) {
            p.deflectCount += 1;
            p.shooter = f;
            p.dir.negate();
            p.speed *= 1.6;
            p.damage *= 1.5;
            const mat = p.mesh.material as THREE.MeshStandardMaterial;
            mat.color.setHex(0xffe066);
            mat.emissive.setHex(0xffb703);
            this.sound.playParry();
            this.spawnShockRing(p.pos, 0xffe066, 3.8, 0.25);
            this.postBanner(`DEFLECT ×${p.deflectCount}!`, '#ffe066');
            continue;
          }
          const smashPct = (p.damage * p.speed) / 150.0;
          const hitDir = _vecB.copy(p.dir);
          hitDir.y = 0.4;
          hitDir.normalize();
          this.applyKaijuHit(
            f,
            p.damage,
            p.knockback,
            Math.max(0.9, smashPct * 0.5),
            hitDir,
            p.shooter,
            p.deflectCount > 0 ? 'Deflected Shot' : 'Special Shot'
          );
          if (p.shooter.isPlayer && this.selectedMutation.effectType === MutationEffectType.EXPLOSIVE_THROWS) {
            this.spawnShockRing(p.pos, 0xff6b2b, 4.8, 0.32);
            this.damageNearbyProps(p.pos, 3.6, 30.0);
          }
          remove = true;
        }
      }

      // Building/hazard impact
      if (!remove) {
        for (const b of this.buildings) {
          if (!b.alive) continue;
          if (
            Math.abs(p.pos.x - b.pos.x) < b.halfW + 0.6 &&
            Math.abs(p.pos.z - b.pos.z) < b.halfD + 0.6 &&
            p.pos.y < b.height
          ) {
            this.damageNearbyProps(p.pos, 2.2, 18.0);
            remove = true;
            break;
          }
        }
      }
      if (!remove) {
        for (const h of this.hazards) {
          if (!h.alive) continue;
          if (p.pos.distanceTo(_vecA.set(h.pos.x, h.pos.y + 1.1, h.pos.z)) < 1.5) {
            this.damageNearbyProps(p.pos, 2.2, 25.0);
            remove = true;
            break;
          }
        }
      }

      if (remove) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateEffects(dt: number, realDelta: number): void {
    // Building hit shake
    for (const b of this.buildings) {
      if (!b.alive) continue;
      if (b.shakeTimer > 0) {
        b.shakeTimer = Math.max(0, b.shakeTimer - realDelta);
        const jx = (Math.random() - 0.5) * 0.28;
        const jz = (Math.random() - 0.5) * 0.28;
        b.mesh.position.set(b.pos.x + jx, b.pos.y + 4, b.pos.z + jz);
        b.roofMesh.position.set(b.pos.x + jx, b.pos.y + 8.18, b.pos.z + jz);
      } else {
        b.mesh.position.set(b.pos.x, b.pos.y + 4, b.pos.z);
        b.roofMesh.position.set(b.pos.x, b.pos.y + 8.18, b.pos.z);
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }
      p.vel.y -= GRAVITY * p.gravityScale * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += p.rotVel.x * dt;
      p.mesh.rotation.y += p.rotVel.y * dt;
      p.mesh.rotation.z += p.rotVel.z * dt;
      const t = p.life / p.maxLife;
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(p.scaleStart, p.scaleEnd, t));
    }

    // Shock rings
    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.life += realDelta;
      if (r.life >= r.maxLife) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.shockRings.splice(i, 1);
        continue;
      }
      const t = r.life / r.maxLife;
      r.mesh.scale.setScalar(THREE.MathUtils.lerp(0.5, r.maxScale, 1 - Math.pow(1 - t, 3)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= realDelta;
      if (this.bannerTimer <= 0) {
        this.eventBanner = null;
        this.emitSnapshot();
      }
    }
  }

  private updateCamera(realDelta: number): void {
    if (this.phase === 'select') {
      this.orbitAngle += realDelta * 0.16;
      const r = 21.5;
      _camTargetPos.set(Math.sin(this.orbitAngle) * r, 9.5, Math.cos(this.orbitAngle) * r);
      _camTargetLook.set(0, 1.8, -1.5);
    } else if (this.killCamActive) {
      _camTargetPos.set(this.killCamImpactPos.x + 2.5, this.killCamImpactPos.y + 4.8, this.killCamImpactPos.z + 11.5);
      _camTargetLook.copy(this.killCamImpactPos);
    } else {
      const midX = (this.player.pos.x + this.enemy.pos.x) * 0.5;
      const midY = Math.max(1.6, (this.player.pos.y + this.enemy.pos.y) * 0.4 + 1.5);
      const midZ = (this.player.pos.z + this.enemy.pos.z) * 0.5;
      const sep = this.player.pos.distanceTo(this.enemy.pos);
      const zoomZ = THREE.MathUtils.clamp(19.5 + sep * 0.52, 20.0, 32.0);
      const zoomY = THREE.MathUtils.clamp(10.5 + sep * 0.25, 11.0, 17.5);
      _camTargetPos.set(midX * 0.72, midY + zoomY, midZ * 0.55 + zoomZ);
      _camTargetLook.set(midX * 0.78, midY, midZ * 0.65);
    }

    const smooth = this.isSoftwareGl ? 0.35 : 1 - Math.exp(-5.5 * realDelta);
    this.camera.position.lerp(_camTargetPos, smooth);
    _camCurrentLook.lerp(_camTargetLook, smooth);

    if (this.screenShake > 0.01) {
      const mag = this.screenShake * 0.45;
      this.camera.position.x += (Math.random() - 0.5) * mag;
      this.camera.position.y += (Math.random() - 0.5) * mag;
      this.screenShake = Math.max(0, this.screenShake - realDelta * 3.2);
    }

    this.camera.lookAt(_camCurrentLook);
  }

  private buildFighterSnapshot(f: FighterEntity): FighterSnapshot {
    return {
      id: f.id,
      species: f.species,
      damagePercent: f.damagePercent,
      shieldHealth: f.shieldHealth,
      maxShieldHealth: f.maxShieldHealth,
      combatState: f.combatState,
      stocks: f.stocks,
      kos: f.kos,
      lastHitLabel: f.lastHitLabel,
      grabCooldown: f.grabCooldown,
      specialCooldown: f.specialCooldown,
    };
  }

  private emitSnapshot(): void {
    this.onSnapshot({
      phase: this.phase,
      player: this.buildFighterSnapshot(this.player),
      enemy: this.buildFighterSnapshot(this.enemy),
      matchTime: this.matchTime,
      winner: this.winner,
      killCamActive: this.killCamActive,
      buildingsRemaining: this.buildings.filter((b) => b.alive).length,
      buildingsTotal: this.buildings.length,
      hazardsRemaining: this.hazards.filter((h) => h.alive).length,
      selectedMutation: this.selectedMutation,
      eventBanner: this.eventBanner,
      muted: this.sound.muted,
      webglError: this.webglError,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (now = performance.now()): void => {
    if (this.disposed || !this.renderer) return;
    const realDelta = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;

    this.updateKillCam(realDelta);
    const dt = realDelta * this.timeScale;

    if (this.phase === 'playing') {
      this.matchTime += realDelta;
      this.handlePlayerInput(this.player);
      this.handleEnemyAI(this.enemy, this.player, dt);
      this.updateFighterPhysics(this.player, dt);
      this.updateFighterPhysics(this.enemy, dt);
      this.updateProjectiles(dt);
    } else if (this.phase === 'select') {
      // Subtle idle breathing bob on the roster stage
      const t = now * 0.0025;
      this.player.rig.bodyGroup.position.y = Math.sin(t) * 0.08;
      this.enemy.rig.bodyGroup.position.y = Math.sin(t + 1.4) * 0.08;
    }

    this.updateEffects(dt, realDelta);
    this.updateCamera(realDelta);

    this.renderer.render(this.scene, this.camera);

    this.snapshotTimer += realDelta;
    if (this.snapshotTimer >= 0.065) {
      this.snapshotTimer = 0;
      this.emitSnapshot();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick(performance.now()));
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.container.removeEventListener('mousedown', this.handleMouseDown);
    this.container.removeEventListener('contextmenu', this.handleContextMenu);
    this.clearProjectiles();
    this.disposeFighter(this.player);
    this.disposeFighter(this.enemy);
    this.sharedDebrisGeo.dispose();
    this.sharedSparkGeo.dispose();
    this.sharedRingGeo.dispose();
    this.sharedProjGeo.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }
}
