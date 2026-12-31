import type { DemoLocale } from '../demo/localePreference'

export type SitePage = 'demo' | 'performance' | 'wiki'

export const siteHeaderCopy = {
  en: {
    home: 'CadCanvas home',
    navigation: 'Site navigation',
    demo: 'Demo',
    performance: 'Performance',
    wiki: 'API Wiki',
    language: 'Language',
    appearance: 'Appearance',
    system: 'System',
    light: 'Light',
    dark: 'Dark',
  },
  'zh-CN': {
    home: 'CadCanvas 首页',
    navigation: '站点导航',
    demo: '演示',
    performance: '性能测试',
    wiki: 'API 文档',
    language: '语言',
    appearance: '外观',
    system: '跟随系统',
    light: '浅色',
    dark: '深色',
  },
}

const pages = [
  ['demo', ''],
  ['performance', 'perf.html'],
  ['wiki', 'wiki/'],
] as const

export function renderSiteHeaderContent(
  page: SitePage,
  base: string,
  locale: DemoLocale,
) {
  const text = siteHeaderCopy[locale]
  return `
    <a class="cad-site-brand" href="${base}" aria-label="${text.home}" data-site-label="home">
      <svg class="cad-site-mark" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5.5v21M5.5 16h21" stroke="currentColor" stroke-width="1.1" opacity=".36"/><path d="m9.5 22 6.5-12 6.5 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="16" r="2.6" fill="currentColor"/></svg>
      <strong>Cad<span>Canvas</span></strong>
    </a>
    <nav class="cad-site-nav" aria-label="${text.navigation}" data-site-label="navigation">
      ${pages.map(([id, path]) => `<a href="${id === 'wiki' && page === id ? './' : base + path}"${page === id ? ' aria-current="page"' : ''} data-site-copy="${id}">${text[id]}</a>`).join('')}
      <a class="cad-site-external" href="https://www.leaferjs.com/" target="_blank" rel="noreferrer">Leafer UI <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 11.5 11.5 4.5M6 4.5h5.5V10"/></svg></a>
    </nav>
    <div class="cad-site-preferences" hidden>
      <label class="cad-site-control">
        <span data-site-copy="language">${text.language}</span>
        <select data-site-language>
          <option lang="en" value="en"${locale === 'en' ? ' selected' : ''}>English</option>
          <option lang="zh-CN" value="zh-CN"${locale === 'zh-CN' ? ' selected' : ''}>简体中文</option>
        </select>
      </label>
      <label class="cad-site-control">
        <span data-site-copy="appearance">${text.appearance}</span>
        <select data-site-theme>
          <option value="system" data-site-copy="system">${text.system}</option>
          <option value="light" data-site-copy="light">${text.light}</option>
          <option value="dark" data-site-copy="dark">${text.dark}</option>
        </select>
      </label>
    </div>`
}

export function renderSiteHeader(
  page: SitePage,
  base: string,
  locale: DemoLocale,
) {
  return `<header class="cad-site-header" data-site-header>${renderSiteHeaderContent(page, base, locale)}</header>`
}
