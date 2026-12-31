import {
  DEFAULT_DIMENSION_TEXT_HEIGHT,
  DIMENSION_ARROW_TYPES,
  resolveCadDimensionStyle,
} from './dimensionStyles'
import type {
  CadDimensionData,
  CadDimensionArrowType,
  CadEntityData,
  CadMTextData,
  CadPoint,
} from './types'

export interface CadBounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

type CadPathCommand =
  | { type: 'M' | 'L'; x: number; y: number }
  | {
      type: 'C'
      x1: number
      y1: number
      x2: number
      y2: number
      x: number
      y: number
    }
  | { type: 'Z' }

// Leafer's numeric path commands: M=1, L=2, C=5, Z=11.
const PATH_MOVE = 1
const PATH_LINE = 2
const PATH_CUBIC = 5
const PATH_CLOSE = 11

const DEG_TO_RAD = Math.PI / 180
const CARDINAL_ANGLES = [0, 90, 180, 270] as const
const DEFAULT_TEXT_LINE_HEIGHT = 1.2

export function normalizeDegrees(angle: number): number {
  return ((angle % 360) + 360) % 360
}

/** Returns a counter-clockwise sweep in the range (0, 360]. */
export function getArcSweep(startAngle: number, endAngle: number): number {
  const sweep = normalizeDegrees(endAngle - startAngle)
  return sweep === 0 ? 360 : sweep
}

export interface CadSplineSegment {
  start: CadPoint
  control1: CadPoint
  control2: CadPoint
  end: CadPoint
}

function reflectPoint(anchor: CadPoint, point: CadPoint): CadPoint {
  return [2 * anchor[0] - point[0], 2 * anchor[1] - point[1]]
}

/**
 * Converts a uniform Catmull-Rom spline into cubic Bezier segments. The curve
 * interpolates every supplied point and has continuous tangents across joints.
 */
export function getSplineSegments(
  points: readonly CadPoint[],
  closed = false,
): CadSplineSegment[] {
  const count = points.length
  if (count < 2) return []

  const segmentCount = closed ? count : count - 1
  const segments: CadSplineSegment[] = []
  for (let index = 0; index < segmentCount; index += 1) {
    const previous = points[(index - 1 + count) % count]!
    const start = points[index]!
    const end = points[(index + 1) % count]!
    const next = points[(index + 2) % count]!
    const before = closed
      ? previous
      : index === 0
        ? reflectPoint(start, end)
        : previous
    const after = closed
      ? next
      : index + 2 >= count
        ? reflectPoint(end, start)
        : next

    segments.push({
      start: [start[0], start[1]],
      control1: [
        start[0] + (end[0] - before[0]) / 6,
        start[1] + (end[1] - before[1]) / 6,
      ],
      control2: [
        end[0] - (after[0] - start[0]) / 6,
        end[1] - (after[1] - start[1]) / 6,
      ],
      end: [end[0], end[1]],
    })
  }
  return segments
}

function appendSplinePath(
  commands: CadPathCommand[],
  points: readonly CadPoint[],
  closed: boolean,
): void {
  if (points.length === 0) return
  const segments = getSplineSegments(points, closed)
  if (segments.length === 0) {
    commands.push({ type: 'M', x: points[0][0], y: points[0][1] })
    return
  }

  commands.push({
    type: 'M',
    x: segments[0].start[0],
    y: segments[0].start[1],
  })
  for (const segment of segments) {
    commands.push({
      type: 'C',
      x1: segment.control1[0],
      y1: segment.control1[1],
      x2: segment.control2[0],
      y2: segment.control2[1],
      x: segment.end[0],
      y: segment.end[1],
    })
  }
  if (closed) commands.push({ type: 'Z' })
}

/**
 * Builds Leafer numeric path data for a spline in CAD-local coordinates. The
 * viewport applies the CAD Y flip, so unlike buildPathData this is not mirrored.
 */
export function buildSplinePathData(
  points: readonly CadPoint[],
  closed = false,
): number[] {
  const commands: CadPathCommand[] = []
  appendSplinePath(commands, points, closed)
  return serializePathData(commands, false)
}

function cubicPointAt(segment: CadSplineSegment, t: number): CadPoint {
  const u = 1 - t
  const u2 = u * u
  const t2 = t * t
  return [
    u2 * u * segment.start[0] +
      3 * u2 * t * segment.control1[0] +
      3 * u * t2 * segment.control2[0] +
      t2 * t * segment.end[0],
    u2 * u * segment.start[1] +
      3 * u2 * t * segment.control1[1] +
      3 * u * t2 * segment.control2[1] +
      t2 * t * segment.end[1],
  ]
}

