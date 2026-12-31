import { describe, expect, test } from 'bun:test'
import {
  clampFloatingInspector,
  mountCadInspectorLayout,
  normalizeCadInspectorLayout,
  type CadInspectorLayout,
} from '../src/cad/workbenchInspectorLayout'

const saved = {
  mode: 'floating',
  x: 360,
  y: 210,
  width: 300,
  height: 280,
} as const

describe('workbench inspector layout geometry', () => {
  test('normalizes detached layout values and rejects malformed stored data', () => {
    expect(normalizeCadInspectorLayout({ mode: 'docked', x: 9 })).toEqual({
      mode: 'docked',
      side: 'right',
    })
    expect(
      normalizeCadInspectorLayout({ mode: 'docked', side: 'left' }),
    ).toEqual({
      mode: 'docked',
      side: 'left',
    })
    expect(normalizeCadInspectorLayout({ mode: 'docked', width: 325 })).toEqual(
      {
        mode: 'docked',
        side: 'right',
        width: 325,
      },
    )
    const source = { ...saved, x: -200, y: 0, height: 0.5, extra: true }
    expect(normalizeCadInspectorLayout(source)).toEqual({
      ...saved,
      x: -200,
      y: 0,
      height: 0.5,
    })
    for (const value of [
      null,
      [],
      true,
      {},
      { mode: 'left' },
      { mode: 'docked', side: 'top' },
      { mode: 'docked', width: '325' },
      { mode: 'docked', width: Infinity },
      { mode: 'docked', width: 0 },
      { ...saved, x: '1' },
      { ...saved, y: Infinity },
      { ...saved, width: NaN },
      { ...saved, width: 0 },
      { ...saved, height: -1 },
    ]) {
      expect(normalizeCadInspectorLayout(value)).toBeUndefined()
    }
  })

  test('keeps the entire panel within the drawing row, including very small workbenches', () => {
    expect(
      clampFloatingInspector(
        { ...saved, x: -10, y: 2, width: 100, height: 2000 },
        { x: 0, y: 118, width: 800, height: 470 },
      ),
    ).toEqual({ mode: 'floating', x: 0, y: 118, width: 196, height: 470 })
    expect(
      clampFloatingInspector(saved, { x: 0, y: 46, width: 130, height: 90 }),
    ).toEqual({ mode: 'floating', x: 0, y: 46, width: 130, height: 90 })
  })
})

