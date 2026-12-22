import {localToolPresencePlugin} from './scripts/local-tool-presence-plugin'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'path'
import { fileURLToPath } from 'node:url'
import {localToolReleasePlugin} from './scripts/local-tool-release-plugin'
import { modelReaderRuntimePlugin } from './scripts/model-reader-runtime-plugin'
import { wikiHostingPlugin } from './scripts/wiki-hosting-plugin'
import { familyPagePlugin } from './scripts/family-page-plugin'

const root = fileURLToPath(new URL('./', import.meta.url))

export default defineConfig({
  base: process.env.VITE_BASE_URL || '/',
  plugins: [react(), tailwindcss(), localToolPresencePlugin(), modelReaderRuntimePlugin(), localToolReleasePlugin(), wikiHostingPlugin(), familyPagePlugin()],
  resolve: {
    alias: {
      '@': path.resolve(root, 'src'),
    },
  },
  build: {
    // Desktop app: the bundle is read off local disk, not downloaded. The
    // "chunk is larger than 500 kB" nag is advice for websites.
    chunkSizeWarningLimit: Number.POSITIVE_INFINITY,
    rollupOptions: {
      input: {
        // The app itself…
        main: path.resolve(root, 'index.html'),
        // …and the standalone floating capture window the global Ctrl+Shift+N
        // opens (electron/main.ts loads dist/quick-note.html directly).
        'quick-note': path.resolve(root, 'quick-note.html'),
      },
      output: {
        // three.js is only reachable from the lazy 3D view, and it is ~80% of
        // that view's chunk. Its own vendor chunk keeps both halves under the
        // lazy-chunk budget without changing when anything loads: the entry
        // never imports it, and it is fetched alongside World3D.
        manualChunks: (id) => (id.includes('/node_modules/three/') ? 'three' : undefined),
      },
    },
  },
  server: {
    port: 5174,
    // Without a screen nobody edits this program, and the profile can live inside its folder: every file that Electron
    // saved there reloaded the page, over and over, before it could draw anything.
    watch: process.env.WH_HEADLESS === '1' ? null : {
      // Compiled runtimes can be executing while the editor is open on Windows.
      ignored: ['**/native/bin/**', '**/native/target/**', '**/resources/proofing/**', '**/dependency-link.local/**'],
    },
  },
})
