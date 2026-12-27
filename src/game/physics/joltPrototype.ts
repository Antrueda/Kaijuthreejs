import * as THREE from 'three';

type JoltModule = any;
type PhysicsBody = any;
type PhysicsConstraint = any;

export interface JoltBodyPose {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  velocity: THREE.Vector3;
  angularVelocity: THREE.Vector3;
}

interface ActiveCharacterGrab {
  attackerId: string;
  victimId: string;
  anchorBody: PhysicsBody;
  victimBody: PhysicsBody;
  constraint: PhysicsConstraint;
  lastAnchorPosition: THREE.Vector3;
}

interface HeldPhysicsObject {
  fighterId: string;
  anchorBody: PhysicsBody;
  objectBody: PhysicsBody;
  constraint: PhysicsConstraint;
  lastAnchorPosition: THREE.Vector3;
}

interface ActiveRagdollBody {
  actorId: string;
  body: PhysicsBody;
}

const STATIC_LAYER = 0;
const MOVING_LAYER = 1;
const ANCHOR_LAYER = 2;
const FIXED_STEP = 1 / 60;
const MAX_SUBSTEPS = 1;
const MAX_ANCHOR_DISPLACEMENT = 0.95;
const CHARACTER_ROOT_TO_CENTER = 1.42;
const CHARACTER_RADIUS = 0.68;
const CHARACTER_HALF_HEIGHT = CHARACTER_ROOT_TO_CENTER - CHARACTER_RADIUS;

/**
 * Small, deliberately isolated Jolt prototype available for all 6 Kaiju in
 * 1v1 lab mode. The main combat controller remains authoritative for stocks,
 * damage, ring-outs and normal locomotion. Jolt takes over only while a
 * character, rubble object, or Active Ragdoll proxy is physically tethered.
 */
export class JoltPrototypeBridge {
  private Jolt: JoltModule | null = null;
  private joltInterface: any = null;
  private physicsSystem: any = null;
  private bodyInterface: any = null;
  private groundBody: PhysicsBody | null = null;
  private activeGrab: ActiveCharacterGrab | null = null;
  private heldObjects = new Map<string, HeldPhysicsObject>();
  private activeRagdolls = new Map<string, ActiveRagdollBody>();
  private accumulator = 0;
  private enabledForPair = false;
  private initialization: Promise<void> | null = null;
  private disposed = false;
  private lastError: string | null = null;

  public get isReady(): boolean {
    return Boolean(this.Jolt && this.joltInterface && this.physicsSystem && !this.disposed);
  }

  public get error(): string | null {
    return this.lastError;
  }

  /** Physics work is intentionally skipped unless a real tether is active. */
  public get hasActiveInteractions(): boolean {
    return Boolean(this.activeGrab || this.heldObjects.size > 0 || this.activeRagdolls.size > 0);
  }

  private disableAfterRuntimeError(context: string, error: unknown): void {
    this.lastError = error instanceof Error ? error.message : String(error);
    console.warn(`[Kaiju Brawler] Jolt desactivado durante ${context}; se vuelve al agarre clásico.`, error);
    // Avoid reading body poses while the solver is in an error state. Release
    // each native handle independently so a failed cleanup cannot leak the rest.
    const grab = this.activeGrab;
    this.activeGrab = null;
    if (grab) {
      try { this.destroyConstraint(grab.constraint); } catch (cleanupError) { console.warn(cleanupError); }
      try { this.destroyBody(grab.anchorBody); } catch (cleanupError) { console.warn(cleanupError); }
      try { this.destroyBody(grab.victimBody); } catch (cleanupError) { console.warn(cleanupError); }
    }
    for (const [id, held] of [...this.heldObjects.entries()]) {
      this.heldObjects.delete(id);
      try { this.destroyConstraint(held.constraint); } catch (cleanupError) { console.warn(cleanupError); }
      try { this.destroyBody(held.anchorBody); } catch (cleanupError) { console.warn(cleanupError); }
      try { this.destroyBody(held.objectBody); } catch (cleanupError) { console.warn(cleanupError); }
    }
    for (const [id, ragdoll] of [...this.activeRagdolls.entries()]) {
      this.activeRagdolls.delete(id);
      try { this.destroyBody(ragdoll.body); } catch (cleanupError) { console.warn(cleanupError); }
    }
    this.enabledForPair = false;
    this.accumulator = 0;
  }

