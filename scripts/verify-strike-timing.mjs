// Plays the real clips of the six kaijus: damage lands when the blow is at the rival, loops close, feet do not slide and each stands its own way.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import ts from 'typescript';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url));
const js = ts.transpileModule(read('src/game/combat/strikeTiming.ts').toString(), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { STRIKE_DELAY, GRAB_THROW_DELAY, GRAB_SLAM_DELAY, HEAVY_CHARGE, planStrikeClip } =
  await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

const TOLERANCE = 0.03;
const models = {
  Pyroclast: 'pyroclast/pyroclast_optimized.glb', MechaKong: 'mecha_kong/mecha_kong_runtime.glb',
  FrostYeti: 'frost_yeti/frost_yeti_runtime.glb', BrambleTitan: 'bramble_titan/bramble_titan_runtime.glb',
  CyberDrake: 'cyber_drake/cyber_drake_runtime.glb', AbyssKraken: 'abyss_kraken/abyss_kraken_runtime.glb',
};
const hands = ['Hand.L', 'Hand.R'];
const roster = read('src/game/roster.ts').toString();
const moves = [
  ['Attack_Jab', 0.2, STRIKE_DELAY.jab, hands], ['Attack_Claw_Cross', 0.22, STRIKE_DELAY.cross, hands],
  ['Attack_Finisher', 0.32, STRIKE_DELAY.finisher, hands], ['Attack_Uppercut', 0.28, STRIKE_DELAY.uppercut, hands],
  ['Attack_Tail_Sweep', 0.26, STRIKE_DELAY.sweep, ['Tail_Tip']], ['Attack_Lunge', 0.28, STRIKE_DELAY.lunge, hands],
  ['Attack_Airspin', 0.28, STRIKE_DELAY.airspin, hands], ['Special_Magma_Meteor', 0.34, STRIKE_DELAY.meteor, hands],
  ['Attack_Heavy_Slam', HEAVY_CHARGE + 0.36, HEAVY_CHARGE, hands],
  ['Grab_Throw', 0.52, GRAB_THROW_DELAY, hands], ['Grab_Slam', 0.66, GRAB_SLAM_DELAY, hands],
];

// Clips that only one kaiju has replace the shared ones for it.
const whips = ['Back1_5_R', 'Back1_5_L', 'Back2_5_R', 'Back2_5_L'];
const wingTips = ['Blade_1.R', 'Blade_1.L'];
const own = {
  Pyroclast: [['Special_Tectonic_Eruption', HEAVY_CHARGE + 0.36, HEAVY_CHARGE, hands], ['Ultimate', 0.72, 0.065, hands]],
  MechaKong: [['Special_Tesla', 0.4, 0, hands], ['Ultimate', 0.72, 0.065, hands]],
  BrambleTitan: [['Special_Tectonic_Eruption', HEAVY_CHARGE + 0.36, HEAVY_CHARGE, hands], ['Ultimate', 0.72, 0.065, hands]],
  AbyssKraken: [['Ultimate', 0.72, 0.065, hands]],
  FrostYeti: [['Ultimate', 0.72, 0.065, hands]],
  CyberDrake: [['Ultimate', 0.72, 0.065, wingTips]],
};
/** Kraken strikes with its tentacles, the Drake with wings, feet and head, Pyroclast also with horns, jaws and tail; Bramble charges with its antlers; the Yeti, Bramble and Kong sweep with an arm. */
const strikers = (kaiju, suffix, limbs) => {
  if (kaiju === 'AbyssKraken' && /^Attack_|Meteor/.test(suffix)) return whips;
  if (kaiju === 'CyberDrake') {
    if (/Jab|Cross|Finisher/.test(suffix)) return wingTips;
    if (/Uppercut|Meteor/.test(suffix)) return ['Toe2.R', 'Toe2.L'];
    if (/Lunge|Heavy/.test(suffix)) return ['Head'];
  }
  if (kaiju === 'Pyroclast' && /Uppercut|Lunge/.test(suffix)) return ['Head'];
  if (kaiju === 'Pyroclast' && /Meteor/.test(suffix)) return ['Tail_Tip'];
  if (kaiju === 'BrambleTitan' && suffix === 'Attack_Lunge') return ['Head'];
  return ['FrostYeti', 'BrambleTitan', 'MechaKong'].includes(kaiju) && suffix === 'Attack_Tail_Sweep' ? hands : limbs;
};

/** Skeleton and clips only: Node cannot decode the textures. */
async function loadRig(file) {
  const glb = read(`public/assets/kaiju/${file}`);
  const length = glb.readUInt32LE(12);
  const gltf = JSON.parse(glb.subarray(20, 20 + length));
  for (const node of gltf.nodes) { delete node.mesh; delete node.skin; }
  for (const key of ['meshes', 'skins', 'materials', 'textures', 'images', 'samplers', 'extensionsUsed', 'extensionsRequired']) delete gltf[key];
  // GLTFLoader only needs fetch for external buffers, so rebuild a binary file.
  const json = Buffer.from(JSON.stringify(gltf).padEnd(Math.ceil((JSON.stringify(gltf).length + 4) / 4) * 4));
  const header = Buffer.from(glb.subarray(0, 20));
  header.writeUInt32LE(20 + json.length + glb.length - 20 - length, 8);
  header.writeUInt32LE(json.length, 12);
  const file2 = Buffer.concat([header, json, glb.subarray(20 + length)]);
  return new GLTFLoader().parseAsync(file2.buffer.slice(file2.byteOffset, file2.byteOffset + file2.length), '');
}

let worst = 0;
const stances = [];
const distance = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const rows = await Promise.all(Object.entries(models).map(async ([kaiju, file]) => {
  const { scene, animations } = await loadRig(file);
  const out = [];
  for (const [suffix, duration, delay, limbs] of [...moves, ...(own[kaiju] ?? [])]) {
    const clip = animations.find((c) => c.name.endsWith(suffix));
    assert.ok(clip, `${kaiju}: falta la animación ${suffix}`);
    const bones = strikers(kaiju, suffix, limbs).map((name) => scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)));
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(clip).play();
    const p = new THREE.Vector3();
    const samples = 240;
    // The blow is "at the rival" while its striking limb is within 15 % of its furthest reach.
    const tracks = bones.map(() => []);
    const heights = bones.map(() => []);
    for (let i = 0; i <= samples; i += 1) {
      mixer.setTime(Math.min(clip.duration - 1e-4, (i / samples) * clip.duration));
      scene.updateMatrixWorld(true);
      bones.forEach((b, k) => { b.getWorldPosition(p); tracks[k].push(p.z); heights[k].push(p.y); });
    }
    mixer.uncacheRoot(scene);
    const { rate, contact } = planStrikeClip(suffix, clip.duration, duration, delay);
    let gap = Infinity;
    for (const t of tracks) {
      const max = Math.max(...t), min = Math.min(...t);
      const near = t.flatMap((v, i) => (v >= max - 0.15 * (max - min) ? [(i / samples) * clip.duration] : []));
      gap = Math.min(gap, ...near.map((s) => Math.abs(s - contact) / rate));
    }
    if (suffix === 'Special_Magma_Meteor') {
      // The downward blow must come from above, pass the rival and go on down.
      const at = Math.round((contact / clip.duration) * samples);
      const drop = Math.max(...heights.map((h) => Math.max(...h.slice(0, at)) - Math.min(...h.slice(at))));
      assert.ok(drop > 1, `${kaiju}: el golpe hacia abajo solo baja ${drop.toFixed(2)} m`);
    }
    out.push([suffix, gap]);
  }
  assert.ok(kaiju === 'MechaKong' || animations.some((c) => c.name.endsWith('Special_Launch')), `${kaiju}: falta su disparo`);
  const pose = (suffix, at, bones = ['Head', ...hands]) => {
    const clip = animations.find((c) => c.name.endsWith(suffix));
    const mixer = new THREE.AnimationMixer(scene);
    mixer.clipAction(clip).play();
    mixer.setTime(at * (clip.duration - 1e-4));
    scene.updateMatrixWorld(true);
    return bones.flatMap((name) =>
      scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name)).getWorldPosition(new THREE.Vector3()).toArray());
  };
  assert.ok(animations.some((c) => c.name.endsWith('_Dive_Land')), `${kaiju}: falta el choque de la picada`);
  for (const loop of ['_Dive', 'Idle_Threat', 'Gait_Heavy_Walk', 'Gait_Sprint', 'Grab_Hold', 'Grabbed_Struggle', '_Guard', '_Victory', '_Defeat', '_Dizzy']) {
    assert.ok(distance(pose(loop, 0), pose(loop, 1)) < 0.03, `${kaiju} ${loop}: el ciclo da un salto`);
  }
  // Whoever guards, wins, loses or gets up is not shown just standing there.
  for (const clip of ['_Guard', '_Victory', '_Defeat', '_Get_Up']) {
    const bones = kaiju === 'CyberDrake' ? ['Head', ...wingTips] : undefined;
    assert.ok(distance(pose(clip, 0, bones), pose('Idle_Threat', 0, bones)) > 0.5, `${kaiju} ${clip}: se confunde con la postura de reposo`);
  }
  const grounded = ['_Get_Up', 'Jump_Land', 'Hit_Recoil', 'Hit_Recoil_R', 'Hit_Head_L', 'Hit_Head_R', 'Hit_Low_L', 'Hit_Low_R', 'Roar_Threat', 'Rubble_Throw', 'Dodge_Left', 'Dodge_Right', 'Dodge_Forward', 'Dodge_Backward',
    'Attack_Jab', 'Attack_Claw_Cross', 'Attack_Finisher', 'Attack_Uppercut', 'Attack_Tail_Sweep', 'Attack_Lunge', 'Attack_Heavy_Slam'];
  for (const clip of grounded) {
    assert.ok(distance(pose(clip, 1), pose('Idle_Threat', 0)) < 0.4, `${kaiju} ${clip}: no vuelve a su postura`);
  }
  // The planted foot goes back as fast as the kaiju advances, or it would slide.
  const id = file.split('/')[0];
  const walk = Number(roster.match(new RegExp(`speciesId: '${id}'[\\s\\S]*?walkSpeed: ([\\d.]+)`))[1]);
  for (const [gait, speed] of [['Gait_Heavy_Walk', walk], ['Gait_Sprint', walk * (id === 'pyroclast' ? 1.62 : 1.48)]]) {
    const { duration } = animations.find((c) => c.name.endsWith(gait));
    const path = Array.from({ length: 121 }, (_, i) => pose(gait, i / 120, ['Ankle.L']));
    const floor = Math.min(...path.map((p) => p[1]));
    const planted = path.slice(1).map((p, i) => [Math.max(p[1], path[i][1]) - floor, ((path[i][2] - p[2]) * 120) / duration])
      .filter(([height, back]) => height < 0.03 && back > 0).map(([, back]) => back).sort((a, b) => a - b);
    const back = planted[planted.length >> 1] / speed;
    assert.ok(Math.abs(back - 1) < 0.25, `${kaiju} ${gait}: el pie apoyado retrocede al ${Math.round(back * 100)} % de lo que avanza`);
  }
  stances.push([kaiju, pose('Idle_Threat', 0)]);
  return [kaiju, out];
}));
for (const [a, poseA] of stances) for (const [b, poseB] of stances) {
  assert.ok(a === b || distance(poseA, poseB) > 0.3, `${a} y ${b} tienen la misma postura`);
}
for (const [kaiju, out] of rows) for (const [suffix, gap] of out) {
  worst = Math.max(worst, gap);
  assert.ok(gap <= TOLERANCE, `${kaiju} ${suffix}: el daño y el golpe visible difieren ${gap.toFixed(3)} s`);
}
console.log(`Golpes sincronizados OK: ${rows.length} kaijus, ${rows.flatMap(([, out]) => out).length} golpes, diferencia máxima ${worst.toFixed(3)} s.`);

