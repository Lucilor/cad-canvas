export type DemoLocale = 'en' | 'zh-CN'

export const defaultDemoLocale: DemoLocale = 'en'
export const demoLocaleStorageKey = 'cadcanvas:demo-locale:v1'

export function detectDemoLocale(
  language = globalThis.navigator?.language,
): DemoLocale {
  return language && /^zh(?:-|$)/i.test(language) ? 'zh-CN' : defaultDemoLocale
}

export function readDemoLocale(): DemoLocale {
  try {
    const saved = globalThis.localStorage?.getItem(demoLocaleStorageKey)
    if (saved === 'en' || saved === 'zh-CN') return saved
  } catch {
    // The browser may deny access to storage.
  }
  return detectDemoLocale()
}

export function saveDemoLocale(locale: DemoLocale): void {
  try {
    globalThis.localStorage?.setItem(demoLocaleStorageKey, locale)
  } catch {
    // The current page can still switch languages.
  }
}

export function resetDemoLocale(): DemoLocale {
  try {
    globalThis.localStorage?.removeItem(demoLocaleStorageKey)
  } catch {
    // Continue using the browser's preferred language on the current page.
  }
  return detectDemoLocale()
}
