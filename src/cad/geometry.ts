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
const DEFAULT_DIMENSION_TEXT_HEIGHT = 4

export function normalizeDegrees(angle: number): number {
  return ((angle % 360) + 360) % 360
}

/** Returns a counter-clockwise sweep in the range (0, 360]. */
export function getArcSweep(startAngle: number, endAngle: number): number {
  const sweep = normalizeDegrees(endAngle - startAngle)
  return sweep === 0 ? 360 : sweep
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

  return serializeRenderPath(commands)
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
function serializeRenderPath(commands: readonly CadPathCommand[]): number[] {
  const data: number[] = []

  for (const command of commands) {
    switch (command.type) {
      case 'M':
        data.push(PATH_MOVE, command.x, -command.y)
        break
      case 'L':
        data.push(PATH_LINE, command.x, -command.y)
        break
      case 'C':
        data.push(
          PATH_CUBIC,
          command.x1,
          -command.y1,
          command.x2,
          -command.y2,
          command.x,
          -command.y,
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
  fontFamily: string | undefined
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
  const textHeight = entity.textStyle?.height ?? DEFAULT_DIMENSION_TEXT_HEIGHT
  const arrowType = entity.arrow?.type ?? 'closed'
  const arrowSize = entity.arrow?.size ?? textHeight
  const textOffset = entity.textOffset ?? textHeight * 0.75
  const extensionLineOffset = entity.extensionLineOffset ?? 0
  const extensionLineOvershoot =
    entity.extensionLineOvershoot ?? textHeight * 0.25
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

  const position: CadPoint = [
    textAnchor[0] + textNormal[0] * textOffset,
    textAnchor[1] + textNormal[1] * textOffset,
  ]
  const rotation = entity.textStyle?.rotation ?? textRotation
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
    fontFamily: entity.textStyle?.fontFamily,
    lineHeight: entity.textStyle?.lineHeight,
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
      fontFamily: entity.textStyle?.fontFamily,
      lineHeight: entity.textStyle?.lineHeight ?? 1.2,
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

/** Computes deterministic MTEXT layout geometry without depending on font loading. */
export function getMTextLayout(entity: CadMTextData): CadMTextLayout {
  const lineHeight = entity.height * (entity.lineHeight ?? 1.2)
  const lines = layoutMTextLines(entity)
  const naturalWidth = lines.reduce(
    (width, line) =>
      Math.max(width, Array.from(line).length * entity.height * 0.6),
    entity.height * 0.6,
  )
  const width = entity.width ?? naturalWidth
  const height = Math.max(1, lines.length) * lineHeight
  const horizontal = (entity.align ?? 'top-left').split('-')[1]
  const vertical = (entity.align ?? 'top-left').split('-')[0]
  const minX =
    entity.position[0] -
    (horizontal === 'center' ? width / 2 : horizontal === 'right' ? width : 0)
  const maxX = minX + width
  const maxY =
    entity.position[1] +
    (vertical === 'middle' ? height / 2 : vertical === 'bottom' ? height : 0)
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
