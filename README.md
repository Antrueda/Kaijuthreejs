# Etapa 13 — Plantel completo 6/6 GLB/PBR, animaciones únicas por especie, Jolt 1v1 total y exportador JSON

- **Plantel completo con GLB + PBR (40 huesos, 31 clips únicos por especie = 186 clips)**: `pyroclast` (11F), `mecha_kong` (13A), `frost_yeti` (13B), `bramble_titan` (13C), `cyber_drake` (13D) y `abyss_kraken` (13E).
- **Animaciones propias por especie**: `scripts/build-kaiju-stage13.mjs` hornea coreografías únicas (golpe de pecho de Mecha-Kong, aullido y balanceo ártico de Yeti Glacial, paso enraizado de Bramble Titan, aleteo de plasma de Cyber-Drake y ondulación abisal de Kraken Abisal), más perfiles aditivos dedicados en `src/game/animation/productionGlbRuntime.ts`.
- **Física Jolt 11J en 1v1 para los 6 Kaiju**: el laboratorio híbrido (`VITE_ENABLE_JOLT_LAB=true` + `?joltPhysics=lab`) ahora admite cualquier duelo 1v1 del plantel, manteniendo fallback determinista automático.
- **Exportación JSON para migración**: nueva pestaña **Ajustes → Datos JSON** (`src/game/exportGameData.ts`) para descargar un paquete estructurado con especies, arenas, movimientos, manifiestos GLB/PBR, constantes de combate y progreso local.
- **Documentación técnica unificada**: [`GUIA_MIGRACION_MOTOR_KAIJUBRAWLER.md`](./GUIA_MIGRACION_MOTOR_KAIJUBRAWLER.md).

# Etapa 12 — Pipeline GLB/PBR para Mecha-Kong y Yeti Glacial + Jolt ampliado + Guía de migración

- **Mecha-Kong (12A)** (`public/assets/kaiju/mecha_kong/mecha_kong_runtime.glb`): modelo glTF 2.0 con esqueleto de 40 huesos, texturas PBR empaquetadas (armadura gunmetal cepillada, chasis hidráulico, normal/roughness/metallic/emissive) y 31 clips de animación integrados en tiempo de ejecución (`src/game/animation/productionGlbRuntime.ts`).
- **Yeti Glacial (12B)** (`public/assets/kaiju/frost_yeti/frost_yeti_runtime.glb`): modelo glTF 2.0 con pelaje nevado PBR en capas, cristal glacial emisivo, esqueleto de 40 huesos y 31 clips de animación.
- **Generador reproducible**: `node scripts/build-kaiju-stage12.mjs`.
- **Física Jolt 11J ampliada**: el laboratorio híbrido (`VITE_ENABLE_JOLT_LAB=true` + `?joltPhysics=lab`) ahora soporta cualquier par entre `pyroclast`, `mecha_kong` y `frost_yeti`.
- **Documentación técnica unificada**: consulta [`GUIA_MIGRACION_MOTOR_KAIJUBRAWLER.md`](./GUIA_MIGRACION_MOTOR_KAIJUBRAWLER.md) para arquitectura, esquemas de datos, fórmulas de combate, pipeline GLB/PBR y mapeo a Unity, Godot 4 y Unreal Engine 5.

# Hotfix 11I + 11J — Forcejeo y Active Ragdoll híbrido

- 11I incorpora forcejeo, resistencia ponderada por especie/peso, escapes, brace del atacante, interrupciones por impacto, lanzamiento direccional y derribo con contacto anatómico conservado.
- 11J incorpora balance activo, pérdida de equilibrio, caída, estado derribado y recuperación manual/automática. Jolt puede usar un proxy dinámico de cápsula durante ventanas cortas en los pares de laboratorio (`pyroclast`, `mecha_kong`, `frost_yeti`); el resto mantiene el fallback determinista.
- Verificación: `npm run verify:stage-11ij` (requiere `npm ci`).
- Documentación: `ETAPA_11I_CIERRE_MECANICO.md`, `ETAPA_11I5_FORCEJEO_RESISTENCIA.md`, `ETAPA_11I6_DERRIBOS_Y_LANZAMIENTOS.md`, `ETAPA_11J1_ACTIVE_RAGDOLL_HIBRIDO.md` y `ETAPA_11J_ACTIVE_RAGDOLL.md`.
- El Active Ragdoll 11J es híbrido en esta fase: proxy dinámico Jolt de cápsula para el par de laboratorio y controlador determinista/procedural para el resto; todavía no es un esqueleto completamente articulado por constraints.

# Hotfix 11I.3 — Proximidad de agarre y movimiento de Pyroclast

