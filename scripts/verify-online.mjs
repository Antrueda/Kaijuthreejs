// Online: two Lockstep sides over a bad network take the same inputs in the same order, and notice when the fights split.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const toUrl = (source) => {
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
};
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const inputManager = read('src/game/inputManager.ts');
const emptyFrame = inputManager.slice(inputManager.indexOf('export function emptyActionFrame'), inputManager.indexOf('export function detectGamepadVendor'));
const { Lockstep, STEP, encodeInput, decodeInput, seededRandom, delayForPing, useSharedMath } = await import(
  toUrl(read('src/game/net/lockstep.ts').replace("'../inputManager'", `'${toUrl(emptyFrame)}'`))
);

const idle = decodeInput(encodeInput({ moveX: 0, moveZ: 0 }));
assert.ok(Object.values(idle).every((v) => !v), 'sin tocar nada no se mueve');
const pressed = { ...idle, moveX: 1, moveZ: -1, guardHeld: true, tauntJustPressed: true };
assert.deepEqual(decodeInput(encodeInput(pressed)), pressed, 'los controles llegan enteros');

/** Runs two sides for `ticks` screen refreshes; `split` spoils the second fight from that step on. */
function play({ lag, loss, ticks, split = Infinity }) {
  const random = seededRandom(7);
  const wire = [];
  let now = 0;
  const post = (to) => (packet) => {
    if (random() >= loss) wire.push({ at: now + lag * (0.6 + random()), to, packet });
  };
  const sides = [0, 1].map((slot) => ({ lock: new Lockstep(42, slot, delayForPing(lag * 2), post(1 - slot), () => lag * 2), seen: [], sum: 0 }));
  sides[0].lock.receive(new Int32Array([41, 9, 9, 9, 9, 0, 1])); // late packet from another match
  for (let tick = 0; tick < ticks; tick++) {
    now = tick * STEP * 1000;
    for (let i = wire.length - 1; i >= 0; i--) {
      if (wire[i].at <= now) sides[wire[i].to].lock.receive(wire.splice(i, 1)[0].packet);
    }
    sides.forEach((side, slot) => {
      if (slot === 1 && tick < 20) return; // one computer starts later
      for (let n = side.lock.stepsDue(STEP); n > 0 && side.lock.canStep(); n--) {
        const taken = side.lock.take(encodeInput({ ...idle, moveX: random() * 2 - 1, attackJustPressed: random() < 0.1 }));
        side.seen.push(taken.join());
        side.sum = (side.sum * 31 + taken[0] + taken[1] * 7) | 0;
        side.lock.check(() => side.sum + (slot === 1 && side.lock.frame > split ? 1 : 0));
      }
    });
  }
  return sides;
}

for (const [lag, loss, speed] of [[0, 0, 0.98], [40, 0.05, 0.95], [120, 0.2, 0.85]]) {
  const [a, b] = play({ lag, loss, ticks: 3600 });
  const steps = Math.min(a.seen.length, b.seen.length);
  assert.deepEqual(a.seen.slice(0, steps), b.seen.slice(0, steps), `${lag} ms: los dos lados ven los mismos controles`);
  assert.ok(!a.lock.diverged && !b.lock.diverged, `${lag} ms: ninguna falsa alarma`);
  assert.ok(steps > 3600 * speed, `${lag} ms: la pelea va a su velocidad (${steps} de 3600 pasos)`);
}
const [a, b] = play({ lag: 40, loss: 0, ticks: 900, split: 300 });
assert.ok(a.lock.diverged && b.lock.diverged, 'si las peleas se separan, lo notan los dos');

// Presses made while a hit freezes the fight wait for the next live step, once.
const lock = new Lockstep(1, 0, 2, () => {});
lock.hold([encodeInput({ ...idle, dodgeJustPressed: true, guardHeld: true }), encodeInput(idle)]);
const [held] = lock.release([encodeInput(idle), encodeInput(idle)]);
assert.ok(held.dodgeJustPressed && !held.guardHeld, 'se guarda la pulsación, no lo que estaba mantenido');
assert.ok(!lock.release([encodeInput(idle), encodeInput(idle)])[0].dodgeJustPressed, 'cada pulsación cuenta una vez');

const sin = Math.sin;
const restore = useSharedMath();
assert.equal(Math.sin(1), Math.fround(sin(1)));
restore();
assert.equal(Math.sin, sin, 'Math vuelve a ser el del navegador');

// Rolls that change the fight must use the shared seed, never Math.random.
const engine = read('src/game/engine.ts');
for (const name of ['spawnPowerUp', 'startArenaEvent', 'updatePowerUps']) {
  const start = engine.indexOf(`private ${name}(`);
  const body = engine.slice(start, engine.indexOf('\n  }\n', start));
  assert.ok(start > 0 && !body.includes('Math.random'), `${name} usa simRandom`);
}
console.log('Modo online verificado.');
