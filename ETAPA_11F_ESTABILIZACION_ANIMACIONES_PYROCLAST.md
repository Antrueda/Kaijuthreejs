# Etapa 11F — Estabilización y personalidad de animación de Pyroclast

## Objetivo

Corregir la pérdida de coherencia observada en el video de Pyroclast frente a Mecha-Kong. El foco no es cambiar el modelado, sino garantizar una sola fuente de movimiento por articulación y asociar cada estado de combate con una acción que corresponda a lo que está haciendo el personaje.

## Causas encontradas y corregidas

1. El runtime capturaba la pose después de aplicar la capa procedural aditiva. Esa pose se restauraba en el siguiente frame y podía volver a recibir la misma capa, generando acumulación sobre articulaciones sin canal propio.
2. Los clips GLB ya animaban cadenas completas mientras `pyroclastPerformance` volvía a añadir desplazamientos de pelvis, torso y extremidades. Eso duplicaba parte de la acción.
3. Varios estados usaban clips genéricos: el agarre y el transporte de escombros podían caer en idle, las habilidades especiales compartían poses de ataques y la recuperación aérea reutilizaba movimientos que no expresaban ese estado.
4. La condición `isGrabbed` ahora tiene prioridad sobre temporizadores de ataque residuales, para que un personaje interrumpido no siga mostrando su ataque mientras está sujeto.
5. El lanzamiento de escombros reconoce el label `Roca Lanzada` y usa su clip específico.

## Cambios

- GLB runtime activo: `public/assets/kaiju/pyroclast/pyroclast_stage11f_coherent_runtime.glb`.
- Se conservan los 17 clips de 11E y se agregan 14 clips específicos: jab, lunge, finisher, airspin, grab reach/hold/throw, struggle, pickup/carry/throw rubble, meteor, tectonic eruption y air recovery.
- Total: 31 clips, 622 canales y 40 articulaciones.
- El generador añade `extras.jointTargets` a cada animación para auditar qué huesos controla cada clip.
- En runtime, GLTFLoader no transfiere los extras de animación a `AnimationClip.userData` en la versión instalada; por eso el controlador extrae los huesos de los nombres de track `BoneName.quaternion/position/scale`, con compatibilidad para formato `bones[BoneName]`.
- La capa procedural solo recibe articulaciones no animadas por clips que continúan activos o en crossfade. También protege los ancestros de esas articulaciones para que una articulación padre no vuelva a mover indirectamente una cadena ya animada.
- Se usa `isScheduled()` y el peso efectivo de cada acción, de modo que las acciones en crossfade y las poses one-shot mantenidas al final siguen protegidas.
- El orden del frame es: restaurar pose pre-overlay → avanzar mixer una vez → capturar pose authored → aplicar acentos solo a huesos no controlados.
- Se evita el avance doble del ciclo de marcha: el mixer controla el tiempo y no se fuerza otro seek por fase de gameplay.
- Se conserva el fallback procedural si la carga GLB falla.

## Acciones y estados conectados

- Locomoción: idle de amenaza, marcha pesada y sprint.
- Ataques: jab, cruzado, uppercut, zarpazo pesado, lunge, finisher, barrido de cola y airspin.
- Salto: takeoff, air loop, aterrizaje y recuperación aérea.
- Esquivas: izquierda, derecha, adelante y atrás.
- Agarres: alcance, mantenimiento, lucha de la víctima y lanzamiento.
- Escombro: recogida, transporte y lanzamiento.
- Especiales: Meteoro de Magma y Erupción Tectónica.
- Reacciones: recoil y launched.

## Verificación

Ejecutar:

```bash
npm run verify:stage-11f
```

La nueva suite `verify-pyroclast-animation-coherence-11f.mjs` comprueba estructura GLB, 40 joints, 31 clips, canales dirigidos a joints del armature, extras `jointTargets`, quaternions normalizados, tiempos crecientes, loops cerrados, cadenas requeridas para agarres/especiales y orden del mixer frente al overlay.

## Limitaciones pendientes

- Estas pruebas son estructurales/estáticas y de datos GLB; no sustituyen una sesión visual de gameplay.
- El entorno de trabajo no ha completado Vite build por la dependencia opcional de Rollup ausente (`@rollup/rollup-linux-x64-gnu`).
- Los pesos de las piezas modulares siguen siendo mayoritariamente rígidos; los ajustes finos de weight painting y las deformaciones de malla requieren revisión en Blender.


## Revisión de calidad tras comparación con Mecha-Kong

La inspección comparativa de los videos detectó una segunda causa concreta en los clips adicionales de 11F:

- El helper `R()` convertía las rotaciones authored en grados a quaternion al construir la definición del clip.
- El escritor GLB volvía a aplicar `quatDeg()` sobre esos cuatro componentes ya convertidos, interpretándolos erróneamente como tres ángulos.
- Como resultado, los 14 clips específicos añadidos por 11F quedaban prácticamente en la pose de reposo, aunque su estructura y cantidad de canales parecían correctas. Eso explicaba agarres, especiales y ataques que parecían estáticos o sin intención.

Corrección aplicada:

- `R()` conserva los ángulos authored en grados; el escritor los convierte a quaternion exactamente una vez.
- La suite 11F mide la desviación angular real de las keys de cada clip y falla cuando un clip de acción queda casi estático. Los loops sutiles de agarre/carry tienen un umbral menor, pero siguen requiriendo movimiento medible.
- El GLB fue regenerado conservando los 31 clips, 622 canales y 40 articulaciones. Los 14 clips añadidos ahora contienen movimiento angular real, no quaternions casi identidad.
- El squash visual aplicado a la raíz del GLB se limita al 72% de la deformación solicitada por la física. Los valores de física, hurtboxes y modelo procedural fallback no cambian.

La verificación estructural ahora comprueba también esta conversión única y la amplitud rotacional de los 14 clips adicionales. Esta corrección sigue perteneciendo a la revisión 11F; no cambia el modelado ni las texturas.
