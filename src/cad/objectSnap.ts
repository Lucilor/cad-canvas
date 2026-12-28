import { getArcSweep, normalizeDegrees } from './geometry'
import type { CadEntityData, CadPoint } from './types'

const KINDS = [
  'endpoint',
  'intersection',
  'midpoint',
  'center',
  'quadrant',
  'insertion',
  'node',
] as const
export type CadObjectSnapKind = (typeof KINDS)[number]
export interface CadObjectSnap {
  point: CadPoint
  kind: CadObjectSnapKind
}

interface Segment {
  type: 'segment'
  start: CadPoint
  end: CadPoint
  edge?: { owner: object; index: number; wrap: number }
}

interface Round {
  type: 'round'
  center: CadPoint
  radius: number
  arc?: { start: number; sweep: number }
}

const RAD = Math.PI / 180
const EPS = 8 * Number.EPSILON
const CARDINALS = [0, 90, 180, 270] as const
const subtract = (a: CadPoint, b: CadPoint): CadPoint => [
  a[0] - b[0],
  a[1] - b[1],
]
const distance = (a: CadPoint, b: CadPoint): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1])
const cross = (a: CadPoint, b: CadPoint): number => a[0] * b[1] - a[1] * b[0]
const dot = (a: CadPoint, b: CadPoint): number => a[0] * b[0] + a[1] * b[1]

function radialPoint(
  center: CadPoint,
  radius: number,
  degrees: number,
): CadPoint {
  const angle = normalizeDegrees(degrees)
  const [x, y] = center
  switch (angle) {
    case 0:
      return [x + radius, y]
    case 90:
      return [x, y + radius]
    case 180:
      return [x - radius, y]
    case 270:
      return [x, y - radius]
    default:
      return [
        x + radius * Math.cos(angle * RAD),
        y + radius * Math.sin(angle * RAD),
      ]
  }
}

function containsAngle(curve: Round, angle: number): boolean {
  if (!curve.arc) return true
  const relative = normalizeDegrees(angle - curve.arc.start)
  return relative <= curve.arc.sweep + 1e-9 || 360 - relative <= 1e-9
}

function containsDirection(curve: Round, point: CadPoint): boolean {
  if (!curve.arc) return true
  const [x, y] = subtract(point, curve.center)
  return containsAngle(curve, Math.atan2(y, x) / RAD)
}

function segmentIntersections(a: Segment, b: Segment): CadPoint[] {
  if (a.edge && b.edge && a.edge.owner === b.edge.owner) {
    const steps = Math.abs(a.edge.index - b.edge.index)
    if (steps === 1 || steps === a.edge.wrap) return []
  }
  const av = subtract(a.end, a.start)
  const bv = subtract(b.end, b.start)
  const offset = subtract(b.start, a.start)
  const determinant = cross(av, bv)
  if (determinant === 0) {
    if (cross(offset, av) !== 0) return []
    // Collinear segments can touch, but an overlap has no isolated crossing.
    const axis = Math.abs(av[0]) >= Math.abs(av[1]) ? 0 : 1
    const [firstA, lastA] = av[axis] > 0 ? [a.start, a.end] : [a.end, a.start]
    const [firstB, lastB] = bv[axis] > 0 ? [b.start, b.end] : [b.end, b.start]
    if (firstA[axis] === lastB[axis]) return [firstA]
    if (firstB[axis] === lastA[axis]) return [firstB]
    return []
  }
  const t = cross(offset, bv) / determinant
  const u = cross(offset, av) / determinant
  if (t < 0 || t > 1 || u < 0 || u > 1) return []
  if (t === 0) return [a.start]
  if (t === 1) return [a.end]
  if (u === 0) return [b.start]
  if (u === 1) return [b.end]
  return [[a.start[0] + t * av[0], a.start[1] + t * av[1]]]
}

