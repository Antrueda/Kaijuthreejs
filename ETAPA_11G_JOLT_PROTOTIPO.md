# Etapa 11G — Prototipo físico Jolt para Pyroclast y Mecha-Kong

## Objetivo

Introducir una capa de física rígida aislada para probar agarres y objetos sostenidos con restricciones físicas, sin sustituir todavía el controlador de combate ni extender el sistema al roster completo.

## Alcance actual

- Jolt Physics 1.1.2 se carga de forma diferida mediante la entrada principal oficial `jolt-physics`, que selecciona la compilación WASM compat.
- La capa queda desactivada por defecto. Solo se habilita explícitamente en el 1v1 Pyroclast vs. Mecha-Kong con `VITE_ENABLE_JOLT_LAB=true` y `?joltPhysics=lab` en un servidor Vite de desarrollo; el juego normal usa los agarres clásicos hasta validar el runtime físico en navegador.
- El atacante conserva el control cinemático del punto de agarre, que sigue el pivote de la mano derecha/claw en Pyroclast y Mecha-Kong.
- El personaje sujetado se representa temporalmente con una cápsula dinámica conectada mediante `PointConstraint`. Los dos anclajes se escriben como `RVec3` en coordenadas de mundo y comparten el mismo punto al crear la restricción. Antes de crearla se valida que la mano esté próxima a la superficie de la cápsula; en caso contrario se usa el agarre clásico suavizado.
- Los escombros recogidos se representan con un cuerpo dinámico unido a un ancla cinemática mediante `PointConstraint`, conectados en un punto mundial coincidente con la superficie frontal del objeto y siguiendo el pivote de la palma derecha.
- El objeto sostenido puede oscilar y recibir fuerzas físicas; al lanzarlo, parte de su velocidad física se transfiere al proyectil del juego.
- Los golpes ligeros/medios sobre el personaje sujetado aplican un cambio de velocidad calculado por masa y mantienen la restricción; los impactos fuertes rompen el agarre y devuelven el control al FSM de combate.
- Los golpes ligeros sobre quien carga escombros producen una oscilación física del objeto mientras continúa sujeto; los impactos fuertes lo sueltan y generan fragmentos visibles.
- Los anclajes de manos utilizan una capa cinemática sin colisiones para evitar jitter con el objeto o el cuerpo conectado.
- La cápsula dinámica usa una altura compatible con el centro de masa del luchador (1.42 unidades desde la raíz), evitando penetrar el suelo en reposo. El simulador avanza solo mientras hay un agarre/objeto activo, con paso fijo de 1/60 s, máximo de un subpaso y manejo de errores que desactiva el prototipo y vuelve al agarre clásico.
- Si WASM no carga o Jolt falla al inicializarse, el agarre clásico del juego permanece operativo.

## Arquitectura

`JoltPrototypeBridge` mantiene el mundo físico separado del motor de combate. Utiliza un paso fijo de 1/60 s con acumulador y un máximo de un subpaso por actualización. El stepping queda suspendido cuando no hay restricciones activas. El motor principal sigue siendo responsable de daño, stocks, ring-outs, invulnerabilidad, equipos, IA y reglas de ataque.

Las poses físicas de la cápsula sujetada se convierten a coordenadas del luchador y se aplican al rig visual. Los objetos sostenidos se sincronizan de coordenadas globales a locales de la malla adjunta a la mano/torso.

## Límites conocidos

