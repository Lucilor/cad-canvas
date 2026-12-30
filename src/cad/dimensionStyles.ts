import type {
  CadDimensionArrowBlock,
  CadDimensionArrowType,
  CadDimensionData,
  CadDimensionOverride,
  CadDimensionStyleData,
} from './types'
import { validateDimensionStyle } from './validators'

export const CAD_STANDARD_DIMENSION_STYLE_ID = 'standard'
const STANDARD_NAME = 'Standard'
export const DEFAULT_DIMENSION_TEXT_HEIGHT = 4
export const DIMENSION_ARROW_TYPES: Record<
  CadDimensionArrowBlock,
  CadDimensionArrowType
> = {
  '': 'closed',
  OPEN: 'open',
  OBLIQUE: 'tick',
}

/** Validates and detaches the style and its variables. */
export function normalizeCadDimensionStyle(
  input: unknown,
): CadDimensionStyleData {
  const style = validateDimensionStyle(input)
  // A named style must also work before any entity references it (e.g. in the preview).
  resolveStyleLengths(undefined, style, style.dimscale ?? 1)
  return style
}

/** Returns a style registry, including the built-in Standard style. */
export function normalizeCadDimensionStyles(
  input: unknown,
): Map<string, CadDimensionStyleData> {
  if (input !== undefined && !Array.isArray(input)) {
    throw new TypeError('Invalid dimensionStyles: expected an array')
  }
  const styles = new Map<string, CadDimensionStyleData>([
    [
      CAD_STANDARD_DIMENSION_STYLE_ID,
      { id: CAD_STANDARD_DIMENSION_STYLE_ID, name: STANDARD_NAME },
    ],
  ])
  const seenIds = new Set<string>()
  const seenNames = new Set<string>([STANDARD_NAME.toLowerCase()])
  for (const value of input ?? []) {
    const style = normalizeCadDimensionStyle(value)
    if (seenIds.has(style.id)) {
      throw new TypeError(`Duplicate dimension style id "${style.id}"`)
    }
    seenIds.add(style.id)
    if (style.id === CAD_STANDARD_DIMENSION_STYLE_ID) {
      style.name = STANDARD_NAME
    } else {
      const nameKey = style.name.toLowerCase()
      if (seenNames.has(nameKey)) {
        throw new TypeError(`Duplicate dimension style name "${style.name}"`)
      }
      seenNames.add(nameKey)
    }
    styles.set(style.id, style)
  }
  return styles
}

function scaleStyleLength(
  value: number,
  scale: number,
  field: string,
  positive = false,
): number {
  const scaled = value * scale
  if (!Number.isFinite(scaled) || (positive && scaled <= 0)) {
    throw new RangeError(`Scaled dimension style ${field} is out of range`)
  }
  return scaled
}

function resolveStyleLengths(
  local: CadDimensionOverride | undefined,
  style: CadDimensionStyleData | undefined,
  scale: number,
) {
  const resolved: Pick<
    CadDimensionOverride,
    'dimasz' | 'dimtxt' | 'dimexo' | 'dimexe' | 'dimgap'
  > = {}
  for (const key of [
    'dimasz',
    'dimtxt',
    'dimexo',
    'dimexe',
    'dimgap',
  ] as const) {
    const value =
      local?.[key] ??
      style?.[key] ??
      (key === 'dimtxt' && scale !== 1
        ? DEFAULT_DIMENSION_TEXT_HEIGHT
        : undefined)
    if (value !== undefined) {
      resolved[key] = scaleStyleLength(
        value,
        scale,
        key,
        key === 'dimasz' || key === 'dimtxt',
      )
    }
  }
  return resolved
}

/** Combines the named style and local overrides and consumes their scale for rendering. */
export function resolveCadDimensionStyle(
  data: CadDimensionData,
  style?: CadDimensionStyleData,
): CadDimensionData {
  const local = data.dimOverride
  if (style === undefined && local === undefined) return data
  const scale = local?.dimscale ?? style?.dimscale ?? 1
  const resolved: CadDimensionOverride = resolveStyleLengths(
    local,
    style,
    scale,
  )
  const arrow = local?.dimblk ?? style?.dimblk
  if (arrow !== undefined) resolved.dimblk = arrow
  return { ...data, dimOverride: resolved }
}
