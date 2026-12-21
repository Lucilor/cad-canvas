import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const LEAFLER_MODULES = [
  /^leafer-ui($|\/)/,
  /^@leafer-ui\//,
  /^@leafer-in\//,
  /^@leafer\//,
]

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  if (mode === 'demo') {
    return {
      build: {
        outDir: 'dist-demo',
        rollupOptions: {
          input: {
            main: resolve(import.meta.dirname, 'index.html'),
            perf: resolve(import.meta.dirname, 'perf.html'),
          },
        },
      },
    }
  }

  return {
    build: {
      copyPublicDir: false,
      lib: {
        entry: resolve(import.meta.dirname, 'src/index.ts'),
        formats: ['es'],
        fileName: 'index',
      },
      rollupOptions: {
        external: LEAFLER_MODULES,
      },
      sourcemap: true,
    },
  }
})
