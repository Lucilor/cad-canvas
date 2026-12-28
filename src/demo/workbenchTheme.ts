import type { CadWorkbenchColorScheme } from '../index'

export interface DemoWorkbenchTheme {
  colorScheme: CadWorkbenchColorScheme
  accent: string
}

export const workbenchThemeStorageKey = 'cadcanvas:demo-theme:v1'

export function readWorkbenchTheme(): DemoWorkbenchTheme {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(workbenchThemeStorageKey) ?? 'null',
    )
    return {
      colorScheme: value?.colorScheme === 'light' ? 'light' : 'dark',
      accent:
        typeof value?.accent === 'string' &&
        /^#[0-9a-f]{6}$/i.test(value.accent)
          ? value.accent
          : '',
    }
  } catch {
    return { colorScheme: 'dark', accent: '' }
  }
}
