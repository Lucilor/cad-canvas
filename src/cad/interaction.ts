import type { CadLineCap, CadLineJoin, CadStateStyle, CadStyle } from './types'

export interface CadResolvedStyle {
  stroke: string
  fill: string | undefined
  strokeWidth: number
  dashPattern?: number[]
  lineCap: CadLineCap
  lineJoin: CadLineJoin
  opacity: number
}

const DEFAULT_STROKE = '#1f2937'

/** Resolves base and state style layers; later layers override earlier ones. */
export function resolveCadStyle(
  layers: readonly (CadStateStyle | undefined)[],
): CadResolvedStyle {
  const merged: CadStyle = {}
  for (const layer of layers) {
    if (layer === undefined) continue
    if (layer.color !== undefined) {
      merged.stroke = layer.color
      merged.fill = layer.color
    }
    if (layer.stroke !== undefined) merged.stroke = layer.stroke
    if (layer.fill !== undefined) merged.fill = layer.fill
    if (layer.strokeWidth !== undefined) merged.strokeWidth = layer.strokeWidth
    if (layer.lineCap !== undefined) merged.lineCap = layer.lineCap
    if (layer.lineJoin !== undefined) merged.lineJoin = layer.lineJoin
    if (layer.opacity !== undefined) merged.opacity = layer.opacity
  }

  return {
    stroke: merged.stroke ?? DEFAULT_STROKE,
    fill: merged.fill,
    strokeWidth: merged.strokeWidth ?? 1,
    lineCap: merged.lineCap ?? 'butt',
    lineJoin: merged.lineJoin ?? 'miter',
    opacity: merged.opacity ?? 1,
  }
}

/** Whether a resolved fill should participate in hit testing. */
export function isFillVisible(style: CadStyle): boolean {
  if (style.fill === undefined) return false
  const value = style.fill.trim().toLowerCase()
  return value !== '' && value !== 'none' && value !== 'transparent'
}

/**
 * Selection after a normal click. `null` represents a click on empty space.
 * Shift/Ctrl/Cmd turns an entity click into a toggle.
 */
export function selectionAfterClick(
  current: readonly string[],
  entityId: string | null,
  toggle: boolean,
): string[] {
  if (entityId === null) return []
  if (!toggle) return [entityId]
  const next = new Set(current)
  if (next.has(entityId)) next.delete(entityId)
  else next.add(entityId)
  return [...next]
}

/**
 * Selection when a drag begins. Plain drags isolate the entity; modifier
 * drags add it to the selection without deselecting anything.
 */
export function selectionAfterDragStart(
  current: readonly string[],
  entityId: string,
  toggle: boolean,
): string[] {
  if (!toggle) {
    return current.length === 1 && current[0] === entityId
      ? [...current]
      : [entityId]
  }
  const next = new Set(current)
  next.add(entityId)
  return [...next]
}

export function selectionDelta(
  previous: ReadonlySet<string>,
  next: ReadonlySet<string>,
): { selectedIds: string[]; addedIds: string[]; removedIds: string[] } {
  return {
    selectedIds: [...next],
    addedIds: [...next].filter((id) => !previous.has(id)),
    removedIds: [...previous].filter((id) => !next.has(id)),
  }
}