function cubicExtremaParameters(
  p0: number,
  p1: number,
  p2: number,
  p3: number,
): number[] {
  const cubic = -p0 + 3 * p1 - 3 * p2 + p3
  const quadratic = 3 * p0 - 6 * p1 + 3 * p2
  const linear = -3 * p0 + 3 * p1
  const a = 3 * cubic
  const b = 2 * quadratic
  if (Math.abs(a) < 1e-12) {
    if (Math.abs(b) < 1e-12) return []
    const root = -linear / b
    return root > 0 && root < 1 ? [root] : []
  }

  const discriminant = b * b - 4 * a * linear
  if (discriminant < 0) return []
  const squareRoot = Math.sqrt(discriminant)
  const roots = [(-b - squareRoot) / (2 * a), (-b + squareRoot) / (2 * a)]
  return roots.filter((root) => root > 0 && root < 1)
}

/** Returns exact tight bounds for the cubic spline without sampling. */
export function getSplineBounds(
  points: readonly CadPoint[],
  closed = false,
): CadBounds {
  if (points.length < 2) return pointsBounds(points)
  const bounds: CadBounds = {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  }
  const include = ([x, y]: CadPoint): void => {
    bounds.minX = Math.min(bounds.minX, x)
    bounds.minY = Math.min(bounds.minY, y)
    bounds.maxX = Math.max(bounds.maxX, x)
    bounds.maxY = Math.max(bounds.maxY, y)
  }

  for (const segment of getSplineSegments(points, closed)) {
    include(segment.start)
    include(segment.end)
    for (const axis of [0, 1] as const) {
      for (const t of cubicExtremaParameters(
        segment.start[axis],
        segment.control1[axis],
        segment.control2[axis],
        segment.end[axis],
      )) {
        include(cubicPointAt(segment, t))
      }
    }
  }
  return bounds
}

function splitCubicSegment(
  segment: CadSplineSegment,
): [CadSplineSegment, CadSplineSegment] {
  const midpoint = (left: CadPoint, right: CadPoint): CadPoint => [
    (left[0] + right[0]) / 2,
    (left[1] + right[1]) / 2,
  ]
  const p01 = midpoint(segment.start, segment.control1)
  const p12 = midpoint(segment.control1, segment.control2)
  const p23 = midpoint(segment.control2, segment.end)
  const p012 = midpoint(p01, p12)
  const p123 = midpoint(p12, p23)
  const mid = midpoint(p012, p123)
  return [
    {
      start: segment.start,
      control1: p01,
      control2: p012,
      end: mid,
    },
    {
      start: mid,
      control1: p123,
      control2: p23,
      end: segment.end,
    },
  ]
}

function cubicFlatnessSquared(segment: CadSplineSegment): number {
  const dx = segment.end[0] - segment.start[0]
  const dy = segment.end[1] - segment.start[1]
  const lengthSquared = dx * dx + dy * dy
  const distanceSquared = (point: CadPoint): number => {
    const offsetX = point[0] - segment.start[0]
    const offsetY = point[1] - segment.start[1]
    if (lengthSquared < 1e-18) {
      return offsetX * offsetX + offsetY * offsetY
    }
    // Measure against the chord segment rather than its infinite line so a
    // control point that folds back past an endpoint also forces subdivision.
    const t = Math.min(
      1,
      Math.max(0, (offsetX * dx + offsetY * dy) / lengthSquared),
    )
    const remainingX = offsetX - dx * t
    const remainingY = offsetY - dy * t
    return remainingX * remainingX + remainingY * remainingY
  }
  return Math.max(
    distanceSquared(segment.control1),
    distanceSquared(segment.control2),
  )
}

const MAX_CUBIC_FLATTEN_DEPTH = 14

function appendCubicSamples(
  samples: CadPoint[],
  segment: CadSplineSegment,
  toleranceSquared: number,
  depth = 0,
): void {
  if (
    depth >= MAX_CUBIC_FLATTEN_DEPTH ||
    cubicFlatnessSquared(segment) <= toleranceSquared
  ) {
    samples.push([segment.end[0], segment.end[1]])
    return
  }
  const [left, right] = splitCubicSegment(segment)
  appendCubicSamples(samples, left, toleranceSquared, depth + 1)
  appendCubicSamples(samples, right, toleranceSquared, depth + 1)
}

