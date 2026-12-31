import { expect, test } from 'bun:test'
import { renderWikiPage } from '../scripts/wiki'

test('the wiki renders localized static HTML with matching deep links', async () => {
  const [en, zh] = await Promise.all([
    renderWikiPage('en'),
    renderWikiPage('zh-CN'),
  ])
  expect(en).toContain('<html lang="en">')
  expect(zh).toContain('<html lang="zh-CN">')
  expect(en).toContain('<title>API Wiki · CadCanvas</title>')
  expect(zh).toContain('<title>API 文档 · CadCanvas</title>')

  const headingIds = (html: string) =>
    Array.from(html.matchAll(/<h[2-6] id="([^"]+)"/g), ([, id]) => id)
  const ids = headingIds(en)
  expect(ids.length).toBeGreaterThan(10)
  expect(new Set(ids).size).toBe(ids.length)
  expect(headingIds(zh)).toEqual(ids)

  for (const html of [en, zh]) {
    expect(html).toContain('<h1 id="reference" tabindex="-1">')
    expect(html).toContain('<table>')
    expect(html).toContain('<pre tabindex="0"')
    const targets = new Set(
      Array.from(html.matchAll(/\bid="([^"]+)"/g), ([, id]) => id),
    )
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
      expect(targets.has(id)).toBe(true)
    }
  }
})

test('the wiki landing and explicit locale pages work under a project prefix', async () => {
  const projectBase = 'https://example.github.io/cad-canvas'
  const landing = await renderWikiPage('en', true)
  expect(landing).toContain('<html lang="en" data-auto-locale>')

  for (const [route, html] of [
    ['/wiki/', landing],
    ['/wiki/en/', await renderWikiPage('en')],
    ['/wiki/zh-CN/', await renderWikiPage('zh-CN')],
  ]) {
    const urls = Array.from(
      html.matchAll(/(?:href|src)="(\.[^"]*)"/g),
      ([, path]) => new URL(path, projectBase + route).href,
    )
    expect(urls).toContain(`${projectBase}/perf.html`)
    expect(urls).toContain(`${projectBase}/wiki/en/`)
    expect(urls).toContain(`${projectBase}/wiki/zh-CN/`)
    expect(urls).toContain(`${projectBase}/wiki/assets/wiki.js`)
    expect(urls).toContain(`${projectBase}/wiki/assets/wiki.css`)
  }
})
