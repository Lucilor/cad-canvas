import { expect, test } from 'bun:test'
import { MAX_CAD_ZOOM, MIN_CAD_ZOOM } from '../src/cad/viewport'
import { cadSliderToZoom, cadZoomToSlider } from '../src/cad/workbenchStatus'

test('status zoom slider covers the full CAD zoom range logarithmically', () => {
  const min = cadZoomToSlider(MIN_CAD_ZOOM)
  const max = cadZoomToSlider(MAX_CAD_ZOOM)
  expect(cadSliderToZoom(min)).toBe(MIN_CAD_ZOOM)
  expect(cadSliderToZoom(max)).toBe(MAX_CAD_ZOOM)
  expect(cadSliderToZoom((min + max) / 2)).toBeCloseTo(
    Math.sqrt(MIN_CAD_ZOOM * MAX_CAD_ZOOM),
  )
  for (let i = min; i <= max; i += 10) {
    expect(cadZoomToSlider(cadSliderToZoom(i))).toBe(i)
  }
})
