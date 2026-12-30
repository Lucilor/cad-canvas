import { normalizeDegrees } from './geometry'
import type { CadEntityInput, CadLinearDimensionAxis, CadPoint } from './types'

export type CadCreateTool =
  | 'line'
  | 'polyline'
  | 'circle'
  | 'arc'
  | 'rectangle'
  | 'text'
  | 'dimension'
  | 'leader'

const DEFAULT_TEXT_HEIGHT = 4

export type CadDimensionCreateMode = 'linear' | 'aligned' | 'angular'

function isFinitePoint(point: CadPoint | undefined): point is CadPoint {
  return (
    point !== undefined &&
    Number.isFinite(point[0]) &&
    Number.isFinite(point[1])
  )
}

function segmentLength(start: CadPoint, end: CadPoint): number {
  return Math.hypot(end[0] - start[0], end[1] - start[1])
}

function isPositiveFinite(value: number): boolean {
  return value > 0 && Number.isFinite(value)
}

/** Reject unusable definition points before proceeding to line/arc placement. */
export function canPlaceCadDimension(
  mode: CadDimensionCreateMode,
  points: readonly CadPoint[],
): boolean {
  const [first, second, third] = points
  if (!isFinitePoint(first)) return false
  if (!second) return true
  const length = segmentLength(first, second)
  if (!isPositiveFinite(length)) return false
  if (mode !== 'angular' || !third) return true
  const otherLength = segmentLength(first, third)
  if (!isPositiveFinite(otherLength)) return false
  const ax = (second[0] - first[0]) / length
  const ay = (second[1] - first[1]) / length
  const bx = (third[0] - first[0]) / otherLength
  const by = (third[1] - first[1]) / otherLength
  // Opposite rays define a valid straight angle; coincident rays do not.
  return ax * bx + ay * by <= 0 || Math.abs(ax * by - ay * bx) > Number.EPSILON
}

function linearDimensionAxis(
  start: CadPoint,
  end: CadPoint,
  placement: CadPoint,
): CadLinearDimensionAxis {
  if (start[0] === end[0]) return 'vertical'
  if (start[1] === end[1]) return 'horizontal'
  const outside = (value: number, a: number, b: number) =>
    Math.max(Math.min(a, b) - value, value - Math.max(a, b), 0)
  const outsideX = outside(placement[0], start[0], end[0])
  const outsideY = outside(placement[1], start[1], end[1])
  // Place above/below the measured bounds for X, or to either side for Y.
  if (outsideX !== outsideY)
    return outsideY > outsideX ? 'horizontal' : 'vertical'
  const fromMidX = Math.abs(placement[0] - (start[0] / 2 + end[0] / 2))
  const fromMidY = Math.abs(placement[1] - (start[1] / 2 + end[1] / 2))
  return fromMidY >= fromMidX ? 'horizontal' : 'vertical'
}

function createArc(
  start: CadPoint,
  middle: CadPoint,
  end: CadPoint,
): CadEntityInput | undefined {
  const middleX = middle[0] - start[0]
  const middleY = middle[1] - start[1]
  const endX = end[0] - start[0]
  const endY = end[1] - start[1]
  const scale = Math.max(
    Math.abs(middleX),
    Math.abs(middleY),
    Math.abs(endX),
    Math.abs(endY),
  )
  if (!isPositiveFinite(scale)) return undefined

  // Work relative to the start and scale the chords before finding the circle.
  const ax = middleX / scale
  const ay = middleY / scale
  const bx = endX / scale
  const by = endY / scale
  const cross = ax * by - ay * bx
  if (Math.abs(cross) <= Number.EPSILON) return undefined

  const aSquared = ax * ax + ay * ay
  const bSquared = bx * bx + by * by
  const cx = (aSquared * by - bSquared * ay) / (2 * cross)
  const cy = (ax * bSquared - bx * aSquared) / (2 * cross)
  const center: CadPoint = [start[0] + cx * scale, start[1] + cy * scale]
  const radius = Math.hypot(cx, cy) * scale
  if (!isFinitePoint(center) || !isPositiveFinite(radius)) return undefined

  const angle = (x: number, y: number): number =>
    normalizeDegrees((Math.atan2(y - cy, x - cx) * 180) / Math.PI)
  const firstAngle = angle(0, 0)
  const middleAngle = angle(ax, ay)
  const lastAngle = angle(bx, by)
  // CAD arcs sweep counter-clockwise. Swap the endpoints for clockwise clicks.
  const [startAngle, endAngle] =
    cross > 0 ? [firstAngle, lastAngle] : [lastAngle, firstAngle]
  const sweep = normalizeDegrees(endAngle - startAngle)
  const intermediate = normalizeDegrees(middleAngle - startAngle)
  if (intermediate <= 0 || intermediate >= sweep) return undefined

  return { type: 'arc', center, radius, startAngle, endAngle }
}

