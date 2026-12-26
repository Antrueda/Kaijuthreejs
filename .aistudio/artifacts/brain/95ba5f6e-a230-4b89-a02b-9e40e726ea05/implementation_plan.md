# KaijuBrawler — Multijugador Local, Identidad de Kaiju, Derrumbes Reales y Progresión

Este plan define la siguiente gran evolución de **KaijuBrawler**: habilitar partidas locales entre dos jugadores con cualquier mando o teclado, diferenciar realmente el estilo de combate y efectos de los cuatro Kaiju, convertir la destrucción de edificios en colapsos direccionales con escombros pisables, e incorporar claridad visual de combate junto con progresión persistente local y desbloqueo de mutaciones.

## Revisión y Decisiones Confirmadas

> [!IMPORTANT] Todas las decisiones clave de alcance quedaron confirmadas por el usuario y forman la base de este diseño.

- **Multijugador Local Universal (Confirmado)**: Partidas `2P Local` y `1P vs CPU / Práctica` con asignación independiente de entrada por jugador: teclado compartido, mandos **Xbox**, **PlayStation (DualShock / DualSense)**, **Nintendo (Pro / Joy-Con)** y **controles táctiles** en pantalla (activación automática en pantallas táctiles o manual desde la barra).
- **Identidad Única de Combate (Confirmado)**: Cada uno de los 4 Kaiju recibe su propio proyectil, golpe fuerte, efectos visuales y mecánica de estado característica (quemadura, drenaje/sobrecarga eléctrica, esporas tóxicas y doble ráfaga supersónica).
- **Colapso Direccional con Escombros (Confirmado)**: Las estructuras se inclinan y caen hacia la dirección del último golpe que las derrumba, generando un montículo de escombros persistente y pisable sobre la arena de 60×60 m.
- **Progresión Local + Mutaciones Desbloqueables (Confirmado)**: Se guarda el historial y récords en el navegador (`localStorage`, sin requerir cuenta ni nube), desbloqueando mutaciones mediante hitos de combate, junto con niveles de dificultad para la CPU, números flotantes de daño e indicadores de borde cuando un Kaiju sale de cámara.

## 1. Resumen y Concepto Central

- **Qué resuelve**: Transforma las mecánicas actuales en un juego de pelea local completo y rejugable. Hasta ahora ambos jugadores estaban limitados a 1P vs CPU, los 4 monstruos compartían proyectiles y golpes fuertes casi idénticos, las torres desaparecían de golpe al romperse y en arenas amplias de 60×60 m se perdía visibilidad al ser lanzado fuera de cámara.
- **Público objetivo**: Jugadores casuales y competitivos en PC, portátil o tablet que quieren pelear en solitario contra una IA escalable o en el mismo dispositivo con un amigo usando cualquier mando disponible.
- **Valor principal**: Máxima personalidad jugable por monstruo, caos ambiental creíble, lectura instantánea de cada impacto y una razón concreta para volver a jugar (desbloquear mutaciones, superar dificultades y batir récords propios).

## 2. Experiencia de Usuario y Diseño Visual

### Flujos Principales
1. **Pantalla de Selección**: Mantiene la arena 3D viva girando en el centro y organiza en el dock inferior:
   - Selector de modo (`Versus CPU` · `2P Local` · `Práctica`).
   - Selector de **Dificultad CPU** (`Fácil`, `Normal`, `Difícil`, `Pesadilla`) visible en `Versus CPU`.
   - Asignación rápida de controles para **P1** y **P2** con detección en vivo de mandos conectados (`Xbox`, `PlayStation`, `Nintendo`, `Teclado 1`, `Teclado 2`, `Táctil P1`).
   - Selector de escenario (60×60 m), Kaiju P1/P2 y mutaciones (mostrando cuáles están desbloqueadas y el progreso exacto para desbloquear el resto).
   - Acceso a **Progreso / Récords** (estadísticas acumuladas y opción de reinicio con confirmación interna) y a **Lista de Comandos** actualizada con el kit único de cada Kaiju.
2. **Durante el Combate**:
   - **Proyección 3D → 2D de claridad**: Números flotantes de daño (`+14%`, `QUEMADURA`, `PARADA`, `ESCUDO ROTO`, `MURO`) emergiendo sobre el punto exacto del golpe usando solo `transform` y `opacity`.
   - **Flechas fuera de pantalla**: Cuando un luchador queda fuera del encuadre de la cámara cerca de la zona de expulsión, aparece un indicador anclado al borde apuntando hacia su posición con su etiqueta (`P1` / `P2` / `CPU`), su color distintivo y distancia en metros.
   - **Controles táctiles ergonómicos**: En dispositivos táctiles o si el usuario activa la opción, aparecen un joystick direccional virtual a la izquierda y botones de acción (`≥ 44 px`: Ataque, Fuerte, Especial, Recuperación, Agarre, Salto, Escudo/Parada) a la derecha sin tapar el centro.
   - **Efectos de estado visibles**: Anillos/estelas de quemadura naranja, chispas azules de sobrecarga eléctrica, aura verde de esporas y rastro cian en el aire.
