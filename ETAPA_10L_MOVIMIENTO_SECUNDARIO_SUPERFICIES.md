# Etapa 10L — Movimiento secundario de superficies

## Objetivo

Dar respuesta secundaria a materiales y apéndices reconocibles sin ejecutar una simulación de pelo o tela por partícula.

## Implementación

- `src/game/combat/secondaryMotion.ts` calcula movimiento determinista y acotado para `fur`, `scale`, `vine`, `tentacle`, `crystal` y apéndices genéricos.
- Frost Yeti usa pivotes seleccionados para un subconjunto de mechones del torso, hombros, brazos y piernas. Las amplitudes son pequeñas y reaccionan a marcha, ataque e impacto.
- Pyroclast y Cyber-Drake usan pivotes de movimiento para una selección de escamas/placas.
- Bramble Titan aplica un balanceo sutil a las envolturas de enredaderas en ambos brazos.
- Abyss Kraken conserva su articulación tentacular jerárquica y añade el tipo de movimiento `tentacle`.
- El motor modula los pivotes con el perfil de especie y con el nivel de calidad adaptativa.

## Límites

No es simulación de fibras, cloth ni deformación por vértices. Es movimiento procedural de grupos preconstruidos y una selección limitada de detalles para controlar el coste en FFA/2v2.

## Verificación

`npm run verify:secondary-motion-10l` comprueba seis tipos, límites de amplitud, respuesta al impacto, modulación por calidad e integración en los modelos y motor.
