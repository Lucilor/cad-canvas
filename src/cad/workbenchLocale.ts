export type CadWorkbenchLocale = 'en' | 'zh-CN'

export function resolveCadWorkbenchLocale(
  locale: unknown = 'en',
): CadWorkbenchLocale {
  if (locale === 'en' || locale === 'zh-CN') return locale
  throw new TypeError('CadCanvas ui.locale must be "en" or "zh-CN"')
}

export const workbenchMessages = {
  en: {
    commands: 'CAD commands',
    dismiss: 'Dismiss',
    error: 'Operation failed:',
  },
  'zh-CN': {
    commands: 'CAD 命令',
    dismiss: '关闭',
    error: '操作失败：',
  },
} as const
