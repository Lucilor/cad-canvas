import { createContext, useContext } from 'react'
import type { CadWorkbenchLocale } from '../index'

export const demoLocaleStorageKey = 'cadcanvas:demo-locale:v1'

export function readDemoLocale(): CadWorkbenchLocale {
  try {
    if (window.localStorage.getItem(demoLocaleStorageKey) === 'en') return 'en'
  } catch {
    // Browser storage can be unavailable.
  }
  return 'zh-CN'
}

export const DemoLocaleContext = createContext<CadWorkbenchLocale>('zh-CN')

export function demoText(locale: CadWorkbenchLocale, zh: string, en: string) {
  return locale === 'zh-CN' ? zh : en
}

export function useDemoText() {
  const locale = useContext(DemoLocaleContext)
  return (zh: string, en: string) => demoText(locale, zh, en)
}
