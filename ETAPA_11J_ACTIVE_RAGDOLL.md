# Etapa 11J — Active Ragdoll híbrido

## Estado
Primera implementación integrada: controlador determinista de balance y caídas con un proxy físico Jolt opcional para el par de laboratorio Pyroclast / Mecha-Kong.

## Arquitectura
1. `activeRagdoll.ts` recibe impulsos, velocidad, masa, especie y parte impactada.
2. Convierte el impacto a pérdida de equilibrio y velocidad angular de inclinación/rotación.
3. Gestiona cinco modos: `balanced`, `off_balance`, `falling`, `downed` y `recovering`.
4. Si el luchador pierde suficiente equilibrio o recibe un derribo explícito, cae al tocar el suelo.
5. La recuperación puede comenzar automáticamente o por entrada del jugador y mezcla la postura hacia neutral.
6. El resultado alimenta inclinación de torso/cabeza, brace de brazos y flexión de piernas.
7. El HUD expone el equilibrio mientras el personaje está desequilibrado.

## Integración Jolt
- Jolt crea un proxy dinámico de cápsula para ventanas cortas de reacción, con masa/damping ajustados y torque activo de enderezamiento.
- El cuerpo Jolt se libera al terminar la ventana o al entrar en caída/recuperación. La posición y velocidad se devuelven al controlador de juego.
- La función está detrás de la puerta de laboratorio existente (`DEV`, `VITE_ENABLE_JOLT_LAB=true`, `?joltPhysics=lab`) y limitada a los actores player/enemy del test pair.
- El resto de los luchadores utiliza el controlador determinista, sin dependencia de Jolt.

## Alcance honesto
Esta entrega es un **Active Ragdoll híbrido de primera fase**, no un esqueleto completo de cuerpos rígidos unidos por constraints. Jolt simula un proxy corporal único mientras las extremidades visibles reciben una pose procedural derivada del balance y del impacto. Un ragdoll esquelético completo requeriría cuerpos por hueso, joints, límites articulares, colisiones filtradas y retargeting de la pose física al rig; eso queda como trabajo posterior y no se declara terminado aquí.

## Estados y controles
- `KNOCKED_DOWN`: el personaje queda derribado y no recibe locomoción normal.
- `GETTING_UP`: mezcla la postura de recuperación y bloquea acciones hasta completar la transición.
- El jugador puede solicitar recuperación con salto, guardia o recuperación cuando está derribado.
- La IA espera a la ventana final del tiempo derribado antes de iniciar la recuperación.

## Validación requerida
Probar impactos laterales, frontales y en piernas/cabeza; caída desde el aire; derribo por agarre; recuperación manual/automática; ring-out durante una reacción; y alternancia Jolt/fallback. La integración Jolt sigue siendo experimental y debe probarse sólo con la puerta de laboratorio habilitada.
