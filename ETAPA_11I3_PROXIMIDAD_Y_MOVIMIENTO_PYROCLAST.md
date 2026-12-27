# Etapa 11I.3 — Proximidad de agarre y movimiento de Pyroclast

## Objetivos
Corregir el espacio excesivo entre personajes observado en la validación visual de 11I.2 y aproximar la locomoción/combate de Pyroclast a la referencia de video entregada por el usuario.

## Correcciones del agarre
- Se redujeron los alcances máximos de adquisición por especie (2.75–3.15 unidades) para impedir que el agarre se active desde una distancia visualmente excesiva.
- El punto anatómico de contacto se convierte a espacio local del root mediante traslación, yaw inverso y escala del root explícitos.
- El posicionamiento inicial y el seguimiento continuo reaplican la escala del personaje antes de transformar el punto local a mundo.
- La posición y rotación del root visible se sincronizan al comenzar la captura y durante el tether clásico.
- El agarre de personajes usa el tether anatómico determinista en 11I.3. La restricción dinámica de cápsula Jolt queda reservada para 11J Active Ragdoll, porque el constraint anterior seguía el centro de una cápsula y podía abrir una separación entre la superficie anatómica seleccionada y la mano visible. Jolt continúa disponible para el agarre de objetos y para el laboratorio experimental.

## Referencia de movimiento de Pyroclast
La guía de video se interpreta como una criatura pesada, flexible y con transferencia de peso:
- **Caminar:** pasos asimétricos, cadera activa, flexión de rodillas/tobillos, balance opuesto del pecho, brazos con codos flexionados y cola retrasada.
- **Correr:** torso más bajo, pecho adelantado, mayor impulso de cadera y rodilla, antebrazos recogidos y brazos que contrabalancean el avance.
- **Saltar:** impulso desde cadera y columna, brazos que suben, rodillas que se recogen en el ápice, cola como estabilizador.
- **Caer/aterrizar:** brazos de brace, caderas y rodillas flexionadas, tobillos absorbiendo la caída y columna recuperándose progresivamente.
- **Golpear:** cadena cinética desde pelvis y columna baja hacia pecho, hombro, brazo, antebrazo y mano; la cola compensa el giro y el follow-through.
- **Agarrar/recibir impactos:** mayor flexión de extremidades, cierre de manos y respuestas más marcadas a través del esqueleto visible.

## Implementación
- Se reforzó `pyroclastPerformance.ts` con una capa aditiva de movimiento para marcha/carrera, salto, aterrizaje y golpes.
- Se aumentó la fuerza contextual del overlay en `pyroclastRuntime.ts`; el GLB 11F sigue siendo la base de las animaciones authored.
- Se conservan los clips GLB existentes, el mixer y el fallback procedural.
- No se ha sustituido el rig ni se ha modificado el skinning de los meshes.

## Límites y siguientes pasos
- Esto es una mejora procedural aditiva sobre los clips existentes; no son clips nuevos horneados desde Blender.
- Los módulos de malla con pesos rígidos siguen moviéndose como piezas rígidas alrededor de sus articulaciones. La deformación muscular continua y el refinamiento de pesos de skinning requieren una fase de rig/skin adicional.
- La simulación física completa del cuerpo y el forcejeo dinámico se implementarán en 11J, después de validar visualmente las sujeciones deterministas de 11I.

## Referencia entregada
- Video original incluido en `docs/references/pyroclast_motion_reference_user_2026-12-27.mp4`.
- Hoja de contacto de fotogramas incluida en `docs/references/pyroclast_motion_reference_contact_sheet.png`.

## Verificación
- `verify:character-grabbing-11i`
- `verify:character-grip-11i2`
- `verify:character-grip-11i3`
- `verify:object-grabbing-11h`
- `verify:hotfix-11g-fast`
- La compilación completa TypeScript/Vite se debe ejecutar tras instalar las dependencias del proyecto.
