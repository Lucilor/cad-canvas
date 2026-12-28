import { describe, expect, test } from 'bun:test'
import {
  resolveCadWorkbenchLocale,
  workbenchMessages,
} from '../src/cad/workbenchLocale'

describe('workbench locale', () => {
  test('keeps English as the default and accepts Simplified Chinese', () => {
    expect(resolveCadWorkbenchLocale()).toBe('en')
    expect(resolveCadWorkbenchLocale('en')).toBe('en')
    expect(resolveCadWorkbenchLocale('zh-CN')).toBe('zh-CN')
    expect(workbenchMessages['zh-CN'].commands).toBe('CAD 命令')
  })

  test('rejects unsupported locale values from untyped callers', () => {
    for (const locale of ['fr', 'zh-TW', '', null, 0]) {
      expect(() => resolveCadWorkbenchLocale(locale)).toThrow(TypeError)
    }
  })
})
