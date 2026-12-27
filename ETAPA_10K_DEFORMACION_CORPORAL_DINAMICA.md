# Etapa 10K — Deformación corporal dinámica

## Objetivo

Aumentar la lectura visual del contacto mediante compresión, expansión, torsión y micro-vibración localizada de las superficies del Kaiju. La deformación debe ser reversible, amortiguada y estrictamente visual.

## Implementación

- `src/game/combat/impactDeformation.ts` captura, una sola vez al crear cada luchador, un conjunto acotado de mallas de superficie del torso, pelvis, cabeza, brazos, piernas, cola, alas y tentáculos.
- Los targets guardan escala, rotación y posición originales. Durante un impacto se aplica un factor localizado, calculado a partir de la parte anatómica, el lado, el índice del segmento tentacular y el pulso de deformación.
- Torso y pelvis usan compresión longitudinal y expansión lateral; cabeza y extremidades reciben aplastamiento leve; alas, cola y tentáculos incorporan torsión y micro-vibración.
- El Kraken transmite una porción pequeña de la deformación al segmento adyacente de la misma cadena tentacular, sin afectar las otras cadenas.
- La energía visual usa un envelope exponencial de 0.48–0.86 segundos, escalado según la fuerza del golpe, y restaura las transformaciones originales al terminar.
- La deformación se aplica a las mallas hijas, no a los pivotes de los rigs que alimentan las hurtboxes. No modifica daño, knockback, velocidad, invulnerabilidad, estado de combate, permisos de recuperación ni dimensiones de colisión.
- El número de mallas capturadas está acotado por región para mantener controlado el coste en FFA/2v2. No se crean geometrías ni materiales durante el ciclo de actualización.

## Verificación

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
npm run verify:impact-deformation-10k
```

La prueba 10K cubre la selección de canales anatómicos, propagación limitada entre segmentos tentaculares, compresión/expansión del torso, torsión y vibración, aplicación real a una malla simulada y restauración de la pose original.

## Limitaciones

- Es deformación procedural por transformaciones de mallas rígidas, no soft-body, blend shapes ni deformación de vértices de una malla esculpida/armature de Blender.
- La selección de superficies utiliza mallas hijas directas y límites por región; un rediseño estructural de los rigs puede requerir ajustar la captura de targets.
- Las hurtboxes permanecen en pivotes anatómicos y aproximaciones elipsoidales. No siguen las deformaciones superficiales de los polígonos; esto es intencional para no alterar las reglas de colisión.
- Las verificaciones automatizadas no sustituyen una inspección visual de las seis especies en partidas FFA y 2v2.
- La compilación Vite no pudo validarse en este entorno porque el paquete nativo opcional `@rollup/rollup-linux-x64-gnu@4.71.1` está incompleto/ausente. La instalación del paquete excedió el tiempo disponible. `npm run lint` y las verificaciones enumeradas sí se ejecutaron.
