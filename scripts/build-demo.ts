import { rm } from 'node:fs/promises'
import { join, relative } from 'node:path'
import tailwind from 'bun-plugin-tailwind'
import { buildWiki } from './wiki'

const root = join(import.meta.dir, '..')
const outdir = join(root, 'dist-demo')

await rm(outdir, { recursive: true, force: true })

const result = await Bun.build({
  entrypoints: [join(root, 'index.html'), join(root, 'perf.html')],
  outdir,
  target: 'browser',
  plugins: [tailwind],
  minify: true,
  sourcemap: 'linked',
  splitting: true,
  naming: {
    entry: '[name].[ext]',
    chunk: 'assets/[name]-[hash].[ext]',
    asset: 'assets/[name]-[hash].[ext]',
  },
})

for (const log of result.logs) console.log(log)
if (!result.success) process.exit(1)

await buildWiki(outdir)

for (const output of result.outputs) {
  console.log(relative(root, output.path))
}