3. **Fin de Partida**: Resumen claro con ganador, KOs, daño total, edificios derrumbados, combo máximo y notificación inmediata si se desbloqueó una nueva mutación o se batió un récord personal.

### Identidad Visual y Reglas de Interfaz
- **Dirección estética**: Arcade industrial de alto contraste sobre escenario 3D PBR, conservando las fuentes ya integradas: `Chakra Petch` (títulos y contadores de impacto), `Plus Jakarta Sans` (interfaz y descripciones) y `JetBrains Mono` con números tabulares (`font-mono-tabular`) para porcentajes, distancias, combos y récords.
- **Paleta 60-30-10**: 60% fondos profundos oscuros (`#0b1018` / `#0e1622`), 30% superficies sólidas o translúcidas sin `backdrop-filter` (`rgba`) con bordes finos de 1 px, y 10% acentos de acción (ámbar `#f59e0b` para CTAs y avisos críticos, cian `#38bdf8` para escudos/práctica, esmeralda `#4ade80` para desbloqueos/recuperación y color propio de cada Kaiju).
- **Legibilidad y disciplina visual**: Sin puntos parpadeantes decorativos, sin píldoras de metadatos estáticos, etiquetas de estado siempre acompañadas de texto o icono (nunca solo color), botones en una sola línea (`whitespace-nowrap`) y área central de combate totalmente despejada.

## 3. Decisiones Clave de Producto y Compromisos

- **Entrada Unificada Multi-Dispositivo (Teclado + Gamepad API + Táctil)**
  - *Enfoque elegido*: Una capa de lectura de entrada por jugador que normaliza cualquier fuente (teclado P1, teclado P2, mandos Xbox/PlayStation/Nintendo vía Web Gamepad API con mapeo estándar y corrección visual de botones, y controles táctiles P1) hacia una misma estructura de acciones (`moveX/Z`, `attack`, `heavy`, `special`, `grab`, `jump`, `guard`, `dodge`).
  - *Por qué*: El motor de combate no necesita lógica duplicada por dispositivo; al estar ambos jugadores en el mismo teclado, `WASD` controla exclusivamente a **P1** y las **Flechas** exclusivamente a **P2** para evitar conflictos.
  - *Alternativa descartada*: Multijugador online con WebSockets por ahora, ya que el usuario eligió priorizar juego local multi-dispositivo y evitar latencia o gestión de salas.

- **Ataques Únicos con Estados y Zonas Persistentes**
  - *Enfoque elegido*:
    - **Pyroclast**: *Meteoro de Magma* (impacta generando un charco de lava de 3.5 s que inflige **Quemadura**) y Golpe Fuerte *Erupción Tectónica* (onda radial 360° de suelo con daño extra a estructuras).
    - **Mecha-Kong**: *Arco Tesla* (rayo/anillo veloz con daño extra al escudo) y Golpe Fuerte *Sobrecarga Sísmica* (embestida electrificada que añade micro-parálisis breve).
    - **Bramble Titan**: *Espora Bio-Tóxica* (proyectil en arco que libera una nube tóxica de 3.0 s con ralentización y ticks de **Veneno**) y Golpe Fuerte *Azote de Raíces* (golpe ancho frontal con espinas emergentes del suelo).
    - **Cyber-Drake**: *Doble Orbe Hiper-Cian* (dos disparos rápidos en abanico cerrado, desviables con Parada) y Golpe Fuerte *Corte Supersónico* (tajo alado con desplazamiento ágil en suelo y aire).
  - *Por qué*: Mantiene el mismo esquema simple de botones (`J`, `U/E`, `K`, `F`) pero convierte cada enfrentamiento en un duelo táctico completamente distinto.

- **Derrumbe Direccional de Estructuras con Escombros Pisables**
  - *Enfoque elegido*: Al llegar a `0 HP`, cada estructura pivota desde su base hacia el vector horizontal del golpe final (animación de caída con aceleración y rebote amortiguado de `~1.0 s`, nube de polvo, sacudida de cámara y daño menor si aplasta a alguien bajo la trayectoria). Al terminar de caer, se sustituye por un montículo de escombros bajo (`1.1–1.5 m`) con colisión caminable y bloques dispersos.
  - *Por qué*: Otorga peso físico real a la destrucción de la ciudad, playa, montaña o granja sin perjudicar el rendimiento ni añadir física de cuerpo rígido pesada en software WebGL.

- **Progresión Local con Desbloqueo de Mutaciones**
  - *Enfoque elegido*: Persistencia en `localStorage` con validación defensiva (si el almacenamiento está vacío o corrupto, restaura valores iniciales sin fallar). Empiezan desbloqueadas 2 mutaciones base (*Seismic Force* y *Titan Density*) y se desbloquean las otras 3 al cumplir hitos claros:
    - *City Wrecker*: Derrumbar 3 estructuras acumuladas.
    - *Explosive Throws*: Lograr 2 victorias o ejecutar 3 lanzamientos con agarre.
    - *Parry Shockwave*: Vencer a la CPU en dificultad **Difícil** o superior, o encadenar 3 paradas exitosas.
  - *Por qué*: Cumple la preferencia de progreso local sin requerir login, manteniendo cero dependencia de servidores externos.

