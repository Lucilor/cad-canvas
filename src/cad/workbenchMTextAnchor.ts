import type { CadPoint } from './types'

const GRID = [0, 0.5, 1] as const
const SNAP_POINTS: CadPoint[] = GRID.flatMap((y) =>
  GRID.map((x): CadPoint => [x, y]),
)
const SNAP_RADIUS = 10
const clamp = (value: number) => Math.min(1, Math.max(0, value))
const percent = (value: number) => String(Number((value * 100).toFixed(10)))
const equal = (a: CadPoint, b: CadPoint) => a[0] === b[0] && a[1] === b[1]

export function createMTextAnchorEditor(
  doc: Document,
  id: string,
  initial: CadPoint,
  editable: boolean,
  text: { title: string; hint: string; handle: string },
  onCommit: (point: CadPoint) => boolean,
) {
  const node = doc.createElement('fieldset')
  node.className = 'cad-mtext-anchor'
  const legend = doc.createElement('legend')
  legend.textContent = text.title
  const hint = doc.createElement('div')
  hint.className = 'cad-inspector-hint'
  hint.id = `${id}-hint`
  hint.textContent = text.hint

  const preview = doc.createElement('button')
  preview.className = 'cad-mtext-anchor-preview'
  preview.name = 'anchor-preview'
  preview.type = 'button'
  preview.disabled = !editable
  preview.setAttribute('aria-label', text.handle)
  preview.setAttribute('aria-describedby', hint.id)
  const track = doc.createElement('span')
  track.className = 'cad-mtext-anchor-track'
  track.setAttribute('aria-hidden', 'true')
  function place(el: HTMLElement, x: number, y: number) {
    el.style.left = `${percent(x)}%`
    el.style.top = `${percent(y)}%`
  }
  for (const [x, y] of SNAP_POINTS) {
    const dot = doc.createElement('span')
    dot.className = 'cad-mtext-anchor-dot'
    place(dot, x, y)
    track.append(dot)
  }
  const marker = doc.createElement('span')
  marker.className = 'cad-mtext-anchor-marker'
  track.append(marker)
  preview.append(track)

  const fields = doc.createElement('div')
  fields.className = 'cad-mtext-anchor-coordinates'
  const inputs = (['X', 'Y'] as const).map((axis, index) => {
    const label = doc.createElement('label')
    label.textContent = axis
    const input = doc.createElement('input')
    input.type = 'number'
    input.name = `anchor-${axis.toLowerCase()}`
    input.id = `${id}-${input.name}`
    label.htmlFor = input.id
    input.min = '0'
    input.max = '1'
    input.step = 'any'
    input.required = true
    input.readOnly = !editable
    input.setAttribute('aria-describedby', hint.id)
    fields.append(label)
    label.append(input)
    function commitInput() {
      if (!editable || input.value === String(current[index])) return
      const value = input.valueAsNumber
      if (
        input.value === '' ||
        !Number.isFinite(value) ||
        value < 0 ||
        value > 1
      ) {
        input.setAttribute('aria-invalid', 'true')
        input.reportValidity()
        return
      }
      const next: CadPoint = [...current]
      next[index] = value
      commit(next)
    }
    input.addEventListener('change', commitInput)
    input.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229)
        return
      event.preventDefault()
      commitInput()
    })
    input.addEventListener('input', () => input.removeAttribute('aria-invalid'))
    return input
  })
  node.append(legend, preview, fields, hint)

  let current = initial
  let drag:
    | {
        id: number
        x: number
        y: number
        offsetX: number
        offsetY: number
        moved: boolean
        onMarker: boolean
      }
    | undefined
  function render(point: CadPoint) {
    place(marker, ...point)
    inputs.forEach((input, axis) => {
      input.value = String(point[axis])
      input.removeAttribute('aria-invalid')
    })
  }
  render(current)

  function commit(point: CadPoint) {
    if (!equal(point, current) && onCommit(point)) current = point
    render(current)
  }

  function position(event: PointerEvent): CadPoint {
    const { left, top, width, height } = track.getBoundingClientRect()
    if (width <= 0 || height <= 0 || !drag) return current
    const x = event.clientX - left - drag.offsetX
    const y = event.clientY - top - drag.offsetY
    const clamped: CadPoint = [clamp(x / width), clamp(y / height)]
    let nearest: CadPoint | undefined
    let distance = SNAP_RADIUS
    for (const point of SNAP_POINTS) {
      const gap = Math.hypot(point[0] * width - x, point[1] * height - y)
      if (gap <= distance && (!nearest || gap < distance)) {
        nearest = point
        distance = gap
      }
    }
    return nearest ? [...nearest] : clamped
  }

  function clearDrag() {
    if (!drag) return
    const { id: pointerId } = drag
    drag = undefined
    preview.removeAttribute('data-dragging')
    if (preview.hasPointerCapture(pointerId))
      preview.releasePointerCapture(pointerId)
  }
  function cancel() {
    if (!drag) return
    clearDrag()
    render(current)
  }

  if (editable) {
    preview.addEventListener('pointerdown', (event) => {
      if (drag || event.button !== 0) return
      // Finish a pending numeric edit before taking the drag snapshot.
      preview.focus({ preventScroll: true })
      const { left, top, width, height } = track.getBoundingClientRect()
      const dx = event.clientX - (left + current[0] * width)
      const dy = event.clientY - (top + current[1] * height)
      const onMarker = Math.hypot(dx, dy) <= SNAP_RADIUS
      drag = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        offsetX: onMarker ? dx : 0,
        offsetY: onMarker ? dy : 0,
        moved: false,
        onMarker,
      }
      preview.setPointerCapture(event.pointerId)
      preview.setAttribute('data-dragging', '')
      if (!onMarker) render(position(event))
    })
    preview.addEventListener('pointermove', (event) => {
      if (!drag || drag.id !== event.pointerId) return
      drag.moved ||=
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 3
      if (drag.moved || !drag.onMarker) render(position(event))
    })
    preview.addEventListener('pointerup', (event) => {
      if (!drag || drag.id !== event.pointerId) return
      const changed =
        !drag.onMarker ||
        drag.moved ||
        Math.hypot(event.clientX - drag.x, event.clientY - drag.y) >= 3
      const point = changed ? position(event) : current
      clearDrag()
      commit(point)
    })
    for (const type of ['pointercancel', 'lostpointercapture'] as const)
      preview.addEventListener(type, (event) => {
        if (drag?.id === event.pointerId) cancel()
      })
    preview.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && drag) {
        event.preventDefault()
        event.stopPropagation()
        cancel()
        return
      }
      const step = event.shiftKey ? 0.1 : 0.01
      const [x, y] = current
      let next: CadPoint
      switch (event.key) {
        case 'ArrowLeft':
          next = [x - step, y]
          break
        case 'ArrowRight':
          next = [x + step, y]
          break
        case 'ArrowUp':
          next = [x, y - step]
          break
        case 'ArrowDown':
          next = [x, y + step]
          break
        default:
          return
      }
      event.preventDefault()
      if (!drag) commit([clamp(next[0]), clamp(next[1])])
    })
  }

  return {
    node,
    sync(point: CadPoint) {
      if (equal(point, current)) return
      clearDrag()
      current = point
      render(current)
    },
  }
}
