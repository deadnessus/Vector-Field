import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// No queres.games o jogo é uma pasta de arquivos estáticos em /jogar/<nome>/.
// Com base "./" o index.html aponta para ./assets/... e o jogo funciona em
// qualquer pasta, sem servidor. Para publicar: npm run build e copiar o
// conteúdo de dist/.
export default defineConfig({
  base: "./",
  resolve: { tsconfigPaths: true },
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port: 8080,
    strictPort: true,
  },
  preview: {
    host: "0.0.0.0",
    port: 8081,
    strictPort: true,
  },
  build: {
    outDir: "dist",
    assetsDir: "assets",
    sourcemap: false,
  },
});
