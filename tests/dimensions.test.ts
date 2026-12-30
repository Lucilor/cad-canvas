import { describe, expect, it } from 'bun:test'
import { Group, Matrix } from 'leafer-ui'

import { CadDimension, createCadEntity } from '../src/cad/entities'
import { CadEntityError } from '../src/cad/errors'
import { getDimensionLayout, getEntityBounds } from '../src/cad/geometry'
import {
  applyEntityGeometry,
  computeEntityGrips,
  editEntityGrip,
  translateEntityData,
} from '../src/cad/grips'
import { hitTestEntity } from '../src/cad/hit-test'
import { matchEntitiesInBox } from '../src/cad/selection'
import { normalizeCadDocument, serializeCadDocument } from '../src/cad/document'
import { validateEntity } from '../src/cad/validators'
import type { CadPoint } from '../src/cad/types'

function linearDimension(): CadDimension {
  return new CadDimension({
    id: 'linear',
    dimensionType: 'linear',
    start: [10, 0],
    end: [40, 0],
    dimensionLinePoint: [0, 20],
    axis: 'horizontal',
    dimOverride: { dimtxt: 5 },
  })
}

function expectPoint(actual: CadPoint, expected: CadPoint): void {
  expect(actual[0]).toBeCloseTo(expected[0], 8)
  expect(actual[1]).toBeCloseTo(expected[1], 8)
}

describe('CadDimension', () => {
  it('builds a compound element and updates it from DIMSTYLE variables', () => {
    const dimension = linearDimension()
    expect(dimension).toBeInstanceOf(CadDimension)
    expect(dimension.type).toBe('dimension')
    expect(dimension.dimensionType).toBe('linear')
    expect(dimension.element).toBeInstanceOf(Group)
    expect(dimension.element.children.map((child) => child.name)).toEqual([
      'dimension-line',
      'extension-line-0',
      'extension-line-1',
      'arrow-0',
      'arrow-1',
      'dimension-text',
    ])

    dimension.dimOverride = {
      ...dimension.dimOverride,
      dimtxt: 8,
      dimblk: 'OPEN',
    }
    const layout = getDimensionLayout(dimension.toObject())
    expect(layout.text.height).toBe(8)
    expect(layout.arrows.every((arrow) => arrow.type === 'open')).toBe(true)

    dimension.textOverride = 'A\nB'
    expect(getDimensionLayout(dimension.toObject()).text.boxHeight).toBeCloseTo(
      19.2,
    )
  })

  it('clones and serializes DIMSTYLE overrides without aliasing', () => {
    const dimension = linearDimension()
    const copy = dimension.clone()
    const override = {
      dimblk: 'OPEN' as const,
      dimasz: 7,
      dimtxt: 9,
    }
    dimension.dimOverride = override
    override.dimtxt = 20
    dimension.dimOverride!.dimtxt = 30
    dimension.toObject().dimOverride!.dimtxt = 40

    expect(dimension.dimOverride?.dimtxt).toBe(9)
    expect(copy.dimOverride?.dimasz).toBeUndefined()
    expect(copy.dimOverride).toEqual({ dimtxt: 5 })
    expect(copy.toObject()).not.toBe(dimension.toObject())
  })

  it('transforms all points and dimension-scale settings atomically', () => {
    const dimension = linearDimension()
    dimension.dimOverride = {
      ...dimension.dimOverride,
      dimblk: '',
      dimasz: 4,
      dimgap: 3,
    }
    dimension.translate(5, -2).rotate(90, [0, 0]).scale(2, [0, 0])

    expectPoint(dimension.start, [4, 30])
    expectPoint(dimension.end, [4, 90])
    expectPoint(dimension.dimensionLinePoint!, [-36, 10])
    expect(dimension.rotation).toBe(90)
    expect(dimension.dimOverride).toMatchObject({
      dimasz: 4,
      dimtxt: 5,
      dimgap: 3,
      dimscale: 2,
    })
    expect(dimension.getResolvedData().dimOverride).toMatchObject({
      dimasz: 8,
      dimtxt: 10,
      dimgap: 6,
    })

    const before = dimension.toObject()
    expect(() =>
      dimension.transform({ a: 1, b: 0, c: 0.5, d: 1, e: 0, f: 0 }),
    ).toThrow(RangeError)
    expect(dimension.toObject()).toEqual(before)
  })

  it('transforms default arrow, text, gap, and overshoot sizes on scale', () => {
    const dimension = new CadDimension({
      dimensionType: 'aligned',
      start: [0, 0],
      end: [10, 0],
      dimensionLinePoint: [0, 10],
    })
    dimension.scale(2)
    expect(dimension.dimOverride).toEqual({ dimscale: 2 })
    const layout = getDimensionLayout(dimension.toObject())
    expect(layout.text.height).toBe(8)
    expect(layout.text.position).toEqual([10, 26])
    expect(layout.extensionLines[0][1]).toEqual([0, 22])
    expect(Math.abs(layout.arrows[0].points[0][0])).toBe(8)
  })

  it('moves an explicit text position with the entity without aliasing it', () => {
    const dimension = new CadDimension({
      dimensionType: 'aligned',
      start: [0, 0],
      end: [10, 0],
      dimensionLinePoint: [0, 10],
      textPosition: [20, 30],
      textRotation: 20,
    })
    const copy = dimension.clone()
    copy.textPosition![0] = -1
    expect(copy.textPosition).toEqual([20, 30])
    expect(translateEntityData(copy.toObject(), 4, -2)).toMatchObject({
      textPosition: [24, 28],
    })
    dimension.translate(4, -2).rotate(90).scale(2).mirror('x')
    expectPoint(dimension.textPosition!, [-56, -48])
    expect(getDimensionLayout(dimension.toObject()).text.rotation).toBe(250)
    expect(copy.textPosition).toEqual([20, 30])
    applyEntityGeometry(copy, dimension.toObject())
    expect(copy.textRotation).toBe(250)
    dimension.textPosition = undefined
    expect(dimension.toObject()).not.toHaveProperty('textPosition')
  })
})