/**
 * Flattens a spline into a polyline whose deviation from the exact curve is
 * bounded by `tolerance`. Used for hit-testing and crossing selection only.
 */
export function sampleSplinePoints(
  points: readonly CadPoint[],
  closed = false,
  tolerance = 0.1,
): CadPoint[] {
  const segments = getSplineSegments(points, closed)
  if (segments.length === 0) {
    return points.map(([x, y]) => [x, y] as CadPoint)
  }

  const flatness = Number.isFinite(tolerance)
    ? Math.max(tolerance, 0.0001)
    : 0.1
  const toleranceSquared = flatness * flatness
  const samples: CadPoint[] = [[segments[0].start[0], segments[0].start[1]]]
  for (const segment of segments) {
    appendCubicSamples(samples, segment, toleranceSquared)
  }
  return samples
}

export function buildPathData(entity: CadEntityData): number[] {
  const commands: CadPathCommand[] = []

  switch (entity.type) {
    case 'line':
      commands.push(
        { type: 'M', x: entity.start[0], y: entity.start[1] },
        { type: 'L', x: entity.end[0], y: entity.end[1] },
      )
      break
    case 'polyline': {
      const [first, ...rest] = entity.points
      commands.push({ type: 'M', x: first[0], y: first[1] })
      for (const point of rest) {
        commands.push({ type: 'L', x: point[0], y: point[1] })
      }
      if (entity.closed) commands.push({ type: 'Z' })
      break
    }
    case 'spline':
      appendSplinePath(commands, entity.points, entity.closed ?? false)
      break
    case 'circle':
      appendEllipseArc(
        commands,
        entity.center,
        entity.radius,
        entity.radius,
        0,
        0,
        360,
        true,
      )
      break
    case 'arc': {
      const sweep = getArcSweep(entity.startAngle, entity.endAngle)
      appendEllipseArc(
        commands,
        entity.center,
        entity.radius,
        entity.radius,
        0,
        entity.startAngle,
        sweep,
        sweep === 360,
      )
      break
    }
    case 'ellipse':
      appendEllipseArc(
        commands,
        entity.center,
        entity.radiusX,
        entity.radiusY,
        entity.rotation ?? 0,
        0,
        360,
        true,
      )
      break
    case 'mtext': {
      const { corners } = getMTextLayout(entity)
      commands.push(
        { type: 'M', x: corners[0][0], y: corners[0][1] },
        { type: 'L', x: corners[1][0], y: corners[1][1] },
        { type: 'L', x: corners[2][0], y: corners[2][1] },
        { type: 'L', x: corners[3][0], y: corners[3][1] },
        { type: 'Z' },
      )
      break
    }
    case 'dimension': {
      const layout = getDimensionLayout(entity)
      appendPointPath(commands, layout.dimensionLine)
      for (const extensionLine of layout.extensionLines) {
        appendPointPath(commands, extensionLine)
      }
      for (const arrow of layout.arrows) {
        appendPointPath(commands, arrow.points)
        if (arrow.closed) commands.push({ type: 'Z' })
      }
      appendPointPath(commands, [
        ...layout.text.corners,
        layout.text.corners[0],
      ])
      break
    }
  }

  return serializePathData(commands, true)
}

function appendPointPath(
  commands: CadPathCommand[],
  points: readonly CadPoint[],
): void {
  if (points.length === 0) return
  commands.push({ type: 'M', x: points[0][0], y: points[0][1] })
  for (const point of points.slice(1)) {
    commands.push({ type: 'L', x: point[0], y: point[1] })
  }
}

/**
 * Converts the CAD-space command list into Leafer's numeric path format.
 * The Y axis is mirrored here, at the rendering boundary, and nowhere else.
 */
function serializePathData(
  commands: readonly CadPathCommand[],
  mirrorY: boolean,
): number[] {
  const data: number[] = []
  const y = mirrorY ? (value: number) => -value : (value: number) => value

  for (const command of commands) {
    switch (command.type) {
      case 'M':
        data.push(PATH_MOVE, command.x, y(command.y))
        break
      case 'L':
        data.push(PATH_LINE, command.x, y(command.y))
        break
      case 'C':
        data.push(
          PATH_CUBIC,
          command.x1,
          y(command.y1),
          command.x2,
          y(command.y2),
          command.x,
          y(command.y),
        )
        break
      case 'Z':
        data.push(PATH_CLOSE)
        break
    }
  }

  return data
}

