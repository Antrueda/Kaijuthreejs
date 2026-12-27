# Etapa 11C — Armature y skinning de Pyroclast

## Entrega

Se generó `public/assets/kaiju/pyroclast/pyroclast_stage11c_rigged.glb` a partir del GLB texturizado 11B, sin sobrescribir los assets anteriores.

- 40 joints semánticos, con jerarquía de raíz, pelvis, tres segmentos de columna/pecho, cuello, cabeza, mandíbula, brazos, dedos, piernas, dedos del pie y seis articulaciones de cola.
- 166 nodos de malla conectados al mismo `skin` glTF.
- 127.533 vértices con atributos `JOINTS_0` y `WEIGHTS_0`.
- Las piezas modulares (placas, garras, espinas y segmentos de extremidad/cola) usan bind rígido a su articulación, conservando la separación geométrica del blockout.
- `Torso_Sculpted_Base` usa mezcla de dos articulaciones según altura (pelvis → columna baja → columna alta → pecho → cuello).
- Las matrices inverse-bind conservan la pose de reposo; las verificaciones miden un error máximo inferior a `1e-5`.
- El GLB incluye nombres de huesos y roles semánticos en `extras` para facilitar el intercambio con Blender.

## Contrato de rig para el motor

`src/game/models/pyroclastRigDefinition.ts` mantiene la lista de nombres y los canales lógicos que deberán conectarse al cargador GLB en 11E. El motor sigue utilizando los pivotes procedurales actuales; `runtimeIntegrated` permanece `false` intencionalmente hasta la integración y sustitución controlada de 11E.

## Reproducir

Con Python, `numpy` y `trimesh` disponibles en el entorno de herramientas:

```bash
python scripts/models/rig_pyroclast_11c.py
```

Verificar la entrega:

```bash
npm run verify:stage-11c
```

## Flujo recomendado en Blender

1. Importar el GLB 11C.
2. Inspeccionar `Pyroclast_Armature_11C` y validar la pose de reposo.
3. Probar rotaciones de cuello, mandíbula, hombros, codos, caderas, rodillas y segmentos de cola.
4. Refinar pesos del torso y zonas de transición; revisar especialmente pecho/cuello, pelvis/cadera y hombros.
5. Añadir controles IK/FK y restricciones de animador como capas de trabajo, sin renombrar los joints exportados.
6. Exportar GLB conservando Y-up, frente +Z, nombres, skin y materiales PBR.

## Alcance y limitaciones

- El asset es un rig de producción inicial para blockout modular: las piezas separadas están ligadas de forma rígida y el torso central tiene mezcla suave de dos huesos. No equivale a un rig final con weight painting manual de alta calidad.
- No se incluye todavía un banco de animaciones ni clips exportados.
- No se ha realizado una sesión de Blender en este entorno; la compatibilidad se valida estructuralmente como glTF 2.0 skinned mesh.
- El GLB 11C aún no se carga en las partidas. Esa sustitución requiere el flujo asíncrono de carga, retargeting/contrato de animación y tratamiento de instancias de 11E.
- Las verificaciones estructurales no sustituyen una revisión visual de poses en Blender ni pruebas manuales dentro del juego.
