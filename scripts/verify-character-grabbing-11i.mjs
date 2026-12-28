import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const module = fs.readFileSync('src/game/combat/characterGrabbing.ts', 'utf8');
const engine = fs.readFileSync('src/game/engine.ts', 'utf8');
const checks = [
  ['species-specific acquisition profiles exist for all six Kaijus', ['pyroclast','mecha_kong','bramble_titan','cyber_drake','frost_yeti','abyss_kraken'].every((id) => module.includes(`${id}:`))],
  ['acquisition rejects eliminated, invulnerable, already-grabbed and occupied targets', module.includes('candidate.eliminated || candidate.invulnerable || candidate.alreadyGrabbed || candidate.holdingAnother')],
  ['dodging, grabbed, launched and ledge-hanging states are excluded', ['DODGING','GRABBED','LAUNCHED','HANGING_ON_LEDGE'].every((state) => module.includes(`'${state}'`))],
  ['horizontal reach and vertical separation are both bounded', module.includes('horizontalDistance > Math.max(profile.reach, magneticReach)') && module.includes('Math.abs(dy) > profile.maxVerticalDelta')],
  ['grab acquisition requires the attacker to face the candidate', module.includes('facingDot < profile.minFacingDot') && module.includes('Math.sin(attackerYaw)') && module.includes('Math.cos(attackerYaw)')],
  ['candidate selection still applies game-mode hostility/team rules', engine.includes('private findCharacterGrabTarget') && engine.includes('if (!this.isHostile(f, candidate)) continue;')],
  ['startGrab no longer falls back to an arbitrary nearest enemy', engine.includes('const other = this.findCharacterGrabTarget(f);') && !engine.slice(engine.indexOf('private startGrab'), engine.indexOf('private releaseGrabThrow')).includes('findNearestEnemy(f)')],
  ['acquisition records the live anatomical contact part and surface frame', engine.includes('this.resolveFighterContact(grabAnchor, other)') && engine.includes('f.grabTargetPart = gripContact.part') && engine.includes('f.grabContactPoint.set') && engine.includes('f.grabContactNormal.set')],
  ['victim facing is resolved from the attacker direction', engine.includes('const victimFacingYaw = f.yaw + Math.PI')],
  ['anatomical contact is persisted in victim bodyGroup-local space', engine.includes('grabTargetContactLocal') && engine.includes('other.rig.bodyGroup.updateWorldMatrix(true, false)') && engine.includes('other.rig.bodyGroup.worldToLocal(f.grabTargetContactLocal)')],
  ['anatomical grab contact metadata is cleared on release and interruption', engine.includes('private clearGrabContact') && engine.includes('this.clearGrabContact(f)') && engine.includes('this.clearGrabContact(grabOwner)')],
  ['only Mecha-Kong pulls, and only overloaded rivals', engine.includes("candidate.activeStatus === 'shock' ? magneticReach : 0") && (fs.readFileSync('src/game/combat/kaijuMoves.ts', 'utf8').match(/magneticReach: [1-9]/g) ?? []).length === 1],
  ['Jolt remains optional with classic grab fallback', engine.includes('const joltGrabStarted = false;') && engine.includes('if (!joltGrabStarted) other.vel.set(0, 0, 0)')],
];
const failed = checks.filter(([, pass]) => !pass);
console.log(`Character grabbing 11I.1: ${checks.length - failed.length}/${checks.length} comprobaciones superadas.`);
for (const [label, pass] of checks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
if (failed.length) process.exit(1);

// Run real geometric checks against the TypeScript module without importing the
// browser-only Three.js runtime; Vector3 is used structurally by this pure logic.
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'kaiju-grab-11i-'));
try {
  const compiled = ts.transpileModule(module, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 },
  }).outputText;
  const compiledPath = path.join(temporaryDirectory, 'characterGrabbing.mjs');
  fs.writeFileSync(compiledPath, compiled, 'utf8');
  const logic = await import(pathToFileURL(compiledPath).href);
  const vector = (x, y, z) => ({ x, y, z });
  const target = {
    id: 'target', position: vector(0, 0, 2.4), combatState: 'NORMAL',
    eliminated: false, invulnerable: false, alreadyGrabbed: false, holdingAnother: false,
  };
  const runtimeChecks = [
    ['front target is acquirable', Boolean(logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'pyroclast', target))],
    ['target behind the attacker is rejected', logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'pyroclast', { ...target, position: vector(0, 0, -2) }) === null],
    ['target outside species reach is rejected', logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'pyroclast', { ...target, position: vector(0, 0, 3.6) }) === null],
    ['dodging target is rejected', logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'pyroclast', { ...target, combatState: 'DODGING' }) === null],
    ['large vertical separation is rejected', logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'pyroclast', { ...target, position: vector(0, 3, 2) }) === null],
    ['species reach profile is respected', Boolean(logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'frost_yeti', { ...target, position: vector(0, 0, 3.7) }))],
    ['magnetic grab catches a far, launched target', Boolean(logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'mecha_kong', { ...target, position: vector(0, 1, 12), combatState: 'LAUNCHED' }, 14))],
    ['magnetic grab respects its own limit and dodges', logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'mecha_kong', { ...target, position: vector(0, 0, 14.5) }, 14) === null && logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'mecha_kong', { ...target, combatState: 'DODGING' }, 14) === null],
    ['launched target without magnetism is rejected', logic.evaluateCharacterGrabCandidate(vector(0, 0, 0), 0, 'mecha_kong', { ...target, combatState: 'LAUNCHED' }) === null],
  ];
  const runtimeFailed = runtimeChecks.filter(([, pass]) => !pass);
  console.log(`Character grabbing 11I.1 runtime geometry: ${runtimeChecks.length - runtimeFailed.length}/${runtimeChecks.length} comprobaciones funcionales superadas.`);
  for (const [label, pass] of runtimeChecks) console.log(`${pass ? 'PASS' : 'FAIL'} ${label}`);
  if (runtimeFailed.length) process.exitCode = 1;
} finally {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
}