## 4. Arquitectura Técnica y Estrategia de Datos

```
┌─────────────────────────────────────────────────────────────────────────┐
│                             Capa React / UI                             │
│  ┌───────────────────┐  ┌────────────────────┐  ┌────────────────────┐  │
│  │  Selección / HUD  │  │ Proyección 2D HUD  │  │  Modales y Táctil  │  │
│  │  • Modo & Dific.  │  │ • Daños flotantes  │  │ • Lista Comandos   │  │
│  │  • Mandos P1 / P2 │  │ • Flechas de borde │  │ • Progreso/Récords │  │
│  │  • Mutaciones     │  │ • Avisos de estado │  │ • Pad Táctil (P1)  │  │
│  └─────────┬─────────┘  └─────────▲──────────┘  └─────────┬──────────┘  │
└────────────┼──────────────────────┼───────────────────────┼─────────────┘
             │ comandos / config    │ snapshot ligero       │ entrada táctil
┌────────────▼──────────────────────┴───────────────────────▼─────────────┐
│                   Motor de Juego (Three.js + Loop)                      │
│  ┌─────────────────────┐  ┌──────────────────────┐  ┌────────────────┐  │
│  │  Gestor de Entrada  │  │  Combate & Física    │  │ Mundo & Efectos│  │
│  │  • Teclado P1 / P2  │  │  • Kits por Kaiju    │  │ • Derrumbes    │  │
│  │  • Gamepad API      │  │  • Zonas de estado   │  │   direccionales│  │
│  │    (Xbox/PS/Switch) │  │    (lava/esporas)    │  │ • Escombros    │  │
│  │  • Virtual Touch    │  │  • IA (4 dificult.)  │  │   pisables     │  │
│  └─────────────────────┘  └──────────────────────┘  └────────────────┘  │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ lectura / guardado
                     ┌──────────────▼──────────────┐
                     │ Almacén Local (localStorage)│
                     │ • Victorias, KOs, récords   │
                     │ • Estructuras derrumbadas   │
                     │ • Mutaciones desbloqueadas  │
                     └─────────────────────────────┘
```

### Modelo de Estado Principal
- **Perfil de Entrada (`PlayerInputState`)**: Vector de movimiento normalizado y flancos de disparo (`justPressed`) unificados para `P1` y `P2`, independientemente de si provienen de teclado, Gamepad API o pantalla táctil.
- **Dispositivo Detectado (`GamepadDeviceInfo`)**: Identificador, índice, tipo de consola inferido (`xbox`, `playstation`, `nintendo`, `generic`) y etiqueta corta de botones para la UI y la Lista de Comandos.
- **Zona de Peligro Temporal (`StatusZone`)**: Posición, radio, duración restante, dueño y tipo (`lava` de Pyroclast o `spores` de Bramble Titan).
- **Estado de Derrumbe (`StructureCollapseState`)**: `intact` → `falling` (ángulo, eje perpendicular al impacto, velocidad angular) → `rubble` (altura caminable baja y dispersión de restos).
- **Estado de Efecto en Luchador**: Temporizadores y ticks de `burn` (quemadura), `poison` (esporas) y `shock` (sobrecarga eléctrica).
- **Progreso Persistente (`PlayerProgress`)**: Partidas, victorias/derrotas, KOs, derrumbes totales, mejor combo, paradas exitosas, mejor dificultad CPU vencida por Kaiju y lista de mutaciones desbloqueadas.
- **Proyección HUD (`ProjectedOverlayItem`)**: Coordenadas de pantalla normalizadas (`x, y`) para números flotantes de daño y flechas de borde fuera de cámara, actualizadas con bajo costo y sin causar re-renders pesados innecesarios.

### Mapeo de Interacciones y Estados
- **Asignación de controles**: En `2P Local`, cambiar el dispositivo de P1 o P2 actualiza inmediatamente el lector de entrada; si se conecta o desconecta un mando en caliente, la interfaz se actualiza sola sin reiniciar el combate.
- **Cambios de dificultad CPU**: Ajustan el intervalo de decisión, tasa de parada, uso de agarres/combos, puntería de proyectiles y lógica de recuperación aérea fuera del borde.
- **Cierre de derrumbes**: Una torre en fase `falling` deja de bloquear horizontalmente tras los primeros instantes y activa su geometría de escombros caminable al completar la caída; al reiniciar práctica o revancha se restauran intactas.
- **Guardado seguro**: Cada victoria, derrumbe, combo máximo o hito desbloqueado se persiste inmediatamente en `localStorage`, mostrando confirmación discreta dentro del resumen final.
- **Rendimiento en Software WebGL**: La lógica, derrumbes, escombros, zonas de estado, números de daño y mandos funcionan idénticos en GPU y software WebGL (manteniendo el ritmo `afterDraw`, sin `backdrop-filter` y con objetos pre-asignados fuera del bucle).

> [!NOTE] Los archivos existentes de arenas, texturas fBm, agua cáustica y audio Web Audio se mantienen intactos y se extienden con sonidos diferenciados por tipo de proyectil, impacto de estado y derrumbe pesado de edificio.