- Se ajusta la distancia de adquisición y el cálculo del contacto local con escala de root.
- El tether clásico mantiene sincronizados el punto anatómico y el root visible.
- La unión dinámica Jolt de personajes queda aplazada a 11J Active Ragdoll; agarre Jolt de objetos sigue disponible.
- Se refuerzan marcha, carrera baja, salto, aterrizaje, golpes y reacciones con una capa aditiva sobre el GLB 11F.
- Verificación disponible: `npm run verify:stage-11i3`.
- Video guía del movimiento de Pyroclast incluido en `docs/references/pyroclast_motion_reference_user_2026-12-27.mp4`.

# Kaiju Brawler

Juego de lucha 3D desarrollado con React, TypeScript, Three.js y Vite.

## Requisitos

- Node.js 20 o superior (recomendado).
- Navegador moderno con soporte para WebGL 2.

## Ejecutar en local

1. Instala dependencias limpias usando el lockfile:

   ```bash
   npm ci
   ```

2. Inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

3. Abre la URL local que muestre Vite en la terminal.

## Comprobaciones

- `npm run lint` ejecuta TypeScript sin emitir archivos.
- `npm run verify:balance` verifica los perfiles de habilidades.
- `npm run verify:stability` verifica las protecciones de rendimiento y Kill Cam.
- `npm run build` genera la versión de producción.

No se requiere `GEMINI_API_KEY` para ejecutar el juego: el proyecto no usa una integración de Gemini en tiempo de ejecución.


## Rendimiento y cámaras cinematográficas

El motor incorpora calidad adaptativa: cuando detecta una caída sostenida de rendimiento reduce los límites de efectos secundarios y puede restaurarlos gradualmente cuando el rendimiento se estabiliza. También registra en consola diagnósticos de errores de ejecución y pérdida del contexto WebGL.

En FFA y 2v2, los impactos fuertes pueden activar Kill Cam cuando quedan dos luchadores vivos. El KO que decide el combate utiliza una secuencia final más larga. En 1v1 se conserva la cámara de KO existente y se destaca el KO definitivo.


## Multijugador y claridad visual

- En 2v2, los impactos fuertes usan acentos visuales por equipo: azul para equipo 0 y naranja para equipo 1.
- Se conserva la comprobación de hostilidad para evitar daño entre aliados.
- La Kill Cam final abre el encuadre para incluir a los supervivientes, en lugar de quedarse únicamente en el punto del impacto.
- `npm run verify:multiplayer-vfx` comprueba estas reglas y los límites visuales y de audio.

## Multijugador online

«Jugar online» crea una sala de dos jugadores con un código y un enlace (`?sala=CÓDIGO`). Los navegadores se encuentran a través del servidor público de PeerJS y después se hablan directamente.

- Los dos ordenadores calculan la misma pelea a 60 pasos por segundo a partir de los mismos controles (`src/game/net/lockstep.ts`). Cada pulsación tarda unos pasos en hacer efecto, según la conexión.
- Todo lo aleatorio que cambie la pelea debe usar `this.simRandom()`, nunca `Math.random()`, y no puede depender de la calidad gráfica, la cámara ni el reloj. Si no, las dos pantallas se separan y el combate se interrumpe.
- Los dos jugadores necesitan el mismo código del juego (`src`), aunque cada uno lo haya compilado en su ordenador.
- `npm run verify:online` prueba el intercambio con retardo y pérdidas. `VITE_PEER_SERVER=host:puerto` usa otro servidor de encuentro, por ejemplo uno local del paquete `peer`.
- Hay redes que no dejan conectar directamente a dos jugadores. Para ellas hace falta un servidor intermedio (TURN), que se indica al compilar con `VITE_TURN_URLS` (separadas por comas), `VITE_TURN_USERNAME` y `VITE_TURN_CREDENTIAL`. Los tres quedan visibles en la página publicada: usa una cuenta gratuita con límite, nunca una de pago. Con `VITE_ICE_URL` el juego pide antes un acceso temporal al programa de `server/turn-worker.js` (Cloudflare Workers), y los otros tres quedan de reserva.

### Salas locales

`npm run sala` compila el juego y lo sirve desde tu ordenador (`server/local-rooms.mjs`). Todo lo que se dicen los dos jugadores pasa por él, sin salir a internet.

1. Ejecuta `npm run sala` y, si Windows lo pregunta, permite Node en redes privadas. Se abre el juego con la dirección de tu red.
2. «Jugar online» > «Crear sala», y abre ese enlace en el otro equipo, conectado a la misma red.

Para jugar con alguien de otra casa sin el servidor público, deja `npm run sala` abierto y ejecuta en otra ventana `cloudflared tunnel --url http://localhost:3000`. Los dos abrís la dirección que termina en `trycloudflare.com`. Cualquiera que tenga esa dirección puede entrar mientras siga abierto.