function fixture(initial?: CadInspectorLayout) {
  let resize: () => void = () => {}
  let disconnected = false
  let observed = 0
  const makeEvent = <T extends object>(type: string, properties: T) => ({
    ...properties,
    type,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true
    },
    stopPropagation() {},
  })
  type TestEvent = ReturnType<typeof makeEvent>
  const owner: {
    activeElement: ElementNode | null
    createElement(): ElementNode
  } = {
    activeElement: null,
    createElement: () => new ElementNode(),
  }

  class ElementNode {
    ownerDocument = owner
    dataset: Record<string, string> = {}
    styles = new Map<string, string>()
    attrs = new Map<string, string>()
    captured = new Set<number>()
    children: ElementNode[] = []
    parent?: ElementNode
    hidden = false
    className = ''
    textContent = ''
    clientWidth = 800
    clientHeight = 600
    offsetTop = 90
    offsetHeight = 470
    rect = { left: 20, top: 15, width: 800, height: 600 }
    listeners = new Map<
      string,
      { handler: (event: TestEvent) => void; signal: AbortSignal }
    >()
    addEventListener(
      type: string,
      handler: (event: TestEvent) => void,
      options: { signal: AbortSignal },
    ) {
      this.listeners.set(type, { handler, signal: options.signal })
    }
    dispatchEvent(event: TestEvent) {
      const listener = this.listeners.get(event.type)
      if (listener && !listener.signal.aborted) listener.handler(event)
      return !event.defaultPrevented
    }
    style = new Proxy(
      {
        removeProperty: (name: string) => this.styles.delete(name),
        setProperty: (name: string, value: string) =>
          this.styles.set(name, value),
      },
      {
        set: (_target, name, value) => {
          this.styles.set(String(name), String(value))
          return true
        },
      },
    )
    append(...children: ElementNode[]) {
      for (const child of children) {
        this.children.push(child)
        child.parent = this
      }
    }
    after(node: ElementNode) {
      if (!this.parent) return
      if (node.parent)
        node.parent.children.splice(node.parent.children.indexOf(node), 1)
      this.parent.children.splice(
        this.parent.children.indexOf(this) + 1,
        0,
        node,
      )
      node.parent = this.parent
    }
    setAttribute(name: string, value: string) {
      this.attrs.set(name, value)
    }
    removeAttribute(name: string) {
      this.attrs.delete(name)
    }
    toggleAttribute(name: string, enabled: boolean) {
      if (enabled) this.setAttribute(name, '')
      else this.removeAttribute(name)
    }
    getRootNode() {
      return owner
    }
    contains(node: ElementNode | null): boolean {
      return (
        this === node || this.children.some((child) => child.contains(node))
      )
    }
    focus() {
      owner.activeElement = this
    }
    getBoundingClientRect() {
      return this.rect
    }
    setPointerCapture(id: number) {
      this.captured.add(id)
    }
    hasPointerCapture(id: number) {
      return this.captured.has(id)
    }
    releasePointerCapture(id: number) {
      this.captured.delete(id)
    }
  }

  const shell = new ElementNode()
  const drawing = new ElementNode()
  const inspector = new ElementNode()
  inspector.rect = { left: 520, top: 105, width: 300, height: 470 }
  inspector.getBoundingClientRect = () => {
    const width = shell.styles.get(dockWidthProperty)
    return width === undefined
      ? inspector.rect
      : { ...inspector.rect, width: parseFloat(width) }
  }
  const changes: CadInspectorLayout[] = []
  const originalObserver = globalThis.ResizeObserver
  globalThis.ResizeObserver = class {
    constructor(callback: () => void) {
      resize = callback
    }
    observe() {
      observed++
    }
    disconnect() {
      disconnected = true
    }
  } as unknown as typeof ResizeObserver

  let layout: ReturnType<typeof mountCadInspectorLayout>
  try {
    layout = mountCadInspectorLayout(
      shell as unknown as HTMLElement,
      drawing as unknown as HTMLElement,
      inspector as unknown as HTMLElement,
      { initial, onChange: (next) => changes.push(next) },
    )
  } finally {
    globalThis.ResizeObserver = originalObserver
  }
  const [header] = inspector.children
  const [move, dockLeft, dockRight] = header.children
  const edges = Object.fromEntries(
    inspector.children
      .filter((node) => node.attrs.has('data-edge'))
      .map((node) => [node.attrs.get('data-edge'), node]),
  )
  const pointer = (
    handle: ElementNode,
    name: string,
    x: number,
    y: number,
    options: { pointerId?: number; isPrimary?: boolean; button?: number } = {},
  ) =>
    handle.dispatchEvent(
      makeEvent(name, {
        clientX: x,
        clientY: y,
        pointerId: 5,
        isPrimary: true,
        button: 0,
        ...options,
      }),
    )
  const key = (handle: ElementNode, value: string, shiftKey = false) =>
    handle.dispatchEvent(
      makeEvent('keydown', {
        key: value,
        shiftKey,
      }),
    )
  return {
    shell,
    drawing,
    inspector,
    changes,
    owner,
    move,
    dockLeft,
    dockRight,
    edges,
    layout,
    resize: () => resize(),
    disconnected: () => disconnected,
    observed,
    pointer,
    key,
    click: (element: ElementNode, detail = 0) =>
      element.dispatchEvent(makeEvent('click', { detail })),
  }
}

test('only commits dragging after pointer release and clamps resize at the drawing boundary', () => {
  const f = fixture()
  expect(f.observed).toBe(2)
  expect(f.inspector.children.map(({ className }) => className)).toEqual([
    'cad-inspector-layout-header',
    'cad-inspector-scroll',
    ...Array(4).fill('cad-inspector-resize-edge'),
    'cad-inspector-layout-live',
  ])
  expect(f.dockRight.attrs.get('aria-pressed')).toBe('true')
  f.pointer(f.move, 'pointerdown', 540, 120, { button: 2 })
  f.pointer(f.move, 'pointerdown', 540, 120, { isPrimary: false })
  expect(f.move.captured.size).toBe(0)
  f.pointer(f.move, 'pointerdown', 540, 120)
  expect(f.move.hasPointerCapture(5)).toBe(true)
  f.pointer(f.move, 'pointermove', 400, 190, { pointerId: 6 })
  f.pointer(f.move, 'pointermove', 538, 121)
  expect(f.shell.attrs.has('data-inspector-floating')).toBe(false)
  f.pointer(f.move, 'pointermove', 400, 190)
  expect(f.shell.attrs.has('data-inspector-floating')).toBe(true)
  expect(f.dockRight.attrs.get('aria-pressed')).toBe('false')
  expect(f.inspector.styles.get('left')).toBe('360px')
  expect(f.changes).toEqual([])
  f.pointer(f.move, 'pointerup', 395, 190)
  expect(f.move.captured.size).toBe(0)
  expect(f.changes).toEqual([
    { mode: 'floating', x: 355, y: 160, width: 300, height: 352.5 },
  ])
  f.pointer(f.edges.right, 'pointerdown', 670, 350)
  f.pointer(f.edges.right, 'pointerup', 2000, 2000)
  f.pointer(f.edges.bottom, 'pointerdown', 550, 525)
  f.pointer(f.edges.bottom, 'pointerup', 2000, 2000)
  expect(f.changes.at(-1)).toEqual({
    mode: 'floating',
    x: 355,
    y: 160,
    width: 445,
    height: 400,
  })
  f.layout.destroy()
})

