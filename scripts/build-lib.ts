import { rm } from 'node:fs/promises'
import { join, relative } from 'node:path'

const root = join(import.meta.dir, '..')
const outdir = join(root, 'dist')

await rm(outdir, { recursive: true, force: true })

const result = await Bun.build({
  entrypoints: [join(root, 'src/index.ts')],
  outdir,
  target: 'browser',
  format: 'esm',
  sourcemap: 'linked',
  // Keep the plugin registration imports (`@leafer-in/scale-fixed` and
  // `@leafer-in/viewport`). They are side-effect imports and are dropped when
  // Bun's tree-shaking is enabled.
  treeShaking: false,
  external: [
    'leafer-ui',
    '@leafer-ui/*',
    '@leafer-in/*',
    '@leafer/*',
    'color',
    '@awesome.me/webawesome/dist/components/*',
  ],
  naming: {
    entry: '[name].[ext]',
    chunk: '[name]-[hash].[ext]',
  },
})

for (const log of result.logs) console.log(log)
if (!result.success) process.exit(1)

for (const output of result.outputs) {
  console.log(relative(root, output.path))
}
