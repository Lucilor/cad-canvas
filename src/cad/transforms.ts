import { Matrix, type IMatrixData } from 'leafer-ui'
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

export interface CadSimilarityTransform {
  scale: number
  /** Counter-clockwise rotation in degrees for orientation-preserving matrices. */
  rotation: number
  reflected: boolean
  /** Angle of the reflection axis in degrees when `reflected` is true. */
  reflectionAxis: number
}

export interface CadEllipseShape {
  radiusX: number
  radiusY: number
  rotation: number
}

const COORDINATE_LIMIT = 1e9
const MAX_SCALE_FACTOR = 1e6
const SIMILARITY_TOLERANCE = 1e-9
const ROTATION_TOLERANCE = 1e-12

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

/** Reads the affine fields of a Leafer matrix and validates them for writeback. */
export function readTransformMatrix(matrix: IMatrixData): CadTransformMatrix {
  if (typeof matrix !== 'object' || matrix === null) {
    throw new RangeError(
      'transform must be a matrix with finite a, b, c, d, e, and f fields',
    )
  }
  return {
    a: assertFinite(matrix.a, 'transform.a'),
    b: assertFinite(matrix.b, 'transform.b'),
    c: assertFinite(matrix.c, 'transform.c'),
    d: assertFinite(matrix.d, 'transform.d'),
    e: assertFinite(matrix.e, 'transform.e'),
    f: assertFinite(matrix.f, 'transform.f'),
  }
}

export function assertRadius(value: number, label = 'radius'): number {
  assertFinite(value, label)
  if (value <= 0 || value > COORDINATE_LIMIT) {
    throw new RangeError(`${label} must be greater than 0 and within range`)
  }
  return value
}

/**
 * Returns the uniform scale and rotation/reflection of a similarity matrix.
 * Returns undefined for non-uniform scale, shear, or singular matrices.
 */
export function readSimilarityTransform(
  matrix: CadTransformMatrix,
): CadSimilarityTransform | undefined {
  const xLength = Math.hypot(matrix.a, matrix.b)
  const yLength = Math.hypot(matrix.c, matrix.d)
  const scale = (xLength + yLength) / 2
  if (!Number.isFinite(scale) || scale === 0) return undefined
  if (Math.abs(xLength - yLength) > scale * SIMILARITY_TOLERANCE) {
    return undefined
  }
  const dot =
    (matrix.a / scale) * (matrix.c / scale) +
    (matrix.b / scale) * (matrix.d / scale)
  if (Math.abs(dot) > SIMILARITY_TOLERANCE) return undefined
  const rotation = (Math.atan2(matrix.b, matrix.a) * 180) / Math.PI
  const determinant =
    (matrix.a / scale) * (matrix.d / scale) -
    (matrix.b / scale) * (matrix.c / scale)
  if (determinant < 0) {
    return {
      scale,
      rotation: 0,
      reflected: true,
      reflectionAxis: rotation / 2,
    }
  }
  return { scale, rotation, reflected: false, reflectionAxis: 0 }
}

export function normalizeEllipseRotation(angle: number): number {
  assertFinite(angle, 'ellipse rotation')
  let normalized = ((angle % 180) + 180) % 180
  if (normalized > 90) normalized -= 180
  if (Math.abs(normalized) < ROTATION_TOLERANCE) return 0
  if (
    Math.abs(normalized - 90) < ROTATION_TOLERANCE ||
    Math.abs(normalized + 90) < ROTATION_TOLERANCE
  ) {
    return 90
  }
  return normalized
}

/**
 * Maps an axis-aligned ellipse (with a rotation frame) through an affine
 * matrix and recovers the radii and major-axis rotation of the image ellipse.
 */
export function transformEllipseShape(
  radiusX: number,
  radiusY: number,
  rotation: number,
  matrix: CadTransformMatrix,
): CadEllipseShape {
  const similarity = readSimilarityTransform(matrix)
  if (similarity !== undefined) {
    const nextRotation = similarity.reflected
      ? 2 * similarity.reflectionAxis - rotation
      : rotation + similarity.rotation
    return {
      radiusX: assertRadius(radiusX * similarity.scale, 'radiusX'),
      radiusY: assertRadius(radiusY * similarity.scale, 'radiusY'),
      rotation: normalizeEllipseRotation(nextRotation),
    }
  }

  const angle = (rotation * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const majorSquared = radiusX * radiusX
  const minorSquared = radiusY * radiusY
  const qxx = majorSquared * cos * cos + minorSquared * sin * sin
  const qyy = majorSquared * sin * sin + minorSquared * cos * cos
  const qxy = (majorSquared - minorSquared) * sin * cos

  // Q' = L Q Lᵀ, where Q describes the ellipse's shape before the transform.
  const nextXX =
    matrix.a * matrix.a * qxx +
    2 * matrix.a * matrix.c * qxy +
    matrix.c * matrix.c * qyy
  const nextYY =
    matrix.b * matrix.b * qxx +
    2 * matrix.b * matrix.d * qxy +
    matrix.d * matrix.d * qyy
  const nextXY =
    matrix.a * matrix.b * qxx +
    (matrix.a * matrix.d + matrix.b * matrix.c) * qxy +
    matrix.c * matrix.d * qyy

  const halfTrace = (nextXX + nextYY) / 2
  const spread = Math.hypot((nextXX - nextYY) / 2, nextXY)
  const nextRadiusX = assertRadius(Math.sqrt(halfTrace + spread), 'radiusX')
  const nextRadiusY = assertRadius(Math.sqrt(halfTrace - spread), 'radiusY')
  const nextRotation = normalizeEllipseRotation(
    (Math.atan2(2 * nextXY, nextXX - nextYY) * 90) / Math.PI,
  )
  return { radiusX: nextRadiusX, radiusY: nextRadiusY, rotation: nextRotation }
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
  return new Matrix().translate(dx, dy)
}

export function rotationMatrix(
  angle: number,
  origin?: CadPoint,
): CadTransformMatrix {
  assertFinite(angle, 'rotation angle')
  const [ox, oy] = resolveOrigin(origin)
  return new Matrix().rotateOfOuter({ x: ox, y: oy }, angle)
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
  return new Matrix().scaleOfOuter({ x: ox, y: oy }, factor)
}

export function mirrorMatrix(axis: CadMirrorAxis): CadTransformMatrix {
  const { point, angle } = resolveMirrorAxis(axis)
  const [px, py] = point
  // Rotate into the mirror frame, flip Y, then rotate back.
  const result = new Matrix()
  for (const operation of [
    new Matrix().translate(px, py),
    new Matrix().rotate(angle),
    new Matrix().scale(1, -1),
    new Matrix().rotate(-angle),
    new Matrix().translate(-px, -py),
  ]) {
    result.multiply(operation)
  }
  return result
}

export function applyTransform(
  matrix: CadTransformMatrix,
  point: CadPoint,
): CadPoint {
  const result = { x: 0, y: 0 }
  new Matrix(matrix).toOuterPoint({ x: point[0], y: point[1] }, result)
  const clean = (value: number): number => {
    const rounded = Math.round(value)
    if (Math.abs(value - rounded) < 1e-12) return rounded
    return Object.is(value, -0) ? 0 : value
  }
  return [
    assertCoordinate(clean(result.x), 'transformed x'),
    assertCoordinate(clean(result.y), 'transformed y'),
  ]
}

/** Reflects a direction angle (degrees) across a line at `axisAngle`. */
export function mirrorDirection(angle: number, axisAngle: number): number {
  return 2 * axisAngle - angle
}