- Este prototipo **no es todavía un Active Ragdoll completo** y no reproduce toda la tecnología Euphoria. Aporta cuerpos rígidos y restricciones físicas como base para controladores futuros inspirados en ese tipo de comportamiento.
- Solo se simula temporalmente la cápsula del personaje agarrado, no el esqueleto corporal completo con cuerpos y articulaciones por hueso.
- El ancla sigue al punto de agarre estimado del motor; todavía no se usa una articulación de muñeca/ mano real del GLB.
- Los objetos soltados por recibir daño se representan con fragmentos del sistema de escombros; todavía no quedan como cuerpos Jolt persistentes en el escenario.
- No se activa en FFA ni 2v2 en esta primera prueba para evitar introducir cuerpos físicos adicionales en los cuatro luchadores.
- La capa necesita pruebas visuales en navegador para ajustar masa, fricción, tensión del agarre y sincronización con el rig.
- La física del personaje sujetado sigue siendo una cápsula dinámica conectada a la mano; no existe aún un cuerpo físico por hueso, por lo que la respuesta es de traslación/rotación global y no un ragdoll articulado completo.

## Instalación y validación local

La dependencia está fijada en `jolt-physics@1.1.2`. En el proyecto:

```bash
npm install
npm run lint
npm run verify:physics-11g
npm run verify:physics-11g-hotfix
npm run verify:animation-polish-11g
npm run verify:stage-11g-hotfix
npm run build
```

La verificación estática no sustituye la validación visual. Deben probarse como mínimo: agarre de personaje, forcejeo, golpe ligero al personaje sujetado sin romper la unión, golpe pesado que rompa el agarre, liberación y lanzamiento, recogida de escombro, oscilación del objeto tras un golpe leve, caída del objeto tras un golpe fuerte, lanzamiento del objeto y limpieza de Jolt al cambiar de personaje o cerrar la partida.

## Referencias técnicas

- JoltPhysics.js npm y README: WASM compatibility entrypoint, integración JavaScript y gestión de memoria.
- Ejemplo oficial `Examples/constraints.html`: creación de `PointConstraint` y otros tipos de restricciones.
- Ejemplo oficial `Examples/proper_cleanup.html`: ciclo de vida de cuerpos y liberación correcta de recursos.


La importación usa `import('jolt-physics')`, la entrada principal oficial que selecciona la variante WASM compat. Se eliminó una declaración ambient local que podía ocultar los tipos incluidos por el propio paquete npm.


## Hotfix de estabilidad y animación

- Jolt requiere doble opt-in mediante `VITE_ENABLE_JOLT_LAB=true` y `?joltPhysics=lab` en desarrollo; sin ambas condiciones (DEV + variable + URL), no se inicializa ni se avanza el mundo físico y se conserva el agarre clásico.
- Los anclajes de `PointConstraintSettings` utilizan dos `RVec3` idénticos en WorldSpace, de acuerdo con la documentación de Jolt.
- Los agarres de personaje solo usan Jolt si la mano cae cerca de la superficie de la cápsula.
- El mundo físico solo avanza mientras existe una interacción activa; máximo un subpaso por frame y fallback clásico en caso de error de API.
- Para Pyroclast, el overlay de personalidad se aplica a todo el esqueleto con intensidad contextual, pero reconstruido desde la pose del mixer cada frame para evitar acumulación. La animación de alcance/recogida conserva su one-shot antes de entrar al loop de agarre/transporte.


## Hotfix de estabilidad de agarres

Después de reportarse bloqueos al crear un agarre, el solver Jolt se dejó inaccesible por defecto incluso si la URL contiene el parámetro de laboratorio. Solo puede activarse explícitamente en Vite DEV mediante la variable `VITE_ENABLE_JOLT_LAB=true` más `?joltPhysics=lab`. Para juego normal, no se debe definir esa variable. El controlador clásico conserva las reglas de agarre y el objeto de escombro se reposiciona visualmente en la palma mientras Jolt está desactivado.

El bridge reduce el trabajo a un solo paso de 1/60 s por frame, limita impulsos y velocidades, libera los handles nativos de formas y vectores, verifica que las poses nativas sean finitas y vuelve al comportamiento clásico ante anclas que saltan de posición o errores de API. Aun así, el stepping WASM es síncrono y no puede cancelarse desde JavaScript si se atasca; por eso sigue siendo laboratorio y requiere validación en navegador antes de habilitarlo.