function segmentRoundIntersections(segment: Segment, curve: Round): CadPoint[] {
  const length = distance(segment.start, segment.end)
  const [dx, dy] = subtract(segment.end, segment.start)
  const unit: CadPoint = [dx / length, dy / length]
  const delta = subtract(curve.center, segment.start)
  const projection = dot(delta, unit)
  const perpendicular = cross(unit, delta)
  const separation = Math.abs(perpendicular)
  if (
    separation >
    curve.radius +
      EPS *
        Math.max(
          curve.radius,
          Math.abs(unit[0] * delta[1]),
          Math.abs(unit[1] * delta[0]),
        )
  )
    return []
  const halfChord = Math.sqrt(
    Math.max(0, (curve.radius - separation) * (curve.radius + separation)),
  )
  const slack = EPS * Math.max(length, Math.abs(projection))
  const points: CadPoint[] = []
  for (const offset of halfChord === 0 ? [0] : [-halfChord, halfChord]) {
    const along = projection + offset
    if (along < -slack || along > length + slack) continue
    const point: CadPoint =
      along <= 0
        ? segment.start
        : along >= length
          ? segment.end
          : [
              curve.center[0] + unit[1] * perpendicular + unit[0] * offset,
              curve.center[1] - unit[0] * perpendicular + unit[1] * offset,
            ]
    if (containsDirection(curve, point)) points.push(point)
  }
  return points
}

function roundIntersections(a: Round, b: Round): CadPoint[] {
  const separation = distance(a.center, b.center)
  if (separation === 0) return []
  const sum = a.radius + b.radius
  const difference = Math.abs(a.radius - b.radius)
  const slack = EPS * Math.max(sum, separation)
  if (separation > sum + slack || separation < difference - slack) return []
  const [dx, dy] = subtract(b.center, a.center)
  const ux = dx / separation
  const uy = dy / separation
  const along = (separation + ((a.radius - b.radius) / separation) * sum) / 2
  const halfChord = Math.sqrt(
    Math.max(0, (a.radius - Math.abs(along)) * (a.radius + Math.abs(along))),
  )
  const x = a.center[0] + along * ux
  const y = a.center[1] + along * uy
  const points: CadPoint[] =
    halfChord === 0
      ? [[x, y]]
      : [
          [x - halfChord * uy, y + halfChord * ux],
          [x + halfChord * uy, y - halfChord * ux],
        ]
  return points.filter(
    (point) => containsDirection(a, point) && containsDirection(b, point),
  )
}