function createLeader(
  tip: CadPoint,
  elbow: CadPoint,
  end: CadPoint,
  length: number,
  textHeight: number,
): CadEntityInput | undefined {
  if (!isPositiveFinite(segmentLength(elbow, end))) return undefined
  if (!isPositiveFinite(textHeight)) return undefined

  const size = Math.min(textHeight, length / 3)
  const ux = (elbow[0] - tip[0]) / length
  const uy = (elbow[1] - tip[1]) / length
  const baseX = tip[0] + ux * size
  const baseY = tip[1] + uy * size
  const halfWidth = size / 3
  const wing1: CadPoint = [baseX - uy * halfWidth, baseY + ux * halfWidth]
  const wing2: CadPoint = [baseX + uy * halfWidth, baseY - ux * halfWidth]
  if (
    !isFinitePoint(wing1) ||
    !isFinitePoint(wing2) ||
    !isPositiveFinite(segmentLength(wing1, wing2)) ||
    !isPositiveFinite(segmentLength(wing1, tip)) ||
    !isPositiveFinite(segmentLength(wing2, tip))
  ) {
    return undefined
  }

  // Persist a single editable polyline rather than a separate annotation type.
  return {
    type: 'polyline',
    points: [wing1, [...tip], wing2, [...tip], [...elbow], [...end]],
    closed: false,
  }
}

/** Converts a completed point sequence into plain CAD entity input. */
export function createCadToolEntity(
  tool: CadCreateTool,
  points: readonly CadPoint[],
  options?: {
    text?: string
    textHeight?: number
    dimensionMode?: CadDimensionCreateMode
  },
): CadEntityInput | undefined {
  for (const point of points) {
    if (!isFinitePoint(point)) return undefined
  }
  const [first, second, third] = points
  if (first === undefined) return undefined

  if (tool === 'text') {
    const text = options?.text ?? 'Text'
    const height = options?.textHeight ?? DEFAULT_TEXT_HEIGHT
    if (
      points.length !== 1 ||
      text.trim() === '' ||
      text.includes('\0') ||
      !isPositiveFinite(height)
    ) {
      return undefined
    }
    return { type: 'mtext', position: [...first], text, height }
  }

  if (second === undefined) return undefined
  const length = segmentLength(first, second)
  if (!isPositiveFinite(length)) return undefined

  switch (tool) {
    case 'line':
      return points.length === 2
        ? { type: 'line', start: [...first], end: [...second] }
        : undefined
    case 'circle':
      return points.length === 2
        ? { type: 'circle', center: [...first], radius: length }
        : undefined
    case 'rectangle':
      return points.length === 2 &&
        first[0] !== second[0] &&
        first[1] !== second[1]
        ? {
            type: 'polyline',
            points: [
              [...first],
              [second[0], first[1]],
              [...second],
              [first[0], second[1]],
            ],
            closed: true,
          }
        : undefined
    case 'polyline':
      for (let i = 2; i < points.length; i += 1) {
        if (!isPositiveFinite(segmentLength(points[i - 1]!, points[i]!))) {
          return undefined
        }
      }
      return {
        type: 'polyline',
        points: points.map((point) => [...point]),
        closed: false,
      }
    case 'arc':
      return points.length === 3 && third !== undefined
        ? createArc(first, second, third)
        : undefined
    case 'leader':
      return points.length === 3 && third !== undefined
        ? createLeader(
            first,
            second,
            third,
            length,
            options?.textHeight ?? DEFAULT_TEXT_HEIGHT,
          )
        : undefined
    case 'dimension': {
      const mode = options?.dimensionMode ?? 'aligned'
      if (!third || !canPlaceCadDimension(mode, points)) return undefined
      if (mode === 'angular') {
        const placement = points[3]
        if (points.length !== 4 || !placement) return undefined
        const radius = segmentLength(first, placement)
        return isPositiveFinite(radius)
          ? {
              type: 'dimension',
              dimensionType: 'angular',
              center: [...first],
              start: [...second],
              end: [...third],
              radius,
            }
          : undefined
      }
      if (points.length !== 3) return undefined
      if (mode === 'linear') {
        const axis = linearDimensionAxis(first, second, third)
        const index = axis === 'horizontal' ? 1 : 0
        if (
          ![first, second].every((point) =>
            Number.isFinite(third[index] - point[index]),
          )
        )
          return undefined
        return {
          type: 'dimension',
          dimensionType: 'linear',
          axis,
          start: [...first],
          end: [...second],
          dimensionLinePoint: [...third],
        }
      }
      const normalX = (first[1] - second[1]) / length
      const normalY = (second[0] - first[0]) / length
      const offsetX = (third[0] - first[0]) * normalX
      const offsetY = (third[1] - first[1]) * normalY
      const offset = offsetX + offsetY
      if (
        !Number.isFinite(offset) ||
        Math.abs(offset) <=
          Number.EPSILON * Math.max(Math.abs(offsetX), Math.abs(offsetY))
      ) {
        return undefined
      }
      return {
        type: 'dimension',
        dimensionType: 'aligned',
        start: [...first],
        end: [...second],
        // The dimension layout projects this point onto the signed normal.
        dimensionLinePoint: [...third],
      }
    }
  }
}
