// Builds opencode-http-nu's desktop entry (main + setup) into dist/gui-experimental.cjs.
import { gui } from "@opencode/plugin/gui/vite"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [gui({ entry: "src/gui.tsx", outFile: "dist/gui-experimental.cjs" })],
  build: { minify: false },
})
