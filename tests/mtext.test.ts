import { describe, expect, it, spyOn } from 'bun:test'
import { Matrix } from 'leafer-ui'

import { CadMText, createCadEntity } from '../src/cad/entities'
import {
  getEntityBounds,
  getMTextLayout,
  getSceneBounds,
} from '../src/cad/geometry'
import { hitTestEntity } from '../src/cad/hit-test'
import { matchEntitiesInBox } from '../src/cad/selection'
import { normalizeCadDocument, serializeCadDocument } from '../src/cad/document'
import { cloneCadEntity, validateEntity } from '../src/cad/validators'
import { CadEntityError } from '../src/cad/errors'
import type { CadMTextData, CadPoint } from '../src/cad/types'

function expectPoint(actual: CadPoint, expected: CadPoint): void {
  expect(actual[0]).toBeCloseTo(expected[0], 9)
  expect(actual[1]).toBeCloseTo(expected[1], 9)
}

function makeMText(): CadMText {
  return new CadMText({
    id: 'label-1',
    position: [10, 20],
    text: 'hello\nworld',
    height: 4,
    width: 18,
    rotation: 15,
    align: 'middle-center',
    fontFamily: 'sans-serif',
    lineHeight: 1.5,
  })
}

describe('CadMText', () => {
  it('constructs, clones, updates, and serializes plain multiline text', () => {
    const text = makeMText()
    expect(text.type).toBe('mtext')
    expect(text.position).toEqual([10, 20])
    expect(text.text).toBe('hello\nworld')
    expect(text.height).toBe(4)
    expect(text.width).toBe(18)
    expect(text.rotation).toBe(15)
    expect(text.align).toBe('middle-center')
    expect(text.fontFamily).toBe('sans-serif')
    expect(text.lineHeight).toBe(1.5)
    expect(text.element.text).toBe('hello\nworld')
    expect(text.element.fontSize).toBe(4)
    expect(text.element.lineHeight).toBe(6)
    expect(text.element.scaleY).toBe(-1)

    const clone = text.clone()
    text.position = [30, 40]
    text.text = 'updated'
    expect(clone.position).toEqual([10, 20])
    expect(clone.text).toBe('hello\nworld')
    expect(clone.toObject()).toEqual({
      id: 'label-1',
      type: 'mtext',
      position: [10, 20],
      text: 'hello\nworld',
      height: 4,
      width: 18,
      visible: true,
      rotation: 15,
      align: 'middle-center',
      fontFamily: 'sans-serif',
      lineHeight: 1.5,
    })
  })

  it('uses documented defaults and is created by the entity factory', () => {
    const text = createCadEntity({
      id: 'default',
      type: 'mtext',
      position: [0, 0],
      text: 'A',
      height: 10,
    })
    expect(text).toBeInstanceOf(CadMText)
    expect(text.toObject()).toMatchObject({
      id: 'default',
      type: 'mtext',
      rotation: 0,
      align: 'top-left',
      lineHeight: 1.2,
    })
  })

  it('transforms the anchor and text dimensions without changing the glyphs', () => {
    const text = makeMText()
    text.translate(5, -2).rotate(75, [15, 18]).scale(2, [0, 0])
    expectPoint(text.position, [30, 36])
    expect(text.rotation).toBe(90)
    expect(text.height).toBe(8)
    expect(text.width).toBe(36)
    expect(text.text).toBe('hello\nworld')
    expect(text.element.lineHeight).toBe(12)

    text.mirror('x')
    expect(text.rotation).toBe(270)
    expectPoint(text.position, [30, -36])
  })

  it('writes similarity matrices and rejects shear atomically', () => {
    const text = makeMText()
    text.transform(new Matrix().translate(3, 4).scale(2).rotate(30))
    expect(text.position).not.toEqual([10, 20])
    expect(text.height).toBe(8)
    expect(text.width).toBe(36)
    expect(text.rotation).toBe(45)

    const before = text.toObject()
    expect(() =>
      text.transform({ a: 1, b: 0, c: 0.5, d: 1, e: 9, f: 9 }),
    ).toThrow(RangeError)
    expect(text.toObject()).toEqual(before)
  })

  it('constructs, renders, updates, clones, and validates empty text', () => {
    const warn = spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const text = new CadMText({
        id: 'empty-mtext',
        position: [0, 0],
        text: '',
        height: 10,
      })
      expect(text.text).toBe('')
      expect(text.element.text).toBe('')
      const layout = getMTextLayout(text.toObject())
      expect(layout.lineCount).toBe(1)
      expect(layout.width).toBe(6)
      expect(layout.height).toBe(12)

      text.text = '   '
      expect(text.text).toBe('   ')
      text.text = ''
      expect(text.toObject().text).toBe('')
      expect(text.clone().text).toBe('')
      expect(validateEntity(text.toObject())).toEqual(text.toObject())
      expect(
        normalizeCadDocument({
          format: 'cad-canvas',
          version: 1,
          entities: [text.toObject()],
        }).entities[0],
      ).toMatchObject({ type: 'mtext', text: '' })
      expect(warn).toHaveBeenCalled()
    } finally {
      warn.mockRestore()
    }
  })
})

