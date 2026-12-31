import indexHtml from '../index.html'
import perfHtml from '../perf.html'
import { buildWikiAssets, renderWikiPage, wikiRoutes } from './wiki'

function readPort(): number {
  const raw = process.env.PORT
  if (raw === undefined) return 5173
  const port = Number(raw)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Invalid PORT: ${raw}`)
    process.exit(1)
  }
  return port
}

const { entrypoints, files: wikiAssets } = await buildWikiAssets()
const server = Bun.serve({
  port: readPort(),
  development: true,
  routes: {
    '/': indexHtml,
    '/index.html': indexHtml,
    '/perf': perfHtml,
    '/perf.html': perfHtml,
    ...Object.fromEntries(
      wikiRoutes.flatMap(({ route, locale, automatic }) => [
        [
          route,
          async () =>
            new Response(await renderWikiPage(locale, entrypoints, automatic), {
              headers: { 'content-type': 'text/html; charset=utf-8' },
            }),
        ],
        [route.slice(0, -1), () => Response.redirect(route, 308)],
        [`${route}index.html`, () => Response.redirect(route, 308)],
      ]),
    ),
    ...Object.fromEntries(
      wikiAssets.map(({ name, data }) => [
        `/wiki/assets/${name}`,
        () => new Response(data, { headers: { 'content-type': data.type } }),
      ]),
    ),
  },
  fetch() {
    return new Response('Not Found', { status: 404 })
  },
})

console.log(`CadCanvas demo:  ${server.url}`)
console.log(`CadCanvas stress: ${new URL('/perf.html', server.url)}`)
console.log(`CadCanvas wiki:   ${new URL('/wiki/', server.url)}`)