## Calidad audiovisual adaptativa

Los niveles de calidad ajustan la cantidad de partículas, humo y escombros; el heat haze se omite en el nivel más bajo. También se adapta la resolución interna del renderer y se desactivan las sombras dinámicas en calidad mínima. Los sonidos de impacto simultáneos están limitados a ocho voces para evitar una acumulación excesiva durante combates con varios jugadores.

## Etapa 10B — Rigs y animación de criaturas

- Los seis rigs incluyen un pivote de cabeza para contrarreacciones expresivas.
- Se añadió movimiento secundario procedural configurable por grupo para apéndices, cola y tentáculos.
- Frost Yeti incorpora mechones en brazos y piernas; Abyss Kraken incorpora tentáculos curvos con ventosas; Bramble Titan incorpora enredaderas y espinas; Mecha-Kong incorpora dedos mecánicos; Pyroclast y Cyber-Drake reciben placas adicionales.
- Las reacciones de impacto incluyen contramovimiento de cabeza y apertura de brazos en hitstun/lanzamiento.
- Ejecuta `npm run verify:rig-animation` para las comprobaciones estáticas de esta iteración.
- Consulta `ETAPA_10B_RIGS_PELAJE_Y_REACCIONES.md` para alcance y limitaciones.


## Etapa 10C — Animación cinematográfica y articulación facial

- Los seis Kaijus incorporan mandíbulas independientes con aperturas vinculadas a rugidos, ataques pesados y estados de daño.
- Abyss Kraken utiliza tentáculos frontales jerárquicos de tres segmentos con ventosas y oscilación por articulación.
- Los ataques incluyen una curva procedural de anticipación, acento de contacto y recuperación corporal.
- `npm run verify:rig-animation` ahora cubre 21 comprobaciones estáticas de rigs, mandíbula, tentáculos y fase de ataque.
- Consulta `ETAPA_10C_ANIMACION_CINEMATICA.md` para el detalle y las limitaciones de compilación/pruebas visuales.

## Etapa 10D — Locomoción y combate por especie

- Se definieron seis perfiles de animación que diferencian cadencia, longitud de zancada, balanceo de brazos, rebote, respiración, inclinación e inercia.
- Mecha-Kong conserva una postura de nudillos; Bramble Titan usa pasos más cortos y base amplia; Frost Yeti acentúa las pisadas; Pyroclast enfatiza el peso y la cola; Cyber-Drake adapta sus alas al suelo y al vuelo; Abyss Kraken acentúa el balanceo fluido de sus apéndices.
- El acento visual de anticipación y contacto se escala por especie sin alterar daño, knockback ni ventanas de colisión.
- `npm run verify:rig-animation` cubre ahora 31 comprobaciones estáticas; `npm run verify:animation-10d` ejecuta el mismo conjunto para esta entrega.
- Consulta `ETAPA_10D_LOCOMOCION_Y_COMBATE_POR_ESPECIE.md` para el alcance y las limitaciones de validación.

## Etapa 10E — Expresiones faciales y personalidad

- Los seis Kaijus incorporan lentes oculares emisivas independientes con una paleta facial adaptada a su concept art.
- Se añadieron dos pivotes de cejas por personaje para expresar agresividad, provocación, dolor, defensa y victoria.
- Los ojos ejecutan parpadeos procedurales, entrecierre por stagger y cierre reflejo al recibir impactos.
- La intensidad y el color ocular reaccionan a ataques, defensa, daño y celebración; la mandíbula acompaña el rugido de victoria.
- Las expresiones son procedurales y de bajo coste, sin alterar daño, knockback ni reglas del combate.
- Ejecuta `npm run verify:expressions-10e` para las 16 comprobaciones estáticas específicas de esta entrega.
- Consulta `ETAPA_10E_EXPRESIONES_FACIALES.md` para alcance, detalles y limitaciones.


## Etapa 10F — Reacciones físicas y recuperación

- `src/game/combat/impactReaction.ts` define zonas visuales para cabeza, torso y zona inferior.
- Las reacciones asimétricas de cabeza, torso y piernas se amortiguan según la fuerza del impacto; los aterrizajes fuertes agregan una pose breve de apoyo.
- `npm run verify:impact-reactions-10f` verifica la integración de las 14 comprobaciones estáticas de esta fase.

## Etapa 10G — Contacto anatómico y hit volumes

