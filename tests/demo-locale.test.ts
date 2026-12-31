import { expect, test } from 'bun:test'
import {
  demoLocaleStorageKey,
  detectDemoLocale,
  readDemoLocale,
  resetDemoLocale,
  saveDemoLocale,
} from '../src/demo/localePreference'

test('detects Chinese regional and script locales', () => {
  for (const language of ['zh', 'zh-CN', 'zh-TW', 'zh-Hans-CN', 'ZH-HK']) {
    expect(detectDemoLocale(language)).toBe('zh-CN')
  }
})

test('defaults to English for missing and unsupported browser languages', () => {
  for (const language of ['', 'en-US', 'fr-FR', 'ja-JP', 'zho']) {
    expect(detectDemoLocale(language)).toBe('en')
  }
})

test('only manual choices override the browser locale until reset', () => {
  const originals = Object.getOwnPropertyDescriptors(globalThis)
  const storage = new Map<string, string>()
  Object.defineProperties(globalThis, {
    navigator: { configurable: true, value: { language: 'zh-TW' } },
    localStorage: {
      configurable: true,
      value: {
        getItem: (key: string) => storage.get(key),
        setItem: (key: string, value: string) => storage.set(key, value),
        removeItem: (key: string) => storage.delete(key),
      },
    },
  })
  try {
    expect(readDemoLocale()).toBe('zh-CN')
    expect(storage.size).toBe(0)
    storage.set(demoLocaleStorageKey, 'invalid')
    expect(readDemoLocale()).toBe('zh-CN')
    saveDemoLocale('en')
    expect(readDemoLocale()).toBe('en')
    expect(resetDemoLocale()).toBe('zh-CN')
    expect(storage.size).toBe(0)

    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('Storage blocked')
      },
    })
    expect(readDemoLocale()).toBe('zh-CN')
    expect(() => saveDemoLocale('en')).not.toThrow()
    expect(resetDemoLocale()).toBe('zh-CN')
  } finally {
    for (const key of ['navigator', 'localStorage'] as const) {
      const previous = originals[key]
      if (previous) Object.defineProperty(globalThis, key, previous)
      else Reflect.deleteProperty(globalThis, key)
    }
  }
})
