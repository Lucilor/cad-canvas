import type { CadMirrorAxis, CadPoint } from './types'

export interface CadTransformMatrix {
  a: number
  b: number
  c: number
  d: number
  e: number
  f: number
}

export interface ResolvedMirrorAxis {
  point: CadPoint
  angle: number
}

const COORDINATE_LIMIT = 1e9
const MAX_SCALE_FACTOR = 1e6
const DEG_TO_RAD = Math.PI / 180

function assertFinite(value: number, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new RangeError(`${label} must be a finite number`)
  }
  return value
}

function assertCoordinate(value: number, label: string): number {
  assertFinite(value, label)
  if (Math.abs(value) > COORDINATE_LIMIT) {
    throw new RangeError(`${label} exceeds the supported coordinate range`)
  }
  return value
}

function assertPoint(value: CadPoint, label: string): CadPoint {
  if (!Array.isArray(value) || value.length !== 2) {
    throw new RangeError(`${label} must be an [x, y] tuple`)
  }
  return [
    assertCoordinate(value[0], `${label}[0]`),
    assertCoordinate(value[1], `${label}[1]`),
  ]
}

function snapUnit(value: number): number {
  if (Math.abs(value) < 1e-12) return 0
  if (Math.abs(value - 1) < 1e-12) return 1
  if (Math.abs(value + 1) < 1e-12) return -1
  return value
}

export function assertRadius(value: number, label = 'radius'): number {
  assertFinite(value, label)
  if (value <= 0 || value > COORDINATE_LIMIT) {
    throw new RangeError(`${label} must be greater than 0 and within range`)
  }
  return value
}

export function normalizeEllipseRotation(angle: number): number {
  assertFinite(angle, 'ellipse rotation')
  let normalized = ((angle % 180) + 180) % 180
  if (normalized > 90) normalized -= 180
  return Object.is(normalized, -0) ? 0 : normalized
}

function resolveOrigin(origin: CadPoint | undefined): CadPoint {
  return origin === undefined ? [0, 0] : assertPoint(origin, 'origin')
}

export function resolveMirrorAxis(axis: CadMirrorAxis): ResolvedMirrorAxis {
  if (axis === 'x') return { point: [0, 0], angle: 0 }
  if (axis === 'y') return { point: [0, 0], angle: 90 }
  if (typeof axis !== 'object' || axis === null || Array.isArray(axis)) {
    throw new RangeError("mirror axis must be 'x', 'y', or { point, angle }")
  }
  return {
    point: assertPoint(axis.point, 'mirror axis point'),
    angle: assertFinite(axis.angle, 'mirror axis angle'),
  }
}

export function translationMatrix(dx: number, dy: number): CadTransformMatrix {
  assertCoordinate(dx, 'dx')
  assertCoordinate(dy, 'dy')
  return { a: 1, b: 0, c: 0, d: 1, e: dx, f: dy }
}

export function rotationMatrix(
  angle: number,
  origin?: CadPoint,
): CadTransformMatrix {
  assertFinite(angle, 'rotation angle')
  const [ox, oy] = resolveOrigin(origin)
  const radians = angle * DEG_TO_RAD
  const cos = snapUnit(Math.cos(radians))
  const sin = snapUnit(Math.sin(radians))
  return {
    a: cos,
    b: sin,
    c: -sin,
    d: cos,
    e: ox - cos * ox + sin * oy,
    f: oy - sin * ox - cos * oy,
  }
}

export function scalingMatrix(
  factor: number,
  origin?: CadPoint,
): CadTransformMatrix {
  assertFinite(factor, 'scale factor')
  if (factor <= 0) throw new RangeError('scale factor must be greater than 0')
  if (factor > MAX_SCALE_FACTOR) {
    throw new RangeError('scale factor exceeds the supported range')
  }
  const [ox, oy] = resolveOrigin(origin)
  return {
    a: factor,
    b: 0,
    c: 0,
    d: factor,
    e: ox * (1 - factor),
    f: oy * (1 - factor),
  }
}

export function mirrorMatrix(axis: CadMirrorAxis): CadTransformMatrix {
  const { point, angle } = resolveMirrorAxis(axis)
  const radians = angle * DEG_TO_RAD
  const cos2 = snapUnit(Math.cos(2 * radians))
  const sin2 = snapUnit(Math.sin(2 * radians))
  return {
    a: cos2,
    b: sin2,
    c: sin2,
    d: -cos2,
    e: point[0] - cos2 * point[0] - sin2 * point[1],
    f: point[1] - sin2 * point[0] + cos2 * point[1],
  }
}

export function applyTransform(
  matrix: CadTransformMatrix,
  point: CadPoint,
): CadPoint {
  const x = matrix.a * point[0] + matrix.c * point[1] + matrix.e
  const y = matrix.b * point[0] + matrix.d * point[1] + matrix.f
  return [assertCoordinate(x, 'transformed x'), assertCoordinate(y, 'transformed y')]
}

/** Reflects a direction angle (degrees) across a line at `axisAngle`. */
export function mirrorDirection(angle: number, axisAngle: number): number {
  return 2 * axisAngle - angle
}
