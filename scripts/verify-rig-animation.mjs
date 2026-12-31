import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const models = readFileSync(new URL('../src/game/kaijuModels.ts', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../src/game/models/pyroclastProduction.ts', import.meta.url), 'utf8');
const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const checks = [
  ['cada rig expone un pivote de cabeza', /headGroup: THREE\.Group/],
  ['cada rig registra movimiento secundario', /secondaryMotion: SecondaryRigMotion\[\]/],
  ['cinco rigs mantienen la mandíbula procedural compartida', /jawGroup = createArticulatedJaw/g, 5],
  ['Pyroclast usa una mandíbula independiente dentro del modelo de producción', /jawGroup = productionModel\.jawGroup/],
  ['el Kraken usa articulaciones jerárquicas de tentáculos', /const joints: THREE\.Group\[\] = \[root\]/],
  ['los tentáculos se construyen por segmentos cilíndricos', /new THREE\.CylinderGeometry\(0\.075 - index \* 0\.012/],
  ['los tentáculos incluyen ventosas visibles', /suckerGeo = new THREE\.SphereGeometry/],
  ['el Yeti añade mechones a los brazos', /addFurTufts\(leftArm, furHighlightMat[\s\S]{0,180}addFurTufts\(rightArm, furShadowMat/],
  ['el Yeti añade mechones a las piernas', /addFurTufts\(leftLeg, furShadowMat[\s\S]{0,180}addFurTufts\(rightLeg, furHighlightMat/],
  ['Bramble Titan incorpora enredaderas', /addVineWrap\(leftArm, mossMat[\s\S]{0,120}addVineWrap\(rightArm, mossMat/],
  ['Mecha-Kong incorpora dedos separados', /fingerGeo = new THREE\.BoxGeometry/],
  ['Cyber-Drake recibe placas de escamas', /addScalePlates\(bodyGroup, titaniumMat/],
  ['Pyroclast recibe escamas anatómicas en las piernas', /addFrontArmorScales\(leg, plate, disposables/],
  ['los impactos animan el pivote de cabeza', /headGroup\.rotation\.x = THREE\.MathUtils\.lerp/],
  ['las mandíbulas responden al estado de combate', /jawGroup\.rotation\.x = THREE\.MathUtils\.lerp/],
  ['el luchador abre los brazos al recibir impacto', /f\.combatState === CombatState\.HITSTUN \|\| f\.combatState === CombatState\.LAUNCHED/],
  ['los ataques tienen anticipación y pulso de contacto', /const anticipation = 1 - THREE\.MathUtils\.smoothstep[\s\S]{0,520}const impactPulse = Math\.max\(contactPulse/],
  ['el atacante recibe un pulso en el frame real de contacto', /triggerAttackContact\(attacker, THREE\.MathUtils\.clamp\(kbSpeed \/ 21\.0/],
  ['el pulso de contacto influye en el movimiento del cuerpo', /contactPulse = THREE\.MathUtils\.clamp\(f\.contactAccentTimer \/ 0\.14/],
  ['el pulso sincroniza también apertura mandibular y brazo', /contactJawAccent[\s\S]{0,360}if \(f\.combatState === CombatState\.HITSTUN/],
  ['el cuerpo avanza durante el golpe y vuelve en recuperación', /bodyGroup\.position\.z = -0\.075 \* anticipation \+ 0\.13 \* contactPulse/],
  ['las piezas secundarias reciben movimiento procedural', /for \(const part of f\.rig\.secondaryMotion\)/],
  ['los seis Kaijus disponen de perfiles de animación individuales', /const SPECIES_ANIMATION_PROFILES: Record<KaijuSpecies\['speciesId'\], SpeciesAnimationProfile>/],
  ['los seis perfiles están definidos', /pyroclast:[\s\S]*?mecha_kong:[\s\S]*?bramble_titan:[\s\S]*?cyber_drake:[\s\S]*?frost_yeti:[\s\S]*?abyss_kraken:/],
  ['la cadencia de locomoción respeta la especie', /f\.walkPhase \+= dt \* horizSpeed \* 1\.15 \* animationProfile\.gaitRate/],
  ['la amplitud de paso y el rebote corporal son específicos', /Math\.abs\(gaitWave\) \* animationProfile\.stepBounce/],
  ['Mecha-Kong conserva una postura de nudillos', /f\.species\.speciesId === 'mecha_kong'/],
  ['Cyber-Drake adapta el batido de alas a suelo y vuelo', /const wingAmplitude = f\.isOnFloor \? animationProfile\.wingGround : animationProfile\.wingAir/],
  ['los apéndices usan perfiles de movimiento secundarios con modulación por especie', /sampleSecondaryMotion\([\s\S]{0,430}gaitWeight: gaitWeight \* animationProfile\.appendageMotion[\s\S]{0,180}qualityScale: this\.online \? 1 : this\.secondaryMotionQualityScale/],
  ['el contacto escala su fuerza según el perfil de especie', /contactPulse \* heavyFactor \* animationProfile\.contactDrive/],
  ['la postura neutra conserva la inclinación propia de cada especie', /const speciesLean = animationProfile\.forwardLean[\s\S]{0,300}speciesLean \+ f\.recoilX/],
  ['la anticipación y recuperación del ataque usan impulso de especie', /anticipation \* heavyFactor \* animationProfile\.attackDrive/],
];

for (const [label, pattern, expectedCount] of checks) {
  if (expectedCount !== undefined) {
    const matches = (models + '\n' + engine).match(pattern) ?? [];
    assert.equal(matches.length, expectedCount, `Cantidad incorrecta: ${label}`);
  } else {
    assert.match(models + '\n' + engine, pattern, `Falta: ${label}`);
  }
}
console.log(`Rigs y animación OK: ${checks.length} comprobaciones estáticas.`);
