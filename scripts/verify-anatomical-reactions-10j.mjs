import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import ts from 'typescript';

const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const contactSource = readFileSync(new URL('../src/game/combat/impactContact.ts', import.meta.url), 'utf8');
const reactionSource = readFileSync(new URL('../src/game/combat/impactReaction.ts', import.meta.url), 'utf8');

const compiledReaction = ts.transpileModule(reactionSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const reactionModule = await import(`data:text/javascript;base64,${Buffer.from(compiledReaction).toString('base64')}`);
const { resolveImpactReactionCue } = reactionModule;

const compiledContact = ts.transpileModule(contactSource, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText;
const contactModule = await import(`data:text/javascript;base64,${Buffer.from(compiledContact).toString('base64')}`);
const { resolveKaijuContactPoint } = contactModule;
const tentacleContact = resolveKaijuContactPoint(
  { x: 0.18, y: 1.9, z: 1.1 },
  { x: 0, y: 0, z: 0 },
  0,
  'abyss_kraken',
  { x: 1, y: 1, z: 1 },
  [{
    part: 'tentacle', zone: 'torso', side: 1, partIndex: 8,
    center: { x: 0.18, y: 1.9, z: 0.72 },
    radius: { x: 0.15, y: 0.22, z: 0.16 },
    quaternion: { x: 0, y: 0, z: 0, w: 1 },
  }],
);
assert.equal(tentacleContact.part, 'tentacle');
assert.equal(tentacleContact.partIndex, 8, 'la resolución geométrica debe conservar el segmento tentacular');

const cue = resolveImpactReactionCue({
  moveLabel: 'Golpe pesado',
  attackerHeightDelta: 0,
  launchDirectionY: 0.1,
  localSide: -1,
  knockbackSpeed: 18,
  contactZone: 'torso',
  contactPart: 'leftArm',
  contactPartIndex: 0,
});
assert.equal(cue.part, 'leftArm', 'el cue debe conservar la parte anatómica concreta');
assert.equal(cue.partIndex, 0, 'el cue debe conservar el índice estable de la pieza');
assert.equal(cue.side, -1, 'el cue debe conservar el lado del contacto');

const tentacleCue = resolveImpactReactionCue({
  moveLabel: 'Impacto', attackerHeightDelta: 0, launchDirectionY: 0,
  localSide: 1, knockbackSpeed: 20, contactPart: 'tentacle', contactPartIndex: 8,
});
assert.equal(tentacleCue.partIndex, 8, 'el Kraken debe preservar qué segmento tentacular fue golpeado');

const checks = [
  ['cada luchador conserva la parte y el índice anatómico del impacto', /impactPart: ImpactAnatomicalPart;[\s\S]{0,100}impactPartIndex: number/],
  ['el contacto entrega parte e índice al resolvedor de reacciones', /contactPart: contact\?\.part[\s\S]{0,100}contactPartIndex: contact\?\.partIndex/],
  ['el motor almacena el resultado anatómico en el luchador', /target\.impactPart = impactCue\.part;[\s\S]{0,100}target\.impactPartIndex = impactCue\.partIndex/],
  ['el sistema tiene respuestas diferenciadas por parte anatómica', /switch \(f\.impactPart\)[\s\S]{0,1800}case 'leftArm':[\s\S]{0,350}case 'rightArm':[\s\S]{0,350}case 'leftLeg':[\s\S]{0,350}case 'rightLeg'/],
  ['el brazo izquierdo recibe una respuesta local propia', /case 'leftArm':[\s\S]{0,180}f\.rig\.leftArm\.rotation/],
  ['el brazo derecho recibe una respuesta local propia', /case 'rightArm':[\s\S]{0,180}f\.rig\.rightArm\.rotation/],
  ['la cola tiene reacción angular independiente', /case 'tail':[\s\S]{0,220}f\.rig\.tail\.rotation/],
  ['las alas reaccionan por separado', /case 'leftWing':[\s\S]{0,420}firstWingPart = leftWingHit \? 0 : 2/],
  ['los tentáculos localizan cadena y segmento golpeado', /const chainIndex = Math\.floor\(tentacleSlot \/ 3\)[\s\S]{0,180}f\.rig\.tentacleJoints\[chainIndex\]/],
  ['el índice de segmento se propaga desde las hurtboxes del Kraken', /chainIndex \* segmentLengths\.length \+ jointIndex/],
  ['el índice anatómico se conserva en el contacto resuelto', /partIndex: volume\.partIndex/],
  ['la reacción local está limitada al envelope amortiguado', /if \(impactEnvelope > 0\.015\)[\s\S]{0,120}const localPulse = impactEnvelope/],
  ['la reacción local se declara visual y no modifica daño ni impulso', /Etapa 10J:[\s\S]{0,260}visual-only: physics,[\s\S]{0,160}damage, launch velocity and recovery permissions remain untouched/],
];

for (const [label, pattern] of checks) {
  assert.match(engine + '\n' + contactSource, pattern, `Falta: ${label}`);
}

console.log(`Anatomical hit reactions 10J OK: ${checks.length + 6} comprobaciones (6 funcionales + ${checks.length} integración).`);
