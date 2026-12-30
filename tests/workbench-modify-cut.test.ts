import { describe, expect, it } from 'bun:test'
import type { CadArcData, CadLineData, CadPolylineData } from '../src/cad/types'
import { cutCadEntity } from '../src/cad/workbenchModifyCut'

const line: CadLineData = {
  id: 'target',
  type: 'line',
  start: [0, 0],
  end: [10, 0],
  layer: 'drawing',
  color: 2,
  lineType: 'Dashed',
  properties: { tag: 'original' },
}

function vertical(x: number, y1 = -1, y2 = 1): CadLineData {
  return {
    id: `vertical-${x}-${y1}`,
    type: 'line',
    start: [x, y1],
    end: [x, y2],
  }
}

function ray(angle: number): CadLineData {
  const radians = (angle * Math.PI) / 180
  const dx = Math.cos(radians)
  const dy = Math.sin(radians)
  return {
    id: `ray-${angle}`,
    type: 'line',
    start: [dx * 4, dy * 4],
    end: [dx * 6, dy * 6],
  }
}

const wrapped: CadArcData = {
  id: 'wrapped',
  type: 'arc',
  center: [0, 0],
  radius: 5,
  startAngle: 300,
  endAngle: 60,
}

const elbow: CadPolylineData = {
  id: 'elbow',
  type: 'polyline',
  points: [
    [0, 0],
    [4, 0],
    [4, 4],
  ],
}

const square: CadPolylineData = {
  id: 'square',
  type: 'polyline',
  closed: true,
  points: [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ],
}

