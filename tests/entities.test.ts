import { describe, expect, it } from 'vitest'

import { testUuid } from './helpers'
import { CadEntityError } from '../src/cad/errors'
import {
  CadArc,
  CadCircle,
  CadEllipse,
  CadEntity,
  CadLine,
  CadPolyline,
  createCadEntities,
  createCadEntity,
} from '../src/cad/entities'
import type { CadMirrorAxis, CadPoint } from '../src/cad/types'

function expectPoint(actual: CadPoint, expected: CadPoint): void {
  expect(actual[0]).toBeCloseTo(expected[0], 9)
  expect(actual[1]).toBeCloseTo(expected[1], 9)
}

function captureError(run: () => unknown): unknown {
  try {
    run()
  } catch (error) {
    return error
  }
  throw new Error('Expected the function to throw')
}

function makeLine(): CadLine {
  return new CadLine({
    id: testUuid('line-1'),
    start: [2, 1],
    end: [3, 2],
    style: { stroke: '#38bdf8', strokeWidth: 2 },
  })
}

function makePolyline(): CadPolyline {
  return new CadPolyline({
    id: testUuid('polyline-1'),
    points: [
      [1, 1],
      [3, 1],
      [3, 4],
    ],
    closed: true,
    style: { stroke: '#a78bfa', fill: '#1e1b4b' },
  })
}

function makeCircle(): CadCircle {
  return new CadCircle({
    id: testUuid('circle-1'),
    center: [3, 4],
    radius: 5,
    style: { stroke: '#22d3ee' },
  })
}

function makeArc(): CadArc {
  return new CadArc({
    id: testUuid('arc-1'),
    center: [1, 0],
    radius: 10,
    startAngle: 20,
    endAngle: 160,
    style: { stroke: '#fb7185' },
  })
}

function makeEllipse(): CadEllipse {
  return new CadEllipse({
    id: testUuid('ellipse-1'),
    center: [6, 2],
    radiusX: 8,
    radiusY: 3,
    rotation: 30,
    style: { stroke: '#fbbf24' },
  })
}

describe('CadEntity classes', () => {
  it('constructs every concrete entity with independent defaults and style', () => {
    const line = new CadLine({ id: testUuid('l'), start: [0, 0], end: [1, 1] })
    const polyline = new CadPolyline({
      id: testUuid('p'),
      points: [
        [0, 0],
        [2, 0],
      ],
    })
    const circle = new CadCircle({ id: testUuid('c'), center: [1, 2], radius: 3 })
    const arc = new CadArc({
      id: testUuid('a'),
      center: [1, 2],
      radius: 3,
      startAngle: 0,
      endAngle: 90,
    })
    const ellipse = new CadEllipse({
      id: testUuid('e'),
      center: [1, 2],
      radiusX: 4,
      radiusY: 2,
    })

    const entities: CadEntity[] = [line, polyline, circle, arc, ellipse]
    expect(entities.map((entity) => entity.type)).toEqual([
      'line',
      'polyline',
      'circle',
      'arc',
      'ellipse',
    ])
    for (const entity of entities) {
      expect(entity).toBeInstanceOf(CadEntity)
      expect(entity.visible).toBe(true)
      expect(entity.style).toBeUndefined()
    }
    expect(polyline.closed).toBe(false)
    expect(ellipse.rotation).toBe(0)
    expect(ellipse.toObject()).toMatchObject({ rotation: 0 })
    expect(polyline.toObject()).toMatchObject({ closed: false })
  })

  it('clones input arrays and style so constructor props are not aliased', () => {
    const points: CadPoint[] = [
      [0, 0],
      [4, 0],
    ]
    const style = { stroke: '#ffffff' }
    const polyline = new CadPolyline({
      id: testUuid('p'),
      points,
      style,
    })

    points[0][0] = 99
    points.push([10, 10])
    style.stroke = '#000000'

    expect(polyline.points).toEqual([
      [0, 0],
      [4, 0],
    ])
    expect(polyline.style).toEqual({ stroke: '#ffffff' })
  })

  it('toObject returns detached plain data and clone returns an independent instance', () => {
    for (const entity of [
      makeLine(),
      makePolyline(),
      makeCircle(),
      makeArc(),
      makeEllipse(),
    ]) {
      const data = entity.toObject()
      const copy = entity.clone()

      expect(copy).toBeInstanceOf(entity.constructor)
      expect(copy).not.toBe(entity)
      expect(copy.toObject()).toEqual(data)

      if (data.type === 'polyline') data.points[0][0] = 500
      if (data.type === 'line') data.start[0] = 500
      if (data.style !== undefined) data.style.stroke = '#000000'

      const fresh = entity.toObject()
      if (fresh.type === 'polyline') expect(fresh.points[0][0]).not.toBe(500)
      if (fresh.type === 'line') expect(fresh.start[0]).not.toBe(500)
      if (fresh.style !== undefined) expect(fresh.style.stroke).not.toBe('#000000')

      copy.visible = false
      expect(entity.visible).toBe(true)
    }

    const line = makeLine()
    const clone = line.clone()
    clone.translate(100, 100)
    expect(line.start).toEqual([2, 1])
    expect(clone.start).toEqual([102, 101])
  })

  it('rejects invalid construction props with CadEntityError', () => {
    expect(
      () => new CadCircle({ id: testUuid('bad'), center: [0, 0], radius: 0 }),
    ).toThrow(CadEntityError)
    expect(
      () =>
        new CadPolyline({
          id: testUuid('bad'),
          points: [[0, 0]] as unknown as CadPoint[],
        }),
    ).toThrow(CadEntityError)
    expect(
      () => new CadLine({ id: testUuid('bad'), start: [NaN, 0], end: [1, 1] }),
    ).toThrow(CadEntityError)
  })
})

