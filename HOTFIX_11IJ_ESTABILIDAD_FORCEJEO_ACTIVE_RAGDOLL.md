# Hotfix 11I + 11J — Forcejeo, derribos y Active Ragdoll híbrido

Incluye la continuidad 11H.5 / 11I.1–11I.4 y las nuevas implementaciones de forcejeo y Active Ragdoll.

## Cambios añadidos
- Forcejeo de la presa con entradas diferenciadas y umbrales ponderados por especie y peso.
- Drenaje de sujeción del atacante, brace defensivo y barras HUD normalizadas.
- Escape de CPU/dummy de práctica y recuperación autónoma de la IA tras un derribo.
- Interrupción del agarre cuando el atacante recibe un impacto fuerte.
- Derribo desde el agarre conectado una sola vez al pipeline de daño/knockback.
- Contacto del derribo basado en el punto anatómico realmente sujetado.
- Controlador de balance, caída, derribo y recuperación para las seis especies.
- Proxy físico dinámico Jolt opcional, con torque de enderezamiento y transferencia de vuelta al gameplay.
- HUD para estados `Derribado`, `Levantándose`, `Escape`, `Sujeción` y `Equilibrio`.

## Verificadores
- `npm run verify:grapple-system-11i5`
- `npm run verify:active-ragdoll-11j`
- `npm run verify:active-ragdoll-runtime-11j`
- `npm run verify:stage-11ij`

## Resultados de verificación
- 11I.1: 12/12 comprobaciones estáticas y 6/6 geometría.
- 11I.2: 10/10 comprobaciones estáticas.
- 11I.3: 12/12 comprobaciones.
- 11I.4 skinning: 3 grupos de pruebas; 18 volúmenes con pesos multi-hueso normalizados.
- 11I.5–11I.8: 15/15 comprobaciones estáticas.
- 11J: 16/16 comprobaciones estáticas y pruebas runtime de balance, caída y recuperación.
- Regresiones: 11H 9/9, Jolt 41/41 y animación 19/19.
- Sintaxis: 9/9 archivos TypeScript/TSX modificados transpilan.

## Límites
Los verificadores de etapa son principalmente estáticos. Los módulos puros de forcejeo y balance también se deben probar en runtime. La compilación Vite y TypeScript completa necesita dependencias instaladas. El Jolt Active Ragdoll de esta entrega es híbrido y de laboratorio, no un esqueleto físico articulado de producción.
