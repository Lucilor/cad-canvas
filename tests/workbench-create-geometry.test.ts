import { describe, expect, it } from 'bun:test'
import { getArcSweep, getDimensionLayout } from '../src/cad/geometry'
import type { CadPoint } from '../src/cad/types'
import { validateEntity } from '../src/cad/validators'
import {
  canPlaceCadDimension,
  createCadToolEntity,
} from '../src/cad/workbenchCreateGeometry'

describe('createCadToolEntity', () => {
  it('creates a line and a center-point circle', () => {
    const points: CadPoint[] = [
      [2, 3],
      [5, 7],
    ]
    expect(createCadToolEntity('line', points)).toEqual({
      type: 'line',
      start: [2, 3],
      end: [5, 7],
    })
    expect(createCadToolEntity('circle', points)).toEqual({
      type: 'circle',
      center: [2, 3],
      radius: 5,
    })
  })

  it('creates an open polyline with owned points and a closed rectangle', () => {
    const points: CadPoint[] = [
      [5, 1],
      [-2, 4],
      [1, 0],
    ]
    const entity = createCadToolEntity('polyline', points)
    expect(entity).toEqual({ type: 'polyline', points, closed: false })
    expect(createCadToolEntity('rectangle', points.slice(0, 2))).toEqual({
      type: 'polyline',
      points: [
        [5, 1],
        [-2, 1],
        [-2, 4],
        [5, 4],
      ],
      closed: true,
    })
    points[0]![0] = 123
    expect(entity).toEqual({
      type: 'polyline',
      points: [
        [5, 1],
        [-2, 4],
        [1, 0],
      ],
      closed: false,
    })
  })

  it('encodes the shorter wrapped arc and the major arc through the middle click in either order', () => {
    const lower: CadPoint = [10, 18]
    const upper: CadPoint = [10, 22]
    const right: CadPoint = [12, 20]
    const left: CadPoint = [8, 20]
    const short = createCadToolEntity('arc', [lower, right, upper])
    expect(short).toEqual({
      type: 'arc',
      center: [10, 20],
      radius: 2,
      startAngle: 270,
      endAngle: 90,
    })
    expect(createCadToolEntity('arc', [upper, right, lower])).toEqual(short)

    const arc = validateEntity(createCadToolEntity('arc', [right, left, upper]))
    if (arc.type !== 'arc') throw new Error('Expected arc')
    expect(getArcSweep(arc.startAngle, arc.endAngle)).toBe(270)
    expect(arc.startAngle).toBe(90)
    expect(arc.endAngle).toBe(0)
    expect(createCadToolEntity('arc', [upper, left, right])).toEqual({
      type: 'arc',
      center: [10, 20],
      radius: 2,
      startAngle: 90,
      endAngle: 0,
    })
  })

  it('creates single-anchor MTEXT with defaults or explicit text and height', () => {
    expect(createCadToolEntity('text', [[1, 2]])).toEqual({
      type: 'mtext',
      position: [1, 2],
      text: 'Text',
      height: 4,
    })
    expect(
      createCadToolEntity('text', [[1, 2]], { text: 'A\nB', textHeight: 6 }),
    ).toEqual({
      type: 'mtext',
      position: [1, 2],
      text: 'A\nB',
      height: 6,
    })
  })

  it('lays out an aligned dimension on either side of the measured diagonal', () => {
    const start: CadPoint = [1, 2]
    const end: CadPoint = [4, 6]
    for (const sign of [-1, 1]) {
      const placement: CadPoint = [4 - sign * 4, 6 + sign * 3]
      const entity = validateEntity(
        createCadToolEntity('dimension', [start, end, placement]),
      )
      if (entity.type !== 'dimension' || entity.dimensionType !== 'aligned') {
        throw new Error('Expected aligned dimension')
      }
      expect(entity.dimensionLinePoint).toEqual(placement)
      const line = getDimensionLayout(entity).dimensionLine
      expect(line[0]![0]).toBeCloseTo(1 - sign * 4)
      expect(line[0]![1]).toBeCloseTo(2 + sign * 3)
      expect(line[1]![0]).toBeCloseTo(placement[0])
      expect(line[1]![1]).toBeCloseTo(placement[1])
    }
  })

  it('chooses the linear dimension axis from its placement', () => {
    const cases: [
      CadPoint,
      CadPoint,
      CadPoint,
      'horizontal' | 'vertical',
      number,
    ][] = [
      [[1, 2], [4, 6], [3, 9], 'horizontal', 3],
      [[1, 2], [4, 6], [3, 0], 'horizontal', 3],
      [[1, 2], [4, 6], [8, 4], 'vertical', 4],
      [[4, 6], [1, 2], [-3, 4], 'vertical', 4],
      [[0, 0], [20, 5], [19, 6], 'horizontal', 20],
      [[2, 3], [4, 3], [20, 4], 'horizontal', 2],
      [[2, 3], [2, 6], [4, 20], 'vertical', 3],
    ]
    for (const [start, end, placement, axis, value] of cases) {
      const entity = validateEntity(
        createCadToolEntity('dimension', [start, end, placement], {
          dimensionMode: 'linear',
        }),
      )
      if (entity.type !== 'dimension' || entity.dimensionType !== 'linear')
        throw new Error('Expected linear dimension')
      expect(entity.axis).toBe(axis)
      expect(entity.dimensionLinePoint).toEqual(placement)
      expect(getDimensionLayout(entity).measuredValue).toBeCloseTo(value)
    }
    expect(
      canPlaceCadDimension('linear', [
        [2, 3],
        [2, 3],
      ]),
    ).toBe(false)
  })

  it('uses two rays and a radial placement point to define an angular dimension', () => {
    const points: CadPoint[] = [
      [1, 2],
      [1, 5],
      [4, 2],
      [4, 6],
    ]
    const options = { dimensionMode: 'angular' } as const
    const entity = validateEntity(
      createCadToolEntity('dimension', points, options),
    )
    if (entity.type !== 'dimension' || entity.dimensionType !== 'angular')
      throw new Error('Expected angular dimension')
    expect(entity.center).toEqual([1, 2])
    expect(entity.radius).toBe(5)
    expect(getDimensionLayout(entity).text.value).toBe('90°')
    expect(
      createCadToolEntity('dimension', points.slice(0, 3), options),
    ).toBeUndefined()
    expect(
      createCadToolEntity(
        'dimension',
        [...points.slice(0, 3), [1, 2]],
        options,
      ),
    ).toBeUndefined()
    expect(
      canPlaceCadDimension('angular', [
        [1, 2],
        [1, 5],
        [1, 8],
      ]),
    ).toBe(false)
    expect(
      canPlaceCadDimension('angular', [
        [1, 2],
        [1, 5],
        [1, -3],
      ]),
    ).toBe(true)
  })

  it('encodes an arrow and three leader clicks as one open polyline', () => {
    const points: CadPoint[] = [
      [0, 0],
      [9, 0],
      [12, 3],
    ]
    const leader = createCadToolEntity('leader', points, { textHeight: 9 })
    expect(leader).toEqual({
      type: 'polyline',
      points: [
        [3, 1],
        [0, 0],
        [3, -1],
        [0, 0],
        [9, 0],
        [12, 3],
      ],
      closed: false,
    })
    expect(validateEntity(leader).type).toBe('polyline')
    expect(
      createCadToolEntity(
        'leader',
        [
          [0, 0],
          [0, 9],
          [3, 12],
        ],
        { textHeight: 1.5 },
      ),
    ).toEqual({
      type: 'polyline',
      points: [
        [-0.5, 1.5],
        [0, 0],
        [0.5, 1.5],
        [0, 0],
        [0, 9],
        [3, 12],
      ],
      closed: false,
    })
  })

  it('rejects incomplete, excess, degenerate and invalid input', () => {
    expect(createCadToolEntity('line', [[0, 0]])).toBeUndefined()
    expect(
      createCadToolEntity('line', [
        [0, 0],
        [1, 0],
        [1, 1],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('line', [
        [0, 0],
        [0, 0],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('circle', [
        [1, 1],
        [1, 1],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('circle', [
        [0, 0],
        [Infinity, 0],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('rectangle', [
        [0, 1],
        [0, 2],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('rectangle', [
        [0, 1],
        [2, 1],
      ]),
    ).toBeUndefined()
    expect(createCadToolEntity('polyline', [[1, 2]])).toBeUndefined()
    expect(
      createCadToolEntity('polyline', [
        [0, 0],
        [1, 1],
        [1, 1],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('arc', [
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('arc', [
        [0, 0],
        [1, 1],
        [0, 0],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('dimension', [
        [0, 0],
        [0, 0],
        [0, 1],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('dimension', [
        [0, 0],
        [1, 1],
        [2, 2],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('leader', [
        [0, 0],
        [1, 1],
      ]),
    ).toBeUndefined()
    expect(
      createCadToolEntity('leader', [
        [0, 0],
        [1, 1],
        [1, 1],
      ]),
    ).toBeUndefined()
    expect(createCadToolEntity('text', [[0, 0]], { text: ' ' })).toBeUndefined()
    expect(
      createCadToolEntity('text', [[0, 0]], { text: 'A\0B' }),
    ).toBeUndefined()
    expect(
      createCadToolEntity('text', [[0, 0]], { textHeight: 0 }),
    ).toBeUndefined()
  })
})
