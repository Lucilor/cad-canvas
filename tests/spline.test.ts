import { describe, expect, it } from 'bun:test'
import { Matrix, Path } from 'leafer-ui'

import { CadEntityError } from '../src/cad/errors'
import { CadEntity, CadSpline, createCadEntity } from '../src/cad/entities'
import {
  buildPathData,
  buildSplinePathData,
  getEntityBounds,
  getSplineBounds,
  getSplineSegments,
  sampleSplinePoints,
} from '../src/cad/geometry'
import { hitTestEntity } from '../src/cad/hit-test'
import { matchEntitiesInBox } from '../src/cad/selection'
import type { CadPoint, CadSplineData } from '../src/cad/types'
import { demoCadLayers, demoEntities, demoLayers } from '../src/demo-data'
import { testUuid } from './helpers'

const curve: CadPoint[] = [
  [0, 0],
  [10, 10],
  [20, 0],
]

function makeSpline(points: CadPoint[] = curve, closed = false): CadSpline {
  return new CadSpline({
    id: testUuid(`spline-${JSON.stringify(points)}-${closed}`),
    points,
    closed,
  })
}

function expectPoint(actual: CadPoint, expected: CadPoint): void {
  expect(actual[0]).toBeCloseTo(expected[0], 9)
  expect(actual[1]).toBeCloseTo(expected[1], 9)
}

function expectNumbers(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length)
  for (let index = 0; index < expected.length; index++) {
    expect(actual[index]).toBeCloseTo(expected[index], 10)
  }
}

describe('spline geometry', () => {
  it('builds smooth cubic Catmull-Rom segments through all points', () => {
    const segments = getSplineSegments(curve, false)
    expect(segments).toHaveLength(2)
    expectPoint(segments[0].start, [0, 0])
    expectPoint(segments[0].control1, [10 / 3, 10 / 3])
    expectPoint(segments[0].control2, [20 / 3, 10])
    expectPoint(segments[0].end, [10, 10])
    expectPoint(segments[1].control1, [40 / 3, 10])
    expectPoint(segments[1].control2, [50 / 3, 10 / 3])
    expectPoint(segments[1].end, [20, 0])
    // The two end tangents agree, so the curve is smooth at the inner point.
    expectPoint(
      [
        segments[0].end[0] - segments[0].control2[0],
        segments[0].end[1] - segments[0].control2[1],
      ],
      [
        segments[1].control1[0] - segments[1].start[0],
        segments[1].control1[1] - segments[1].start[1],
      ],
    )

    expect(getSplineSegments(curve, true)).toHaveLength(3)
  })

  it('serializes open and closed spline paths with cubic commands', () => {
    const open = buildSplinePathData(curve, false)
    expectNumbers(open, [
      1,
      0,
      0,
      5,
      10 / 3,
      10 / 3,
      20 / 3,
      10,
      10,
      10,
      5,
      40 / 3,
      10,
      50 / 3,
      10 / 3,
      20,
      0,
    ])

    const closed = buildSplinePathData(curve, true)
    expect(closed).toHaveLength(1 + 3 + 3 * 7)
    expect([closed[0], closed[3], closed[10], closed[17], closed[24]]).toEqual([
      1, 5, 5, 5, 11,
    ])
    expectNumbers(closed.slice(18, 24), [
      18 + 1 / 3,
      -5 / 3,
      5 / 3,
      -5 / 3,
      0,
      0,
    ])
    expect(open.includes(11)).toBe(false)

    const cadPath = buildPathData({
      id: testUuid('spline-path'),
      type: 'spline',
      points: curve,
      closed: false,
    })
    expectNumbers(cadPath, [
      1,
      0,
      0,
      5,
      10 / 3,
      -10 / 3,
      20 / 3,
      -10,
      10,
      -10,
      5,
      40 / 3,
      -10,
      50 / 3,
      -10 / 3,
      20,
      0,
    ])
  })

  it('computes exact bounds including closed-loop overshoot', () => {
    expect(getSplineBounds(curve, false)).toEqual({
      minX: 0,
      minY: 0,
      maxX: 20,
      maxY: 10,
    })
    const closed = getSplineBounds(curve, true)
    expect(closed.minX).toBeCloseTo(-0.2179471363407021, 9)
    expect(closed.maxX).toBeCloseTo(20.2179471363407, 9)
    expect(closed.minY).toBeCloseTo(-1.25, 9)
    expect(closed.maxY).toBeCloseTo(10, 9)

    const bounds = getEntityBounds({
      id: testUuid('spline-bounds'),
      type: 'spline',
      points: curve,
      closed: true,
    })
    expect(bounds.minX).toBeCloseTo(closed.minX, 9)
    expect(bounds.maxX).toBeCloseTo(closed.maxX, 9)
    expect(bounds.minY).toBeCloseTo(closed.minY, 9)
    expect(bounds.maxY).toBeCloseTo(closed.maxY, 9)
  })

  it('samples smooth curves conservatively without losing overshoot', () => {
    const open = sampleSplinePoints(curve, false, 0.01)
    expectPoint(open[0], [0, 0])
    expectPoint(open.at(-1)!, [20, 0])
    expect(open.length).toBeGreaterThan(10)
    const closed = sampleSplinePoints(curve, true, 0.01)
    expectPoint(closed.at(-1)!, [0, 0])

    const overshootPoints: CadPoint[] = [
      [-100, 0],
      [0, 0],
      [10, 0],
    ]
    const overshoot = sampleSplinePoints(overshootPoints, false, 0.01)
    expect(Math.max(...overshoot.map((point) => point[0]))).toBeGreaterThan(
      10.6,
    )
    expect(getSplineBounds(overshootPoints, false).maxX).toBeCloseTo(
      10.641500299099583,
      9,
    )
  })
})

