import { describe, expect, it } from 'vitest'

import { CadEntityError } from '../src/cad/errors'
import type { CadEntityData, CadPoint } from '../src/cad/types'
import {
  cloneCadEntity,
  validateDefaultStyle,
  validateEntities,
  validateEntity,
} from '../src/cad/validators'

const circle: CadEntityData = {
  id: 'circle-1',
  type: 'circle',
  center: [10, 20],
  radius: 5,
  style: { stroke: '#55d6ff', strokeWidth: 2 },
}

function captureError(run: () => unknown): unknown {
  try {
    run()
  } catch (error) {
    return error
  }
  throw new Error('Expected the function to throw')
}

describe('validateEntity', () => {
  it('accepts and normalizes every supported entity type', () => {
    const entities: CadEntityData[] = [
      {
        id: 'line-1',
        type: 'line',
        start: [0, 0],
        end: [10, 20],
      },
      {
        id: 'polyline-1',
        type: 'polyline',
        points: [
          [0, 0],
          [5, 5],
        ],
        closed: true,
      },
      {
        ...circle,
      },
      {
        id: 'arc-1',
        type: 'arc',
        center: [0, 0],
        radius: 10,
        startAngle: 450,
        endAngle: -90,
      },
      {
        id: 'ellipse-1',
        type: 'ellipse',
        center: [0, 0],
        radiusX: 20,
        radiusY: 10,
        rotation: 45,
        visible: false,
      },
    ]

    expect(validateEntities(entities)).toEqual(entities)
    expect(validateEntity(entities[0])).toEqual(entities[0])
  })

  it('copies nested arrays and styles instead of retaining input references', () => {
    const points: CadPoint[] = [
      [0, 0],
      [10, 10],
    ]
    const raw = {
      id: 'poly',
      type: 'polyline' as const,
      points,
      style: { stroke: '#ffffff' },
    }

    const entity = validateEntity(raw)
    points[0][0] = 999
    raw.style.stroke = '#000000'

    expect(entity.type).toBe('polyline')
    if (entity.type === 'polyline') {
      expect(entity.points).not.toBe(points)
      expect(entity.points[0]).toEqual([0, 0])
    }
    expect(entity.style).toEqual({ stroke: '#ffffff' })
  })

  it('rejects duplicate ids with a CadEntityError', () => {
    const error = captureError(() => validateEntities([circle, { ...circle }]))
    expect(error).toBeInstanceOf(CadEntityError)
    expect((error as CadEntityError).entityId).toBe('circle-1')
    expect((error as Error).message).toContain(
      'Invalid CAD entity "circle-1": duplicate entity id "circle-1"',
    )
  })

  it('reports malformed entities and invalid numeric values', () => {
    const cases: Array<[unknown, string, string]> = [
      [null, '<unknown>', 'entity must be an object'],
      [{ type: 'line' }, '<unknown>', 'id must be a non-empty string'],
      [{ id: '', type: 'line' }, '<unknown>', 'id must be a non-empty string'],
      [
        { id: 'bad-type', type: 'spline' },
        'bad-type',
        'type must be one of line, polyline, circle, arc, ellipse',
      ],
      [
        { id: 'zero-radius', type: 'circle', center: [0, 0], radius: 0 },
        'zero-radius',
        'radius must be greater than 0',
      ],
      [
        {
          id: 'infinite-center',
          type: 'circle',
          center: [0, Number.POSITIVE_INFINITY],
          radius: 1,
        },
        'infinite-center',
        'center[1] must be a finite number',
      ],
      [
        {
          id: 'short-polyline',
          type: 'polyline',
          points: [[0, 0]],
        },
        'short-polyline',
        'points must contain at least two [x, y] points',
      ],
      [
        {
          id: 'open-closed-flag',
          type: 'polyline',
          points: [
            [0, 0],
            [1, 1],
          ],
          closed: 'yes',
        },
        'open-closed-flag',
        'closed must be a boolean',
      ],
      [
        {
          id: 'bad-arc',
          type: 'arc',
          center: [0, 0],
          radius: 10,
          startAngle: Number.NaN,
          endAngle: 90,
        },
        'bad-arc',
        'startAngle must be a finite number',
      ],
      [
        {
          id: 'bad-ellipse',
          type: 'ellipse',
          center: [0, 0],
          radiusX: 10,
          radiusY: -2,
        },
        'bad-ellipse',
        'radiusY must be greater than 0',
      ],
      [
        { id: 'bad-flag', type: 'circle', center: [0, 0], radius: 1, visible: 'no' },
        'bad-flag',
        'visible must be a boolean',
      ],
      [
        {
          id: 'bad-style',
          type: 'line',
          start: [0, 0],
          end: [1, 1],
          style: { strokeWidth: 0 },
        },
        'bad-style',
        'style.strokeWidth must be greater than 0',
      ],
      [
        {
          id: 'bad-opacity',
          type: 'line',
          start: [0, 0],
          end: [1, 1],
          style: { opacity: 1.1 },
        },
        'bad-opacity',
        'style.opacity must be between 0 and 1',
      ],
      [
        {
          id: 'bad-cap',
          type: 'line',
          start: [0, 0],
          end: [1, 1],
          style: { lineCap: 'triangle' },
        },
        'bad-cap',
        'style.lineCap must be one of butt, round, square',
      ],
      [
        {
          id: 'bad-join',
          type: 'line',
          start: [0, 0],
          end: [1, 1],
          style: { lineJoin: 'sharp' },
        },
        'bad-join',
        'style.lineJoin must be one of miter, round, bevel',
      ],
      [
        {
          id: 'blank-fill',
          type: 'line',
          start: [0, 0],
          end: [1, 1],
          style: { fill: '   ' },
        },
        'blank-fill',
        'style.fill must be a non-empty string',
      ],
    ]

    for (const [input, entityId, reason] of cases) {
      const error = captureError(() => validateEntity(input))
      expect(error).toBeInstanceOf(CadEntityError)
      expect((error as CadEntityError).entityId).toBe(entityId)
      expect((error as Error).message).toContain(reason)
    }
  })

  it('rejects non-array entity collections', () => {
    expect(() => validateEntities(null)).toThrow(
      'Invalid CadCanvas entities: expected an array',
    )
    expect(() => validateEntities({})).toThrow(TypeError)
  })
})