function appendEllipseArc(
  commands: CadPathCommand[],
  center: CadPoint,
  radiusX: number,
  radiusY: number,
  rotation: number,
  startAngle: number,
  sweep: number,
  close: boolean,
): void {
  const start = startAngle * DEG_TO_RAD
  const sweepRad = sweep * DEG_TO_RAD
  const segmentCount = Math.max(1, Math.ceil(sweep / 90))
  const segmentSweep = sweepRad / segmentCount
  // 4/3 * tan(delta / 4) is the standard cubic approximation for an arc.
  const handleScale = (4 / 3) * Math.tan(segmentSweep / 4)
  const rotationRad = rotation * DEG_TO_RAD

  const firstPoint = ellipsePoint(center, radiusX, radiusY, rotationRad, start)
  commands.push({ type: 'M', x: firstPoint[0], y: firstPoint[1] })

  for (let index = 0; index < segmentCount; index += 1) {
    const theta0 = start + index * segmentSweep
    const theta1 = theta0 + segmentSweep
    const p0 = ellipsePoint(center, radiusX, radiusY, rotationRad, theta0)
    const p3 = ellipsePoint(center, radiusX, radiusY, rotationRad, theta1)
    const d0 = ellipseDerivative(radiusX, radiusY, rotationRad, theta0)
    const d1 = ellipseDerivative(radiusX, radiusY, rotationRad, theta1)

    commands.push({
      type: 'C',
      x1: p0[0] + handleScale * d0[0],
      y1: p0[1] + handleScale * d0[1],
      x2: p3[0] - handleScale * d1[0],
      y2: p3[1] - handleScale * d1[1],
      x: p3[0],
      y: p3[1],
    })
  }

  if (close) commands.push({ type: 'Z' })
}

function ellipsePoint(
  center: CadPoint,
  radiusX: number,
  radiusY: number,
  rotation: number,
  angle: number,
): CadPoint {
  const cosAngle = Math.cos(angle)
  const sinAngle = Math.sin(angle)
  const cosRotation = Math.cos(rotation)
  const sinRotation = Math.sin(rotation)
  const localX = radiusX * cosAngle
  const localY = radiusY * sinAngle

  return [
    center[0] + localX * cosRotation - localY * sinRotation,
    center[1] + localX * sinRotation + localY * cosRotation,
  ]
}

function ellipseDerivative(
  radiusX: number,
  radiusY: number,
  rotation: number,
  angle: number,
): CadPoint {
  const cosAngle = Math.cos(angle)
  const sinAngle = Math.sin(angle)
  const cosRotation = Math.cos(rotation)
  const sinRotation = Math.sin(rotation)
  const localX = -radiusX * sinAngle
  const localY = radiusY * cosAngle

  return [
    localX * cosRotation - localY * sinRotation,
    localX * sinRotation + localY * cosRotation,
  ]
}

export function getEntityBounds(entity: CadEntityData): CadBounds {
  switch (entity.type) {
    case 'line':
      return pointsBounds([entity.start, entity.end])
    case 'polyline':
      return pointsBounds(entity.points)
    case 'spline':
      return getSplineBounds(entity.points, entity.closed ?? false)
    case 'circle': {
      const [x, y] = entity.center
      return {
        minX: x - entity.radius,
        minY: y - entity.radius,
        maxX: x + entity.radius,
        maxY: y + entity.radius,
      }
    }
    case 'arc': {
      const sweep = getArcSweep(entity.startAngle, entity.endAngle)
      const points: CadPoint[] = [
        ellipsePoint(
          entity.center,
          entity.radius,
          entity.radius,
          0,
          entity.startAngle * DEG_TO_RAD,
        ),
        ellipsePoint(
          entity.center,
          entity.radius,
          entity.radius,
          0,
          (entity.startAngle + sweep) * DEG_TO_RAD,
        ),
      ]

      for (const angle of CARDINAL_ANGLES) {
        const relative = normalizeDegrees(angle - entity.startAngle)
        if (relative <= sweep + 1e-9) {
          points.push(
            ellipsePoint(
              entity.center,
              entity.radius,
              entity.radius,
              0,
              angle * DEG_TO_RAD,
            ),
          )
        }
      }

      return pointsBounds(points)
    }
    case 'ellipse': {
      const rotation = (entity.rotation ?? 0) * DEG_TO_RAD
      const cosRotation = Math.cos(rotation)
      const sinRotation = Math.sin(rotation)
      const halfWidth = Math.hypot(
        entity.radiusX * cosRotation,
        entity.radiusY * sinRotation,
      )
      const halfHeight = Math.hypot(
        entity.radiusX * sinRotation,
        entity.radiusY * cosRotation,
      )
      return {
        minX: entity.center[0] - halfWidth,
        minY: entity.center[1] - halfHeight,
        maxX: entity.center[0] + halfWidth,
        maxY: entity.center[1] + halfHeight,
      }
    }
    case 'mtext':
      return mTextLayoutBounds(getMTextLayout(entity))
    case 'dimension': {
      const layout = getDimensionLayout(entity)
      return pointsBounds([
        ...layout.dimensionLine,
        ...layout.extensionLines.flat(),
        ...layout.arrows.flatMap((arrow) => arrow.points),
        ...layout.text.corners,
      ])
    }
  }
}

