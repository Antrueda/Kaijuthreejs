# Etapa 11J.1 — Active Ragdoll híbrido: equilibrio, caídas y recuperación

## Estado
Primera fase del sistema implementada y cubierta por verificaciones de código y pruebas runtime del controlador puro.

## Capacidades
- Impulsos de impacto traducidos a inclinación, velocidad angular y reducción de balance.
- Estabilidad distinta para las seis especies.
- Estados `balanced`, `off_balance`, `falling`, `downed` y `recovering`.
- La caída puede esperar a que el cuerpo toque el suelo antes de marcarse como derribo.
- Recuperación automática y solicitud manual del jugador.
- Postura procedural para cabeza, columna, brazos en brace y piernas flexionadas.
- HUD con estado y porcentaje de equilibrio.
- Recuperación de la IA cuando finaliza la ventana de derribo.

## Jolt opcional
Para Pyroclast/Mecha-Kong en el entorno de laboratorio, Jolt puede sustituir temporalmente el movimiento raíz por una cápsula dinámica con impulso y torque activo de enderezamiento. Al terminar la ventana de física o comenzar la recuperación, se lee la pose y se devuelve al controlador normal.

La configuración continúa siendo opt-in: build de desarrollo, `VITE_ENABLE_JOLT_LAB=true` y `?joltPhysics=lab`.

## Límite técnico explícito
No es todavía un ragdoll de seis cuerpos rígidos o uno por hueso, unidos mediante constraints. La física Jolt usa una cápsula dinámica como proxy corporal; las extremidades visibles reciben una postura procedural. El ragdoll esquelético completo, con joints por articulación y retargeting físico de cada hueso, queda como fase posterior.

## Pruebas del controlador
- Impacto moderado: pierde equilibrio y vuelve a estado balanceado.
- Derribo forzado en el aire: pasa a `falling` y sólo entra a `downed` al tocar suelo.
- Recuperación manual: entra en `recovering` y vuelve a `balanced`.
- Recuperación temporizada: se levanta sin input cuando termina el tiempo de derribo.
