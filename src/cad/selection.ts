import type {
  CadEntityData,
  CadBoxSelectMode,
  CadPoint,
  CadSelectionMode,
} from './types'
import { entityAllowsBoxSelect } from './interactionConfig'
import {
  getArcSweep,
  getDimensionLayout,
  getEntityBounds,
  getMTextLayout,
  sampleSplinePoints,
  type CadBounds,
} from './geometry'

/** The fields used to resolve group and block selection units. */
export interface CadUnitEntity {
  id: string
  groupId?: string
  blockInstanceId?: string
}

const EPSILON = 1e-9

function addMembersToQueue(
  members: readonly string[],
  included: Set<string>,
  queue: string[],
): void {
  for (const id of members) {
    if (included.has(id)) continue
    included.add(id)
    queue.push(id)
  }
}

/**
 * Expands ids to complete selection units. Every member sharing a `groupId`
 * or `blockInstanceId` is included, transitively. The result preserves the
 * entity-list order and ignores unknown ids.
 */
export function expandSelectionUnitIds(
  entities: readonly CadUnitEntity[],
  seedIds: readonly string[],
): string[] {
  const byId = new Map<string, CadUnitEntity>()
  const groups = new Map<string, string[]>()
  const blocks = new Map<string, string[]>()

  for (const entity of entities) {
    byId.set(entity.id, entity)
    if (entity.groupId !== undefined) {
      const members = groups.get(entity.groupId) ?? []
      members.push(entity.id)
      groups.set(entity.groupId, members)
    }
    if (entity.blockInstanceId !== undefined) {
      const members = blocks.get(entity.blockInstanceId) ?? []
      members.push(entity.id)
      blocks.set(entity.blockInstanceId, members)
    }
  }

  const included = new Set<string>()
  const queue: string[] = []
  for (const id of seedIds) {
    const entity = byId.get(id)
    if (entity === undefined || included.has(id)) continue
    included.add(id)
    queue.push(id)
  }

  for (let index = 0; index < queue.length; index += 1) {
    const entity = byId.get(queue[index])
    if (entity === undefined) continue
    if (entity.groupId !== undefined) {
      addMembersToQueue(groups.get(entity.groupId) ?? [], included, queue)
    }
    if (entity.blockInstanceId !== undefined) {
      addMembersToQueue(
        blocks.get(entity.blockInstanceId) ?? [],
        included,
        queue,
      )
    }
  }

  return entities
    .filter((entity) => included.has(entity.id))
    .map((entity) => entity.id)
}

function sameIdSet(left: readonly string[], right: readonly string[]): boolean {
  if (left.length !== right.length) return false
  const rightSet = new Set(right)
  return left.every((id) => rightSet.has(id))
}

/**
 * Selection after clicking an entity unit. Modifier-click toggles the whole
 * unit: if every member is already selected it is removed, otherwise it is added.
 * `additive` (multiple selection mode without a modifier) merges the unit into
 * the current selection instead of replacing it; an explicit `toggle` wins.
 */
export function selectionAfterClickUnits(
  current: readonly string[],
  unitIds: readonly string[],
  toggle: boolean,
  additive = false,
): string[] {
  if (unitIds.length === 0) {
    return toggle || additive ? [...current] : []
  }
  if (toggle) {
    const next = new Set(current)
    const allSelected = unitIds.every((id) => next.has(id))
    if (allSelected) {
      for (const id of unitIds) next.delete(id)
    } else {
      for (const id of unitIds) next.add(id)
    }
    return [...next]
  }
  if (additive) {
    const next = new Set(current)
    for (const id of unitIds) next.add(id)
    return [...next]
  }
  return [...unitIds]
}

export interface CadBoxSelectionOptions {
  /** Modifier-driven accumulation; `multiple` mode accumulates without it. */
  additive?: boolean
  /** `Alt` removes the matched units and wins over accumulation. */
  altKey?: boolean
  /** Canvas selection mode applied to a plain marquee drag. */
  selectionMode?: CadSelectionMode
}

/**
 * Selection after a marquee drag. Matched units replace the selection unless
 * the drag accumulates (`additive`, or `multiple` mode without `Alt`) or
 * subtracts (`Alt`).
 */
