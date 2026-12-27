# Etapa 11I.2 — Contacto anatómico, sujeción visual y articulación de Pyroclast

## Objetivo

Convertir la adquisición de 11I.1 en una sujeción que parezca tener contacto físico. La superficie corporal elegida debe permanecer en la palma y el esqueleto skinned visible de Pyroclast debe transmitir carga, flexión, resistencia e impacto. Esta entrega no activa todavía un Active Ragdoll completo.

## Contacto anatómico persistente

- La parte elegida por `resolveFighterContact` continúa guardándose (`head`, `torso`, `pelvis`, extremidades, alas, cola o tentáculos).
- Al iniciar el agarre, el punto de contacto mundial se convierte al espacio local de la raíz del rival (`grabTargetContactLocal`).
- El rival se coloca inicialmente para alinear esa superficie con el ancla mundial de la palma.
- En el agarre clásico, cada frame vuelve a resolver la pose animada de `Hand.R`/garra y calcula la raíz del rival a partir del mismo punto local. Ya no se usa un desplazamiento raíz-a-raíz fijo de 2.05 unidades.
- Jolt permanece opcional y recibe el mismo punto de anclaje de mano; cuando su solver no puede mantener la unión, se conserva el seguimiento clásico.
- El punto local y la parte anatómica se limpian al lanzar o interrumpir el agarre.

## Articulación de Pyroclast

La capa aditiva visible de `pyroclastPerformance.ts` añade respuesta a los huesos del GLB 11F sin modificar los datos físicos ni las hurtboxes:

- Agarre: transferencia de peso por pelvis/cadera, flexión desigual de rodillas y tobillos, contrarrotación de columna/pecho, hombros en alcance, codos flexionados, muñecas y tres cadenas de dedos cerrándose.
- Víctima agarrada: forcejeo alternado de columna, pecho, brazos, antebrazos, cadera, rodillas, tobillos, manos, dedos, cabeza y cola.
- Impacto: se pasa al runtime la intensidad, zona (`head`, `torso`, `lower`) y lado del impacto. La reacción alcanza los huesos visibles de cuello/cabeza, torso, brazos o tren inferior; ya no depende únicamente del `bodyGroup` procedural oculto.
- Locomoción: se amplía suavemente el desfase de muñeca/dedos y la articulación del antebrazo para reducir el movimiento de bloque rígido.
- Se conservan el mixer GLB, la restauración de pose pre-overlay y la amortiguación del peso aditivo para evitar acumulación y saltos entre estados.

## Validación ejecutada

- `node scripts/verify-character-grabbing-11i.mjs`: 12/12 comprobaciones estáticas y 6/6 geométricas de adquisición.
- `node scripts/verify-character-grip-11i2.mjs`: 10/10 comprobaciones estáticas; el solve de contacto local reconstruye la posición de la palma con error inferior a `1e-9` unidades.
- `node scripts/verify-object-grabbing-11h.mjs`: 9/9.
- `node scripts/verify-jolt-prototype-11g.mjs`: 39/39.
- `node scripts/verify-pyroclast-animation-polish-11g.mjs`: 19/19.
- `node scripts/verify-pyroclast-animation-coherence-11f.mjs`: 31 clips, 622 canales y 40 articulaciones.
- Transpilación de sintaxis con TypeScript global: `engine.ts`, `pyroclastRuntime.ts` y `pyroclastPerformance.ts` sin diagnósticos de sintaxis. Esto no sustituye el chequeo completo de tipos.

## Límites pendientes

- No se ha realizado una validación visual en navegador de esta revisión; el usuario debe comprobar el nuevo punto de contacto con Pyroclast y Mecha-Kong.
- La malla modular de Pyroclast sigue usando pesos rígidos en varias piezas. Esta entrega mejora la articulación esquelética y sus reacciones, pero no sustituye el weight painting final ni la deformación muscular continua que se debe refinar en Blender.
- La compilación completa TypeScript/Vite debe ejecutarse con las dependencias instaladas. Las suites de esta subetapa son estáticas/geométricas y no se deben presentar como prueba de render o de gameplay.
- No se implementa todavía el agarre a dos manos dirigido por IK completo, forcejeo con resistencia jugable, escapes, levantamientos ni Active Ragdoll. Siguen siendo etapas posteriores de 11I y 11J.

## Comandos

```bash
npm run verify:stage-11i2
npm run verify:physics-11g-hotfix
npm run verify:animation-polish-11g
npm run verify:animation-coherence-11f
```
