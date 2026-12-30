import type { CadCircleInputData, CadEntityInput, CadPoint } from './types'
import { createCadToolEntity } from './workbenchCreateGeometry'

export type CadCircleMode =
  | 'center-radius'
  | 'center-diameter'
  | 'two-point'
  | 'three-point'
  | 'tangent-radius'
  | 'three-tangent'

/** Lines and circles supply the supporting geometry; picks rank valid solutions. */
export type CadCircleTangentTarget =
  | { type: 'line'; start: CadPoint; end: CadPoint; pick: CadPoint }
  | { type: 'circle'; center: CadPoint; radius: number; pick: CadPoint }

type Vector3 = [number, number, number]
type Equation = { normal: Vector3; offset: number }
type LineTarget = {
  type: 'line'
  normal: CadPoint
  offset: number
  pick: CadPoint
}
type LocalTarget =
  | LineTarget
  | { type: 'circle'; center: CadPoint; radius: number; pick: CadPoint }
type CircleTarget = Extract<LocalTarget, { type: 'circle' }>

const EPSILON = 64 * Number.EPSILON

function finitePoint([x, y]: CadPoint): boolean {
  return Number.isFinite(x) && Number.isFinite(y)
}

function positive(value: number): boolean {
  return value > 0 && Number.isFinite(value)
}

function circle(
  center: CadPoint,
  radius: number,
): CadCircleInputData | undefined {
  return finitePoint(center) && positive(radius)
    ? { type: 'circle', center, radius }
    : undefined
}

function difference(a: CadPoint, b: CadPoint): CadPoint {
  return [a[0] - b[0], a[1] - b[1]]
}

function dot(a: Vector3, b: Vector3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function cross(a: Vector3, b: Vector3): Vector3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

function normalized({ normal, offset }: Equation): Equation | undefined {
  const length = Math.hypot(...normal)
  if (!positive(length)) return undefined
  return {
    normal: [normal[0] / length, normal[1] / length, normal[2] / length],
    offset: offset / length,
  }
}

function quadraticRoots(
  a: number,
  b: number,
  c: number,
  cScale: number,
): number[] {
  if (Math.abs(a) <= EPSILON) {
    return b === 0 ? [] : [-c / b]
  }
  const square = b * b
  const product = 4 * a * c
  const discriminant = square - product
  // The constant term is a difference of squares; near double roots its
  // absolute roundoff can be much larger than epsilon times its final value.
  const tolerance = EPSILON * (square + 4 * Math.abs(a) * cScale)
  if (discriminant < -tolerance) return []
  if (discriminant <= tolerance) return [-b / (2 * a)]
  // Avoid cancellation when the roots differ greatly in magnitude.
  const q = -(b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant)) / 2
  return [q / a, c / q]
}

/** Solve intersecting signed tangency constraints in (center.x, center.y, radius). */
function candidates(
  [first, second, third]: [Equation, Equation, Equation?],
  reference?: { target: CircleTarget; sign: number },
): Vector3[] {
  const direction = cross(first.normal, second.normal)
  const length = Math.hypot(...direction)
  if (length <= EPSILON) return []
  const axis: Vector3 = [
    direction[0] / length,
    direction[1] / length,
    direction[2] / length,
  ]
  const a = cross(second.normal, axis)
  const b = cross(axis, first.normal)
  // Find the point on the intersection line that is closest to the origin.
  const base: Vector3 = [
    (a[0] * first.offset + b[0] * second.offset) / length,
    (a[1] * first.offset + b[1] * second.offset) / length,
    (a[2] * first.offset + b[2] * second.offset) / length,
  ]
  let parameters: number[]
  if (third) {
    const denominator = dot(third.normal, axis)
    if (Math.abs(denominator) <= EPSILON) return []
    parameters = [(third.offset - dot(third.normal, base)) / denominator]
  } else if (reference) {
    const { target, sign } = reference
    const x = base[0] - target.center[0]
    const y = base[1] - target.center[1]
    const r = base[2] + sign * target.radius
    parameters = quadraticRoots(
      axis[0] ** 2 + axis[1] ** 2 - axis[2] ** 2,
      2 * (x * axis[0] + y * axis[1] - r * axis[2]),
      x ** 2 + y ** 2 - r ** 2,
      x ** 2 + y ** 2 + r ** 2,
    )
  } else {
    return []
  }
  return parameters.map((t) => [
    base[0] + t * axis[0],
    base[1] + t * axis[1],
    base[2] + t * axis[2],
  ])
}

function signedOffset(target: LineTarget, [x, y]: CadPoint): number {
  return target.normal[0] * x + target.normal[1] * y - target.offset
}