export function selectionAfterBoxSelectUnits(
  current: readonly string[],
  matchedIds: readonly string[],
  options: CadBoxSelectionOptions = {},
): string[] {
  const { additive = false, altKey = false, selectionMode = 'single' } = options
  if (altKey) {
    const matched = new Set(matchedIds)
    return current.filter((id) => !matched.has(id))
  }
  if (additive || selectionMode === 'multiple') {
    const next = new Set(current)
    for (const id of matchedIds) next.add(id)
    return [...next]
  }
  return [...matchedIds]
}

/** Selection when a drag on an entity unit begins. */
export function selectionAfterDragStartUnits(
  current: readonly string[],
  unitIds: readonly string[],
  additive: boolean,
): string[] {
  if (unitIds.length === 0) return [...current]
  if (!additive) {
    return sameIdSet(current, unitIds) ? [...current] : [...unitIds]
  }
  const next = new Set(current)
  for (const id of unitIds) next.add(id)
  return [...next]
}

function entityIsSelectable(entity: CadEntityData): boolean {
  return entity.visible !== false && entityAllowsBoxSelect(entity)
}

function boundsInside(inner: CadBounds, outer: CadBounds): boolean {
  return (
    inner.minX >= outer.minX - EPSILON &&
    inner.maxX <= outer.maxX + EPSILON &&
    inner.minY >= outer.minY - EPSILON &&
    inner.maxY <= outer.maxY + EPSILON
  )
}

function boundsOverlap(left: CadBounds, right: CadBounds): boolean {
  return (
    left.maxX >= right.minX - EPSILON &&
    left.minX <= right.maxX + EPSILON &&
    left.maxY >= right.minY - EPSILON &&
    left.minY <= right.maxY + EPSILON
  )
}

function segmentIntersectsBox(
  start: CadPoint,
  end: CadPoint,
  box: CadBounds,
): boolean {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const p = [-dx, dx, -dy, dy]
  const q = [
    start[0] - box.minX,
    box.maxX - start[0],
    start[1] - box.minY,
    box.maxY - start[1],
  ]
  let tMin = 0
  let tMax = 1
  for (let index = 0; index < 4; index += 1) {
    if (p[index] === 0) {
      if (q[index] < 0) return false
      continue
    }
    const ratio = q[index] / p[index]
    if (p[index] < 0) {
      if (ratio > tMax) return false
      if (ratio > tMin) tMin = ratio
    } else {
      if (ratio < tMin) return false
      if (ratio < tMax) tMax = ratio
    }
  }
  return tMin <= tMax
}

function ellipseOutline(
  entity: Extract<CadEntityData, { type: 'ellipse' }>,
): CadPoint[] {
  const points: CadPoint[] = []
  const steps = 144
  const angle = ((entity.rotation ?? 0) * Math.PI) / 180
  const cosAngle = Math.cos(angle)
  const sinAngle = Math.sin(angle)
  for (let index = 0; index <= steps; index += 1) {
    const parameter = (index / steps) * Math.PI * 2
    const x = entity.radiusX * Math.cos(parameter)
    const y = entity.radiusY * Math.sin(parameter)
    points.push([
      entity.center[0] + x * cosAngle - y * sinAngle,
      entity.center[1] + x * sinAngle + y * cosAngle,
    ])
  }
  return points
}

/**
 * Samples an entity outline in CAD coordinates. Sampling powers crossing
 * selection only; window selection uses exact geometric bounds.
 */