describe('factory', () => {
  it('creates concrete instances from data and clones existing instances', () => {
    const raw = {
      id: testUuid('raw-line'),
      type: 'line' as const,
      start: [0, 0] as CadPoint,
      end: [5, 0] as CadPoint,
      style: { stroke: '#111111' },
    }
    const rawCircle = makeCircle()
    const createdLine = createCadEntity(raw)
    const clonedCircle = createCadEntity(rawCircle)

    expect(createdLine).toBeInstanceOf(CadLine)
    expect(clonedCircle).toBeInstanceOf(CadCircle)
    expect(clonedCircle).not.toBe(rawCircle)

    raw.start[0] = 99
    raw.style.stroke = '#ff0000'
    rawCircle.translate(100, 0)

    expect((createdLine as CadLine).start).toEqual([0, 0])
    expect(createdLine.style).toEqual({ stroke: '#111111' })
    expect((clonedCircle as CadCircle).center).toEqual([3, 4])
  })

  it('creates mixed arrays as independent instances and rejects duplicate ids', () => {
    const original = makeLine()
    const entities = createCadEntities([
      original,
      { id: testUuid('raw-node'), type: 'circle', center: [1, 1], radius: 2 },
      {
        id: testUuid('raw-polyline'),
        type: 'polyline',
        points: [
          [0, 0],
          [1, 0],
        ],
      },
    ])

    expect(entities.map((entity) => entity.constructor)).toEqual([
      CadLine,
      CadCircle,
      CadPolyline,
    ])
    expect(entities[0]).not.toBe(original)
    original.translate(10, 10)
    expect(entities[0].toObject()).toMatchObject({ start: [2, 1] })

    const duplicate = captureError(() =>
      createCadEntities([original, { ...original.toObject() }]),
    )
    expect(duplicate).toBeInstanceOf(CadEntityError)
    expect((duplicate as CadEntityError).entityId).toBe(testUuid('line-1'))
    expect(() => createCadEntities(null)).toThrow(
      'Invalid CadCanvas entities: expected an array',
    )
  })
})

