import { describe, expect, it } from 'bun:test'

import {
  CAD_ACI_RGB,
  CAD_COLOR_BY_BLOCK,
  CAD_COLOR_BY_LAYER,
  aciToRgb,
  parseCadColor,
  parseLayerColor,
  resolveCadColor,
  rgbToAci,
  rgbToHex,
  serializeCadColor,
} from '../src/cad/color'

describe('ACI palette and RGB conversion', () => {
  it('exposes the canonical 256-entry ACI palette', () => {
    expect(CAD_ACI_RGB).toHaveLength(256)
    expect(aciToRgb(1)).toEqual({ r: 255, g: 0, b: 0 })
    expect(aciToRgb(3)).toEqual({ r: 0, g: 255, b: 0 })
    expect(aciToRgb(7)).toEqual({ r: 255, g: 255, b: 255 })
    expect(aciToRgb(250)).toEqual({ r: 51, g: 51, b: 51 })
    expect(aciToRgb(255)).toEqual({ r: 255, g: 255, b: 255 })
    expect(() => aciToRgb(0)).toThrow('ByBlock')
    expect(() => aciToRgb(256)).toThrow('ByLayer')
    expect(() => aciToRgb(1.5)).toThrow(TypeError)
    expect(() => aciToRgb(257)).toThrow(RangeError)
  })

  it('maps RGB colors to the nearest ACI index, using the lowest index on ties', () => {
    expect(rgbToAci(255, 0, 0)).toBe(1)
    expect(rgbToAci({ r: 254, g: 0, b: 0 })).toBe(1)
    expect(rgbToAci('#ffffff')).toBe(7)
    expect(rgbToAci('#808080')).toBe(8)
    expect(rgbToAci('#333333')).toBe(250)
    // ACI has no pure black; the darkest canonical entry is the nearest match.
    expect(rgbToAci(0, 0, 0)).toBe(18)
    expect(rgbToAci({ r: 0, g: 0, b: 255 })).toBe(5)
    expect(() => rgbToAci('#ByLayer' as string)).toThrow(TypeError)
    expect(() => rgbToAci(1, 2, 3.5)).toThrow(RangeError)
  })

  it('formats RGB and hex inputs as lowercase hex strings', () => {
    expect(rgbToHex({ r: 255, g: 0, b: 0 })).toBe('#ff0000')
    expect(rgbToHex(0, 128, 255)).toBe('#0080ff')
    expect(rgbToHex('#ABC')).toBe('#aabbcc')
    expect(() => rgbToHex('ByLayer')).toThrow(RangeError)
    expect(() => rgbToHex(999, 0, 0)).toThrow(RangeError)
  })

  it('serializes CAD colors as ACI indices or lowercase six-digit hex', () => {
    expect(CAD_COLOR_BY_BLOCK).toBe(0)
    expect(CAD_COLOR_BY_LAYER).toBe(256)
    expect(serializeCadColor(0)).toBe(0)
    expect(serializeCadColor(1)).toBe(1)
    expect(serializeCadColor(256)).toBe(256)
    expect(serializeCadColor('ByBlock')).toBe(0)
    expect(serializeCadColor(' bylayer ')).toBe(256)
    expect(serializeCadColor('#AbC')).toBe('#aabbcc')
    expect(serializeCadColor('#336699')).toBe('#336699')
    expect(serializeCadColor({ r: 0, g: 0, b: 0 })).toBe('#000000')
    expect(serializeCadColor({ r: 255, g: 128, b: 0 })).toBe('#ff8000')
    expect(() => serializeCadColor('red')).toThrow(TypeError)
    expect(() => serializeCadColor(257)).toThrow(RangeError)
  })
})

describe('CAD color validation and resolution', () => {
  it('normalizes ACI indices, keywords, hex strings, and RGB objects', () => {
    expect(parseCadColor(1)).toBe(1)
    expect(parseCadColor(0)).toBe(CAD_COLOR_BY_BLOCK)
    expect(parseCadColor(256)).toBe(CAD_COLOR_BY_LAYER)
    expect(parseCadColor('ByLayer')).toBe(CAD_COLOR_BY_LAYER)
    expect(parseCadColor(' byblock ')).toBe(CAD_COLOR_BY_BLOCK)
    expect(parseCadColor('#f80')).toEqual({ r: 255, g: 136, b: 0 })
    expect(parseCadColor('#336699')).toEqual({ r: 51, g: 102, b: 153 })
    const rgb = parseCadColor({ r: 10, g: 20, b: 30 })
    expect(rgb).toEqual({ r: 10, g: 20, b: 30 })
    expect(Object.isFrozen(rgb)).toBe(true)
  })

  it('rejects malformed or out-of-range colors', () => {
    expect(() => parseCadColor(257)).toThrow(RangeError)
    expect(() => parseCadColor(-1)).toThrow(RangeError)
    expect(() => parseCadColor(1.5)).toThrow(RangeError)
    expect(() => parseCadColor('#abcd')).toThrow(TypeError)
    expect(() => parseCadColor('red')).toThrow(TypeError)
    expect(() => parseCadColor({ r: 256, g: 0, b: 0 })).toThrow(RangeError)
    expect(() => parseCadColor({ r: 0, g: Number.NaN, b: 0 })).toThrow(
      TypeError,
    )
    expect(() => parseCadColor(null)).toThrow(TypeError)
  })

  it('only allows concrete colors on layers', () => {
    expect(parseLayerColor(1)).toBe(1)
    expect(parseLayerColor('#123456')).toEqual({ r: 18, g: 52, b: 86 })
    expect(() => parseLayerColor('ByLayer')).toThrow(RangeError)
    expect(() => parseLayerColor('ByBlock')).toThrow(RangeError)
    expect(() => parseLayerColor(0)).toThrow(RangeError)
    expect(() => parseLayerColor(256)).toThrow(RangeError)
  })

  it('resolves ByLayer and ByBlock against the supplied context', () => {
    const layer = { r: 18, g: 52, b: 86 }
    expect(resolveCadColor('ByLayer', { layerColor: 1 })).toEqual({
      r: 255,
      g: 0,
      b: 0,
    })
    expect(resolveCadColor(3, {})).toEqual({ r: 0, g: 255, b: 0 })
    expect(() => resolveCadColor('rgb' as string, {})).toThrow(TypeError)
    expect(resolveCadColor('#123456', { layerColor: 1 })).toEqual(layer)
    expect(resolveCadColor('ByBlock', { blockColor: 3 })).toEqual({
      r: 0,
      g: 255,
      b: 0,
    })
    expect(
      resolveCadColor('ByBlock', { blockColor: 'ByLayer', layerColor: layer }),
    ).toEqual(layer)
    expect(resolveCadColor('ByLayer')).toEqual({ r: 255, g: 255, b: 255 })
    expect(resolveCadColor('ByBlock')).toEqual({ r: 255, g: 255, b: 255 })
  })
})