test.each([
  ['left', -40, 50, { x: 320, width: 340 }],
  ['right', 200, 50, { width: 440 }],
  ['top', 50, 200, { y: 346, height: 144 }],
  ['bottom', 50, 200, { height: 350 }],
] as const)(
  'resizes the floating %s edge while anchoring the opposite edge',
  (edge, dx, dy, expected) => {
    const f = fixture(saved)
    const handle = f.edges[edge]
    expect(handle.hidden).toBe(false)
    f.pointer(handle, 'pointerdown', 500, 300)
    f.pointer(handle, 'pointermove', 500 + dx, 300 + dy)
    expect(f.changes).toEqual([])
    f.pointer(handle, 'pointerup', 500 + dx, 300 + dy)
    expect(f.changes).toEqual([{ ...saved, ...expected }])
    f.layout.destroy()
  },
)

const dockWidthProperty = '--cad-inspector-resized-width'

test('dock edges resize without floating or changing height', () => {
  const f = fixture()
  expect(f.edges.left.hidden).toBe(false)
  expect(f.edges.right.hidden).toBe(true)
  expect(f.edges.top.hidden).toBe(true)
  expect(f.edges.bottom.hidden).toBe(true)
  f.pointer(f.edges.top, 'pointerdown', 550, 105)
  expect(f.edges.top.captured.size).toBe(0)
  f.pointer(f.edges.left, 'pointerdown', 520, 300)
  f.pointer(f.edges.left, 'pointerup', 520, 400)
  expect(f.changes).toEqual([])
  f.pointer(f.edges.left, 'pointerdown', 520, 300)
  f.pointer(f.edges.left, 'pointermove', 455, 360)
  expect(f.shell.styles.get(dockWidthProperty)).toBe('365px')
  expect(f.changes).toEqual([])
  f.pointer(f.edges.left, 'pointercancel', 455, 360)
  expect(f.shell.styles.has(dockWidthProperty)).toBe(false)
  f.pointer(f.edges.left, 'pointerdown', 520, 300)
  f.pointer(f.edges.left, 'pointerup', 455, 360)
  expect(f.changes).toEqual([{ mode: 'docked', side: 'right', width: 365 }])

  f.click(f.dockLeft)
  expect(f.edges.left.hidden).toBe(true)
  expect(f.edges.right.hidden).toBe(false)
  expect(f.shell.styles.get(dockWidthProperty)).toBe('365px')
  f.pointer(f.edges.right, 'pointerdown', 385, 300)
  f.pointer(f.edges.right, 'pointerup', 410, 460)
  expect(f.changes.at(-1)).toEqual({ mode: 'docked', side: 'left', width: 390 })

  f.click(f.dockRight)
  f.click(f.dockRight)
  expect(f.changes).toHaveLength(4)
  expect(f.shell.styles.get(dockWidthProperty)).toBe('390px')
  expect(f.shell.attrs.has('data-inspector-floating')).toBe(false)
  expect(f.inspector.styles.size).toBe(0)
  f.layout.destroy()
  expect(f.shell.styles.has(dockWidthProperty)).toBe(false)
})

test('restores a saved dock width after a temporary shrink', () => {
  const f = fixture({ mode: 'docked', side: 'left', width: 380 })
  expect(f.shell.styles.get(dockWidthProperty)).toBe('380px')
  f.shell.clientWidth = 250
  f.resize()
  expect(f.shell.styles.get(dockWidthProperty)).toBe('130px')
  f.click(f.dockRight)
  expect(f.changes).toEqual([{ mode: 'docked', side: 'right', width: 380 }])
  f.shell.clientWidth = 800
  f.resize()
  expect(f.shell.styles.get(dockWidthProperty)).toBe('380px')
  f.layout.reset()
  expect(f.shell.styles.has(dockWidthProperty)).toBe(false)
  expect(f.changes.at(-1)).toEqual({ mode: 'docked', side: 'right' })
  f.layout.destroy()
})

