# Guía Técnica Unificada de Migración de Motor — KaijuBrawler (hasta Etapa 13)

> Documento maestro en español para comprender la arquitectura completa de **KaijuBrawler** y migrar su jugabilidad, física, animación, pipeline GLB/PBR, interfaz y audio a **Unity**, **Godot 4** o **Unreal Engine 5**.

---

## 1. Resumen Ejecutivo y Matriz de Funcionalidades

**KaijuBrawler** es un *arena brawler* 3D en tercera persona estilo *Kaiju / Smash Bros. en arena cerrada con ring-out*. Está implementado sobre **React 18.3.1 + Vite 6.0.5 + TypeScript 5.7.2 + Three.js 0.172.0 + Tailwind CSS v4 + Jolt Physics 1.1.2 (WASM híbrido opcional)**.

| Categoría | Alcance actual (Etapa 13) |
| :--- | :--- |
| **Kaiju jugables (6/6 GLB + PBR)** | `pyroclast` (11F), `mecha_kong` (13A), `frost_yeti` (13B), `bramble_titan` (13C), `cyber_drake` (13D), `abyss_kraken` (13E) — los 6 con esqueleto de 40 huesos, texturas PBR empaquetadas y 31 clips únicos por especie (186 clips en total). |
| **Escenarios 3D (6)** | `city` (Metrópolis), `beach` (Costa del Sol), `mountains` (Cumbre Alpina), `farm` (Valle Agrícola), `volcano` (Caldera Volcánica), `harbor` (Puerto Nocturno) — arenas de **60×60 m** con estructuras destructibles, escombros arrojables y peligros explosivos. |
| **Modos de juego (9)** | `versus`, `local_2p`, `practice`, `arcade` (4 etapas + jefe), `survival` (oleadas), `tournament` (llave 4 luchadores), `challenge` (4 retos con medallas oro/plata/bronce), `ffa_4` (4 Kaiju todos contra todos), `team_2v2` (equipos 2v2). |
| **Flujo de menú** | 3 pasos separados: `menu` (modos) → `fighters` (selección + vista previa 3D giratoria + aspecto/mutación) → `arena` (escenario, horario, reglas y dificultad). |
| **Combate avanzado** | Combos ligeros/pesados/direccionales, escudo/parada (*parry*), rompe-combos (*Burst Breaker* 35% Furia), barra de aturdimiento (*Stagger*) con **¡REMATE!** cinematográfico, choque/rebote de proyectiles, deflexión cuerpo a cuerpo, reacciones elementales, agarres con forcejeo y escombros lanzables, Muerte Súbita a 150%. |
| **Estados elementales (5)** | `burn`, `poison`, `shock`, `freeze`, `ink` (tinta cegadora). |
| **Reacciones elementales** | `burn+shock` (**¡SOBRECARGA! +12%**), `burn+poison` (**¡COMBUSTIÓN TÓXICA! +14%**), `shock+poison` (**¡CORTOCIRCUITO ÁCIDO!**), `burn+freeze` / `shock+freeze` (**¡FRACTURA CRIO! +11%**), `burn+ink`. |
| **Física híbrida Jolt 11G–13** | Laboratorio opcional (`VITE_ENABLE_JOLT_LAB=true` + `?joltPhysics=lab`) habilitado para **los 6 Kaiju en 1v1** (agarre de personajes, sujeción de escombros y cápsula dinámica de *Active Ragdoll*). Respaldo determinista procedural para el resto de casos. |
| **Exportador de migración** | Pestaña **Ajustes → Datos JSON** (`src/game/exportGameData.ts`) que descarga un paquete estructurado con especies, arenas, movimientos, manifiestos GLB/PBR, constantes de combate y progreso local. |
| **Progreso y accesibilidad** | Persistencia en `localStorage` (sin backend ni IA en tiempo de ejecución): récords, logros, aspectos, mutaciones, **Maestría por Kaiju** (`Bronce` → `Leyenda`), retos, controles remapeables, `highContrast` y `hudScale`. |
| **Audio** | Sintetizador Web Audio procedural con música dinámica por escenario e intensidad extra en Furia. |