function parallelLineCandidate(
  [first, second]: readonly LocalTarget[],
  sign: number,
  radius: number,
): Vector3 | undefined {
  if (first?.type !== 'line' || second?.type !== 'line') return undefined
  const [nx, ny] = first.normal
  const [mx, my] = second.normal
  if (Math.abs(nx * my - ny * mx) > EPSILON) return undefined
  const orientation = nx * mx + ny * my < 0 ? -1 : 1
  if (Math.abs(first.offset - orientation * second.offset) <= EPSILON)
    return undefined

  // At half the gap, parallel lines have infinitely many solutions. Minimize
  // the sum of squared distances to the picks to pin down the free coordinate.
  const midpoint: CadPoint = [
    (first.pick[0] + second.pick[0]) / 2,
    (first.pick[1] + second.pick[1]) / 2,
  ]
  const correction = sign * radius - signedOffset(first, midpoint)
  return [midpoint[0] + nx * correction, midpoint[1] + ny * correction, radius]
}

/** Verify the unsquared constraints and measure distance from each pick to its contact. */
function contactScore(
  target: LocalTarget,
  sign: number,
  center: CadPoint,
  radius: number,
): number {
  let contact: CadPoint
  const tolerance =
    1e-9 * Math.max(1, Math.abs(center[0]), Math.abs(center[1]), radius)
  if (target.type === 'line') {
    const offset = signedOffset(target, center)
    if (Math.abs(offset - sign * radius) > tolerance) return Infinity
    contact = [
      center[0] - offset * target.normal[0],
      center[1] - offset * target.normal[1],
    ]
  } else {
    const [dx, dy] = difference(center, target.center)
    const distance = Math.hypot(dx, dy)
    const expectedDistance = Math.abs(radius + sign * target.radius)
    if (
      distance <= EPSILON ||
      Math.abs(distance - expectedDistance) > tolerance
    )
      return Infinity
    // External tangency and a solution inside the target contact on the near side;
    // a solution enclosing the target contacts on the opposite side.
    const side = sign === -1 && radius > target.radius ? -1 : 1
    contact = [
      target.center[0] + side * target.radius * (dx / distance),
      target.center[1] + side * target.radius * (dy / distance),
    ]
  }
  const [dx, dy] = difference(contact, target.pick)
  return dx ** 2 + dy ** 2
}

function anchor(target: CadCircleTangentTarget): CadPoint {
  return target.type === 'line' ? target.start : target.center
}

