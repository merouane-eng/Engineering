import { createRequire } from "node:module";
import { dirname } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const require = createRequire(import.meta.url);

export default defineConfig({
  base: "/stock-pro/",
  plugins: [react()],
  resolve: {
    alias: {
      react: dirname(require.resolve("react/package.json")),
      "react-dom": dirname(require.resolve("react-dom/package.json"))
    }
  },
  build: { outDir: "../client/dist/stock-pro", emptyOutDir: true },
  server: { host: "0.0.0.0", port: 5173 }
});