describe('CadSpline', () => {
  it('exposes a synchronized Leafer Path and defensive point arrays', () => {
    const input: CadPoint[] = [
      [0, 0],
      [10, 10],
      [20, 0],
    ]
    const spline = new CadSpline({
      id: testUuid('spline-entity'),
      points: input,
      style: { stroke: '#55d6ff' },
    })
    expect(spline.type).toBe('spline')
    expect(spline).toBeInstanceOf(CadEntity)
    expect(spline.element).toBeInstanceOf(Path)
    expect(spline.element.path).toEqual(buildSplinePathData(input, false))
    expect(spline.closed).toBe(false)

    input[0][0] = 99
    spline.points[1][1] = 99
    expectPoint(spline.points[0], [0, 0])
    expectPoint(spline.points[1], [10, 10])

    spline.points = [
      [0, 0],
      [5, 8],
      [10, 0],
      [15, 8],
    ]
    expect(spline.element.path).toEqual(
      buildSplinePathData(spline.points, false),
    )
    const firstPath = spline.element.path as number[]
    expect(firstPath[0]).toBe(1)
    expect(firstPath).toContain(5)
    spline.closed = true
    const closedPath = spline.element.path as number[]
    expect(closedPath).not.toEqual(firstPath)
    expect(closedPath.at(-1)).toBe(11)
  })

  it('clones, serializes and instantiates independently', () => {
    const spline = makeSpline(curve, true)
    const data = spline.toObject()
    expect(data.type).toBe('spline')
    expect(data.points).toEqual(curve)
    expect(data.closed).toBe(true)

    const clone = spline.clone()
    expect(clone).toBeInstanceOf(CadSpline)
    expect(clone).not.toBe(spline)
    expect(clone.toObject()).toEqual(data)
    clone.points[0][0] = 42
    expect(spline.points[0][0]).toBe(0)

    const reset = spline.clone({ resetId: true })
    expect(reset.id).not.toBe(spline.id)

    const restored = createCadEntity(data)
    expect(restored).toBeInstanceOf(CadSpline)
    expect(restored.toObject()).toEqual(data)
  })

  it('writes transforms back into points, path and bounds', () => {
    const spline = makeSpline(curve, true)
    expect(spline.rotate(90)).toBe(spline)
    expect(spline.points).toEqual([
      [0, 0],
      [-10, 10],
      [0, 20],
    ])
    expect(spline.element.path).toEqual(
      buildSplinePathData(spline.points, true),
    )
    const rotatedBounds = spline.getBounds()
    expect(rotatedBounds.x).toBeCloseTo(-10, 9)
    expect(rotatedBounds.y).toBeCloseTo(-0.2179471363407021, 9)
    expect(rotatedBounds.width).toBeCloseTo(11.25, 9)
    expect(rotatedBounds.height).toBeCloseTo(20.435894272681402, 9)

    spline.translate(3, 4).scale(2).mirror('x')
    expect(spline.points).toEqual([
      [6, -8],
      [-14, -28],
      [6, -48],
    ])

    const transformed = makeSpline(curve, false)
    expect(
      transformed.setTransform(new Matrix().translate(10, 20)),
    ).toBeUndefined()
    expect(transformed.points).toEqual([
      [10, 20],
      [20, 30],
      [30, 20],
    ])
    transformed.transform(new Matrix().scaleOfOuter({ x: 0, y: 0 }, 2))
    expect(transformed.points).toEqual([
      [20, 40],
      [40, 60],
      [60, 40],
    ])
    expect(transformed.element.path).toEqual(
      buildSplinePathData(transformed.points, false),
    )
  })

  it('rejects degenerate spline points', () => {
    expect(
      () =>
        new CadSpline({
          id: testUuid('spline-invalid'),
          points: [[0, 0]],
        }),
    ).toThrow(CadEntityError)
  })
})

