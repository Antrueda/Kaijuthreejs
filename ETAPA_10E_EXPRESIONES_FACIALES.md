# Etapa 10E — Expresiones faciales y personalidad de combate

## Objetivo

Añadir lectura emocional a los seis Kaijus respetando sus concept arts y sin alterar daño, knockback, prioridades de estados ni reglas de combate.

## Cambios

- Se amplió `KaijuRig` con ojos expresivos, materiales emisivos independientes y cejas articuladas.
- Se añadieron lentes oculares de bajo coste con colores específicos para Pyroclast, Mecha-Kong, Bramble Titan, Cyber-Drake, Frost Yeti y Abyss Kraken.
- Cada personaje incorpora dos pivotes de cejas independientes para representar agresividad, provocación, dolor, defensa y victoria.
- El ciclo de animación incorpora parpadeo procedural, cierre reflejo ante impactos y entrecierre durante estados de stagger o escudo roto.
- La intensidad y el color ocular varían con ataques, defensa, daño y victoria.
- El ganador mantiene una pose de rugido mediante la mandíbula articulada.
- Los efectos faciales usan materiales y geometría de baja complejidad; no crean objetos por frame.

## Verificación

- `npm run lint`
- `npm run verify:balance`
- `npm run verify:stability`
- `npm run verify:multiplayer-vfx`
- `npm run verify:rig-animation`
- `npm run verify:expressions-10e`

Las verificaciones anteriores son TypeScript y pruebas estáticas de integración, no pruebas de gameplay visual. La compilación Vite queda pendiente en este entorno porque `vite` devuelve `Permission denied` y su ejecución directa informa que falta `@rollup/rollup-linux-x64-gnu`.

## Alcance pendiente

La Etapa 10E no sustituye el modelado esculpido ni el rig facial avanzado con blend shapes. Las expresiones actuales son procedurales y basadas en pivotes, escalado ocular, emissive y mandíbula.
