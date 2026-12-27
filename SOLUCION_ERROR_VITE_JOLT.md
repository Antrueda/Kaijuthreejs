# Solución del error de resolución de Jolt en Vite

## Cambio aplicado en el proyecto

El puente de física carga ahora Jolt de forma diferida desde la entrada principal oficial:

```ts
const module = await import('jolt-physics');
```

La entrada principal del paquete `jolt-physics@1.1.2` apunta a la distribución `wasm-compat`, que integra el binario WASM en el bundle. Esta forma de importación está documentada por el proyecto oficial JoltPhysics.js.

## Pasos en el equipo local

Ejecuta los comandos desde la carpeta que contiene `package.json`:

```bash
npm install
npm ls jolt-physics
npm run dev
```

La salida de `npm ls jolt-physics` debe mostrar `jolt-physics@1.1.2`.

Si no aparece instalado:

```bash
npm install jolt-physics@1.1.2
npm run dev
```

Si la instalación quedó incompleta, detén Vite y reconstruye `node_modules` desde el lockfile:

```bash
npm ci
npm run dev
```

## Cómo interpretar el error

El mensaje `Failed to resolve import ... Does the file exist?` se produce durante el análisis de módulos de Vite. Puede indicar que el paquete no está presente en `node_modules` o que la instalación está incompleta. El proyecto mantiene `jolt-physics@1.1.2` en `dependencies` y en `package-lock.json`.

No se debe copiar manualmente un archivo WASM ni cambiar la versión de Jolt para corregir este error. Primero hay que completar la instalación npm desde la raíz correcta.

## Verificación realizada en este paquete

- La dependencia `jolt-physics@1.1.2` figura en `package.json`.
- El lockfile fija la misma versión y el tarball oficial.
- El import dinámico usa ahora la entrada principal del paquete.
- Se eliminó el stub ambient local para utilizar las declaraciones TypeScript incluidas por el paquete npm.
- `npm run verify:physics-11g` valida las 28 comprobaciones estáticas del prototipo.

Este entorno de empaquetado no contiene `node_modules` y no pudo acceder al registro npm, por lo que no se pudo ejecutar el resolvedor de Vite ni verificar el runtime WASM aquí. La instalación local indicada arriba sigue siendo necesaria.
