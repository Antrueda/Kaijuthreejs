# Etapa 11H — Agarre de objetos

## Objetivo

Formalizar el agarre de objetos del escenario desde la mano animada del Kaiju: alcance, palma, contactos de dedos, alineación del objeto, transporte y transferencia al lanzamiento. Esta etapa amplía el sistema de escombros existente; no habilita todavía cuerpos Jolt persistentes ni cambia el combate principal.

## Implementación

- `src/game/combat/objectGrabbing.ts` define perfiles de agarre por especie para los seis Kaijus.
- Cada perfil proporciona el anclaje de palma, cuatro puntos de contacto de dedos, dimensiones del proxy, alcance máximo y una referencia de masa.
- `resolveHandGrip` transforma palma y puntas de dedos desde el espacio local del brazo animado a coordenadas mundiales. La resolución usa la pose actual del rig.
- `isObjectWithinGrabReach` valida el alcance antes de consumir un fragmento de escombro; una interacción fuera del alcance no reduce los fragmentos disponibles.
- `resolveHeldObjectPose` calcula la posición y orientación del escombro desde la transformación mundial del brazo animado. El desplazamiento se aplica sobre el eje local de la mano, no sobre el yaw global del luchador.
- El transporte clásico conserva la misma transformación de mano desde la recogida hasta el seguimiento por fotograma. El lanzamiento conserva la transferencia de velocidad física existente cuando el prototipo Jolt está disponible; en modo normal sigue funcionando el lanzamiento clásico.
- El puente Jolt continúa bajo doble opt-in exclusivo de desarrollo establecido en 11G. No se amplía su disponibilidad ni se ejecuta el solver en partidas normales.

## Controles y comportamiento

1. Acercarse a un fragmento de escombro dentro del radio de interacción.
2. Activar la acción de agarre/recogida existente.
3. El objeto se coloca contra la palma derecha y sigue la mano durante el transporte.
4. Ejecutar la acción de lanzamiento existente para soltar el objeto como proyectil.
5. Si la mano pierde el anclaje físico o Jolt falla, el objeto vuelve al seguimiento visual clásico.

## Criterios de aceptación

- Los perfiles existen para Pyroclast, Mecha-Kong, Bramble Titan, Cyber-Drake, Frost Yeti y Abyss Kraken.
- La palma y los cuatro contactos digitales se resuelven desde el brazo animado.
- El objeto fuera del alcance no se consume.
- El centro del objeto queda desplazado según la profundidad del perfil.
- El transporte clásico no depende de Jolt.
- El lanzamiento mantiene el comportamiento anterior y aprovecha la velocidad física si existe una pose Jolt válida.

## Límites conocidos

Los puntos de dedos son contactos de referencia para el sistema de agarre; no son todavía huesos de falanges con skinning ni colisiones independientes. El escombro continúa siendo el objeto interactivo de esta fase. Los perfiles de masa y dimensiones preparan la extensión a otros props, pero no convierten todavía cada estructura del escenario en un rigid body. La verificación estática no sustituye la prueba visual de las seis especies en navegador.

## Verificación

```bash
npm run verify:object-grabbing-11h
npm run verify:11h-static
npm run lint
npm run build
```


## Hotfix 11H.1 — Corrección de anclaje visual

- Se eliminó el desplazamiento basado en yaw global, que podía colocar la roca detrás o a un lado de la mano cuando el brazo estaba rotado por la animación.
- La roca ahora hereda la orientación mundial del brazo derecho y se desplaza por su eje local de agarre.
- La conversión de la pose mundial a `bodyGroup` local aplica tanto posición como cuaternión, evitando que el objeto conserve una orientación independiente del brazo.
- Recogida y transporte clásico utilizan el mismo offset y la misma referencia anatómica para evitar saltos entre el primer fotograma y el seguimiento.
- La pose de los dedos sigue siendo una referencia de contacto; el cierre geométrico de falanges y la deformación real de la mano quedan como mejora posterior del rig.

La validación estática no sustituye la comprobación visual en navegador: debe revisarse la roca con Pyroclast en reposo, caminando, girando, saltando y lanzando.


## Hotfix 11H.2 — Anclaje al hueso real Hand.R

Pyroclast ahora usa la posición y orientación mundiales del hueso `Hand.R` del GLB de producción. El pivote procedural `rightArm` corresponde a `Shoulder.R`, no a la mano; usarlo como palma provocaba el desplazamiento observado. La recogida, el transporte clásico y el ancla Jolt comparten el marco `Hand.R` y un offset corto. Validación visual y compilación pendientes.


## Hotfix 11H.4 — Anclaje centrado multirig

Se reemplaza el anclaje lateral de muñeca por un socket animado en `Chest` para Pyroclast y un socket elevado centrado en `bodyGroup` para los Kaijus procedurales. El lanzamiento toma como origen la posición mundial real de la malla transportada. Ver `HOTFIX_11H4_ANCLAJE_CENTRADO_MULTIRIG.md`. La validación visual en navegador sigue pendiente.


### Hotfix 11H.5 — Microcentrado de Pyroclast

La evidencia visual de 11H.4 indicó un desplazamiento lateral residual. Se reduce el offset X del socket `Chest` de `0.38` a `0.18`, sin modificar Y/Z ni el agarre elevado de los Kaijus antiguos. El ajuste se aplica de forma idéntica en la recogida y el seguimiento. La aceptación final requiere repetir la prueba visual en navegador.


## Cierre 11H.5 — aceptación visual

El usuario confirmó visualmente que el microcentrado de Pyroclast resolvió el desplazamiento de la roca. La etapa 11H se considera aceptada. La verificación estática específica de 11H queda en 9/9; el cierre de etapa con contexto y limitaciones de compilación está documentado en `ETAPA_11H_CIERRE_Y_VERIFICACION.md`.
