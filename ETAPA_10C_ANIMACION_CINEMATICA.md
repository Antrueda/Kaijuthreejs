# Etapa 10C — Animación cinematográfica y articulación facial

## Objetivo

Dar mayor lectura y peso a los ataques de los seis Kaijus mediante articulación facial, tentáculos segmentados y una curva de animación con anticipación, acento de contacto y recuperación.

## Cambios implementados

### Mandíbulas articuladas

- Los seis rigs exponen un `jawGroup` independiente.
- Cada mandíbula utiliza geometría y material coherentes con su criatura: magma/placa, metal, corteza, pelaje/hueso, quitina bioluminiscente o titanio/plasma.
- La mandíbula abre durante rugidos/taunts, ataques pesados y reacciones de hitstun o lanzamiento, y vuelve gradualmente a reposo.

### Abyss Kraken

- Los cuatro tentáculos frontales ya no son un único tubo rígido.
- Cada tentáculo se construye con tres segmentos anidados y ventosas distribuidas a lo largo de los segmentos.
- Cada articulación recibe una oscilación procedural con fase y frecuencia diferenciadas.

### Ritmo de combate

- Los ataques no especiales añaden una fase breve de anticipación y una pulsación de contacto.
- El torso retrocede ligeramente durante la carga y avanza en el acento del golpe.
- Un pulso corto se dispara desde el evento real de impacto en `applyKaijuHit`, también cuando un golpe físico es bloqueado por un escudo.
- El pulso sincroniza avance del torso, acento del brazo y esfuerzo de mandíbula; se excluyen los impactos de proyectiles para no sacudir al tirador a distancia.
- El movimiento vuelve progresivamente a reposo al terminar la animación.
- Se conserva la reacción existente de cabeza, brazos y squash/stretch durante hitstun y lanzamiento.

## Verificación

Ejecutado correctamente:

- `npm run lint`
- `npm run verify:balance`
- `npm run verify:stability`
- `npm run verify:multiplayer-vfx`
- `npm run verify:rig-animation` (21 comprobaciones estáticas)

La compilación de Vite no pudo completarse en este entorno: falta el paquete opcional `@rollup/rollup-linux-x64-gnu` requerido por Rollup. No se ha validado la ejecución visual ni el ritmo de contacto dentro de una partida real.

## Limitaciones y siguiente paso

Esta etapa amplía los rigs y las animaciones procedurales de Three.js, pero no sustituye todavía los modelos por mallas esculpidas y esqueletos authorados en Blender. El siguiente ciclo debe revisar visualmente los tiempos de impacto y, posteriormente, incorporar animaciones GLB por criatura con clips de locomoción, ataque, rugido, daño, caída y recuperación.
