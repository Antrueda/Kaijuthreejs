import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const profiles = readFileSync(new URL('../src/game/combat/kaijuAbilities.ts', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const ids = ['pyroclast', 'mecha_kong', 'bramble_titan', 'cyber_drake', 'frost_yeti', 'abyss_kraken'];

for (const id of ids) {
  const entry = profiles.match(new RegExp(`${id}:\\s*\\{([\\s\\S]*?)\\n\\s*\\},`));
  assert.ok(entry, `Falta perfil de ${id}`);
  const body = entry[1];
  for (const field of ['specialCooldown', 'projectileSpeed', 'gravityScale', 'damage', 'knockback', 'shieldMult', 'radius', 'lifetime', 'projectileCount']) {
    assert.match(body, new RegExp(`${field}:\\s*[0-9.]`), `${id}: falta ${field}`);
  }
  const number = (field) => Number(body.match(new RegExp(`${field}:\\s*([0-9.]+)`))[1]);
  assert.ok(number('specialCooldown') >= 0.65 && number('specialCooldown') <= 2, `${id}: cooldown fuera de rango`);
  assert.ok(number('damage') > 0 && number('damage') <= 20, `${id}: daño fuera de rango`);
  assert.ok(number('knockback') > 0 && number('knockback') <= 20, `${id}: retroceso fuera de rango`);
}

const special = engine.slice(engine.indexOf('private performSpecialProjectile'), engine.indexOf('private damageStructure'));
assert.match(special, /const tuning = getKaijuAbilityProfile/);
for (const field of ['projectileSpeed', 'verticalSpeed', 'gravityScale', 'damage', 'knockback', 'shieldMult', 'radius', 'lifetime']) {
  assert.ok(special.includes(`tuning.${field}`), `engine.ts no consume tuning.${field}`);
}
assert.match(special, /projectileCount === 2;[\s\S]*\[-0\.11, 0\.11\]/, 'Cyber Drake debe mantener sus dos orbes');

console.log('Balance OK: 6 perfiles completos, rangos válidos y motor conectado a los parámetros.');
