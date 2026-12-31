import { join, sep } from 'node:path'

const root = join(import.meta.dir, '..', 'dist-demo')

if (!(await Bun.file(join(root, 'index.html')).exists())) {
  console.error('dist-demo is missing. Run `bun run build:demo` first.')
  process.exit(1)
}

function readPort(): number {
  const raw = process.env.PORT
  if (raw === undefined) return 4173
  const port = Number(raw)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`Invalid PORT: ${raw}`)
    process.exit(1)
  }
  return port
}

const server = Bun.serve({
  port: readPort(),
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 })
    }

    try {
      const url = new URL(request.url)
      let pathname = decodeURIComponent(url.pathname)
      if (pathname === '/perf') pathname = '/perf.html'
      if (/^\/wiki(?:\/(?:en|zh-CN))?$/.test(pathname)) {
        url.pathname += '/'
        return Response.redirect(url.href, 308)
      }
      if (pathname.endsWith('/')) pathname += 'index.html'

      const filePath = join(root, pathname)
      if (filePath !== root && !filePath.startsWith(root + sep)) {
        return new Response('Not Found', { status: 404 })
      }

      const file = Bun.file(filePath)
      if (!(await file.exists())) {
        return new Response('Not Found', { status: 404 })
      }
      if (request.method === 'HEAD') {
        return new Response(null, { headers: { 'content-type': file.type } })
      }
      return new Response(file)
    } catch {
      return new Response('Not Found', { status: 404 })
    }
  },
})

console.log(`CadCanvas preview: ${server.url}`)
