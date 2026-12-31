import { readDemoLocale, saveDemoLocale } from '../demo/localePreference'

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
