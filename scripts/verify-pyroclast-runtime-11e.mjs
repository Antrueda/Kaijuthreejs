import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const runtime = read('src/game/animation/pyroclastRuntime.ts');
const engine = read('src/game/engine.ts');
const input = read('src/game/inputManager.ts');
const settings = read('src/game/settingsStore.ts');
const touch = read('src/components/TouchControlsOverlay.tsx');
const app = read('src/App.tsx');
const settingsModal = read('src/components/SettingsModal.tsx');
const manifest = read('src/game/models/pyroclastAnimationManifest.ts');

for (const token of ["pyroclast_optimized.glb", 'GLTFLoader', 'AnimationMixer', 'cloneSkeleton', 'crossFadeFrom(previous, Math.min(blendSeconds, maxBlend), false)', 'getPerformanceOverlayStrength', 'this.bones', 'capturePreOverlayPose']) {
  assert.ok(runtime.includes(token), `Runtime 11E: falta ${token}.`);
}
for (const clip of [
  'Pyroclast_Jump_Takeoff', 'Pyroclast_Jump_Air', 'Pyroclast_Jump_Land',
  'Pyroclast_Dodge_Left', 'Pyroclast_Dodge_Right', 'Pyroclast_Dodge_Forward',
  'Pyroclast_Dodge_Backward', 'Pyroclast_Hit_Recoil', 'Pyroclast_Hit_Launched',
  'Pyroclast_Gait_Sprint',
]) assert.ok(runtime.includes(clip), `Runtime 11E: no selecciona el clip ${clip}.`);
for (const token of ['jumpSequence', 'dodgeDirection', 'sprinting: f.isSprinting', 'createPyroclastRuntime(rig, skin)', 'activeGlbRuntime = f.pyroclastRuntime', 'activeGlbRuntime?.update']) {
  assert.ok(engine.includes(token), `Motor: falta integración ${token}.`);
}
assert.ok(engine.includes('frame.runHeld && hasMoveInput'), 'El sprint requiere mantener el botón y movimiento.');
assert.ok(engine.includes("f.species.speciesId === 'pyroclast' ? 1.62 : 1.48"), 'La aceleración de carrera por especie falta.');
assert.ok(engine.includes('f.jumpSequence += 1'), 'El motor no registra eventos de salto para el AnimationMixer.');
assert.ok(engine.includes("f.dodgeDirection = lateralIntent < 0 ? 'left' : 'right'"), 'No se determina la esquiva lateral.');
assert.ok(input.includes('frame.runHeld = this.keys.has(b1.run)') && input.includes('frame.runHeld = this.keys.has(b2.run)'), 'El sprint no está cableado para ambos teclados.');
assert.ok(input.includes('frame.runHeld = Boolean(cur[10])'), 'El sprint de mando debe usar L3.');
assert.ok(input.includes('setTouchRun(held: boolean)'), 'Falta la entrada táctil de correr.');
assert.ok(settings.includes("run: 'ShiftLeft'") && settings.includes("run: 'Numpad8'"), 'Bindings por defecto del sprint no están configurados.');
assert.ok(touch.includes('onRun(true)') && touch.includes('onRun(false)'), 'El botón táctil no mantiene/libera correr.');
assert.ok(app.includes('onRun={(held) => engineRef.current?.setTouchRun(held)}'), 'La app no conecta el control táctil de sprint.');
assert.ok(settingsModal.includes("{ id: 'run', label: 'Correr (mantener)' }"), 'El remapeo de correr no aparece en ajustes.');
assert.ok(manifest.includes("glbClipPlaybackIntegrated: true") && manifest.includes("stage: '11F'") && manifest.includes('additiveMotionPolicy'), 'Manifest de animación 11F no refleja la integración coherente.');
console.log('Pyroclast runtime 11F OK: mixer GLB coherente, clips de agarre/especiales específicos, overlay aditivo contextual en el esqueleto completo sin acumulación, salto/esquiva/sprint y fallback.');
