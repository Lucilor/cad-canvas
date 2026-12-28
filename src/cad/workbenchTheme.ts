const colorProperties = {
  background: '--cad-ui-bg',
  border: '--cad-ui-line',
  text: '--cad-ui-fg',
  mutedText: '--cad-ui-muted',
  highlight: '--cad-ui-highlight',
  accent: '--cad-ui-accent',
  menuBarBackground: '--cad-workbench-menubar-background',
  menuBackground: '--cad-workbench-menu-background',
  menuHighlight: '--cad-workbench-menu-hover',
  menuBarBorder: '--cad-workbench-menubar-border',
  menuBorder: '--cad-workbench-menu-border',
  menuSeparator: '--cad-workbench-menu-separator',
  menuHintText: '--cad-workbench-menu-hint',
  inspectorBackground: '--cad-workbench-inspector-background',
  inspectorHighlight: '--cad-workbench-inspector-hover',
  statusBarBackground: '--cad-workbench-status-background',
  statusBarHighlight: '--cad-workbench-status-hover',
  inputBackground: '--cad-workbench-input-background',
  errorBackground: '--cad-workbench-error-background',
  errorBorder: '--cad-workbench-error-border',
  errorText: '--cad-workbench-error-text',
} as const

export type CadWorkbenchColorScheme = 'dark' | 'light'

export type CadWorkbenchColors = Partial<
  Record<keyof typeof colorProperties, string>
>

export interface CadWorkbenchTheme {
  /** Base palette and native control appearance. Defaults to dark. */
  colorScheme?: CadWorkbenchColorScheme
  /** CSS colors overriding individual tokens of the base palette. */
  colors?: CadWorkbenchColors
}

/** @internal Creates an instance-local theme without rebuilding the workbench. */
export function createCadWorkbenchTheme(
  style: Pick<CSSStyleDeclaration, 'setProperty' | 'removeProperty'>,
  supportsColor = (color: string) => CSS.supports('color', color),
) {
  let current: CadWorkbenchTheme = { colorScheme: 'dark', colors: {} }
  return {
    getTheme(): CadWorkbenchTheme {
      return { colorScheme: current.colorScheme, colors: { ...current.colors } }
    },
    setTheme(theme: CadWorkbenchTheme = {}): void {
      const colorScheme = theme.colorScheme ?? 'dark'
      if (colorScheme !== 'dark' && colorScheme !== 'light') {
        throw new TypeError('Workbench color scheme must be dark or light')
      }
      const colors: CadWorkbenchColors = {}
      const keys = Object.keys(colorProperties) as (keyof CadWorkbenchColors)[]
      for (const key of keys) {
        const value = theme.colors?.[key]
        if (value === undefined) continue
        if (typeof value !== 'string' || !supportsColor(value)) {
          throw new TypeError(`Invalid workbench color: ${key}`)
        }
        colors[key] = value
      }
      style.setProperty('color-scheme', colorScheme)
      for (const key of keys) {
        const value = colors[key]
        if (value !== undefined) style.setProperty(colorProperties[key], value)
        else if (current.colors?.[key] !== undefined)
          style.removeProperty(colorProperties[key])
      }
      current = { colorScheme, colors }
    },
  }
}