function solveTangentCircle(
  targets: readonly CadCircleTangentTarget[],
  fixedRadius?: number,
): CadCircleInputData | undefined {
  const origin = anchor(targets[0]!)
  let scale = fixedRadius ?? 0
  for (const target of targets) {
    if (!finitePoint(anchor(target)) || !finitePoint(target.pick))
      return undefined
    const [dx, dy] = difference(anchor(target), origin)
    scale = Math.max(scale, Math.abs(dx), Math.abs(dy))
    if (target.type === 'circle') {
      if (!positive(target.radius)) return undefined
      scale = Math.max(scale, target.radius)
    } else {
      const [x, y] = difference(target.end, target.start)
      scale = Math.max(scale, Math.abs(x), Math.abs(y))
    }
  }
  if (!positive(scale)) return undefined

  const local = ([x, y]: CadPoint): CadPoint => [
    (x - origin[0]) / scale,
    (y - origin[1]) / scale,
  ]
  const geometry: LocalTarget[] = []
  for (const target of targets) {
    const pick = local(target.pick)
    if (target.type === 'circle') {
      geometry.push({
        type: 'circle',
        center: local(target.center),
        radius: target.radius / scale,
        pick,
      })
    } else {
      const [x, y] = difference(target.end, target.start)
      const length = Math.hypot(x, y)
      if (!positive(length)) return undefined
      const normal: CadPoint = [-y / length, x / length]
      const [sx, sy] = local(target.start)
      geometry.push({
        type: 'line',
        normal,
        offset: normal[0] * sx + normal[1] * sy,
        pick,
      })
    }
  }

  let best: CadCircleInputData | undefined
  let bestScore = Infinity
  let bestSidePenalty = Infinity
  for (let sides = 0; sides < 2 ** geometry.length; sides += 1) {
    const signs = geometry.map((_, i) => ((sides & (1 << i)) === 0 ? 1 : -1))
    const equations: Equation[] = []
    let reference: { target: CircleTarget; sign: number } | undefined
    if (fixedRadius !== undefined)
      equations.push({ normal: [0, 0, 1], offset: fixedRadius / scale })

    for (const [i, target] of geometry.entries()) {
      const sign = signs[i]!
      if (target.type === 'line') {
        equations.push(
          normalized({
            normal: [...target.normal, -sign],
            offset: target.offset,
          })!,
        )
      } else if (!reference) {
        reference = { target, sign }
      } else {
        // Subtract the squared circle equations; x² + y² − r² cancels out.
        const [x, y] = target.center
        const [rx, ry] = reference.target.center
        const equation = normalized({
          normal: [
            x - rx,
            y - ry,
            sign * target.radius - reference.sign * reference.target.radius,
          ],
          offset:
            (x ** 2 +
              y ** 2 -
              target.radius ** 2 -
              rx ** 2 -
              ry ** 2 +
              reference.target.radius ** 2) /
            2,
        })
        if (equation) equations.push(equation)
      }
    }

    const [first, second, third] = equations
    if (!first || !second) continue
    const solutions = candidates([first, second, third], reference)
    if (solutions.length === 0 && fixedRadius !== undefined && !reference) {
      const parallel = parallelLineCandidate(
        geometry,
        signs[0]!,
        fixedRadius / scale,
      )
      if (parallel) solutions.push(parallel)
    }
    for (const [x, y, r] of solutions) {
      const radius = fixedRadius ?? r * scale
      const candidate = circle(
        [origin[0] + x * scale, origin[1] + y * scale],
        radius,
      )
      if (!candidate || r <= EPSILON) continue
      const center: CadPoint = [x, y]
      const score = geometry.reduce(
        (sum, target, i) => sum + contactScore(target, signs[i]!, center, r),
        0,
      )
      if (!Number.isFinite(score)) continue
      const sidePenalty = geometry.reduce((sum, target, i) => {
        return target.type === 'line'
          ? sum + Math.max(0, -signs[i]! * signedOffset(target, target.pick))
          : sum
      }, 0)
      const sameScore =
        Math.abs(score - bestScore) <= EPSILON * Math.max(1, score, bestScore)
      if (
        !best ||
        (sameScore ? sidePenalty < bestSidePenalty : score < bestScore)
      ) {
        bestScore = score
        bestSidePenalty = sidePenalty
        best = candidate
      }
    }
  }
  return best
}

function circumcircle(
  first: CadPoint,
  second: CadPoint,
  third: CadPoint,
): CadCircleInputData | undefined {
  const [dx, dy] = difference(second, first)
  const [ex, ey] = difference(third, first)
  const scale = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(ex), Math.abs(ey))
  if (!positive(scale)) return undefined
  const [ax, ay, bx, by] = [dx / scale, dy / scale, ex / scale, ey / scale]
  const determinant = 2 * (ax * by - ay * bx)
  if (
    Math.abs(determinant) <=
    EPSILON * Math.hypot(ax, ay) * Math.hypot(bx, by)
  )
    return undefined
  const aSquared = ax * ax + ay * ay
  const bSquared = bx * bx + by * by
  const x = (aSquared * by - bSquared * ay) / determinant
  const y = (ax * bSquared - bx * aSquared) / determinant
  return circle(
    [first[0] + x * scale, first[1] + y * scale],
    Math.hypot(x, y) * scale,
  )
}

/** Converts a completed construction into one ordinary editable circle. */
export function createCadCircleMode(
  mode: CadCircleMode,
  points: readonly CadPoint[],
  radius?: number,
  targets?: readonly CadCircleTangentTarget[],
): CadEntityInput | undefined {
  if (mode === 'tangent-radius') {
    return targets?.length === 2 && radius !== undefined && positive(radius)
      ? solveTangentCircle(targets, radius)
      : undefined
  }
  if (mode === 'three-tangent') {
    return targets?.length === 3 ? solveTangentCircle(targets) : undefined
  }
  if (!points.every(finitePoint)) return undefined
  const [first, second, third] = points
  if (!first || !second) return undefined
  if (mode === 'three-point') {
    return points.length === 3 && third
      ? circumcircle(first, second, third)
      : undefined
  }
  if (points.length !== 2) return undefined
  if (mode === 'center-radius') return createCadToolEntity('circle', points)

  const [dx, dy] = difference(second, first)
  const halfX = Number.isFinite(dx) ? dx / 2 : second[0] / 2 - first[0] / 2
  const halfY = Number.isFinite(dy) ? dy / 2 : second[1] / 2 - first[1] / 2
  return circle(
    mode === 'center-diameter'
      ? [...first]
      : [first[0] + halfX, first[1] + halfY],
    Math.hypot(halfX, halfY),
  )
}
