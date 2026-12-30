import { normalizeDegrees } from './geometry'
import type { CadArcInputData, CadEntityInput, CadPoint } from './types'

export type CadArcMode =
  | 'start-center-end'
  | 'start-center-angle'
  | 'start-center-length'
  | 'start-end-angle'
  | 'start-end-direction'
  | 'start-end-radius'
  | 'center-start-end'
  | 'center-start-angle'
  | 'center-start-length'
  | 'continue'

const DEG_TO_RAD = Math.PI / 180

function isFinitePoint(point: CadPoint | undefined): point is CadPoint {
  return point !== undefined && point.every(Number.isFinite)
}

function vector(from: CadPoint, to: CadPoint): CadPoint {
  return [to[0] - from[0], to[1] - from[1]]
}

function directionAngle([x, y]: CadPoint): number {
  return Math.atan2(y, x) / DEG_TO_RAD
}

function isPositiveFinite(value: number): boolean {
  return value > 0 && Number.isFinite(value)
}

function isArcAngle(value: number): boolean {
  return Math.abs(value) > 0 && Math.abs(value) < 360
}

function encodeArc(
  center: CadPoint,
  radius: number,
  first: number,
  last: number,
  counterClockwise = true,
): CadArcInputData | undefined {
  if (!isFinitePoint(center) || !isPositiveFinite(radius)) return undefined
  // CAD always stores a CCW sweep. Swap endpoints to encode CW traversal.
  const startAngle = normalizeDegrees(counterClockwise ? first : last)
  const endAngle = normalizeDegrees(counterClockwise ? last : first)
  if (!isArcAngle(normalizeDegrees(endAngle - startAngle))) return undefined
  return { type: 'arc', center: [...center], radius, startAngle, endAngle }
}

function arcFromCenter(
  center: CadPoint,
  start: CadPoint,
  third: CadPoint | undefined,
  value: number | undefined,
  kind: 'end' | 'angle' | 'length',
): CadArcInputData | undefined {
  const radial = vector(center, start)
  const radius = Math.hypot(...radial)
  if (!isPositiveFinite(radius)) return undefined
  const first = directionAngle(radial)

  if (kind === 'end') {
    if (!isFinitePoint(third)) return undefined
    const endRadial = vector(center, third)
    if (!isPositiveFinite(Math.hypot(...endRadial))) return undefined
    // The end pick gives the radial direction, not a second radius.
    return encodeArc(center, radius, first, directionAngle(endRadial))
  }
  if (value === undefined || !Number.isFinite(value)) return undefined
  let sweep = value
  if (kind === 'length') {
    const ratio = Math.abs(value) / radius / 2
    if (ratio <= 0 || ratio > 1) return undefined
    const minor = (2 * Math.asin(ratio)) / DEG_TO_RAD
    // Negative chord length selects the major CCW sweep.
    sweep = value < 0 ? 360 - minor : minor
  }
  if (!isArcAngle(sweep)) return undefined
  return encodeArc(center, radius, first, first + sweep, sweep > 0)
}

function arcFromChord(
  start: CadPoint,
  end: CadPoint,
  value: number,
  kind: 'angle' | 'radius',
): CadArcInputData | undefined {
  const chord = vector(start, end)
  const length = Math.hypot(...chord)
  if (!isPositiveFinite(length)) return undefined
  const half = length / 2
  const [ux, uy] = [chord[0] / length, chord[1] / length]
  let radius: number
  let offset: number
  let counterClockwise = true

  if (kind === 'angle') {
    if (!isArcAngle(value)) return undefined
    const halfAngle = (value / 2) * DEG_TO_RAD
    radius = half / Math.abs(Math.sin(halfAngle))
    offset = Math.abs(value) === 180 ? 0 : half / Math.tan(halfAngle)
    counterClockwise = value > 0
  } else {
    radius = Math.abs(value)
    if (!isPositiveFinite(radius) || radius < half) return undefined
    // Compute the perpendicular displacement without squaring a length.
    const ratio = half / radius
    offset = Math.sign(value) * radius * Math.sqrt((1 - ratio) * (1 + ratio))
  }

  const center: CadPoint = [
    start[0] + chord[0] / 2 - uy * offset,
    start[1] + chord[1] / 2 + ux * offset,
  ]
  // Angles are relative to the chord, avoiding subtraction of world positions.
  const heading = directionAngle(chord)
  const first = heading + directionAngle([-half, -offset])
  const last = heading + directionAngle([half, -offset])
  return encodeArc(center, radius, first, last, counterClockwise)
}

function arcFromTangent(
  start: CadPoint,
  end: CadPoint,
  tangent: CadPoint,
): CadArcInputData | undefined {
  const chord = vector(start, end)
  const length = Math.hypot(...chord)
  const tangentLength = Math.hypot(...tangent)
  if (!isPositiveFinite(length) || !isPositiveFinite(tangentLength)) {
    return undefined
  }
  const [tx, ty] = [tangent[0] / tangentLength, tangent[1] / tangentLength]
  const [ux, uy] = [chord[0] / length, chord[1] / length]
  const cross = tx * uy - ty * ux
  if (Math.abs(cross) <= Number.EPSILON) return undefined
  // The center lies on the start normal. Its signed distance follows from
  // equal start/end radii: r = |chord|² / (2 * cross(tangent, chord)).
  const signedRadius = length / 2 / cross
  const center: CadPoint = [
    start[0] - ty * signedRadius,
    start[1] + tx * signedRadius,
  ]
  const first = directionAngle(tangent) - Math.sign(cross) * 90
  const sweep = (2 * Math.atan2(cross, tx * ux + ty * uy)) / DEG_TO_RAD
  return encodeArc(
    center,
    Math.abs(signedRadius),
    first,
    first + sweep,
    cross > 0,
  )
}

/** Constructs an arc from its completed inputs in CAD's Y-up coordinates. */
export function createCadArcMode(
  mode: CadArcMode,
  points: readonly CadPoint[],
  value?: number,
  continuation?: { point: CadPoint; direction: CadPoint },
): CadEntityInput | undefined {
  const [first, second, third] = points
  if (!isFinitePoint(first)) return undefined
  if (mode === 'continue') {
    if (
      points.length !== 1 ||
      !continuation ||
      !isFinitePoint(continuation.point) ||
      !isFinitePoint(continuation.direction)
    ) {
      return undefined
    }
    return arcFromTangent(continuation.point, first, continuation.direction)
  }
  if (!isFinitePoint(second)) return undefined

  switch (mode) {
    case 'start-center-end':
      return points.length === 3
        ? arcFromCenter(second, first, third, undefined, 'end')
        : undefined
    case 'center-start-end':
      return points.length === 3
        ? arcFromCenter(first, second, third, undefined, 'end')
        : undefined
    case 'start-end-direction':
      return points.length === 3 && isFinitePoint(third)
        ? arcFromTangent(first, second, vector(first, third))
        : undefined
    case 'start-center-angle':
    case 'start-center-length':
    case 'center-start-angle':
    case 'center-start-length': {
      if (points.length !== 2) return undefined
      const [center, start] = mode.startsWith('center-')
        ? [first, second]
        : [second, first]
      const kind = mode.endsWith('-angle') ? 'angle' : 'length'
      return arcFromCenter(center, start, undefined, value, kind)
    }
    case 'start-end-angle':
    case 'start-end-radius':
      return points.length === 2 &&
        value !== undefined &&
        Number.isFinite(value)
        ? arcFromChord(
            first,
            second,
            value,
            mode === 'start-end-angle' ? 'angle' : 'radius',
          )
        : undefined
  }
}
