import {
  getArcSweep,
  getDimensionLayout,
  getEntityBounds,
  getMTextLayout,
  sampleSplinePoints,
} from './geometry'
import type { CadEntityData, CadPoint } from './types'

export interface CadHitTestOptions {
  /** Treat a closed shape's interior as hittable as well as its outline. */
  includeFill?: boolean
}

const RAD_TO_DEG = 180 / Math.PI
const DEG_TO_RAD = Math.PI / 180

function distanceSquared(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  return (ax - bx) ** 2 + (ay - by) ** 2
}

function distanceToSegment(
  point: CadPoint,
  start: CadPoint,
  end: CadPoint,
): number {
  const dx = end[0] - start[0]
  const dy = end[1] - start[1]
  const lengthSquared = dx * dx + dy * dy
  if (lengthSquared === 0) {
    return Math.sqrt(distanceSquared(point[0], point[1], start[0], start[1]))
  }
  const t = Math.max(
    0,
    Math.min(
      1,
      ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / lengthSquared,
    ),
  )
  return Math.sqrt(
    distanceSquared(point[0], point[1], start[0] + t * dx, start[1] + t * dy),
  )
}

function isInsidePolygon(
  point: CadPoint,
  points: readonly CadPoint[],
): boolean {
  const [x, y] = point
  let inside = false
  for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
    const [xi, yi] = points[i]
    const [xj, yj] = points[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside
    }
  }
  return inside
}

function hitTestArc(
  entity: Extract<CadEntityData, { type: 'arc' }>,
  point: CadPoint,
  tolerance: number,
): boolean {
  const dx = point[0] - entity.center[0]
  const dy = point[1] - entity.center[1]
  const distance = Math.hypot(dx, dy)
  if (Math.abs(distance - entity.radius) > tolerance) return false

  const sweep = getArcSweep(entity.startAngle, entity.endAngle)
  if (sweep >= 360) return true

  const relative =
    (((Math.atan2(dy, dx) * RAD_TO_DEG - entity.startAngle) % 360) + 360) % 360
  if (relative <= sweep) return true

  const start = arcEndpoint(entity.center, entity.radius, entity.startAngle)
  const end = arcEndpoint(
    entity.center,
    entity.radius,
    entity.startAngle + sweep,
  )
  const toleranceSquared = tolerance * tolerance
  return (
    distanceSquared(point[0], point[1], start[0], start[1]) <=
      toleranceSquared ||
    distanceSquared(point[0], point[1], end[0], end[1]) <= toleranceSquared
  )
}

function arcEndpoint(
  center: CadPoint,
  radius: number,
  angle: number,
): CadPoint {
  const radians = angle * DEG_TO_RAD
  return [
    center[0] + radius * Math.cos(radians),
    center[1] + radius * Math.sin(radians),
  ]
}

function hitTestEllipse(
  entity: Extract<CadEntityData, { type: 'ellipse' }>,
  point: CadPoint,
  tolerance: number,
  includeFill: boolean,
): boolean {
  const rotation = (entity.rotation ?? 0) * DEG_TO_RAD
  const dx = point[0] - entity.center[0]
  const dy = point[1] - entity.center[1]
  const cos = Math.cos(rotation)
  const sin = Math.sin(rotation)
  const localX = dx * cos + dy * sin
  const localY = -dx * sin + dy * cos

  const xRatio = localX / entity.radiusX
  const yRatio = localY / entity.radiusY
  const normalizedSquared = xRatio * xRatio + yRatio * yRatio
  if (includeFill && normalizedSquared <= 1) return true

  const gradientX = localX / (entity.radiusX * entity.radiusX)
  const gradientY = localY / (entity.radiusY * entity.radiusY)
  const gradientMagnitude = 2 * Math.hypot(gradientX, gradientY)
  if (gradientMagnitude === 0) {
    return Math.min(entity.radiusX, entity.radiusY) <= tolerance
  }
  // First-order distance to the implicit curve: |F| / |grad F|.
  const distance = Math.abs(normalizedSquared - 1) / gradientMagnitude
  return distance <= tolerance
}

/**
 * Tests whether a CAD point lies on an entity's outline or, when requested,
 * inside a filled closed entity. `tolerance` is expressed in CAD units.
 */
