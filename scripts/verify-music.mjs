// Every arena has both stems with the length the game loops, and the music starts, layers, pauses and resumes.
import assert from 'node:assert/strict';
import { readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

const source = readFileSync(new URL('../src/game/audio.ts', import.meta.url), 'utf8')
  .replace(/^import .*settingsStore.*$/m, 'const DEFAULT_AUDIO_SETTINGS = { master: 1, music: 1, combat: 1, events: 1, ui: 1 };')
  .concat('\nexport { MUSIC_LOOP, MUSIC_PAD };');
const built = new URL(`./.music-${process.pid}.mjs`, import.meta.url);
writeFileSync(built, ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText);
try {
  const { SoundEngine, MUSIC_LOOP, MUSIC_PAD } = await import(built.href);
  for (const [arena, loop] of Object.entries(MUSIC_LOOP)) {
    assert(loop > 60, `${arena}: the loop is too short, it gets repetitive`);
    for (const stem of ['base', 'fury']) {
      const seconds = statSync(new URL(`../public/assets/music/${arena}-${stem}.mp3`, import.meta.url)).size * 8 / 112_000;
      assert(Math.abs(seconds - loop - 2 * MUSIC_PAD) < 0.15, `${arena}-${stem}: lasts ${seconds.toFixed(2)} s, the loop needs ${(loop + 2 * MUSIC_PAD).toFixed(2)}`);
    }
  }

  const param = () => ({ value: 1, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} });
  const started = [];
  const ctx = {
    state: 'running', currentTime: 0, destination: {},
    createGain: () => ({ gain: param(), connect: (to) => to }),
    createBufferSource: () => {
      const node = { connect() {}, start(at, offset) { node.at = at; node.offset = offset; }, stop() { node.stopped = true; } };
      started.push(node);
      return node;
    },
    decodeAudioData: async () => ({}),
  };
  let online = false;
  const asked = [];
  globalThis.fetch = async (url) => { asked.push(url); return { ok: online, status: 404, arrayBuffer: async () => new ArrayBuffer(0) }; };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const warn = console.warn;
  console.warn = () => {};

  const sound = new SoundEngine();
  sound.setMusicState('city', true, false);
  sound.ctx = ctx;
  for (let i = 0; i < 3; i++) { sound.setMusicState('city', true, false); await settle(); }
  assert(asked.length === 2 && started.length === 0, 'a missing file must stay silent and not be asked for on every frame');
  console.warn = warn;
  online = true;
  sound.setMusicState('city', false, false);
  sound.setMusicState('city', true, false);
  await settle();
  sound.setMusicState('city', true, false);
  assert(started.length === 2 && started[0].at === started[1].at, 'both stems must start together');
  const { bus, fury } = sound.musicVoice;
  assert(bus.gain.value > 0 && fury.gain.value === 0, 'the fury layer starts silent');
  sound.setMusicState('city', true, true);
  assert(fury.gain.value === 1 && started.length === 2, 'fury only raises its layer');
  sound.muted = true;
  sound.setMusicState('city', true, true);
  assert(bus.gain.value === 0, 'mute silences the music');
  sound.muted = false;

  ctx.currentTime = MUSIC_LOOP.city + 10.02;
  sound.setMusicState('city', false, false);
  assert(started[0].stopped && started[1].stopped, 'a pause stops both stems');
  sound.setMusicState('city', true, false);
  assert(Math.abs(started[2].offset - MUSIC_PAD - 10) < 0.01, 'it resumes where it was');
  sound.setMusicState('beach', true, false);
  await settle();
  sound.setMusicState('beach', true, false);
  assert(started[3].stopped && started.length === 6 && started[4].offset === MUSIC_PAD, 'a new arena starts its own theme from the top');
  console.log('OK music: six arenas, loop lengths, layers, pause and arena change');
} finally {
  rmSync(built);
}