export interface CadDimensionArrowLayout {
  type: CadDimensionArrowType
  points: CadPoint[]
  closed: boolean
}

export interface CadDimensionTextLayout {
  position: CadPoint
  rotation: number
  value: string
  height: number
  boxHeight: number
  width: number
  unrotatedMinX: number
  unrotatedMaxY: number
  lineHeight: number
  corners: CadPoint[]
}

export interface CadDimensionLayout {
  dimensionLine: CadPoint[]
  extensionLines: [CadPoint, CadPoint][]
  arrows: CadDimensionArrowLayout[]
  text: CadDimensionTextLayout
  measuredValue: number
  unit: 'length' | 'angle'
}

interface LinearLayoutFrame {
  direction: CadPoint
  normal: CadPoint
  start: CadPoint
  end: CadPoint
  extensionLines: [CadPoint, CadPoint][]
}

/** Resolves all visible dimension geometry in CAD coordinates. */
export function getDimensionLayout(
  entity: CadDimensionData,
): CadDimensionLayout {
  const variables =
    entity.dimOverride?.dimscale === undefined
      ? entity.dimOverride
      : resolveCadDimensionStyle(entity).dimOverride
  const textHeight = variables?.dimtxt ?? DEFAULT_DIMENSION_TEXT_HEIGHT
  const arrowType = DIMENSION_ARROW_TYPES[variables?.dimblk ?? '']
  const arrowSize = variables?.dimasz ?? textHeight
  const textOffset = variables?.dimgap ?? textHeight * 0.75
  const extensionLineOffset = variables?.dimexo ?? 0
  const extensionLineOvershoot = variables?.dimexe ?? textHeight * 0.25
  let dimensionLine: CadPoint[]
  let extensionLines: [CadPoint, CadPoint][]
  let arrows: CadDimensionArrowLayout[]
  let textAnchor: CadPoint
  let textNormal: CadPoint
  let textRotation: number
  let measuredValue: number
  let unit: 'length' | 'angle'

  if (entity.dimensionType === 'angular') {
    const startAngle = angleOf(entity.start, entity.center)
    const endAngle = angleOf(entity.end, entity.center)
    const sweep = shortestAngularSweep(startAngle, endAngle)
    const pointCount = Math.max(8, Math.ceil((Math.abs(sweep) * 2) / 5))
    dimensionLine = Array.from({ length: pointCount + 1 }, (_, index) =>
      pointAtAngle(
        entity.center,
        entity.radius,
        startAngle + (sweep * index) / pointCount,
      ),
    )
    const arcStart = dimensionLine[0]
    const arcEnd = dimensionLine[dimensionLine.length - 1]
    extensionLines = [
      buildExtensionLine(
        entity.start,
        arcStart,
        extensionLineOffset,
        extensionLineOvershoot,
      ),
      buildExtensionLine(
        entity.end,
        arcEnd,
        extensionLineOffset,
        extensionLineOvershoot,
      ),
    ]
    const sign = Math.sign(sweep) || 1
    arrows = [
      createArrow(
        arrowType,
        arcStart,
        tangentAtAngle(startAngle, sign),
        arrowSize,
      ),
      createArrow(
        arrowType,
        arcEnd,
        tangentAtAngle(startAngle + sweep, -sign),
        arrowSize,
      ),
    ]
    const middleAngle = startAngle + sweep / 2
    textAnchor = pointAtAngle(entity.center, entity.radius, middleAngle)
    textNormal = unitVectorAtAngle(middleAngle)
    textRotation = readableRotation(middleAngle + 90)
    measuredValue = Math.abs(sweep)
    unit = 'angle'
  } else {
    const frame =
      entity.dimensionType === 'linear'
        ? getLinearLayoutFrame(
            entity.start,
            entity.end,
            entity.dimensionLinePoint,
            ((entity.rotation ?? 0) + (entity.axis === 'vertical' ? 90 : 0)) *
              DEG_TO_RAD,
            extensionLineOffset,
            extensionLineOvershoot,
          )
        : getAlignedLayoutFrame(
            entity.start,
            entity.end,
            entity.dimensionLinePoint,
            extensionLineOffset,
            extensionLineOvershoot,
          )
    dimensionLine = [frame.start, frame.end]
    extensionLines = frame.extensionLines
    arrows = [
      createArrow(arrowType, frame.start, frame.direction, arrowSize),
      createArrow(
        arrowType,
        frame.end,
        [-frame.direction[0], -frame.direction[1]],
        arrowSize,
      ),
    ]
    textAnchor = midpoint(frame.start, frame.end)
    textNormal = frame.normal
    textRotation = readableRotation(angleInDegrees(frame.direction))
    measuredValue = distance(frame.start, frame.end)
    unit = 'length'
  }

  const position: CadPoint = entity.textPosition
    ? [...entity.textPosition]
    : [
        textAnchor[0] + textNormal[0] * textOffset,
        textAnchor[1] + textNormal[1] * textOffset,
      ]
  const rotation = entity.textRotation ?? textRotation
  const value =
    entity.textOverride ??
    (unit === 'angle'
      ? `${formatDimensionValue(measuredValue)}°`
      : formatDimensionValue(measuredValue))
  const textData: CadMTextData = {
    id: entity.id,
    type: 'mtext',
    position,
    text: value || ' ',
    height: textHeight,
    rotation,
    align: 'middle-center',
  }
  const textLayout = getMTextLayout(textData)
  return {
    dimensionLine,
    extensionLines,
    arrows,
    text: {
      position,
      rotation,
      value,
      height: textHeight,
      boxHeight: textLayout.height,
      width: textLayout.width,
      unrotatedMinX: textLayout.unrotatedMinX,
      unrotatedMaxY: textLayout.unrotatedMaxY,
      lineHeight: DEFAULT_TEXT_LINE_HEIGHT,
      corners: textLayout.corners,
    },
    measuredValue,
    unit,
  }
}

