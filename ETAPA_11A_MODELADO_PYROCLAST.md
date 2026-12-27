# Etapa 11A — Primer modelo de producción de Pyroclast

## Objetivo

Iniciar el reemplazo progresivo de los modelos geométricos básicos por personajes con anatomía más orgánica, mayor detalle de superficie y una estructura de piezas preparada para el pipeline profesional de arte 3D.

La referencia de diseño es el concept art de Pyroclast proporcionado para Kaiju Brawler: reptil volcánico de baja postura, escamas de obsidiana, placas dorsales, grietas de magma, brazos y piernas robustos, garras y cola pesada.

## Implementación en el juego

- Nuevo módulo `src/game/models/pyroclastProduction.ts`.
- Sustitución de las primitivas cúbicas principales por volúmenes elipsoidales orgánicos con desplazamiento determinista de vértices.
- Torso de baja postura con masa pectoral y abdominal.
- Cráneo, hocico, mejillas, crestas superciliares, cuernos, mandíbula articulada y dientes.
- Hombros acorazados, brazos musculosos, puños y garras.
- Piernas digitígradas, pies anchos y tres garras por pie.
- Placas de obsidiana distribuidas sobre torso y extremidades.
- Canales de magma emisivo en pecho y abdomen.
- Espinas dorsales y cola segmentada de silueta pesada.
- Se conserva el contrato `KaijuRig` (grupos de cabeza, mandíbula, brazos, piernas y cola) para mantener compatibilidad con combate, hitboxes, expresiones, deformación y movimiento secundario.

## Asset GLB de trabajo

`public/assets/kaiju/pyroclast/pyroclast_stage11a_blockout.glb`

- 166 mallas con nombres semánticos.
- 4 materiales PBR, incluido material emisivo de magma.
- Ejes: Y-up, frente +Z.
- Dimensiones aproximadas: 2.61 × 3.07 × 3.31 unidades (X/Y/Z).
- Piezas separadas para cabeza, mandíbula, torso, placas, extremidades, garras, espinas, cola y venas emisivas.
- Contiene nodos de referencia para el rig futuro, no un armature funcional.

El GLB es un blockout de alta densidad para revisión/continuación en Blender. No es todavía un esculpido final con retopología, UV finales, mapas normal/roughness, rig skinned ni clips de animación.

## Pipeline de trabajo

El script reproducible `scripts/models/generate_pyroclast_11a.py` genera el GLB. Requiere Python con `trimesh` y `numpy` en el entorno de herramientas; no añade dependencias al runtime de React/Three.js.

Para abrir el asset en Blender: `File > Import > glTF 2.0 (.glb/.gltf)`. Mantener `Pyroclast_Root` como raíz, inspeccionar las piezas por nombre y usar este modelo como base de esculpido/retopología y rigging en 11C.

## Integración

- El modelo procedural de producción ya se usa en el juego para Pyroclast.
- El GLB está registrado en `src/game/models/productionAssetManifest.ts`.
- La carga GLB dentro del motor no se activa aún: se hará cuando exista el rig definitivo y el proceso de sustitución en 11E, para no introducir una carga asíncrona parcial que rompa la creación sincrónica de luchadores.

## Validación

La comprobación `verify:model-11a` valida cabecera GLB 2.0, JSON, materiales, nombres semánticos y cantidad mínima de mallas. La validación TypeScript y la batería de regresión de la Etapa 10 comprueban que el nuevo modelo procedural siga siendo compatible con el motor.
