import {
  getArcSweep,
  getDimensionLayout,
  getEntityBounds,
  getSplineBounds,
  normalizeDegrees,
} from './geometry'
import type {
  CadEntityData,
  CadEntityGrip,
  CadGripKind,
  CadPoint,
} from './types'
import {
  CadArc,
  CadCircle,
  CadDimension,
  CadEllipse,
  CadEntity,
  CadLine,
  CadMText,
  CadPolyline,
  CadSpline,
} from './entities'

const DEG_TO_RAD = Math.PI / 180
const QUADRANT_ANGLES = [0, 90, 180, 270] as const

function midpoint(left: CadPoint, right: CadPoint): CadPoint {
  return [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2]
}

function distance(left: CadPoint, right: CadPoint): number {
  return Math.hypot(left[0] - right[0], left[1] - right[1])
}

function copyPoint(point: CadPoint): CadPoint {
  return [point[0], point[1]]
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

function shortestAngularSweep(start: number, end: number): number {
  const positive = normalizeDegrees(end - start)
  if (positive === 180) return 180
  return positive > 180 ? positive - 360 : positive
}

function rotatePoint(point: CadPoint, angle: number): CadPoint {
  const radians = angle * DEG_TO_RAD
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)
  return [
    point[0] * cosine - point[1] * sine,
    point[0] * sine + point[1] * cosine,
  ]
}

function rotateAround(
  center: CadPoint,
  offset: CadPoint,
  angle: number,
): CadPoint {
  const rotated = rotatePoint(offset, angle)
  return [center[0] + rotated[0], center[1] + rotated[1]]
}

/**
 * Returns the editable grips for a standalone entity, in the order they should
 * be hit-tested. Grip points are CAD coordinates; `index` identifies which
 * point/vertex/axis a shape edit applies to.
 *
 * Group and block members are handled by the canvas: they expose a single
 * whole-unit move grip at the merged bounding-box center instead of per-member
 * grips.
 */
