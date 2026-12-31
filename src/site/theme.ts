export type SiteTheme = 'system' | 'light' | 'dark'
export type SiteColorScheme = Exclude<SiteTheme, 'system'>
export const siteThemeStorageKey = 'cadcanvas:site-theme:v1'

export function normalizeSiteTheme(value: unknown): SiteTheme {
  return value === 'light' || value === 'dark' ? value : 'system'
}

export function resolveSiteTheme(
  theme: SiteTheme,
  systemIsDark: boolean,
): SiteColorScheme {
  return theme === 'system' ? (systemIsDark ? 'dark' : 'light') : theme
}
