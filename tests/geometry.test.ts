import { describe, expect, it } from 'vitest'

import {
  buildPathData,
  getArcSweep,
  getEntityBounds,
  getSceneBounds,
  normalizeDegrees,
} from '../src/cad/geometry'
import type {
  CadArcEntity,
  CadCircleEntity,
  CadEllipseEntity,
  CadLineEntity,
  CadPolylineEntity,
} from '../src/cad/types'

const PATH_MOVE = 1
const PATH_LINE = 2
const PATH_CUBIC = 5
const PATH_CLOSE = 11

function expectNumbers(actual: readonly number[], expected: readonly number[]) {
  expect(actual).toHaveLength(expected.length)
  expected.forEach((value, index) => {
    expect(actual[index]).toBeCloseTo(value, 8)
  })
}

describe('angle helpers', () => {
  it('normalizes degrees into [0, 360)', () => {
    expect(normalizeDegrees(0)).toBe(0)
    expect(normalizeDegrees(370)).toBe(10)
    expect(normalizeDegrees(-10)).toBe(350)
    expect(normalizeDegrees(-730)).toBe(350)
  })

  it('returns a counter-clockwise sweep in (0, 360]', () => {
    expect(getArcSweep(20, 160)).toBe(140)
    expect(getArcSweep(350, 10)).toBe(20)
    expect(getArcSweep(90, 0)).toBe(270)
    expect(getArcSweep(0, 360)).toBe(360)
    expect(getArcSweep(45, 45)).toBe(360)
  })
})

describe('buildPathData', () => {
  it('maps lines into Leafer numeric commands and mirrors Y', () => {
    const line: CadLineEntity = {
      id: 'line',
      type: 'line',
      start: [10, 20],
      end: [30, -40],
    }

    expect(buildPathData(line)).toEqual([
      PATH_MOVE,
      10,
      -20,
      PATH_LINE,
      30,
      40,
    ])
  })

  it('closes closed polylines and keeps open polylines open', () => {
    const polyline: CadPolylineEntity = {
      id: 'shape',
      type: 'polyline',
      points: [
        [0, 0],
        [10, 5],
        [20, -5],
      ],
      closed: true,
    }

    expectNumbers(buildPathData(polyline), [
      PATH_MOVE,
      0,
      0,
      PATH_LINE,
      10,
      -5,
      PATH_LINE,
      20,
      5,
      PATH_CLOSE,
    ])

    const open = buildPathData({ ...polyline, closed: false })
    expect(open).toHaveLength(9)
    expect(open).not.toContain(PATH_CLOSE)
  })

  it('approximates a quarter-circle arc with one cubic segment', () => {
    const arc: CadArcEntity = {
      id: 'quarter',
      type: 'arc',
      center: [0, 0],
      radius: 100,
      startAngle: 0,
      endAngle: 90,
    }

    const path = buildPathData(arc)
    expect(path).toHaveLength(10)
    expect(path[0]).toBe(PATH_MOVE)
    expect(path[1]).toBeCloseTo(100)
    expect(path[2]).toBeCloseTo(0)
    expect(path[3]).toBe(PATH_CUBIC)
    expectNumbers(path.slice(4), [
      100,
      -55.22847498,
      55.22847498,
      -100,
      0,
      -100,
    ])
  })

  it('splits sweeps into <= 90 degree segments and follows CCW angles', () => {
    const arc: CadArcEntity = {
      id: 'long',
      type: 'arc',
      center: [10, 20],
      radius: 50,
      startAngle: 90,
      endAngle: 0,
    }

    const path = buildPathData(arc)
    // M + 3 cubic segments (270 degrees), without a closing command.
    expect(path).toHaveLength(3 + 3 * 7)
    expect(path[0]).toBe(PATH_MOVE)
    expect(path[1]).toBeCloseTo(10)
    expect(path[2]).toBeCloseTo(-70)
    expect(path.at(-2)).toBeCloseTo(60)
    expect(path.at(-1)).toBeCloseTo(-20)
    expect(path).not.toContain(PATH_CLOSE)
  })

  it('draws circles and equal-angle arcs as closed full circles', () => {
    const circle: CadCircleEntity = {
      id: 'circle',
      type: 'circle',
      center: [5, 7],
      radius: 20,
    }
    const arc: CadArcEntity = {
      id: 'full',
      type: 'arc',
      center: [5, 7],
      radius: 20,
      startAngle: 30,
      endAngle: 390,
    }

    const circlePath = buildPathData(circle)
    expect(circlePath).toHaveLength(3 + 4 * 7 + 1)
    expect(circlePath.at(-1)).toBe(PATH_CLOSE)

    const arcPath = buildPathData(arc)
    expect(arcPath).toHaveLength(circlePath.length)
    expect(arcPath.at(-1)).toBe(PATH_CLOSE)
    expect(arcPath[0]).toBe(PATH_MOVE)
    expect(arcPath[1]).toBeCloseTo(5 + 20 * Math.cos(Math.PI / 6))
    expect(arcPath[2]).toBeCloseTo(-(7 + 20 * Math.sin(Math.PI / 6)))
    expectNumbers(arcPath.slice(-3), [
      5 + 20 * Math.cos(Math.PI / 6),
      -(7 + 20 * Math.sin(Math.PI / 6)),
      PATH_CLOSE,
    ])
  })

  it('rotates ellipses in CAD space before mirroring Y', () => {
    const ellipse: CadEllipseEntity = {
      id: 'ellipse',
      type: 'ellipse',
      center: [10, 20],
      radiusX: 100,
      radiusY: 50,
      rotation: 30,
    }

    const path = buildPathData(ellipse)
    expect(path[0]).toBe(PATH_MOVE)
    // The first point sits at local angle 0, rotated 30 degrees CCW in CAD.
    expect(path[1]).toBeCloseTo(10 + 100 * Math.cos(Math.PI / 6))
    expect(path[2]).toBeCloseTo(-(20 + 100 * Math.sin(Math.PI / 6)))
    expect(path.at(-1)).toBe(PATH_CLOSE)
  })
})

