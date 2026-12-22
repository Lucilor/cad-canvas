import { describe, expect, it } from 'bun:test'

import { hitTestEntity } from '../src/cad/hit-test'
import type { CadEntityData } from '../src/cad/types'

const line: CadEntityData = {
  id: 'line',
  type: 'line',
  start: [0, 0],
  end: [10, 0],
}

const square: CadEntityData = {
  id: 'square',
  type: 'polyline',
  points: [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ],
  closed: true,
}

const openPolyline: CadEntityData = {
  id: 'open',
  type: 'polyline',
  points: [
    [0, 0],
    [10, 0],
    [10, 10],
  ],
}

const circle: CadEntityData = {
  id: 'circle',
  type: 'circle',
  center: [0, 0],
  radius: 10,
}

const quarterArc: CadEntityData = {
  id: 'arc',
  type: 'arc',
  center: [0, 0],
  radius: 10,
  startAngle: 0,
  endAngle: 90,
}

const rotatedEllipse: CadEntityData = {
  id: 'ellipse',
  type: 'ellipse',
  center: [0, 0],
  radiusX: 10,
  radiusY: 4,
  rotation: 90,
}

describe('hitTestEntity', () => {
  it('hits lines within tolerance, including segment endpoints', () => {
    expect(hitTestEntity(line, [5, 0.5], 0.6)).toBe(true)
    expect(hitTestEntity(line, [5, 0.5], 0.4)).toBe(false)
    expect(hitTestEntity(line, [10.8, 0], 1)).toBe(true)
    expect(hitTestEntity(line, [10.8, 0], 0.5)).toBe(false)
  })

  it('hits polyline edges and only fills closed polygons when requested', () => {
    expect(hitTestEntity(square, [5, 0.4], 0.5)).toBe(true)
    expect(hitTestEntity(square, [5, 5], 0, { includeFill: false })).toBe(false)
    expect(hitTestEntity(square, [5, 5], 0, { includeFill: true })).toBe(true)
    expect(hitTestEntity(square, [-0.4, 5], 0.5)).toBe(true)
    expect(
      hitTestEntity(openPolyline, [0, 5], 0.5, { includeFill: true }),
    ).toBe(false)
    expect(hitTestEntity(openPolyline, [10, 5], 0.5)).toBe(true)
  })

  it('hits circle rings and filled disks', () => {
    expect(hitTestEntity(circle, [10.4, 0], 0.5)).toBe(true)
    expect(hitTestEntity(circle, [9, 0], 0.5)).toBe(false)
    expect(hitTestEntity(circle, [5, 5], 0, { includeFill: true })).toBe(true)
    expect(hitTestEntity(circle, [5, 5], 0, { includeFill: false })).toBe(false)
  })

  it('respects arc sweep range and includes endpoint caps', () => {
    expect(
      hitTestEntity(quarterArc, [Math.SQRT1_2 * 10, Math.SQRT1_2 * 10], 0.1),
    ).toBe(true)
    expect(hitTestEntity(quarterArc, [-10, 0], 0.1)).toBe(false)
    expect(hitTestEntity(quarterArc, [0, 10.2], 0.4)).toBe(true)
    expect(hitTestEntity(quarterArc, [0, 10.2], 0.1)).toBe(false)
  })

  it('treats a 360-degree arc as a full ring', () => {
    const fullArc: CadEntityData = {
      ...quarterArc,
      startAngle: 0,
      endAngle: 360,
    }
    expect(hitTestEntity(fullArc, [-10, 0], 0.1)).toBe(true)
    expect(hitTestEntity(fullArc, [5, 5], 0.1)).toBe(false)
  })

  it('hits rotated ellipse outlines and interiors', () => {
    expect(hitTestEntity(rotatedEllipse, [0, 10], 0.1)).toBe(true)
    expect(hitTestEntity(rotatedEllipse, [4.2, 0], 0.25)).toBe(true)
    expect(hitTestEntity(rotatedEllipse, [4.2, 0], 0.15)).toBe(false)
    expect(
      hitTestEntity(rotatedEllipse, [2, 0], 0, { includeFill: true }),
    ).toBe(true)
    expect(
      hitTestEntity(rotatedEllipse, [2, 0], 0, { includeFill: false }),
    ).toBe(false)
  })

  it('rejects invalid input and points outside the expanded bounds', () => {
    expect(hitTestEntity(line, [Number.NaN, 0], 1)).toBe(false)
    expect(hitTestEntity(line, [5, 0], -1)).toBe(false)
    expect(hitTestEntity(line, [5, 0], Number.POSITIVE_INFINITY)).toBe(false)
    expect(hitTestEntity(circle, [100, 100], 5, { includeFill: true })).toBe(
      false,
    )
  })
})