function getLinearLayoutFrame(
  start: CadPoint,
  end: CadPoint,
  dimensionLinePoint: CadPoint,
  angle: number,
  extensionLineOffset: number,
  extensionLineOvershoot: number,
): LinearLayoutFrame {
  const direction: CadPoint = [Math.cos(angle), Math.sin(angle)]
  return buildLineFrame(
    start,
    end,
    dimensionLinePoint,
    direction,
    extensionLineOffset,
    extensionLineOvershoot,
  )
}

function getAlignedLayoutFrame(
  start: CadPoint,
  end: CadPoint,
  dimensionLinePoint: CadPoint,
  extensionLineOffset: number,
  extensionLineOvershoot: number,
): LinearLayoutFrame {
  const length = distance(start, end)
  const direction: CadPoint =
    length === 0
      ? [1, 0]
      : [(end[0] - start[0]) / length, (end[1] - start[1]) / length]
  return buildLineFrame(
    start,
    end,
    dimensionLinePoint,
    direction,
    extensionLineOffset,
    extensionLineOvershoot,
  )
}

function buildLineFrame(
  start: CadPoint,
  end: CadPoint,
  dimensionLinePoint: CadPoint,
  direction: CadPoint,
  extensionLineOffset: number,
  extensionLineOvershoot: number,
): LinearLayoutFrame {
  const normal: CadPoint = [-direction[1], direction[0]]
  const lineCoordinate = dot(dimensionLinePoint, normal)
  const project = (point: CadPoint): CadPoint => {
    const delta = lineCoordinate - dot(point, normal)
    return [point[0] + normal[0] * delta, point[1] + normal[1] * delta]
  }
  const dimensionStart = project(start)
  const dimensionEnd = project(end)
  const projectionOrder = dot(
    [dimensionEnd[0] - dimensionStart[0], dimensionEnd[1] - dimensionStart[1]],
    direction,
  )
  const normalizedDirection: CadPoint =
    projectionOrder < 0 ? [-direction[0], -direction[1]] : direction
  return {
    direction: normalizedDirection,
    normal,
    start: dimensionStart,
    end: dimensionEnd,
    extensionLines: [
      buildExtensionLine(
        start,
        dimensionStart,
        extensionLineOffset,
        extensionLineOvershoot,
      ),
      buildExtensionLine(
        end,
        dimensionEnd,
        extensionLineOffset,
        extensionLineOvershoot,
      ),
    ],
  }
}

