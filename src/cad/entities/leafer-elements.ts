import type { Line } from 'leafer-ui'
import type { CadPoint } from '../types'

/** Reads Leafer's flat point storage through the CAD tuple convention. */
export function readLeaferPoints(element: Line): CadPoint[] {
  const points = element.points
  if (!Array.isArray(points)) return []
  if (points.length === 0 || typeof points[0] === 'number') {
    const flat = points as number[]
    return Array.from(
      { length: Math.floor(flat.length / 2) },
      (_, index) => [flat[index * 2], flat[index * 2 + 1]] as CadPoint,
    )
  }
  return (points as Array<{ x: number; y: number }>).map(({ x, y }) => [x, y])
}

/** Writes CAD points into Leafer's native Line storage. */
export function writeLeaferPoints(
  element: Line,
  points: readonly CadPoint[],
): void {
  element.points = points.flatMap(([x, y]) => [x, y])
}
