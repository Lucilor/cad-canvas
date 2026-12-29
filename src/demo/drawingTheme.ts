import type { IUI } from 'leafer-ui'
import { parseCssColor, rgbToHex, type CadRgbColor } from '../cad/color'
import type { CadEntityRenderer } from '../cad/types'
import type { DemoWorkbenchTheme } from './workbenchTheme'

export function demoDrawingBackground(
  scheme: DemoWorkbenchTheme['colorScheme'],
): string {
  return scheme === 'light' ? '#f7f9fc' : '#101820'
}

function mix(from: CadRgbColor, to: CadRgbColor, amount: number): CadRgbColor {
  const channel = (a: number, b: number) => Math.round(a + (b - a) * amount)
  return {
    r: channel(from.r, to.r),
    g: channel(from.g, to.g),
    b: channel(from.b, to.b),
  }
}

/** Tints the seed drawing's rendered views, leaving stored CAD colors intact. */
export function createDemoDrawingRenderer(
  ids: ReadonlySet<string>,
  { colorScheme, accent }: DemoWorkbenchTheme,
): CadEntityRenderer {
  const light = colorScheme === 'light'
  const background = parseCssColor(demoDrawingBackground(colorScheme))!
  const neutralInk = parseCssColor(light ? '#172b40' : '#d2eaff')!
  const accentRgb =
    parseCssColor(accent) ?? parseCssColor(light ? '#0284c7' : '#61cfff')!
  const ink = mix(neutralInk, accentRgb, 0.25)

  function tint(value: unknown, surface: boolean): string | undefined {
    if (typeof value !== 'string') return undefined
    const rgb = parseCssColor(value)
    if (rgb === undefined) return undefined
    return rgbToHex(
      surface
        ? mix(background, mix(rgb, accentRgb, 0.25), light ? 0.2 : 0.3)
        : mix(rgb, ink, light ? 0.4 : 0.65),
    )
  }

  function tintView(view: IUI, surface: boolean): void {
    const stroke = tint(view.stroke, false)
    const fill = tint(view.fill, surface)
    if (stroke !== undefined) view.stroke = stroke
    if (fill !== undefined) view.fill = fill
  }

  return ({ entity, defaultView }) => {
    if (!ids.has(entity.id)) return
    if (entity.type === 'dimension') {
      // Dimension text and arrowheads use fill as ink, not as a surface.
      for (const child of defaultView.children ?? []) tintView(child, false)
    } else {
      tintView(defaultView, entity.type !== 'mtext')
    }
    // Keep the built-in view and its normal hit-testing path.
  }
}