function buildExtensionLine(
  definition: CadPoint,
  dimensionPoint: CadPoint,
  offset: number,
  overshoot: number,
): [CadPoint, CadPoint] {
  const length = distance(definition, dimensionPoint)
  if (length === 0) return [[...definition], [...dimensionPoint]]
  const direction: CadPoint = [
    (dimensionPoint[0] - definition[0]) / length,
    (dimensionPoint[1] - definition[1]) / length,
  ]
  const start: CadPoint = [
    definition[0] + direction[0] * Math.min(offset, length),
    definition[1] + direction[1] * Math.min(offset, length),
  ]
  const end: CadPoint = [
    dimensionPoint[0] + direction[0] * overshoot,
    dimensionPoint[1] + direction[1] * overshoot,
  ]
  return [start, end]
}

function createArrow(
  type: CadDimensionArrowType,
  tip: CadPoint,
  directionToTip: CadPoint,
  size: number,
): CadDimensionArrowLayout {
  const perpendicular: CadPoint = [-directionToTip[1], directionToTip[0]]
  const base: CadPoint = [
    tip[0] - directionToTip[0] * size,
    tip[1] - directionToTip[1] * size,
  ]
  if (type === 'tick') {
    const tick = size * 0.6
    return {
      type,
      points: [
        [
          tip[0] - (perpendicular[0] * tick) / 2,
          tip[1] - (perpendicular[1] * tick) / 2,
        ],
        [
          tip[0] + (perpendicular[0] * tick) / 2,
          tip[1] + (perpendicular[1] * tick) / 2,
        ],
      ],
      closed: false,
    }
  }
  const width = size * 0.3
  const sideA: CadPoint = [
    base[0] + perpendicular[0] * width,
    base[1] + perpendicular[1] * width,
  ]
  const sideB: CadPoint = [
    base[0] - perpendicular[0] * width,
    base[1] - perpendicular[1] * width,
  ]
  return {
    type,
    points:
      type === 'closed'
        ? [sideA, [...tip], sideB, [...sideA]]
        : [sideA, [...tip], sideB],
    closed: type === 'closed',
  }
}

function dot(left: CadPoint, right: CadPoint): number {
  return left[0] * right[0] + left[1] * right[1]
}

function distance(left: CadPoint, right: CadPoint): number {
  return Math.hypot(left[0] - right[0], left[1] - right[1])
}

function midpoint(left: CadPoint, right: CadPoint): CadPoint {
  return [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2]
}

function angleOf(point: CadPoint, center: CadPoint): number {
  return (
    (Math.atan2(point[1] - center[1], point[0] - center[0]) * 180) / Math.PI
  )
}

