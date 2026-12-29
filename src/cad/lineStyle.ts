import type { CadLineType, CadLineWeight } from './types'

const LINE_TYPES = [
  'Continuous',
  'Dashed',
  'Dotted',
  'DashDot',
  'ByLayer',
  'ByBlock',
] as const

export function parseCadLineType(
  value: unknown,
  label = 'lineType',
): CadLineType {
  if (typeof value !== 'string')
    throw new TypeError(`${label} must be a valid line type`)
  const normalized = value.trim().toLowerCase()
  const found = LINE_TYPES.find((item) => item.toLowerCase() === normalized)
  if (!found)
    throw new RangeError(`${label} must be one of ${LINE_TYPES.join(', ')}`)
  return found
}

export function parseCadLineWeight(
  value: unknown,
  label = 'lineWeight',
): CadLineWeight {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'bylayer') return 'ByLayer'
    if (normalized === 'byblock') return 'ByBlock'
    throw new RangeError(
      `${label} must be a non-negative number, ByLayer, or ByBlock`,
    )
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new TypeError(
      `${label} must be a non-negative finite number, ByLayer, or ByBlock`,
    )
  }
  return value
}

export const CAD_LINE_TYPES = LINE_TYPES