describe('translation, rotation, and scaling', () => {
  it('translates every geometry type in place and returns this for chaining', () => {
    const line = makeLine()
    expect(line.translate(5, -2)).toBe(line)
    expectPoint(line.start, [7, -1])
    expectPoint(line.end, [8, 0])

    const polyline = makePolyline()
    expect(polyline.translate(2, 3)).toBe(polyline)
    expect(polyline.points).toEqual([
      [3, 4],
      [5, 4],
      [5, 7],
    ])
    expect(polyline.closed).toBe(true)

    const circle = makeCircle()
    expect(circle.translate(2, -1)).toBe(circle)
    expectPoint(circle.center, [5, 3])
    expect(circle.radius).toBe(5)

    const arc = makeArc()
    expect(arc.translate(2, -1)).toBe(arc)
    expectPoint(arc.center, [3, -1])
    expect(arc.startAngle).toBe(20)
    expect(arc.endAngle).toBe(160)

    const ellipse = makeEllipse()
    expect(ellipse.translate(2, -1)).toBe(ellipse)
    expectPoint(ellipse.center, [8, 1])
    expect(ellipse.radiusX).toBe(8)
    expect(ellipse.radiusY).toBe(3)
    expect(ellipse.rotation).toBe(30)
  })

  it('rotates around the origin by default and around a supplied origin', () => {
    const line = makeLine()
    expect(line.rotate(90)).toBe(line)
    expectPoint(line.start, [-1, 2])
    expectPoint(line.end, [-2, 3])

    const aroundPoint = new CadLine({ id: testUuid('l'), start: [2, 0], end: [3, 0] })
    aroundPoint.rotate(90, [1, 0])
    expectPoint(aroundPoint.start, [1, 1])
    expectPoint(aroundPoint.end, [1, 2])

    const polyline = makePolyline()
    polyline.rotate(180, [1, 1])
    expectPoint(polyline.points[0], [1, 1])
    expectPoint(polyline.points[1], [-1, 1])
    expectPoint(polyline.points[2], [-1, -2])
    expect(polyline.closed).toBe(true)

    const circle = makeCircle()
    circle.rotate(90)
    expectPoint(circle.center, [-4, 3])
    expect(circle.radius).toBe(5)

    const arc = makeArc()
    arc.rotate(30, [0, 0])
    expectPoint(arc.center, [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)])
    expect(arc.startAngle).toBe(50)
    expect(arc.endAngle).toBe(190)
    arc.rotate(350)
    expect(arc.startAngle).toBeCloseTo(40, 9)
    expect(arc.endAngle).toBeCloseTo(180, 9)

    const ellipse = new CadEllipse({
      id: testUuid('e'),
      center: [0, 0],
      radiusX: 6,
      radiusY: 2,
      rotation: 60,
    })
    ellipse.rotate(60)
    expect(ellipse.rotation).toBe(-60)
    ellipse.rotate(30)
    expect(ellipse.rotation).toBe(-30)
    ellipse.rotate(90)
    expect(ellipse.rotation).toBe(60)
  })

  it('scales uniformly about the origin or a supplied origin and preserves shape metadata', () => {
    const line = makeLine()
    expect(line.scale(2, [1, 1])).toBe(line)
    expectPoint(line.start, [3, 1])
    expectPoint(line.end, [5, 3])

    const polyline = makePolyline()
    polyline.scale(0.5)
    expect(polyline.points.map((point) => point.map((value) => Number(value.toFixed(6))))).toEqual([
      [0.5, 0.5],
      [1.5, 0.5],
      [1.5, 2],
    ])
    expect(polyline.closed).toBe(true)

    const circle = makeCircle()
    circle.scale(2)
    expectPoint(circle.center, [6, 8])
    expect(circle.radius).toBe(10)

    const arc = makeArc()
    arc.scale(0.5, [1, 0])
    expectPoint(arc.center, [1, 0])
    expect(arc.radius).toBe(5)
    expect(arc.startAngle).toBe(20)
    expect(arc.endAngle).toBe(160)

    const ellipse = makeEllipse()
    ellipse.scale(2, [2, 1])
    expectPoint(ellipse.center, [10, 3])
    expect(ellipse.radiusX).toBe(16)
    expect(ellipse.radiusY).toBe(6)
    expect(ellipse.rotation).toBe(30)
  })

  it('caps ellipse rotation into (-90, 90] and allows normalized assignment', () => {
    const ellipse = new CadEllipse({
      id: testUuid('e'),
      center: [0, 0],
      radiusX: 5,
      radiusY: 2,
      rotation: 180,
    })
    expect(ellipse.rotation).toBe(0)
    ellipse.rotation = 120
    expect(ellipse.rotation).toBe(-60)
    ellipse.rotation = -90
    expect(ellipse.rotation).toBe(90)
    ellipse.rotation = 300
    expect(ellipse.rotation).toBe(-60)
    expect(() => {
      ellipse.rotation = Infinity
    }).toThrow(RangeError)
    expect(ellipse.rotation).toBe(-60)
  })

  it('chains transforms in call order', () => {
    const line = new CadLine({ id: testUuid('chain'), start: [1, 0], end: [2, 0] })
    expect(line.rotate(90).translate(5, 2).scale(2)).toBe(line)
    expectPoint(line.start, [10, 6])
    expectPoint(line.end, [10, 8])
  })
})

