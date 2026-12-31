import { DEFAULT_KEY_BINDINGS } from './settingsStore';
import { DetectedGamepad, GamepadVendor, KeyBindings, PlayerInputSource } from './types';

export interface PlayerActionFrame {
  moveX: number; // -1..1
  moveZ: number; // -1..1
  upHeld: boolean;
  downHeld: boolean;
  leftHeld: boolean;
  rightHeld: boolean;
  guardHeld: boolean;
  guardJustPressed: boolean;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
  attackJustPressed: boolean;
  heavyJustPressed: boolean;
  specialJustPressed: boolean;
  /** One button: uppercut on the floor, meteor in the air. */
  verticalJustPressed: boolean;
  verticalHeld: boolean;
  grabJustPressed: boolean;
  dodgeJustPressed: boolean;
  ultimateJustPressed: boolean;
  ultimateHeld: boolean;
  tauntJustPressed: boolean;
  runHeld: boolean;
}

export function emptyActionFrame(): PlayerActionFrame {
  return {
    moveX: 0,
    moveZ: 0,
    upHeld: false,
    downHeld: false,
    leftHeld: false,
    rightHeld: false,
    guardHeld: false,
    guardJustPressed: false,
    jumpJustPressed: false,
    jumpHeld: false,
    attackJustPressed: false,
    heavyJustPressed: false,
    specialJustPressed: false,
    verticalJustPressed: false,
    verticalHeld: false,
    grabJustPressed: false,
    dodgeJustPressed: false,
    ultimateJustPressed: false,
    ultimateHeld: false,
    tauntJustPressed: false,
    runHeld: false,
  };
}

export function detectGamepadVendor(id: string): GamepadVendor {
  const s = id.toLowerCase();
  if (s.includes('xbox') || s.includes('xinput') || s.includes('045e') || s.includes('microsoft')) {
    return 'xbox';
  }
  if (
    s.includes('dualsense') ||
    s.includes('dualshock') ||
    s.includes('playstation') ||
    s.includes('wireless controller') ||
    s.includes('054c')
  ) {
    return 'playstation';
  }
  if (
    s.includes('nintendo') ||
    s.includes('switch') ||
    s.includes('pro controller') ||
    s.includes('joy-con') ||
    s.includes('057e')
  ) {
    return 'nintendo';
  }
  return 'generic';
}

export function getVendorDisplayName(vendor: GamepadVendor): string {
  switch (vendor) {
    case 'xbox':
      return 'Xbox';
    case 'playstation':
      return 'PlayStation';
    case 'nintendo':
      return 'Nintendo';
    default:
      return 'Mando';
  }
}

export function formatInputSourceLabel(src: PlayerInputSource): string {
  switch (src.kind) {
    case 'keyboard_p1':
      return 'Teclado P1 (WASD)';
    case 'keyboard_p2':
      return 'Teclado P2 (Flechas)';
    case 'touch_p1':
      return 'Controles Táctiles';
    case 'gamepad':
      return `${getVendorDisplayName(src.vendor)} #${src.index + 1}`;
  }
}

export function getFaceButtonLabels(vendor: GamepadVendor): {
  jump: string;
  attack: string;
  special: string;
  heavy: string;
  grab: string;
  dodge: string;
  guard: string;
  vertical: string;
  ultimate: string;
  run: string;
} {
  if (vendor === 'playstation') {
    return {
      jump: '×',
      attack: '□',
      special: '△',
      heavy: '○',
      grab: 'L1',
      dodge: 'R1',
      guard: 'L2',
      vertical: 'R2',
      ultimate: 'R3',
      run: 'L3 (mantener)',
    };
  }
  if (vendor === 'nintendo') {
    return {
      jump: 'B',
      attack: 'Y',
      special: 'X',
      heavy: 'A',
      grab: 'L',
      dodge: 'R',
      guard: 'ZL',
      vertical: 'ZR',
      ultimate: 'R3',
      run: 'L3 (mantener)',
    };
  }
  return {
    jump: 'A',
    attack: 'X',
    special: 'Y',
    heavy: 'B',
    grab: 'LB',
    dodge: 'RB',
    guard: 'LT',
    vertical: 'RT',
    ultimate: 'R3',
    run: 'L3 (mantener)',
  };
}

interface ButtonEdgeState {
  prevButtons: boolean[];
}

