import { ACI_HEX } from './aci-colors'

/** ACI sentinel meaning "inherit the enclosing block reference color". */
export const CAD_COLOR_BY_BLOCK = 0
/** ACI sentinel meaning "inherit the entity layer color". */
export const CAD_COLOR_BY_LAYER = 256
/** Used when a ByLayer or ByBlock color has no layer or block to inherit. */
export const CAD_DEFAULT_ACI_COLOR = 7

export type CadAciColor = number

export interface CadRgbColor {
  readonly r: number
  readonly g: number
  readonly b: number
}

/**
 * A normalized CAD color: an ACI index `0..256` (0 = ByBlock, 256 = ByLayer)
 * or an RGB object with integer channels.
 */
export type CadColor = CadAciColor | CadRgbColor

/** Color forms accepted by public config options and entity properties. */
export type CadColorInput = CadColor | string

/** Portable CAD color used by exported JSON: an ACI index or lowercase `#rrggbb`. */
export type CadSerializedColor = CadAciColor | string

export interface CadColorContext {
  /** Concrete layer color, used to resolve ByLayer. */
  layerColor?: CadColorInput
  /** Color inherited from an enclosing block reference. */
  blockColor?: CadColorInput
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseHexColor(value: string, label: string): CadRgbColor {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())
  if (match === null) {
    throw new TypeError(
      `${label} must be #rgb, #rrggbb, "ByLayer", or "ByBlock"`,
    )
  }
  const digits =
    match[1].length === 3
      ? [...match[1]].map((digit) => digit + digit).join('')
      : match[1]
  return Object.freeze({
    r: Number.parseInt(digits.slice(0, 2), 16),
    g: Number.parseInt(digits.slice(2, 4), 16),
    b: Number.parseInt(digits.slice(4, 6), 16),
  })
}

function parseRgbChannels(
  red: unknown,
  green: unknown,
  blue: unknown,
  label: string,
): CadRgbColor {
  for (const [channel, value] of [
    ['r', red],
    ['g', green],
    ['b', blue],
  ] as const) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new TypeError(`${label}.${channel} must be a finite number`)
    }
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new RangeError(
        `${label}.${channel} must be an integer between 0 and 255`,
      )
    }
  }
  return Object.freeze({
    r: red as number,
    g: green as number,
    b: blue as number,
  })
}

function parseRgbObject(value: unknown, label: string): CadRgbColor {
  if (!isRecord(value)) {
    throw new TypeError(
      `${label} must be an ACI index, hex string, or RGB object`,
    )
  }
  return parseRgbChannels(value.r, value.g, value.b, label)
}

/**
 * Normalizes an ACI index, hex color, `"ByLayer"`/`"ByBlock"`, or RGB object.
 *
 * ACI indices are `0..256`: 0 is ByBlock, 1..255 are indexed colors, and 256
 * is ByLayer. Three- and six-digit hex strings are accepted.
 */
export function parseCadColor(value: unknown, label = 'Color'): CadColor {
  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 0 || value > 256) {
      throw new RangeError(
        `${label} must be an integer ACI index from 0 (ByBlock) to 256 (ByLayer)`,
      )
    }
    return value
  }
  if (typeof value === 'string') {
    const keyword = value.trim().toLowerCase()
    if (keyword === 'bylayer') return CAD_COLOR_BY_LAYER
    if (keyword === 'byblock') return CAD_COLOR_BY_BLOCK
    return parseHexColor(value, label)
  }
  return parseRgbObject(value, label)
}

/** Layer colors must resolve directly: ACI 1..255 or RGB, never ByLayer/ByBlock. */
export function parseLayerColor(
  value: unknown,
  label = 'Layer color',
): CadColor {
  const color = parseCadColor(value, label)
  if (
    typeof color === 'number' &&
    (color === CAD_COLOR_BY_BLOCK || color === CAD_COLOR_BY_LAYER)
  ) {
    throw new RangeError(
      `${label} must be a concrete ACI index (1..255) or RGB color, not ByBlock or ByLayer`,
    )
  }
  return color
}

/** The canonical 256-entry AutoCAD Color Index palette. Index 0 is a ByBlock placeholder. */
export const CAD_ACI_RGB: readonly CadRgbColor[] = Object.freeze(
  ACI_HEX.map((hex) => parseHexColor(hex, 'ACI palette entry')),
)