- `src/game/combat/impactContact.ts` incorpora hit volumes elipsoidales para cabeza, torso y zona inferior, con ajustes de escala por especie.
- Los ataques cuerpo a cuerpo validan su alcance contra la superficie anatómica; los proyectiles realizan una preselección económica y una segunda validación contra los hurt volumes.
- Los contactos entregan posición mundial, normal, zona y lateralidad a `applyKaijuHit`; sparks, daño flotante y Kill Cam aprovechan el punto calculado.
- Los uppercuts, barridos y meteor distinguen la altura de su volumen de ataque. El sistema también recibe los orígenes de habilidades físicas y ataques pesados.
- `npm run verify:impact-contact-10g` ejecuta pruebas geométricas y de integración.
- Los hurt volumes son aproximaciones elipsoidales, no colisiones por triángulo ni simulación de física blanda. Consulta `ETAPA_10G_CONTACTO_ANATOMICO_Y_HIT_VOLUMES.md` para el alcance y las limitaciones.

## Etapa 10H — Depuración visual de colisiones

Pulsa **F3** durante la partida para mostrar u ocultar los volúmenes anatómicos aproximados (cabeza verde, torso ámbar y zona inferior azul). Los impactos muestran brevemente su punto de contacto y la normal de superficie. Consulta `ETAPA_10H_DEPURACION_VISUAL_COLISIONES.md` para detalles y limitaciones.

## Etapa 10I — Hurtboxes anatómicos por especie

- Los volúmenes de contacto siguen los pivotes animados de cabeza, brazos y piernas de cada Kaiju, con perfiles de tamaño diferenciados por especie.
- Se agregaron volúmenes específicos para cola, alas y tentáculos. Cyber-Drake distingue las dos alas; Abyss Kraken expone los segmentos de sus cuatro cadenas tentaculares.
- Los contactos ahora devuelven `part` además de la zona general y conservan posición, normal y lateralidad. Las zonas existentes mantienen compatibilidad con las reacciones de 10F.
- F3 muestra los hurtboxes dinámicos en su posición, rotación y escala actuales.
- Ejecuta `npm run verify:anatomical-hurtboxes-10i` para 16 comprobaciones geométricas/de integración.
- Consulta `ETAPA_10I_HURTBOXES_ANATOMICOS_POR_ESPECIE.md` para alcance y limitaciones.


## Etapa 10J — Reacciones anatómicas por parte

- Los contactos conservan `part` y `partIndex` hasta el cue de reacción, de modo que el motor sabe si recibió el impacto un brazo concreto, una pierna, la cola, un ala o un segmento tentacular del Kraken.
- La respuesta visual se aplica al pivote anatómico correspondiente: brazo/pierna izquierda o derecha, cola, piezas de ala izquierda/derecha y articulación concreta de la cadena tentacular.
- Cabeza, torso y pelvis mantienen reacciones locales compatibles con las zonas generales de 10F. La intensidad utiliza el envelope amortiguado existente.
- Las reacciones son visuales: no modifican daño, knockback, velocidad de lanzamiento, invulnerabilidad ni permisos de recuperación.
- Ejecuta `npm run verify:anatomical-reactions-10j` para las comprobaciones geométricas, de propagación del índice y de integración.
- Consulta `ETAPA_10J_REACCIONES_ANATOMICAS_POR_PARTE.md` para alcance, verificaciones y limitaciones.


## Etapa 10K — Deformación corporal dinámica

- `src/game/combat/impactDeformation.ts` aplica compresión, expansión, torsión y micro-vibración localizada sobre mallas de superficie del torso, pelvis, cabeza, brazos, piernas, cola, alas y tentáculos.
- Los factores se seleccionan por parte anatómica y lateralidad; en Abyss Kraken la deformación se concentra en el segmento tentacular golpeado y se propaga suavemente a su vecino de la misma cadena.
- El envelope es exponencial y reversible: cada malla vuelve a su escala, rotación y posición de origen. Los pivotes del rig usados por las hurtboxes no se escalan, por lo que la deformación no altera colisiones, daño ni knockback.
- `npm run verify:impact-deformation-10k` ejecuta pruebas funcionales e integración de esta fase.
- Consulta `ETAPA_10K_DEFORMACION_CORPORAL_DINAMICA.md` para alcance, verificaciones y limitaciones.

## Etapa 10L — Movimiento secundario de superficies

- Los mechones seleccionados del Frost Yeti usan pivotes individuales limitados y responden a locomoción, ataque e impacto; no se simula cada fibra.
- Las placas seleccionadas de Pyroclast y Cyber-Drake reciben una oscilación sutil; las enredaderas del Bramble Titan tienen movimiento de seguimiento, y los segmentos del Kraken conservan su animación independiente.
- `src/game/combat/secondaryMotion.ts` calcula una respuesta determinista y acotada según tipo de superficie, marcha, ataque, impacto y calidad adaptativa.
- Ejecuta `npm run verify:secondary-motion-10l` para verificar amplitudes e integración.

