import fs from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const loadTypeScriptModule = async (relativePath) => {
  const source = fs.readFileSync(relativePath, 'utf8');
  const { outputText, diagnostics = [] } = ts.transpileModule(source, {
    fileName: relativePath,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
    },
  });
  const errors = diagnostics.filter((item) => item.category === ts.DiagnosticCategory.Error);
  assert.equal(errors.length, 0, `${relativePath} no transpila limpiamente`);
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
};

const grapple = await loadTypeScriptModule('src/game/combat/grapple.ts');
const ragdoll = await loadTypeScriptModule('src/game/physics/activeRagdoll.ts');
const equalWeight = {
  victimWeight: 150,
  attackerWeight: 150,
  victimSpeciesId: 'pyroclast',
  attackerSpeciesId: 'mecha_kong',
};

assert.ok(Math.abs(grapple.getGrappleEscapeGain({ ...equalWeight, action: 'heavy' }) - 15.6) < 1e-8);
assert.ok(
  grapple.getGrappleEscapeGain({ ...equalWeight, victimWeight: 220, action: 'heavy' }) >
  grapple.getGrappleEscapeGain({ ...equalWeight, action: 'heavy' }),
  'A heavier victim should have greater escape leverage.',
);
const unbracedDrain = grapple.getGrappleGripDrain({
  escapeProgress: 60, attackerSpeciesId: 'pyroclast', victimSpeciesId: 'frost_yeti',
  attackerWeight: 130, victimWeight: 180, bracing: false,
});
const bracedDrain = grapple.getGrappleGripDrain({
  escapeProgress: 60, attackerSpeciesId: 'pyroclast', victimSpeciesId: 'frost_yeti',
  attackerWeight: 130, victimWeight: 180, bracing: true,
});
assert.ok(bracedDrain < unbracedDrain, 'Bracing should preserve grip strength.');
assert.ok(grapple.getGrappleEscapeThreshold('frost_yeti') > grapple.getGrappleEscapeThreshold('cyber_drake'));

const balanced = ragdoll.createActiveRagdollState();
ragdoll.applyActiveRagdollImpulse(balanced, {
  directionX: 0.5, directionY: 0, directionZ: 1,
  knockbackSpeed: 17, damage: 9, weight: 140, speciesId: 'pyroclast',
});
assert.ok(balanced.balance < 100 && balanced.mode === 'off_balance');
let pose;
for (let index = 0; index < 240; index += 1) {
  pose = ragdoll.stepActiveRagdoll(balanced, {
    dt: 1 / 60, grounded: true, horizontalSpeed: 0, weight: 140, speciesId: 'pyroclast',
  });
}
assert.equal(pose.mode, 'balanced', 'A moderate reaction should recover balance over time.');

const knockdown = ragdoll.createActiveRagdollState();
ragdoll.applyActiveRagdollImpulse(knockdown, {
  directionX: 1, directionY: 0.1, directionZ: 0,
  knockbackSpeed: 28, damage: 20, weight: 140, speciesId: 'mecha_kong', forceKnockdown: true,
});
pose = ragdoll.stepActiveRagdoll(knockdown, {
  dt: 1 / 60, grounded: false, horizontalSpeed: 8, weight: 140, speciesId: 'mecha_kong',
});
assert.equal(pose.mode, 'falling', 'An airborne knockdown must wait for ground contact.');
pose = ragdoll.stepActiveRagdoll(knockdown, {
  dt: 1 / 60, grounded: true, horizontalSpeed: 0, weight: 140, speciesId: 'mecha_kong',
});
assert.equal(pose.mode, 'downed');
assert.equal(pose.enteredDowned, true);
assert.ok(ragdoll.requestActiveRagdollRecovery(knockdown));
pose = ragdoll.stepActiveRagdoll(knockdown, {
  dt: 1 / 60, grounded: true, horizontalSpeed: 0, weight: 140, speciesId: 'mecha_kong',
});
assert.equal(pose.mode, 'recovering');
let exitedDowned = false;
for (let index = 0; index < 60; index += 1) {
  pose = ragdoll.stepActiveRagdoll(knockdown, {
    dt: 1 / 60, grounded: true, horizontalSpeed: 0, weight: 140, speciesId: 'mecha_kong',
  });
  exitedDowned ||= pose.exitedDowned;
}
assert.equal(pose.mode, 'balanced');
assert.ok(exitedDowned, 'Manual recovery should report the transition out of downed.');

const timedRecovery = ragdoll.createActiveRagdollState();
ragdoll.applyActiveRagdollImpulse(timedRecovery, {
  directionX: 0, directionY: 0, directionZ: -1,
  knockbackSpeed: 25, damage: 18, weight: 170, speciesId: 'frost_yeti', forceKnockdown: true,
});
for (let index = 0; index < 180; index += 1) {
  pose = ragdoll.stepActiveRagdoll(timedRecovery, {
    dt: 1 / 60, grounded: true, horizontalSpeed: 0, weight: 170, speciesId: 'frost_yeti',
  });
}
assert.equal(pose.mode, 'balanced', 'Timed recovery should return the fighter to balance.');

console.log('Runtime 11I/11J: grapple weight/leverage/brace PASS; balance recovery PASS; airborne fall + manual get-up PASS; timed get-up PASS.');
