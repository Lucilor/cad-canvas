import {
  demoLocaleStorageKey,
  readDemoLocale,
  resetDemoLocale,
  saveDemoLocale,
  type DemoLocale,
} from '../demo/localePreference'
import { siteHeaderCopy } from './header'
import {
  normalizeSiteTheme,
  resolveSiteTheme,
  siteThemeStorageKey,
  type SiteColorScheme,
  type SiteTheme,
} from './theme'

const preferenceEvent = 'cadcanvas:site-preferences'
const darkQuery = '(prefers-color-scheme: dark)'

function readSiteTheme(): SiteTheme {
  try {
    return normalizeSiteTheme(localStorage.getItem(siteThemeStorageKey))
  } catch {
    return 'system'
  }
}

function saveSiteTheme(theme: SiteTheme): void {
  try {
    if (theme === 'system') localStorage.removeItem(siteThemeStorageKey)
    else localStorage.setItem(siteThemeStorageKey, theme)
  } catch {
    // Apply the preference even when storage is unavailable.
  }
}

export function resetSitePreferences(): void {
  resetDemoLocale()
  saveSiteTheme('system')
  window.dispatchEvent(new Event(preferenceEvent))
}

export function readSiteColorScheme(): SiteColorScheme {
  return resolveSiteTheme(readSiteTheme(), matchMedia(darkQuery).matches)
}

interface SitePreferences {
  locale: DemoLocale
  scheme: SiteColorScheme
}

export function bindSiteHeader(
  header: HTMLElement,
  update: (state: SitePreferences) => void,
  fixedLocale?: DemoLocale,
): () => void {
  const texts = header.querySelectorAll<HTMLElement>('[data-site-copy]')
  const labels = header.querySelectorAll<HTMLElement>('[data-site-label]')
  const language = header.querySelector<HTMLSelectElement>(
    '[data-site-language]',
  )
  const appearance =
    header.querySelector<HTMLSelectElement>('[data-site-theme]')
  const preferences = header.querySelector<HTMLElement>('.cad-site-preferences')
  if (!language || !appearance || !preferences)
    throw new Error('Missing site header controls')
  preferences.hidden = false
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="color-scheme"]',
  )
  const system = matchMedia(darkQuery)
  const controller = new AbortController()
  const options = { signal: controller.signal }
  let locale = fixedLocale ?? readDemoLocale()
  let theme = readSiteTheme()

  const apply = () => {
    const scheme = resolveSiteTheme(theme, system.matches)
    if (meta) meta.content = theme === 'system' ? 'light dark' : theme
    language.value = locale
    appearance.value = theme
    const text = siteHeaderCopy[locale]
    for (const element of texts) {
      const translation = text[element.dataset.siteCopy as keyof typeof text]
      if (element.textContent !== translation) element.textContent = translation
    }
    for (const element of labels) {
      element.setAttribute(
        'aria-label',
        text[element.dataset.siteLabel as keyof typeof text],
      )
    }
    update({ locale, scheme })
  }

  function refresh() {
    locale = fixedLocale ?? readDemoLocale()
    theme = readSiteTheme()
    apply()
  }

  language.addEventListener(
    'change',
    () => {
      locale = language.value === 'zh-CN' ? 'zh-CN' : 'en'
      saveDemoLocale(locale)
      apply()
    },
    options,
  )
  appearance.addEventListener(
    'change',
    () => {
      theme = normalizeSiteTheme(appearance.value)
      saveSiteTheme(theme)
      apply()
    },
    options,
  )
  system.addEventListener('change', apply, options)
  window.addEventListener(
    'languagechange',
    () => {
      if (!fixedLocale) locale = readDemoLocale()
      apply()
    },
    options,
  )
  window.addEventListener(
    'storage',
    (event) => {
      if (
        event.key === null ||
        event.key === demoLocaleStorageKey ||
        event.key === siteThemeStorageKey
      )
        refresh()
    },
    options,
  )
  window.addEventListener(
    'pageshow',
    (event) => {
      if (event.persisted) refresh()
    },
    options,
  )
  window.addEventListener(preferenceEvent, refresh, options)
  apply()
  return () => controller.abort()
}
