import { describe, expect, it } from 'bun:test'
import { Text } from 'leafer-ui'
import {
  CAD_STANDARD_DIMENSION_STYLE_ID,
  normalizeCadDimensionStyle,
  normalizeCadDimensionStyles,
  resolveCadDimensionStyle,
} from '../src/cad/dimensionStyles'
import { CadDimension } from '../src/cad/entities/CadDimension'
import { getDimensionLayout } from '../src/cad/geometry'
import type { CadAlignedDimensionData } from '../src/cad/types'
import { cloneCadEntity, validateEntity } from '../src/cad/validators'

const base: CadAlignedDimensionData = {
  id: 'dimension',
  type: 'dimension',
  dimensionType: 'aligned',
  start: [0, 0],
  end: [100, 0],
  dimensionLinePoint: [0, 20],
}

describe('dimension style data', () => {
  it('normalizes names and ids and always preserves an editable Standard', () => {
    expect([...normalizeCadDimensionStyles(undefined).values()]).toEqual([
      { id: CAD_STANDARD_DIMENSION_STYLE_ID, name: 'Standard' },
    ])
    const input = [
      { id: ' draft ', name: ' Draft ', dimasz: 7, dimblk: 'open' },
      { id: ' standard ', name: 'Ignored name', dimtxt: 5 },
    ]
    const styles = normalizeCadDimensionStyles(input)
    input[0].dimasz = 22
    expect([...styles.values()]).toEqual([
      { id: 'standard', name: 'Standard', dimtxt: 5 },
      { id: 'draft', name: 'Draft', dimasz: 7, dimblk: 'OPEN' },
    ])
    expect(() => normalizeCadDimensionStyles([input[0], input[0]])).toThrow(
      /duplicate dimension style id/i,
    )
    expect(() =>
      normalizeCadDimensionStyles([input[0], { id: 'other', name: 'dRaFT' }]),
    ).toThrow(/duplicate dimension style name/i)
    expect(() =>
      normalizeCadDimensionStyles([{ id: 'other', name: ' standard ' }]),
    ).toThrow(/duplicate dimension style name/i)
  })

  it('rejects invalid values of supported variables in reusable styles', () => {
    const style = { id: 'custom', name: 'Custom' }
    for (const invalid of [
      { name: ' ' },
      { id: undefined },
      { id: 'x\0y' },
      { dimblk: 'triangle' },
      { dimblk: 0 },
      { dimasz: 0 },
      { dimtxt: -1 },
      { dimscale: 0 },
      { dimexo: -1 },
      { dimexe: Number.POSITIVE_INFINITY },
      { dimgap: Number.NaN },
    ]) {
      expect(() =>
        normalizeCadDimensionStyle({ ...style, ...invalid }),
      ).toThrow(TypeError)
    }
    expect(
      normalizeCadDimensionStyle({ ...style, dimblk: '', dimgap: -2 }),
    ).toEqual({
      ...style,
      dimblk: '',
      dimgap: -2,
    })
  })

  it('rejects a named style whose own scale creates unusable lengths', () => {
    expect(() =>
      normalizeCadDimensionStyle({
        id: 'unused',
        name: 'Unused',
        dimasz: Number.MAX_VALUE,
        dimscale: 2,
      }),
    ).toThrow(/dimasz is out of range/)
  })

  it('resolves per-field overrides and applies their scale to all CAD lengths', () => {
    const style = normalizeCadDimensionStyle({
      id: 'draft',
      name: 'Draft',
      dimblk: 'OPEN',
      dimasz: 2,
      dimexo: 2,
      dimexe: 4,
      dimgap: -1,
      dimtxt: 8,
      dimscale: 2,
    })
    const dimension: CadAlignedDimensionData = {
      ...base,
      dimensionStyleId: 'draft',
      textRotation: 30,
      dimOverride: {
        dimscale: 3,
        dimblk: '',
        dimexo: 0,
        dimtxt: 9,
      },
    }
    const resolved = resolveCadDimensionStyle(dimension, style)
    expect(resolved).toEqual({
      ...dimension,
      dimOverride: {
        dimblk: '',
        dimasz: 6,
        dimtxt: 27,
        dimexo: 0,
        dimexe: 12,
        dimgap: -3,
      },
    })
    expect(getDimensionLayout(resolved).text.height).toBe(27)
    expect(getDimensionLayout(resolved).text.rotation).toBe(30)
    resolved.dimOverride!.dimasz = 100
    resolved.dimOverride!.dimtxt = 200
    expect(style.dimasz).toBe(2)
    expect(dimension.dimOverride?.dimtxt).toBe(9)
  })

  it('validates and copies entity references without adding overrides', () => {
    const data = validateEntity({
      ...base,
      dimensionStyleId: ' Draft ',
      dimOverride: { dimscale: 2, dimblk: 'OPEN' },
    })
    expect(cloneCadEntity(data)).toStrictEqual({
      ...base,
      dimensionStyleId: 'Draft',
      dimOverride: { dimscale: 2, dimblk: 'OPEN' },
    })
    expect(
      validateEntity({ ...base, dimOverride: { id: 'draft' } }),
    ).not.toHaveProperty('dimOverride')
    for (const scale of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '2']) {
      expect(() =>
        validateEntity({
          ...base,
          dimensionStyleId: 'draft',
          dimOverride: { dimscale: scale },
        }),
      ).toThrow(/dimOverride.dimscale/)
    }
  })
})

