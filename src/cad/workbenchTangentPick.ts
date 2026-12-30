import { getArcSweep, normalizeDegrees } from './geometry'
import type { CadEntityData, CadPoint } from './types'
import type { CadCircleTangentTarget } from './workbenchCreateCircleModes'

const RAD = Math.PI / 180

function arcPoint(center: CadPoint, radius: number, angle: number): CadPoint {
  const radians = normalizeDegrees(angle) * RAD
  return [
    center[0] + radius * Math.cos(radians),
    center[1] + radius * Math.sin(radians),
  ]
}

/** Pick the nearest eligible outline; input order breaks distance ties. */
export function nearestTangentTarget(
  entities: Iterable<CadEntityData>,
  pick: CadPoint,
  tolerance: number,
): CadCircleTangentTarget | undefined {
  let closest: CadCircleTangentTarget | undefined
  let distance = tolerance
  const isCloser = (gap: number) =>
    Number.isFinite(gap) && (closest ? gap < distance : gap <= distance)

  function considerSegment(start: CadPoint, end: CadPoint): void {
    const dx = end[0] - start[0]
    const dy = end[1] - start[1]
    const length = Math.hypot(dx, dy)
    if (!(length > 0)) return
    const ux = dx / length
    const uy = dy / length
    const px = pick[0] - start[0]
    const py = pick[1] - start[1]
    const t = Math.max(0, Math.min(length, px * ux + py * uy))
    const gap = Math.hypot(px - t * ux, py - t * uy)
    if (!isCloser(gap)) return
    distance = gap
    // For lines the solver can also use the side of the original pick.
    closest = { type: 'line', start, end, pick }
  }

  for (const entity of entities) {
    switch (entity.type) {
      case 'line':
        considerSegment(entity.start, entity.end)
        break
      case 'polyline': {
        const count = entity.points.length
        const segments = entity.closed && count > 2 ? count : count - 1
        for (let index = 0; index < segments; index += 1) {
          considerSegment(
            entity.points[index],
            entity.points[(index + 1) % count],
          )
        }
        break
      }
      case 'circle':
      case 'arc': {
        const { center, radius } = entity
        const dx = pick[0] - center[0]
        const dy = pick[1] - center[1]
        const angle = Math.atan2(dy, dx) / RAD
        let gap = Math.abs(Math.hypot(dx, dy) - radius)
        let targetPick = arcPoint(center, radius, angle)
        if (entity.type === 'arc') {
          const { startAngle, endAngle } = entity
          const sweep = getArcSweep(startAngle, endAngle)
          if (normalizeDegrees(angle - startAngle) > sweep) {
            const start = arcPoint(center, radius, startAngle)
            const end = arcPoint(center, radius, endAngle)
            const toStart = Math.hypot(pick[0] - start[0], pick[1] - start[1])
            const toEnd = Math.hypot(pick[0] - end[0], pick[1] - end[1])
            gap = Math.min(toStart, toEnd)
            targetPick = toStart <= toEnd ? start : end
          }
        }
        if (!isCloser(gap)) continue
        distance = gap
        closest = { type: 'circle', center, radius, pick: targetPick }
        break
      }
    }
  }
  return closest
}