---

## 2. Mapa Completo del Código Fuente

### Núcleo de aplicación y UI (`src/components/`)
- `src/App.tsx`: Orquestador de pantallas (`menu` / `fighters` / `arena` / partida / pausa / fin), suscripción a `GameSnapshot`, atajos y modales.
- `RosterSelectOverlay.tsx`: Menú de 3 pasos con selector de modos, tarjetas con retratos, insignias de Maestría, vista previa 3D y selección de escenario/reglas.
- `FighterHUDCard.tsx`: HUD reactivo (daño %, stocks, escudo, furia, barra de *stagger*, retratos con reacción a golpe y baja vida, etiquetas de ventaja/combo).
- `TouchControlsOverlay.tsx`: Controles táctiles con Rugido/Burla.
- `CommandListModal.tsx`: Lista de movimientos por especie.
- `ProgressModal.tsx`: Logros, historial, retos y pestaña de Maestría por Kaiju.
- `SettingsModal.tsx`: Volúmenes por canal, calidad gráfica, accesibilidad (`highContrast`, `hudScale`) y remapeo de teclas.

### Motor y subsistemas (`src/game/`)
| Módulo / Carpeta | Responsabilidad |
| :--- | :--- |
| `engine.ts` | Bucle principal `requestAnimationFrame` con paso acotado, simulación de combate, IA CPU, cámara, partículas, arena, proyectiles, integración Jolt y emisión de `GameSnapshot`. |
| `types.ts` | Contratos de datos centrales (`CombatState`, `KaijuSpecies`, `ArenaDefinition`, `MatchRules`, `PlayerProgress`, `GameSnapshot`, `FighterSnapshot`, etc.). |
| `roster.ts` | Estadísticas base de los 6 Kaiju (`baseWeight`, `walkSpeed`, `jumpVelocity`, `airControl`) y las 5 mutaciones (`MUTATIONS`). |
| `arenas.ts` / `arenaBuilder.ts` | Definiciones de las 6 arenas de 60×60 m, iluminación, niebla, edificios modulares destructibles, agua con simulación de ondas (*ripple*) y peligros explosivos. |
| `skins.ts` / `achievements.ts` / `challenges.ts` / `mastery.ts` / `movelist.ts` | Aspectos desbloqueables, logros, 4 retos locales con medallas, rangos de Maestría y lista de movimientos. |
| `progressStore.ts` / `settingsStore.ts` | Serialización segura en `localStorage`. |
| `inputManager.ts` | Teclado P1/P2, táctil y gamepads (`xbox`, `playstation`, `nintendo`, `generic`) con detección automática. |
| `audio.ts` | Motor de audio procedural + música dinámica reactiva por escenario y estado de Furia. |
| `shaders.ts` / `textures.ts` | Shaders GLSL (distorsión de calor *heat haze*, agua *ripple*, humo volumétrico, efectos PBR) y texturas procedurales. |
| `kaijuModels.ts` | Rigs procedurales de respaldo y referencias anatómicas de colisión para los 6 Kaiju. |
| `camera/dynamicCamera.ts` | Encuadre dinámico multi-luchador, *kill-cam*, cámara orbital de victoria y sacudidas por impacto. |
| `render/visualQuality.ts` | Escalado adaptativo de calidad y protección para WebGL por software. |
| `physics/joltPrototype.ts` | Puente WASM aislado a **Jolt Physics 1.1.2** para agarres, escombros y cápsula dinámica de *Active Ragdoll*. |
| `physics/activeRagdoll.ts` | Máquina de estados de equilibrio/derribo/recuperación (`balanced`, `off_balance`, `falling`, `downed`, `recovering`) con `SPECIES_STABILITY` por especie. |