describe('dimension style binding', () => {
  it('updates the element and preserves scale on reassignment and clones', () => {
    const dimension = new CadDimension({
      ...base,
      dimensionStyleId: 'draft',
      dimOverride: { dimscale: 2 },
    })
    const style = {
      id: 'draft',
      name: 'Draft',
      dimtxt: 5,
    }
    dimension._setDimensionStyle(style)
    const clone = dimension.clone({ resetId: true })
    expect(clone.id).not.toBe(dimension.id)
    expect(clone.getResolvedData().dimOverride?.dimtxt).toBe(10)
    expect(clone.toObject().dimOverride).toEqual({ dimscale: 2 })
    const text = clone.element.children.at(-1)
    expect(text instanceof Text && text.fontSize).toBe(10)

    dimension.dimensionStyleId = 'other'
    expect(dimension.dimOverride?.dimscale).toBe(2)
    expect(getDimensionLayout(dimension.getResolvedData()).text.height).toBe(8)
    dimension.dimensionStyleId = undefined
    expect(dimension.dimOverride?.dimscale).toBe(2)
    expect(getDimensionLayout(dimension.getResolvedData()).text.height).toBe(8)
    dimension.dimOverride = undefined
    expect(getDimensionLayout(dimension.getResolvedData()).text.height).toBe(4)
    expect(clone.getResolvedData().dimOverride?.dimtxt).toBe(10)
  })

  it('scales local overrides and inherited defaults without storing inherited lengths', () => {
    const style = {
      id: 'draft',
      name: 'Draft',
      dimblk: 'OPEN' as const,
      dimasz: 5,
      dimexo: 3,
      dimscale: 1.5,
    }
    const dimension = new CadDimension({
      ...base,
      dimensionStyleId: 'draft',
      textRotation: 20,
      dimOverride: { dimexe: 2 },
    })
    dimension._setDimensionStyle(style)
    dimension.scale(2)

    expect(dimension.toObject()).toEqual({
      ...base,
      visible: true,
      end: [200, 0],
      dimensionLinePoint: [0, 40],
      dimensionStyleId: 'draft',
      textRotation: 20,
      dimOverride: { dimscale: 3, dimexe: 2 },
    })
    expect(dimension.getResolvedData()).toMatchObject({
      textRotation: 20,
      dimOverride: {
        dimblk: 'OPEN',
        dimasz: 15,
        dimexo: 9,
        dimexe: 6,
        dimtxt: 12,
      },
    })
    expect(
      getDimensionLayout(dimension.getResolvedData()).text.position,
    ).toEqual([100, 49])

    dimension._setDimensionStyle({ ...style, dimblk: 'OBLIQUE', dimasz: 2 })
    expect(dimension.getResolvedData().dimOverride?.dimasz).toBe(6)
    expect(getDimensionLayout(dimension.getResolvedData()).arrows[0].type).toBe(
      'tick',
    )
  })

  it('rejects inherited length overflow before changing a binding or geometry', () => {
    const dimension = new CadDimension({
      ...base,
      dimensionStyleId: 'draft',
      dimOverride: { dimscale: 2 },
    })
    const style = { id: 'draft', name: 'Draft', dimtxt: 5 }
    dimension._setDimensionStyle(style)
    const before = dimension.toObject()
    const oldChildren = [...dimension.element.children]
    expect(() =>
      dimension._setDimensionStyle({
        ...style,
        dimasz: Number.MAX_VALUE,
      }),
    ).toThrow(/dimasz is out of range/)
    expect(dimension.toObject()).toEqual(before)
    expect(dimension.getResolvedData().dimOverride?.dimtxt).toBe(10)
    for (const [index, child] of dimension.element.children.entries()) {
      expect(child).toBe(oldChildren[index])
    }

    dimension._setDimensionStyle({ ...style, dimasz: 6e307 })
    expect(() => dimension.scale(2)).toThrow(/dimasz is out of range/)
    expect(dimension.toObject()).toEqual(before)
    expect(dimension.getResolvedData().dimOverride?.dimasz).toBe(1.2e308)
  })
})
