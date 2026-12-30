import { getArcSweep, normalizeDegrees } from './geometry'
import type { CadEntityData, CadPoint } from './types'

const EPS = 1e-9
const RAD = Math.PI / 180

type Segment = {
  kind: 'segment'
  start: CadPoint
  end: CadPoint
  direction: CadPoint
  length: number
}
type Round = {
  kind: 'round'
  center: CadPoint
  radius: number
  startAngle: number
  sweep: number
}
type Curve = Segment | Round

function delta(a: CadPoint, b: CadPoint): CadPoint {
  return [a[0] - b[0], a[1] - b[1]]
}

function dot(a: CadPoint, b: CadPoint): number {
  return a[0] * b[0] + a[1] * b[1]
}

function cross(a: CadPoint, b: CadPoint): number {
  return a[0] * b[1] - a[1] * b[0]
}

function gap(a: CadPoint, b: CadPoint): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function makeSegment(start: CadPoint, end: CadPoint): Segment | undefined {
  const [dx, dy] = delta(end, start)
  const length = Math.hypot(dx, dy)
  if (!(length > 0 && Number.isFinite(length))) return undefined
  return {
    kind: 'segment',
    start,
    end,
    length,
    direction: [dx / length, dy / length],
  }
}

function curvesFor(entity: CadEntityData): Curve[] {
  switch (entity.type) {
    case 'line': {
      const segment = makeSegment(entity.start, entity.end)
      return segment ? [segment] : []
    }
    case 'polyline': {
      const { points, closed } = entity
      const curves: Segment[] = []
      const count =
        closed && points.length > 2 ? points.length : points.length - 1
      for (let i = 0; i < count; i += 1) {
        const segment = makeSegment(
          points[i]!,
          points[(i + 1) % points.length]!,
        )
        if (segment) curves.push(segment)
      }
      return curves
    }
    case 'arc':
    case 'circle':
      if (!(entity.radius > 0)) return []
      return [
        {
          kind: 'round',
          center: entity.center,
          radius: entity.radius,
          startAngle:
            entity.type === 'arc' ? normalizeDegrees(entity.startAngle) : 0,
          sweep:
            entity.type === 'arc'
              ? getArcSweep(entity.startAngle, entity.endAngle)
              : 360,
        },
      ]
    default:
      return []
  }
}

function angleAt(curve: Round, t: number): number {
  return normalizeDegrees(curve.startAngle + t * curve.sweep)
}

function pointAt(curve: Curve, t: number): CadPoint {
  if (curve.kind === 'segment') {
    if (t === 0) return [...curve.start]
    if (t === 1) return [...curve.end]
    const [dx, dy] = delta(curve.end, curve.start)
    return [curve.start[0] + t * dx, curve.start[1] + t * dy]
  }
  const radians = angleAt(curve, t) * RAD
  return [
    curve.center[0] + curve.radius * Math.cos(radians),
    curve.center[1] + curve.radius * Math.sin(radians),
  ]
}

/** Position on the supporting line or CCW circle, with 0 and 1 at the endpoints. */
function parameterAt(curve: Curve, point: CadPoint): number {
  if (curve.kind === 'segment') {
    return dot(delta(point, curve.start), curve.direction) / curve.length
  }
  const [dx, dy] = delta(point, curve.center)
  const offset = normalizeDegrees(Math.atan2(dy, dx) / RAD - curve.startAngle)
  return 360 - offset <= EPS * curve.sweep ? 0 : offset / curve.sweep
}

function inBounds(t: number): boolean {
  return t >= -EPS && t <= 1 + EPS
}

function nearestParameter(curve: Curve, pick: CadPoint): number {
  const t = parameterAt(curve, pick)
  if (curve.kind === 'segment') return Math.max(0, Math.min(1, t))
  if (t <= 1) return t
  return gap(pointAt(curve, 0), pick) <= gap(pointAt(curve, 1), pick) ? 0 : 1
}