describe('validateDefaultStyle', () => {
  it('accepts an omitted or valid style and ignores unknown keys', () => {
    expect(validateDefaultStyle(undefined)).toEqual({})
    expect(
      validateDefaultStyle({
        stroke: '#ffffff',
        fill: 'rgba(0, 0, 0, 0.2)',
        strokeWidth: 1.5,
        lineCap: 'round',
        lineJoin: 'bevel',
        opacity: 0.5,
        unsupported: true,
      }),
    ).toEqual({
      stroke: '#ffffff',
      fill: 'rgba(0, 0, 0, 0.2)',
      strokeWidth: 1.5,
      lineCap: 'round',
      lineJoin: 'bevel',
      opacity: 0.5,
    })
  })

  it('rejects non-object or invalid style values', () => {
    expect(() => validateDefaultStyle(null)).toThrow(TypeError)
    expect(() => validateDefaultStyle([])).toThrow(TypeError)
    expect(() => validateDefaultStyle({ stroke: '' })).toThrow(
      'style.stroke must be a non-empty string',
    )
    expect(() => validateDefaultStyle({ opacity: -0.1 })).toThrow(
      'style.opacity must be between 0 and 1',
    )
  })
})

describe('cloneCadEntity', () => {
  it('deep-copies geometry and style for every entity variant', () => {
    const entities: CadEntityData[] = [
      {
        id: 'line',
        type: 'line',
        start: [0, 1],
        end: [2, 3],
        style: { stroke: '#111111' },
      },
      {
        id: 'polyline',
        type: 'polyline',
        points: [
          [0, 0],
          [1, 2],
        ],
        closed: false,
        style: { stroke: '#222222' },
      },
      { ...circle },
      {
        id: 'arc',
        type: 'arc',
        center: [4, 5],
        radius: 6,
        startAngle: 0,
        endAngle: 90,
        style: { stroke: '#333333' },
      },
      {
        id: 'ellipse',
        type: 'ellipse',
        center: [7, 8],
        radiusX: 9,
        radiusY: 10,
        rotation: 15,
        style: { stroke: '#444444' },
      },
    ]

    for (const entity of entities) {
      const copy = cloneCadEntity(entity)
      expect(copy).toEqual(entity)
      expect(copy).not.toBe(entity)
      if (copy.style) expect(copy.style).not.toBe(entity.style)

      if (copy.type === 'line' && entity.type === 'line') {
        copy.start[0] = 99
        expect(entity.start[0]).toBe(0)
      } else if (copy.type === 'polyline' && entity.type === 'polyline') {
        copy.points[0][0] = 99
        expect(entity.points[0][0]).toBe(0)
      } else if (copy.type === 'circle' && entity.type === 'circle') {
        copy.center[0] = 99
        expect(entity.center[0]).toBe(10)
      } else if (copy.type === 'arc' && entity.type === 'arc') {
        copy.center[1] = 99
        expect(entity.center[1]).toBe(5)
      } else if (copy.type === 'ellipse' && entity.type === 'ellipse') {
        copy.center[0] = 99
        expect(entity.center[0]).toBe(7)
      }
    }
  })
})