export function hitTestEntity(
  entity: CadEntityData,
  point: CadPoint,
  tolerance: number,
  options: CadHitTestOptions = {},
): boolean {
  if (
    !Number.isFinite(point[0]) ||
    !Number.isFinite(point[1]) ||
    !Number.isFinite(tolerance) ||
    tolerance < 0
  ) {
    return false
  }

  const bounds = getEntityBounds(entity)
  if (
    point[0] < bounds.minX - tolerance ||
    point[0] > bounds.maxX + tolerance ||
    point[1] < bounds.minY - tolerance ||
    point[1] > bounds.maxY + tolerance
  ) {
    return false
  }

  const includeFill = options.includeFill === true
  switch (entity.type) {
    case 'line':
      return distanceToSegment(point, entity.start, entity.end) <= tolerance
    case 'polyline': {
      if (
        includeFill &&
        entity.closed &&
        isInsidePolygon(point, entity.points)
      ) {
        return true
      }
      let nearest = Infinity
      for (let index = 1; index < entity.points.length; index += 1) {
        nearest = Math.min(
          nearest,
          distanceToSegment(
            point,
            entity.points[index - 1],
            entity.points[index],
          ),
        )
      }
      if (entity.closed && entity.points.length > 2) {
        nearest = Math.min(
          nearest,
          distanceToSegment(
            point,
            entity.points[entity.points.length - 1],
            entity.points[0],
          ),
        )
      }
      return nearest <= tolerance
    }
    case 'spline': {
      const points = sampleSplinePoints(
        entity.points,
        entity.closed ?? false,
        Math.max(Math.min(0.05, tolerance * 0.02), 0.0001),
      )
      if (
        includeFill &&
        entity.closed === true &&
        isInsidePolygon(point, points)
      ) {
        return true
      }
      let nearest = Infinity
      for (let index = 1; index < points.length; index += 1) {
        nearest = Math.min(
          nearest,
          distanceToSegment(point, points[index - 1], points[index]),
        )
      }
      return nearest <= tolerance
    }
    case 'circle': {
      const distance = Math.hypot(
        point[0] - entity.center[0],
        point[1] - entity.center[1],
      )
      return includeFill
        ? distance <= entity.radius + tolerance
        : Math.abs(distance - entity.radius) <= tolerance
    }
    case 'arc':
      return hitTestArc(entity, point, tolerance)
    case 'ellipse':
      return hitTestEllipse(entity, point, tolerance, includeFill)
    case 'mtext': {
      const layout = getMTextLayout(entity)
      const radians = (-(entity.rotation ?? 0) * Math.PI) / 180
      const dx = point[0] - entity.position[0]
      const dy = point[1] - entity.position[1]
      const cos = Math.cos(radians)
      const sin = Math.sin(radians)
      const local: CadPoint = [
        entity.position[0] + dx * cos - dy * sin,
        entity.position[1] + dx * sin + dy * cos,
      ]
      return (
        local[0] >= layout.unrotatedMinX - tolerance &&
        local[0] <= layout.unrotatedMaxX + tolerance &&
        local[1] >= layout.unrotatedMinY - tolerance &&
        local[1] <= layout.unrotatedMaxY + tolerance
      )
    }
    case 'dimension': {
      const layout = getDimensionLayout(entity)
      const paths = [
        layout.dimensionLine,
        ...layout.extensionLines,
        ...layout.arrows.map((arrow) => arrow.points),
      ]
      for (const path of paths) {
        for (let index = 1; index < path.length; index += 1) {
          if (
            distanceToSegment(point, path[index - 1], path[index]) <= tolerance
          ) {
            return true
          }
        }
      }
      const radians = (-layout.text.rotation * Math.PI) / 180
      const dx = point[0] - layout.text.position[0]
      const dy = point[1] - layout.text.position[1]
      const local: CadPoint = [
        layout.text.position[0] +
          dx * Math.cos(radians) -
          dy * Math.sin(radians),
        layout.text.position[1] +
          dx * Math.sin(radians) +
          dy * Math.cos(radians),
      ]
      const halfWidth = layout.text.width / 2
      const halfHeight = layout.text.boxHeight / 2
      return (
        local[0] >= layout.text.position[0] - halfWidth - tolerance &&
        local[0] <= layout.text.position[0] + halfWidth + tolerance &&
        local[1] >= layout.text.position[1] - halfHeight - tolerance &&
        local[1] <= layout.text.position[1] + halfHeight + tolerance
      )
    }
  }
}
