// Fury beams: six different ones, a clash that only presses decide, and the fury button on every device.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const load = (source) => {
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
};
const { BEAM_STYLES, BEAM_CHARGE, BEAM_HOLD, BEAM_DEFLECT_WINDOW, CLASH_TIME, clashFront } = await load(read('src/game/combat/furyBeam.ts'));

const styles = Object.values(BEAM_STYLES);
assert.equal(styles.length, 6);
for (const key of ['name', 'edge', 'twist']) assert.equal(new Set(styles.map((s) => s[key])).size, 6, `cada rayo tiene su ${key}`);
assert.equal(CLASH_TIME, 7);
assert.ok(BEAM_CHARGE - BEAM_HOLD >= 0.4, 'el rival tiene tiempo de contestar con su rayo');
assert.ok(BEAM_DEFLECT_WINDOW <= 0.1, 'el desvío es muy preciso');

assert.equal(clashFront(5, 5), 0.5);
assert.ok(clashFront(6, 5) > 0.5 && clashFront(5, 6) < 0.5, 'avanza quien pulsa más');
assert.ok(clashFront(500, 0) < 1 && clashFront(0, 500) > 0, 'nadie gana antes de tiempo');

const { UnifiedInputManager } = await load(read('src/game/inputManager.ts').replace(
  /import \{ DEFAULT_KEY_BINDINGS \}.*/, "const DEFAULT_KEY_BINDINGS = { p1: { ultimate: 'KeyQ' }, p2: { ultimate: 'Numpad6' } };",
));
const pad = { index: 0, id: 'xbox', connected: true, axes: [0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
const listeners = {};
globalThis.window = { addEventListener: (type, fn) => { listeners[type] = fn; }, removeEventListener() {} };
const input = new UnifiedInputManager(() => {}, () => {});
input.attach({ addEventListener() {}, removeEventListener() {} });
const frame = (kind) => input.readPlayerFrame({ kind, index: 0 }, true, true);
for (const [kind, code] of [['keyboard_p1', 'KeyQ'], ['keyboard_p1', 'KeyR'], ['keyboard_p2', 'Numpad6']]) {
  listeners.keydown({ code, target: null, preventDefault() {} });
  assert.ok(frame(kind).ultimateJustPressed && frame(kind).ultimateHeld, code);
  input.endFrame();
  assert.ok(!frame(kind).ultimateJustPressed && frame(kind).ultimateHeld, `${code} mantenida`);
  listeners.keyup({ code });
  assert.ok(!frame(kind).ultimateHeld, `${code} suelta`);
}
input.setTouchUltimate(true);
assert.ok(frame('keyboard_p1').ultimateHeld, 'botón táctil');
input.setTouchUltimate(false);
frame('gamepad');
input.endFrame();
pad.buttons[2].pressed = true;
assert.ok(!frame('gamepad').ultimateJustPressed, 'el ataque del mando no es la furia');
input.beamClash = true;
assert.ok(frame('gamepad').ultimateJustPressed, 'salvo en un choque de rayos');
console.log('Rayos de furia verificados.');