/** Intersections with the supporting circle, expressed on the supporting line. */
function lineRound(segment: Segment, round: Round): number[] {
  const toCenter = delta(round.center, segment.start)
  const along = dot(toCenter, segment.direction)
  const offset = Math.abs(cross(toCenter, segment.direction))
  if (offset > round.radius * (1 + EPS)) return []
  const halfChord = Math.sqrt(
    Math.max(0, (round.radius - offset) * (round.radius + offset)),
  )
  return [
    (along - halfChord) / segment.length,
    (along + halfChord) / segment.length,
  ]
}

function roundRound(a: Round, b: Round): CadPoint[] {
  const [dx, dy] = delta(b.center, a.center)
  const distance = Math.hypot(dx, dy)
  const tolerance = EPS * Math.max(a.radius, b.radius)
  if (
    distance === 0 ||
    distance > a.radius + b.radius + tolerance ||
    distance < Math.abs(a.radius - b.radius) - tolerance
  )
    return []

  const along =
    (((a.radius - b.radius) * (a.radius + b.radius)) / distance + distance) / 2
  const ux = dx / distance
  const uy = dy / distance
  const x = a.center[0] + along * ux
  const y = a.center[1] + along * uy
  const perpendicular = Math.sqrt(
    Math.max(0, (a.radius - along) * (a.radius + along)),
  )
  return [
    [x - perpendicular * uy, y + perpendicular * ux],
    [x + perpendicular * uy, y - perpendicular * ux],
  ]
}

/** Intersect an unbounded target curve with a finite boundary curve. */
function intersections(target: Curve, boundary: Curve): number[] {
  if (target.kind === 'segment' && boundary.kind === 'segment') {
    const denominator = cross(target.direction, boundary.direction)
    // Parallel and coincident supports do not define an isolated cut point.
    if (Math.abs(denominator) <= Number.EPSILON) return []
    const separation = delta(boundary.start, target.start)
    const onBoundary =
      cross(separation, target.direction) / (denominator * boundary.length)
    return inBounds(onBoundary)
      ? [cross(separation, boundary.direction) / (denominator * target.length)]
      : []
  }
  if (target.kind === 'segment' && boundary.kind === 'round') {
    return lineRound(target, boundary).filter((t) =>
      inBounds(parameterAt(boundary, pointAt(target, t))),
    )
  }
  if (target.kind === 'round' && boundary.kind === 'segment') {
    return lineRound(boundary, target)
      .filter(inBounds)
      .map((t) => parameterAt(target, pointAt(boundary, t)))
  }
  if (target.kind === 'round' && boundary.kind === 'round') {
    return roundRound(target, boundary)
      .filter((point) => inBounds(parameterAt(boundary, point)))
      .map((point) => parameterAt(target, point))
  }
  return []
}

function roundReplacement(
  entity: CadEntityData,
  curve: Round,
  from: number,
  to: number,
): CadEntityData {
  return {
    ...entity,
    type: 'arc',
    center: [...curve.center],
    radius: curve.radius,
    startAngle: angleAt(curve, from),
    endAngle: angleAt(curve, to),
  }
}

/** The path parameter is a segment index plus its local 0–1 position. */
function spanReplacement(
  entity: CadEntityData,
  curves: readonly Curve[],
  from: number,
  to: number,
): CadEntityData {
  const first = curves[0]!
  if (first.kind === 'round') return roundReplacement(entity, first, from, to)
  if (entity.type === 'line') {
    return { ...entity, start: pointAt(first, from), end: pointAt(first, to) }
  }

  const pathPoint = (t: number): CadPoint => {
    // A wrapped closed span continues across the original path's seam.
    if (t === curves.length) return pointAt(curves.at(-1)!, 1)
    const index = Math.floor(t)
    return pointAt(curves[index % curves.length]!, t - index)
  }
  const points = [pathPoint(from)]
  for (
    let vertex = Math.floor(from + EPS) + 1;
    vertex < to - EPS;
    vertex += 1
  ) {
    points.push(pathPoint(vertex))
  }
  points.push(pathPoint(to))
  return { ...entity, type: 'polyline', points, closed: false }
}

