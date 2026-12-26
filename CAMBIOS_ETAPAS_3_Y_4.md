# Kaiju Brawler — etapas 3 y 4

## Etapa 3: cámara dinámica y encuadre
- Se extrajo el cálculo de encuadre a `src/game/camera/dynamicCamera.ts`, como función pura independiente de Three.js.
- El encuadre considera la posición de todos los luchadores vivos, no solo P1 y P2.
- El zoom aumenta con la separación entre luchadores para mantenerlos visibles en FFA y 2v2.
- El punto de enfoque se limita a los límites de explosión de la arena; se evita que el centro de cámara se desplace indefinidamente cuando un luchador se acerca al borde.
- Se mantienen los planos de cámara cinematográficos existentes para introducción, KO, definitiva y victoria.

## Etapa 4: identidad de habilidades
- Se añadió `src/game/combat/kaijuAbilities.ts` con una ficha de habilidad para cada uno de los seis Kaijus.
- Cada ficha centraliza nombre de especial, rol de combate, estilo de definitiva y enfriamiento.
- `performSpecialProjectile` consulta ahora el enfriamiento desde esa ficha.
- Se conservan los proyectiles y efectos visuales existentes; no se reemplazaron por ataques genéricos.

## Balance inicial
- Pyroclast: artillería pesada.
- Mecha-Kong: presión eléctrica.
- Bramble Titan: control de zona.
- Cyber Drake: hostigamiento veloz.
- Frost Yeti: control y defensa.
- Abyss Kraken: alcance y debilitación.

## Verificación
- `dynamicCamera.ts` y `kaijuAbilities.ts` pasan `tsc --noEmit --strict` compilados de forma aislada.
- No se pudo ejecutar una compilación completa del juego porque el proyecto no tiene instaladas sus dependencias (`react`, `three`, etc.).
- Las pruebas de balance y de cámara dentro de una partida siguen pendientes; este paquete no se presenta como una build integral validada.
