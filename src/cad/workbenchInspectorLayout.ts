import type { CadWorkbenchLocale } from './workbenchLocale'

type InspectorRect = { x: number; y: number; width: number; height: number }
type FloatingInspector = InspectorRect & { mode: 'floating' }
export type CadInspectorDockSide = 'left' | 'right'

/** Inspector placement in CSS pixels relative to the workbench's top-left. */
export type CadInspectorLayout =
  { mode: 'docked'; side?: CadInspectorDockSide } | FloatingInspector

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
    if (side === undefined || side === 'left' || side === 'right') {
      return { mode: 'docked', side: side ?? defaultDockSide }
    }
    return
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
        (a.side ?? defaultDockSide) === (b.side ?? defaultDockSide)
    : b.mode === 'floating' &&
        a.x === b.x &&
        a.y === b.y &&
        a.width === b.width &&
        a.height === b.height
}

const labels = {
  en: {
    title: 'Properties',
    move: 'Move properties panel. Use arrow keys, or activate for move controls.',
    resize:
      'Resize properties panel. Use arrow keys, or activate for resize controls.',
    dockLeft: 'Dock properties panel on the left',
    dockRight: 'Dock properties panel on the right',
    left: 'Left',
    right: 'Right',
    up: 'Up',
    down: 'Down',
    narrower: 'Narrower',
    wider: 'Wider',
    shorter: 'Shorter',
    taller: 'Taller',
    moved: 'Properties panel moved.',
    resized: 'Properties panel resized.',
    dockedLeft: 'Properties panel docked on the left.',
    dockedRight: 'Properties panel docked on the right.',
  },
  'zh-CN': {
    title: '属性',
    move: '移动属性面板。使用方向键，或按下以显示移动控件。',
    resize: '调整属性面板大小。使用方向键，或按下以显示调整控件。',
    dockLeft: '将属性面板停靠在左侧',
    dockRight: '将属性面板停靠在右侧',
    left: '向左',
    right: '向右',
    up: '向上',
    down: '向下',
    narrower: '缩小宽度',
    wider: '增大宽度',
    shorter: '缩小高度',
    taller: '增大高度',
    moved: '属性面板已移动。',
    resized: '属性面板大小已调整。',
    dockedLeft: '属性面板已停靠在左侧。',
    dockedRight: '属性面板已停靠在右侧。',
  },
} as const

const directions = [
  {
    key: 'ArrowLeft',
    glyph: '←',
    x: -1,
    y: 0,
    move: 'left',
    resize: 'narrower',
  },
  { key: 'ArrowRight', glyph: '→', x: 1, y: 0, move: 'right', resize: 'wider' },
  { key: 'ArrowUp', glyph: '↑', x: 0, y: -1, move: 'up', resize: 'shorter' },
  { key: 'ArrowDown', glyph: '↓', x: 0, y: 1, move: 'down', resize: 'taller' },
] as const

