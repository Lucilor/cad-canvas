import { expect, test } from 'bun:test'
import { buildWikiAssets, renderWikiPage as renderPage } from '../scripts/wiki'

const { entrypoints, files } = await buildWikiAssets()
const renderWikiPage = (locale: 'en' | 'zh-CN', automatic = false) =>
  renderPage(locale, entrypoints, automatic)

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
    expect(html).toContain('<meta name="color-scheme" content="light dark">')
    expect(html).toContain('<h1 id="reference" tabindex="-1">')
    expect(html).toContain('<table>')
    const targets = new Set(
      Array.from(html.matchAll(/\bid="([^"]+)"/g), ([, id]) => id),
    )
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) {
      expect(targets.has(id)).toBe(true)
    }
  }
})

test('both Wiki editions preserve fenced code in localized highlighters', async () => {
  for (const [locale, label] of [
    ['en', 'Code example'],
    ['zh-CN', '代码示例'],
  ] as const) {
    const markdown = await Bun.file(
      new URL(`../docs/wiki.${locale}.md`, import.meta.url),
    ).text()
    const original = Bun.markdown.html(markdown, { tagFilter: true })
    const html = await renderWikiPage(locale)
    const expected = Array.from(
      original.matchAll(
        /<pre><code class="language-(\w+)">([\s\S]*?)<\/code><\/pre>/g,
      ),
      ([, language, code]) => [language, code],
    )
    const rendered = Array.from(
      html.matchAll(
        /<wa-code-highlighter language="(\w+)" label="([^"]+)" without-dedent>([\s\S]*?)<\/wa-code-highlighter>/g,
      ),
      ([, language, actualLabel, code]) => {
        expect(actualLabel).toBe(label)
        return [language, code]
      },
    )
    expect(expected.length).toBeGreaterThan(0)
    expect(new Set(expected.map(([language]) => language))).toEqual(
      new Set(['bash', 'ts']),
    )
    expect(rendered).toEqual(expected)
    expect(html).not.toContain('<pre>')
    expect(html).toContain('<code>') // Inline code remains inline.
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
    expect(urls).toContain(`${projectBase}/wiki/assets/${entrypoints.script}`)
    expect(urls).toContain(
      `${projectBase}/wiki/assets/${entrypoints.stylesheet}`,
    )
    const [, base] = /data-webawesome="([^"]+)"/.exec(html) ?? []
    expect(base).toBeDefined()
    expect(new URL(base, projectBase + route).href).toBe(`${projectBase}/wiki/`)
  }
})

test('Wiki bundles are fingerprinted while the grammar keeps its Web Awesome path', async () => {
  expect(entrypoints.script).toMatch(/^wiki-[\w-]+\.js$/)
  expect(entrypoints.stylesheet).toMatch(/^wiki-[\w-]+\.css$/)
  expect(files.map(({ name }) => name)).toContain(entrypoints.script)
  expect(files.map(({ name }) => name)).toContain(entrypoints.stylesheet)
  const bash = files.find(({ name }) => name === 'grammars/bash.js')
  expect(bash).toBeDefined()
  expect(await bash?.data.text()).toContain('source.shell')
})
