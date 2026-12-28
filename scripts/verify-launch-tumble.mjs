// Launched kaijus: they spin with the blow at any frame rate, bounce, lie flat and stand up again; limbs lag and never drift.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import ts from 'typescript';

const load = async (path) => {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace("'three'", `'${import.meta.resolve('three')}'`);
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);
};
const { createLaunchTumble, kickLaunchTumble, bounceLaunched, steerLaunched, stepLaunchTumble } = await load('src/game/physics/launchTumble.ts');
const { LimpBody } = await load('src/game/animation/limpBody.ts');

const up = (q) => new THREE.Vector3(0, 1, 0).applyQuaternion(q);
const run = (tumble, phase, velocity, seconds, fps = 60, yaw = 0) => {
  for (let i = 0; i < Math.round(seconds * fps); i++) stepLaunchTumble(tumble, phase, velocity, yaw, 1 / fps);
};
const launch = new THREE.Vector3(20, 10, 0);

// The head leads towards the launch; a sweep takes the feet first. Yaw must not change the world result.
for (const yaw of [0, 1.3, -2.6]) {
  for (const [zone, sign] of [['torso', 1], ['head', 1], ['lower', -1]]) {
    const tumble = createLaunchTumble();
    kickLaunchTumble(tumble, launch, yaw, 110, zone);
    run(tumble, 'flying', launch, 0.1, 60, yaw);
    const world = up(tumble.orientation).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    assert.ok(world.x * sign > 0.2 && Math.abs(world.z) < 1e-6, `${zone}: gira hacia el lado equivocado`);
  }
}
const straightUp = createLaunchTumble();
kickLaunchTumble(straightUp, new THREE.Vector3(0, 25, 0), 0, 110);
assert.ok(straightUp.spin.length() > 3, 'un golpe vertical también hace girar');

const at30 = createLaunchTumble();
const at144 = createLaunchTumble();
kickLaunchTumble(at30, launch, 0, 110);
kickLaunchTumble(at144, launch, 0, 110);
run(at30, 'flying', launch, 0.5, 30);
run(at144, 'flying', launch, 0.5, 144);
assert.ok(at30.orientation.angleTo(at144.orientation) < 0.05, 'el giro depende de los FPS');

// From any landing pose the body ends flat, then on its feet.
for (let i = 0; i < 40; i++) {
  const tumble = createLaunchTumble();
  kickLaunchTumble(tumble, new THREE.Vector3(Math.cos(i) * 20, 8, Math.sin(i) * 20), i, 60 + i * 4, 'torso', i % 2 ? 1 : -1);
  run(tumble, 'flying', launch, 0.05 * i);
  run(tumble, 'down', new THREE.Vector3(), 0.9);
  assert.ok(Math.abs(up(tumble.orientation).y) < 0.1, 'derribado, el cuerpo queda tumbado');
  run(tumble, 'standing', new THREE.Vector3(), 1.4);
  assert.ok(up(tumble.orientation).y > 0.9999, 'al levantarse queda de pie');
}

// Bounces lose speed and run out.
const bouncer = createLaunchTumble();
const speed = new THREE.Vector3(20, -14, 0);
assert.ok(bounceLaunched(bouncer, speed, 14) && speed.y > 0 && speed.y < 7 && speed.x < 20);
assert.ok(!bounceLaunched(bouncer, speed, 5), 'una caída suave no rebota');
assert.ok(bounceLaunched(bouncer, speed, 14) && !bounceLaunched(bouncer, speed, 14), 'como mucho dos rebotes');

// Steering bends or brakes, never accelerates.
for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0.7, -0.7]]) {
  const v = new THREE.Vector3(20, 10, 0);
  for (let i = 0; i < 30; i++) steerLaunched(v, x, z, 1 / 60);
  assert.ok(Math.hypot(v.x, v.z) <= 20 + 1e-9 && v.y === 10 && v.x > 14, 'la dirección solo desvía un poco');
  if (z === 1) assert.ok(v.z > 2, 'la dirección desvía el vuelo');
}

// A tail and an arm on a body thrown sideways.
const visual = new THREE.Group();
const world = new THREE.Group().add(visual);
const chain = (names, parent, step) => names.reduce((above, name) => {
  const bone = new THREE.Bone();
  bone.name = name;
  bone.position.copy(step);
  above.add(bone);
  return bone;
}, parent);
chain(['Pelvis', 'Spine_Lower', 'Chest', 'Neck', 'Head'], visual, new THREE.Vector3(0, 0.6, 0));
const pelvis = visual.getObjectByName('Pelvis');
chain(['Tail_01', 'Tail_02', 'Tail_03'], pelvis, new THREE.Vector3(0, 0, -0.6));
chain(['UpperArmL', 'ForearmL', 'HandL'], visual.getObjectByName('Chest'), new THREE.Vector3(0.6, 0, 0));
const limp = new LimpBody(visual);
const bones = [];
visual.traverse((o) => o.isBone && bones.push(o));
const rest = bones.map((b) => b.quaternion.clone());
const frame = { orientation: new THREE.Quaternion(), looseness: 1, groundY: 0, grounded: false, down: false };
let widest = 0;
for (let i = 0; i < 240; i++) {
  limp.restore();
  bones.forEach((b, k) => assert.ok(b.quaternion.equals(rest[k]), 'la sacudida se acumula en el clip'));
  world.position.x += i < 60 ? 0.4 : 0;
  world.position.y = i < 60 ? 3 : 0;
  frame.orientation.setFromAxisAngle(new THREE.Vector3(0, 0, 1), i < 60 ? -i * 0.1 : -Math.PI / 2);
  frame.grounded = frame.down = i >= 60;
  limp.update(i % 7 === 3 ? 0 : 1 / 60, frame);
  for (const [k, b] of bones.entries()) {
    const angle = b.quaternion.angleTo(rest[k]);
    assert.ok(Number.isFinite(angle) && angle < 1.2, `${b.name} se dobla ${angle}`);
    widest = Math.max(widest, angle);
  }
}
assert.ok(widest > 0.3, 'las extremidades no se sacuden');
world.updateMatrixWorld(true);
const chest = visual.getObjectByName('Chest').getWorldPosition(new THREE.Vector3());
assert.ok(chest.y > 0.3 && chest.y < 1.2, `tumbado, el pecho queda a ${chest.y} del suelo`);
frame.orientation.identity();
frame.looseness = 0;
frame.down = false;
for (let i = 0; i < 180; i++) { limp.restore(); limp.update(1 / 60, frame); }
bones.forEach((b, k) => assert.ok(b.quaternion.equals(rest[k])));
assert.ok(visual.position.length() === 0 && visual.quaternion.equals(new THREE.Quaternion()), 'de pie no queda desplazado');
console.log('OK launch tumble');
