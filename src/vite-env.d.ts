/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ENABLE_JOLT_LAB?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Changes with every build: online, both players must run the same one. */
declare const __BUILD_ID__: string;