export function computeEntityGrips(data: CadEntityData): CadEntityGrip[] {
  switch (data.type) {
    case 'line':
      return [
        { kind: 'move', point: midpoint(data.start, data.end) },
        { kind: 'endpoint', point: [...data.start], index: 0 },
        { kind: 'endpoint', point: [...data.end], index: 1 },
      ]
    case 'circle': {
      const grips: CadEntityGrip[] = [{ kind: 'move', point: [...data.center] }]
      for (const angle of QUADRANT_ANGLES) {
        grips.push({
          kind: 'quadrant',
          point: pointAtAngle(data.center, data.radius, angle),
          index: angle,
        })
      }
      return grips
    }
    case 'arc': {
      const grips: CadEntityGrip[] = [{ kind: 'move', point: [...data.center] }]
      if (getArcSweep(data.startAngle, data.endAngle) === 360) {
        for (const angle of QUADRANT_ANGLES) {
          grips.push({
            kind: 'quadrant',
            point: pointAtAngle(data.center, data.radius, angle),
            index: angle,
          })
        }
        return grips
      }
      const start = normalizeDegrees(data.startAngle)
      const sweep = getArcSweep(data.startAngle, data.endAngle)
      grips.push(
        {
          kind: 'arc-start',
          point: pointAtAngle(data.center, data.radius, start),
        },
        {
          kind: 'arc-mid',
          point: pointAtAngle(data.center, data.radius, start + sweep / 2),
        },
        {
          kind: 'arc-end',
          point: pointAtAngle(data.center, data.radius, start + sweep),
        },
      )
      return grips
    }
    case 'ellipse': {
      const rotation = data.rotation ?? 0
      return [
        { kind: 'move', point: [...data.center] },
        {
          kind: 'axis-end',
          point: rotateAround(data.center, [data.radiusX, 0], rotation),
          index: 0,
        },
        {
          kind: 'axis-end',
          point: rotateAround(data.center, [-data.radiusX, 0], rotation),
          index: 1,
        },
        {
          kind: 'axis-end',
          point: rotateAround(data.center, [0, data.radiusY], rotation),
          index: 2,
        },
        {
          kind: 'axis-end',
          point: rotateAround(data.center, [0, -data.radiusY], rotation),
          index: 3,
        },
      ]
    }
    case 'polyline': {
      const grips: CadEntityGrip[] = []
      data.points.forEach((point, index) => {
        grips.push({ kind: 'vertex', point: [...point], index })
      })
      const count = data.points.length
      const edgeCount = data.closed ? count : count - 1
      for (let index = 0; index < edgeCount; index += 1) {
        const start = data.points[index]
        const end = data.points[(index + 1) % count]
        grips.push({ kind: 'edge', point: midpoint(start, end), index })
      }
      const { minX, minY, maxX, maxY } = getEntityBounds(data)
      const center: CadPoint = [minX / 2 + maxX / 2, minY / 2 + maxY / 2]
      if (
        grips.some(
          ({ point }) => point[0] === center[0] && point[1] === center[1],
        )
      ) {
        // Keep both grips reachable when a vertex or edge midpoint sits at the
        // center. Put the move grip just outside the shorter bounds axis.
        const halfWidth = maxX / 2 - minX / 2
        const halfHeight = maxY / 2 - minY / 2
        const axis = halfWidth >= halfHeight ? 1 : 0
        const offset = Math.max(1, halfWidth / 2, halfHeight / 2)
        const upper = (axis === 1 ? maxY : maxX) + offset
        center[axis] = Number.isFinite(upper)
          ? upper
          : (axis === 1 ? minY : minX) - offset
      }
      grips.push({ kind: 'move', point: center })
      return grips
    }
    case 'spline': {
      const grips: CadEntityGrip[] = []
      data.points.forEach((point, index) => {
        grips.push({ kind: 'node', point: [...point], index })
      })
      const bounds = getSplineBounds(data.points, data.closed ?? false)
      grips.push({
        kind: 'move',
        point: [
          (bounds.minX + bounds.maxX) / 2,
          (bounds.minY + bounds.maxY) / 2,
        ],
      })
      return grips
    }
    case 'mtext': {
      const rotation = data.rotation ?? 0
      const grips: CadEntityGrip[] = [
        { kind: 'move', point: [...data.position] },
      ]
      if (data.width !== undefined) {
        grips.push({
          kind: 'width',
          point: rotateAround(data.position, [data.width, 0], rotation),
        })
      }
      return grips
    }
    case 'dimension': {
      const text = getDimensionLayout(data).text
      // Prefer the text grip when its center coincides with a geometry grip.
      const grips: CadEntityGrip[] =
        text.value === ''
          ? []
          : [{ kind: 'dimension-text', point: text.position }]
      if (data.dimensionType === 'angular') {
        const startAngle = angleOf(data.start, data.center)
        const endAngle = angleOf(data.end, data.center)
        const sweep = shortestAngularSweep(startAngle, endAngle)
        return [
          ...grips,
          { kind: 'definition', point: [...data.center], index: 0 },
          { kind: 'definition', point: [...data.start], index: 1 },
          { kind: 'definition', point: [...data.end], index: 2 },
          {
            kind: 'radius',
            point: pointAtAngle(
              data.center,
              data.radius,
              startAngle + sweep / 2,
            ),
          },
        ]
      }
      return [
        ...grips,
        { kind: 'definition', point: [...data.start], index: 0 },
        { kind: 'definition', point: [...data.end], index: 1 },
        { kind: 'offset', point: [...data.dimensionLinePoint] },
      ]
    }
  }
}

