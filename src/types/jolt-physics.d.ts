declare module 'jolt-physics/wasm-compat' {
  const initializeJolt: () => Promise<any>;
  export default initializeJolt;
}
