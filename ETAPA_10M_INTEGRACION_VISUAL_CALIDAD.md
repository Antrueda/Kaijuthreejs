# Etapa 10M — Integración visual y calidad adaptativa

## Objetivo

Unificar el coste visual de los efectos, sombras, reflejos y movimiento secundario en los tres niveles de calidad adaptativa.

## Perfiles

| Nivel | Pixel ratio máximo | Sombras | Mapa de sombra | Efectos | Movimiento secundario | Reflejos |
|---|---:|---|---:|---:|---:|---:|
| Bajo | 0.85 | No | 512 (reservado) | 0.42 | 0.58 | 0.72 |
| Medio | 1.25 | Sí | 1024 | 0.70 | 0.82 | 0.90 |
| Alto | 2.0 | Sí | 2048 | 1.00 | 1.00 | 1.00 |

En software GL los mapas de sombra se desactivan, el pixel ratio se limita a 1 y se reducen efectos, movimiento y reflejos.

## Implementación

- `src/game/render/visualQuality.ts` es la fuente central de perfiles.
- `applyAdaptiveRendererSettings` configura pixel ratio, sombras y resolución de mapa, y actualiza la escala de movimiento secundario.
- Las intensidades base de reflejo se conservan por rig para evitar multiplicar la atenuación varias veces al alternar niveles.
- El rib light se escala con el nivel de calidad.

## Verificación

`npm run verify:visual-quality-10m` prueba perfiles bajo/medio/alto/software GL e integración del render y materiales.
