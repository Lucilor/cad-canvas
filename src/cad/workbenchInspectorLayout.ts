import type { CadWorkbenchLocale } from './workbenchLocale'

type InspectorRect = { x: number; y: number; width: number; height: number }
type FloatingInspector = InspectorRect & { mode: 'floating' }
export type CadInspectorDockSide = 'left' | 'right'
type DockedInspector = {
  mode: 'docked'
  side?: CadInspectorDockSide
  width?: number
}

/** Inspector placement in CSS pixels. A docked layout without a width uses the theme default. */
export type CadInspectorLayout = DockedInspector | FloatingInspector

export interface CadInspectorLayoutOptions {
  initial?: CadInspectorLayout
  onChange?: (layout: CadInspectorLayout) => void
}

const defaultDockSide: CadInspectorDockSide = 'right'

export function normalizeCadInspectorLayout(
  value: unknown,
): CadInspectorLayout | undefined {
  if (typeof value !== 'object' || value === null || !('mode' in value)) return
  if (value.mode === 'docked') {
    const side = 'side' in value ? value.side : undefined
    const width = 'width' in value ? value.width : undefined
    if (side !== undefined && side !== 'left' && side !== 'right') return
    if (width === undefined)
      return { mode: 'docked', side: side ?? defaultDockSide }
    if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0)
      return
    return { mode: 'docked', side: side ?? defaultDockSide, width }
  }
  if (value.mode !== 'floating') return
  const { x, y, width, height } = value as Partial<InspectorRect>
  if (
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    typeof y !== 'number' ||
    !Number.isFinite(y) ||
    typeof width !== 'number' ||
    !Number.isFinite(width) ||
    width <= 0 ||
    typeof height !== 'number' ||
    !Number.isFinite(height) ||
    height <= 0
  )
    return
  return { mode: 'floating', x, y, width, height }
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

const minWidth = 196
const minHeight = 144
const minDrawingWidth = 120

function clampDockWidth(width: number, available: number) {
  // Leave room for the drawing, even in compact workbenches.
  const maxWidth = available - Math.min(minDrawingWidth, available / 2)
  return clamp(width, Math.min(minWidth, maxWidth), maxWidth)
}

export function clampFloatingInspector(
  rect: FloatingInspector,
  area: InspectorRect,
): FloatingInspector {
  const width = clamp(rect.width, Math.min(minWidth, area.width), area.width)
  const height = clamp(
    rect.height,
    Math.min(minHeight, area.height),
    area.height,
  )
  return {
    mode: 'floating',
    x: clamp(rect.x, area.x, area.x + area.width - width),
    y: clamp(rect.y, area.y, area.y + area.height - height),
    width,
    height,
  }
}

function sameLayout(a: CadInspectorLayout, b: CadInspectorLayout): boolean {
  return a.mode === 'docked'
    ? b.mode === 'docked' &&
        (a.side ?? defaultDockSide) === (b.side ?? defaultDockSide) &&
        a.width === b.width
    : b.mode === 'floating' &&
        a.x === b.x &&
        a.y === b.y &&
        a.width === b.width &&
        a.height === b.height
}

const labels = {
  en: {
    title: 'Properties',
    move: 'Move properties panel. Drag or use arrow keys.',
    dockLeft: 'Dock properties panel on the left',
    dockRight: 'Dock properties panel on the right',
    moved: 'Properties panel moved.',
    resized: 'Properties panel resized.',
    dockedLeft: 'Properties panel docked on the left.',
    dockedRight: 'Properties panel docked on the right.',
  },
  'zh-CN': {
    title: '属性',
    move: '拖动或使用方向键移动属性面板。',
    dockLeft: '将属性面板停靠在左侧',
    dockRight: '将属性面板停靠在右侧',
    moved: '属性面板已移动。',
    resized: '属性面板大小已调整。',
    dockedLeft: '属性面板已停靠在左侧。',
    dockedRight: '属性面板已停靠在右侧。',
  },
} as const

const directions = [
  { key: 'ArrowLeft', x: -1, y: 0 },
  { key: 'ArrowRight', x: 1, y: 0 },
  { key: 'ArrowUp', x: 0, y: -1 },
  { key: 'ArrowDown', x: 0, y: 1 },
] as const