function trim(
  entity: CadEntityData,
  curves: readonly Curve[],
  boundaries: readonly Curve[],
  pick: CadPoint,
  closed: boolean,
): CadEntityData[] | undefined {
  const end = curves.length
  const cuts: number[] = []
  let nearest = Infinity
  let picked = 0
  curves.forEach((curve, index) => {
    for (const boundary of boundaries) {
      for (const t of intersections(curve, boundary)) {
        if (!inBounds(t)) continue
        const at = index + (t <= EPS ? 0 : t >= 1 - EPS ? 1 : t)
        if (closed) cuts.push(at === end ? 0 : at)
        else if (at > EPS && at < end - EPS) cuts.push(at)
      }
    }
    const t = nearestParameter(curve, pick)
    const distance = gap(pointAt(curve, t), pick)
    if (distance < nearest) {
      nearest = distance
      picked = index + t
    }
  })

  cuts.sort((a, b) => a - b)
  const unique = cuts.filter(
    (value, index) => index === 0 || value - cuts[index - 1]! > EPS,
  )
  if (unique.length < (closed ? 2 : 1)) return undefined
  if (closed && picked >= end - EPS) picked = 0
  // Picks exactly on a cut select its forward span.
  const split = unique.findIndex((value) => value > picked + EPS)
  const left =
    split === 0
      ? undefined
      : unique[split === -1 ? unique.length - 1 : split - 1]
  const right = split === -1 ? undefined : unique[split]
  if (closed) {
    const from = right ?? unique[0]! + end
    const to = left === undefined ? unique.at(-1)! : left + end
    return [spanReplacement(entity, curves, from, to)]
  }
  const kept: CadEntityData[] = []
  if (left !== undefined) kept.push(spanReplacement(entity, curves, 0, left))
  if (right !== undefined)
    kept.push(spanReplacement(entity, curves, right, end))
  return kept
}

function extend(
  entity: CadEntityData,
  curves: readonly Curve[],
  boundaries: readonly Curve[],
  pick: CadPoint,
): CadEntityData[] | undefined {
  const first = curves[0]!
  const last = curves.at(-1)!
  const atStart = gap(pointAt(first, 0), pick) <= gap(pointAt(last, 1), pick)
  const curve = atStart ? first : last
  let best = atStart ? -Infinity : Infinity
  for (const boundary of boundaries) {
    for (const t of intersections(curve, boundary)) {
      if (curve.kind === 'round') {
        // Complementary CCW angles are reached in reverse order from the start.
        if (t > 1 + EPS && (atStart ? t > best : t < best)) best = t
      } else if (atStart ? t < -EPS && t > best : t > 1 + EPS && t < best) {
        best = t
      }
    }
  }
  if (!Number.isFinite(best)) return undefined
  if (curve.kind === 'round') {
    return [
      roundReplacement(entity, curve, atStart ? best : 0, atStart ? 1 : best),
    ]
  }
  const endpoint = pointAt(curve, best)
  if (entity.type === 'line') {
    return [
      atStart ? { ...entity, start: endpoint } : { ...entity, end: endpoint },
    ]
  }
  if (entity.type === 'polyline') {
    const points = [
      pointAt(first, 0),
      ...curves.map((segment) => pointAt(segment, 1)),
    ]
    points[atStart ? 0 : points.length - 1] = endpoint
    return [{ ...entity, points }]
  }
  return undefined
}

/**
 * Trim the span containing the pick, or extend the endpoint nearest the pick.
 * Boundaries are finite line, polyline, arc or circle outlines. Coincident
 * overlaps have no isolated intersection and are ignored. Closed targets can
 * be trimmed with at least two cuts, but cannot be extended.
 */
export function cutCadEntity(
  tool: 'trim' | 'extend',
  target: CadEntityData,
  boundaries: readonly CadEntityData[],
  pick: CadPoint,
): { replacements: CadEntityData[] } | undefined {
  const curves = curvesFor(target)
  if (curves.length === 0) return undefined
  const first = curves[0]!
  const closed =
    first.kind === 'round'
      ? first.sweep === 360
      : target.type === 'polyline' && target.closed === true
  if (closed && tool === 'extend') return undefined
  const boundaryCurves = boundaries
    .filter((entity) => entity.id !== target.id)
    .flatMap(curvesFor)
  const replacements =
    tool === 'trim'
      ? trim(target, curves, boundaryCurves, pick, closed)
      : extend(target, curves, boundaryCurves, pick)
  return replacements ? { replacements } : undefined
}