describe('MTEXT validation and geometry', () => {
  it('allows empty text with a warning and validates text-specific fields', () => {
    const valid: CadMTextData = {
      id: 'mtext',
      type: 'mtext',
      position: [0, 0],
      text: 'label',
      height: 5,
    }
    expect(validateEntity(valid)).toEqual(valid)

    const warn = spyOn(console, 'warn').mockImplementation(() => {})
    try {
      for (const text of ['', '   ', '\n']) {
        expect(validateEntity({ ...valid, text })).toMatchObject({ text })
      }
      expect(warn).toHaveBeenCalledTimes(3)
      expect(String(warn.mock.calls[0]?.[0])).toContain(
        'MTEXT entity "mtext" has empty text',
      )
    } finally {
      warn.mockRestore()
    }

    const invalid: Array<[object, string]> = [
      [{ ...valid, text: 1 }, 'text must be a string without null characters'],
      [
        { ...valid, text: 'a\0b' },
        'text must be a string without null characters',
      ],
      [{ ...valid, height: 0 }, 'height must be greater than 0'],
      [{ ...valid, width: -1 }, 'width must be greater than 0'],
      [{ ...valid, lineHeight: 0 }, 'lineHeight must be greater than 0'],
      [{ ...valid, align: 'center' }, 'align must be one of'],
      [
        { ...valid, anchor: [0, 1.01] },
        'anchor coordinates must be between 0 and 1',
      ],
      [{ ...valid, anchor: [NaN, 0] }, 'anchor[0] must be a finite number'],
      [{ ...valid, fontFamily: '' }, 'fontFamily must be a non-empty string'],
    ]
    for (const [input, message] of invalid) {
      try {
        validateEntity(input)
        throw new Error('expected validation to fail')
      } catch (error) {
        expect(error).toBeInstanceOf(CadEntityError)
        expect((error as Error).message).toContain(message)
      }
    }
  })

  it('uses alignment, line height, wrapping, and rotation for bounds', () => {
    const data: CadMTextData = {
      id: 'bounds',
      type: 'mtext',
      position: [100, 50],
      text: 'one two three\nlast',
      height: 10,
      width: 30,
      align: 'middle-center',
      lineHeight: 1.5,
    }
    const layout = getMTextLayout(data)
    expect(layout.lineCount).toBe(4)
    expect(layout.width).toBe(30)
    expect(layout.height).toBe(60)
    expect(getEntityBounds(data)).toEqual({
      minX: 85,
      minY: 20,
      maxX: 115,
      maxY: 80,
    })

    const rotated: CadMTextData = { ...data, rotation: 90 }
    expect(getEntityBounds(rotated)).toEqual({
      minX: 70,
      minY: 35,
      maxX: 130,
      maxY: 65,
    })
    expect(getSceneBounds([data])).toEqual(getEntityBounds(data))
  })

  it('hits the rotated text box and treats it as crossing-selected area', () => {
    const text: CadMTextData = {
      id: 'hit',
      type: 'mtext',
      position: [0, 0],
      text: 'LABEL',
      height: 10,
      width: 40,
      rotation: 90,
      align: 'middle-center',
    }
    expect(hitTestEntity(text, [0, 10], 0)).toBe(true)
    expect(hitTestEntity(text, [20, 0], 0.1)).toBe(false)
    expect(
      matchEntitiesInBox(
        [text],
        { minX: -1, minY: 2, maxX: 1, maxY: 3 },
        'crossing',
      ),
    ).toEqual(['hit'])
    expect(
      matchEntitiesInBox(
        [text],
        { minX: -20, minY: -20, maxX: 20, maxY: 20 },
        'window',
      ),
    ).toEqual(['hit'])
  })
})

describe('MTEXT documents', () => {
  it('preserves a custom attachment through layout, cloning, and document serialization', () => {
    const text = makeMText()
    text.anchor = [0.25, 0.75]
    text.rotation = 90
    const data = text.toObject()
    const layout = getMTextLayout(data)
    expect(layout.unrotatedMinX).toBe(5.5)
    expect(layout.unrotatedMaxY).toBe(29)
    expectPoint(layout.corners[3], [1, 15.5])
    expectPoint(text.position, [10, 20])
    expect(text.element.textAlign).toBe('center')
    expect(text.element.verticalAlign).toBe('middle')
    expect(text.clone().anchor).toEqual([0.25, 0.75])
    const cloned = cloneCadEntity(data) as CadMTextData
    expect(cloned.anchor).toEqual(data.anchor)
    expect(cloned.anchor).not.toBe(data.anchor)
    const document = normalizeCadDocument({
      format: 'cad-canvas',
      version: 1,
      entities: [data],
    })
    const restored = normalizeCadDocument(
      JSON.parse(serializeCadDocument(document)),
    )
    expect(restored.entities[0]).toMatchObject({ anchor: [0.25, 0.75] })
    text.anchor = undefined
    expect(getMTextLayout(text.toObject()).unrotatedMinX).toBe(1)
  })

  it('round-trips MTEXT in a strict document', () => {
    const document = normalizeCadDocument({
      format: 'cad-canvas',
      version: 1,
      entities: [makeMText().toObject()],
    })
    const serialized = serializeCadDocument(document)
    expect(serialized).toContain('"type": "mtext"')
    expect(JSON.parse(serialized).entities[0]).toMatchObject({
      type: 'mtext',
      position: [10, 20],
      text: 'hello\nworld',
    })
  })
})