// What a plunge shows: the blow, the fall and the crash, never over a kaiju that is hit or standing.
const source = read('src/game/animation/pyroclastRuntime.ts').toString().match(/export function diveStage[\s\S]*?\n}\n/)[0];
const { diveStage } = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString('base64')}`);
const falling = { combatState: 'NORMAL', grounded: false, diving: true, attackActive: true, attackProgress: 0.2, attackDuration: 0.34, strikeDelay: 0.1 };
assert.equal(diveStage(falling, false), null, 'primero se ve el golpe');
assert.equal(diveStage({ ...falling, attackProgress: 0.6 }, true), 'fall');
assert.equal(diveStage({ ...falling, attackActive: false, diving: false }, true), null, 'soltar el botón deja la picada');
assert.equal(diveStage({ ...falling, grounded: true, diving: false }, true), 'crash');
assert.equal(diveStage({ ...falling, grounded: true, diving: false }, false), null);
assert.equal(diveStage({ ...falling, combatState: 'HITSTUN', attackProgress: 0.6 }, true), null);

// A blow restarts its reaction, which lasts until the kaiju does something; a strong one sends it flying instead.
const hitSource = read('src/game/animation/pyroclastRuntime.ts').toString().match(/export function hitClip[\s\S]*?\n}\n[\s\S]*?export function hitReaction[\s\S]*?\n}\n/)[0];
const { hitClip, hitReaction } = await import(`data:text/javascript;base64,${Buffer.from(ts.transpileModule(hitSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText).toString('base64')}`);
const struck = { combatState: 'HITSTUN', grounded: false, verticalSpeed: 2, localVelocityZ: 0, walkSpeed: 12, impactZone: 'head', impactSide: 1 };
assert.deepEqual(['head', 'torso', 'lower'].flatMap((impactZone) => [-1, 1].map((impactSide) => hitClip({ impactZone, impactSide }))),
  ['Hit_Head_L', 'Hit_Head_R', 'Hit_Recoil', 'Hit_Recoil_R', 'Hit_Low_L', 'Hit_Low_R']);
assert.equal(hitReaction(struck, true, true, 0.5, false), 'start', 'otro golpe empieza de nuevo');
assert.equal(hitReaction(struck, false, true, 1, false), 'hold');
assert.equal(hitReaction({ ...struck, verticalSpeed: 12 }, true, false, 1, false), null, 'un golpe fuerte lo lanza');
const free = { ...struck, combatState: 'NORMAL', grounded: true };
assert.equal(hitReaction(free, false, true, 0.6, false), 'hold');
assert.equal(hitReaction(free, false, true, 1, false), null);
assert.equal(hitReaction(free, false, true, 0.2, true), null, 'saltar la corta');
assert.equal(hitReaction({ ...free, attackActive: true }, false, true, 0.2, false), null, 'atacar la corta');
assert.equal(hitReaction({ ...free, localVelocityZ: 10 }, false, true, 0.6, false), null, 'andar la corta');
assert.equal(hitReaction({ ...free, localVelocityZ: -10 }, false, true, 0.6, false), 'hold', 'resbalar por el golpe no la corta');