### Subsistemas de combate (`src/game/combat/`)
- `characterGrabbing.ts`, `objectGrabbing.ts`, `grapple.ts`: Alcance de mano, agarre de luchadores/escombros y forcejeo de escape.
- `impactContact.ts`, `impactDebug.ts`: Hurtboxes anatómicos por especie y depuración visual de colisiones.
- `impactReaction.ts`, `impactDeformation.ts`, `secondaryMotion.ts`: Reacción por zona golpeada, *squash & stretch* dinámico y movimiento secundario.
- `kaijuAbilities.ts`, `knockback.ts`, `recovery.ts`: Definición de kits especiales/definitivas, cálculo de empuje y recuperación aérea.

### Pipeline GLB / PBR y Animación (`src/game/models/` y `src/game/animation/`)
- `models/productionAssetManifest.ts`: Registro unificado de los 3 Kaiju con GLB de producción (`pyroclast`, `mecha_kong`, `frost_yeti`).
- `models/pyroclastRigDefinition.ts`, `models/mechaKongRigDefinition.ts`, `models/frostYetiRigDefinition.ts`: Contrato semántico de **40 huesos** idéntico entre los 3 modelos.
- `models/pyroclastProduction.ts`: Esculpido procedural de respaldo/referencia para Pyroclast.
- `animation/pyroclastRuntime.ts`: Controlador de `AnimationMixer` para Pyroclast 11F.
- `animation/productionGlbRuntime.ts`: Controlador reutilizable Etapa 12 para **Mecha-Kong (12A)** y **Yeti Glacial (12B)**.
- `animation/pyroclastPerformance.ts` / `animation/pyroclastCinematic.ts`: Capa aditiva de transferencia de peso, *follow-through* y acentos cinemáticos sobre el esqueleto de 40 huesos.

### Generación de assets y scripts (`scripts/`)
- `scripts/build-kaiju-stage12.mjs`: Generador puro en Node.js (PNG PBR con `zlib.deflateSync` + empaquetador glTF 2.0 `.glb` binario con skinning, `inverseBindMatrices` y 31 clips) para **Mecha-Kong** y **Yeti Glacial**.
- `scripts/models/*.py`, `scripts/build-pyroclast-stage11*.mjs`: Pipeline previo de Pyroclast (11A–11F).
- `scripts/verify-*.mjs`: Suite de verificación automatizada (`verify:balance`, `verify:stability`, `verify:active-ragdoll-11j`, `verify:physics-11g`, etc.).

---

## 3. Esquemas de Datos Clave

| Tipo | Campos principales a migrar |
| :--- | :--- |
| **`KaijuSpecies`** | `speciesId`, `monsterName`, `archetype`, `baseWeight` (92–135), `walkSpeed` (8.5–12.0), `jumpVelocity` (12.0–15.0), `airControl` (0.55–0.85), `primaryColor`, `accentColor`, `portraitSrc`. |
| **`CombatState`** | `NORMAL`, `PARRYING`, `SHIELDING`, `SHIELD_BROKEN`, `DODGING`, `HITSTUN`, `LAUNCHED`, `GRABBED`, `KNOCKED_DOWN`, `GETTING_UP`, `HANGING_ON_LEDGE`, `STAGGERED`. |
| **`ArenaDefinition`** | `id`, `fogColor`, `fogDensity`, `sunColor`/`sunIntensity`/`sunPos`, `hemiSky`/`hemiGround`/`hemiIntensity`, `rimColor`, `structures[]` (`box`/`cylinder`, `style`, `width/depth/height`, `maxHealth`, `reflective`), `hazards[]` (`x`, `z`, `blastRadius`, `blastDamage`). |
| **`MatchRules`** | `stocks` (`1\|3\|5`), `timeLimitSeconds` (`0\|90\|180\|300`), `itemsEnabled`, `eventsEnabled`, `initialFury` (`0\|50\|100`). |
| **`PlayerProgress`** | `matchesPlayed`, `wins`, `losses`, `totalKos`, `buildingsDemolished`, `successfulParries`, `grabThrows`, `bestCombo`, `arcadeCompletions`, `survivalBestWave`, `tournamentsWon`, `unlockedMutations`, `unlockedSkins`, `unlockedAchievements`, `challengeRecords`, `mastery`. |
| **`ProductionCharacterAsset`** | `speciesId`, `glbUrl`, `format: 'glb'`, `upAxis: 'Y'`, `forwardAxis: '+Z'`, `rigged`, `runtimeIntegrated`, `textureSet[]`, `boneNames[40]`, `animationClips[31]`, `stage`. |