describe('Dimension geometry', () => {
  it('edits and restores only the label position of each dimension subtype', () => {
    const dimensions = [
      new CadDimension({
        dimensionType: 'linear',
        axis: 'horizontal',
        start: [0, 0],
        end: [20, 0],
        dimensionLinePoint: [0, 10],
      }),
      new CadDimension({
        dimensionType: 'aligned',
        start: [0, 0],
        end: [10, 10],
        dimensionLinePoint: [0, 10],
      }),
      new CadDimension({
        dimensionType: 'angular',
        start: [20, 0],
        end: [0, 20],
        center: [0, 0],
        radius: 10,
      }),
    ]
    for (const dimension of dimensions) {
      const before = dimension.toObject()
      const layout = getDimensionLayout(before)
      const grip = computeEntityGrips(before).find(
        (item) => item.kind === 'dimension-text',
      )!
      expect(grip.point).toEqual(layout.text.position)
      const target: CadPoint = [100, -50]
      const edited = editEntityGrip(before, grip, target)
      expect(edited).toEqual({ ...before, textPosition: target })
      applyEntityGeometry(dimension, edited)
      const moved = getDimensionLayout(dimension.toObject())
      expect(moved).toEqual({ ...layout, text: moved.text })
      expect(moved.text.position).toEqual(target)
      expect(moved.text.value).toBe(layout.text.value)
      expect(hitTestEntity(dimension.toObject(), target, 0)).toBe(true)
      expect(computeEntityGrips(dimension.toObject())[0]).toEqual({
        kind: 'dimension-text',
        point: target,
      })
      applyEntityGeometry(dimension, editEntityGrip(before, grip, grip.point))
      expect(dimension.toObject()).toEqual(before)
    }
  })

  it('measures linear and aligned dimensions from CAD geometry', () => {
    const linear = linearDimension().toObject()
    const linearLayout = getDimensionLayout(linear)
    expect(linearLayout.measuredValue).toBe(30)
    expect(linearLayout.text.value).toBe('30')
    expect(linearLayout.dimensionLine).toEqual([
      [10, 20],
      [40, 20],
    ])

    const aligned = validateEntity({
      id: 'aligned',
      type: 'dimension',
      dimensionType: 'aligned',
      start: [0, 0],
      end: [30, 40],
      dimensionLinePoint: [-10, 0],
    })
    expect(aligned.type).toBe('dimension')
    if (aligned.type !== 'dimension') throw new Error('expected dimension')
    expect(getDimensionLayout(aligned).measuredValue).toBe(50)
  })

  it('uses the smaller angular sweep and renders text override', () => {
    const angular = createCadEntity({
      type: 'dimension',
      dimensionType: 'angular',
      center: [0, 0],
      start: [20, 0],
      end: [0, 30],
      radius: 15,
      textOverride: '90 deg',
      dimOverride: { dimblk: 'OPEN', dimasz: 3 },
    })
    expect(angular).toBeInstanceOf(CadDimension)
    const data = angular.toObject()
    if (data.type !== 'dimension') throw new Error('expected dimension')
    const layout = getDimensionLayout(data)
    expect(layout.measuredValue).toBe(90)
    expect(layout.unit).toBe('angle')
    expect(layout.text.value).toBe('90 deg')
    expect(layout.arrows.map((arrow) => arrow.type)).toEqual(['open', 'open'])
  })

  it('participates in bounds, hit testing, and box selection as one entity', () => {
    const dimension = linearDimension().toObject()
    const bounds = getEntityBounds(dimension)
    expect(bounds.minX).toBeLessThan(10)
    expect(bounds.maxX).toBeGreaterThan(40)
    expect(bounds.minY).toBeLessThanOrEqual(0)
    expect(bounds.maxY).toBeGreaterThan(20)

    expect(hitTestEntity(dimension, [25, 20], 0.2)).toBe(true)
    expect(hitTestEntity(dimension, [10, 8], 0.2)).toBe(true)
    expect(hitTestEntity(dimension, [25, 10], 0.2)).toBe(false)
    expect(
      matchEntitiesInBox(
        [dimension],
        { minX: -20, minY: -20, maxX: 70, maxY: 50 },
        'window',
      ),
    ).toEqual(['linear'])
    expect(
      matchEntitiesInBox(
        [dimension],
        { minX: 24, minY: 19.9, maxX: 26, maxY: 20.1 },
        'crossing',
      ),
    ).toEqual(['linear'])
  })
})