test('re-clamps restored bounds without saving, preserves placement on expand, and resets explicitly', () => {
  const f = fixture(saved)
  expect(f.inspector.styles.get('left')).toBe('360px')
  f.shell.clientWidth = 240
  f.drawing.offsetTop = 125
  f.drawing.offsetHeight = 160
  f.resize()
  expect(Object.fromEntries(f.inspector.styles)).toEqual({
    left: '0px',
    top: '125px',
    width: '240px',
    height: '160px',
  })
  f.shell.clientWidth = 800
  f.drawing.offsetTop = 90
  f.drawing.offsetHeight = 470
  f.resize()
  expect(Object.fromEntries(f.inspector.styles)).toEqual({
    left: '360px',
    top: '210px',
    width: '300px',
    height: '280px',
  })
  expect(f.changes).toEqual([])
  f.layout.reset()
  f.layout.reset()
  expect(f.shell.attrs.has('data-inspector-floating')).toBe(false)
  expect(f.inspector.styles.size).toBe(0)
  expect(f.changes).toEqual([{ mode: 'docked', side: 'right' }])
  f.layout.destroy()
})

test('restores the saved left side and switches docks without starting a drag', () => {
  const f = fixture({ mode: 'docked', side: 'left' })
  expect(f.shell.attrs.has('data-inspector-dock-left')).toBe(true)
  expect(f.dockLeft.attrs.get('aria-pressed')).toBe('true')
  expect(f.dockRight.attrs.get('aria-pressed')).toBe('false')
  expect(f.changes).toEqual([])
  f.layout.setLocale('zh-CN')
  expect(f.dockLeft.attrs.get('aria-label')).toBe('将属性面板停靠在左侧')

  f.click(f.dockLeft)
  expect(f.changes).toEqual([])
  f.click(f.dockRight)
  expect(f.shell.attrs.has('data-inspector-dock-left')).toBe(false)
  expect(f.dockRight.attrs.get('aria-pressed')).toBe('true')
  f.layout.dock('left')
  expect(f.inspector.children.at(-1)?.textContent).toBe(
    '属性面板已停靠在左侧。',
  )

  // Update the fixture's DOM measurement to reflect the new CSS column.
  f.inspector.rect.left = f.shell.rect.left
  f.pointer(f.move, 'pointerdown', 50, 120)
  f.pointer(f.move, 'pointerup', 170, 150)
  expect(f.shell.attrs.has('data-inspector-dock-left')).toBe(false)
  expect(f.dockLeft.attrs.get('aria-pressed')).toBe('false')
  expect(f.changes).toEqual([
    { mode: 'docked', side: 'right' },
    { mode: 'docked', side: 'left' },
    { mode: 'floating', x: 120, y: 120, width: 300, height: 352.5 },
  ])

  f.dockLeft.focus()
  f.click(f.dockLeft)
  expect(f.shell.attrs.has('data-inspector-floating')).toBe(false)
  expect(f.inspector.styles.size).toBe(0)
  expect(f.shell.styles.get(dockWidthProperty)).toBe('300px')
  expect(f.owner.activeElement).toBe(f.dockLeft)
  expect(f.changes.at(-1)).toEqual({ mode: 'docked', side: 'left', width: 300 })
  f.layout.reset()
  expect(f.changes.at(-1)).toEqual({ mode: 'docked', side: 'right' })
  f.layout.dock('left')
  f.layout.destroy()
  expect(f.shell.attrs.has('data-inspector-dock-left')).toBe(false)
})

test('cancels gestures and keeps title keyboard movement without click controls', () => {
  const f = fixture(saved)
  f.pointer(f.move, 'pointerdown', 430, 205)
  f.pointer(f.move, 'pointermove', 400, 235)
  f.pointer(f.move, 'lostpointercapture', 400, 235)
  expect(f.inspector.styles.get('left')).toBe('360px')
  f.pointer(f.move, 'pointerdown', 430, 205)
  f.pointer(f.move, 'pointermove', 350, 260)
  f.inspector.hidden = true
  f.layout.setVisible(false)
  expect(f.move.captured.size).toBe(0)
  expect(f.changes).toEqual([])
  f.inspector.hidden = false
  f.layout.setVisible(true)
  expect(f.key(f.move, 'ArrowLeft')).toBe(false)
  f.layout.setLocale('zh-CN')
  expect(f.move.attrs.get('aria-label')).toBe('拖动或使用方向键移动属性面板。')
  f.click(f.move)
  expect(f.move.attrs.has('aria-expanded')).toBe(false)
  expect(f.changes).toEqual([{ ...saved, x: 344 }])
  expect(f.key(f.move, 'ArrowUp')).toBe(false)
  expect(f.changes).toEqual([
    { ...saved, x: 344 },
    { ...saved, x: 344, y: 194 },
  ])
  f.pointer(f.move, 'pointerdown', 370, 225)
  f.layout.destroy()
  expect(f.move.captured.size).toBe(0)
  expect(f.disconnected()).toBe(true)
  expect(f.shell.attrs.has('data-inspector-floating')).toBe(false)
  expect(f.key(f.move, 'ArrowDown')).toBe(true)
  expect(f.changes).toHaveLength(2)
})