## Etapa 10M — Integración visual y calidad adaptativa

- `src/game/render/visualQuality.ts` centraliza perfiles de resolución, tamaño/tipo de sombras, densidad de efectos, movimiento secundario y reflejos.
- La calidad adaptativa ajusta pixel ratio y mapas de sombra (512/1024/2048), y escala reflejos y luz de contorno de los Kaijus sin perder sus intensidades base.
- La calidad de movimiento secundario y efectos se reduce en hardware/software GL limitado, manteniendo la lógica de combate intacta.
- Ejecuta `npm run verify:visual-quality-10m` para comprobar los perfiles y su integración.

## Etapa 10N — Verificación final y cierre de transformación

- `npm run verify:stage-10` ejecuta TypeScript y todas las suites de verificación de las etapas 10A–10M disponibles en el proyecto.
- Las suites cubren balance, estabilidad, multijugador/VFX, rigs, expresiones, reacciones, contacto, depuración, hurtboxes, deformación, movimiento secundario y calidad visual.
- Estas pruebas son de tipo estático y pruebas deterministas de módulos; no sustituyen una validación visual/manual en navegador, partidas de cuatro jugadores o perfilado en hardware objetivo.
- La compilación de producción se debe confirmar por separado mediante `npm run build`.

## Etapa 11A — Primer modelo de producción de Pyroclast

- Pyroclast usa ahora una anatomía procedural de producción en `src/game/models/pyroclastProduction.ts`: torso reptiliano orgánico, cráneo y hocico, mandíbula, hombros acorazados, extremidades musculosas, pies con garras, placas, grietas emisivas, espinas dorsales y cola segmentada.
- La geometría se integra bajo los pivotes compartidos del rig, por lo que mantiene la compatibilidad con animación, hurtboxes, reacciones y deformación de la Etapa 10.
- Asset GLB de trabajo: `public/assets/kaiju/pyroclast/pyroclast_stage11a_blockout.glb` (166 mallas nombradas, 4 materiales PBR, Y-up y frente +Z). Es un blockout no riggeado, pensado para revisión y trabajo posterior en Blender.
- Referencia del usuario conservada en `docs/references/pyroclast_official_concept_reference.webp`.
- El manifiesto `src/game/models/productionAssetManifest.ts` registra la ruta del GLB para su integración posterior. La 11A se conserva como blockout de referencia; el runtime actual carga el GLB riggeado de 11E, mientras este primer asset sigue disponible para edición.
- `scripts/models/generate_pyroclast_11a.py` reproduce el GLB con `trimesh` y `numpy` como dependencias de herramientas, no de la aplicación.
- Ejecuta `npm run verify:stage-11a` para TypeScript, las 13 suites de regresión de Etapa 10 y las validaciones del GLB/runtime de Pyroclast.
- Alcance honesto: 11A entrega un blockout de alta densidad y una versión procedural orgánica activa en juego; no es todavía un esculpido final con retopología, UV/maps finales, armature skinned ni animaciones exportadas.

## Etapa 11B — Materiales PBR de Pyroclast

- Se generaron siete mapas PBR tileables de 1024 × 1024 para piel de obsidiana y placas de basalto: albedo, normal, roughness y emisividad selectiva de fisuras de magma.
- Los materiales activos del Pyroclast procedural cargan estos mapas mediante un `TextureLoader` compartido; albedo/emissive usan espacio sRGB y normal/roughness espacio de datos. `createClearcoatFlakeMaterial` acepta `emissiveMap`.
- Nuevo GLB independiente: `public/assets/kaiju/pyroclast/pyroclast_stage11b_textured.glb`, con 166 piezas semánticas, UVs y siete imágenes PBR incrustadas. La versión 11A se conserva sin sobrescribir.
- `scripts/models/generate_pyroclast_11b.py` reproduce mapas y GLB. `npm run verify:model-11b` valida UVs, texturas, materiales y conexión runtime; `npm run verify:stage-11b` integra lint, suites de Etapa 10 y verificaciones 11A/11B.
- Alcance: material PBR aplicado al modelo procedural en runtime y GLB texturizado para Blender. Todavía no es una malla final esculpida/retopologizada ni riggeada; la carga GLB definitiva depende de 11C/11E. La compilación Vite no se pudo validar en este entorno por el módulo nativo opcional de Rollup ausente.

## Etapa 11C — Armature y skinning de Pyroclast

