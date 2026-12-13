// Sur Workers, sql.js ne peut pas lire son fichier .wasm sur le disque :
// on lui fournit le module WebAssembly importé au moment du bundle.
import initSqlJsOriginal from "../node_modules/sql.js/dist/sql-wasm.js";
import wasmModule from "../node_modules/sql.js/dist/sql-wasm.wasm";

export default function initSqlJs(options = {}) {
  return initSqlJsOriginal({
    ...options,
    instantiateWasm(imports, done) {
      const instance = new WebAssembly.Instance(wasmModule, imports);
      done(instance, wasmModule);
      return instance.exports;
    },
  });
}
