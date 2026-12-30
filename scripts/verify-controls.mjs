// Controls: a press made while the fight is frozen by a hit still counts, and nothing in the fight is tuned per frame.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const source = read('src/game/inputManager.ts').replace(
  /import \{ DEFAULT_KEY_BINDINGS \}.*/,
  "const DEFAULT_KEY_BINDINGS = { p1: { guard: 'KeyC', dodge: 'KeyL', vertical: 'KeyI' }, p2: {} };",
);
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { UnifiedInputManager } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

const pad = { index: 0, id: 'xbox', connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
const listeners = {};
globalThis.window = { addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener() {} };
const input = new UnifiedInputManager(() => {}, () => {});
input.attach({ addEventListener() {}, removeEventListener() {} });
const key = (type, code) => listeners[type]({ code, target: null, preventDefault() {} });
const keyboard = () => input.readPlayerFrame({ kind: 'keyboard_p1' }, true, true);
const gamepad = () => input.readPlayerFrame({ kind: 'gamepad', index: 0 }, true, true);

gamepad();
input.endFrame();
key('keydown', 'KeyL');
input.setTouchGuard(true);
pad.buttons[5].pressed = true;
input.holdFrame();
key('keyup', 'KeyL');
input.setTouchGuard(false);
pad.buttons[5].pressed = false;
input.holdFrame();
assert.ok(keyboard().dodgeJustPressed, 'tecla pulsada durante la pausa de impacto');
assert.ok(keyboard().guardJustPressed && !keyboard().guardHeld, 'guardia táctil pulsada durante la pausa');
assert.ok(gamepad().dodgeJustPressed, 'botón de mando pulsado durante la pausa');
input.endFrame();
assert.ok(!keyboard().dodgeJustPressed && !keyboard().guardJustPressed && !gamepad().dodgeJustPressed, 'cada pulsación cuenta una vez');

// One button for the uppercut and the meteor, on every device.
key('keydown', 'KeyI');
assert.ok(keyboard().verticalJustPressed, 'tecla I');
assert.ok(!input.readPlayerFrame({ kind: 'keyboard_p1' }, false, false).verticalJustPressed, 'teclado compartido: I es del jugador 2');
key('keyup', 'KeyI');
input.endFrame();
input.triggerTouchAction('vertical');
assert.ok(keyboard().verticalJustPressed, 'botón táctil');
input.endFrame();
pad.buttons[7].pressed = true;
assert.ok(gamepad().verticalJustPressed && !gamepad().guardHeld, 'RT golpea y no cubre');
pad.buttons[7].pressed = false;
input.endFrame();

const engine = read('src/game/engine.ts');
assert.match(engine, /hitstopTimer - realDelta\);[\s\S]{0,160}inputManager\.holdFrame\(\)/, 'la pausa de impacto guarda las pulsaciones');
assert.match(engine, /PARRYING && f\.guardHeld && f\.isOnFloor\) \{\s*f\.combatState = CombatState\.SHIELDING/, 'la parada pasa a escudo');
const steering = engine.slice(engine.indexOf('private applyActionFrame('), engine.indexOf('private resolveStructureCollisions('));
assert.doesNotMatch(steering, /\*= 0\.\d+;|lerp\([^;]*, 0\.\d+\);|diff \* 0\.|Yaw \* 0\./, 'movimiento ajustado por fotograma: usa at60()');

// The combo while walking: a held direction must not turn every attack into a sweep or lunge.
const pick = steering.match(/const picksBlow = (.*);/)?.[1];
const tapTime = Number(engine.match(/DIRECTION_TAP_TIME = ([\d.]+)/)?.[1]);
const picksBlow = (f) => new Function('f', 'DIRECTION_TAP_TIME', `return ${pick}`)(f, tapTime);
assert.ok(picksBlow({ isOnFloor: true, moveHeldTime: 0.1 }), 'dirección recién pulsada: golpe direccional');
assert.ok(!picksBlow({ isOnFloor: true, moveHeldTime: 0.4 }), 'caminando: combo');
assert.ok(!picksBlow({ isOnFloor: false, moveHeldTime: 0.1 }), 'en el aire la dirección no cambia el golpe');
for (const held of ['frame.downHeld', 'lateralHeld']) assert.ok(steering.includes(`picksBlow && ${held}`), held);
assert.doesNotMatch(steering, /specialJustPressed && frame\.upHeld/, 'el especial solo dispara');
console.log('Controles OK: pulsaciones en la pausa de impacto, escudo, combo al caminar y movimiento por tiempo.');