describe('cutCadEntity', () => {
  it('splits a line around the picked span, preserving attributes and original data', () => {
    expect(
      cutCadEntity('trim', line, [vertical(7), vertical(3)], [5, 0.1]),
    ).toEqual({
      replacements: [
        { ...line, end: [3, 0] },
        { ...line, start: [7, 0] },
      ],
    })
    expect(line.start).toEqual([0, 0])
    expect(line.end).toEqual([10, 0])
  })

  it('trims either end of a line at a single finite boundary', () => {
    const boundaries = [vertical(4), vertical(1, 1, 2)]
    expect(cutCadEntity('trim', line, boundaries, [1, 0])).toEqual({
      replacements: [{ ...line, start: [4, 0] }],
    })
    expect(cutCadEntity('trim', line, boundaries, [9, 0])).toEqual({
      replacements: [{ ...line, end: [4, 0] }],
    })
  })

  it('uses circle crossings and only the drawn portion of an arc boundary', () => {
    const circle = {
      id: 'circle',
      type: 'circle',
      center: [5, 0],
      radius: 2,
    } as const
    const boundary: CadArcData = {
      id: circle.id,
      type: 'arc',
      center: [5, 0],
      radius: 2,
      startAngle: 270,
      endAngle: 90,
    }
    expect(
      cutCadEntity('trim', line, [{ ...circle, center: [5, 0] }], [5, 0]),
    ).toEqual({
      replacements: [
        { ...line, end: [3, 0] },
        { ...line, start: [7, 0] },
      ],
    })
    expect(cutCadEntity('trim', line, [boundary], [5, 0])).toEqual({
      replacements: [{ ...line, start: [7, 0] }],
    })
  })

  it('deduplicates intersections at shared polyline vertices', () => {
    const boundary: CadPolylineData = {
      id: 'v',
      type: 'polyline',
      points: [
        [1, 1],
        [3, 0],
        [5, 1],
      ],
    }
    expect(cutCadEntity('trim', line, [boundary], [2, 0])).toEqual({
      replacements: [{ ...line, start: [3, 0] }],
    })
  })

  it('extends the indicated endpoint to the nearest finite boundary on its ray', () => {
    const boundaries = [
      vertical(20),
      vertical(12),
      vertical(11, 1, 2),
      vertical(-2),
      vertical(7),
    ]
    expect(cutCadEntity('extend', line, boundaries, [9, 0])).toEqual({
      replacements: [{ ...line, end: [12, 0] }],
    })
    expect(cutCadEntity('extend', line, boundaries, [1, 0])).toEqual({
      replacements: [{ ...line, start: [-2, 0] }],
    })
    expect(cutCadEntity('extend', line, [vertical(-2)], [9, 0])).toBeUndefined()
    expect(
      cutCadEntity(
        'extend',
        line,
        [{ id: 'circle', type: 'circle', center: [15, 0], radius: 2 }],
        [9, 0],
      ),
    ).toEqual({
      replacements: [{ ...line, end: [13, 0] }],
    })
  })

  it('trims across an open polyline corner and extends only the chosen terminal segment', () => {
    const horizontal: CadLineData = {
      id: 'horizontal',
      type: 'line',
      start: [3, 2],
      end: [5, 2],
    }
    const result = cutCadEntity(
      'trim',
      elbow,
      [vertical(2), horizontal],
      [4, 0.5],
    )
    expect(result?.replacements).toEqual([
      {
        ...elbow,
        closed: false,
        points: [
          [0, 0],
          [2, 0],
        ],
      },
      {
        ...elbow,
        closed: false,
        points: [
          [4, 2],
          [4, 4],
        ],
      },
    ])
    expect(cutCadEntity('extend', elbow, [vertical(-2)], [1, 0])).toEqual({
      replacements: [
        {
          ...elbow,
          points: [
            [-2, 0],
            [4, 0],
            [4, 4],
          ],
        },
      ],
    })
  })

  it('opens a closed polyline while retaining the unpicked path and original vertices', () => {
    const boundary = vertical(2, -1, 5)
    expect(cutCadEntity('trim', square, [boundary], [4, 2])).toEqual({
      replacements: [
        {
          ...square,
          closed: false,
          points: [
            [2, 4],
            [0, 4],
            [0, 0],
            [2, 0],
          ],
        },
      ],
    })
    expect(cutCadEntity('trim', square, [boundary], [0, 2])).toEqual({
      replacements: [
        {
          ...square,
          closed: false,
          points: [
            [2, 0],
            [4, 0],
            [4, 4],
            [2, 4],
          ],
        },
      ],
    })
  })

  it('splits a wrapped arc in CCW order and extends it from either side', () => {
    expect(cutCadEntity('trim', wrapped, [ray(330), ray(30)], [5, 0])).toEqual({
      replacements: [
        { ...wrapped, endAngle: 330 },
        { ...wrapped, startAngle: 30 },
      ],
    })
    expect(
      cutCadEntity('extend', wrapped, [ray(100), ray(90)], [2, 4]),
    ).toEqual({
      replacements: [{ ...wrapped, endAngle: 90 }],
    })
    expect(
      cutCadEntity('extend', wrapped, [ray(250), ray(270)], [2, -4]),
    ).toEqual({
      replacements: [{ ...wrapped, startAngle: 270 }],
    })
  })

  it('trims a closed circle to the unpicked arc using circular boundaries', () => {
    const circle = {
      id: 'circle',
      type: 'circle' as const,
      center: [0, 0] as [number, number],
      radius: 5,
      color: 3,
    }
    const boundary: CadArcData = {
      ...wrapped,
      center: [5, 0],
      startAngle: 90,
      endAngle: 270,
    }
    const result = cutCadEntity('trim', circle, [boundary], [5, 0])
    expect(result?.replacements).toEqual([
      { ...circle, type: 'arc', startAngle: 60, endAngle: 300 },
    ])
    expect(
      cutCadEntity('extend', circle, [vertical(0)], [5, 0]),
    ).toBeUndefined()
  })

  it('ignores self-boundaries, coincident overlaps, and existing endpoint touches', () => {
    expect(
      cutCadEntity(
        'trim',
        line,
        [line, { ...line, id: 'overlap' }, vertical(10)],
        [5, 0],
      ),
    ).toBeUndefined()
    expect(cutCadEntity('trim', square, [vertical(2)], [0, 0])).toBeUndefined()
  })
})