/** Translates every geometry point of a single entity by `(dx, dy)`. */
export function translateEntityData(
  data: CadEntityData,
  dx: number,
  dy: number,
): CadEntityData {
  const shift = (point: CadPoint): CadPoint => [point[0] + dx, point[1] + dy]
  switch (data.type) {
    case 'line':
      return { ...data, start: shift(data.start), end: shift(data.end) }
    case 'polyline':
      return { ...data, points: data.points.map(shift) }
    case 'spline':
      return { ...data, points: data.points.map(shift) }
    case 'circle':
      return { ...data, center: shift(data.center) }
    case 'arc':
      return { ...data, center: shift(data.center) }
    case 'ellipse':
      return { ...data, center: shift(data.center) }
    case 'mtext':
      return { ...data, position: shift(data.position) }
    case 'dimension': {
      const text =
        data.textPosition === undefined
          ? {}
          : { textPosition: shift(data.textPosition) }
      if (data.dimensionType === 'angular') {
        return {
          ...data,
          ...text,
          center: shift(data.center),
          start: shift(data.start),
          end: shift(data.end),
        }
      }
      return {
        ...data,
        ...text,
        start: shift(data.start),
        end: shift(data.end),
        dimensionLinePoint: shift(data.dimensionLinePoint),
      }
    }
  }
}

/**
 * Returns a new data object describing `data` after dragging `grip` to
 * `target`. The result is computed from the given (original) data, so callers
 * can recompute previews from the drag snapshot instead of accumulating edits.
 */
export function editEntityGrip(
  data: CadEntityData,
  grip: CadEntityGrip,
  target: CadPoint,
): CadEntityData {
  const dx = target[0] - grip.point[0]
  const dy = target[1] - grip.point[1]
  switch (data.type) {
    case 'line': {
      if (grip.kind === 'move') return translateEntityData(data, dx, dy)
      return {
        ...data,
        start: grip.index === 0 ? [...target] : [...data.start],
        end: grip.index === 1 ? [...target] : [...data.end],
      }
    }
    case 'circle': {
      if (grip.kind === 'move') return translateEntityData(data, dx, dy)
      return { ...data, radius: distance(data.center, target) }
    }
    case 'arc': {
      if (grip.kind === 'move') return translateEntityData(data, dx, dy)
      if (grip.kind === 'quadrant' || grip.kind === 'arc-mid') {
        return { ...data, radius: distance(data.center, target) }
      }
      const radius = distance(data.center, target)
      const angle = normalizeDegrees(angleOf(target, data.center))
      if (grip.kind === 'arc-start')
        return { ...data, startAngle: angle, radius }
      if (grip.kind === 'arc-end') return { ...data, endAngle: angle, radius }
      return data
    }
    case 'ellipse': {
      if (grip.kind === 'move') return translateEntityData(data, dx, dy)
      const local = rotatePoint(
        [target[0] - data.center[0], target[1] - data.center[1]],
        -(data.rotation ?? 0),
      )
      // A target on the center only carries rotation round-off; snap it to an
      // exact zero so validation rejects the collapsed axis instead of
      // committing a numerically tiny radius.
      const axisRadius = (value: number, current: number): number =>
        Math.abs(value) <= Number.EPSILON * Math.max(1, current)
          ? 0
          : Math.abs(value)
      if (grip.index === 2 || grip.index === 3) {
        return { ...data, radiusY: axisRadius(local[1], data.radiusY) }
      }
      return { ...data, radiusX: axisRadius(local[0], data.radiusX) }
    }
    case 'polyline': {
      if (grip.kind === 'vertex') {
        const points = data.points.map(copyPoint)
        if (grip.index !== undefined) points[grip.index] = copyPoint(target)
        return { ...data, points }
      }
      if (grip.kind === 'edge') {
        const index = grip.index ?? 0
        const other = (index + 1) % data.points.length
        const points = data.points.map(copyPoint)
        points[index] = [points[index][0] + dx, points[index][1] + dy]
        points[other] = [points[other][0] + dx, points[other][1] + dy]
        return { ...data, points }
      }
      return data
    }
    case 'spline': {
      if (grip.kind === 'move') return translateEntityData(data, dx, dy)
      if (grip.kind === 'node') {
        const points = data.points.map(copyPoint)
        if (grip.index !== undefined) points[grip.index] = copyPoint(target)
        return { ...data, points }
      }
      return data
    }
    case 'mtext': {
      if (grip.kind === 'move') return translateEntityData(data, dx, dy)
      if (grip.kind === 'width') {
        const local = rotatePoint(
          [target[0] - data.position[0], target[1] - data.position[1]],
          -(data.rotation ?? 0),
        )
        return { ...data, width: Math.abs(local[0]) }
      }
      return data
    }
    case 'dimension': {
      if (grip.kind === 'dimension-text') {
        return dx === 0 && dy === 0
          ? data
          : { ...data, textPosition: [...target] }
      }
      if (data.dimensionType === 'angular') {
        if (grip.kind === 'definition') {
          if (grip.index === 0) return { ...data, center: [...target] }
          if (grip.index === 1) return { ...data, start: [...target] }
          return { ...data, end: [...target] }
        }
        if (grip.kind === 'radius') {
          return { ...data, radius: distance(data.center, target) }
        }
        return data
      }
      if (grip.kind === 'definition') {
        return grip.index === 0
          ? { ...data, start: [...target] }
          : { ...data, end: [...target] }
      }
      if (grip.kind === 'offset') {
        return { ...data, dimensionLinePoint: [...target] }
      }
      return data
    }
  }
}