/** Converts an ACI index `1..255` to its canonical RGB value. */
export function aciToRgb(index: number): CadRgbColor {
  if (!Number.isInteger(index)) {
    throw new TypeError('ACI index must be an integer')
  }
  if (index === CAD_COLOR_BY_BLOCK || index === CAD_COLOR_BY_LAYER) {
    throw new RangeError(
      index === CAD_COLOR_BY_BLOCK
        ? 'ByBlock (ACI 0) has no fixed RGB value; resolve it against a block reference'
        : 'ByLayer (ACI 256) has no fixed RGB value; resolve it against a layer',
    )
  }
  if (index < 1 || index > 255) {
    throw new RangeError('ACI index must be between 1 and 255')
  }
  return CAD_ACI_RGB[index]
}

function toRgbInput(
  colorOrRed: CadRgbColor | string | number,
  green: number | undefined,
  blue: number | undefined,
): CadRgbColor {
  if (typeof colorOrRed === 'number') {
    if (green === undefined || blue === undefined) {
      throw new TypeError('rgbToAci requires red, green, and blue channels')
    }
    return parseRgbChannels(colorOrRed, green, blue, 'RGB color')
  }
  if (typeof colorOrRed === 'string') {
    const keyword = colorOrRed.trim().toLowerCase()
    if (keyword === 'bylayer' || keyword === 'byblock') {
      throw new RangeError(
        'ByLayer and ByBlock do not have a nearest ACI index',
      )
    }
    return parseHexColor(colorOrRed, 'RGB color')
  }
  return parseRgbObject(colorOrRed, 'RGB color')
}

/**
 * Finds the nearest ACI index by Euclidean RGB distance. Ties go to the lower
 * index. Because the ACI palette contains duplicate RGB values, conversion
 * back to ACI returns the lowest matching index (for example red is ACI 1).
 */
export function rgbToAci(color: CadRgbColor | string): CadAciColor
export function rgbToAci(red: number, green: number, blue: number): CadAciColor
export function rgbToAci(
  colorOrRed: CadRgbColor | string | number,
  green?: number,
  blue?: number,
): CadAciColor {
  const rgb = toRgbInput(colorOrRed, green, blue)
  let bestIndex = CAD_DEFAULT_ACI_COLOR
  let bestDistance = Number.POSITIVE_INFINITY
  for (let index = 1; index <= 255; index += 1) {
    const candidate = CAD_ACI_RGB[index]
    const dr = rgb.r - candidate.r
    const dg = rgb.g - candidate.g
    const db = rgb.b - candidate.b
    const distance = dr * dr + dg * dg + db * db
    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = index
      if (distance === 0) break
    }
  }
  return bestIndex
}

/** Formats an RGB object or hex string as lowercase `#rrggbb`. */
export function rgbToHex(color: CadRgbColor | string): string
export function rgbToHex(red: number, green: number, blue: number): string
export function rgbToHex(
  colorOrRed: CadRgbColor | string | number,
  green?: number,
  blue?: number,
): string {
  const rgb = toRgbInput(colorOrRed, green, blue)
  return (
    '#' +
    [rgb.r, rgb.g, rgb.b]
      .map((channel) => channel.toString(16).padStart(2, '0'))
      .join('')
  )
}

/**
 * Converts any accepted CAD color to its portable export form:
 * an ACI index number or a six-digit lowercase `#rrggbb` string.
 */
export function serializeCadColor(
  color: unknown,
  label = 'Color',
): CadSerializedColor {
  const parsed = parseCadColor(color, label)
  return typeof parsed === 'number' ? parsed : rgbToHex(parsed)
}

function concreteToRgb(color: CadColor): CadRgbColor {
  return typeof color === 'number' ? aciToRgb(color) : color
}

/**
 * Resolves a CAD color to a concrete RGB value.
 *
 * ByLayer uses `context.layerColor`; ByBlock uses `context.blockColor`. If the
 * relevant context is omitted, ACI 7 (canonical white) is used as the fallback.
 * A block color of ByLayer resolves against the layer color.
 */
export function resolveCadColor(
  color: CadColorInput,
  context: CadColorContext = {},
): CadRgbColor {
  const parsed = parseCadColor(color)
  const fallback = aciToRgb(CAD_DEFAULT_ACI_COLOR)
  const layerRgb =
    context.layerColor === undefined
      ? fallback
      : concreteToRgb(parseLayerColor(context.layerColor, 'Context layerColor'))
  let blockRgb = fallback
  if (context.blockColor !== undefined) {
    const blockColor = parseCadColor(context.blockColor, 'Context blockColor')
    blockRgb =
      blockColor === CAD_COLOR_BY_LAYER
        ? layerRgb
        : blockColor === CAD_COLOR_BY_BLOCK
          ? fallback
          : concreteToRgb(blockColor)
  }
  if (parsed === CAD_COLOR_BY_LAYER) return layerRgb
  if (parsed === CAD_COLOR_BY_BLOCK) return blockRgb
  return concreteToRgb(parsed)
}