describe('spline hit testing and selection', () => {
  const open: CadSplineData = {
    id: 'spline-open',
    type: 'spline',
    points: curve,
    closed: false,
  }
  const closed: CadSplineData = {
    id: 'spline-closed',
    type: 'spline',
    points: curve,
    closed: true,
  }

  it('hits curved outline points but does not treat open curves as filled', () => {
    expect(hitTestEntity(open, [5, 6.25], 0.01)).toBe(true)
    expect(hitTestEntity(open, [5, 5], 0.05)).toBe(false)
    expect(hitTestEntity(open, [10, 5], 0, { includeFill: true })).toBe(false)
    expect(hitTestEntity(open, [0, 0], 0)).toBe(true)

    expect(hitTestEntity(closed, [10, 5], 0)).toBe(false)
    expect(hitTestEntity(closed, [10, 5], 0, { includeFill: false })).toBe(
      false,
    )
    expect(hitTestEntity(closed, [10, 5], 0, { includeFill: true })).toBe(true)
  })

  it('keeps overshooting portions hittable', () => {
    const overshoot: CadSplineData = {
      id: 'spline-overshoot',
      type: 'spline',
      points: [
        [-100, 0],
        [0, 0],
        [10, 0],
      ],
      closed: false,
    }
    expect(hitTestEntity(overshoot, [10.64, 0], 0.02)).toBe(true)
  })

  it('supports window and crossing selection without hit-testing interiors', () => {
    const bounds = getSplineBounds(curve, false)
    const window = {
      minX: bounds.minX - 1,
      minY: bounds.minY - 1,
      maxX: bounds.maxX + 1,
      maxY: bounds.maxY + 1,
    }
    expect(matchEntitiesInBox([open], window, 'window')).toEqual([open.id])

    const crossingBox = { minX: 4.5, minY: 6, maxX: 5.5, maxY: 6.5 }
    expect(matchEntitiesInBox([open], crossingBox, 'crossing')).toEqual([
      open.id,
    ])
    expect(matchEntitiesInBox([open], crossingBox, 'window')).toEqual([])

    const interiorBox = { minX: 9.9, minY: 4, maxX: 10.1, maxY: 5.5 }
    expect(matchEntitiesInBox([open], interiorBox, 'crossing')).toEqual([])
    expect(matchEntitiesInBox([closed], interiorBox, 'crossing')).toEqual([])
  })
})

describe('demo spline examples', () => {
  it('includes visible open and closed splines in the initial demo document', () => {
    const layer = demoLayers.find((item) => item.id === 'spline')
    expect(layer?.entities).toHaveLength(2)
    expect(layer?.entities.every((entity) => entity instanceof CadSpline)).toBe(
      true,
    )
    expect(layer?.entities.map((entity) => entity.id)).toEqual([
      'spline:wave',
      'spline:closed',
    ])
    expect(
      layer?.entities.map((entity) =>
        entity instanceof CadSpline ? entity.closed : null,
      ),
    ).toEqual([false, true])
    expect(
      demoCadLayers.find((item) => item.name === 'spline')?.visible,
    ).not.toBe(false)
    expect(
      demoEntities.filter((entity) => entity.type === 'spline'),
    ).toHaveLength(2)
  })
})