---

## 4. Fórmulas y Máquinas de Estado de Combate

### Estadísticas base de los 6 Kaiju
| Especie | Peso (`baseWeight`) | Velocidad (`walkSpeed`) | Salto (`jumpVelocity`) | Control aéreo | Estabilidad Active Ragdoll |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `pyroclast` | 125.0 | 9.5 | 12.5 | 0.60 | 1.02 |
| `mecha_kong` | 115.0 | 10.5 | 13.5 | 0.68 | 1.12 |
| `bramble_titan` | 135.0 | 8.5 | 12.0 | 0.55 | 1.18 |
| `cyber_drake` | 92.0 | 12.0 | 15.0 | 0.85 | 0.94 |
| `frost_yeti` | 130.0 | 9.2 | 12.8 | 0.62 | 1.20 |
| `abyss_kraken` | 112.0 | 10.2 | 13.6 | 0.76 | 0.90 |

### Energía de *Active Ragdoll* (`src/game/physics/activeRagdoll.ts`)
```text
massProtection = sqrt(max(60, weight) / 100)
energy = (max(0, knockbackSpeed) * 0.72 + max(0, damage) * 0.38) / (stability * massProtection)
```
- Daño a `balance` (0..100): multiplicador `1.18` en cabeza (`head`), `1.28` en piernas (`left_leg`/`right_leg`/`lower`), `0.94` en torso.
- Transición a derribo (`downed`): `forceKnockdown || energy >= 23 || (balance <= 12 && energy >= 13)`.
- Desequilibrio (`off_balance`): `energy >= 7`.
- Recuperación desde suelo: `downTimer = 1.28 + min(0.52, impactEnergy * 0.012)` s; recuperación temprana (`recoveryRequested`) en `0.42` s vs `0.68` s natural.

### Reglas clave de combate a replicar
1. **Knockback porcentual**: Escala con `damagePercent`, inversamente con `baseWeight + superArmorWeight`, con Muerte Súbita iniciando en **150%**.
2. **Parry / Escudo / Rompe-combos**: Bloqueo consume escudo y puede pasar a `SHIELD_BROKEN`; *Burst Breaker* consume **35% de Furia** al recibir golpe.
3. **Stagger y ¡REMATE!**: Acumula `staggerMeter` (0..100); al llenarse entra en `STAGGERED`, habilitando golpe de remate con *slow-mo* cinemático.
4. **Proyectiles y deflexión**: Dos proyectiles enemigos chocan/rebotan o se cancelan según potencia; golpes cuerpo a cuerpo sincronizados pueden deflectar proyectiles.
5. **Reliquias de arena**: `heal`, `fury`, `shield`, `orbital_laser`, `reflect_shield`.
6. **Jolt Híbrido (11G–11J)**: Cuando el laboratorio Jolt está activo para cualquier par entre `pyroclast`, `mecha_kong` y `frost_yeti`:
   - `MAX_ANCHOR_DISPLACEMENT = 0.95` m, `FIXED_STEP = 1/60`, `MAX_SUBSTEPS = 1`.
   - Cápsula de personaje: `CHARACTER_RADIUS = 0.68`, `CHARACTER_ROOT_TO_CENTER = 1.42`.
   - Si el solver WASM falla o no está disponible, se desactiva de forma segura y el juego continúa en modo determinista clásico.

---

## 5. Pipeline 3D / GLB / PBR (Etapas 11–12)

