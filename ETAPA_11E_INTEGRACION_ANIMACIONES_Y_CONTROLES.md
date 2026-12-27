# Etapa 11E — Integración de animación, salto, esquiva y carrera de Pyroclast

## Objetivo

Corregir la sensación de movimientos exagerados y poco conectados percibida en 11D, e integrar los clips del GLB riggeado en el motor de combate para que las transiciones dependan del estado real del luchador.

## Integración del GLB

- Asset activo: `public/assets/kaiju/pyroclast/pyroclast_stage11e_runtime.glb`.
- Carga con `GLTFLoader` y `AnimationMixer`.
- El modelo se clona con `SkeletonUtils.clone` para permitir varias instancias de Pyroclast en FFA/2v2.
- La geometría procedural se conserva como fallback si la carga asíncrona falla y como referencia de colisiones.
- Las piezas de efectos marcadas `keepVisibleWithPyroclast` permanecen visibles.
- Las transiciones utilizan crossfade sin warping de duración, con tiempos adaptados al clip para evitar que las acciones cortas se disuelvan antes de empezar.

## Clips integrados

La librería contiene 17 clips:

1. Idle / respiración y amenaza.
2. Marcha pesada.
3. Sprint bajo.
4. Rugido.
5. Golpe pesado.
6. Zarpazo cruzado.
7. Uppercut.
8. Barrido de cola.
9. Salto: despegue.
10. Salto: fase aérea.
11. Salto: aterrizaje.
12. Esquiva izquierda.
13. Esquiva derecha.
14. Esquiva hacia delante.
15. Esquiva hacia atrás.
16. Reacción de impacto en suelo.
17. Reacción de lanzamiento en el aire.

Las animaciones se componen en cadena: pelvis → columna → pecho → hombro → brazo/antebrazo/mano; cadera → rodilla → tobillo; pelvis → cola segmentada. Se redujeron amplitudes extremas de las pistas preexistentes y se agregaron compensaciones de hombro, antebrazo y mano para disminuir la sensación de extremidades desconectadas.

## Controles

- Teclado P1: `C` mantenida para correr (configurable en Ajustes).
- Teclado P2: `Num 8` mantenida para correr (configurable en Ajustes).
- Mando: mantener L3 para correr.
- Controles táctiles: mantener el botón «Correr» mientras se mueve el joystick.
- Esquiva: mantener la dirección y pulsar el botón configurado de esquiva. Con dirección lateral/adelante/atrás se elige el clip correspondiente; sin dirección usa una evasión hacia atrás.
- Salto y doble salto: utilizan un contador de secuencia, así el segundo impulso también reproduce despegue y no queda en el loop aéreo.

## Velocidad

La velocidad base de caminar se conserva para no cambiar la identidad ni el balance previo. Mientras se mantiene correr y existe una dirección de movimiento:

- Pyroclast: multiplicador de velocidad 1.52.
- Otras especies: multiplicador de velocidad 1.36, usando sus perfiles de movimiento existentes.

El sprint tiene aceleración diferenciada y el clip se reproduce con una cadencia correspondiente a la velocidad efectiva. Estados de ataque, carga pesada, caída y otras restricciones de combate siguen bloqueando correr.

## Compatibilidad y limitaciones

- Las colisiones y hurtboxes continúan vinculadas a los pivotes lógicos del rig procedural; los pivotes de referencia se sincronizan con huesos seleccionados del GLB.
- La geometría sigue siendo modular, no un único esculpido continuo de alta resolución. El skinning de torso y las piezas rígidas todavía admiten trabajo manual en Blender.
- Los demás Kaijus mantienen su implementación actual; esta integración GLB es específica de Pyroclast.
- Si falla la carga del GLB, el modelo procedural permanece visible y jugable.
- La compilación de producción y la evaluación visual de una partida real deben confirmarse en un entorno con la dependencia opcional nativa de Rollup instalada. Las suites automatizadas no reemplazan el playtest.