type Operation = 'move' | 'resize'
type Point = { x: number; y: number }
let nextControlsId = 0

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
  let controlsMode: Operation | undefined
  let gesture:
    | {
        id: number
        handle: HTMLButtonElement
        kind: Operation
        origin: Point
        start: FloatingInspector
        moved: boolean
        preview?: FloatingInspector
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
  const move = button('cad-inspector-move', '')
  const dockLeft = button('cad-inspector-dock', '⇤')
  const dockRight = button('cad-inspector-dock', '⇥')
  dockLeft.addEventListener('click', () => dock('left'), { signal })
  dockRight.addEventListener('click', () => dock('right'), { signal })
  header.append(move, dockLeft, dockRight)

  const controls = document.createElement('div')
  controls.className = 'cad-inspector-layout-controls'
  controls.id = `cad-inspector-layout-controls-${++nextControlsId}`
  controls.hidden = true
  const arrows = directions.map((direction) => {
    const element = button('cad-inspector-layout-arrow', direction.glyph)
    element.addEventListener(
      'click',
      () => {
        if (controlsMode) nudge(controlsMode, direction, 24)
      },
      { signal },
    )
    controls.append(element)
    return element
  })

  const body = document.createElement('div')
  body.className = 'cad-inspector-scroll'
  const footer = document.createElement('div')
  footer.className = 'cad-inspector-layout-footer'
  const resize = button('cad-inspector-resize', '◢')
  move.setAttribute('aria-controls', controls.id)
  resize.setAttribute('aria-controls', controls.id)
  footer.append(resize)
  const live = document.createElement('span')
  live.className = 'cad-inspector-layout-live'
  live.setAttribute('role', 'status')
  inspector.append(header, controls, body, footer, live)

  function setLocale(next: CadWorkbenchLocale) {
    locale = next
    const text = labels[locale]
    inspector.setAttribute('aria-label', text.title)
    move.textContent = text.title
    for (const [element, label] of [
      [move, text.move],
      [resize, text.resize],
      [dockLeft, text.dockLeft],
      [dockRight, text.dockRight],
    ] as const) {
      element.setAttribute('aria-label', label)
      element.title = label
    }
    arrows.forEach((arrow, index) => {
      const label = text[directions[index][controlsMode ?? 'move']]
      arrow.setAttribute('aria-label', label)
      arrow.title = label
    })
  }

  function showControls(kind?: Operation) {
    controlsMode = kind
    if (kind === 'resize') footer.after(controls)
    else if (kind === 'move') header.after(controls)
    controls.hidden = !kind
    move.setAttribute('aria-expanded', String(kind === 'move'))
    resize.setAttribute('aria-expanded', String(kind === 'resize'))
    setLocale(locale)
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

  function startRect(area: InspectorRect, kind: Operation): FloatingInspector {
    if (desired.mode === 'floating')
      return clampFloatingInspector(desired, area)
    const shellRect = shell.getBoundingClientRect()
    const scale = readScale(shellRect)
    const panelRect = inspector.getBoundingClientRect()
    const dockHeight = panelRect.height / scale.y
    // The taller dock fills the drawing row. Give a move room to travel
    // vertically, but use the whole dock as the starting point for resize.
    return clampFloatingInspector(
      {
        mode: 'floating',
        x: (panelRect.left - shellRect.left) / scale.x,
        y: (panelRect.top - shellRect.top) / scale.y,
        width: panelRect.width / scale.x,
        height:
          kind === 'move'
            ? Math.min(dockHeight, area.height * 0.75, 480)
            : dockHeight,
      },
      area,
    )
  }

  function updateRect(
    start: FloatingInspector,
    kind: Operation,
    dx: number,
    dy: number,
    area: InspectorRect,
  ) {
    if (kind === 'move')
      return clampFloatingInspector(
        { ...start, x: start.x + dx, y: start.y + dy },
        area,
      )
    // Keep the top-left anchored while resizing from the bottom-right corner.
    const availableWidth = area.x + area.width - start.x
    const availableHeight = area.y + area.height - start.y
    return clampFloatingInspector(
      {
        ...start,
        width: clamp(
          start.width + dx,
          Math.min(minWidth, availableWidth),
          availableWidth,
        ),
        height: clamp(
          start.height + dy,
          Math.min(minHeight, availableHeight),
          availableHeight,
        ),
      },
      area,
    )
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

  function nudge(kind: Operation, direction: Point, step: number) {
    if (gesture || inspector.hidden) return
    const area = readArea()
    if (!area) return
    const start = startRect(area, kind)
    const rect = updateRect(
      start,
      kind,
      direction.x * step,
      direction.y * step,
      area,
    )
    if (kind === 'resize' && sameLayout(start, rect)) return
    commit(rect, kind === 'move' ? 'moved' : 'resized')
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
          clampFloatingInspector(current.preview, area),
          current.kind === 'move' ? 'moved' : 'resized',
        )
        return
      }
    }
    render()
  }

  function dock(side: CadInspectorDockSide) {
    if (side !== 'left' && side !== 'right') {
      throw new TypeError('Inspector dock side must be left or right')
    }
    finishGesture(false)
    if (sameLayout(desired, { mode: 'docked', side })) return
    const active = (inspector.getRootNode() as Document | ShadowRoot)
      .activeElement
    if (!inspector.hidden && controls.contains(active)) {
      move.focus({ preventScroll: true })
    }
    showControls()
    commit(
      { mode: 'docked', side },
      side === 'left' ? 'dockedLeft' : 'dockedRight',
    )
  }

  for (const [handle, kind] of [
    [move, 'move'],
    [resize, 'resize'],
  ] as const) {
    // Captured pointerups can generate a click. Do not toggle controls after a drag.
    let dragged = false
    handle.addEventListener(
      'pointerdown',
      (event) => {
        if (!event.isPrimary || event.button !== 0 || gesture) return
        const area = readArea()
        if (!area) return
        dragged = false
        handle.setPointerCapture(event.pointerId)
        gesture = {
          id: event.pointerId,
          handle,
          kind,
          origin: pointerPoint(event),
          start: startRect(area, kind),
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
      const dx = point.x - gesture.origin.x
      const dy = point.y - gesture.origin.y
      if (!gesture.moved && Math.hypot(dx, dy) < 4) return
      gesture.moved = dragged = true
      const start = clampFloatingInspector(gesture.start, area)
      const next = updateRect(start, kind, dx, dy, area)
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
    handle.addEventListener(
      'click',
      (event) => {
        if (event.detail > 0 && dragged) return
        showControls(controlsMode === kind ? undefined : kind)
      },
      { signal },
    )
    handle.addEventListener(
      'keydown',
      (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        const direction = directions.find(({ key }) => event.key === key)
        if (!direction) return
        event.preventDefault()
        event.stopPropagation()
        nudge(kind, direction, event.shiftKey ? 48 : 16)
      },
      { signal },
    )
  }

  inspector.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || (!gesture && !controlsMode)) return
      if (
        !gesture &&
        event.target !== move &&
        event.target !== resize &&
        !controls.contains(event.target as Node)
      )
        return
      event.preventDefault()
      event.stopPropagation()
      if (gesture) finishGesture(false)
      else {
        const handle = controlsMode === 'resize' ? resize : move
        showControls()
        handle.focus({ preventScroll: true })
      }
    },
    { signal },
  )

  // Restore the user's placement when the workbench expands again. Only
  // interaction commits replace the requested (unclamped) layout.
  const observer = new ResizeObserver(render)
  observer.observe(shell)
  observer.observe(drawing)
  showControls()
  render()

  return {
    body,
    setLocale,
    dock,
    reset: () => dock(defaultDockSide),
    setVisible(visible: boolean) {
      if (!visible) {
        finishGesture(false)
        showControls()
      } else render()
    },
    destroy() {
      finishGesture(false)
      listeners.abort()
      observer.disconnect()
      shell.removeAttribute('data-inspector-floating')
      shell.removeAttribute('data-inspector-dock-left')
    },
  }
}
