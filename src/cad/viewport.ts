import type { CadBounds } from './geometry'
import type { CadPoint, CadScreenPoint, CadViewport } from './types'

export const MIN_CAD_ZOOM = 0.01
export const MAX_CAD_ZOOM = 256

export function normalizeCadZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) {
    throw new RangeError('Viewport zoom must be a finite number greater than 0')
  }
  return Math.min(MAX_CAD_ZOOM, Math.max(MIN_CAD_ZOOM, zoom))
}

export function cadPointToScreen(
  point: CadPoint,
  viewport: CadViewport,
  width: number,
  height: number,
): CadScreenPoint {
  return {
    x: width / 2 + (point[0] - viewport.center[0]) * viewport.zoom,
    y: height / 2 - (point[1] - viewport.center[1]) * viewport.zoom,
  }
}

export function screenPointToCad(
  point: CadScreenPoint,
  viewport: CadViewport,
  width: number,
  height: number,
): CadPoint {
  return [
    viewport.center[0] + (point.x - width / 2) / viewport.zoom,
    viewport.center[1] - (point.y - height / 2) / viewport.zoom,
  ]
}

/**
 * Fits a CAD-space bounding box into a canvas of the given CSS-pixel size.
 * Padding is clamped on tiny canvases so a positive drawing area always remains.
 */
export function fitBoundsToViewport(
  bounds: CadBounds | null,
  width: number,
  height: number,
  padding = 32,
): CadViewport | null {
  if (!bounds) return null
  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isFinite(height) ||
    height <= 0
  ) {
    throw new RangeError(
      'Viewport dimensions must be finite numbers greater than 0',
    )
  }
  if (!Number.isFinite(padding) || padding < 0) {
    throw new RangeError(
      'Viewport padding must be a finite number greater than or equal to 0',
    )
  }

  const paddingX = Math.min(padding, Math.max(0, width / 2 - 0.5))
  const paddingY = Math.min(padding, Math.max(0, height / 2 - 0.5))
  const availableWidth = width - paddingX * 2
  const availableHeight = height - paddingY * 2
  const contentWidth = bounds.maxX - bounds.minX
  const contentHeight = bounds.maxY - bounds.minY

  const candidates: number[] = []
  if (contentWidth > 0) candidates.push(availableWidth / contentWidth)
  if (contentHeight > 0) candidates.push(availableHeight / contentHeight)

  const rawZoom = candidates.length > 0 ? Math.min(...candidates) : 1
  const zoom = Math.min(MAX_CAD_ZOOM, Math.max(MIN_CAD_ZOOM, rawZoom))

  return {
    center: [(bounds.minX + bounds.maxX) / 2, (bounds.minY + bounds.maxY) / 2],
    zoom,
  }
}