function pointAtAngle(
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

function unitVectorAtAngle(angle: number): CadPoint {
  const radians = angle * DEG_TO_RAD
  return [Math.cos(radians), Math.sin(radians)]
}

function tangentAtAngle(angle: number, sign: number): CadPoint {
  const vector = unitVectorAtAngle(angle + 90 * sign)
  return vector
}

function shortestAngularSweep(start: number, end: number): number {
  const positive = normalizeDegrees(end - start)
  if (positive === 180) return 180
  return positive > 180 ? positive - 360 : positive
}

function angleInDegrees(direction: CadPoint): number {
  return (Math.atan2(direction[1], direction[0]) * 180) / Math.PI
}

function readableRotation(angle: number): number {
  const normalized = normalizeDegrees(angle)
  return normalized > 90 && normalized < 270 ? normalized - 180 : normalized
}

function formatDimensionValue(value: number): string {
  return value.toFixed(3).replace(/\.?0+$/, '')
}

export interface CadMTextLayout {
  width: number
  height: number
  lineCount: number
  unrotatedMinX: number
  unrotatedMinY: number
  unrotatedMaxX: number
  unrotatedMaxY: number
  corners: CadPoint[]
}

/** Returns normalized attachment coordinates, with Y increasing down the box. */
export function getMTextAnchor(
  entity: Pick<CadMTextData, 'anchor' | 'align'>,
): CadPoint {
  if (entity.anchor !== undefined) return [...entity.anchor]
  const [vertical, horizontal] = (entity.align ?? 'top-left').split('-')
  return [
    horizontal === 'center' ? 0.5 : horizontal === 'right' ? 1 : 0,
    vertical === 'middle' ? 0.5 : vertical === 'bottom' ? 1 : 0,
  ]
}

/** Computes deterministic MTEXT layout geometry without depending on font loading. */
export function getMTextLayout(entity: CadMTextData): CadMTextLayout {
  const lineHeight =
    entity.height * (entity.lineHeight ?? DEFAULT_TEXT_LINE_HEIGHT)
  const lines = layoutMTextLines(entity)
  const naturalWidth = lines.reduce(
    (width, line) =>
      Math.max(width, Array.from(line).length * entity.height * 0.6),
    entity.height * 0.6,
  )
  const width = entity.width ?? naturalWidth
  const height = Math.max(1, lines.length) * lineHeight
  const [anchorX, anchorY] = getMTextAnchor(entity)
  const minX = entity.position[0] - anchorX * width
  const maxX = minX + width
  const maxY = entity.position[1] + anchorY * height
  const minY = maxY - height
  const baseCorners: CadPoint[] = [
    [minX, minY],
    [maxX, minY],
    [maxX, maxY],
    [minX, maxY],
  ]
  const radians = ((entity.rotation ?? 0) * Math.PI) / 180
  const cos = Math.cos(radians)
  const sin = Math.sin(radians)
  const corners = baseCorners.map<CadPoint>(([x, y]) => {
    const dx = x - entity.position[0]
    const dy = y - entity.position[1]
    return [
      entity.position[0] + dx * cos - dy * sin,
      entity.position[1] + dx * sin + dy * cos,
    ]
  })
  return {
    width,
    height,
    lineCount: lines.length,
    unrotatedMinX: minX,
    unrotatedMinY: minY,
    unrotatedMaxX: maxX,
    unrotatedMaxY: maxY,
    corners,
  }
}

function layoutMTextLines(entity: CadMTextData): string[] {
  const paragraphs = entity.text.split(/\r\n?|\n/)
  if (entity.width === undefined) return paragraphs
  const capacity = Math.max(1, Math.floor(entity.width / (entity.height * 0.6)))
  const lines: string[] = []
  for (const paragraph of paragraphs) {
    if (paragraph.length === 0) {
      lines.push('')
      continue
    }
    const tokens = paragraph.match(/\S+\s*|\s+/g) ?? [paragraph]
    let line = ''
    for (const token of tokens) {
      const next = line + token
      if (Array.from(next).length <= capacity) {
        line = next
        continue
      }
      if (line.trim() !== '') {
        lines.push(line.trimEnd())
      }
      const characters = Array.from(token)
      while (characters.length > capacity) {
        lines.push(characters.splice(0, capacity).join(''))
      }
      line = characters.join('')
    }
    lines.push(line)
  }
  return lines.length === 0 ? [''] : lines
}

function mTextLayoutBounds(layout: CadMTextLayout): CadBounds {
  return pointsBounds(layout.corners)
}

export function getSceneBounds(
  entities: readonly CadEntityData[],
): CadBounds | null {
  let result: CadBounds | null = null

  for (const entity of entities) {
    if (entity.visible === false) continue
    const bounds = getEntityBounds(entity)
    if (result === null) {
      result = bounds
    } else {
      result.minX = Math.min(result.minX, bounds.minX)
      result.minY = Math.min(result.minY, bounds.minY)
      result.maxX = Math.max(result.maxX, bounds.maxX)
      result.maxY = Math.max(result.maxY, bounds.maxY)
    }
  }

  return result
}

function pointsBounds(points: readonly CadPoint[]): CadBounds {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const point of points) {
    minX = Math.min(minX, point[0])
    minY = Math.min(minY, point[1])
    maxX = Math.max(maxX, point[0])
    maxY = Math.max(maxY, point[1])
  }

  return { minX, minY, maxX, maxY }
}
