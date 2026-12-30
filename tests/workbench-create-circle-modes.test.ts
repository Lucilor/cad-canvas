import { describe, expect, it } from 'bun:test'
import type { CadEntityInput, CadPoint } from '../src/cad/types'
import {
  createCadCircleMode,
  type CadCircleTangentTarget,
} from '../src/cad/workbenchCreateCircleModes'

const line = (
  start: CadPoint,
  end: CadPoint,
  pick: CadPoint,
): CadCircleTangentTarget => ({ type: 'line', start, end, pick })
const circle = (
  center: CadPoint,
  radius: number,
  pick: CadPoint,
): CadCircleTangentTarget => ({ type: 'circle', center, radius, pick })

function expectCircle(
  entity: CadEntityInput | undefined,
  center: CadPoint,
  radius: number,
): void {
  expect(entity?.type).toBe('circle')
  if (entity?.type !== 'circle' || !('center' in entity)) {
    throw new Error('Expected circle input data')
  }
  expect(entity.center[0]).toBeCloseTo(center[0], 9)
  expect(entity.center[1]).toBeCloseTo(center[1], 9)
  expect(entity.radius).toBeCloseTo(radius, 9)
}

describe('createCadCircleMode', () => {
  it('distinguishes center-radius, center-diameter, and diameter endpoints', () => {
    const points: CadPoint[] = [
      [1, 2],
      [7, 10],
    ]
    expectCircle(createCadCircleMode('center-radius', points), [1, 2], 10)
    expectCircle(createCadCircleMode('center-diameter', points), [1, 2], 5)
    expectCircle(createCadCircleMode('two-point', points), [4, 6], 5)
  })

  it('finds the circumcircle through three points in either order away from the origin', () => {
    const points: CadPoint[] = [
      [1e12 + 5, 55],
      [1e12, 60],
      [1e12 - 4, 52],
    ]
    expectCircle(createCadCircleMode('three-point', points), [1e12, 55], 5)
    expectCircle(
      createCadCircleMode('three-point', points.reverse()),
      [1e12, 55],
      5,
    )
  })

  it('rejects incomplete, coincident, collinear, and non-finite point constructions', () => {
    expect(createCadCircleMode('center-diameter', [[0, 0]])).toBeUndefined()
    expect(
      createCadCircleMode('two-point', [
        [0, 0],
        [0, 0],
      ]),
    ).toBeUndefined()
    expect(
      createCadCircleMode('center-radius', [
        [0, 0],
        [Infinity, 2],
      ]),
    ).toBeUndefined()
    expect(
      createCadCircleMode('three-point', [
        [0, 0],
        [5, 5],
        [9, 9],
      ]),
    ).toBeUndefined()
    expect(
      createCadCircleMode('three-point', [
        [0, 0],
        [1, 1],
        [1, 1],
      ]),
    ).toBeUndefined()
  })

  it('chooses the two-line radius solution closest to the picks', () => {
    const targets = [
      line([-10, 0], [10, 0], [2, 0]),
      line([0, -10], [0, 10], [0, -2]),
    ]
    expectCircle(
      createCadCircleMode('tangent-radius', [], 2, targets),
      [2, -2],
      2,
    )
    expectCircle(
      createCadCircleMode('tangent-radius', [], 2, [
        line([-10, 0], [10, 0], [0, 0.1]),
        line([0, -10], [0, 10], [-0.1, 0]),
      ]),
      [-2, 2],
      2,
    )
  })

  it('supports distinct parallel lines when the required diameter equals their gap', () => {
    const targets = [
      line([-10, 0], [10, 0], [1, 0]),
      line([10, 4], [-10, 4], [3, 4]),
    ]
    expectCircle(
      createCadCircleMode('tangent-radius', [], 2, targets),
      [2, 2],
      2,
    )
    expect(
      createCadCircleMode('tangent-radius', [], 1, targets),
    ).toBeUndefined()
  })

  it('intersects offset loci for a line and a circle or two circles', () => {
    const bottom = line([-6, 0], [6, 0], [3, 0])
    const left = circle([0, 1], 2, [2, 1])
    const right = circle([6, 1], 2, [4, 1])
    expectCircle(
      createCadCircleMode('tangent-radius', [], 1, [bottom, left]),
      [3, 1],
      1,
    )
    expectCircle(
      createCadCircleMode('tangent-radius', [], 1, [left, right]),
      [3, 1],
      1,
    )
  })

  it('finds internal tangency from picks on nested circles', () => {
    const outside = circle([0, 0], 5, [5, 0])
    const inside = circle([1, 0], 2, [3, 0])
    expectCircle(
      createCadCircleMode('tangent-radius', [], 1, [outside, inside]),
      [4, 0],
      1,
    )
  })

  it('selects the incircle for three supporting lines', () => {
    const targets = [
      line([0, 0], [0, 4], [0, 1]),
      line([0, 0], [3, 0], [1, 0]),
      line([3, 0], [0, 4], [1.8, 1.6]),
    ]
    expectCircle(
      createCadCircleMode('three-tangent', [], undefined, targets),
      [1, 1],
      1,
    )
  })

  it('supports one, two, or three circle targets in three-target constructions', () => {
    const bottom = line([0, 0], [20, 0], [3, 0])
    const top = line([0, 2], [20, 2], [3, 2])
    const left = circle([0, 1], 2, [2, 1])
    const right = circle([6, 1], 2, [4, 1])
    const above = circle([3, 4], 2, [3, 2])
    expectCircle(
      createCadCircleMode('three-tangent', [], undefined, [bottom, top, left]),
      [3, 1],
      1,
    )
    expectCircle(
      createCadCircleMode('three-tangent', [], undefined, [
        left,
        bottom,
        right,
      ]),
      [3, 1],
      1,
    )
    expectCircle(
      createCadCircleMode('three-tangent', [], undefined, [left, right, above]),
      [3, 1],
      1,
    )
  })

  it('rejects invalid targets, impossible radius, and zero-radius configurations', () => {
    const a = line([0, 0], [5, 0], [1, 0])
    const b = line([0, 0], [0, 5], [0, 1])
    const c = line([0, 0], [5, 5], [1, 1])
    expect(createCadCircleMode('tangent-radius', [], 0, [a, b])).toBeUndefined()
    expect(createCadCircleMode('tangent-radius', [], 2, [a])).toBeUndefined()
    expect(
      createCadCircleMode('tangent-radius', [], 2, [
        a,
        line([1, 1], [1, 1], [1, 1]),
      ]),
    ).toBeUndefined()
    expect(
      createCadCircleMode('three-tangent', [], undefined, [a, b, c]),
    ).toBeUndefined()
  })
})