describe('entity bounds', () => {
  it('computes line and polyline bounds from endpoints', () => {
    const line: CadLineEntity = {
      id: 'line',
      type: 'line',
      start: [-10, 5],
      end: [20, -15],
    }
    expect(getEntityBounds(line)).toEqual({
      minX: -10,
      minY: -15,
      maxX: 20,
      maxY: 5,
    })

    const polyline: CadPolylineEntity = {
      id: 'poly',
      type: 'polyline',
      points: [
        [3, 4],
        [-2, 8],
        [6, -1],
      ],
    }
    expect(getEntityBounds(polyline)).toEqual({
      minX: -2,
      minY: -1,
      maxX: 6,
      maxY: 8,
    })
  })

  it('includes only cardinal extrema that lie on an arc', () => {
    const wrapArc: CadArcEntity = {
      id: 'wrap',
      type: 'arc',
      center: [0, 0],
      radius: 10,
      startAngle: 350,
      endAngle: 10,
    }
    const bounds = getEntityBounds(wrapArc)
    expect(bounds.maxX).toBeCloseTo(10)
    expect(bounds.minX).toBeCloseTo(10 * Math.cos(10 * (Math.PI / 180)))
    expect(bounds.maxY).toBeCloseTo(10 * Math.sin(10 * (Math.PI / 180)))
    expect(bounds.minY).toBeCloseTo(-10 * Math.sin(10 * (Math.PI / 180)))

    const upperArc: CadArcEntity = {
      ...wrapArc,
      startAngle: 45,
      endAngle: 135,
    }
    const upperBounds = getEntityBounds(upperArc)
    expect(upperBounds.minX).toBeCloseTo(-Math.SQRT1_2 * 10)
    expect(upperBounds.maxX).toBeCloseTo(Math.SQRT1_2 * 10)
    expect(upperBounds.minY).toBeCloseTo(Math.SQRT1_2 * 10)
    expect(upperBounds.maxY).toBeCloseTo(10)
  })

  it('uses the exact rotated-ellipse extents', () => {
    const ellipse: CadEllipseEntity = {
      id: 'ellipse',
      type: 'ellipse',
      center: [10, 20],
      radiusX: 100,
      radiusY: 50,
      rotation: 30,
    }
    const radians = Math.PI / 6
    const halfWidth = Math.hypot(
      100 * Math.cos(radians),
      50 * Math.sin(radians),
    )
    const halfHeight = Math.hypot(
      100 * Math.sin(radians),
      50 * Math.cos(radians),
    )

    const bounds = getEntityBounds(ellipse)
    expect(bounds.minX).toBeCloseTo(10 - halfWidth)
    expect(bounds.maxX).toBeCloseTo(10 + halfWidth)
    expect(bounds.minY).toBeCloseTo(20 - halfHeight)
    expect(bounds.maxY).toBeCloseTo(20 + halfHeight)
  })
})

describe('getSceneBounds', () => {
  it('unions visible entities and ignores hidden ones', () => {
    const entities: CadCircleEntity[] = [
      {
        id: 'a',
        type: 'circle',
        center: [0, 0],
        radius: 10,
      },
      {
        id: 'hidden',
        type: 'circle',
        center: [100, 100],
        radius: 50,
        visible: false,
      },
      {
        id: 'b',
        type: 'circle',
        center: [40, -20],
        radius: 5,
      },
    ]

    expect(getSceneBounds(entities)).toEqual({
      minX: -10,
      minY: -25,
      maxX: 45,
      maxY: 10,
    })
    expect(getSceneBounds([entities[1]])).toBeNull()
    expect(getSceneBounds([])).toBeNull()
  })
})
