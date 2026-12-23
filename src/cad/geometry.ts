import type { CadEntityData, CadMTextData, CadPoint } from './types'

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
  }

  return serializeRenderPath(commands)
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
  }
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