- `public/assets/kaiju/pyroclast/pyroclast_stage11c_rigged.glb` incorpora un skin glTF 2.0 con 40 joints semánticos y 166 piezas ligadas.
- Las piezas modulares se ligan rígidamente a su joint; el torso principal usa pesos suaves de dos articulaciones a lo largo de la columna.
- `src/game/models/pyroclastRigDefinition.ts` mantiene el contrato de nombres para la futura integración del armature con los canales de animación de Three.js.
- El asset está preparado para inspección/refinamiento en Blender, pero no incluye aún weight painting final ni clips de animación. La integración GLB se completa en 11E; los pivotes procedurales se conservan como referencia de combate y fallback.
- Ejecuta `npm run verify:model-11c` para validar skin, pesos e inverse bind matrices; `npm run verify:stage-11c` ejecuta lint, regresiones de Etapa 10 y verificaciones de los assets 11A–11C.

## Etapa 11D — Actuación y animación cinematográfica de Pyroclast

- `src/game/animation/pyroclastCinematic.ts` agrega una capa de actuación específica sobre el combate actual: marcha asimétrica con fases de apoyo y elevación, desfase de brazos, contrarrotación de pecho/cadera, contramovimiento de cabeza y cola, y ataques con anticipación, impulso, follow-through y asentamiento distintos por tipo.
- Se preparó `public/assets/kaiju/pyroclast/pyroclast_stage11d_animated.glb`, con ocho clips y 111 canales sobre el armature de 40 joints de 11C: idle de amenaza, marcha pesada, sprint, rugido, golpe pesado, zarpazo cruzado, uppercut y barrido de cola.
- `scripts/models/animate_pyroclast_11d.py` regenera el GLB animado a partir del rig 11C; `src/game/models/pyroclastAnimationManifest.ts` registra nombres, duración y loop de los clips.
- La capa procedural 11D quedó como base de actuación; el playback directo de clips GLB y el traspaso del combat state machine se completan en 11E.
- Ejecuta `npm run verify:model-11d` para validar clips, canales, quaternions, tiempos y loops; `npm run verify:stage-11d` ejecuta lint, suites de Etapa 10 y validaciones de assets 11A–11D.
- La compilación Vite quedó pendiente en este entorno: el binario no tiene permiso de ejecución y falta el optional native package `@rollup/rollup-linux-x64-gnu@4.71.1`. Las pruebas de TypeScript y regresión sí pasan.
- Consulta `ETAPA_11D_ANIMACION_CINEMATICA_PYROCLAST.md` para detalle y límites.

## Etapa 11E — Integración de Pyroclast en combate

- El motor carga `public/assets/kaiju/pyroclast/pyroclast_stage11e_runtime.glb` mediante `GLTFLoader`, clona el skeleton por instancia y reproduce sus 17 clips mediante `AnimationMixer`. Los meshes procedurales se conservan como fallback de carga y los pivotes de combate/hurtboxes siguen sincronizados con el armature.
- La librería contiene idle, marcha pesada, sprint, rugido, cuatro ataques, despegue/aéreo/aterrizaje de salto, cuatro direcciones de esquiva y dos reacciones de impacto.
- Se redujeron las excursiones extremas de las pistas 11D y se añadieron compensaciones de hombro, antebrazo y mano para que pelvis, columna, pecho y extremidades se lean como cadenas cinemáticas conectadas. Los crossfades usan duraciones adaptadas al clip y no aplican warping de tiempo.
- Salto y doble salto generan un evento de secuencia para volver a disparar el despegue; la fase aérea y el aterrizaje cambian según el contacto con el suelo. Las esquivas seleccionan clips de izquierda/derecha/adelante/atrás de acuerdo con la dirección de entrada; sin dirección evaden hacia atrás.
- Correr: mantener `C` para P1, `Num 8` para P2, L3 en mando, o el botón «Correr» en pantalla táctil. Las teclas se pueden reasignar en Ajustes. El sprint sube la velocidad de Pyroclast a 1.52× su marcha base y la de otras especies a 1.36× mientras exista dirección de movimiento.
- `npm run verify:stage-11e` ejecuta TypeScript, las 13 suites de regresión de Etapa 10 y las verificaciones GLB/runtime 11A–11E.
- Límite de validación: las verificaciones de datos y TypeScript pasan, pero no sustituyen una prueba visual/manual en navegador, un playtest de cuatro jugadores o perfilado en hardware objetivo. La compilación Vite no pudo ejecutarse en este entorno por la dependencia nativa opcional ausente `@rollup/rollup-linux-x64-gnu`.

## Pyroclast — Ajuste de personalidad de animación 11E

La pasada de animación 11E añade una capa aditiva de movimiento conectado a la malla GLB: locomoción sincronizada, contrarrotación del torso, cadena de extremidades, movimiento de cola, salto/aterrizaje, ataques diferenciados, habilidades especiales y agarre/sujeción. La capa es visual y no altera física ni colisiones.