### Convención espacial y esqueleto común (40 huesos)
- **Formato**: glTF 2.0 binario (`.glb`), eje vertical **`Y-up`**, frente **`+Z`**.
- **Raíz por especie**: `Pyroclast_Root`, `MechaKong_Root`, `FrostYeti_Root`.
- **39 huesos compartidos**: `Pelvis`, `Spine_Lower`, `Spine_Upper`, `Chest`, `Neck`, `Head`, `Jaw`, `Shoulder.L/R`, `UpperArm.L/R`, `Forearm.L/R`, `Hand.L/R`, `Finger1..3.L/R`, `Hip.L/R`, `Knee.L/R`, `Ankle.L/R`, `Toe1..3.L/R`, `Tail_Base`, `Tail_01..04`, `Tail_Tip`.
- **Anclajes de gameplay**:
  - Agarre de personaje / alcance: hueso `Hand.R` en espacio mundo.
  - Transporte de escombros (*rubble carry*): hueso `Chest` (respaldo `Spine_Upper`) con offset centrado `(0.18, -0.72, 0.68)`.
  - Liberación de roca lanzada: punto medio entre `Hand.L` y `Hand.R` (`+0.08` Y).
- **31 clips estándar por prefijo (`<Prefix>_<Suffix>`)**:
  - Locomoción: `Idle_Threat`, `Gait_Heavy_Walk`, `Gait_Sprint`, `Jump_Takeoff`, `Jump_Air`, `Jump_Land`, `Dodge_Left/Right/Forward/Backward`, `Air_Recovery`.
  - Expresión/Reacción: `Roar_Threat`, `Hit_Recoil`, `Hit_Launched`.
  - Combate: `Attack_Jab`, `Attack_Claw_Cross`, `Attack_Uppercut`, `Attack_Tail_Sweep`, `Attack_Lunge`, `Attack_Heavy_Slam`, `Attack_Finisher`, `Attack_Airspin`, `Special_Magma_Meteor`, `Special_Tectonic_Eruption`.
  - Agarre/Objetos: `Grab_Reach`, `Grab_Hold`, `Grab_Throw`, `Grabbed_Struggle`, `Pickup_Rubble`, `Carry_Rubble`, `Rubble_Throw`.

### Assets PBR empaquetados (`public/assets/kaiju/`) — 6/6 Kaiju
| Especie | Archivo GLB activo | Canales PBR | Detalles |
| :--- | :--- | :--- | :--- |
| **Pyroclast (11F)** | `pyroclast/pyroclast_stage11f_11i4_flexible.glb` | `obsidian_*`, `basalt_*` (`basecolor`, `normal`, `roughness`, `emissive`) | Piel volcánica de obsidiana, placas basálticas, venas de magma emisivo. |
| **Mecha-Kong (v2, Blender)** | `mecha_kong/mecha_kong_runtime.glb` (~8.4 MB) | Incrustadas en el GLB (base, normal, oclusión/rugosidad/metal y emisión, 2048 px) | Armadura con remaches, visor, gema frontal, tubos luminosos y reactor pectoral. Mismo esqueleto de 40 huesos y 31 clips que la versión 13A. |
| **Yeti Glacial (13B)** | `frost_yeti/frost_yeti_runtime.glb` (~1.49 MB) | `fur_*` (MR + normal), `ice_*` (MR + normal + emissive) | Manto denso de pelaje nevado direccional, piel alpina, espinas/guanteletes de cristal glacial, balanceo ártico y aullido. |
| **Bramble Titan (13C)** | `bramble_titan/bramble_titan_runtime.glb` (~1.12 MB) | `bark_*` (MR + normal), `moss_*` (MR + normal + emissive) | Corteza surcada antigua, hombreras de musgo, lianas enrolladas, esporas esmeralda emisivas, paso de coloso enraizado. |
| **Cyber-Drake (13D)** | `cyber_drake/cyber_drake_runtime.glb` (~0.67 MB) | `titanium_*` (MR + normal + emissive), `plasma_*` (MR + normal + emissive, doubleSided) | Casco de titanio perlado, alas de plasma barridas animadas con `Shoulder.L/R`, propulsores y postureo de wyvern. |
| **Kraken Abisal (13E)** | `abyss_kraken/abyss_kraken_runtime.glb` (~1.02 MB) | `chitin_*` (MR + normal + emissive), `biolum_*` (MR + normal + emissive) | Quitina índigo iridiscente, 4 tentáculos faciales, ventosas, látigos bioluminiscentes y cola bifurcada ondulante. |

