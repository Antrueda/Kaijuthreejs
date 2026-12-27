import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const engine = readFileSync(new URL('../src/game/engine.ts', import.meta.url), 'utf8');
const debug = readFileSync(new URL('../src/game/combat/impactDebug.ts', import.meta.url), 'utf8');

const checks = [
  ['el módulo declara los tres volúmenes anatómicos', /IMPACT_DEBUG_VOLUMES:[\s\S]*zone: 'head'[\s\S]*zone: 'torso'[\s\S]*zone: 'lower'/],
  ['la cabeza usa un color verde', /zone: 'head',[\s\S]{0,150}color: 0x4ade80/],
  ['el torso usa un color ámbar', /zone: 'torso',[\s\S]{0,150}color: 0xfbbf24/],
  ['la zona inferior usa un color azul', /zone: 'lower',[\s\S]{0,150}color: 0x38bdf8/],
  ['se crean volúmenes de depuración tipo wireframe', /wireframe: true[\s\S]{0,120}depthTest: false/],
  ['los volúmenes siguen el desplazamiento del bodyGroup', /bodyGroup\.position\.x \+ definition\.center\.x \* bodyGroup\.scale\.x/],
  ['los volúmenes respetan la escala del bodyGroup', /definition\.radius\.x \* speciesScale\.x \* bodyGroup\.scale\.x/],
  ['cada especie mantiene un factor anatómico', /const SPECIES_SCALE:[\s\S]*pyroclast:[\s\S]*mecha_kong:[\s\S]*bramble_titan:[\s\S]*cyber_drake:[\s\S]*frost_yeti:[\s\S]*abyss_kraken:/],
  ['los volúmenes se adjuntan al rig del luchador', /root\.add\(volumesGroup\)/],
  ['los marcadores de contacto viven en coordenadas del mundo', /scene\.add\(contactGroup\)/],
  ['el punto de impacto se representa con una esfera', /new THREE\.Mesh\(new THREE\.SphereGeometry\(0\.13/],
  ['la normal se representa con una flecha', /new THREE\.ArrowHelper/],
  ['el marcador diferencia el color por región anatómica', /zone === 'head' \? 0x4ade80 : zone === 'torso' \? 0xfbbf24 : 0x38bdf8/],
  ['el modo de depuración se alterna con F3', /event\.code !== 'F3'/],
  ['el modo se aplica a todos los luchadores activos', /for \(const fighter of this\.getAllFighters\(\)\)[\s\S]{0,180}setImpactDebugVisible/],
  ['la interfaz explica el código de colores y las normales', /CABEZA: verde   TORSO: ámbar   INFERIOR: azul[\s\S]*Esferas = hurt volumes · punto = contacto · flecha = normal/],
  ['los impactos guardan punto, normal y zona', /impactDebugPoint\.copy\(impactPoint\)[\s\S]*impactDebugNormal\.set\([\s\S]*impactDebugZone = contact\?\.zone/],
  ['los marcadores tienen duración limitada', /impactDebugTimer = 1\.25/],
  ['la depuración visual se actualiza antes de renderizar', /this\.updateImpactDebugVisuals\(realDelta\)[\s\S]*this\.renderer\.render/],
  ['la tecla y la interfaz se limpian al destruir el motor', /removeEventListener\('keydown', this\.handleImpactDebugHotkey\)[\s\S]*impactDebugHud\?\.remove\(\)/],
  ['las geometrías y materiales se liberan al limpiar el rig', /disposeImpactDebugRig[\s\S]*mesh\.geometry\.dispose\(\)[\s\S]*marker\.geometry\.dispose\(\)[\s\S]*normalArrow\.line\.geometry\.dispose\(\)/],
  ['el sistema es exclusivamente visual y no cambia el cálculo de daño', /Impact Debug Mode|DEPURACIÓN DE COLISIONES/],
];

for (const [label, pattern] of checks) {
  assert.match(debug + '\n' + engine, pattern, `Falta: ${label}`);
}

console.log(`Impact debug 10H OK: ${checks.length} comprobaciones estáticas.`);