export function sampleEntityOutline(entity: CadEntityData): CadPoint[] {
  switch (entity.type) {
    case 'line':
      return [
        [entity.start[0], entity.start[1]],
        [entity.end[0], entity.end[1]],
      ]
    case 'polyline': {
      const points = entity.points.map(([x, y]) => [x, y] as CadPoint)
      if (entity.closed && points.length > 0) {
        points.push([points[0][0], points[0][1]])
      }
      return points
    }
    case 'spline':
      return sampleSplinePoints(entity.points, entity.closed ?? false)
    case 'circle': {
      const points: CadPoint[] = []
      const steps = 144
      for (let index = 0; index <= steps; index += 1) {
        const angle = (index / steps) * Math.PI * 2
        points.push([
          entity.center[0] + entity.radius * Math.cos(angle),
          entity.center[1] + entity.radius * Math.sin(angle),
        ])
      }
      return points
    }
    case 'arc': {
      const sweep = getArcSweep(entity.startAngle, entity.endAngle)
      const steps = Math.max(8, Math.ceil(Math.abs(sweep) / 3))
      const start = (entity.startAngle * Math.PI) / 180
      const sweepRadians = (sweep * Math.PI) / 180
      const points: CadPoint[] = []
      for (let index = 0; index <= steps; index += 1) {
        const angle = start + (sweepRadians * index) / steps
        points.push([
          entity.center[0] + entity.radius * Math.cos(angle),
          entity.center[1] + entity.radius * Math.sin(angle),
        ])
      }
      return points
    }
    case 'ellipse':
      return ellipseOutline(entity)
    case 'mtext': {
      const { corners } = getMTextLayout(entity)
      return [...corners, corners[0]]
    }
    case 'dimension':
      return getDimensionLayout(entity).dimensionLine
  }
}

function outlineIntersectsBox(
  points: readonly CadPoint[],
  box: CadBounds,
): boolean {
  if (points.length === 0) return false
  if (points.length === 1) {
    return (
      points[0][0] >= box.minX &&
      points[0][0] <= box.maxX &&
      points[0][1] >= box.minY &&
      points[0][1] <= box.maxY
    )
  }
  for (let index = 1; index < points.length; index += 1) {
    if (segmentIntersectsBox(points[index - 1], points[index], box)) {
      return true
    }
  }
  return false
}

function pointInsideOutline(
  point: CadPoint,
  outline: readonly CadPoint[],
): boolean {
  let inside = false
  for (
    let index = 0, previous = outline.length - 1;
    index < outline.length;
    previous = index, index += 1
  ) {
    const currentPoint = outline[index]
    const previousPoint = outline[previous]
    if (
      currentPoint[1] > point[1] !== previousPoint[1] > point[1] &&
      point[0] <
        ((previousPoint[0] - currentPoint[0]) * (point[1] - currentPoint[1])) /
          (previousPoint[1] - currentPoint[1]) +
          currentPoint[0]
    ) {
      inside = !inside
    }
  }
  return inside
}

/**
 * Returns ids of visible, interactive entities matched by an axis-aligned CAD
 * selection box. `window` requires full enclosure; `crossing` also accepts
 * geometry that touches or crosses the rectangle. Group/block expansion is
 * intentionally handled separately by `expandSelectionUnitIds`.
 */
export function matchEntitiesInBox(
  entities: readonly CadEntityData[],
  bounds: CadBounds,
  mode: CadBoxSelectMode,
): string[] {
  const box: CadBounds = {
    minX: Math.min(bounds.minX, bounds.maxX),
    minY: Math.min(bounds.minY, bounds.maxY),
    maxX: Math.max(bounds.minX, bounds.maxX),
    maxY: Math.max(bounds.minY, bounds.maxY),
  }
  const matched: string[] = []

  for (const entity of entities) {
    if (!entityIsSelectable(entity)) continue
    const entityBounds = getEntityBounds(entity)
    if (boundsInside(entityBounds, box)) {
      matched.push(entity.id)
      continue
    }
    if (mode !== 'crossing' || !boundsOverlap(entityBounds, box)) continue
    if (entity.type === 'mtext') {
      const outline = sampleEntityOutline(entity)
      if (
        outlineIntersectsBox(outline, box) ||
        pointInsideOutline([box.minX, box.minY], outline)
      ) {
        matched.push(entity.id)
      }
      continue
    }
    if (entity.type === 'dimension') {
      const layout = getDimensionLayout(entity)
      const paths = [
        layout.dimensionLine,
        ...layout.extensionLines,
        ...layout.arrows.map((arrow) => arrow.points),
        [...layout.text.corners, layout.text.corners[0]],
      ]
      if (
        paths.some(
          (path) =>
            outlineIntersectsBox(path, box) ||
            pointInsideOutline([box.minX, box.minY], path),
        )
      ) {
        matched.push(entity.id)
      }
      continue
    }
    if (outlineIntersectsBox(sampleEntityOutline(entity), box)) {
      matched.push(entity.id)
    }
  }

  return matched
}
