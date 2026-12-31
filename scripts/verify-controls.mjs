// Controls: a press made while the fight is frozen by a hit still counts, and nothing in the fight is tuned per frame.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { Vector3 } from 'three';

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
assert.ok(keyboard().verticalJustPressed && keyboard().verticalHeld, 'tecla I');
assert.ok(!input.readPlayerFrame({ kind: 'keyboard_p1' }, false, false).verticalJustPressed, 'teclado compartido: I es del jugador 2');
key('keyup', 'KeyI');
input.endFrame();
input.triggerTouchAction('vertical');
assert.ok(keyboard().verticalJustPressed && !keyboard().verticalHeld, 'toque táctil');
input.endFrame();
input.setTouchVertical(true);
assert.ok(keyboard().verticalHeld && !keyboard().verticalJustPressed, 'botón táctil mantenido');
input.setTouchVertical(false);
assert.ok(!keyboard().verticalHeld, 'botón táctil suelto');
pad.buttons[7].pressed = true;
assert.ok(gamepad().verticalJustPressed && !gamepad().guardHeld, 'RT golpea y no cubre');
pad.buttons[7].pressed = false;
input.endFrame();

// The phone's single attack button picks the blow.
const autoJs = ts.transpileModule(read('src/game/combat/autoStrike.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { pickAutoStrike } = await import(`data:text/javascript;base64,${Buffer.from(autoJs).toString('base64')}`);
const auto = (now) => pickAutoStrike({
  onFloor: true, distance: 2, above: 0, facing: true, rivalDamage: 20, opening: false, comboStep: 0, justUppercut: false,
  comboReach: 3.6, heavyReach: 6.2, heavyReady: true, grabbing: false, steering: false, ...now,
});
for (const [now, blow, why] of [
  [{}, 'attack', 'cerca: combo'],
  [{ distance: 5 }, 'heavy', 'a media distancia: fuerte'],
  [{ distance: 5, facing: false }, 'attack', 'de espaldas no gasta el fuerte'],
  [{ distance: 20 }, 'attack', 'lejos: golpe para romper edificios'],
  [{ opening: true, comboStep: 1 }, 'heavy', 'rival indefenso: fuerte'],
  [{ comboStep: 2 }, 'vertical', 'tercer golpe con poco daño: uppercut'],
  [{ comboStep: 2, rivalDamage: 120 }, 'attack', 'tercer golpe con mucho daño: remate'],
  [{ rivalDamage: 120 }, 'heavy', 'rival a punto de caer: fuerte'],
  [{ above: 3 }, 'vertical', 'rival encima: uppercut'],
  [{ comboStep: 2, justUppercut: true }, 'attack', 'no repite el uppercut'],
  [{ onFloor: false, above: -3 }, 'vertical', 'rival debajo: meteoro'],
  [{ onFloor: false, above: 1 }, 'attack', 'a la misma altura en el aire: giro'],
  [{ grabbing: true }, 'vertical', 'agarrado sin dirección: lo estrella'],
  [{ grabbing: true, steering: true }, 'attack', 'agarrado con dirección: lo lanza'],
]) assert.equal(auto(now), blow, why);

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
// In the air a tap sends only the rival down; the kaiju dives while the button is held.
const dive = engine.match(/private updateDive\(f: FighterEntity, held: boolean, dt: number\): void (\{[\s\S]*?\n  \})/)[1];
const updateDive = new Function('f', 'held', 'dt', 'CombatState', 'DIVE_HOLD_TIME', 'DIVE_SPEED', dive);
const flyer = () => ({ verticalHeldTime: 0, diveReady: true, meteorActive: false, isOnFloor: false, combatState: 0, vel: { x: 9, y: 2, z: 9 } });
const run = (f, held, steps) => { for (let i = 0; i < steps; i++) updateDive(f, held, 1 / 60, { NORMAL: 0 }, 0.14, -22); return f; };
const tapped = run(run(flyer(), true, 5), false, 5);
assert.ok(!tapped.meteorActive && tapped.vel.y === 2, 'un toque no baja al kaiju');
const diving = run(flyer(), true, 20);
assert.ok(diving.meteorActive && diving.vel.y === -22, 'mantener baja en picada');
assert.ok(diving.vel.x === 0 && diving.vel.z === 0, 'la picada cae recta');
assert.ok(!run(diving, false, 1).meteorActive && diving.vel.y > -10, 'soltar frena la bajada');
// The held dive hits: whoever it falls on, whoever stands close to the crash, and each rival only once.
const diveSource = engine.match(/private strikeWithDive\(f: FighterEntity, crash: boolean\): void (\{[\s\S]*?\n  \})/)[1];
const reaches = [...engine.matchAll(/DIVE_(?:FALL|CRASH)_REACH = ([\d.]+)/g)].map((m) => Number(m[1]));
const strikeWithDive = new Function('f', 'crash', 'THREE', 'CombatState', 'MutationEffectType', 'DIVE_FALL_REACH', 'DIVE_CRASH_REACH',
  ts.transpileModule(`function strike() ${diveSource}`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText + 'return strike.call(this);');
const diveOn = (distance, crash, times = 1, combatState = 0) => {
  const hits = [];
  const rival = { pos: new Vector3(0, 0, 3), isOnFloor: true };
  const fight = {
    selectedMutation: {}, hitstopTimer: 0, getLivingFighters: () => [diver, rival], isHostile: (a, b) => a !== b,
    resolveFighterContact: () => ({ distance }), applyKaijuHit: (target, damage) => hits.push([target, damage]), registerComboHit() {}, gainOverdrive() {},
  };
  const diver = { pos: new Vector3(), yaw: 0, combatState, diveHits: new Set() };
  for (let i = 0; i < times; i++) strikeWithDive.call(fight, diver, crash, { Vector3 }, { NORMAL: 0 }, {}, ...reaches);
  return hits.length;
};
assert.equal(diveOn(1, false), 1, 'la picada golpea a quien cae debajo');
assert.equal(diveOn(3, false), 0, 'en el aire solo alcanza a quien toca');
assert.equal(diveOn(3, true), 1, 'el impacto en el suelo alcanza a quien está cerca');
assert.equal(diveOn(5, true), 0, 'el impacto no alcanza a quien está lejos');
assert.equal(diveOn(1, true, 5), 1, 'cada picada golpea una sola vez');
assert.equal(diveOn(1, true, 1, 1), 0, 'si lo derribaron a mitad de la picada ya no golpea');
assert.match(engine, /if \(wasMeteor\) \{\s*this\.strikeWithDive\(f, true\)/, 'el aterrizaje golpea');
assert.match(engine, /if \(f\.meteorActive\) this\.strikeWithDive\(f, false\)/, 'la caída golpea');
console.log('Controles OK: pulsaciones en la pausa de impacto, escudo, combo al caminar y movimiento por tiempo.');
