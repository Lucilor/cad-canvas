import type { CadWorkbenchColorScheme } from '../index'

export interface DemoWorkbenchTheme {
  colorScheme: CadWorkbenchColorScheme
  accent: string
}

export const workbenchThemeStorageKey = 'cadcanvas:demo-theme:v1'
export const defaultWorkbenchTheme: DemoWorkbenchTheme = {
  colorScheme: 'dark',
  accent: '',
}

export function readWorkbenchTheme(): DemoWorkbenchTheme {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(workbenchThemeStorageKey) ?? 'null',
    )
    return {
      colorScheme:
        value?.colorScheme === 'light'
          ? 'light'
          : defaultWorkbenchTheme.colorScheme,
      accent:
        typeof value?.accent === 'string' &&
        /^#[0-9a-f]{6}$/i.test(value.accent)
          ? value.accent
          : defaultWorkbenchTheme.accent,
    }
  } catch {
    return { ...defaultWorkbenchTheme }
  }
}