  public initialize(): Promise<void> {
    if (this.initialization) return this.initialization;
    this.initialization = this.initializeInternal();
    return this.initialization;
  }

  private async initializeInternal(): Promise<void> {
    try {
      // Load WASM only after the match engine is created. The compat build
      // embeds its WASM payload and avoids a second asset URL at runtime.
      const module = await import('jolt-physics');
      if (this.disposed) return;
      const initJolt = module.default as () => Promise<JoltModule>;
      const Jolt = await initJolt();
      if (this.disposed) return;

      const settings = new Jolt.JoltSettings();
      settings.mMaxWorkerThreads = 1;

      const objectFilter = new Jolt.ObjectLayerPairFilterTable(3);
      objectFilter.EnableCollision(STATIC_LAYER, MOVING_LAYER);
      objectFilter.EnableCollision(MOVING_LAYER, MOVING_LAYER);
      // Kinematic hand anchors are constraint handles, not physical props.
      // Keeping them on a non-colliding layer prevents anchor/body jitter.


      const bpStatic = new Jolt.BroadPhaseLayer(0);
      const bpMoving = new Jolt.BroadPhaseLayer(1);
      const broadPhase = new Jolt.BroadPhaseLayerInterfaceTable(3, 2);
      broadPhase.MapObjectToBroadPhaseLayer(STATIC_LAYER, bpStatic);
      broadPhase.MapObjectToBroadPhaseLayer(MOVING_LAYER, bpMoving);
      broadPhase.MapObjectToBroadPhaseLayer(ANCHOR_LAYER, bpMoving);
      Jolt.destroy(bpStatic);
      Jolt.destroy(bpMoving);

      const objectVsBroadPhase = new Jolt.ObjectVsBroadPhaseLayerFilterTable(
        broadPhase,
        2,
        objectFilter,
        3,
      );
      settings.mObjectLayerPairFilter = objectFilter;
      settings.mBroadPhaseLayerInterface = broadPhase;
      settings.mObjectVsBroadPhaseLayerFilter = objectVsBroadPhase;

      const joltInterface = new Jolt.JoltInterface(settings);
      // JoltInterface/settings hold native references to the filter objects;
      // dispose only the temporary Embind handles after ownership transfer.
      Jolt.destroy(settings);
      Jolt.destroy(objectFilter);
      Jolt.destroy(broadPhase);
      Jolt.destroy(objectVsBroadPhase);

      this.Jolt = Jolt;
      this.joltInterface = joltInterface;
      this.physicsSystem = joltInterface.GetPhysicsSystem();
      this.bodyInterface = this.physicsSystem.GetBodyInterface();

      const gravity = new Jolt.Vec3(0, -9.81, 0);
      this.physicsSystem.SetGravity(gravity);
      Jolt.destroy(gravity);

      const floorHalfExtents = new Jolt.Vec3(65, 0.5, 65);
      const floorShape = new Jolt.BoxShape(floorHalfExtents, 0.05, null);
      Jolt.destroy(floorHalfExtents);
      this.groundBody = this.createBody(
        floorShape,
        new THREE.Vector3(0, -0.5, 0),
        0,
        Jolt.EMotionType_Static,
        STATIC_LAYER,
        0.95,
        0.02,
      );
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
      if (this.groundBody && this.bodyInterface) {
        this.destroyBody(this.groundBody);
        this.groundBody = null;
      }
      if (this.Jolt && this.joltInterface) this.Jolt.destroy(this.joltInterface);
      this.Jolt = null;
      this.joltInterface = null;
      this.physicsSystem = null;
      this.bodyInterface = null;
      throw error;
    }
  }

