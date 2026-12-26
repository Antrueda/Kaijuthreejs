# Kaiju Brawler — ajustes de etapas 1 y 2

## Etapa 1: combate, porcentaje y retroceso
- Se extrajo el cálculo del retroceso a `src/game/combat/knockback.ts`.
- El cálculo conserva el balance anterior, pero ahora está centralizado, protege los valores de entrada y evita que un valor no finito contamine la física.
- El retroceso sigue aumentando con el porcentaje acumulado y tiene en cuenta el peso, el daño efectivo y los multiplicadores de remate/estado.

## Etapa 2: movimiento y recuperación
- Se extrajo la condición de uso de recuperación aérea a `src/game/combat/recovery.ts`.
- La recuperación ya no puede activarse desde el suelo. Solo se consume en el aire, si está disponible, y si el luchador no está cargando un ataque pesado ni sujetando a otro.
- Se corrigió el identificador del vencedor en 2v2: ahora apunta a un compañero realmente superviviente del equipo ganador, incluso si el jugador principal fue eliminado.

## Verificación
- Los dos módulos nuevos pasan una comprobación TypeScript aislada (`tsc --noEmit --strict`).
- No se pudo completar la compilación integral del proyecto porque las dependencias (`react`, `three`, etc.) no están instaladas en este entorno. Por tanto, este paquete no se presenta como una build validada.
