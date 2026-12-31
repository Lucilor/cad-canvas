import '@awesome.me/webawesome/dist/components/code-highlighter/code-highlighter.js'
import '@awesome.me/webawesome/dist/translations/zh-cn.js'
import { readDemoLocale, saveDemoLocale } from '../demo/localePreference'
import { installCadWebAwesomeTheme } from '../webAwesomeTheme'

const reference = document.querySelector<HTMLElement>('.reference')
if (reference) {
  installCadWebAwesomeTheme(reference)
  const scheme = matchMedia('(prefers-color-scheme: dark)')
  const syncTheme = ({ matches }: MediaQueryList | MediaQueryListEvent) => {
    reference.classList.toggle('wa-dark', matches)
  }
  syncTheme(scheme)
  scheme.addEventListener('change', syncTheme)
}

const localeLinks = Array.from(
  document.querySelectorAll<HTMLAnchorElement>('.languages a[data-locale]'),
)

function updateLocaleLinks() {
  for (const link of localeLinks) {
    const url = new URL(link.href)
    url.hash = location.hash
    link.href = url.href
  }
}

updateLocaleLinks()
window.addEventListener('hashchange', updateLocaleLinks)

for (const link of localeLinks) {
  link.addEventListener('click', () => {
    saveDemoLocale(link.dataset.locale === 'zh-CN' ? 'zh-CN' : 'en')
  })
}

if (
  document.documentElement.hasAttribute('data-auto-locale') &&
  readDemoLocale() === 'zh-CN'
) {
  const target = localeLinks.find((link) => link.dataset.locale === 'zh-CN')
  if (target) location.replace(target.href)
}