interface GamepadFrameCache {
  prevButtons: boolean[];
  curButtons: boolean[];
  pauseTriggered: boolean;
}

export interface TouchInputState {
  moveX: number;
  moveZ: number;
  guardHeld: boolean;
  runHeld: boolean;
  jumpHeld: boolean;
  verticalHeld: boolean;
  ultimateHeld: boolean;
  queued: Set<'attack' | 'heavy' | 'special' | 'vertical' | 'grab' | 'jump' | 'dodge' | 'ultimate' | 'taunt'>;
}

const DEADZONE = 0.22;

function readButtons(gp: Gamepad): boolean[] {
  const buttons: boolean[] = [];
  for (let i = 0; i < Math.max(16, gp.buttons.length); i++) {
    buttons[i] = Boolean(gp.buttons[i]?.pressed || (gp.buttons[i]?.value ?? 0) > 0.45);
  }
  return buttons;
}

export class UnifiedInputManager {
  private keys = new Set<string>();
  private keyJustPressed = new Set<string>();
  private mouseJustPressed = new Set<'attack' | 'special' | 'vertical'>();
  private mouseVerticalHeld = false;
  private gamepadEdges = new Map<number, ButtonEdgeState>();
  private gamepadFrameCache = new Map<number, GamepadFrameCache>();
  /** Buttons pressed during frozen frames, by pad. */
  private heldPadPresses = new Map<number, Set<number>>();
  private touch: TouchInputState = {
    moveX: 0,
    moveZ: 0,
    guardHeld: false,
    runHeld: false,
    jumpHeld: false,
    verticalHeld: false,
    ultimateHeld: false,
    queued: new Set(),
  };
  private touchGuardJustPressed = false;
  /** Set by the fight while two beams push each other. */
  public beamClash = false;
  private onPauseRequested: () => void;
  private onGamepadsChanged: (pads: DetectedGamepad[]) => void;
  private lastPadSignature = '';
  private keyBindings: KeyBindings = {
    p1: { ...DEFAULT_KEY_BINDINGS.p1 },
    p2: { ...DEFAULT_KEY_BINDINGS.p2 },
  };

  constructor(
    onPauseRequested: () => void,
    onGamepadsChanged: (pads: DetectedGamepad[]) => void
  ) {
    this.onPauseRequested = onPauseRequested;
    this.onGamepadsChanged = onGamepadsChanged;
  }

  public setKeyBindings(keys: KeyBindings): void {
    this.keyBindings = {
      p1: { ...keys.p1 },
      p2: { ...keys.p2 },
    };
  }

