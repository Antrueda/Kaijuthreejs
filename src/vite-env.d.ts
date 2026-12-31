/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ENABLE_JOLT_LAB?: string;
  readonly VITE_ICE_URL?: string;
  readonly VITE_TURN_URLS?: string;
  readonly VITE_TURN_USERNAME?: string;
  readonly VITE_TURN_CREDENTIAL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Changes with the code in src: online, both players must run the same one. */
declare const __BUILD_ID__: string;