  private createBody(
    shape: any,
    position: THREE.Vector3,
    yaw: number,
    motionType: number,
    layer: number,
    friction: number,
    restitution: number,
    linearDamping = 0.08,
    angularDamping = 0.72,
    orientation?: THREE.Quaternion,
  ): PhysicsBody {
    if (!this.Jolt || !this.bodyInterface) throw new Error('Jolt todavía no está inicializado.');
    const Jolt = this.Jolt;
    const worldPosition = new Jolt.RVec3(position.x, position.y, position.z);
    const worldRotation = orientation
      ? new Jolt.Quat(orientation.x, orientation.y, orientation.z, orientation.w)
      : new Jolt.Quat(0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5));
    let creation: any = null;
    let shapeReleased = false;
    let body: PhysicsBody | null = null;
    try {
      creation = new Jolt.BodyCreationSettings(shape, worldPosition, worldRotation, motionType, layer);
      // BodyCreationSettings takes a reference to the shape. Release the temporary
      // Embind handle now; the settings/body retain the native shape reference.
      Jolt.destroy(shape);
      shapeReleased = true;
      creation.mFriction = friction;
      creation.mRestitution = restitution;
      creation.mLinearDamping = linearDamping;
      creation.mAngularDamping = angularDamping;
      if ('mMaxLinearVelocity' in creation) creation.mMaxLinearVelocity = 18;
      if ('mMaxAngularVelocity' in creation) creation.mMaxAngularVelocity = 9;

      body = this.bodyInterface.CreateBody(creation);
      if (!body) throw new Error('Jolt no pudo crear un cuerpo físico.');
      this.bodyInterface.AddBody(body.GetID(), Jolt.EActivation_Activate);
      return body;
    } catch (error) {
      if (body) {
        const id = body.GetID();
        this.bodyInterface.RemoveBody(id);
        this.bodyInterface.DestroyBody(id);
      }
      throw error;
    } finally {
      if (creation) Jolt.destroy(creation);
      if (!shapeReleased) Jolt.destroy(shape);
      Jolt.destroy(worldPosition);
      Jolt.destroy(worldRotation);
    }
  }

  /**
   * PointConstraintSettings defaults to WorldSpace. Both attachment points must
   * therefore be expressed in world coordinates (RVec3), and they must match at
   * creation time. Passing a local-looking Vec3 here anchors the constraint near
   * world origin, which can pull the bodies across the arena and stall the solver.
   */
  private createConstraint(
    bodyA: PhysicsBody,
    bodyB: PhysicsBody,
    worldPoint: THREE.Vector3,
  ): PhysicsConstraint {
    if (!this.Jolt || !this.physicsSystem) throw new Error('Jolt todavía no está inicializado.');
    if (![worldPoint.x, worldPoint.y, worldPoint.z].every(Number.isFinite)) {
      throw new Error('El punto de agarre contiene coordenadas no válidas.');
    }

    const Jolt = this.Jolt;
    const settings = new Jolt.PointConstraintSettings();
    const point1 = new Jolt.RVec3(worldPoint.x, worldPoint.y, worldPoint.z);
    const point2 = new Jolt.RVec3(worldPoint.x, worldPoint.y, worldPoint.z);
    let constraint: PhysicsConstraint | null = null;
    try {
      // mSpace defaults to EConstraintSpace::WorldSpace in Jolt. Set it explicitly
      // when the binding exposes the enum, then use the same world point on both bodies.
      if (typeof Jolt.EConstraintSpace_WorldSpace === 'number') {
        settings.mSpace = Jolt.EConstraintSpace_WorldSpace;
      }
      settings.mPoint1 = point1;
      settings.mPoint2 = point2;
      constraint = settings.Create(bodyA, bodyB);
      if (!constraint) throw new Error('Jolt no pudo crear la restricción de agarre.');
      // Keep one explicit reference until RemoveConstraint is called.
      constraint.AddRef();
      this.physicsSystem.AddConstraint(constraint);
      return constraint;
    } catch (error) {
      if (constraint) constraint.Release();
      throw error;
    } finally {
      Jolt.destroy(settings);
      Jolt.destroy(point1);
      Jolt.destroy(point2);
    }
  }

  private destroyConstraint(constraint: PhysicsConstraint): void {
    if (!this.Jolt || !this.physicsSystem) return;
    this.physicsSystem.RemoveConstraint(constraint);
    constraint.Release();
  }

  private destroyBody(body: PhysicsBody): void {
    if (!this.bodyInterface || !body) return;
    const id = body.GetID();
    this.bodyInterface.RemoveBody(id);
    this.bodyInterface.DestroyBody(id);
  }

  public setTestPairEnabled(enabled: boolean): void {
    this.enabledForPair = enabled;
    if (!enabled) {
      this.releaseCharacterGrab();
      for (const id of [...this.heldObjects.keys()]) this.releaseHeldObject(id);
      for (const id of [...this.activeRagdolls.keys()]) this.releaseActiveRagdoll(id);
    }
  }

  public supportsActor(actorId: string): boolean {
    return this.enabledForPair && (actorId === 'player' || actorId === 'enemy') && this.isReady;
  }

  public beginCharacterGrab(
    attackerId: string,
    victimId: string,
    anchorPosition: THREE.Vector3,
    victimCenter: THREE.Vector3,
    victimYaw: number,
    handOrientation?: THREE.Quaternion,
  ): boolean {
    if (!this.supportsActor(attackerId) || !this.supportsActor(victimId) || this.activeGrab) return false;
    if (attackerId === victimId) return false;
    // The hand point must lie on or very near the victim capsule. Merely being
    // close to its center is not enough: an attachment far outside the capsule
    // creates a long lever arm and can inject extreme torque into the solver.
    const verticalFromCenter = anchorPosition.y - victimCenter.y;
    const capsuleAxisY = THREE.MathUtils.clamp(
      verticalFromCenter,
      -CHARACTER_HALF_HEIGHT,
      CHARACTER_HALF_HEIGHT,
    );
    const outsideAxisY = verticalFromCenter - capsuleAxisY;
    const radialX = anchorPosition.x - victimCenter.x;
    const radialZ = anchorPosition.z - victimCenter.z;
    const distanceToCapsuleAxis = Math.sqrt(
      radialX * radialX + radialZ * radialZ + outsideAxisY * outsideAxisY,
    );
    if (distanceToCapsuleAxis > CHARACTER_RADIUS * 1.12) return false;

    let anchorBody: PhysicsBody | null = null;
    let victimBody: PhysicsBody | null = null;
    let constraint: PhysicsConstraint | null = null;
    try {
      const Jolt = this.Jolt!;
      const anchorShape = new Jolt.SphereShape(0.24, null);
      const victimShape = new Jolt.CapsuleShape(CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS, null);
      anchorBody = this.createBody(
        anchorShape, anchorPosition, victimYaw, Jolt.EMotionType_Kinematic, ANCHOR_LAYER, 0.8, 0.0,
        0.08, 0.72, handOrientation,
      );
      victimBody = this.createBody(
        victimShape, victimCenter, victimYaw, Jolt.EMotionType_Dynamic, MOVING_LAYER, 0.88, 0.015, 0.12, 0.88,
      );
      // Both bodies are already placed in their intended grab pose. Attach the
      // constraint at the shared hand/world contact point to avoid an initial snap.
      constraint = this.createConstraint(anchorBody, victimBody, anchorPosition);
      this.activeGrab = { attackerId, victimId, anchorBody, victimBody, constraint, lastAnchorPosition: anchorPosition.clone() };
      return true;
    } catch (error) {
      console.warn('[Kaiju Brawler] No se pudo iniciar el agarre Jolt; se usará el agarre clásico.', error);
      if (constraint) { try { this.destroyConstraint(constraint); } catch (cleanupError) { console.warn(cleanupError); } }
      if (victimBody) { try { this.destroyBody(victimBody); } catch (cleanupError) { console.warn(cleanupError); } }
      if (anchorBody) { try { this.destroyBody(anchorBody); } catch (cleanupError) { console.warn(cleanupError); } }
      return false;
    }
  }

  public updateCharacterGrabAnchor(
    attackerId: string,
    position: THREE.Vector3,
    yaw: number,
    deltaTime: number,
    handOrientation?: THREE.Quaternion,
  ): boolean {
    const grab = this.activeGrab;
    if (!grab || grab.attackerId !== attackerId || !this.Jolt || !this.bodyInterface) return false;
    const Jolt = this.Jolt;
    const boundedDt = Math.max(1 / 240, Math.min(1 / 30, deltaTime));
    const anchorDisplacement = position.distanceTo(grab.lastAnchorPosition);
    if (!Number.isFinite(anchorDisplacement) || anchorDisplacement > Math.max(MAX_ANCHOR_DISPLACEMENT, 24 * boundedDt)) {
      console.warn('[Kaiju Brawler] El ancla del agarre se desplazó demasiado; se vuelve al agarre clásico.');
      this.releaseCharacterGrab(attackerId);
      this.enabledForPair = false;
      return false;
    }
    const nextPosition = new Jolt.RVec3(position.x, position.y, position.z);
    const nextRotation = handOrientation
      ? new Jolt.Quat(handOrientation.x, handOrientation.y, handOrientation.z, handOrientation.w)
      : new Jolt.Quat(0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5));
    try {
      this.bodyInterface.MoveKinematic(
        grab.anchorBody.GetID(),
        nextPosition,
        nextRotation,
        boundedDt,
      );
      grab.lastAnchorPosition.copy(position);
      return true;
    } catch (error) {
      this.disableAfterRuntimeError('actualizar el ancla del agarre', error);
      return false;
    } finally {
      Jolt.destroy(nextPosition);
      Jolt.destroy(nextRotation);
    }
  }

  public hasCharacterGrab(actorId: string): boolean {
    return Boolean(this.activeGrab && (this.activeGrab.attackerId === actorId || this.activeGrab.victimId === actorId));
  }

  public applyVelocityChangeToGrabbedCharacter(actorId: string, deltaVelocity: THREE.Vector3): boolean {
    const grab = this.activeGrab;
    if (!grab || grab.victimId !== actorId || !this.Jolt) return false;
    let impulse: any = null;
    try {
      const inverseMass = grab.victimBody.GetMotionProperties().GetInverseMass();
      if (!Number.isFinite(inverseMass) || inverseMass <= 0) return false;
      impulse = new this.Jolt.Vec3(
        THREE.MathUtils.clamp(deltaVelocity.x / inverseMass, -22, 22),
        THREE.MathUtils.clamp(deltaVelocity.y / inverseMass, -22, 22),
        THREE.MathUtils.clamp(deltaVelocity.z / inverseMass, -22, 22),
      );
      grab.victimBody.AddImpulse(impulse);
      return true;
    } catch (error) {
      this.disableAfterRuntimeError('aplicar un impulso al personaje agarrado', error);
      return false;
    } finally {
      if (impulse) this.Jolt.destroy(impulse);
    }
  }

  public applyVelocityChangeToHeldObject(fighterId: string, deltaVelocity: THREE.Vector3): boolean {
    const held = this.heldObjects.get(fighterId);
    if (!held || !this.Jolt) return false;
    let impulse: any = null;
    try {
      const inverseMass = held.objectBody.GetMotionProperties().GetInverseMass();
      if (!Number.isFinite(inverseMass) || inverseMass <= 0) return false;
      impulse = new this.Jolt.Vec3(
        THREE.MathUtils.clamp(deltaVelocity.x / inverseMass, -16, 16),
        THREE.MathUtils.clamp(deltaVelocity.y / inverseMass, -16, 16),
        THREE.MathUtils.clamp(deltaVelocity.z / inverseMass, -16, 16),
      );
      held.objectBody.AddImpulse(impulse);
      return true;
    } catch (error) {
      this.disableAfterRuntimeError('aplicar un impulso al objeto sostenido', error);
      return false;
    } finally {
      if (impulse) this.Jolt.destroy(impulse);
    }
  }

  public readGrabbedCharacterPose(actorId: string): JoltBodyPose | null {
    const grab = this.activeGrab;
    if (!grab || grab.victimId !== actorId) return null;
    try {
      return this.readBodyPose(grab.victimBody);
    } catch (error) {
      this.disableAfterRuntimeError('leer la pose del personaje agarrado', error);
      return null;
    }
  }

  public releaseCharacterGrab(actorId?: string): JoltBodyPose | null {
    const grab = this.activeGrab;
    if (!grab) return null;
    if (actorId && grab.attackerId !== actorId && grab.victimId !== actorId) return null;
    // Detach first so an exception while reading/destroying cannot leave a stale
    // active interaction that keeps advancing the solver forever.
    this.activeGrab = null;
    let pose: JoltBodyPose | null = null;
    try {
      pose = this.readBodyPose(grab.victimBody);
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
      this.enabledForPair = false;
      console.warn('[Kaiju Brawler] No se pudo leer la pose al liberar el agarre Jolt.', error);
    } finally {
      try { this.destroyConstraint(grab.constraint); } catch (error) { console.warn(error); }
      try { this.destroyBody(grab.anchorBody); } catch (error) { console.warn(error); }
      try { this.destroyBody(grab.victimBody); } catch (error) { console.warn(error); }
    }
    return pose;
  }

  /** Create a dynamic whole-body proxy for the hybrid Active Ragdoll prototype.
   * The game controller remains authoritative outside short reaction windows.
   */
  public beginActiveRagdoll(
    actorId: string,
    centerPosition: THREE.Vector3,
    yaw: number,
    impulse: THREE.Vector3,
    bodyWeight = 120,
  ): boolean {
    if (!this.supportsActor(actorId) || this.activeRagdolls.has(actorId)) return false;
    if (this.activeGrab && (this.activeGrab.attackerId === actorId || this.activeGrab.victimId === actorId)) return false;
    let body: PhysicsBody | null = null;
    try {
      const Jolt = this.Jolt!;
      const shape = new Jolt.CapsuleShape(CHARACTER_HALF_HEIGHT, CHARACTER_RADIUS, null);
      body = this.createBody(
        shape, centerPosition, yaw, Jolt.EMotionType_Dynamic, MOVING_LAYER, 0.82, 0.015, 0.22, 0.9,
      );
      const motion = body.GetMotionProperties?.();
      if (motion) {
        // Bindings differ slightly across Jolt builds; tune only methods exposed by this build.
        if (typeof motion.SetInverseMass === 'function') {
          motion.SetInverseMass(1 / THREE.MathUtils.clamp(bodyWeight, 80, 260));
        }
        if (typeof motion.SetLinearDamping === 'function') motion.SetLinearDamping(0.18);
        if (typeof motion.SetAngularDamping === 'function') motion.SetAngularDamping(0.84);
      }
      body.SetAllowSleeping?.(false);
      const velocityImpulse = new Jolt.Vec3(
        THREE.MathUtils.clamp(impulse.x * bodyWeight, -2600, 2600),
        THREE.MathUtils.clamp(impulse.y * bodyWeight, -2200, 2200),
        THREE.MathUtils.clamp(impulse.z * bodyWeight, -2600, 2600),
      );
      try { body.AddImpulse(velocityImpulse); } finally { Jolt.destroy(velocityImpulse); }
      this.activeRagdolls.set(actorId, { actorId, body });
      return true;
    } catch (error) {
      console.warn('[Kaiju Brawler] No se pudo iniciar Active Ragdoll Jolt; se mantiene la respuesta híbrida.', error);
      if (body) { try { this.destroyBody(body); } catch (cleanupError) { console.warn(cleanupError); } }
      return false;
    }
  }

  public hasActiveRagdoll(actorId: string): boolean {
    return this.activeRagdolls.has(actorId);
  }

  /** Upright torque behaves like an active controller fighting gravity and impact. */
  public stabilizeActiveRagdoll(actorId: string, targetYaw: number, strength = 1): boolean {
    const ragdoll = this.activeRagdolls.get(actorId);
    if (!ragdoll || !this.Jolt) return false;
    let rotation: any = null;
    let angular: any = null;
    let torque: any = null;
    try {
      const Jolt = this.Jolt;
      rotation = ragdoll.body.GetRotation();
      angular = ragdoll.body.GetAngularVelocity();
      const euler = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion(rotation.GetX(), rotation.GetY(), rotation.GetZ(), rotation.GetW()),
        'YXZ',
      );
      const torqueX = THREE.MathUtils.clamp(-euler.x * 46 - angular.GetX() * 9, -220, 220) * strength;
      const torqueZ = THREE.MathUtils.clamp(-euler.z * 52 - angular.GetZ() * 10, -240, 240) * strength;
      const yawError = THREE.MathUtils.euclideanModulo(targetYaw - euler.y + Math.PI, Math.PI * 2) - Math.PI;
      const torqueY = THREE.MathUtils.clamp(yawError * 18 - angular.GetY() * 4, -90, 90) * strength;
      torque = new Jolt.Vec3(torqueX, torqueY, torqueZ);
      ragdoll.body.AddTorque(torque);
      ragdoll.body.Activate?.();
      return true;
    } catch (error) {
      this.disableAfterRuntimeError('estabilizar Active Ragdoll', error);
      return false;
    } finally {
      if (rotation) this.Jolt?.destroy(rotation);
      if (angular) this.Jolt?.destroy(angular);
      if (torque) this.Jolt?.destroy(torque);
    }
  }

  public readActiveRagdollPose(actorId: string): JoltBodyPose | null {
    const ragdoll = this.activeRagdolls.get(actorId);
    if (!ragdoll) return null;
    try { return this.readBodyPose(ragdoll.body); }
    catch (error) {
      this.disableAfterRuntimeError('leer Active Ragdoll', error);
      return null;
    }
  }

  public releaseActiveRagdoll(actorId: string): JoltBodyPose | null {
    const ragdoll = this.activeRagdolls.get(actorId);
    if (!ragdoll) return null;
    this.activeRagdolls.delete(actorId);
    let pose: JoltBodyPose | null = null;
    try { pose = this.readBodyPose(ragdoll.body); }
    catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
      console.warn('[Kaiju Brawler] No se pudo leer la pose al liberar Active Ragdoll.', error);
    } finally {
      try { this.destroyBody(ragdoll.body); } catch (error) { console.warn(error); }
    }
    return pose;
  }

  public beginHeldObject(
    fighterId: string,
    anchorPosition: THREE.Vector3,
    objectPosition: THREE.Vector3,
    yaw: number,
    handOrientation?: THREE.Quaternion,
  ): boolean {
    if (!this.supportsActor(fighterId) || this.heldObjects.has(fighterId)) return false;
    let anchorBody: PhysicsBody | null = null;
    let objectBody: PhysicsBody | null = null;
    let constraint: PhysicsConstraint | null = null;
    try {
      const Jolt = this.Jolt!;
      const anchorShape = new Jolt.SphereShape(0.18, null);
      const halfExtents = new Jolt.Vec3(0.62, 0.48, 0.58);
      const objectShape = new Jolt.BoxShape(halfExtents, 0.05, null);
      Jolt.destroy(halfExtents);
      anchorBody = this.createBody(
        anchorShape, anchorPosition, yaw, Jolt.EMotionType_Kinematic, ANCHOR_LAYER, 0.8, 0.0,
        0.08, 0.72, handOrientation,
      );
      objectBody = this.createBody(
        objectShape, objectPosition, yaw, Jolt.EMotionType_Dynamic, MOVING_LAYER, 0.92, 0.08, 0.08, 0.9, handOrientation,
      );
      // The rubble's front face is positioned exactly at the hand anchor.
      constraint = this.createConstraint(anchorBody, objectBody, anchorPosition);
      this.heldObjects.set(fighterId, { fighterId, anchorBody, objectBody, constraint, lastAnchorPosition: anchorPosition.clone() });
      return true;
    } catch (error) {
      console.warn('[Kaiju Brawler] No se pudo crear la unión física del escombro.', error);
      if (constraint) { try { this.destroyConstraint(constraint); } catch (cleanupError) { console.warn(cleanupError); } }
      if (objectBody) { try { this.destroyBody(objectBody); } catch (cleanupError) { console.warn(cleanupError); } }
      if (anchorBody) { try { this.destroyBody(anchorBody); } catch (cleanupError) { console.warn(cleanupError); } }
      return false;
    }
  }

  public updateHeldObjectAnchor(
    fighterId: string,
    position: THREE.Vector3,
    yaw: number,
    deltaTime: number,
    handOrientation?: THREE.Quaternion,
  ): boolean {
    const held = this.heldObjects.get(fighterId);
    if (!held || !this.Jolt || !this.bodyInterface) return false;
    const Jolt = this.Jolt;
    const boundedDt = Math.max(1 / 240, Math.min(1 / 30, deltaTime));
    const anchorDisplacement = position.distanceTo(held.lastAnchorPosition);
    if (!Number.isFinite(anchorDisplacement) || anchorDisplacement > Math.max(MAX_ANCHOR_DISPLACEMENT, 24 * boundedDt)) {
      console.warn('[Kaiju Brawler] El ancla del objeto se desplazó demasiado; se libera la física experimental.');
      this.releaseHeldObject(fighterId);
      this.enabledForPair = false;
      return false;
    }
    const nextPosition = new Jolt.RVec3(position.x, position.y, position.z);
    const nextRotation = handOrientation
      ? new Jolt.Quat(handOrientation.x, handOrientation.y, handOrientation.z, handOrientation.w)
      : new Jolt.Quat(0, Math.sin(yaw * 0.5), 0, Math.cos(yaw * 0.5));
    try {
      this.bodyInterface.MoveKinematic(
        held.anchorBody.GetID(), nextPosition, nextRotation, boundedDt,
      );
      held.lastAnchorPosition.copy(position);
      return true;
    } catch (error) {
      this.disableAfterRuntimeError('actualizar el ancla del objeto', error);
      return false;
    } finally {
      Jolt.destroy(nextPosition);
      Jolt.destroy(nextRotation);
    }
  }

  public hasHeldObject(fighterId: string): boolean {
    return this.heldObjects.has(fighterId);
  }

  public readHeldObjectPose(fighterId: string): JoltBodyPose | null {
    const held = this.heldObjects.get(fighterId);
    if (!held) return null;
    try {
      return this.readBodyPose(held.objectBody);
    } catch (error) {
      this.disableAfterRuntimeError('leer la pose del objeto sostenido', error);
      return null;
    }
  }

  public releaseHeldObject(fighterId: string): JoltBodyPose | null {
    const held = this.heldObjects.get(fighterId);
    if (!held) return null;
    this.heldObjects.delete(fighterId);
    let pose: JoltBodyPose | null = null;
    try {
      pose = this.readBodyPose(held.objectBody);
    } catch (error) {
      this.lastError = error instanceof Error ? error.message : String(error);
      this.enabledForPair = false;
      console.warn('[Kaiju Brawler] No se pudo leer la pose al soltar el objeto Jolt.', error);
    } finally {
      try { this.destroyConstraint(held.constraint); } catch (error) { console.warn(error); }
      try { this.destroyBody(held.anchorBody); } catch (error) { console.warn(error); }
      try { this.destroyBody(held.objectBody); } catch (error) { console.warn(error); }
    }
    return pose;
  }

  public step(deltaTime: number): void {
    if (!this.isReady || !this.hasActiveInteractions || deltaTime <= 0) return;
    // Bound catch-up work: this prototype must never spend an unbounded frame
    // trying to recover physics time after a tab stall or debugger pause.
    this.accumulator = Math.min(this.accumulator + Math.min(deltaTime, FIXED_STEP), FIXED_STEP * MAX_SUBSTEPS);
    let steps = 0;
    try {
      while (this.accumulator >= FIXED_STEP && steps < MAX_SUBSTEPS) {
        this.joltInterface.Step(FIXED_STEP, 1);
        this.accumulator -= FIXED_STEP;
        steps++;
      }
    } catch (error) {
      this.disableAfterRuntimeError('avanzar la simulación', error);
    }
  }

  private readBodyPose(body: PhysicsBody): JoltBodyPose | null {
    if (!body || !this.Jolt) return null;
    const Jolt = this.Jolt;
    let position: any = null;
    let rotation: any = null;
    let velocity: any = null;
    let angularVelocity: any = null;
    try {
      position = body.GetPosition();
      rotation = body.GetRotation();
      velocity = body.GetLinearVelocity();
      angularVelocity = body.GetAngularVelocity();
      const pose: JoltBodyPose = {
        position: new THREE.Vector3(position.GetX(), position.GetY(), position.GetZ()),
        quaternion: new THREE.Quaternion(rotation.GetX(), rotation.GetY(), rotation.GetZ(), rotation.GetW()),
        velocity: new THREE.Vector3(velocity.GetX(), velocity.GetY(), velocity.GetZ()),
        angularVelocity: new THREE.Vector3(angularVelocity.GetX(), angularVelocity.GetY(), angularVelocity.GetZ()),
      };
      if (![...pose.position.toArray(), ...pose.velocity.toArray(), ...pose.angularVelocity.toArray(),
        pose.quaternion.x, pose.quaternion.y, pose.quaternion.z, pose.quaternion.w].every(Number.isFinite)) {
        throw new Error('Jolt devolvió una pose con valores no finitos.');
      }
      return pose;
    } finally {
      if (position) Jolt.destroy(position);
      if (rotation) Jolt.destroy(rotation);
      if (velocity) Jolt.destroy(velocity);
      if (angularVelocity) Jolt.destroy(angularVelocity);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.releaseCharacterGrab();
    for (const id of [...this.heldObjects.keys()]) this.releaseHeldObject(id);
    for (const id of [...this.activeRagdolls.keys()]) this.releaseActiveRagdoll(id);
    if (this.groundBody) {
      this.destroyBody(this.groundBody);
      this.groundBody = null;
    }
    if (this.Jolt && this.joltInterface) this.Jolt.destroy(this.joltInterface);
    this.joltInterface = null;
    this.physicsSystem = null;
    this.bodyInterface = null;
    this.Jolt = null;
    this.accumulator = 0;
  }
}
