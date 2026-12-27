# Etapa 10D — Locomoción y combate por especie

## Objetivo

Dar a cada uno de los seis Kaijus un lenguaje corporal reconocible sin cambiar sus parámetros de daño, velocidad, peso o reglas competitivas. La implementación utiliza perfiles de animación procedurales sobre los rigs existentes en Three.js.

## Perfiles implementados

- **Pyroclast:** zancada más lenta y pesada, respiración marcada, oscilación de cola y empuje contundente en ataques.
- **Mecha-Kong:** postura inclinada hacia delante, brazos largos con contralanceo pronunciado y base de piernas más abierta.
- **Bramble Titan:** pasos cortos y firmes, base amplia y mayor inercia corporal durante los ataques.
- **Cyber-Drake:** locomoción más ágil, inclinación hacia delante, cola de equilibrio y alas con amplitud distinta en suelo y aire.
- **Frost Yeti:** pisadas con mayor rebote, zancada poderosa y balanceo amplio de hombros y brazos.
- **Abyss Kraken:** balanceo fluido del torso, brazos ondulantes, cola y apéndices secundarios con mayor amplitud.

## Cambios técnicos

- Añadido `SpeciesAnimationProfile`, con cadencia, zancada, balanceo de brazos, respiración, oscilación del torso, inclinación, movimiento de cola/apéndices y multiplicadores de anticipación/contacto.
- El ciclo de locomoción calcula una intensidad dependiente de la velocidad real del luchador.
- La respiración y el balanceo en reposo se mantienen separados del ciclo de paso.
- El batido de alas del Cyber-Drake distingue entre suelo y vuelo.
- Los multiplicadores de ataque/contacto afectan únicamente a la presentación visual; no modifican daño, knockback ni ventanas de colisión.
- Las animaciones existentes de hitstun, lanzamiento, bloqueo, agarre y estados de borde mantienen prioridad sobre la locomoción normal.

## Verificación

Se amplió `verify:rig-animation` para comprobar perfiles de las seis especies, cadencia y amplitud de locomoción, pose característica del Mecha-Kong, batido de alas, movimiento de apéndices y escalado visual del contacto.

Estas verificaciones son estáticas y de TypeScript. No equivalen a una prueba visual de gameplay ni garantizan la compilación de producción.
