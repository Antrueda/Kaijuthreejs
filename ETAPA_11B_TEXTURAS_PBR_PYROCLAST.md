# Etapa 11B — Superficies PBR de Pyroclast

## Objetivo

Llevar las superficies del primer modelo de producción de Pyroclast hacia el concept art volcánico: obsidiana oscura, placas de basalto, microrelieve escamoso y fisuras de magma emisivas.

## Implementación

- Se generó un conjunto de siete mapas PBR tileables a 1024 × 1024: albedo, normal, roughness y emissive para la piel de obsidiana; albedo, normal y roughness para placas de basalto.
- La textura de piel combina variación mineral, microfacetas, escamas finas y fisuras cálidas. El mapa emisivo concentra el color naranja-rojo en las fisuras.
- Los mapas se asignan al material físico de Pyroclast en `src/game/kaijuModels.ts` mediante un `TextureLoader` compartido. Albedo y emissive utilizan `SRGBColorSpace`; normal y roughness permanecen en espacio de datos. Se habilita repetición y filtrado anisotrópico.
- `src/game/shaders.ts` extiende `createClearcoatFlakeMaterial` para aceptar `emissiveMap`.
- El script `scripts/models/generate_pyroclast_11b.py` genera los mapas y exporta un GLB texturizado independiente, sin sobrescribir el blockout 11A.
- El GLB nuevo mantiene 166 mallas semánticas y UVs por pieza. Sus materiales de obsidiana y basalto incluyen mapas PBR incrustados en el archivo.
- `src/game/models/productionAssetManifest.ts` registra el nuevo GLB como entrega 11B, todavía no riggeada ni cargada como modelo runtime; el juego aplica los mapas al modelo procedural activo.

## Archivos

- GLB: `public/assets/kaiju/pyroclast/pyroclast_stage11b_textured.glb`
- Mapas: `public/assets/kaiju/pyroclast/textures/`
- Generador: `scripts/models/generate_pyroclast_11b.py`
- Vista de mapas: `docs/previews/pyroclast_stage11b_texture_sheet.png`

## Validación

`npm run verify:stage-11b` ejecuta TypeScript, todas las suites de regresión de Etapa 10, las verificaciones del bloque geométrico 11A y la validación 11B.

La comprobación 11B valida cabecera GLB 2.0, 166 primitivas con UV, siete imágenes PBR incrustadas, siete PNG 1024², mapas correctos en materiales y conexión del loader de runtime.

## Alcance y limitaciones

- El GLB sigue siendo un blockout de piezas separadas, no un esculpido final de alta resolución, retopología ni malla skinned.
- La aplicación carga las texturas en los materiales del modelo procedural activo. La sustitución runtime por el GLB queda reservada para después del rig y del flujo de carga de la etapa 11E.
- La compilación `vite build` no se pudo completar en este entorno: el binario `vite` no tiene permiso de ejecución y la invocación directa de Node reporta ausente `@rollup/rollup-linux-x64-gnu`.
- Las verificaciones deterministas y TypeScript pasan; no equivalen a una prueba visual de navegador o a una medición de rendimiento en hardware objetivo.
