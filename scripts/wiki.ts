import { mkdir } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import type { DemoLocale } from '../src/demo/localePreference'

const root = join(import.meta.dir, '..')
const source = join(root, 'src', 'wiki')
const webAwesomePackage = import.meta
  .resolve('@awesome.me/webawesome/package.json')

export const wikiRoutes = [
  { route: '/wiki/', locale: 'en', automatic: true },
  { route: '/wiki/en/', locale: 'en', automatic: false },
  { route: '/wiki/zh-CN/', locale: 'zh-CN', automatic: false },
] as const

const copy = {
  en: {
    title: 'API Wiki',
    description: 'CadCanvas API reference and browser integration examples.',
    demo: 'Demo',
    perf: 'Performance',
    navigation: 'Site',
    languages: 'Language',
    contents: 'On this page',
    skip: 'Skip to API reference',
    code: 'Code example',
  },
  'zh-CN': {
    title: 'API 文档',
    description: 'CadCanvas API 参考与浏览器集成示例。',
    demo: '演示页',
    perf: '性能测试',
    navigation: '站点',
    languages: '语言',
    contents: '本页目录',
    skip: '跳到 API 参考',
    code: '代码示例',
  },
}

type WikiEntrypoints = { script: string; stylesheet: string }

export async function renderWikiPage(
  locale: DemoLocale,
  { script, stylesheet }: WikiEntrypoints,
  automatic = false,
) {
  const text = copy[locale]
  const wikiRoot = automatic ? './' : '../'
  const markdown = await Bun.file(
    join(root, 'docs', `wiki.${locale}.md`),
  ).text()
  const contents: string[] = []
  // This renders repository-authored Markdown only. Stable anchors precede
  // translated headings so both languages can share the same URL fragments.
  const article = Bun.markdown
    .html(markdown, { tagFilter: true })
    .replace(
      /<p><a id="([a-z][a-z0-9-]*)"><\/a><\/p>\s*<h([2-6])>(.*?)<\/h\2>/gs,
      (_, id: string, level: string, label: string) => {
        if (level === '2' || level === '3') {
          contents.push(
            `<li${level === '3' ? ' class="contents-subsection"' : ''}><a href="#${id}">${label}</a></li>`,
          )
        }
        return `<h${level} id="${id}">${label}</h${level}>`
      },
    )
    .replace('<h1>', '<h1 id="reference" tabindex="-1">')
    .replaceAll('<table>', '<div class="table-scroll"><table>')
    .replaceAll('</table>', '</table></div>')
    .replaceAll(/<th(?=[\s>])/g, '<th scope="col"')
    // Bun has already HTML-escaped the code. Keep it as text in the light DOM
    // so the examples are readable even before the component upgrades.
    .replaceAll(
      /<pre><code(?: class="language-([\w+-]+)")?>([\s\S]*?)<\/code><\/pre>/g,
      (_, language: string | undefined, code: string) =>
        `<wa-code-highlighter${language ? ` language="${language}"` : ''} label="${text.code}" without-dedent>${code}</wa-code-highlighter>`,
    )

  return `<!doctype html>
<html lang="${locale}"${automatic ? ' data-auto-locale' : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <meta name="description" content="${text.description}">
  <title>${text.title} · CadCanvas</title>
  <link rel="icon" href="${wikiRoot}assets/favicon.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${wikiRoot}assets/${stylesheet}">
  <script type="module" src="${wikiRoot}assets/${script}" data-webawesome="${wikiRoot}"></script>
</head>
<body>
  <a class="skip-link" href="#reference">${text.skip}</a>
  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="${wikiRoot}../"><img src="${wikiRoot}assets/favicon.svg" width="28" height="28" alt=""> CadCanvas</a>
      <nav class="site-nav" aria-label="${text.navigation}">
        <a href="${wikiRoot}../">${text.demo}</a>
        <a href="${wikiRoot}../perf.html">${text.perf}</a>
        <a href="./" aria-current="page">${text.title}</a>
      </nav>
      <nav class="languages" aria-label="${text.languages}">
        <a href="${wikiRoot}en/" lang="en" hreflang="en" data-locale="en"${locale === 'en' ? ' aria-current="page"' : ''}>English</a>
        <a href="${wikiRoot}zh-CN/" lang="zh-CN" hreflang="zh-CN" data-locale="zh-CN"${locale === 'zh-CN' ? ' aria-current="page"' : ''}>简体中文</a>
      </nav>
    </div>
  </header>
  <div class="layout">
    <nav class="contents" aria-labelledby="contents-title">
      <p id="contents-title">${text.contents}</p>
      <ul>${contents.join('\n')}</ul>
    </nav>
    <main class="reference">${article}</main>
  </div>
</body>
</html>
`
}

export async function buildWikiAssets() {
  const result = await Bun.build({
    entrypoints: [join(source, 'wiki.ts'), join(source, 'wiki.css')],
    target: 'browser',
    minify: true,
    naming: '[name]-[hash].[ext]',
  })
  if (!result.success)
    throw new AggregateError(result.logs, 'Wiki build failed')
  const bundles = result.outputs.map((output) => ({
    name: basename(output.path),
    data: output,
  }))
  const script = bundles.find(({ name }) => name.endsWith('.js'))?.name
  const stylesheet = bundles.find(({ name }) => name.endsWith('.css'))?.name
  if (!script || !stylesheet) throw new Error('Wiki entrypoints are missing')
  const files = [
    ...bundles,
    {
      name: 'favicon.svg',
      data: Bun.file(join(root, 'public', 'favicon.svg')),
    },
    // Web Awesome bundles TypeScript, but loads the Bash grammar on demand.
    {
      name: 'grammars/bash.js',
      data: Bun.file(
        new URL('./dist/assets/grammars/bash.js', webAwesomePackage),
      ),
    },
  ]
  return { entrypoints: { script, stylesheet }, files }
}

export async function buildWiki(outdir: string) {
  const { entrypoints, files } = await buildWikiAssets()
  const assetsDir = join(outdir, 'wiki', 'assets')
  await Promise.all([
    ...files.map(async ({ name, data }) => {
      const path = join(assetsDir, name)
      await mkdir(dirname(path), { recursive: true })
      await Bun.write(path, data)
    }),
    ...wikiRoutes.map(async ({ route, locale, automatic }) => {
      const dir = join(outdir, route)
      await mkdir(dir, { recursive: true })
      await Bun.write(
        join(dir, 'index.html'),
        await renderWikiPage(locale, entrypoints, automatic),
      )
    }),
  ])
}
