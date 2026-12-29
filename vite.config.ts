import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { searchDbPlugin } from './scripts/search-db.mjs'

// One self-contained HTML file: the claude.ai artifact needs every script and style inline.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), viteSingleFile({ removeViteModuleLoader: true }), searchDbPlugin()],
  build: {
    target: 'es2022',
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 4000,
  },
  server: { port: 5190, strictPort: true, watch: { ignored: ['**/local-data/**'] } },
})
