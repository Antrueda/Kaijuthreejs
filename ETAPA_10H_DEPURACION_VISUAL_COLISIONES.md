# Etapa 10H — Depuración visual de colisiones

## Objetivo

Incorporar una herramienta de depuración dentro del juego para inspeccionar los volúmenes anatómicos aproximados y el contacto calculado por la Etapa 10G.

## Controles

- **F3:** alterna el modo de depuración.
- Al activarlo aparecen tres volúmenes wireframe por luchador:
  - Cabeza: verde.
  - Torso: ámbar.
  - Zona inferior: azul.
- Cada impacto válido conserva durante 1,25 segundos una esfera sobre el punto de contacto y una flecha que representa la normal de superficie.
- La pequeña leyenda muestra la región y las coordenadas del último impacto.

## Implementación

- `src/game/combat/impactDebug.ts` crea, actualiza, muestra y libera los elementos de diagnóstico.
- Los volúmenes siguen la posición y escala actual del `bodyGroup` y aplican los factores anatómicos por especie usados por el resolver 10G.
- Los volúmenes se adjuntan al rig; el punto y la normal se dibujan en un grupo de escena independiente para que el marcador permanezca en el lugar del impacto aunque el luchador sea desplazado.
- El modo es puramente visual: no participa en la resolución de golpes, daño, knockback ni prioridades de combate.
- `disposeImpactDebugRig` libera geometrías y materiales; el motor retira el listener F3 y la leyenda al destruirse.

## Limitaciones conocidas

- Los hurt volumes siguen siendo elipsoides simplificados de cabeza, torso y zona inferior, no colisión por triángulo ni rig físico completo.
- La aproximación del resolver 10G no modela de forma independiente la rotación local del `bodyGroup`; la visualización refleja ese mismo modelo simplificado.
- El marcador de contacto muestra el punto superficial estimado por el resolver, no una posición de contacto obtenida de un motor físico externo.
- La validación es estática y de TypeScript. La inspección visual en una partida real y la compilación de producción deben hacerse en un entorno con las dependencias de Vite/Rollup disponibles.