*Generador reproducible:* `node scripts/build-kaiju-stage13.mjs` (y `src/game/exportGameData.ts` para descargar todos los datos del juego en JSON desde **Ajustes → Datos JSON**).

---

## 6. Mapeo de Migración por Motor

| Subsistema actual (Web/Three.js) | **Unity (HDRP/URP)** | **Godot 4 (Forward+)** | **Unreal Engine 5** |
| :--- | :--- | :--- | :--- |
| `engine.ts` (loop + reglas) | `MonoBehaviour` / `MatchDirector` con `FixedUpdate` (60 Hz) | `Node` autoload + `_physics_process(delta)` | `AGameModeBase` + `AGameStateBase` |
| `FighterEntity` + `CombatState` | `CharacterController` + FSM / ScriptableObject | `CharacterBody3D` + StateMachine | `ACharacter` + GAS (Gameplay Ability System) |
| GLB 40 huesos + 31 clips | `glTFast` → `Animator Controller` (Blend Trees + 1-shots) | Importación nativa `.glb` → `AnimationTree` | `Interchange glTF` → `AnimBlueprint` + `Montages` |
| `applyPyroclastPerformance` | `OnAnimatorIK` / Rigging Package (`Multi-Aim`) | `SkeletonModifier3D` | `Control Rig` aditivo |
| `joltPrototype.ts` (11G–11J) | `PhysX` / `Unity Physics` con `ConfigurableJoint` | `Jolt Physics` (extensión oficial Godot Jolt) | `Chaos Physics` + `Physical Animation Component` |
| `activeRagdoll.ts` | *Physical Animation* / muelles PD en `Animator` | `PhysicalBoneSimulator3D` mezclado por peso | `Physical Animation Profile` |
| `arenas.ts` / `arenaBuilder.ts` | `Scene` / `ScriptableObject` + destructibles con prefabs | `PackedScene` por arena + `RigidBody3D` para escombros | `World` / `DataAsset` + `Chaos Geometry Collection` |
| `shaders.ts` (agua/humo/calor) | `Shader Graph` (URP/HDRP) + VFX Graph | `ShaderMaterial` (spatial) + `GPUParticles3D` | `Material Graph` + `Niagara` |
| `audio.ts` (música dinámica) | `AudioMixer` + snapshots / FMOD | `AudioStreamPlayer` + buses + `AudioStreamInteractive` | `MetaSounds` + capas por parámetro `Fury` |
| `progressStore.ts` / `settingsStore.ts` | JSON en `Application.persistentDataPath` | `ConfigFile` / JSON en `user://` | `USaveGame` |
| `RosterSelectOverlay` / HUD React | `UI Toolkit` o `uGUI` + `RenderTexture` para vista previa 3D | `Control` nodes + `SubViewport` 3D | `UMG` / `CommonUI` + `SceneCapture2D` |

### Orden recomendado de migración
1. **Esqueleto y assets**: Importar `pyroclast`, `mecha_kong` y `frost_yeti` verificando ejes (`Y-up`, `+Z`) y mapas PBR (`G=roughness`, `B=metalness`).
2. **Datos y estados**: Portar `roster.ts`, `arenas.ts`, `types.ts` y `activeRagdoll.ts` a estructuras nativas tipadas.
3. **Locomoción y *hitboxes***: Reconstruir la máquina de estados, el `AnimationTree`/`Animator` con los 31 clips y las cajas de impacto basadas en los huesos `Head`, `Chest`, `Hand.L/R`, `Hip.L/R`.
4. **Combate y reacciones**: Implementar *parry*, *stagger*/**¡REMATE!**, las 5 alteraciones, reacciones elementales, choque de proyectiles y *Burst Breaker*.
5. **Física de agarre y escombros**: Activar *tethers* físicos y *Active Ragdoll* (en Godot 4 se reutiliza directamente Jolt).
6. **UI, progreso y audio**: Portar menú en 3 pasos, HUD reactivo, Maestría, retos, accesibilidad y música dinámica.