/**
 * Writes `data`'s geometry back into the live entity. `data` is produced from
 * the entity's own snapshot, so only geometry fields change; style and
 * organization fields are left untouched.
 */
export function applyEntityGeometry(
  entity: CadEntity,
  data: CadEntityData,
): void {
  switch (data.type) {
    case 'line': {
      const line = entity as CadLine
      line.start = data.start
      line.end = data.end
      return
    }
    case 'circle': {
      const circle = entity as CadCircle
      circle.center = data.center
      circle.radius = data.radius
      return
    }
    case 'arc': {
      const arc = entity as CadArc
      arc.center = data.center
      arc.radius = data.radius
      arc.startAngle = data.startAngle
      arc.endAngle = data.endAngle
      return
    }
    case 'ellipse': {
      const ellipse = entity as CadEllipse
      ellipse.center = data.center
      ellipse.radiusX = data.radiusX
      ellipse.radiusY = data.radiusY
      ellipse.rotation = data.rotation ?? 0
      return
    }
    case 'polyline': {
      const polyline = entity as CadPolyline
      polyline.points = data.points
      polyline.closed = data.closed ?? false
      return
    }
    case 'spline': {
      const spline = entity as CadSpline
      spline.points = data.points
      spline.closed = data.closed ?? false
      return
    }
    case 'mtext': {
      const mtext = entity as CadMText
      mtext.position = data.position
      mtext.text = data.text
      mtext.height = data.height
      mtext.width = data.width
      mtext.rotation = data.rotation ?? 0
      mtext.align = data.align ?? 'top-left'
      mtext.anchor = data.anchor
      mtext.fontFamily = data.fontFamily
      mtext.lineHeight = data.lineHeight ?? 1.2
      return
    }
    case 'dimension': {
      const dimension = entity as CadDimension
      if (
        dimension.textPosition !== undefined ||
        data.textPosition !== undefined
      ) {
        dimension.textPosition = data.textPosition
      }
      if (dimension.textRotation !== data.textRotation) {
        dimension.textRotation = data.textRotation
      }
      dimension.start = data.start
      dimension.end = data.end
      if (data.dimensionType === 'angular') {
        dimension.center = data.center
        dimension.radius = data.radius
      } else {
        dimension.dimensionLinePoint = data.dimensionLinePoint
        if (data.dimensionType === 'linear') {
          dimension.axis = data.axis
          dimension.rotation = data.rotation ?? 0
        }
      }
      return
    }
  }
}

/** Exported only for typing consistency; see `types.ts`. */
export type { CadEntityGrip, CadGripKind }
