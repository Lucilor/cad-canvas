import { expect, test } from 'bun:test'
import { normalizeCommonColors } from '../src/cad/workbenchColorPicker'

test('common colors preserve order and distinguish ACI from true color', () => {
  const palette = [1, '#F00', { r: 255, g: 0, b: 0 }, 1, 17]
  const normalized = normalizeCommonColors(palette)
  palette.push(42)
  expect(normalized).toEqual([1, '#ff0000', 17])
  expect(normalizeCommonColors()).toContain(7)
  expect(normalizeCommonColors([])).toEqual([])
})

test('common colors reject inheritance and out-of-range values', () => {
  for (const value of [0, 256, 257, 'ByLayer', 'ByBlock', '#ggg']) {
    expect(() => normalizeCommonColors([value])).toThrow()
  }
})