/** Nearby feature points in CAD units. The caller supplies visible, stationary references. */
export function findObjectSnaps(
  entities: Iterable<CadEntityData>,
  point: CadPoint,
  tolerance: number,
): CadObjectSnap[] {
  if (
    !Number.isFinite(tolerance) ||
    tolerance < 0 ||
    !point.every(Number.isFinite)
  )
    return []

  const candidates: (CadObjectSnap & { distance: number })[] = []
  const primitives: (Segment | Round)[] = []
  const seen = new Set<string>()
  const [x, y] = point
  const add = (target: CadPoint, kind: CadObjectSnapKind): void => {
    if (
      Math.abs(target[0] - x) > tolerance ||
      Math.abs(target[1] - y) > tolerance
    )
      return
    const gap = distance(target, point)
    if (!(gap <= tolerance)) return
    const key = `${kind}:${target[0]},${target[1]}`
    if (seen.has(key)) return
    seen.add(key)
    candidates.push({ point: [...target], kind, distance: gap })
  }
  const addSegment = (
    start: CadPoint,
    end: CadPoint,
    edge?: Segment['edge'],
  ): void => {
    if (
      x < Math.min(start[0], end[0]) - tolerance ||
      x > Math.max(start[0], end[0]) + tolerance ||
      y < Math.min(start[1], end[1]) - tolerance ||
      y > Math.max(start[1], end[1]) + tolerance
    )
      return
    add([start[0] / 2 + end[0] / 2, start[1] / 2 + end[1] / 2], 'midpoint')
    const [dx, dy] = subtract(end, start)
    const length = Math.hypot(dx, dy)
    if (!length) return
    const ux = dx / length
    const uy = dy / length
    const [px, py] = subtract(point, start)
    const slack = EPS * Math.max(Math.abs(ux * py), Math.abs(uy * px))
    if (Math.abs(ux * py - uy * px) <= tolerance + slack) {
      primitives.push({
        type: 'segment',
        start,
        end,
        ...(edge ? { edge } : {}),
      })
    }
  }

  for (const entity of entities) {
    switch (entity.type) {
      case 'line':
        add(entity.start, 'endpoint')
        add(entity.end, 'endpoint')
        addSegment(entity.start, entity.end)
        break
      case 'polyline': {
        const count = entity.points.length
        entity.points.forEach((vertex, index) => {
          add(vertex, 'endpoint')
          if (index + 1 < count || entity.closed) {
            addSegment(vertex, entity.points[(index + 1) % count], {
              owner: entity,
              index,
              wrap: entity.closed ? count - 1 : -1,
            })
          }
        })
        break
      }
      case 'spline':
        entity.points.forEach((fit, index) => {
          const end = index === 0 || index === entity.points.length - 1
          add(fit, !entity.closed && end ? 'endpoint' : 'node')
        })
        break
      case 'mtext':
        add(entity.position, 'insertion')
        break
      case 'dimension':
        add(entity.start, 'endpoint')
        add(entity.end, 'endpoint')
        if (entity.dimensionType === 'angular') add(entity.center, 'center')
        else add(entity.dimensionLinePoint, 'node')
        break
      case 'ellipse': {
        add(entity.center, 'center')
        const extent = Math.max(entity.radiusX, entity.radiusY)
        const gap = distance(entity.center, point)
        if (gap > extent + tolerance + EPS * Math.max(extent, gap)) break
        for (const angle of CARDINALS) {
          const radius = angle % 180 === 0 ? entity.radiusX : entity.radiusY
          add(
            radialPoint(entity.center, radius, (entity.rotation ?? 0) + angle),
            'quadrant',
          )
        }
        break
      }
      case 'circle':
      case 'arc': {
        const { center, radius } = entity
        add(center, 'center')
        const gap = distance(center, point)
        const slack = EPS * Math.max(radius, gap)
        if (Math.abs(gap - radius) > tolerance + slack) break
        const curve: Round = { type: 'round', center, radius }
        if (entity.type === 'arc') {
          const start = normalizeDegrees(entity.startAngle)
          const sweep = getArcSweep(entity.startAngle, entity.endAngle)
          curve.arc = { start, sweep }
          const first = radialPoint(center, radius, start)
          const last = radialPoint(center, radius, start + sweep)
          add(first, 'endpoint')
          add(last, 'endpoint')
          add(radialPoint(center, radius, start + sweep / 2), 'midpoint')
          if (
            !containsDirection(curve, point) &&
            Math.min(distance(first, point), distance(last, point)) >
              tolerance + slack
          )
            break
        }
        for (const angle of CARDINALS) {
          if (containsAngle(curve, angle))
            add(radialPoint(center, radius, angle), 'quadrant')
        }
        primitives.push(curve)
        break
      }
    }
  }

  // Pair nearby primitives only; do not treat sampled curves as straight edges.
  for (let i = 0; i < primitives.length; i += 1) {
    const a = primitives[i]
    for (let j = i + 1; j < primitives.length; j += 1) {
      const b = primitives[j]
      const intersections =
        a.type === 'segment'
          ? b.type === 'segment'
            ? segmentIntersections(a, b)
            : segmentRoundIntersections(a, b)
          : b.type === 'segment'
            ? segmentRoundIntersections(b, a)
            : roundIntersections(a, b)
      for (const intersection of intersections)
        add(intersection, 'intersection')
    }
  }

  candidates.sort(
    (a, b) =>
      a.distance - b.distance ||
      KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) ||
      a.point[0] - b.point[0] ||
      a.point[1] - b.point[1],
  )
  return candidates.map(({ point, kind }) => ({ point, kind }))
}
