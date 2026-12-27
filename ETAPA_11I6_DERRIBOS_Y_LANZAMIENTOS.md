# Etapa 11I.6 — Derribos y lanzamientos de agarre

## Estado
Implementación integrada en el flujo de combate.

## Acciones disponibles
- Lanzamiento direccional tras el tiempo mínimo de sujeción.
- Elevación de trayectoria mediante dirección arriba/abajo.
- Derribo con golpe fuerte mientras se mantiene al rival.
- Interrupción del agarre si el portador recibe un impacto suficientemente fuerte.
- La IA elige entre lanzamiento y derribo según dificultad.
- El contacto anatómico elegido al iniciar el agarre se conserva para orientar la reacción del derribo.

## Física
El derribo pasa por el pipeline de impacto normal para aplicar daño, knockback, hitstop, efectos del escenario y el impulso del controlador Active Ragdoll. Se evita aplicar dos veces el mismo impulso. El punto de contacto preserva la zona anatómica seleccionada (cabeza, torso, pelvis o extremidades).

## Límites
La animación de levantamiento y el contacto exacto de ambas manos necesitan prueba visual y refinamiento específico de cada rig. La implementación actual resuelve la mecánica y la respuesta de combate; no afirma una animación de doble mano final para todas las especies.
