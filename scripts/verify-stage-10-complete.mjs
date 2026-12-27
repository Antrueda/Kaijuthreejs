import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

const root = resolve(new URL('..', import.meta.url).pathname);
const checks = [
  'verify-balance.mjs',
  'verify-stability.mjs',
  'verify-multiplayer-vfx.mjs',
  'verify-rig-animation.mjs',
  'verify-expressions-10e.mjs',
  'verify-impact-reactions-10f.mjs',
  'verify-impact-contact-10g.mjs',
  'verify-impact-debug-10h.mjs',
  'verify-anatomical-hurtboxes-10i.mjs',
  'verify-anatomical-reactions-10j.mjs',
  'verify-impact-deformation-10k.mjs',
  'verify-secondary-motion-10l.mjs',
  'verify-visual-quality-10m.mjs',
];

const typecheck = spawnSync(process.execPath, ['node_modules/typescript/bin/tsc', '--noEmit'], {
  cwd: root, encoding: 'utf8',
});
if (typecheck.status !== 0) {
  process.stderr.write(typecheck.stdout ?? '');
  process.stderr.write(typecheck.stderr ?? '');
  assert.fail('TypeScript no superó la verificación final.');
}
console.log('TypeScript OK.');

for (const file of checks) {
  const result = spawnSync(process.execPath, [`scripts/${file}`], { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) {
    process.stdout.write(result.stdout ?? '');
    process.stderr.write(result.stderr ?? '');
    assert.fail(`Falló la verificación ${file}.`);
  }
  process.stdout.write(result.stdout ?? `${file}: OK\n`);
}
console.log(`Etapa 10 final QA OK: TypeScript + ${checks.length} suites automáticas.`);
