# Etapa 10J — Reacciones anatómicas por parte

## Objetivo

Hacer que el personaje reaccione en la parte concreta que fue alcanzada, en lugar de aplicar únicamente una respuesta general de cabeza, torso o zona inferior.

## Implementación

- `KaijuWorldHurtVolume` y `KaijuContactPoint` conservan un `partIndex` opcional. En Abyss Kraken identifica de forma estable la cadena y el segmento tentacular (`chainIndex * 3 + segmentIndex`).
- `resolveImpactReactionCue` conserva la parte anatómica, el índice y el lado del contacto. Cuando una llamada antigua no entrega la parte, mantiene un fallback compatible a cabeza, pelvis o torso según la zona general.
- Cada luchador almacena `impactPart` e `impactPartIndex` junto a la zona y lateralidad del impacto.
- `updateFighterAnimation` aplica una reacción visual amortiguada al pivote que recibió el golpe:
  - `leftArm` / `rightArm`: retracción y desviación lateral de ese brazo.
  - `leftLeg` / `rightLeg`: flexión y desviación de la pierna golpeada.
  - `tail`: oscilación angular adicional de la cola.
  - `leftWing` / `rightWing`: reacción sobre las piezas correspondientes del ala.
  - `tentacle`: reacción sobre la cadena y articulación concretas de Abyss Kraken.
  - `head`, `torso` y `pelvis`: acentos locales compatibles con las reacciones regionales de la etapa 10F.
- Las respuestas se superponen al movimiento procedural existente mediante el envelope amortiguado del impacto; no se crean geometrías ni materiales por frame.
- Las reacciones son solo visuales. No alteran daño, knockback, velocidad de lanzamiento, invulnerabilidad, estados de control ni recuperación física del motor.

## Verificación

Ejecutar:

```bash
npm run lint
npm run verify:balance
npm run verify:stability
npm run verify:multiplayer-vfx
npm run verify:rig-animation
npm run verify:expressions-10e
npm run verify:impact-reactions-10f
npm run verify:impact-contact-10g
npm run verify:impact-debug-10h
npm run verify:anatomical-hurtboxes-10i
npm run verify:anatomical-reactions-10j
```

La prueba 10J verifica que el punto de contacto preserve el índice tentacular, que el cue conserve parte/índice/lado y que el motor tenga respuestas específicas para brazos, piernas, cola, alas y tentáculos.

## Limitaciones

- Las hurtboxes siguen siendo elipsoides aproximados y los apéndices se reducen a volúmenes simples; la reacción identifica el pivote del volumen que quedó más próximo, no una superficie deformable de malla.
- Las piezas de ala se seleccionan por el orden de hijos utilizado por el rig actual de Cyber-Drake; si el modelo cambia su estructura, habrá que actualizar esa asignación.
- Las reacciones se aplican como offsets angulares visuales. No existe todavía simulación de músculos, constraints físicos o física secundaria basada en cuerpos rígidos.
- Las verificaciones automatizadas son estáticas y geométricas/sintéticas. Se necesita una prueba visual en partidas FFA y 2v2 para ajustar amplitudes y confirmar que cada skin mantiene una respuesta legible.
- La compilación de producción no pudo completarse en este entorno porque falta el paquete opcional `@rollup/rollup-linux-x64-gnu` requerido por Rollup. `npm run lint` y las verificaciones enumeradas sí se ejecutaron correctamente.