describe('mirroring', () => {
  it('mirrors lines and polylines across the CAD X and Y axes', () => {
    const line = makeLine()
    expect(line.mirror('x')).toBe(line)
    expectPoint(line.start, [2, -1])
    expectPoint(line.end, [3, -2])

    const polyline = makePolyline()
    polyline.mirror('y')
    expect(polyline.points).toEqual([
      [-1, 1],
      [-3, 1],
      [-3, 4],
    ])
    expect(polyline.closed).toBe(true)
  })

  it('mirrors circles and arcs across an arbitrary line and reverses arc winding', () => {
    const circle = makeCircle()
    circle.mirror({ point: [0, 2], angle: 0 })
    expectPoint(circle.center, [3, 0])
    expect(circle.radius).toBe(5)

    const horizontal = makeArc()
    horizontal.mirror('x')
    expectPoint(horizontal.center, [1, 0])
    expect(horizontal.startAngle).toBeCloseTo(200, 9)
    expect(horizontal.endAngle).toBeCloseTo(340, 9)
    expect(horizontal.radius).toBe(10)

    const custom = makeArc()
    const axis: CadMirrorAxis = { point: [0, 0], angle: 45 }
    custom.mirror(axis)
    expectPoint(custom.center, [0, 1])
    expect(custom.startAngle).toBeCloseTo(290, 9)
    expect(custom.endAngle).toBeCloseTo(70, 9)
    custom.mirror(axis)
    expectPoint(custom.center, [1, 0])
    expect(custom.startAngle).toBeCloseTo(20, 9)
    expect(custom.endAngle).toBeCloseTo(160, 9)

    const customOffset = new CadLine({ id: testUuid('custom'), start: [0, 0], end: [2, 0] })
    customOffset.mirror({ point: [1, 0], angle: 45 })
    expectPoint(customOffset.start, [1, -1])
    expectPoint(customOffset.end, [1, 1])
  })

  it('keeps a full-circle arc full after reflection', () => {
    const arc = new CadArc({
      id: testUuid('full'),
      center: [0, 0],
      radius: 10,
      startAngle: 0,
      endAngle: 0,
    })
    arc.mirror('y')
    expect(arc.startAngle).toBe(0)
    expect(arc.endAngle).toBe(0)
  })

  it('mirrors ellipses including their rotation and restores on a second reflection', () => {
    const ellipse = makeEllipse()
    ellipse.mirror('x')
    expectPoint(ellipse.center, [6, -2])
    expect(ellipse.radiusX).toBe(8)
    expect(ellipse.radiusY).toBe(3)
    expect(ellipse.rotation).toBe(-30)
    ellipse.mirror('x')
    expectPoint(ellipse.center, [6, 2])
    expect(ellipse.rotation).toBe(30)

    const vertical = makeEllipse()
    vertical.mirror('y')
    expectPoint(vertical.center, [-6, 2])
    expect(vertical.rotation).toBe(-30)

    const custom = makeEllipse()
    const axis: CadMirrorAxis = { point: [5, 0], angle: 90 }
    custom.mirror(axis)
    expectPoint(custom.center, [4, 2])
    expect(custom.rotation).toBe(-30)
    custom.mirror(axis)
    expectPoint(custom.center, [6, 2])
    expect(custom.rotation).toBe(30)
  })
})

describe('invalid transform arguments', () => {
  it('rejects non-finite and out-of-range arguments without mutating the entity', () => {
    const circle = makeCircle()
    const before = circle.toObject()

    for (const run of [
      () => circle.translate(NaN, 0),
      () => circle.translate(0, Infinity),
      () => circle.rotate(Infinity),
      () => circle.rotate(30, [NaN, 0]),
      () => circle.scale(0),
      () => circle.scale(-1),
      () => circle.scale(Number.NaN),
      () => circle.scale(1e7),
      () => circle.mirror({ point: [0, 0], angle: Infinity }),
      () => circle.mirror({ point: [NaN, 0], angle: 0 }),
      () => circle.mirror('z' as unknown as CadMirrorAxis),
      () => circle.translate(1e9, 0),
    ]) {
      expect(run).toThrow(RangeError)
      expect(circle.toObject()).toEqual(before)
    }
  })

  it('computes every transformed point before committing a polyline update', () => {
    const polyline = new CadPolyline({
      id: testUuid('atomic'),
      points: [
        [999_999_999, 0],
        [0, 0],
      ],
    })
    const before = polyline.toObject()
    expect(() => polyline.translate(10, 0)).toThrow(RangeError)
    expect(polyline.toObject()).toEqual(before)
  })

  it('rejects an ellipse scale that would overflow a radius and leaves all fields unchanged', () => {
    const ellipse = new CadEllipse({
      id: testUuid('too-large'),
      center: [100, 100],
      radiusX: 400_000_000,
      radiusY: 2,
      rotation: 15,
    })
    const before = ellipse.toObject()
    expect(() => ellipse.scale(3, [0, 0])).toThrow(RangeError)
    expect(ellipse.toObject()).toEqual(before)
  })

  it('validates mirror axis objects at runtime', () => {
    const line = makeLine()
    const before = line.toObject()
    expect(() => line.mirror(null as unknown as CadMirrorAxis)).toThrow(
      RangeError,
    )
    expect(() => line.mirror({ point: [0] as unknown as CadPoint, angle: 0 })).toThrow(
      RangeError,
    )
    expect(line.toObject()).toEqual(before)
  })
})
