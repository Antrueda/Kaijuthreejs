# Etapa 10F — Reacciones físicas y recuperación

## Objetivo

Hacer más legible el contacto de los golpes mediante respuestas corporales regionales, asimétricas y breves, además de una pose de apoyo al aterrizar de caídas fuertes.

## Cambios

- Se añadió `src/game/combat/impactReaction.ts` para inferir una zona de reacción (`head`, `torso`, `lower`) a partir de la etiqueta del movimiento, la diferencia vertical entre atacante y objetivo, la dirección de lanzamiento y el lado local del impacto.
- La zona y el lado quedan registrados en el luchador al producirse el impacto real dentro de `applyKaijuHit`.
- Las reacciones de cabeza acentúan el movimiento cervical y un brazo protector; las de torso añaden torsión asimétrica; las inferiores doblan la pierna del lado afectado y generan una reacción de apoyo.
- La amplitud depende de la velocidad de knockback, con límites de intensidad y duración.
- Los impactos se amortiguan rápidamente para evitar que el personaje permanezca en una pose rígida.
- Los aterrizajes desde caídas rápidas activan una pose visual breve de apoyo: flexión de piernas, inclinación del torso y brazos adelantados que vuelven gradualmente a la postura específica de cada especie.
- La recuperación de aterrizaje es visual y no cambia daño, knockback, permisos de control, estados de combate ni reglas de stocks.

## Límite técnico conocido

El motor actual comunica un vector de knockback y el nombre del movimiento, pero no la coordenada exacta de contacto de cada hitbox. Por eso las zonas de esta fase son inferencias animadas basadas en metadatos y trayectoria, no detección física exacta de cabeza/torso/piernas. La siguiente mejora para zonas de impacto plenamente exactas será propagar el punto de contacto desde cada hitbox de ataque.

## Verificación

- `npm run lint`
- `npm run verify:balance`
- `npm run verify:stability`
- `npm run verify:multiplayer-vfx`
- `npm run verify:rig-animation`
- `npm run verify:expressions-10e`
- `npm run verify:impact-reactions-10f`

Las verificaciones son de TypeScript e integración estática. No sustituyen una prueba visual/manual de partidas. La compilación Vite se debe confirmar por separado si el entorno no dispone del binario opcional de Rollup para Linux.