describe('Dimension validation and documents', () => {
  it('validates subtype-specific fields and supported style overrides', () => {
    const invalid = [
      {
        id: 'bad-1',
        type: 'dimension',
        dimensionType: 'angular',
        center: [0, 0],
        start: [10, 0],
        end: [0, 10],
        radius: 0,
      },
      {
        id: 'bad-2',
        type: 'dimension',
        dimensionType: 'linear',
        start: [0, 0],
        end: [10, 0],
        dimensionLinePoint: [0, 5],
        axis: 'diagonal',
      },
      {
        id: 'bad-3',
        type: 'dimension',
        dimensionType: 'angular',
        center: [0, 0],
        start: [10, 0],
        end: [0, 10],
        radius: 5,
        dimensionLinePoint: [0, 5],
      },
      {
        id: 'bad-4',
        type: 'dimension',
        dimensionType: 'aligned',
        start: [0, 0],
        end: [10, 0],
        dimensionLinePoint: [0, 5],
        dimOverride: { dimblk: 'triangle' },
      },
      {
        id: 'bad-5',
        type: 'dimension',
        dimensionType: 'aligned',
        start: [0, 0],
        end: [10, 0],
        dimensionLinePoint: [0, 5],
        dimOverride: { dimtxt: -1 },
      },
    ]
    for (const input of invalid) {
      expect(() => validateEntity(input)).toThrow(CadEntityError)
    }
  })

  it('round-trips every dimension subtype in strict documents', () => {
    const dimensions = [
      linearDimension().toObject(),
      {
        id: 'aligned',
        type: 'dimension' as const,
        dimensionType: 'aligned' as const,
        start: [0, 0] as CadPoint,
        end: [10, 10] as CadPoint,
        dimensionLinePoint: [-5, 5] as CadPoint,
        dimOverride: { dimblk: 'OBLIQUE' as const },
      },
      {
        id: 'angular',
        type: 'dimension' as const,
        dimensionType: 'angular' as const,
        center: [0, 0] as CadPoint,
        start: [10, 0] as CadPoint,
        end: [0, 10] as CadPoint,
        radius: 6,
        textPosition: [30, -20] as CadPoint,
      },
    ]
    const document = normalizeCadDocument({
      format: 'cad-canvas',
      version: 1,
      entities: dimensions,
    })
    expect(document.entities.map((entity) => entity.type)).toEqual([
      'dimension',
      'dimension',
      'dimension',
    ])
    expect(document.entities[2]).toMatchObject({ textPosition: [30, -20] })
    expect(
      normalizeCadDocument(JSON.parse(serializeCadDocument(document))),
    ).toEqual(document)
  })

  it('rejects non-similarity matrices without changing geometry', () => {
    const dimension = linearDimension()
    const before = dimension.toObject()
    expect(() => dimension.setTransform(new Matrix().skew(20, 0))).toThrow(
      RangeError,
    )
    expect(dimension.toObject()).toEqual(before)
  })
})