Validación: `npm run verify:stage-11e`. Ver detalles y limitaciones en `ETAPA_11E_AJUSTE_PERSONALIDAD_ANIMACIONES.md`.


### Revisión 11F — coherencia de animación de Pyroclast

- El análisis comparativo con Mecha-Kong identificó doble conducción de articulaciones, acumulación de overlays y una conversión doble de las rotaciones de 14 clips adicionales.
- El runtime limita el movimiento procedural a articulaciones no conducidas por clips activos y sus cadenas padre; recupera primero la pose del mixer y avanza el mixer una sola vez.
- Los clips de agarre, carga, lanzamiento, habilidades especiales y recuperación quedan asociados a sus estados de combate; se conserva la fase de marcha y se actualiza su cadencia sin reiniciar el ciclo.
- La generación GLB convierte los ángulos authored a quaternion una sola vez. La suite 11F ahora verifica el movimiento rotacional real de cada clip, además de estructura, loops y articulaciones.
- El squash del modelo skinned se modera al 72% de los valores visuales de física para evitar deformaciones excesivas.
- Verifica con `npm run verify:stage-11f`. Estas suites son automatizadas/estructurales y no sustituyen una prueba visual de gameplay.


## Etapa 11G — Prototipo Jolt Physics

Se añadió una capa Jolt Physics opcional y de carga diferida para probar agarres de personaje y objetos físicos con Pyroclast y Mecha-Kong en 1v1. Por seguridad queda desactivada por defecto: solo se inicializa al abrir la app con `VITE_ENABLE_JOLT_LAB=true` y `?joltPhysics=lab` en modo desarrollo; sin ambas condiciones se mantienen los agarres clásicos. Los golpes ligeros/medios pueden sacudir al personaje sujetado sin romper la unión; los golpes fuertes liberan el agarre. Los objetos sostenidos reciben oscilación física en impactos menores y se sueltan en impactos fuertes. Si el módulo WASM no carga, el juego conserva el sistema clásico de agarres. La simulación usa paso fijo, un subpaso como máximo, solo avanza con un agarre/objeto activo y desactiva el prototipo ante errores de runtime. Las restricciones usan puntos `RVec3` coincidentes en WorldSpace para evitar correcciones violentas. El sistema de daño/stock del motor sigue siendo la autoridad. No es todavía un Active Ragdoll completo ni una implementación de Euphoria.

Para instalar y validar esta fase: `npm install`, `npm run lint`, `npm run verify:physics-11g-hotfix`, `npm run verify:animation-polish-11g`, `npm run verify:stage-11g-hotfix` y `npm run build`. Para probar Jolt solo en laboratorio, inicia Vite con `VITE_ENABLE_JOLT_LAB=true` y añade `?joltPhysics=lab` a la URL. No actives esta variable en partidas normales ni builds de producción. La prueba física debe verificarse visualmente en navegador antes de ampliar el sistema a los otros cuatro Kaijus.


## Solución de problemas: importación de Jolt (Etapa 11G)

Jolt se importa de forma diferida desde la entrada principal oficial (`jolt-physics`), que selecciona la compilación WASM compat. Si Vite informa que no puede resolver el módulo, comprueba primero que instalaste las dependencias desde la carpeta raíz del proyecto: ejecuta `npm install` (o `npm ci` para respetar exactamente `package-lock.json`) y reinicia el servidor de desarrollo. Después ejecuta `npm ls jolt-physics`; debe mostrar `jolt-physics@1.1.2`, y debe existir `node_modules/jolt-physics/package.json`. Si el paquete no aparece, ejecuta `npm install jolt-physics@1.1.2` y vuelve a iniciar Vite. Si el error persiste, elimina `node_modules` y ejecuta `npm ci` para reconstruir la instalación desde el lockfile.


### Hotfix de estabilidad de agarres y animación

El solver Jolt queda protegido por doble habilitación: solo un servidor Vite de desarrollo con `VITE_ENABLE_JOLT_LAB=true` y la URL `?joltPhysics=lab` puede inicializarlo. El parámetro de URL por sí solo ya no activa el solver. En el modo normal, el juego usa los agarres clásicos y la roca se sincroniza visualmente con la mano cada frame. Jolt se limita a un paso fijo por frame, libera handles temporales de formas, limita impulsos y abandona una unión si el ancla se teletransporta. Estas protecciones reducen los riesgos del prototipo, pero no sustituyen una prueba física real en navegador.

El overlay secundario de Pyroclast ahora usa pesos contextuales más visibles y amortiguados al cambiar de estado. La pose base del GLB se restaura antes de evaluar el mixer y el overlay se reconstruye desde esa pose en cada frame para evitar acumulación.


