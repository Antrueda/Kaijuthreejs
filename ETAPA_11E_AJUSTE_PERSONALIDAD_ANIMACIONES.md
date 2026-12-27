# Ajuste 11E — Personalidad, continuidad y acciones de Pyroclast

## Objetivo

Corregir la sensación de rigidez y falta de conexión entre las partes del cuerpo del Pyroclast GLB. Esta pasada no modifica el modelado, materiales, hitboxes, daño ni física. Trabaja exclusivamente en la capa visual de animación del modelo de producción.

## Cambios

- Nueva capa aditiva `src/game/animation/pyroclastPerformance.ts` que enlaza pelvis, columna, pecho, cuello, cabeza, hombros, brazos, antebrazos, manos, caderas, rodillas, tobillos, dedos del pie y cadena de cola.
- La capa aditiva se aplica después de `AnimationMixer`; la pose anterior a la capa se restaura antes del siguiente tick para evitar acumulación de rotación/traslación.
- Locomoción sincronizada con `walkPhase` del motor, con compensación local según el vector de movimiento, contrarrotación de pelvis y pecho, flexión de rodillas, respuesta de tobillos/dedos y seguimiento retardado de la cola.
- Las transiciones entre marcha y carrera conservan la fase del ciclo y usan un cross-fade más largo para evitar reinicios visibles de la pisada.
- Salto: pose adicional de ascenso/descenso y preparación de aterrizaje según velocidad vertical; el root físico continúa controlando la trayectoria real.
- Ataques: acentos diferenciados para jab, cross/lunge, uppercut, sweep, heavy/finisher/meteor y airspin. La cadena cinética empieza en caderas/pelvis y se propaga por columna, pecho, hombro, brazo, antebrazo y mano.
- Habilidades especiales de Pyroclast: pose propia para `Meteoro de Magma` y `Erupción Tectónica`, distinguiendo preparación/carga y liberación.
- Agarre: pose de alcance inicial, postura de sujeción, lucha del personaje agarrado y postura de transporte de escombro.
- Se pasan desde el motor tiempo, fase de marcha, velocidad local, lado del ataque, etiqueta del movimiento, estado de agarre, progreso de agarre y temporizador de recuperación.

## Invariantes de juego

- No cambia daño, hit frames, knockback, control, desplazamiento físico ni geometría de colisión.
- Los movimientos secundarios son visuales y locales al esqueleto del GLB.
- El modelo procedural permanece como fallback y referencia para colisiones.

## Validación ejecutada

Comando: `npm run verify:stage-11e`

Resultado: TypeScript y todas las suites de regresión de Etapa 10 y 11A–11E superadas; la nueva suite `verify:animation-personality-11e` también pasó.

## Pendiente

- No se ha ejecutado una prueba visual en navegador/partida real en este entorno.
- `npm run build` no pudo completarse aquí: el shim `vite` devuelve `Permission denied`; la invocación directa con Node falla porque falta el paquete nativo opcional `@rollup/rollup-linux-x64-gnu`.
- Los offsets son una capa de animación artesanal ligera. El ajuste artístico final de poses, siluetas, timing y deformación de piel debe validarse visualmente en Blender y en el juego.
