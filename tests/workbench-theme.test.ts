import { expect, test } from 'bun:test'
import { createCadWorkbenchTheme } from '../src/cad/workbenchTheme'

function fixture() {
  const styles = new Map<string, string>()
  const theme = createCadWorkbenchTheme(
    {
      setProperty: (key, value) => {
        styles.set(key, value ?? '')
      },
      removeProperty: (key) => {
        const previous = styles.get(key) ?? ''
        styles.delete(key)
        return previous
      },
    },
    (color) => /^#[0-9a-f]{6}$/.test(color),
  )
  return { styles, theme }
}

test('workbench palettes are isolated, copied and replaced instead of merged', () => {
  const first = fixture()
  const second = fixture()
  const colors = { accent: '#6633cc', menuBackground: '#eeffff' }
  first.theme.setTheme({ colorScheme: 'light', colors })
  colors.accent = '#000000'
  const snapshot = first.theme.getTheme()
  if (snapshot.colors) snapshot.colors.accent = '#ffffff'
  expect(first.theme.getTheme().colors?.accent).toBe('#6633cc')
  expect(first.styles.get('color-scheme')).toBe('light')
  expect(first.styles.get('--cad-workbench-menu-background')).toBe('#eeffff')
  expect(second.styles.size).toBe(0)
  first.theme.setTheme()
  expect(first.styles.get('color-scheme')).toBe('dark')
  expect(first.styles.has('--cad-ui-accent')).toBe(false)
  expect(first.styles.has('--cad-workbench-menu-background')).toBe(false)
})

test('global and module colors map to independent properties', () => {
  const { theme, styles } = fixture()
  theme.setTheme({
    colors: {
      background: '#1e3a8a',
      highlight: '#2563eb',
      inspectorBackground: '#172554',
      inspectorHighlight: '#1d4ed8',
      statusBarHighlight: '#3730a3',
    },
  })
  expect(styles.get('--cad-ui-bg')).toBe('#1e3a8a')
  expect(styles.get('--cad-ui-highlight')).toBe('#2563eb')
  expect(styles.get('--cad-workbench-inspector-background')).toBe('#172554')
  expect(styles.get('--cad-workbench-inspector-hover')).toBe('#1d4ed8')
  expect(styles.get('--cad-workbench-status-hover')).toBe('#3730a3')
  theme.setTheme({ colors: { background: '#1e3a8a', highlight: '#2563eb' } })
  expect(styles.get('--cad-ui-bg')).toBe('#1e3a8a')
  expect(styles.has('--cad-workbench-inspector-background')).toBe(false)
  expect(styles.has('--cad-workbench-inspector-hover')).toBe(false)
  expect(styles.has('--cad-workbench-status-hover')).toBe(false)
})

test('an invalid theme leaves the current palette untouched', () => {
  const { theme, styles } = fixture()
  theme.setTheme({ colors: { accent: '#6633cc' } })
  expect(() =>
    theme.setTheme({ colorScheme: 'light', colors: { accent: 'not-a-color' } }),
  ).toThrow(TypeError)
  expect(styles.get('color-scheme')).toBe('dark')
  expect(styles.get('--cad-ui-accent')).toBe('#6633cc')
})
