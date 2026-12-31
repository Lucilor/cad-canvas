import { createContext, useContext } from 'react'
import type { CadWorkbenchLocale } from '../index'
import { defaultDemoLocale } from './localePreference'

export const DemoLocaleContext =
  createContext<CadWorkbenchLocale>(defaultDemoLocale)

export function demoText(locale: CadWorkbenchLocale, zh: string, en: string) {
  return locale === 'zh-CN' ? zh : en
}

export function useDemoText() {
  const locale = useContext(DemoLocaleContext)
  return (zh: string, en: string) => demoText(locale, zh, en)
}
