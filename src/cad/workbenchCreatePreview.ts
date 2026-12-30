import type { CadCanvas } from './CadCanvas'
import { resolveCadDimensionStyle } from './dimensionStyles'
import { getArcSweep, getDimensionLayout, getMTextLayout } from './geometry'
import type { CadEntityInput, CadPoint } from './types'
import type { CadCreateTool } from './workbenchCreateGeometry'

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg'
const DEG_TO_RAD = Math.PI / 180

/** Draws transient geometry, leaving the SVG overlay itself to the workbench. */
export function renderCadCreatePreview(
  svg: SVGSVGElement | SVGGElement,
  canvas: Pick<CadCanvas, 'cadToScreen' | 'getViewport' | 'getDimensionStyle'>,
  tool: CadCreateTool,
  points: readonly CadPoint[],
  entity: CadEntityInput | undefined,
  snapped: boolean,
): void {
  const document = svg.ownerDocument
  const fragment = document.createDocumentFragment()
  const toScreen = (point: CadPoint) => canvas.cadToScreen(point)
  const screenCoords = (point: CadPoint) => {
    const { x, y } = toScreen(point)
    return `${x},${y}`
  }
  const zoom = canvas.getViewport().zoom

  function append<K extends keyof SVGElementTagNameMap>(
    tag: K,
    attributes: Record<string, string | number>,
  ): SVGElementTagNameMap[K] {
    const element = document.createElementNS(SVG_NAMESPACE, tag)
    for (const [key, value] of Object.entries(attributes)) {
      element.setAttribute(key, String(value))
    }
    fragment.append(element)
    return element
  }

  function drawPoints(vertices: readonly CadPoint[], closed = false): void {
    if (vertices.length < 2) return
    if (vertices.length === 2 && !closed) {
      const start = toScreen(vertices[0])
      const end = toScreen(vertices[1])
      append('line', { x1: start.x, y1: start.y, x2: end.x, y2: end.y })
      return
    }
    append(closed ? 'polygon' : 'polyline', {
      points: vertices.map(screenCoords).join(' '),
      fill: 'none',
    })
  }

  function drawCircle(center: CadPoint, radius: number): void {
    const { x, y } = toScreen(center)
    append('circle', { cx: x, cy: y, r: radius * zoom, fill: 'none' })
  }

  function drawText(
    position: CadPoint,
    text: string,
    height: number,
    rotation: number,
    fontFamily: string | undefined,
    anchor: 'start' | 'middle' = 'start',
    lineHeight = 1.2,
  ): void {
    const { x, y } = toScreen(position)
    const fontSize = height * zoom
    const element = append('text', {
      x,
      y,
      'font-size': fontSize,
      'text-anchor': anchor,
      'dominant-baseline': anchor === 'middle' ? 'central' : 'hanging',
      fill: 'currentColor',
      stroke: 'none',
      transform: `rotate(${-rotation} ${x} ${y})`,
      ...(fontFamily === undefined ? {} : { 'font-family': fontFamily }),
    })
    for (const [index, line] of text.split(/\r\n?|\n/).entries()) {
      const span = document.createElementNS(SVG_NAMESPACE, 'tspan')
      span.setAttribute('x', String(x))
      span.setAttribute('y', String(y + index * fontSize * lineHeight))
      span.textContent = line
      element.append(span)
    }
  }

  const data = entity && 'toObject' in entity ? entity.toObject() : entity
  switch (data?.type) {
    case 'line':
      drawPoints([data.start, data.end])
      break
    case 'polyline':
    case 'spline':
      drawPoints(data.points, data.closed)
      break
    case 'circle':
      drawCircle(data.center, data.radius)
      break
    case 'ellipse': {
      const { x, y } = toScreen(data.center)
      append('ellipse', {
        cx: x,
        cy: y,
        rx: data.radiusX * zoom,
        ry: data.radiusY * zoom,
        transform: `rotate(${-(data.rotation ?? 0)} ${x} ${y})`,
        fill: 'none',
      })
      break
    }
    case 'arc': {
      const sweep = getArcSweep(data.startAngle, data.endAngle)
      if (sweep === 360) {
        drawCircle(data.center, data.radius)
        break
      }
      const atAngle = (angle: number): CadPoint => [
        data.center[0] + data.radius * Math.cos(angle * DEG_TO_RAD),
        data.center[1] + data.radius * Math.sin(angle * DEG_TO_RAD),
      ]
      const r = data.radius * zoom
      // SVG Y grows down, so a positive CAD sweep uses SVG's counterclockwise flag.
      const start = screenCoords(atAngle(data.startAngle))
      const end = screenCoords(atAngle(data.endAngle))
      append('path', {
        d: `M ${start} A ${r} ${r} 0 ${sweep > 180 ? 1 : 0} 0 ${end}`,
        fill: 'none',
      })
      break
    }
    case 'dimension': {
      const style =
        data.dimensionStyleId === undefined
          ? undefined
          : canvas.getDimensionStyle(data.dimensionStyleId)
      const layout = getDimensionLayout(
        resolveCadDimensionStyle({ ...data, id: data.id ?? '' }, style),
      )
      drawPoints(layout.dimensionLine)
      for (const line of layout.extensionLines) drawPoints(line)
      for (const arrow of layout.arrows) drawPoints(arrow.points, arrow.closed)
      const { position, value, height, rotation, lineHeight } = layout.text
      drawText(
        position,
        value,
        height,
        rotation,
        undefined,
        'middle',
        lineHeight,
      )
      break
    }
    case 'mtext': {
      const layout = getMTextLayout({ ...data, id: data.id ?? '' })
      if (data.width !== undefined) {
        // The outline preserves the placement box even when wrapping is active.
        drawPoints(layout.corners, true)
      } else {
        drawText(
          layout.corners[3],
          data.text,
          data.height,
          data.rotation ?? 0,
          data.fontFamily,
          'start',
          data.lineHeight,
        )
      }
      break
    }
    default:
      drawPoints(points)
      break
  }

  const last = points[points.length - 1]
  if (last !== undefined) {
    const { x, y } = toScreen(last)
    if (snapped) {
      append('rect', {
        x: x - 4,
        y: y - 4,
        width: 8,
        height: 8,
        fill: 'none',
        'stroke-dasharray': 'none',
        'data-cad-create-marker': 'snap',
      })
    } else if (points.length === 1 || tool === 'text') {
      append('circle', {
        cx: x,
        cy: y,
        r: 2.5,
        fill: 'currentColor',
        stroke: 'none',
        'data-cad-create-marker': 'point',
      })
    }
  }
  svg.replaceChildren(fragment)
}