type Operation = 'move' | 'resize'
type Point = { x: number; y: number }
const resizeEdges = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  top: { x: 0, y: -1 },
  bottom: { x: 0, y: 1 },
} as const
const bottomRight = { x: 1, y: 1 }
const dockWidthProperty = '--cad-inspector-resized-width'

/** Keeps the inspector inside the drawing row without reserving a floating grid column. */
export function mountCadInspectorLayout(
  shell: HTMLElement,
  drawing: HTMLElement,
  inspector: HTMLElement,
  options?: CadInspectorLayoutOptions,
) {
  const document = inspector.ownerDocument
  const listeners = new AbortController()
  const { signal } = listeners
  let locale: CadWorkbenchLocale = 'en'
  let desired: CadInspectorLayout = normalizeCadInspectorLayout(
    options?.initial,
  ) ?? { mode: 'docked', side: defaultDockSide }
  let gesture:
    | {
        id: number
        handle: HTMLElement
        kind: Operation
        origin: Point
        start: CadInspectorLayout
        moved: boolean
        preview?: CadInspectorLayout
      }
    | undefined

  const button = (className: string, text: string) => {
    const element = document.createElement('button')
    element.type = 'button'
    element.className = className
    element.textContent = text
    return element
  }
  const header = document.createElement('div')
  header.className = 'cad-inspector-layout-header'
  const move = document.createElement('div')
  move.className = 'cad-inspector-move'
  move.tabIndex = 0
  move.setAttribute('role', 'group')
  move.setAttribute(
    'aria-keyshortcuts',
    'ArrowLeft ArrowRight ArrowUp ArrowDown',
  )
  const dockLeft = button('cad-inspector-dock', '⇤')
  const dockRight = button('cad-inspector-dock', '⇥')
  dockLeft.addEventListener('click', () => dock('left'), { signal })
  dockRight.addEventListener('click', () => dock('right'), { signal })
  header.append(move, dockLeft, dockRight)

  const body = document.createElement('div')
  body.className = 'cad-inspector-scroll'
  const live = document.createElement('span')
  live.className = 'cad-inspector-layout-live'
  live.setAttribute('role', 'status')
  const edges = Object.entries(resizeEdges).map(([name, direction]) => {
    const handle = document.createElement('div')
    handle.className = 'cad-inspector-resize-edge'
    handle.setAttribute('data-edge', name)
    handle.setAttribute('aria-hidden', 'true')
    return { handle, direction }
  })
  inspector.append(header, body, ...edges.map(({ handle }) => handle), live)

  function setLocale(next: CadWorkbenchLocale) {
    locale = next
    const text = labels[locale]
    inspector.setAttribute('aria-label', text.title)
    move.textContent = text.title
    for (const [element, label] of [
      [move, text.move],
      [dockLeft, text.dockLeft],
      [dockRight, text.dockRight],
    ] as const) {
      element.setAttribute('aria-label', label)
      element.title = label
    }
  }

  function readArea(): InspectorRect | undefined {
    const x = 0
    const y = drawing.offsetTop
    const width = shell.clientWidth
    const height = Math.min(drawing.offsetHeight, shell.clientHeight - y)
    if (width > 0 && height > 0) return { x, y, width, height }
  }

  function readScale(rect: DOMRect) {
    return {
      x: rect.width / shell.clientWidth || 1,
      y: rect.height / shell.clientHeight || 1,
    }
  }

  function pointerPoint(event: PointerEvent): Point {
    const rect = shell.getBoundingClientRect()
    const scale = readScale(rect)
    return {
      x: (event.clientX - rect.left) / scale.x,
      y: (event.clientY - rect.top) / scale.y,
    }
  }

  function render() {
    const layout = gesture?.preview ?? desired
    const floating = layout.mode === 'floating'
    shell.toggleAttribute('data-inspector-floating', floating)
    const side = floating ? undefined : (layout.side ?? defaultDockSide)
    shell.toggleAttribute('data-inspector-dock-left', side === 'left')
    dockLeft.setAttribute('aria-pressed', String(side === 'left'))
    dockRight.setAttribute('aria-pressed', String(side === 'right'))
    // Only the edge shared with the drawing can resize a docked panel.
    for (const { handle, direction } of edges) {
      handle.hidden = !floating && direction.x !== (side === 'left' ? 1 : -1)
    }
    if (!floating && layout.width !== undefined && shell.clientWidth > 0) {
      shell.style.setProperty(
        dockWidthProperty,
        `${clampDockWidth(layout.width, shell.clientWidth)}px`,
      )
    } else {
      shell.style.removeProperty(dockWidthProperty)
    }
    const area = floating ? readArea() : undefined
    if (floating && area) {
      const rect = clampFloatingInspector(layout, area)
      inspector.style.left = `${rect.x}px`
      inspector.style.top = `${rect.y}px`
      inspector.style.width = `${rect.width}px`
      inspector.style.height = `${rect.height}px`
    } else {
      for (const property of ['left', 'top', 'width', 'height'])
        inspector.style.removeProperty(property)
    }
  }

  function startLayout(
    area: InspectorRect,
    kind: Operation,
  ): CadInspectorLayout {
    if (desired.mode === 'floating')
      return clampFloatingInspector(desired, area)
    const shellRect = shell.getBoundingClientRect()
    const scale = readScale(shellRect)
    const panelRect = inspector.getBoundingClientRect()
    const width = panelRect.width / scale.x
    if (kind === 'resize') return { ...desired, width }
    // The dock fills the row; give the floated panel room to move vertically.
    return clampFloatingInspector(
      {
        mode: 'floating',
        x: (panelRect.left - shellRect.left) / scale.x,
        y: (panelRect.top - shellRect.top) / scale.y,
        width,
        height: Math.min(panelRect.height / scale.y, area.height * 0.75, 480),
      },
      area,
    )
  }

  function updateLayout(
    start: CadInspectorLayout,
    kind: Operation,
    dx: number,
    dy: number,
    area: InspectorRect,
    edge: Point = bottomRight,
  ): CadInspectorLayout {
    if (start.mode === 'docked') {
      if (!dx || start.width === undefined) return start
      const width = clampDockWidth(start.width + dx * edge.x, area.width)
      return { ...start, width }
    }
    const rect = clampFloatingInspector(start, area)
    if (kind === 'move')
      return clampFloatingInspector(
        { ...rect, x: rect.x + dx, y: rect.y + dy },
        area,
      )
    // Resize only the selected edges and hold their opposites in place.
    const availableWidth =
      edge.x < 0 ? rect.x + rect.width - area.x : area.x + area.width - rect.x
    const availableHeight =
      edge.y < 0 ? rect.y + rect.height - area.y : area.y + area.height - rect.y
    const width = clamp(
      rect.width + dx * edge.x,
      Math.min(minWidth, availableWidth),
      availableWidth,
    )
    const height = clamp(
      rect.height + dy * edge.y,
      Math.min(minHeight, availableHeight),
      availableHeight,
    )
    return {
      ...rect,
      x: edge.x < 0 ? rect.x + rect.width - width : rect.x,
      y: edge.y < 0 ? rect.y + rect.height - height : rect.y,
      width,
      height,
    }
  }

  function commit(
    next: CadInspectorLayout,
    announcement: 'moved' | 'resized' | 'dockedLeft' | 'dockedRight',
  ) {
    const area = desired.mode === 'floating' ? readArea() : undefined
    const previous =
      desired.mode === 'floating' && area
        ? clampFloatingInspector(desired, area)
        : desired
    const changed = !sameLayout(previous, next)
    if (changed) desired = next
    render()
    if (!changed) return
    live.textContent = labels[locale][announcement]
    options?.onChange?.({ ...next })
  }

  function nudgeMove(direction: Point, step: number) {
    if (gesture || inspector.hidden) return
    const area = readArea()
    if (!area) return
    const start = startLayout(area, 'move')
    const next = updateLayout(
      start,
      'move',
      direction.x * step,
      direction.y * step,
      area,
    )
    commit(next, 'moved')
  }

  function finishGesture(save: boolean) {
    const current = gesture
    if (!current) return
    gesture = undefined
    inspector.removeAttribute('data-inspector-gesture')
    if (current.handle.hasPointerCapture(current.id))
      current.handle.releasePointerCapture(current.id)
    if (save && current.preview) {
      const area = readArea()
      if (area) {
        commit(
          current.preview.mode === 'floating'
            ? clampFloatingInspector(current.preview, area)
            : current.preview,
          current.kind === 'move' ? 'moved' : 'resized',
        )
        return
      }
    }
    render()
  }

  function dock(side: CadInspectorDockSide, resetWidth = false) {
    if (side !== 'left' && side !== 'right') {
      throw new TypeError('Inspector dock side must be left or right')
    }
    finishGesture(false)
    const width = resetWidth ? undefined : desired.width
    const next: DockedInspector =
      width === undefined
        ? { mode: 'docked', side }
        : { mode: 'docked', side, width }
    if (sameLayout(desired, next)) return
    commit(next, side === 'left' ? 'dockedLeft' : 'dockedRight')
  }

  function bindGesture(handle: HTMLElement, kind: Operation, edge?: Point) {
    handle.addEventListener(
      'pointerdown',
      (event) => {
        if (
          !event.isPrimary ||
          event.button !== 0 ||
          gesture ||
          handle.hidden ||
          inspector.hidden
        )
          return
        const area = readArea()
        if (!area) return
        if (edge) event.preventDefault()
        handle.setPointerCapture(event.pointerId)
        gesture = {
          id: event.pointerId,
          handle,
          kind,
          origin: pointerPoint(event),
          start: startLayout(area, kind),
          moved: false,
        }
      },
      { signal },
    )
    const updateGesture = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId) return
      const area = readArea()
      if (!area) return
      const point = pointerPoint(event)
      const axis = edge ?? bottomRight
      const dx = axis.x ? point.x - gesture.origin.x : 0
      const dy = axis.y ? point.y - gesture.origin.y : 0
      if (!gesture.moved && Math.hypot(dx, dy) < 4) return
      gesture.moved = true
      const start =
        gesture.start.mode === 'floating'
          ? clampFloatingInspector(gesture.start, area)
          : gesture.start
      const next = updateLayout(start, kind, dx, dy, area, axis)
      gesture.preview =
        kind === 'resize' && sameLayout(start, next) ? undefined : next
      inspector.dataset.inspectorGesture = kind
      render()
    }
    handle.addEventListener('pointermove', updateGesture, { signal })
    handle.addEventListener(
      'pointerup',
      (event) => {
        if (gesture?.id !== event.pointerId) return
        updateGesture(event)
        finishGesture(true)
      },
      { signal },
    )
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      handle.addEventListener(
        type,
        (event) => {
          if (gesture?.id === event.pointerId) finishGesture(false)
        },
        { signal },
      )
    }
    if (edge) return
    handle.addEventListener(
      'keydown',
      (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        const direction = directions.find(({ key }) => event.key === key)
        if (!direction) return
        event.preventDefault()
        event.stopPropagation()
        nudgeMove(direction, event.shiftKey ? 48 : 16)
      },
      { signal },
    )
  }
  bindGesture(move, 'move')
  for (const { handle, direction } of edges)
    bindGesture(handle, 'resize', direction)

  inspector.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !gesture) return
      event.preventDefault()
      event.stopPropagation()
      finishGesture(false)
    },
    { signal },
  )

  // Restore the user's placement when the workbench expands again. Only
  // interaction commits replace the requested (unclamped) layout.
  const observer = new ResizeObserver(render)
  observer.observe(shell)
  observer.observe(drawing)
  setLocale(locale)
  render()

  return {
    body,
    setLocale,
    dock,
    reset: () => dock(defaultDockSide, true),
    setVisible(visible: boolean) {
      if (!visible) finishGesture(false)
      else render()
    },
    destroy() {
      finishGesture(false)
      listeners.abort()
      observer.disconnect()
      shell.removeAttribute('data-inspector-floating')
      shell.removeAttribute('data-inspector-dock-left')
      shell.style.removeProperty(dockWidthProperty)
    },
  }
}