  public attach(container: HTMLElement): () => void {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditableTarget = Boolean(
        target &&
        (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
      );
      if (isEditableTarget) return;

      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }

      // P remains a pause shortcut unless the player has deliberately bound it to an action.
      const pIsBound = [this.keyBindings.p1, this.keyBindings.p2].some((bindings) =>
        Object.values(bindings).includes(e.code)
      );
      if (e.code === 'Escape' || (e.code === 'KeyP' && !pIsBound)) {
        this.onPauseRequested();
        return;
      }
      if (!this.keys.has(e.code)) {
        this.keys.add(e.code);
        this.keyJustPressed.add(e.code);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest('button')) return;
      if (e.button === 1) {
        e.preventDefault(); // The wheel would start scrolling.
        this.mouseJustPressed.add('vertical');
        this.mouseVerticalHeld = true;
      }
      if (e.button === 0) this.mouseJustPressed.add('attack');
      if (e.button === 2) this.mouseJustPressed.add('special');
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 1) this.mouseVerticalHeld = false;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onGamepadConnect = () => this.pollGamepadsMeta();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('gamepadconnected', onGamepadConnect);
    window.addEventListener('gamepaddisconnected', onGamepadConnect);
    container.addEventListener('mousedown', onMouseDown);
    container.addEventListener('contextmenu', onContextMenu);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('gamepadconnected', onGamepadConnect);
      window.removeEventListener('gamepaddisconnected', onGamepadConnect);
      container.removeEventListener('mousedown', onMouseDown);
      container.removeEventListener('contextmenu', onContextMenu);
    };
  }

  public setTouchVector(x: number, z: number): void {
    this.touch.moveX = Math.max(-1, Math.min(1, x));
    this.touch.moveZ = Math.max(-1, Math.min(1, z));
  }

  public setTouchGuard(held: boolean): void {
    if (held && !this.touch.guardHeld) this.touchGuardJustPressed = true;
    this.touch.guardHeld = held;
  }

  public setTouchRun(held: boolean): void {
    this.touch.runHeld = held;
  }

  public setTouchJump(held: boolean): void {
    this.touch.jumpHeld = held;
  }

  public isTouchSteering(): boolean {
    return Math.hypot(this.touch.moveX, this.touch.moveZ) > 0.35;
  }

  public setTouchVertical(held: boolean): void {
    this.touch.verticalHeld = held;
  }

  public setTouchUltimate(held: boolean): void {
    this.touch.ultimateHeld = held;
  }

  public triggerTouchAction(
    action: 'attack' | 'heavy' | 'special' | 'vertical' | 'grab' | 'jump' | 'dodge' | 'ultimate' | 'taunt'
  ): void {
    this.touch.queued.add(action);
  }

  public getDetectedGamepads(): DetectedGamepad[] {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return [];
    const pads = navigator.getGamepads();
    const out: DetectedGamepad[] = [];
    for (let i = 0; i < pads.length; i++) {
      const gp = pads[i];
      if (!gp || !gp.connected) continue;
      const vendor = detectGamepadVendor(gp.id);
      out.push({
        index: gp.index,
        id: gp.id,
        vendor,
        label: `${getVendorDisplayName(vendor)} #${gp.index + 1}`,
      });
    }
    return out;
  }

  public pollGamepadsMeta(): void {
    const pads = this.getDetectedGamepads();
    const sig = pads.map((p) => `${p.index}:${p.vendor}`).join('|');
    if (sig !== this.lastPadSignature) {
      this.lastPadSignature = sig;
      this.onGamepadsChanged(pads);
    }
  }

  public readPlayerFrame(
    source: PlayerInputSource,
    allowArrowsMirrorP1: boolean,
    allowMouseForP1: boolean
  ): PlayerActionFrame {
    const frame = emptyActionFrame();

    if (source.kind === 'keyboard_p1') {
      const up = this.keys.has('KeyW') || (allowArrowsMirrorP1 && this.keys.has('ArrowUp'));
      const down = this.keys.has('KeyS') || (allowArrowsMirrorP1 && this.keys.has('ArrowDown'));
      const left = this.keys.has('KeyA') || (allowArrowsMirrorP1 && this.keys.has('ArrowLeft'));
      const right = this.keys.has('KeyD') || (allowArrowsMirrorP1 && this.keys.has('ArrowRight'));

      frame.upHeld = up;
      frame.downHeld = down;
      frame.leftHeld = left;
      frame.rightHeld = right;
      frame.moveX = (right ? 1 : 0) - (left ? 1 : 0);
      frame.moveZ = (down ? 1 : 0) - (up ? 1 : 0);

      const b1 = this.keyBindings.p1;
      frame.guardHeld = this.keys.has(b1.guard);
      frame.guardJustPressed = this.keyJustPressed.has(b1.guard);
      frame.jumpJustPressed = this.keyJustPressed.has(b1.jump);
      frame.jumpHeld = this.keys.has(b1.jump);
      frame.attackJustPressed =
        this.keyJustPressed.has(b1.attack) || (allowMouseForP1 && this.mouseJustPressed.has('attack'));
      frame.heavyJustPressed = this.keyJustPressed.has(b1.heavy) || this.keyJustPressed.has('KeyE');
      frame.specialJustPressed =
        this.keyJustPressed.has(b1.special) || (allowMouseForP1 && this.mouseJustPressed.has('special'));
      // With both players on one keyboard, I is player 2's attack, so player 1 uses V.
      const verticalKeys = allowArrowsMirrorP1 || b1.vertical !== 'KeyI' ? [b1.vertical, 'KeyV'] : ['KeyV'];
      frame.verticalJustPressed =
        verticalKeys.some((code) => this.keyJustPressed.has(code)) ||
        (allowMouseForP1 && this.mouseJustPressed.has('vertical'));
      frame.verticalHeld =
        verticalKeys.some((code) => this.keys.has(code)) || (allowMouseForP1 && this.mouseVerticalHeld);
      frame.grabJustPressed = this.keyJustPressed.has(b1.grab);
      frame.dodgeJustPressed = this.keyJustPressed.has(b1.dodge) || this.keyJustPressed.has('ControlLeft');
      frame.ultimateJustPressed = this.keyJustPressed.has(b1.ultimate) || this.keyJustPressed.has('KeyR');
      frame.ultimateHeld = this.keys.has(b1.ultimate) || this.keys.has('KeyR');
      frame.tauntJustPressed = this.keyJustPressed.has(b1.taunt);
      frame.runHeld = this.keys.has(b1.run);
    } else if (source.kind === 'keyboard_p2') {
      const up = this.keys.has('ArrowUp');
      const down = this.keys.has('ArrowDown');
      const left = this.keys.has('ArrowLeft');
      const right = this.keys.has('ArrowRight');

      frame.upHeld = up;
      frame.downHeld = down;
      frame.leftHeld = left;
      frame.rightHeld = right;
      frame.moveX = (right ? 1 : 0) - (left ? 1 : 0);
      frame.moveZ = (down ? 1 : 0) - (up ? 1 : 0);

      const b2 = this.keyBindings.p2;
      frame.guardHeld = this.keys.has(b2.guard) || this.keys.has('KeyM');
      frame.guardJustPressed = this.keyJustPressed.has(b2.guard) || this.keyJustPressed.has('KeyM');
      frame.jumpJustPressed = this.keyJustPressed.has(b2.jump) || this.keyJustPressed.has('Numpad0');
      frame.jumpHeld = this.keys.has(b2.jump) || this.keys.has('Numpad0');
      frame.attackJustPressed = this.keyJustPressed.has(b2.attack) || this.keyJustPressed.has('KeyI');
      frame.specialJustPressed = this.keyJustPressed.has(b2.special) || this.keyJustPressed.has('KeyO');
      frame.heavyJustPressed = this.keyJustPressed.has(b2.heavy) || this.keyJustPressed.has('KeyH');
      frame.verticalJustPressed = this.keyJustPressed.has(b2.vertical) || this.keyJustPressed.has('KeyN');
      frame.verticalHeld = this.keys.has(b2.vertical) || this.keys.has('KeyN');
      frame.grabJustPressed = this.keyJustPressed.has(b2.grab) || this.keyJustPressed.has('Semicolon');
      frame.dodgeJustPressed =
        this.keyJustPressed.has(b2.dodge) ||
        this.keyJustPressed.has('ControlRight') ||
        this.keyJustPressed.has('Quote');
      frame.ultimateJustPressed = this.keyJustPressed.has(b2.ultimate) || this.keyJustPressed.has('Slash');
      frame.ultimateHeld = this.keys.has(b2.ultimate) || this.keys.has('Slash');
      frame.tauntJustPressed = this.keyJustPressed.has(b2.taunt);
      frame.runHeld = this.keys.has(b2.run);
    } else if (source.kind === 'gamepad') {
      this.mergeGamepadFrame(source.index, frame);
    }

    // Touch controls always assist P1 seamlessly when touched or explicitly selected
    if (source.kind === 'touch_p1' || source.kind === 'keyboard_p1') {
      if (Math.hypot(this.touch.moveX, this.touch.moveZ) > 0.12) {
        frame.moveX = this.touch.moveX;
        frame.moveZ = this.touch.moveZ;
        frame.upHeld = this.touch.moveZ < -0.35;
        frame.downHeld = this.touch.moveZ > 0.35;
        frame.leftHeld = this.touch.moveX < -0.35;
        frame.rightHeld = this.touch.moveX > 0.35;
      }
      if (this.touch.guardHeld) frame.guardHeld = true;
      if (this.touch.runHeld) frame.runHeld = true;
      if (this.touch.jumpHeld) frame.jumpHeld = true;
      if (this.touch.verticalHeld) frame.verticalHeld = true;
      if (this.touch.ultimateHeld) frame.ultimateHeld = true;
      if (this.touchGuardJustPressed) frame.guardJustPressed = true;

      if (this.touch.queued.has('attack')) frame.attackJustPressed = true;
      if (this.touch.queued.has('heavy')) frame.heavyJustPressed = true;
      if (this.touch.queued.has('special')) frame.specialJustPressed = true;
      if (this.touch.queued.has('vertical')) frame.verticalJustPressed = true;
      if (this.touch.queued.has('grab')) frame.grabJustPressed = true;
      if (this.touch.queued.has('jump')) frame.jumpJustPressed = true;
      if (this.touch.queued.has('dodge')) frame.dodgeJustPressed = true;
      if (this.touch.queued.has('ultimate')) frame.ultimateJustPressed = true;
      if (this.touch.queued.has('taunt')) frame.tauntJustPressed = true;
    }

    return frame;
  }

  private mergeGamepadFrame(padIndex: number, frame: PlayerActionFrame): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const gp = navigator.getGamepads()[padIndex];
    if (!gp || !gp.connected) return;

    let cached = this.gamepadFrameCache.get(padIndex);
    if (!cached) {
      const prevButtons = this.gamepadEdges.get(padIndex)?.prevButtons ?? [];
      const curButtons = readButtons(gp);
      cached = { prevButtons, curButtons, pauseTriggered: false };
      this.gamepadFrameCache.set(padIndex, cached);
      this.gamepadEdges.set(padIndex, { prevButtons: curButtons });
    }
    const prev = cached.prevButtons;
    const cur = cached.curButtons;

    const held = this.heldPadPresses.get(padIndex);
    const just = (i: number) => Boolean((cur[i] && !prev[i]) || held?.has(i));

    const ax = Math.abs(gp.axes[0] ?? 0) > DEADZONE ? gp.axes[0] : 0;
    const ay = Math.abs(gp.axes[1] ?? 0) > DEADZONE ? gp.axes[1] : 0;
    const dUp = cur[12] || false;
    const dDown = cur[13] || false;
    const dLeft = cur[14] || false;
    const dRight = cur[15] || false;

    const mx = dRight ? 1 : dLeft ? -1 : ax;
    const mz = dDown ? 1 : dUp ? -1 : ay;

    frame.moveX = mx;
    frame.moveZ = mz;
    frame.upHeld = mz < -0.45;
    frame.downHeld = mz > 0.45;
    frame.leftHeld = mx < -0.45;
    frame.rightHeld = mx > 0.45;

    // Standard Gamepad layout mapping (same spatial positions on Xbox, PS, Switch):
    // 0: bottom (A/×/B) -> Jump
    // 2: left   (X/□/Y) -> Attack combo
    // 3: top    (Y/△/X) -> Special
    // 1: right  (B/○/A) -> Heavy strike
    // 4: LB/L1/L        -> Grab
    // 5: RB/R1/R        -> Dodge
    // 6: LT/L2/ZL       -> Guard / Parry
    // 7: RT/R2/ZR       -> Uppercut / Meteor
    // 9: Start/Options  -> Pause
    // 10: L3             -> Run while held
    // 11: R3             -> Ultimate
    frame.jumpJustPressed = just(0);
    frame.jumpHeld = Boolean(cur[0]);
    frame.attackJustPressed = just(2);
    frame.specialJustPressed = just(3);
    frame.heavyJustPressed = just(1);
    frame.grabJustPressed = just(4);
    frame.dodgeJustPressed = just(5);
    frame.guardHeld = Boolean(cur[6]);
    frame.guardJustPressed = just(6);
    frame.verticalJustPressed = just(7);
    frame.verticalHeld = Boolean(cur[7]);
    frame.runHeld = Boolean(cur[10]);
    // Nobody can hammer a stick click: in a clash of beams the attack button counts too.
    frame.ultimateJustPressed = just(11) || (this.beamClash && just(2));
    frame.ultimateHeld = Boolean(cur[11]);
    frame.tauntJustPressed = just(8);

    if (just(9) && !cached.pauseTriggered) {
      cached.pauseTriggered = true;
      this.onPauseRequested();
    }
  }

  /** Instead of endFrame while the fight is frozen: keeps every press for the next frame that is read. */
  public holdFrame(): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    for (const gp of navigator.getGamepads()) {
      const prev = gp?.connected && this.gamepadEdges.get(gp.index)?.prevButtons;
      if (!gp || !prev) continue;
      const cur = readButtons(gp);
      const held = this.heldPadPresses.get(gp.index) ?? new Set<number>();
      cur.forEach((down, i) => { if (down && !prev[i]) held.add(i); });
      this.heldPadPresses.set(gp.index, held);
      this.gamepadEdges.set(gp.index, { prevButtons: cur });
    }
  }

  public endFrame(): void {
    this.keyJustPressed.clear();
    this.mouseJustPressed.clear();
    this.gamepadFrameCache.clear();
    this.touch.queued.clear();
    this.touchGuardJustPressed = false;
    this.heldPadPresses.clear();
  }
}
