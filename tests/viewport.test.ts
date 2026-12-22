import { describe, expect, it } from 'bun:test'

import {
  MAX_CAD_ZOOM,
  MIN_CAD_ZOOM,
  cadPointToScreen,
  fitBoundsToViewport,
  normalizeCadZoom,
  screenPointToCad,
} from '../src/cad/viewport'

describe('CAD / screen coordinate conversion', () => {
  const viewport = { center: [100, 50] as [number, number], zoom: 2 }

  it('flips the Y axis between CAD space and CSS pixels', () => {
    expect(cadPointToScreen([150, 80], viewport, 800, 600)).toEqual({
      x: 500,
      y: 240,
    })
    expect(cadPointToScreen([100, 50], viewport, 800, 600)).toEqual({
      x: 400,
      y: 300,
    })
  })

  it('round-trips arbitrary points through screen space', () => {
    const point: [number, number] = [-35.25, 118.75]
    const screen = cadPointToScreen(point, viewport, 800, 600)
    const roundTripped = screenPointToCad(screen, viewport, 800, 600)

    expect(roundTripped[0]).toBeCloseTo(point[0], 10)
    expect(roundTripped[1]).toBeCloseTo(point[1], 10)
  })
})

describe('normalizeCadZoom', () => {
  it('clamps to the supported range', () => {
    expect(normalizeCadZoom(1)).toBe(1)
    expect(normalizeCadZoom(1e-9)).toBe(MIN_CAD_ZOOM)
    expect(normalizeCadZoom(1e9)).toBe(MAX_CAD_ZOOM)
  })

  it('rejects non-finite and non-positive values', () => {
    expect(() => normalizeCadZoom(0)).toThrow(RangeError)
    expect(() => normalizeCadZoom(-1)).toThrow(RangeError)
    expect(() => normalizeCadZoom(Number.NaN)).toThrow(RangeError)
    expect(() => normalizeCadZoom(Number.POSITIVE_INFINITY)).toThrow(RangeError)
  })
})

describe('fitBoundsToViewport', () => {
  it('returns null when there is nothing to fit', () => {
    expect(fitBoundsToViewport(null, 800, 600)).toBeNull()
  })

  it('centers the bounds and fits the limiting axis inside the padding', () => {
    const viewport = fitBoundsToViewport(
      { minX: 0, minY: 0, maxX: 100, maxY: 50 },
      500,
      500,
      25,
    )

    expect(viewport).toEqual({ center: [50, 25], zoom: 4.5 })
    const topLeft = cadPointToScreen([0, 50], viewport!, 500, 500)
    const bottomRight = cadPointToScreen([100, 0], viewport!, 500, 500)
    expect(topLeft.x).toBeCloseTo(25)
    expect(topLeft.y).toBeCloseTo(137.5)
    expect(bottomRight.x).toBeCloseTo(475)
    expect(bottomRight.y).toBeCloseTo(362.5)
  })

  it('fits a degenerate point or line without dividing by zero', () => {
    expect(
      fitBoundsToViewport(
        { minX: 10, minY: 10, maxX: 10, maxY: 10 },
        400,
        300,
        20,
      ),
    ).toEqual({ center: [10, 10], zoom: 1 })

    const line = fitBoundsToViewport(
      { minX: 0, minY: 5, maxX: 200, maxY: 5 },
      440,
      300,
      20,
    )
    expect(line?.zoom).toBe(2)
    expect(line?.center).toEqual([100, 5])
  })

  it('clamps padding on tiny canvases and rejects invalid dimensions', () => {
    const tiny = fitBoundsToViewport(
      { minX: 0, minY: 0, maxX: 1000, maxY: 1000 },
      10,
      10,
      100,
    )
    expect(tiny?.zoom).toBe(MIN_CAD_ZOOM)

    expect(() =>
      fitBoundsToViewport({ minX: 0, minY: 0, maxX: 10, maxY: 10 }, 0, 100),
    ).toThrow(RangeError)
    expect(() =>
      fitBoundsToViewport(
        { minX: 0, minY: 0, maxX: 10, maxY: 10 },
        100,
        100,
        -1,
      ),
    ).toThrow(RangeError)
  })

  it('caps the fitted zoom at the maximum supported zoom', () => {
    const viewport = fitBoundsToViewport(
      { minX: 0, minY: 0, maxX: 0.01, maxY: 0.01 },
      1000,
      1000,
      0,
    )
    expect(viewport?.zoom).toBe(MAX_CAD_ZOOM)
  })
})
