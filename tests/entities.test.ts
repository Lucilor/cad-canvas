import { describe, expect, it } from 'bun:test'
import { Ellipse, Line, Matrix, type IMatrixData } from 'leafer-ui'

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
import { applyTransform } from '../src/cad/transforms'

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

function sampleEllipseBoundary(ellipse: CadEllipse): CadPoint[] {
  const [cx, cy] = ellipse.center
  const theta = (ellipse.rotation * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  return [0, 35, 80, 130, 200, 280].map((angle) => {
    const radians = (angle * Math.PI) / 180
    const lx = ellipse.radiusX * Math.cos(radians)
    const ly = ellipse.radiusY * Math.sin(radians)
    return [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos]
  })
}

function expectPointOnEllipse(ellipse: CadEllipse, point: CadPoint): void {
  const theta = (ellipse.rotation * Math.PI) / 180
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  const dx = point[0] - ellipse.center[0]
  const dy = point[1] - ellipse.center[1]
  const lx = dx * cos + dy * sin
  const ly = -dx * sin + dy * cos
  expect((lx / ellipse.radiusX) ** 2 + (ly / ellipse.radiusY) ** 2).toBeCloseTo(
    1,
    8,
  )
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
    const circle = new CadCircle({
      id: testUuid('c'),
      center: [1, 2],
      radius: 3,
    })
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
      if (fresh.style !== undefined)
        expect(fresh.style.stroke).not.toBe('#000000')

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

describe('Leafer element composition', () => {
  it('keeps every CAD entity a CadEntity and exposes its corresponding Leafer element', () => {
    const line = makeLine()
    const polyline = makePolyline()
    const circle = makeCircle()
    const arc = makeArc()
    const ellipse = makeEllipse()

    for (const entity of [line, polyline, circle, arc, ellipse]) {
      expect(entity).toBeInstanceOf(CadEntity)
    }
    expect(line.element).toBeInstanceOf(Line)
    expect(polyline.element).toBeInstanceOf(Line)
    expect(circle.element).toBeInstanceOf(Ellipse)
    expect(arc.element).toBeInstanceOf(Ellipse)
    expect(ellipse.element).toBeInstanceOf(Ellipse)

    expect(line.element.points).toEqual([2, 1, 3, 2])
    expect(polyline.element.points).toEqual([1, 1, 3, 1, 3, 4])
    expect(polyline.element.closed).toBe(true)
    expect([
      circle.element.x,
      circle.element.y,
      circle.element.width,
      circle.element.height,
    ]).toEqual([-2, -1, 10, 10])
    expect([arc.element.startAngle, arc.element.endAngle]).toEqual([20, 160])
    expect([
      ellipse.element.x,
      ellipse.element.y,
      ellipse.element.width,
      ellipse.element.height,
      ellipse.element.rotation,
      ellipse.element.origin,
    ]).toEqual([-2, -1, 16, 6, 30, 'center'])
  })

  it('renders arcs as open curves and equal angles as a full circle', () => {
    const readPath = (element: Ellipse): number[] => {
      element.updateLayout()
      const target = element as unknown as {
        __updatePath(): void
        __: { path: number[] }
      }
      target.__updatePath()
      return target.__.path
    }

    const arc = makeArc()
    expect(arc.element.closed).toBe(false)
    const path = readPath(arc.element)
    // Leafer's ellipse command (26) starts the curve without a moveTo(center)
    // or close command (11), so no radii or chord are drawn.
    expect(path[0]).toBe(26)
    expect(path.at(-1)).toBe(0)
    expect(path).not.toContain(11)
    arc.rotate(30)
    expect(arc.element.closed).toBe(false)
    expect(arc.clone().element.closed).toBe(false)

    const full = new CadArc({
      id: testUuid('arc-full'),
      center: [0, 0],
      radius: 10,
      startAngle: 20,
      endAngle: 20,
    })
    expect(full.startAngle).toBe(20)
    expect(full.endAngle).toBe(20)
    const fullPath = readPath(full.element)
    expect(fullPath[0]).toBe(26)
    expect(fullPath).toContain(380)
    expect(fullPath.at(-1)).toBe(11)
  })

  it('keeps element geometry synchronized through edits, transforms, and clones', () => {
    const line = makeLine()
    const ellipse = makeEllipse()
    const lineElement = line.element
    const ellipseElement = ellipse.element

    line.start = [5, 6]
    line.translate(10, -2)
    ellipse.rotation = 100
    ellipse.scale(2, [6, 2])

    expect(line.element).toBe(lineElement)
    expect(line.element.points).toEqual([15, 4, 13, 0])
    expect(ellipse.element).toBe(ellipseElement)
    expect([
      ellipse.center[0],
      ellipse.center[1],
      ellipse.radiusX,
      ellipse.radiusY,
      ellipse.rotation,
    ]).toEqual([6, 2, 16, 6, -80])
    expect(ellipse.element.rotation).toBe(-80)
    expect(ellipse.clone().element).not.toBe(ellipse.element)
  })
})

describe('Leafer-compatible transform and bounds methods', () => {
  it('forwards transform and bounds queries to the underlying element', () => {
    const line = makeLine()
    const ellipse = makeEllipse()
    const entities = [line, makePolyline(), makeCircle(), makeArc(), ellipse]

    for (const entity of entities) {
      for (const relative of ['local', 'world', 'inner'] as const) {
        expect(entity.getTransform(relative)).toEqual(
          entity.element.getTransform(relative),
        )
      }
      for (const type of ['box', 'stroke'] as const) {
        expect(entity.getBounds(type)).toEqual(entity.element.getBounds(type))
        expect(entity.getBounds(type, 'local')).toEqual(
          entity.element.getBounds(type, 'local'),
        )
        expect(entity.getLayoutBounds(type)).toEqual(
          entity.element.getLayoutBounds(type),
        )
        expect(entity.getLayoutBounds(type, 'local', true)).toEqual(
          entity.element.getLayoutBounds(type, 'local', true),
        )
        expect(entity.getLayoutPoints(type)).toEqual(
          entity.element.getLayoutPoints(type),
        )
      }
    }

    expect(ellipse.getTransform(line)).toEqual(
      ellipse.element.getTransform(line.element),
    )
    expect(ellipse.getBounds('box', line)).toEqual(
      ellipse.element.getBounds('box', line.element),
    )
    expect(ellipse.getLayoutPoints('box', line)).toEqual(
      ellipse.element.getLayoutPoints('box', line.element),
    )
  })

  it('writes setTransform and transform matrices back into line and polyline geometry', () => {
    const line = makeLine()

    expect(line.setTransform(new Matrix().translate(10, 20))).toBeUndefined()
    const translated = line.getTransform('local')
    expect(translated.e).toBe(0)
    expect(translated.f).toBe(0)
    expect(line.start).toEqual([12, 21])
    expect(line.end).toEqual([13, 22])
    expect(line.element.points).toEqual([12, 21, 13, 22])
    expect(line.getBounds()).toEqual({ x: 12, y: 21, width: 1, height: 1 })
    expect(line.getBounds('box', 'inner')).toEqual({
      x: 12,
      y: 21,
      width: 1,
      height: 1,
    })
    expect(line.toObject()).toMatchObject({
      start: [12, 21],
      end: [13, 22],
    })
    expect(line.clone().toObject()).toEqual(line.toObject())

    expect(
      line.transform(new Matrix().scaleOfOuter({ x: 0, y: 0 }, 2)),
    ).toBeUndefined()
    expect(line.start).toEqual([24, 42])
    expect(line.end).toEqual([26, 44])
    expect(line.getBounds()).toEqual({ x: 24, y: 42, width: 2, height: 2 })

    const beforeUndefined = line.toObject()
    line.setTransform()
    line.transform(undefined, true, undefined, 'box')
    expect(line.toObject()).toEqual(beforeUndefined)

    const polyline = makePolyline()
    polyline.setTransform(new Matrix().rotateOfOuter({ x: 1, y: 1 }, 90))
    expect(polyline.points).toEqual([
      [1, 1],
      [1, 3],
      [-2, 3],
    ])
    polyline.transform(new Matrix().translate(5, -1))
    expect(polyline.points).toEqual([
      [6, 0],
      [6, 2],
      [3, 2],
    ])
    expect(polyline.closed).toBe(true)
    expect(polyline.element.points).toEqual([6, 0, 6, 2, 3, 2])
    expect(polyline.element.closed).toBe(true)
  })

  it('writes similarity matrices into circle and arc geometry', () => {
    const circle = makeCircle()
    expect(circle.setTransform(new Matrix().translate(10, -2))).toBeUndefined()
    expectPoint(circle.center, [13, 2])
    expect(circle.radius).toBe(5)

    circle.transform(new Matrix().scaleOfOuter({ x: 0, y: 0 }, 2))
    expectPoint(circle.center, [26, 4])
    expect(circle.radius).toBeCloseTo(10, 9)
    circle.transform(new Matrix().rotateOfOuter({ x: 0, y: 0 }, 90))
    expectPoint(circle.center, [-4, 26])
    expect(circle.radius).toBeCloseTo(10, 9)
    circle.transform(new Matrix().scale(1, -1))
    expectPoint(circle.center, [-4, -26])
    expect(circle.element.width).toBeCloseTo(circle.radius * 2, 9)
    expect(circle.element.height).toBeCloseTo(circle.radius * 2, 9)

    const arc = makeArc()
    arc.setTransform(new Matrix().translate(10, 20))
    expectPoint(arc.center, [11, 20])
    expect(arc.radius).toBe(10)
    arc.transform(new Matrix().scaleOfOuter({ x: 0, y: 0 }, 2))
    expectPoint(arc.center, [22, 40])
    expect(arc.radius).toBeCloseTo(20, 9)
    expect(arc.startAngle).toBe(20)
    expect(arc.endAngle).toBe(160)

    const rotate = new Matrix().rotateOfOuter({ x: 0, y: 0 }, 30)
    const rotatedCenter = applyTransform(rotate, [22, 40])
    arc.transform(rotate)
    expectPoint(arc.center, rotatedCenter)
    expect(arc.startAngle).toBeCloseTo(50, 9)
    expect(arc.endAngle).toBeCloseTo(190, 9)

    arc.transform(new Matrix().scale(1, -1))
    expectPoint(arc.center, [rotatedCenter[0], -rotatedCenter[1]])
    expect(arc.startAngle).toBeCloseTo(170, 9)
    expect(arc.endAngle).toBeCloseTo(310, 9)
    expect(arc.radius).toBeCloseTo(20, 9)
    expect(arc.element.startAngle).toBe(arc.startAngle)
    expect(arc.element.endAngle).toBe(arc.endAngle)
    expect(arc.toObject()).toMatchObject({
      startAngle: arc.startAngle,
      endAngle: arc.endAngle,
    })
  })

  it('writes affine matrices into ellipse geometry and recomputes its axes', () => {
    const ellipse = makeEllipse()
    expect(ellipse.setTransform(new Matrix().translate(10, 20))).toBeUndefined()
    expectPoint(ellipse.center, [16, 22])
    expect(ellipse.radiusX).toBe(8)
    expect(ellipse.radiusY).toBe(3)
    expect(ellipse.rotation).toBe(30)
    expect(ellipse.element.x).toBe(8)
    expect(ellipse.element.y).toBe(19)

    ellipse.transform(new Matrix().rotateOfOuter({ x: 16, y: 22 }, 60))
    expectPoint(ellipse.center, [16, 22])
    expect(ellipse.radiusX).toBe(8)
    expect(ellipse.radiusY).toBe(3)
    expect(ellipse.rotation).toBeCloseTo(90, 9)
    expect(ellipse.element.rotation).toBeCloseTo(90, 9)

    const aligned = new CadEllipse({
      id: testUuid('aligned-ellipse'),
      center: [0, 0],
      radiusX: 8,
      radiusY: 3,
      rotation: 30,
    })
    const cos = Math.cos(Math.PI / 6)
    const sin = Math.sin(Math.PI / 6)
    aligned.transform({
      a: 2 * cos * cos + 0.5 * sin * sin,
      b: 1.5 * sin * cos,
      c: 1.5 * sin * cos,
      d: 2 * sin * sin + 0.5 * cos * cos,
      e: 0,
      f: 0,
    })
    expectPoint(aligned.center, [0, 0])
    expect(aligned.radiusX).toBeCloseTo(16, 9)
    expect(aligned.radiusY).toBeCloseTo(1.5, 9)
    expect(aligned.rotation).toBeCloseTo(30, 8)

    const before = sampleEllipseBoundary(ellipse)
    const centerBefore = ellipse.center
    const shear = { a: 1.1, b: 0.35, c: -0.2, d: 0.8, e: 12, f: -5 }
    ellipse.transform(shear)
    expectPoint(ellipse.center, applyTransform(shear, centerBefore))
    for (const point of before) {
      expectPointOnEllipse(ellipse, applyTransform(shear, point))
    }
    expect(ellipse.element.width).toBeCloseTo(ellipse.radiusX * 2, 9)
    expect(ellipse.element.height).toBeCloseTo(ellipse.radiusY * 2, 9)
    expect(ellipse.clone().toObject()).toEqual(ellipse.toObject())
  })

  it('validates matrix transforms atomically', () => {
    const line = makeLine()
    const lineBefore = line.toObject()
    const identity: IMatrixData = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }
    for (const run of [
      () => line.setTransform(null as unknown as IMatrixData),
      () => line.transform({ ...identity, a: Number.NaN }),
      () => line.setTransform({ ...identity, f: Infinity }),
      () => line.transform({ a: 1, b: 0, c: 0, d: 1, e: 0 } as IMatrixData),
      () => line.setTransform({ ...identity, e: 1e9 }),
    ]) {
      expect(run).toThrow(RangeError)
      expect(line.toObject()).toEqual(lineBefore)
    }

    const circle = makeCircle()
    const arc = makeArc()
    const circleBefore = circle.toObject()
    const arcBefore = arc.toObject()
    for (const matrix of [
      new Matrix().scale(2, 1),
      { a: 1, b: 0, c: 0.5, d: 1, e: 0, f: 0 },
    ]) {
      expect(() => circle.setTransform(matrix)).toThrow(RangeError)
      expect(() => circle.transform(matrix)).toThrow(RangeError)
      expect(() => arc.setTransform(matrix)).toThrow(RangeError)
      expect(() => arc.transform(matrix)).toThrow(RangeError)
      expect(circle.toObject()).toEqual(circleBefore)
      expect(arc.toObject()).toEqual(arcBefore)
    }
    expect(() => circle.transform({ ...identity, a: 0, d: 0 })).toThrow(
      RangeError,
    )
    expect(circle.toObject()).toEqual(circleBefore)

    const ellipse = makeEllipse()
    const ellipseBefore = ellipse.toObject()
    expect(() =>
      ellipse.transform(new Matrix().scaleOfOuter({ x: 6, y: 2 }, 1e9)),
    ).toThrow(RangeError)
    expect(() => ellipse.transform({ ...identity, a: 0, d: 0 })).toThrow(
      RangeError,
    )
    expect(ellipse.toObject()).toEqual(ellipseBefore)
  })

  it('reports Leafer layout bounds and corner points for curved entities', () => {
    const ellipse = makeEllipse()
    const bounds = ellipse.getBounds('box', 'world')
    expect(bounds.x).toBeCloseTo(-2.428203, 5)
    expect(bounds.y).toBeCloseTo(-4.598076, 5)
    expect(bounds.width).toBeCloseTo(16.856406, 5)
    expect(bounds.height).toBeCloseTo(13.196152, 5)

    const layout = ellipse.getLayoutBounds('box', 'world')
    expect(layout.x).toBeCloseTo(0.571797, 5)
    expect(layout.y).toBeCloseTo(-4.598076, 5)
    expect(layout.width).toBe(16)
    expect(layout.height).toBe(6)
    expect(layout.rotation).toBe(30)
    expect(layout.scaleX).toBe(1)
    expect(layout.scaleY).toBe(1)

    const points = ellipse.getLayoutPoints('box', 'world')
    expect(points).toHaveLength(4)
    expect(points[0].x).toBeCloseTo(0.571797, 5)
    expect(points[0].y).toBeCloseTo(-4.598076, 5)
    expect(points[1].x).toBeCloseTo(14.428203, 5)
    expect(points[1].y).toBeCloseTo(3.401924, 5)
    expect(points[2].x).toBeCloseTo(11.428203, 5)
    expect(points[2].y).toBeCloseTo(8.598076, 5)
    expect(points[3].x).toBeCloseTo(-2.428203, 5)
    expect(points[3].y).toBeCloseTo(0.598076, 5)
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

    const aroundPoint = new CadLine({
      id: testUuid('l'),
      start: [2, 0],
      end: [3, 0],
    })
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
    expect(
      polyline.points.map((point) =>
        point.map((value) => Number(value.toFixed(6))),
      ),
    ).toEqual([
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
    const line = new CadLine({
      id: testUuid('chain'),
      start: [1, 0],
      end: [2, 0],
    })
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

    const customOffset = new CadLine({
      id: testUuid('custom'),
      start: [0, 0],
      end: [2, 0],
    })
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
    expect(() =>
      line.mirror({ point: [0] as unknown as CadPoint, angle: 0 }),
    ).toThrow(RangeError)
    expect(line.toObject()).toEqual(before)
  })
})
