import indexHtml from '../index.html'
import perfHtml from '../perf.html'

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

const server = Bun.serve({
  port: readPort(),
  development: true,
  routes: {
    '/': indexHtml,
    '/index.html': indexHtml,
    '/perf': perfHtml,
    '/perf.html': perfHtml,
  },
  fetch() {
    return new Response('Not Found', { status: 404 })
  },
})

console.log(`CadCanvas demo:  ${server.url}`)
console.log(`CadCanvas stress: ${new URL('/perf.html', server.url)}`)