## Etapa 11H — Agarre de objetos

- `src/game/combat/objectGrabbing.ts` define perfiles de palma y cuatro contactos de dedos para las seis especies, con alcance y dimensiones de agarre.
- La recogida valida el alcance antes de consumir el fragmento. Desde el hotfix 11H.5, Pyroclast transporta la roca desde un socket animado en `Chest` con offset lateral afinado a `X=0.18`; los Kaijus procedurales mantienen el estilo elevado en el eje central de `bodyGroup`.
- El lanzamiento se origina en la posición mundial exacta de la malla visible, evitando saltos al soltar. La simulación Jolt del escombro permanece separada del anclaje visual clásico; el laboratorio Jolt sigue opcional.
- `npm run verify:object-grabbing-11h` ejecuta nueve comprobaciones específicas; `npm run verify:hotfix-11h4` repite esta suite.
- Consulta `ETAPA_11H_AGARRE_DE_OBJETOS.md` y `HOTFIX_11H4_ANCLAJE_CENTRADO_MULTIRIG.md` para alcance, criterios y limitaciones. La suite estática 11H/11G/11F/Etapa 10 pasó; lint/build y validación visual siguen pendientes porque `npm ci` agotó el tiempo disponible en este entorno.


## Hotfix 11H.5 — Microcentrado visual

Tras la prueba visual de 11H.4, el escombro se observó todavía ligeramente a la derecha del eje del torso de Pyroclast. Se mantiene el socket `Chest` y se reduce únicamente el offset local X de `0.38` a `0.18`, tanto en la recogida inicial como en el seguimiento. Altura, profundidad, orientación, lógica de lanzamiento y anclaje centrado de Kaijus antiguos permanecen sin cambios. Ver `HOTFIX_11H5_MICROCENTRADO_PYROCLAST.md`.

## Estado actual del proyecto — 11H / 11I

- **11H — Agarre de objetos:** aceptada visualmente por el usuario en 11H.5. Ver `ETAPA_11H_CIERRE_Y_VERIFICACION.md`.
- **11I.1 — Detección y selección de adversario:** implementada como primera subetapa; perfiles por especie, cono frontal, alcance, exclusión de estados no agarrables y registro del contacto anatómico. Ver `ETAPA_11I_DETECCION_Y_SELECCION.md`.
- **11I.2 — Contacto anatómico y articulación visual:** implementada en la base de código; el punto corporal local queda unido a la palma animada y Pyroclast recibe articulación aditiva de agarre/forcejeo e impactos. Ver `ETAPA_11I2_CONTACTO_ANATOMICO_ARTICULACION.md` y `HOTFIX_11I2_CONTACTO_Y_ARTICULACION.md`.
- La validación visual de 11I.2 y la compilación TypeScript/Vite siguen pendientes. Las suites estáticas y geométricas específicas pasan, pero no sustituyen una prueba de gameplay en navegador.

## Etapa 11I.4 — Agarre orgánico y movimiento de Pyroclast

- El punto de agarre usa la superficie de la palma de `Hand.R` y se conserva en coordenadas locales de `bodyGroup` del objetivo. El tether clásico se recalcula después de actualizar las poses visibles de ambos luchadores.
- El runtime utiliza `pyroclast_stage11f_11i4_flexible.glb`, derivado del GLB original 11F. Se suavizaron pesos de 18 volúmenes musculares/articulados (pelvis, espalda, hombros, brazos, piernas y cola); placas, espinas y garras conservan pesos rígidos.
- La marcha/carrera y el salto/aterrizaje continúan usando la cadena cinemática aditiva de 11I.3, ahora apoyada por skinning más suave.
- El lanzamiento de escombro tiene anticipación, elevación, impulso y follow-through. La roca sigue el punto medio de las manos animadas y se libera al 72% del movimiento desde su posición mundial visible.
- Las referencias aportadas para marcha, salto y lanzamiento están guardadas en `docs/references/`.
- Ejecuta `npm run verify:stage-11i4` para validar detección, contacto, proximidad, agarre de objetos, skinning, animación, Jolt opcional y regresiones relacionadas.
- Ver `ETAPA_11I4_AGARRE_ORGANICO_Y_MOVIMIENTO_PYROCLAST.md` y `HOTFIX_11I4_AGARRE_ORGANICO_Y_MOVIMIENTO.md`. Las suites específicas pasan, pero el lint/build y la prueba visual en navegador siguen pendientes: `npm ci` no pudo terminar en el entorno de trabajo. El refinamiento de pesos no es un Active Ragdoll ni un sistema de músculos dinámicos; eso se reserva a 11J.
