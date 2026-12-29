import palette from '@awesome.me/webawesome/dist/styles/color/palettes/default.css' with { type: 'text' }
import brand from '@awesome.me/webawesome/dist/styles/color/variants/brand.css' with { type: 'text' }
import danger from '@awesome.me/webawesome/dist/styles/color/variants/danger.css' with { type: 'text' }
import neutral from '@awesome.me/webawesome/dist/styles/color/variants/neutral.css' with { type: 'text' }
import success from '@awesome.me/webawesome/dist/styles/color/variants/success.css' with { type: 'text' }
import warning from '@awesome.me/webawesome/dist/styles/color/variants/warning.css' with { type: 'text' }
import theme from '@awesome.me/webawesome/dist/styles/themes/default.css' with { type: 'text' }

// Import only the default theme and its palette/variants, not Web Awesome's
// global native-element styles. Keep the tokens local to each CAD UI, so a
// library consumer doesn't have to import CSS or change its page's theme.
// Explicitly match a dark scope root as well as dark descendants. An
// implicit scoped selector like `.wa-dark` only matches descendants.
const scopedTheme = theme.replace(
  '  .wa-dark,',
  '  :scope.wa-dark,\n  .wa-dark,',
)
const css = [palette, brand, danger, neutral, success, warning, scopedTheme]
  .map((source) =>
    source
      .replace(/^@import[^\n]*\n/gm, '')
      .replaceAll(':where(:root)', ':where(:scope)')
      .replace(/^ {4}color: var\(--wa-color-text-normal\);\n/gm, ''),
  )
  .join('\n')

const themeAttribute = 'data-cad-webawesome-theme'

export function installCadWebAwesomeTheme(element: HTMLElement): void {
  element.classList.add('cad-wa-theme')
  const root = element.getRootNode()
  const target =
    root.nodeType === 11
      ? (root as DocumentFragment)
      : element.ownerDocument.head
  if (target.querySelector(`style[${themeAttribute}]`)) return

  const style = element.ownerDocument.createElement('style')
  style.setAttribute(themeAttribute, '')
  style.textContent = `@layer wa-color-palette, wa-color-variant, wa-theme;
@scope (.cad-wa-theme) {
${css}
}`
  target.append(style)
}
