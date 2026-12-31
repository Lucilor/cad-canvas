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

// The old workbench theme key also stored a color scheme. Only the accent is
// workbench-specific now; the three site pages share a separate preference.
export function readWorkbenchAccent(): string {
  try {
    const value = JSON.parse(
      window.localStorage.getItem(workbenchThemeStorageKey) ?? 'null',
    )
    return typeof value?.accent === 'string' &&
      /^#[0-9a-f]{6}$/i.test(value.accent)
      ? value.accent
      : defaultWorkbenchTheme.accent
  } catch {
    return defaultWorkbenchTheme.accent
  }
}
