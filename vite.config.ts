import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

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
    // Node tests use Leafer's DOM-free display build; the library itself
    // imports the browser build so shapes share Leafer's plugin registry.
    resolve: mode === 'test' ? { alias: { 'leafer-ui': '@leafer-ui/core' } } : undefined,
    test: {
      // The DOM-free display build does not install a layout engine itself.
      setupFiles: ['./tests/setup.ts'],
    },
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
