import '@awesome.me/webawesome/dist/components/code-highlighter/code-highlighter.js'
import '@awesome.me/webawesome/dist/translations/zh-cn.js'
import { bindSiteHeader } from '../site/preferences'
import { installCadWebAwesomeTheme } from '../webAwesomeTheme'

const documentRoot = document.documentElement
const automatic = documentRoot.hasAttribute('data-auto-locale')
const articleLocale = documentRoot.lang === 'zh-CN' ? 'zh-CN' : 'en'
const reference = document.querySelector<HTMLElement>('.reference')
const header = document.querySelector<HTMLElement>('[data-site-header]')

if (reference) installCadWebAwesomeTheme(reference)
if (header) {
  bindSiteHeader(
    header,
    ({ locale, scheme }) => {
      reference?.classList.toggle('wa-dark', scheme === 'dark')
      if (locale === articleLocale) return
      const target = new URL(
        `${automatic ? './' : '../'}${locale}/`,
        location.href,
      )
      target.search = location.search
      target.hash = location.hash
      if (automatic) location.replace(target.href)
      else location.assign(target.href)
    },
    automatic ? undefined : articleLocale,
  )
}
