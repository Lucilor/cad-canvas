import { describe, expect, it } from 'bun:test'

import {
  CAD_COLOR_CONTRAST_THRESHOLD,
  adjustColorForBackground,
  adjustCssColorForBackground,
  getColorContrast,
  invertRgbColor,
  parseCssColor,
} from '../src/cad/color'
import { validateAutoInvertColor } from '../src/cad/validators'

const white = { r: 255, g: 255, b: 255 }
const black = { r: 0, g: 0, b: 0 }

describe('CSS color and contrast helpers', () => {
  it('parses common opaque CSS color formats', () => {
    expect(parseCssColor('#fff')).toEqual(white)
    expect(parseCssColor('#336699')).toEqual({ r: 51, g: 102, b: 153 })
    expect(parseCssColor('#123456ff')).toEqual({ r: 18, g: 52, b: 86 })
    expect(parseCssColor('#12345680')).toBeUndefined()
    expect(parseCssColor('rgb(10, 20, 30)')).toEqual({
      r: 10,
      g: 20,
      b: 30,
    })
    expect(parseCssColor('rgb(100% 0% 50% / 100%)')).toEqual({
      r: 255,
      g: 0,
      b: 127,
    })
    expect(parseCssColor('rgba(10, 20, 30, 0.5)')).toBeUndefined()
    expect(parseCssColor('hsl(0 100% 50%)')).toEqual({ r: 255, g: 0, b: 0 })
    expect(parseCssColor('white')).toEqual(white)
    expect(parseCssColor('not-a-color')).toBeUndefined()
    expect(parseCssColor('transparent')).toBeUndefined()
  })

  it('computes WCAG contrast ratios and RGB complements', () => {
    expect(getColorContrast(white, black)).toBeCloseTo(21, 5)
    expect(getColorContrast(white, white)).toBe(1)
    expect(CAD_COLOR_CONTRAST_THRESHOLD).toBe(1.2)
    expect(invertRgbColor({ r: 10, g: 20, b: 30 })).toEqual({
      r: 245,
      g: 235,
      b: 225,
    })
  })

  it('flips only colors that are too close to the background', () => {
    expect(adjustColorForBackground(black, white)).toBe(black)
    const nearWhite = { r: 245, g: 245, b: 245 }
    expect(adjustColorForBackground(nearWhite, white)).toEqual({
      r: 10,
      g: 10,
      b: 10,
    })
    expect(adjustColorForBackground(white, black)).toBe(white)
    expect(adjustColorForBackground(black, black)).toEqual(white)
  })

  it('falls back to a readable neutral when the complement is still too close', () => {
    const gray = { r: 128, g: 128, b: 128 }
    expect(adjustColorForBackground(gray, gray)).toEqual(black)
  })

  it('adjusts CSS strings while leaving unsupported and distinct colors untouched', () => {
    expect(adjustCssColorForBackground('#ffffff', white)).toBe('#000000')
    expect(adjustCssColorForBackground('#111827', white)).toBe('#111827')
    expect(adjustCssColorForBackground('none', white)).toBe('none')
    expect(adjustCssColorForBackground('var(--entity-color)', white)).toBe(
      'var(--entity-color)',
    )
    expect(adjustCssColorForBackground('rgba(255, 255, 255, 0.5)', white)).toBe(
      'rgba(255, 255, 255, 0.5)',
    )
  })

  it('supports a custom contrast threshold', () => {
    expect(adjustCssColorForBackground('#999999', white)).toBe('#999999')
    expect(adjustCssColorForBackground('#999999', white, 3)).toBe('#666666')
    expect(adjustCssColorForBackground('#111827', white, 20)).toBe('#000000')
  })

  it('adjusts against an explicit reference color instead of the background', () => {
    expect(adjustCssColorForBackground('#ffffff', white, 1.5)).toBe('#000000')
    expect(adjustCssColorForBackground('#ffffff', black, 1.5)).toBe('#ffffff')
    expect(adjustCssColorForBackground('#000000', black, 1.5)).toBe('#ffffff')
  })
})

describe('autoInvertColor option validation', () => {
  it('is disabled by default and can be enabled with the background as reference', () => {
    expect(validateAutoInvertColor(undefined, white)).toEqual({
      option: false,
      referenceRgb: undefined,
      threshold: CAD_COLOR_CONTRAST_THRESHOLD,
    })
    expect(validateAutoInvertColor(true, white)).toEqual({
      option: true,
      referenceRgb: white,
      threshold: CAD_COLOR_CONTRAST_THRESHOLD,
    })
    expect(validateAutoInvertColor(false, white)).toEqual({
      option: false,
      referenceRgb: undefined,
      threshold: CAD_COLOR_CONTRAST_THRESHOLD,
    })
  })

  it('accepts detailed reference color and threshold settings', () => {
    expect(
      validateAutoInvertColor(
        { referenceColor: ' #000000 ', threshold: 3 },
        white,
      ),
    ).toEqual({
      option: { referenceColor: '#000000', threshold: 3 },
      referenceRgb: black,
      threshold: 3,
    })
    expect(validateAutoInvertColor({ referenceColor: 'black' }, white)).toEqual(
      {
        option: { referenceColor: 'black' },
        referenceRgb: black,
        threshold: CAD_COLOR_CONTRAST_THRESHOLD,
      },
    )
    expect(validateAutoInvertColor({ threshold: 4.5 }, white)).toEqual({
      option: { threshold: 4.5 },
      referenceRgb: white,
      threshold: 4.5,
    })
    expect(validateAutoInvertColor({}, white)).toEqual({
      option: {},
      referenceRgb: white,
      threshold: CAD_COLOR_CONTRAST_THRESHOLD,
    })
  })

  it('rejects malformed detailed settings', () => {
    for (const value of [null, 1, 'true', []]) {
      expect(() => validateAutoInvertColor(value, white)).toThrow(
        'CadCanvas autoInvertColor: expected a boolean or an object',
      )
    }
    for (const referenceColor of ['', '   ', 'not-a-color', 'transparent', 1]) {
      expect(() => validateAutoInvertColor({ referenceColor }, white)).toThrow(
        'CadCanvas autoInvertColor.referenceColor',
      )
    }
    for (const threshold of [0, 0.99, -1, NaN, Infinity, '3']) {
      expect(() => validateAutoInvertColor({ threshold }, white)).toThrow(
        'CadCanvas autoInvertColor.threshold',
      )
    }
  })
})
