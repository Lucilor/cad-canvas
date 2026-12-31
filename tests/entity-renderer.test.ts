import { afterAll, expect, mock, spyOn, test } from 'bun:test'
import type {
  CadAlignedDimensionData,
  CadAngularDimensionData,
  CadCanvasOptions,
  CadCanvasSettings,
  CadEntityData,
  CadEntityRenderer,
  CadLinearDimensionData,
  CadResolvedStyle,
} from '../src/index'
import type { CadCanvas } from '../src/cad/CadCanvas'
import { getDimensionLayout, getSplineBounds } from '../src/cad/geometry'
import {
  createDemoDrawingRenderer,
  demoDrawingBackground,
} from '../src/demo/drawingTheme'
import { testUuid } from './helpers'

class FakeEventTarget {
  addEventListener(): void {}
  removeEventListener(): void {}
}

class FakeHTMLElement extends FakeEventTarget {
  id = ''
  ownerDocument?: {
    defaultView: { localStorage: Pick<Storage, 'getItem' | 'setItem'> }
  }
  style: Record<string, string> = {}
  classList = {
    values: new Set<string>(),
    add(name: string) {
      this.values.add(name)
    },
    contains(name: string) {
      return this.values.has(name)
    },
  }
  dataset: Record<string, string> = {}
  clientWidth = 800
  clientHeight = 600
  children: FakeHTMLElement[] = []
  parent: FakeHTMLElement | null = null

  appendChild(child: FakeHTMLElement): FakeHTMLElement {
    child.parent = this
    this.children.push(child)
    return child
  }

  remove(): void {
    if (this.parent === null) return
    const index = this.parent.children.indexOf(this)
    if (index !== -1) this.parent.children.splice(index, 1)
    this.parent = null
  }

  hasPointerCapture(): boolean {
    return false
  }

  releasePointerCapture(): void {}

  getBoundingClientRect(): {
    left: number
    top: number
    width: number
    height: number
  } {
    return {
      left: 0,
      top: 0,
      width: this.clientWidth,
      height: this.clientHeight,
    }
  }
}

class FakeCanvas extends FakeHTMLElement {
  width = 800
  height = 600
  toDataURLFailures: Error[] = []
  dataURLs: string[] = []
  encodeCalls: Array<[string, number | undefined]> = []
  encodedDataURL: string | undefined
  encodedPayload = 'ZmFrZS1pbWFnZQ=='

  toDataURL(type = 'image/png', quality?: number): string {
    this.encodeCalls.push([type, quality])
    const failure = this.toDataURLFailures.shift()
    if (failure !== undefined) throw failure
    return this.encodedDataURL ?? `data:${type};base64,${this.encodedPayload}`
  }

  get dataURL(): string {
    return this.encodedDataURL ?? ''
  }
}

Object.assign(globalThis, {
  HTMLElement: FakeHTMLElement,
  HTMLCanvasElement: FakeCanvas,
  Event: class FakeEvent {},
  window: new FakeEventTarget(),
  document: {
    createElement: () => new FakeHTMLElement(),
    createTreeWalker: () => ({}),
  },
  ResizeObserver: class {
    observe(): void {}
    disconnect(): void {}
  },
})

class FakeLeafer {
  zoomLayer: unknown = undefined
  fill?: string
  pixelRatio = 1
  config: Record<string, { disabled?: boolean }> = {}

  add(): void {}
  on(): void {}
  resize(): void {}
  destroy(): void {}
  syncExport(
    _type: string,
    _options: Record<string, unknown>,
  ): { data?: unknown; error?: unknown } {
    throw new Error('Unexpected export in entity renderer test')
  }
}

const core = await import('@leafer-ui/core')
const draw = await import('@leafer-ui/draw')
const { TextConvertModule } = await import('@leafer-ui/text')
// The browser entry registers Leafer's picker. The root canvas is stubbed in
// this test, so connect the real selector to retain native path hit-testing.
const { Creator } = await import('@leafer/core')
const { Selector } = await import('@leafer/selector')
Creator.selector = (target) => new Selector(target!)
// The minimal Node setup does not install the drawing-conversion module that
// Text needs to measure and lay out its content.
Object.assign(draw.TextConvert, TextConvertModule)
// The browser Leafer needs canvas globals that Node tests do not provide. Keep
// the real Leafer UI scene objects, but stub only the root canvas instance.
mock.module('leafer-ui', () => ({ ...core, Leafer: FakeLeafer }))
afterAll(() => {
  mock.module('leafer-ui', () => core)
})

const { CadCircle } = await import('../src/cad/entities/CadCircle')
const { CadLine } = await import('../src/cad/entities/CadLine')
const { CadCanvas: TestCanvas } = await import('../src/cad/CadCanvas')
const { computeEntityGrips, createCadEntity, findObjectSnaps } =
  await import('../src/index')
const { Group, Platform, Rect, Text, UI } = await import('leafer-ui')

// Text measurement reads the canvas font and uses measureText in Node.
Platform.canvas = {
  font: '',
  measureText: (text: string) => ({ width: text.length * 8 }),
} as unknown as typeof Platform.canvas

interface TestNode {
  name?: string
  hittable?: boolean
  stroke?: unknown
  fill?: unknown
  text?: string
  children?: TestNode[]
}

interface CanvasInternals {
  host: FakeHTMLElement
  worldLayer: { children: TestNode[] }
  overlayLayer: { children: TestNode[] }
  entityViews: Map<string, TestNode>
  customEntityIds: Set<string>
  customHitTargets: {
    entityId: string
    node: unknown
    interaction: { drag?: boolean } | boolean | undefined
  }[]
  leafer: FakeLeafer
  exporting: boolean
  hoveredId: string | null
  hoveredIds: Set<string>
  pointerEntityId: string | null
  pointerInteraction:
    | {
        hover: boolean
        click: boolean
        drag: boolean
        hitTolerance: number
        dragThreshold: number
      }
    | undefined
  draggingIds: Set<string>
  marqueePreview: {
    bounds: { minX: number; minY: number; maxX: number; maxY: number }
    mode: 'window' | 'crossing'
  } | null
  findHitTarget(point: [number, number]): {
    entity: { id: string }
    interaction: { hover: boolean; click: boolean; drag: boolean }
  } | null
  onPointerDown(event: PointerEvent): void
  onPointerMove(event: PointerEvent): void
  onPointerUp(event: PointerEvent): void
  onPointerCancel(event: PointerEvent): void
  onKeyDown(event: KeyboardEvent): void
  onKeyUp(event: KeyboardEvent): void
  onClick(event: MouseEvent): void
  onDoubleClick(event: MouseEvent): void
  onContextMenu(event: MouseEvent): void
  onViewportPointerDownCapture(event: PointerEvent): void
  onViewportWheelCapture(event: WheelEvent): void
  getEntityById(id: string): InstanceType<typeof CadLine> | undefined
}

function internals(canvas: CadCanvas): CanvasInternals {
  return canvas as unknown as CanvasInternals
}

function hitEntity(
  scene: CanvasInternals,
  point: [number, number],
): { id: string } | null {
  return scene.findHitTarget(point)?.entity ?? null
}

function makeLine(
  id: string,
  start: [number, number],
  end: [number, number],
  name: string,
) {
  return new CadLine({
    id: testUuid(id),
    start,
    end,
    properties: { name },
  })
}

function pointerEvent(clientX: number, clientY: number): PointerEvent {
  return {
    pointerId: 1,
    pointerType: 'pen',
    button: 0,
    buttons: 1,
    clientX,
    clientY,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
  } as unknown as PointerEvent
}

function mouseEvent(clientX: number, clientY: number): MouseEvent {
  return {
    button: 0,
    clientX,
    clientY,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    defaultPrevented: false,
    preventDefault() {
      ;(this as { defaultPrevented: boolean }).defaultPrevented = true
    },
  } as unknown as MouseEvent
}

test('mouse grips preview without a held button and commit on the second click', () => {
  const line = makeLine('click-to-place', [0, 0], [40, 0], 'Click to place')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([line.id])
  const events: string[] = []
  canvas.on('dragStart', () => events.push('start'))
  canvas.on('dragEnd', ({ canceled }) =>
    events.push(canceled ? 'cancel' : 'end'),
  )
  canvas.on('entitiesChange', () => events.push('change'))
  const mouse = (x: number, y: number, buttons = 0) =>
    Object.assign(pointerEvent(x, y), { pointerType: 'mouse', buttons })
  const click = (x: number, y: number) => {
    scene.onPointerDown(mouse(x, y, 1))
    scene.onPointerUp(mouse(x, y))
    scene.onClick(mouseEvent(x, y))
  }
  scene.onPointerDown(mouse(400, 300, 1))
  expect(events).toEqual([])
  scene.onPointerUp(mouse(400, 300))
  scene.onClick(mouseEvent(400, 300))
  expect(events).toEqual(['start'])
  scene.onPointerMove(mouse(420, 290))
  expect(scene.getEntityById(line.id)?.start).toEqual([20, 10])
  expect(events).toEqual(['start'])
  click(430, 285)
  expect(scene.getEntityById(line.id)?.start).toEqual([30, 15])
  expect(events).toEqual(['start', 'end', 'change'])
  expect(canvas.getSelectedIds()).toEqual([line.id])

  click(430, 285)
  scene.onPointerMove(mouse(450, 275))
  scene.onKeyDown(draftingKey('Escape'))
  expect(scene.getEntityById(line.id)?.start).toEqual([30, 15])
  expect(events).toEqual(['start', 'end', 'change', 'start', 'cancel'])
  canvas.destroy()
})

function mount(options: CadCanvasOptions) {
  const container = new FakeHTMLElement()
  const canvas = new TestCanvas(container as unknown as HTMLElement, options)
  return { canvas, container }
}

test('canvas settings round-trip via the owning window localStorage by default', () => {
  const entries = new Map<string, string>()
  const ownerDocument = {
    defaultView: {
      localStorage: {
        getItem: (key: string) => entries.get(key) ?? null,
        setItem: (key: string, value: string) => {
          entries.set(key, value)
        },
      },
    },
  }
  const open = (id: string, options: CadCanvasOptions = {}) => {
    const host = new FakeHTMLElement()
    host.id = id
    host.ownerDocument = ownerDocument
    return new TestCanvas(host as unknown as HTMLElement, options)
  }

  const first = open('drawing-a')
  expect(entries.size).toBe(0)
  first.setBackground('#abc123')
  first.setAutoInvertColor({ threshold: 2 })
  first.setDefaultStyle({ stroke: '#123456', strokeWidth: 4 })
  first.setStateStyles({ selected: { stroke: '#00ff00' } })
  first.setLineWeightSettings({ visible: true, scale: 2 })
  first.setInteractionOptions({ pan: false, zoom: false })
  first.setDraftingOptions({ objectSnapEnabled: true, orthoEnabled: true })
  first.setSelectionMode('multiple')
  first.setViewport({ center: [15, 20], zoom: 3 })
  first.setDocumentProperties({ name: 'Not a preference' })
  first.destroy()

  const viewport = { center: [5, 10] as [number, number], zoom: 2 }
  const restored = open('drawing-a', {
    background: '#eeeeee',
    selectionMode: 'single',
    viewport,
  })
  const snapshot = JSON.parse(
    entries.get('cadcanvas:settings:v1:id:drawing-a')!,
  )
  expect(snapshot.background).toBe('#abc123')
  expect(snapshot.viewport).toBeUndefined()
  expect(internals(restored).host.style.backgroundColor).toBe('#abc123')
  expect(restored.getAutoInvertColor()).toEqual({ threshold: 2 })
  expect(restored.getDefaultStyle()).toEqual({
    stroke: '#123456',
    strokeWidth: 4,
  })
  expect(restored.getStateStyles()).toEqual({ selected: { stroke: '#00ff00' } })
  expect(restored.getLineWeightSettings()).toEqual({
    visible: true,
    defaultLayerWeight: 0.25,
    scale: 2,
  })
  expect(restored.getInteractionOptions()).toMatchObject({
    pan: false,
    zoom: false,
  })
  expect(restored.getDraftingOptions()).toEqual({
    objectSnapEnabled: true,
    orthoEnabled: true,
  })
  expect(restored.getSelectionMode()).toBe('multiple')
  expect(restored.getViewport()).toEqual(viewport)
  expect(restored.getDocumentProperties()).toEqual({})
  restored.destroy()

  const other = open('drawing-b')
  expect(other.getSelectionMode()).toBe('single')
  other.destroy()

  const disabled = open('drawing-a', { persistence: false })
  expect(disabled.getSelectionMode()).toBe('single')
  disabled.setBackground('#000000')
  disabled.destroy()
  expect(
    JSON.parse(entries.get('cadcanvas:settings:v1:id:drawing-a')!).background,
  ).toBe('#abc123')
})

test('restoring defaults clears preferences without resetting the drawing', () => {
  let saved: CadCanvasSettings = {
    version: 1,
    background: '#abc123',
    autoInvertColor: { threshold: 2 },
    defaultStyle: { stroke: '#123456' },
    stateStyles: { selected: { stroke: '#00ff00' } },
    lineWeightSettings: { visible: true, defaultLayerWeight: 0.5, scale: 2 },
    drafting: { objectSnapEnabled: false, orthoEnabled: true },
    selectionMode: 'single',
    moduleVisibility: { toolbar: false },
    locale: 'en',
  }
  const persistence = {
    storage: {
      load: () => saved,
      save: (_key: string, snapshot: CadCanvasSettings) => {
        saved = snapshot
      },
    },
  }
  const { canvas } = mount({
    persistence,
    background: '#112233',
    defaultStyle: { strokeWidth: 2 },
    lineWeightSettings: { scale: 1.5 },
    interaction: { pan: false },
    drafting: { objectSnapEnabled: true },
    selectionMode: 'multiple',
    viewport: { center: [10, 20], zoom: 3 },
  })
  canvas.setInteractionOptions({ pan: true, zoom: false })
  const detail = canvas.addDimensionStyle({ name: 'Detail', dimtxt: 8 })
  const dimension = canvas.addEntity({
    type: 'dimension',
    dimensionType: 'aligned',
    start: [0, 0],
    end: [20, 0],
    dimensionLinePoint: [0, 10],
    dimensionStyleId: detail.id,
    dimOverride: { dimtxt: 9 },
  })
  canvas.setActiveDimensionStyle(detail.id)
  canvas.setSelectedIds([dimension.id])
  const document = canvas.exportDocument()
  const viewport = canvas.getViewport()

  canvas.resetSettings()

  expect(internals(canvas).host.style.backgroundColor).toBe('#112233')
  expect(canvas.getAutoInvertColor()).toBe(false)
  expect(canvas.getDefaultStyle()).toEqual({ strokeWidth: 2 })
  expect(canvas.getStateStyles()).toEqual({})
  expect(canvas.getLineWeightSettings()).toEqual({
    visible: false,
    defaultLayerWeight: 0.25,
    scale: 1.5,
  })
  expect(canvas.getInteractionOptions()).toMatchObject({
    pan: false,
    zoom: true,
  })
  expect(canvas.getDraftingOptions()).toEqual({
    objectSnapEnabled: true,
    orthoEnabled: false,
  })
  expect(canvas.getSelectionMode()).toBe('multiple')
  expect(canvas.getSelectedIds()).toEqual([dimension.id])
  expect(canvas.getViewport()).toEqual(viewport)
  expect(canvas.exportDocument()).toEqual(document)
  expect(saved).toEqual({ version: 1 })
  canvas.setOrthoEnabled(true)
  expect(saved).toEqual({
    version: 1,
    drafting: { objectSnapEnabled: true, orthoEnabled: true },
  })
  canvas.destroy()
})

test('custom settings adapter receives a detached snapshot and tolerates invalid or unavailable storage', () => {
  const calls: string[] = []
  let lastSettings: CadCanvasSettings | undefined
  const { canvas } = mount({
    selectionMode: 'multiple',
    lineWeightSettings: { scale: 3 },
    persistence: {
      key: 'custom',
      storage: {
        load(key) {
          calls.push(`load:${key}`)
          return {
            version: 1,
            defaultStyle: { stroke: '#ff0000' },
            selectionMode: 'invalid',
            lineWeightSettings: { scale: -5 },
            extra: 'ignored',
          }
        },
        save(key, settings) {
          calls.push(`save:${key}`)
          lastSettings = {
            ...settings,
            defaultStyle: { ...settings.defaultStyle },
          }
          settings.defaultStyle!.stroke = '#000000'
          throw new Error('quota exceeded')
        },
      },
    },
  })
  expect(calls).toEqual(['load:custom'])
  expect(canvas.getSelectionMode()).toBe('multiple')
  expect(canvas.getLineWeightSettings().scale).toBe(3)
  canvas.setSelectionMode('single')
  expect(calls).toEqual(['load:custom', 'save:custom'])
  expect(lastSettings).toEqual({
    version: 1,
    selectionMode: 'single',
    defaultStyle: { stroke: '#ff0000' },
  })
  expect(canvas.getDefaultStyle()).toEqual({ stroke: '#ff0000' })
  expect(canvas.getSelectionMode()).toBe('single')
  canvas.destroy()

  const unavailable = mount({
    persistence: {
      storage: {
        load() {
          throw new Error('storage disabled')
        },
        save() {
          throw new Error('storage disabled')
        },
      },
    },
  }).canvas
  expect(unavailable.getSelectionMode()).toBe('single')
  unavailable.setSelectionMode('multiple')
  expect(unavailable.getSelectionMode()).toBe('multiple')
  unavailable.destroy()
})

test('demo drawing themes recolor only seed views without editing the document', () => {
  const seed = new CadCircle({
    center: [0, 0],
    radius: 50,
    color: '#387598',
    style: { fill: '#dcebf3' },
  })
  const added = seed.clone({ resetId: true })
  const seedIds = new Set([seed.id])
  const dark = { colorScheme: 'dark', accent: '' } as const
  const light = { colorScheme: 'light', accent: '' } as const
  const { canvas } = mount({
    entities: [seed],
    background: demoDrawingBackground(dark.colorScheme),
    entityRenderer: createDemoDrawingRenderer(seedIds, dark),
    viewport: { center: [20, 30], zoom: 2 },
  })
  canvas.addEntity(added)
  canvas.setSelectedIds([seed.id])
  const scene = internals(canvas)
  const document = canvas.exportDocument()
  const viewport = canvas.getViewport()
  const colors = (id: string) => {
    const { stroke, fill } = scene.entityViews.get(id)!
    return { stroke, fill }
  }
  const darkColors = colors(seed.id)
  const addedColors = colors(added.id)

  const lightBackground = demoDrawingBackground(light.colorScheme)
  canvas.setBackground(lightBackground)
  canvas.setEntityRenderer(createDemoDrawingRenderer(seedIds, light))
  const lightColors = colors(seed.id)
  expect(scene.host.style.backgroundColor).toBe(lightBackground)
  expect(scene.leafer.fill).toBe(lightBackground)
  expect(lightColors.stroke).not.toBe(darkColors.stroke)
  expect(lightColors.fill).not.toBe(darkColors.fill)
  expect(colors(added.id)).toEqual(addedColors)
  expect(scene.customEntityIds.size).toBe(0)

  canvas.setEntityRenderer(
    createDemoDrawingRenderer(seedIds, { ...light, accent: '#e11d48' }),
  )
  expect(colors(seed.id).stroke).not.toBe(lightColors.stroke)
  expect(canvas.exportDocument()).toEqual(document)
  expect(canvas.getSelectedIds()).toEqual([seed.id])
  expect(canvas.getViewport()).toEqual(viewport)
  canvas.destroy()
})

test('changing the background updates only background-relative automatic contrast', () => {
  const line = new CadLine({ start: [0, 0], end: [10, 10], color: '#000000' })
  const { canvas } = mount({
    entities: [line],
    background: '#ffffff',
    autoInvertColor: true,
  })
  const scene = internals(canvas)
  expect(scene.entityViews.get(line.id)?.stroke).toBe('#000000')
  canvas.setBackground('#000000')
  expect(scene.entityViews.get(line.id)?.stroke).toBe('#ffffff')
  canvas.setAutoInvertColor({ referenceColor: '#ffffff' })
  const view = scene.entityViews.get(line.id)
  canvas.setBackground('#eeeeee')
  expect(scene.entityViews.get(line.id)).toBe(view)
  expect(view?.stroke).toBe('#000000')
  canvas.destroy()
})

// A filled native shape is hit-testable without a DOM drawing canvas, so these
// policy tests can use the real Leafer selection path in the Node harness.
const filledShapeRenderer: CadEntityRenderer = () =>
  new Rect({ x: -100, y: -100, width: 200, height: 200, fill: '#fff' })

test('accepts explicit non-UUID canvas and layer ids while defaulting to UUIDs', () => {
  const uuidV4 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  const { canvas } = mount({
    id: 'sheet:01/主视图',
    layers: [
      { id: 'layer-base', name: '0' },
      { id: 'layer:walls', name: 'WALLS', color: 1 },
    ],
    viewport: { center: [0, 0], zoom: 1 },
  })
  expect(canvas.id).toBe('sheet:01/主视图')
  expect(canvas.getLayer('0')?.id).toBe('layer-base')
  expect(canvas.getLayer('WALLS')?.id).toBe('layer:walls')
  expect(canvas.exportDocument()).toMatchObject({
    canvasId: 'sheet:01/主视图',
    layers: [{ id: 'layer-base' }, { id: 'layer:walls' }],
  })
  canvas.destroy()

  const { canvas: automatic } = mount({ viewport: { center: [0, 0], zoom: 1 } })
  const automaticId = automatic.id
  const automaticLayerId = automatic.getLayer('0')!.id
  expect(automaticId).toMatch(uuidV4)
  expect(automaticLayerId).toMatch(uuidV4)
  automatic.resetIds()
  expect(automatic.id).toMatch(uuidV4)
  expect(automatic.id).not.toBe(automaticId)
  expect(automatic.getLayer('0')!.id).toMatch(uuidV4)
  expect(automatic.getLayer('0')!.id).not.toBe(automaticLayerId)
  automatic.destroy()

  expect(() => mount({ id: '' })).toThrow(
    /CadCanvas id must be a non-empty string/,
  )
  expect(() => mount({ id: '   ' })).toThrow(
    /CadCanvas id must be a non-empty string/,
  )
  expect(() => mount({ id: 42 as never })).toThrow(
    /CadCanvas id must be a non-empty string/,
  )
  expect(() =>
    mount({
      layers: [{ id: '  ', name: 'WALLS' }],
      viewport: { center: [0, 0], zoom: 1 },
    }),
  ).toThrow(/Layer id must be a non-empty string/)
})

test('renders custom labels over lines while hit-testing the CAD geometry', () => {
  const id = testUuid('labelled-line')
  const line = makeLine('labelled-line', [-40, 0], [40, 0], '主梁')
  const observed: {
    entity: unknown
    defaultView: TestNode
    style: CadResolvedStyle
    canvas: unknown
  }[] = []
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 12], zoom: 1 },
    entityRenderer: (context) => {
      observed.push(context)
      return [
        context.defaultView,
        new Text({
          text: String(context.entity.properties?.name ?? ''),
          x: 0,
          y: 12,
          scaleY: -1,
          around: 'center',
          fill: context.style.stroke,
        }),
      ]
    },
  })
  expect(observed).toHaveLength(1)
  expect(observed[0].entity).toBeInstanceOf(CadLine)
  expect(observed[0].canvas).toBe(canvas)
  expect(observed[0].defaultView).toBeInstanceOf(UI)
  expect(observed[0].style).toEqual({
    stroke: '#1f2937',
    fill: undefined,
    strokeWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    opacity: 1,
  })

  const scene = internals(canvas)
  expect(scene.worldLayer.children).toHaveLength(1)
  const group = scene.worldLayer.children[0]
  expect(group.name).toBe(id)
  expect(group.hittable).toBe(false)
  expect(group.children).toHaveLength(2)
  expect(group.children?.[0]).toBe(observed[0].defaultView as never)
  expect((group.children?.[1] as { text?: string }).text).toBe('主梁')
  expect(group.children?.[1].fill).toBe('#1f2937')
  expect(group.children?.[1].hittable).toBe(false)
  expect(scene.customEntityIds.has(id)).toBe(true)

  // The label is display-only: picking still uses the underlying line.
  expect(hitEntity(scene, [0, 0])?.id).toBe(id)
  expect(hitEntity(scene, [0, 12])).toBeNull()
  expect(hitEntity(scene, [0, 30])).toBeNull()

  canvas.destroy()
})

test('lets a custom part enable an overlapping grip but not body dragging', () => {
  const line = makeLine('part-drag-line', [-40, 0], [40, 0], '可拖标签')
  line.interaction = { drag: false }
  const labelRenderer: CadEntityRenderer = ({ entity, defaultView }) => {
    if (!(entity instanceof CadLine)) return defaultView
    const [startX, startY] = entity.start
    const [endX, endY] = entity.end
    return [
      { node: defaultView },
      {
        node: new Text({
          text: 'MOVE',
          x: (startX + endX) / 2,
          y: (startY + endY) / 2,
          scaleY: -1,
          around: 'center',
          fill: '#ffffff',
          hitBox: true,
        }),
        interaction: { drag: true },
      },
    ]
  }
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: labelRenderer,
  })
  const scene = internals(canvas)
  const drawn = scene.getEntityById(line.id)!

  // The raw built-in view still leaves CAD geometry as the fallback, while the
  // wrapped label is hit through its native Leafer path.
  expect(hitEntity(scene, [0, 0])?.id).toBe(line.id)
  expect(scene.customHitTargets).toEqual([
    {
      entityId: line.id,
      node: expect.anything(),
      interaction: { drag: true },
    },
  ])

  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.hoveredId).toBe(line.id)
  expect(scene.pointerInteraction?.drag).toBe(true)
  expect(scene.host.style.cursor).toBe('pointer')
  scene.onClick(mouseEvent(400, 300))
  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.host.style.cursor).toBe('grab')

  scene.onPointerDown(pointerEvent(400, 300))
  expect(scene.draggingIds.size).toBe(0)
  scene.onPointerMove(pointerEvent(420, 290))
  expect(scene.draggingIds.has(line.id)).toBe(true)
  expect(drawn.start).toEqual([-20, 10])
  expect(drawn.end).toEqual([60, 10])
  expect(scene.host.style.cursor).toBe('grabbing')
  scene.onPointerUp(pointerEvent(420, 290))
  expect(scene.draggingIds.size).toBe(0)
  expect(scene.host.style.cursor).toBe('grab')

  // An omitted part option follows the entity option (still false).
  canvas.setEntityRenderer(({ entity, defaultView }) => {
    if (!(entity instanceof CadLine)) return defaultView
    const [startX, startY] = entity.start
    const [endX, endY] = entity.end
    return [
      { node: defaultView },
      {
        node: new Text({
          text: 'INHERIT',
          x: (startX + endX) / 2,
          y: (startY + endY) / 2 + 20,
          scaleY: -1,
          around: 'center',
          hitBox: true,
        }),
        interaction: {},
      },
    ]
  })
  scene.onPointerMove(pointerEvent(420, 270))
  expect(scene.hoveredId).toBe(line.id)
  expect(scene.pointerInteraction?.drag).toBe(false)
  expect(scene.host.style.cursor).toBe('pointer')
  scene.onPointerDown(pointerEvent(420, 270))
  scene.onPointerMove(pointerEvent(450, 270))
  scene.onPointerMove(pointerEvent(450, 270))
  scene.onPointerUp(pointerEvent(450, 270))
  expect(scene.draggingIds.size).toBe(0)
  expect(drawn.start).toEqual([-20, 10])
  expect(drawn.end).toEqual([60, 10])

  canvas.destroy()
})

test('blocks dragging on a disabled custom shape without falling through to geometry', () => {
  const line = makeLine('pinned-shape-line', [-40, 0], [40, 0], '固定形状')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: ({ defaultView }) => [
      { node: defaultView },
      {
        // Nest the hit path below the opted-in node to exercise ancestor lookup.
        node: new Group({
          children: [
            new Rect({
              x: -20,
              y: -10,
              width: 40,
              height: 20,
              fill: '#ffffff',
            }),
            new Text({ text: 'PIN', x: 0, y: 0, scaleY: -1, around: 'center' }),
          ],
        }),
        interaction: { drag: false },
      },
    ],
  })
  const scene = internals(canvas)
  const drawn = scene.getEntityById(line.id)!
  canvas.setSelectedIds([line.id])

  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.hoveredId).toBe(line.id)
  expect(scene.pointerInteraction?.drag).toBe(false)
  expect(scene.host.style.cursor).toBe('pointer')
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(430, 290))
  scene.onPointerMove(pointerEvent(430, 290))
  scene.onPointerUp(pointerEvent(430, 290))
  expect(scene.draggingIds.size).toBe(0)
  expect(drawn.start).toEqual([-40, 0])
  expect(drawn.end).toEqual([40, 0])

  // The endpoint grip outside the disabled part is still editable.
  scene.onPointerMove(pointerEvent(440, 300))
  expect(scene.pointerInteraction?.drag).toBe(true)
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(440, 300))
  scene.onPointerMove(pointerEvent(460, 300))
  scene.onPointerUp(pointerEvent(460, 300))
  expect(drawn.start).toEqual([-40, 0])
  expect(drawn.end).toEqual([60, 0])

  canvas.destroy()
})

test('rejects malformed interactive render parts without replacing the renderer or scene', () => {
  const line = makeLine('invalid-part-line', [0, 0], [80, 0], '校验')
  const renderer: CadEntityRenderer = () =>
    new Text({ text: 'valid', x: 0, y: 12 })
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [40, 0], zoom: 1 },
    entityRenderer: renderer,
  })
  const scene = internals(canvas)
  const originalView = scene.worldLayer.children[0]

  const invalidResults: Array<[unknown, string]> = [
    [
      { node: new Text({ text: 'invalid node wrapper' }) },
      `CadCanvas entityRenderer for entity "${line.id}" must return a Leafer UI node, an array of nodes, or null/undefined`,
    ],
    [
      [{ node: { text: 'not UI' }, interaction: {} }],
      `CadCanvas entityRenderer for entity "${line.id}" render part "node" must be a Leafer UI node`,
    ],
    [
      [{ node: new Text({ text: 'null interaction' }), interaction: null }],
      `CadCanvas entityRenderer for entity "${line.id}" render part interaction: expected a boolean or an object`,
    ],
    [
      [
        {
          node: new Text({ text: 'unknown option' }),
          interaction: { clickable: true },
        },
      ],
      `CadCanvas entityRenderer for entity "${line.id}" render part interaction: unknown field clickable`,
    ],
    [
      [
        {
          node: new Text({ text: 'bad drag' }),
          interaction: { drag: 'yes' },
        },
      ],
      `CadCanvas entityRenderer for entity "${line.id}" render part interaction.drag: expected a boolean`,
    ],
    [
      [
        {
          node: new Text({ text: 'extra key' }),
          interaction: {},
          extra: true,
        },
      ],
      `CadCanvas entityRenderer for entity "${line.id}" render part has an unsupported option "extra"`,
    ],
  ]

  for (const [invalid, message] of invalidResults) {
    expect(() =>
      canvas.setEntityRenderer(
        () => invalid as unknown as ReturnType<CadEntityRenderer>,
      ),
    ).toThrow(message)
  }
  expect(canvas.getEntityRenderer()).toBe(renderer)
  expect(scene.worldLayer.children[0]).toBe(originalView)
  expect(scene.customEntityIds.size).toBe(1)
  expect(scene.customHitTargets).toHaveLength(0)

  canvas.destroy()
})

test('supports fallbacks, empty results and runtime renderer changes', () => {
  const first = makeLine('render-line-1', [-100, 0], [-50, 0], 'L1')
  const second = makeLine('render-line-2', [50, 0], [100, 0], 'L2')
  const firstRenderer: CadEntityRenderer = ({ entity }) =>
    entity.id === first.id
      ? undefined
      : new Text({ text: String(entity.properties?.name ?? '') })
  const { canvas } = mount({
    entities: [first, second],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: firstRenderer,
  })
  const scene = internals(canvas)

  expect(canvas.getEntityRenderer()).toBe(firstRenderer)
  expect(scene.worldLayer.children).toHaveLength(2)
  expect(scene.entityViews.get(first.id)).toBe(
    scene.worldLayer.children[0] as never,
  )
  expect(scene.worldLayer.children[0].name).toBe(first.id)
  expect(scene.worldLayer.children[1]).toBeInstanceOf(Text)
  expect(scene.worldLayer.children[1].text).toBe('L2')
  expect(scene.worldLayer.children[1].hittable).toBe(false)
  expect([...scene.customEntityIds]).toEqual([second.id])
  expect(hitEntity(scene, [75, 0])?.id).toBe(second.id)

  // `null` keeps a whole default view; `[]` hides one without disabling picking.
  canvas.setEntityRenderer(({ entity }) => (entity.id === first.id ? null : []))
  expect(scene.worldLayer.children).toHaveLength(1)
  expect(scene.worldLayer.children[0].name).toBe(first.id)
  expect([...scene.customEntityIds]).toEqual([second.id])
  expect(hitEntity(scene, [75, 0])?.id).toBe(second.id)

  const hideAll: CadEntityRenderer = () => []
  canvas.setEntityRenderer(hideAll)
  expect(scene.worldLayer.children).toHaveLength(0)
  expect(scene.customEntityIds.size).toBe(2)
  expect(hitEntity(scene, [-75, 0])?.id).toBe(first.id)
  expect(hitEntity(scene, [75, 0])?.id).toBe(second.id)

  // A failing update is atomic and keeps both the renderer and the old scene.
  expect(() =>
    canvas.setEntityRenderer(
      () => ({}) as unknown as ReturnType<CadEntityRenderer>,
    ),
  ).toThrow(
    `CadCanvas entityRenderer for entity "${first.id}" must return a Leafer UI node, an array of nodes, or null/undefined`,
  )
  expect(canvas.getEntityRenderer()).toBe(hideAll)
  expect(scene.worldLayer.children).toHaveLength(0)

  canvas.setEntityRenderer(undefined)
  expect(canvas.getEntityRenderer()).toBeUndefined()
  expect(scene.customEntityIds.size).toBe(0)
  expect(scene.worldLayer.children).toHaveLength(2)
  expect(scene.worldLayer.children[0]).not.toBeInstanceOf(Text)
  expect(scene.worldLayer.children[1]).not.toBeInstanceOf(Text)
  expect(scene.worldLayer.children[0].name).toBe(first.id)
  expect(scene.worldLayer.children[1].name).toBe(second.id)

  expect(() =>
    canvas.setEntityRenderer(null as unknown as CadEntityRenderer),
  ).toThrow('CadCanvas entityRenderer must be a function')
  expect(canvas.getEntityRenderer()).toBeUndefined()

  canvas.destroy()
})

test('renders inherited line styles and scales millimetre lineweights independently of zoom', () => {
  const line: CadEntityData = {
    type: 'line',
    id: 'line-style',
    start: [0, 0],
    end: [100, 0],
    layer: 'DETAIL',
    lineType: 'ByLayer',
    lineWeight: 'ByLayer',
    style: { strokeWidth: 3 },
  }
  const rendered = new Map<string, CadResolvedStyle>()
  const { canvas } = mount({
    entities: [line],
    layers: [{ name: 'DETAIL', lineType: 'Dashed', lineWeight: 0.5 }],
    entityRenderer: ({ entity, style }) => {
      rendered.set(entity.id, style)
      return null
    },
  })
  const style = () => rendered.get(line.id)
  expect(style()).toMatchObject({ strokeWidth: 3, dashPattern: [8, 4] })
  const view = () =>
    internals(canvas).worldLayer.children[0] as {
      strokeWidth?: number
      dashPattern?: number[]
      strokeScaleFixed?: boolean
    }
  expect(view().dashPattern).toEqual([8, 4])
  canvas.setLineWeightSettings({ visible: true, scale: 2 })
  expect(view().strokeWidth).toBeCloseTo(96 / 25.4)
  expect(view().strokeScaleFixed).toBe(true)
  canvas.setViewport({ center: [50, 0], zoom: 4 })
  expect(view().strokeWidth).toBeCloseTo(96 / 25.4)
  canvas.updateLayer('DETAIL', {
    lineType: 'Continuous',
    lineWeight: 'ByLayer',
  })
  canvas.setLineWeightSettings({ defaultLayerWeight: 0.1 })
  expect(style()?.dashPattern).toBeUndefined()
  expect(view().strokeWidth).toBeCloseTo((0.2 * 96) / 25.4)
  expect(() => canvas.setLineWeightSettings({ scale: 0 })).toThrow()
  expect(canvas.getLineWeightSettings().scale).toBe(2)
  canvas.setLineWeightSettings({ visible: false })
  expect(view().strokeWidth).toBe(3)
  canvas.destroy()
})

test('preserves ByBlock line appearance across JSON and block explosion', () => {
  const { canvas } = mount({
    layers: [{ name: 'DETAIL', lineType: 'DashDot', lineWeight: 0.8 }],
    entities: [
      {
        id: 'inherit',
        type: 'line',
        start: [0, 0],
        end: [10, 0],
        lineType: 'ByBlock',
        lineWeight: 'ByBlock',
      },
      {
        id: 'override',
        type: 'line',
        start: [0, 1],
        end: [10, 1],
        lineType: 'Dotted',
        lineWeight: 0.4,
      },
    ],
    lineWeightSettings: { visible: true },
  })
  canvas.createBlock('LINEWORK', ['inherit', 'override'], [0, 0])
  const instance = canvas.insertBlock('LINEWORK', [20, 0], {
    layer: 'DETAIL',
    lineType: 'ByLayer',
    lineWeight: 'ByLayer',
  })
  canvas.importJson(canvas.exportToJson())
  const [inherited, explicit] = instance.entityIds
  const view = (id: string) =>
    internals(canvas).worldLayer.children.find((child) => child.name === id)
  expect(canvas.getBlockInstance(instance.id)).toMatchObject({
    lineType: 'ByLayer',
    lineWeight: 'ByLayer',
  })
  expect(canvas.getEntity(inherited)?.lineType).toBe('ByBlock')
  expect(view(inherited)).toMatchObject({ dashPattern: [8, 4, 1, 4] })
  expect(view(explicit)).toMatchObject({ dashPattern: [1, 4] })
  canvas.explodeBlock(instance.id)
  expect(canvas.getEntity(inherited)?.toObject()).toMatchObject({
    lineType: 'DashDot',
    lineWeight: 0.8,
  })
  expect(canvas.getEntity(explicit)?.toObject()).toMatchObject({
    lineType: 'Dotted',
    lineWeight: 0.4,
  })
  canvas.destroy()
})

test('gives renderers the resolved state style and re-renders on state changes', () => {
  const line = makeLine('styled-line', [0, 0], [100, 0], '边线')
  const styles: CadResolvedStyle[] = []
  const renderer: CadEntityRenderer = ({ style }) => {
    styles.push({ ...style })
    return new Text({
      text: 'custom',
      fill: style.stroke,
      strokeWidth: style.strokeWidth,
    })
  }
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [50, 0], zoom: 1 },
    entityRenderer: renderer,
    stateStyles: {
      selected: { stroke: '#ef4444', fill: '#fee2e2', strokeWidth: 4 },
    },
  })
  const scene = internals(canvas)

  expect(styles.at(-1)).toMatchObject({
    stroke: '#1f2937',
    fill: undefined,
    strokeWidth: 1,
  })
  expect((scene.worldLayer.children[0] as { fill?: unknown }).fill).toBe(
    '#1f2937',
  )

  canvas.setSelectedIds([line.id])
  expect(styles.at(-1)).toMatchObject({
    stroke: '#ef4444',
    fill: '#fee2e2',
    strokeWidth: 4,
  })
  const selected = scene.worldLayer.children[0] as {
    fill?: unknown
    strokeWidth?: unknown
  }
  expect(selected.fill).toBe('#ef4444')
  expect(selected.strokeWidth).toBe(4)

  canvas.setSelectedIds([])
  expect(styles.at(-1)).toMatchObject({
    stroke: '#1f2937',
    fill: undefined,
    strokeWidth: 1,
  })
  expect((scene.worldLayer.children[0] as { fill?: unknown }).fill).toBe(
    '#1f2937',
  )

  canvas.destroy()
})

test('expands stateStyles color to stroke and fill for built-in views', () => {
  const circle = new CadCircle({
    id: testUuid('state-color-circle'),
    center: [0, 0],
    radius: 30,
  })
  const { canvas } = mount({
    entities: [circle],
    viewport: { center: [0, 0], zoom: 1 },
    stateStyles: {
      selected: { color: '#10b981', strokeWidth: 3 },
    },
  })
  const scene = internals(canvas)

  canvas.setSelectedIds([circle.id])
  const selected = scene.worldLayer.children[0] as {
    stroke?: unknown
    fill?: unknown
    strokeWidth?: unknown
  }
  expect(selected.stroke).toBe('#10b981')
  expect(selected.fill).toBe('#10b981')
  expect(selected.strokeWidth).toBe(3)

  canvas.destroy()
})

test('hit-tests custom filled shapes with their effective fill', () => {
  const outline = new CadCircle({
    id: testUuid('outline-circle'),
    center: [-80, 0],
    radius: 20,
  })
  const filled = new CadCircle({
    id: testUuid('filled-circle'),
    center: [80, 0],
    radius: 20,
    style: { fill: '#f97316' },
  })
  const { canvas } = mount({
    entities: [outline, filled],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: () => [],
  })
  const scene = internals(canvas)

  expect(scene.worldLayer.children).toHaveLength(0)
  expect(hitEntity(scene, [-80, 0])).toBeNull()
  expect(hitEntity(scene, [-60, 0])?.id).toBe(outline.id)
  expect(hitEntity(scene, [80, 0])?.id).toBe(filled.id)
  expect(hitEntity(scene, [100, 0])?.id).toBe(filled.id)
  expect(hitEntity(scene, [120, 0])).toBeNull()

  canvas.destroy()
})

test('clones the renderer function and cleans up after construction failures', () => {
  const line = makeLine('cloned-line', [0, 0], [80, 0], '轴')
  let renderCount = 0
  const renderer: CadEntityRenderer = ({ entity }) => {
    renderCount += 1
    return new Text({ text: String(entity.properties?.name ?? '') })
  }
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [40, 0], zoom: 1 },
    entityRenderer: renderer,
  })

  const cloneContainer = new FakeHTMLElement()
  const clone = canvas.clone(cloneContainer as unknown as HTMLElement)
  expect(clone).not.toBe(canvas)
  expect(clone.getEntityRenderer()).toBe(renderer)
  expect(renderCount).toBeGreaterThanOrEqual(2)
  expect(
    (internals(clone).worldLayer.children[0] as { text?: string }).text,
  ).toBe('轴')

  canvas.destroy()
  clone.destroy()

  const invalidOptionContainer = new FakeHTMLElement()
  expect(
    () =>
      new TestCanvas(invalidOptionContainer as unknown as HTMLElement, {
        entityRenderer: 'not a function' as unknown as CadEntityRenderer,
      }),
  ).toThrow('CadCanvas entityRenderer must be a function')
  expect(invalidOptionContainer.children).toHaveLength(0)

  const invalidResultContainer = new FakeHTMLElement()
  expect(
    () =>
      new TestCanvas(invalidResultContainer as unknown as HTMLElement, {
        entities: [line],
        entityRenderer: () =>
          ({ name: 'not a node' }) as unknown as ReturnType<CadEntityRenderer>,
      }),
  ).toThrow(
    `CadCanvas entityRenderer for entity "${line.id}" must return a Leafer UI node, an array of nodes, or null/undefined`,
  )
  expect(invalidResultContainer.children).toHaveLength(0)
})

test('rejects invalid layer renames without changing the document', () => {
  const lineId = testUuid('rename-invalid-line')
  const { canvas } = mount({
    layers: [
      { name: '0', color: 7 },
      { name: 'WALLS', color: 2 },
      { name: 'CENTER', color: 1 },
    ],
    entities: [
      {
        id: lineId,
        type: 'line',
        start: [0, 0],
        end: [20, 0],
        layer: 'WALLS',
      },
    ],
    viewport: { center: [0, 0], zoom: 1 },
  })
  const events: string[] = []
  canvas.on('layersChange', (event) => events.push(event.action))
  const before = canvas.exportDocument()

  expect(() => canvas.renameLayer('WALLS', 'CENTER')).toThrow('already exists')
  expect(() => canvas.renameLayer('WALLS', '   ')).toThrow(RangeError)
  expect(() => canvas.renameLayer('WALLS', 5 as never)).toThrow(TypeError)
  expect(() => canvas.renameLayer('0', 'BASE')).toThrow('Cannot rename')
  expect(() => canvas.renameLayer('MISSING', 'OTHER')).toThrow('Unknown')
  expect(() => canvas.updateLayer('WALLS', { name: 'CENTER' })).toThrow(
    'already exists',
  )

  expect(canvas.exportDocument()).toEqual(before)
  expect(canvas.getEntity(lineId)?.layer).toBe('WALLS')
  expect(events).toHaveLength(0)
  canvas.destroy()
})

test('renames layers across entities, blocks, references, and clipboard snapshots', () => {
  const wallLineId = testUuid('rename-wall-line')
  const detailCircleId = testUuid('rename-detail-circle')
  const { canvas } = mount({
    layers: [
      { name: '0', color: 7 },
      {
        name: 'WALLS',
        color: 2,
        properties: { discipline: 'structural' },
      },
      { name: 'DETAIL', color: 3 },
    ],
    entities: [
      {
        id: wallLineId,
        type: 'line',
        start: [0, 0],
        end: [20, 0],
        layer: 'WALLS',
        color: 'ByLayer',
      },
      {
        id: detailCircleId,
        type: 'circle',
        center: [5, 5],
        radius: 2,
        layer: 'DETAIL',
        color: 'ByLayer',
      },
    ],
    viewport: { center: [0, 0], zoom: 1 },
  })
  const changes: Array<{
    action: string
    layer: string
    previous: string | null
    names: string[]
  }> = []
  canvas.on('layersChange', (event) => {
    changes.push({
      action: event.action,
      layer: event.layer.name,
      previous: event.previousLayer?.name ?? null,
      names: event.layers.map((layer) => layer.name),
    })
  })

  const wallLine = canvas.getEntity(wallLineId)!
  const detailCircle = canvas.getEntity(detailCircleId)!
  const wallsBefore = canvas.getLayer('WALLS')!
  const wallDefinition = canvas.createBlock('WALL-SYM', [wallLine.id], [0, 0])
  const wallInstance = canvas.insertBlock('WALL-SYM', [10, 10], {
    layer: 'WALLS',
  })
  const detailDefinition = canvas.createBlock(
    'DETAIL-SYM',
    [detailCircle.id],
    [5, 5],
  )
  const detailInstance = canvas.insertBlock('DETAIL-SYM', [20, 20])
  expect(wallDefinition.entities.map((entity) => entity.layer)).toEqual([
    'WALLS',
  ])
  expect(detailDefinition.entities.map((entity) => entity.layer)).toEqual([
    'DETAIL',
  ])
  expect(detailInstance.layer).toBe('0')

  const copied = canvas.copyEntities(
    [wallLine.id, wallInstance.entityIds[0]!],
    [0, 0],
  )
  expect(copied).toContain(wallLine.id)
  expect(copied).toEqual(expect.arrayContaining(wallInstance.entityIds))

  const renamed = canvas.renameLayer('WALLS', '  STRUCTURE  ')
  expect(renamed.name).toBe('STRUCTURE')
  expect(canvas.getLayer('WALLS')).toBeUndefined()
  expect(canvas.getLayers().map((layer) => layer.name)).toEqual([
    '0',
    'STRUCTURE',
    'DETAIL',
  ])
  expect(canvas.getLayer('STRUCTURE')).toMatchObject({
    id: wallsBefore.id,
    color: wallsBefore.color,
    visible: wallsBefore.visible,
    locked: wallsBefore.locked,
    properties: wallsBefore.properties,
  })
  expect(changes).toEqual([
    {
      action: 'update',
      layer: 'STRUCTURE',
      previous: 'WALLS',
      names: ['0', 'STRUCTURE', 'DETAIL'],
    },
  ])

  const afterRename = canvas.exportDocument()
  expect(afterRename.entities.find((e) => e.id === wallLineId)?.layer).toBe(
    'STRUCTURE',
  )
  expect(
    afterRename.blocks
      .find((block) => block.name === 'WALL-SYM')
      ?.entities.every((entity) => entity.layer === 'STRUCTURE'),
  ).toBe(true)
  expect(
    afterRename.blockInstances.find(
      (instance) => instance.id === wallInstance.id,
    )?.layer,
  ).toBe('STRUCTURE')

  const pasted = canvas.pasteEntities([50, 50])
  const pastedSet = new Set(pasted)
  const afterPaste = canvas.exportDocument()
  expect(
    afterPaste.entities
      .filter((entity) => pastedSet.has(entity.id))
      .every((entity) => entity.layer === 'STRUCTURE'),
  ).toBe(true)
  const pastedInstance = canvas
    .getBlockInstances()
    .find(
      (instance) =>
        instance.id !== wallInstance.id && instance.blockName === 'WALL-SYM',
    )
  expect(pastedInstance?.layer).toBe('STRUCTURE')
  expect(
    pastedInstance?.entityIds.every(
      (id) =>
        afterPaste.entities.find((entity) => entity.id === id)?.layer ===
        'STRUCTURE',
    ),
  ).toBe(true)

  const updated = canvas.updateLayer('DETAIL', { name: '  NOTES  ' })
  expect(updated.name).toBe('NOTES')
  expect(changes.at(-1)).toEqual({
    action: 'update',
    layer: 'NOTES',
    previous: 'DETAIL',
    names: ['0', 'STRUCTURE', 'NOTES'],
  })
  const afterDetailRename = canvas.exportDocument()
  expect(
    afterDetailRename.entities
      .filter((entity) => entity.id === detailCircleId)
      .map((entity) => entity.layer),
  ).toEqual(['NOTES'])
  expect(
    afterDetailRename.blocks
      .find((block) => block.name === 'DETAIL-SYM')
      ?.entities.every((entity) => entity.layer === 'NOTES'),
  ).toBe(true)
  expect(
    afterDetailRename.blockInstances.find(
      (instance) => instance.id === detailInstance.id,
    )?.layer,
  ).toBe('0')

  const reused = canvas.addLayer({ name: 'WALLS', color: 5 })
  expect(reused.name).toBe('WALLS')
  expect(canvas.getLayer('STRUCTURE')?.id).toBe(wallsBefore.id)
  expect(canvas.getEntity(wallLineId)?.layer).toBe('STRUCTURE')
  canvas.destroy()
})

test('keeps outline-only closed polylines unfilled during drag highlights', () => {
  const observed = new Map<string, CadResolvedStyle>()
  const cases = [
    ['implicit', undefined],
    ['none', 'none'],
    ['transparent', 'transparent'],
    ['filled', '#f59e0b'],
  ] as const
  const { canvas } = mount({
    entities: cases.map(([id, fill]) => ({
      type: 'polyline',
      id,
      closed: true,
      points: [
        [0, 0],
        [40, 0],
        [40, 40],
      ],
      style: { fill },
    })),
    stateStyles: {
      hover: { color: '#16a34a' },
      selected: { color: '#dc2626' },
      dragging: { color: '#2563eb', strokeWidth: 4 },
    },
    entityRenderer: ({ entity, style }) => {
      observed.set(entity.id, style)
    },
  })
  const scene = internals(canvas)
  canvas.setSelectedIds(cases.map(([id]) => id))
  for (const [id] of cases) {
    scene.hoveredIds.add(id)
    scene.draggingIds.add(id)
  }
  ;(canvas as unknown as { renderEntities(): void }).renderEntities()

  const views = scene.worldLayer.children as Array<{ fill?: unknown }>
  expect(views.map(({ fill }) => fill)).toEqual([
    undefined,
    undefined,
    undefined,
    '#2563eb',
  ])
  for (const [id] of cases) {
    expect(observed.get(id)).toMatchObject({
      stroke: '#2563eb',
      strokeWidth: 4,
    })
  }
  canvas.destroy()
})

test('exports a clean, independent canvas and restores the live scene', () => {
  const line = makeLine('export-line', [-40, 0], [40, 0], '梁')
  const observedStyles: CadResolvedStyle[] = []
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [10, 20], zoom: 2 },
    stateStyles: {
      hover: { stroke: '#16a34a', strokeWidth: 2 },
      selected: { stroke: '#dc2626', strokeWidth: 3 },
      dragging: { stroke: '#2563eb', strokeWidth: 4 },
    },
    entityRenderer: ({ style }) => {
      observedStyles.push({ ...style })
      return new Text({
        text: '梁',
        fill: style.stroke,
        strokeWidth: style.strokeWidth,
      })
    },
  })
  const scene = internals(canvas)
  const internal = canvas as unknown as { renderEntities(): void }
  canvas.setSelectedIds([line.id])
  scene.hoveredIds.add(line.id)
  scene.draggingIds.add(line.id)
  scene.marqueePreview = {
    bounds: { minX: -20, minY: -10, maxX: 20, maxY: 10 },
    mode: 'window',
  }
  internal.renderEntities()
  const overlayCount = scene.overlayLayer.children.length
  const before = {
    document: canvas.exportDocument(),
    viewport: canvas.getViewport(),
    selection: canvas.getSelectedIds(),
  }
  expect(overlayCount).toBeGreaterThan(0)
  expect(observedStyles.at(-1)?.stroke).toBe('#2563eb')
  expect((scene.worldLayer.children[0] as { fill?: unknown }).fill).toBe(
    '#2563eb',
  )

  const calls: Array<{ type: string; options: Record<string, unknown> }> = []
  const exported: HTMLCanvasElement[] = []
  scene.leafer.syncExport = (type, options) => {
    calls.push({ type, options })
    expect(scene.exporting).toBe(true)
    expect(scene.overlayLayer.children).toHaveLength(0)
    expect(observedStyles.at(-1)).toMatchObject({
      stroke: '#1f2937',
      strokeWidth: 1,
    })
    expect((scene.worldLayer.children[0] as { fill?: unknown }).fill).toBe(
      '#1f2937',
    )
    const view = new FakeCanvas()
    exported.push(view as unknown as HTMLCanvasElement)
    return { data: { view } }
  }

  const first = canvas.toCanvas()
  expect(first).toBeInstanceOf(FakeCanvas)
  expect(first).toBe(exported[0])
  expect(calls[0]).toEqual({
    type: 'canvas',
    options: { screenshot: true, pixelRatio: 1 },
  })
  expect(scene.exporting).toBe(false)
  expect(observedStyles.at(-1)?.stroke).toBe('#2563eb')
  expect(scene.overlayLayer.children).toHaveLength(overlayCount)

  const second = canvas.toCanvas({
    pixelRatio: 2.5,
    background: ' #123456 ',
  })
  expect(second).not.toBe(first)
  expect(second).toBe(exported[1])
  expect(calls[1]).toEqual({
    type: 'canvas',
    options: { screenshot: true, pixelRatio: 2.5, fill: '#123456' },
  })

  const transparent = canvas.toCanvas({ background: null })
  expect(transparent).not.toBe(first)
  expect(calls[2]).toEqual({
    type: 'canvas',
    options: { screenshot: true, pixelRatio: 1, fill: '' },
  })
  expect(canvas.exportDocument()).toEqual(before.document)
  expect(canvas.getViewport()).toEqual(before.viewport)
  expect(canvas.getSelectedIds()).toEqual(before.selection)
  expect(scene.hoveredIds.has(line.id)).toBe(true)
  expect(scene.draggingIds.has(line.id)).toBe(true)

  canvas.destroy()
  expect(scene.exporting).toBe(false)
  expect(first.width).toBe(800)
  expect(first.toDataURL('image/png')).toContain('base64,')
  expect(() => canvas.toCanvas()).toThrow('destroyed')
  expect(() => canvas.toDataURL()).toThrow('destroyed')
  expect(() => canvas.toBase64()).toThrow('destroyed')
})

test('maps image types, quality, pixel ratio, and data URL prefixes', () => {
  const line = makeLine('encode-line', [0, 0], [50, 0], '轴')
  const { canvas } = mount({ entities: [line] })
  const scene = internals(canvas)
  const calls: Array<{ type: string; options: Record<string, unknown> }> = []
  const outputs: FakeCanvas[] = []
  scene.leafer.syncExport = (type, options) => {
    calls.push({ type, options })
    const view = new FakeCanvas()
    view.encodedPayload = `payload-${outputs.length}`
    outputs.push(view)
    return { data: { view } }
  }

  expect(canvas.toDataURL()).toBe('data:image/png;base64,payload-0')
  expect(outputs[0].encodeCalls).toEqual([['image/png', undefined]])
  expect(canvas.toBase64()).toBe('payload-1')
  expect(outputs[1].encodeCalls).toEqual([['image/png', undefined]])

  expect(
    canvas.toDataURL({
      type: 'image/jpeg',
      quality: 0.8,
      pixelRatio: 2,
      background: '#ffffff',
    }),
  ).toBe('data:image/jpeg;base64,payload-2')
  expect(outputs[2].encodeCalls).toEqual([['image/jpeg', 0.8]])
  expect(calls[2]).toEqual({
    type: 'canvas',
    options: {
      screenshot: true,
      pixelRatio: 2,
      fill: '#ffffff',
    },
  })

  expect(canvas.toBase64({ type: 'image/webp', quality: 0 })).toBe('payload-3')
  expect(outputs[3].encodeCalls).toEqual([['image/webp', 0]])
  expect(canvas.toDataURL({ type: 'image/webp', quality: 1 })).toBe(
    'data:image/webp;base64,payload-4',
  )
  expect(outputs[4].encodeCalls).toEqual([['image/webp', 1]])
  expect(canvas.toBase64({ type: 'image/png', quality: 0.5 })).toBe('payload-5')
  expect(outputs[5].encodeCalls).toEqual([['image/png', 0.5]])
  canvas.destroy()
})

test('rejects invalid image options before rendering or encoding', () => {
  const line = makeLine('invalid-export-line', [0, 0], [50, 0], '轴')
  const { canvas } = mount({ entities: [line] })
  const scene = internals(canvas)
  const before = canvas.exportDocument()

  for (const options of [null, [], 'png', 1]) {
    expect(() => canvas.toCanvas(options as never)).toThrow(TypeError)
    expect(() => canvas.toDataURL(options as never)).toThrow(TypeError)
    expect(() => canvas.toBase64(options as never)).toThrow(TypeError)
  }
  for (const pixelRatio of [0, -1, NaN, Infinity, '1']) {
    expect(() => canvas.toCanvas({ pixelRatio: pixelRatio as never })).toThrow(
      /pixelRatio/,
    )
  }
  for (const background of [
    '',
    ' ',
    'not-a-color',
    'transparent',
    'rgba(0, 0, 0, 0.5)',
    12,
  ]) {
    expect(() => canvas.toCanvas({ background: background as never })).toThrow(
      /background/,
    )
  }
  for (const type of ['image/gif', 'image/svg+xml', 'png', null, 1]) {
    expect(() => canvas.toDataURL({ type: type as never })).toThrow(/type/)
    expect(() => canvas.toBase64({ type: type as never })).toThrow(/type/)
  }
  for (const quality of [-0.01, 1.01, NaN, Infinity, '0.5']) {
    expect(() => canvas.toDataURL({ quality: quality as never })).toThrow(
      /quality/,
    )
    expect(() =>
      canvas.toBase64({ type: 'image/jpeg', quality: quality as never }),
    ).toThrow(/quality/)
  }
  expect(canvas.exportDocument()).toEqual(before)
  expect(scene.exporting).toBe(false)
  canvas.destroy()
})

test('propagates export and encoding failures and always restores rendering', () => {
  const line = makeLine('failed-export-line', [0, 0], [50, 0], '轴')
  const styles: CadResolvedStyle[] = []
  let failRendererOnce = false
  const renderer: CadEntityRenderer = ({ style }) => {
    styles.push({ ...style })
    if (failRendererOnce) {
      failRendererOnce = false
      throw new Error('renderer export failure')
    }
    return new Text({ text: '轴', fill: style.stroke })
  }
  const { canvas } = mount({
    entities: [line],
    entityRenderer: renderer,
    stateStyles: { selected: { stroke: '#dc2626' } },
  })
  canvas.setSelectedIds([line.id])
  const scene = internals(canvas)
  const overlayCount = scene.overlayLayer.children.length
  const normalStyle = styles.at(-1)?.stroke
  expect(normalStyle).toBe('#dc2626')

  const cause = new Error('native export failed')
  scene.leafer.syncExport = () => ({ error: cause })
  let thrown: unknown
  try {
    canvas.toDataURL()
  } catch (error) {
    thrown = error
  }
  expect(thrown).toBeInstanceOf(Error)
  expect((thrown as Error).message).toBe('CadCanvas image export failed')
  expect((thrown as Error).cause).toBe(cause)
  expect(scene.exporting).toBe(false)
  expect(styles.at(-1)?.stroke).toBe(normalStyle)
  expect(scene.overlayLayer.children).toHaveLength(overlayCount)

  for (const result of [
    {},
    { data: null },
    { data: { view: {} } },
    { data: { view: Object.assign(new FakeCanvas(), { width: 0 }) } },
  ]) {
    scene.leafer.syncExport = () => result
    expect(() => canvas.toCanvas()).toThrow(
      'CadCanvas image export did not produce a canvas',
    )
    expect(scene.exporting).toBe(false)
    expect(styles.at(-1)?.stroke).toBe(normalStyle)
    expect(scene.overlayLayer.children).toHaveLength(overlayCount)
  }

  failRendererOnce = true
  scene.leafer.syncExport = () => {
    throw new Error('must not export after renderer failure')
  }
  expect(() => canvas.toCanvas()).toThrow('renderer export failure')
  expect(scene.exporting).toBe(false)
  expect(styles.at(-1)?.stroke).toBe(normalStyle)
  expect(scene.overlayLayer.children).toHaveLength(overlayCount)

  const encodeFailure = new Error('native encoding failed')
  const view = new FakeCanvas()
  view.toDataURLFailures.push(encodeFailure)
  scene.leafer.syncExport = () => ({ data: { view } })
  expect(() => canvas.toDataURL({ type: 'image/jpeg' })).toThrow(encodeFailure)
  expect(scene.exporting).toBe(false)
  expect(styles.at(-1)?.stroke).toBe(normalStyle)
  expect(scene.overlayLayer.children).toHaveLength(overlayCount)

  const unsupported = new FakeCanvas()
  unsupported.encodedDataURL = 'data:,'
  scene.leafer.syncExport = () => ({ data: { view: unsupported } })
  expect(() => canvas.toBase64({ type: 'image/webp' })).toThrow(
    'CadCanvas cannot encode images as image/webp in this browser',
  )
  expect(scene.exporting).toBe(false)
  expect(styles.at(-1)?.stroke).toBe(normalStyle)
  expect(scene.overlayLayer.children).toHaveLength(overlayCount)
  canvas.destroy()
})

test('rejects nested export without disturbing the outer render', () => {
  const line = makeLine('nested-export-line', [0, 0], [50, 0], '轴')
  const { canvas } = mount({ entities: [line] })
  const scene = internals(canvas)
  const outer = new FakeCanvas() as unknown as HTMLCanvasElement
  let nested: unknown
  scene.leafer.syncExport = () => {
    try {
      canvas.toCanvas()
    } catch (error) {
      nested = error
    }
    return { data: { view: outer } }
  }
  expect(canvas.toCanvas()).toBe(outer)
  expect(nested).toBeInstanceOf(Error)
  expect((nested as Error).message).toBe(
    'CadCanvas image export cannot start while another export is rendering',
  )
  expect(scene.exporting).toBe(false)
  expect(scene.worldLayer.children).toHaveLength(1)
  canvas.destroy()
})

test('blocks disabled topmost switches without falling through to lower entities', () => {
  const lower = makeLine('blocked-lower', [-60, 0], [60, 0], '下层')
  const upper = makeLine('blocking-upper', [-60, 0], [60, 0], '上层')
  upper.interaction = {
    hover: false,
    click: false,
    drag: false,
    doubleClick: false,
    contextMenu: false,
  }
  let hoverEvents = 0
  let clickEvents = 0
  const { canvas } = mount({
    entities: [lower, upper],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  const drawnUpper = scene.getEntityById(upper.id)!
  canvas.on('hover', () => {
    hoverEvents += 1
  })
  canvas.on('click', () => {
    clickEvents += 1
  })

  expect(scene.findHitTarget([0, 0])?.entity.id).toBe(upper.id)
  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.pointerEntityId).toBe(upper.id)
  expect(scene.pointerInteraction).toMatchObject({
    hover: false,
    click: false,
    drag: false,
  })
  expect(scene.hoveredId).toBeNull()
  expect(scene.host.style.cursor).toBe('')
  scene.onClick(mouseEvent(400, 300))
  expect(canvas.getSelectedIds()).toEqual([])
  expect(hoverEvents).toBe(0)
  expect(clickEvents).toBe(0)

  // Hover and click stay independent, and disabled dragging still shows the
  // pointer cursor when clicking is available.
  drawnUpper.interaction = { hover: true, click: true, drag: false }
  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.hoveredId).toBe(upper.id)
  expect(scene.host.style.cursor).toBe('pointer')
  scene.onClick(mouseEvent(400, 300))
  expect(canvas.getSelectedIds()).toEqual([upper.id])
  expect(hoverEvents).toBe(1)
  expect(clickEvents).toBe(1)

  // A whole-entity false switch removes the blocker from picking entirely.
  drawnUpper.interaction = false
  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.findHitTarget([0, 0])?.entity.id).toBe(lower.id)
  expect(scene.hoveredId).toBe(lower.id)
  expect(scene.host.style.cursor).toBe('pointer')
  expect(hoverEvents).toBe(2)
  scene.onClick(mouseEvent(400, 300))
  expect(canvas.getSelectedIds()).toEqual([lower.id])
  expect(clickEvents).toBe(2)

  canvas.destroy()
})

test('resolves independent custom-part switches and numeric hit tolerance', () => {
  const line = makeLine('part-policy-line', [-80, 0], [80, 0], '标签')
  line.interaction = {
    hover: true,
    click: true,
    drag: true,
    hitTolerance: 1,
  }
  const renderPart =
    (hitTolerance: number): CadEntityRenderer =>
    ({ defaultView }) => [
      { node: defaultView },
      {
        node: new Rect({ x: -20, y: 10, width: 40, height: 20, fill: '#fff' }),
        interaction: { hover: false, drag: false, hitTolerance },
      },
    ]
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: renderPart(10),
  })
  const scene = internals(canvas)

  // Two CAD units outside the rectangle are still within its part tolerance;
  // the entity tolerance (1) and canvas tolerance (6) would both miss here.
  const partHit = scene.findHitTarget([0, 8])
  expect(partHit?.entity.id).toBe(line.id)
  expect(partHit?.interaction).toMatchObject({
    hover: false,
    drag: false,
    click: true,
    hitTolerance: 10,
  })
  scene.onPointerMove(pointerEvent(400, 292))
  expect(scene.pointerEntityId).toBe(line.id)
  expect(scene.pointerInteraction).toMatchObject({
    hover: false,
    drag: false,
    click: true,
    hitTolerance: 10,
  })
  expect(scene.hoveredId).toBeNull()
  expect(scene.host.style.cursor).toBe('pointer')
  scene.onClick(mouseEvent(400, 292))
  expect(canvas.getSelectedIds()).toEqual([line.id])

  // Outside the part's radius, the CAD line uses the entity's numeric option.
  const entityHit = scene.findHitTarget([31, 0])
  expect(entityHit?.entity.id).toBe(line.id)
  expect(entityHit?.interaction).toMatchObject({
    hitTolerance: 1,
    drag: true,
  })

  // Explicit zero on the part overrides both the entity and canvas values.
  canvas.setEntityRenderer(renderPart(0))
  expect(scene.findHitTarget([0, 8])).toBeNull()
  scene.onPointerMove(pointerEvent(400, 292))
  expect(scene.pointerEntityId).toBeNull()
  expect(scene.host.style.cursor).toBe('')

  canvas.destroy()
})

test('uses the initiating entity or part drag threshold in screen pixels', () => {
  const entityLine = makeLine(
    'entity-threshold-line',
    [-40, 0],
    [40, 0],
    '实体阈值',
  )
  entityLine.interaction = { dragThreshold: 20 }
  const entityMount = mount({
    entities: [entityLine],
    interaction: { dragThreshold: 10 },
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const entityScene = internals(entityMount.canvas)
  const entityDrawn = entityScene.getEntityById(entityLine.id)!
  entityMount.canvas.setSelectedIds([entityLine.id])
  entityScene.onPointerMove(pointerEvent(400, 300))
  entityScene.onPointerDown(pointerEvent(400, 300))
  entityScene.onPointerMove(pointerEvent(415, 300))
  expect(entityScene.draggingIds.size).toBe(0)
  entityScene.onPointerMove(pointerEvent(425, 300))
  expect(entityScene.draggingIds.size).toBe(1)
  expect(entityDrawn.start).toEqual([-15, 0])
  entityScene.onPointerMove(pointerEvent(430, 300))
  expect(entityDrawn.start).toEqual([-10, 0])
  entityScene.onPointerUp(pointerEvent(430, 300))
  expect(entityScene.draggingIds.size).toBe(0)
  entityMount.canvas.destroy()

  const partLine = makeLine(
    'part-threshold-line',
    [-80, 0],
    [80, 0],
    '部件阈值',
  )
  partLine.interaction = { dragThreshold: 20 }
  const partMount = mount({
    entities: [partLine],
    interaction: { dragThreshold: 10 },
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: ({ defaultView }) => [
      { node: defaultView },
      {
        node: new Rect({ x: -20, y: -10, width: 40, height: 20, fill: '#fff' }),
        interaction: { drag: true, dragThreshold: 30 },
      },
    ],
  })
  const partScene = internals(partMount.canvas)
  const partDrawn = partScene.getEntityById(partLine.id)!
  partMount.canvas.setSelectedIds([partLine.id])
  partScene.onPointerMove(pointerEvent(400, 300))
  expect(partScene.pointerInteraction?.dragThreshold).toBe(30)
  partScene.onPointerDown(pointerEvent(400, 300))
  partScene.onPointerMove(pointerEvent(415, 300))
  expect(partScene.draggingIds.size).toBe(0)
  partScene.onPointerMove(pointerEvent(425, 300))
  expect(partScene.draggingIds.size).toBe(0)
  partScene.onPointerMove(pointerEvent(435, 300))
  expect(partScene.draggingIds.size).toBe(1)
  partScene.onPointerMove(pointerEvent(440, 300))
  expect(partDrawn.start).toEqual([-40, 0])
  partScene.onPointerUp(pointerEvent(440, 300))
  expect(partScene.draggingIds.size).toBe(0)
  partMount.canvas.destroy()
})

test('keeps the resolved drag policy for the lifetime of the gesture', () => {
  const line = makeLine('snapshot-drag-line', [-40, 0], [40, 0], '拖动快照')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  const drawn = scene.getEntityById(line.id)!
  canvas.setSelectedIds([line.id])

  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(410, 300))
  expect(scene.draggingIds.size).toBe(1)
  scene.onPointerMove(pointerEvent(420, 300))
  expect(drawn.start).toEqual([-20, 0])
  expect(scene.host.style.cursor).toBe('grabbing')

  // Runtime entity changes apply to the next gesture, not the active one.
  drawn.interaction = { drag: false }
  scene.onPointerMove(pointerEvent(430, 300))
  expect(scene.draggingIds.size).toBe(1)
  expect(drawn.start).toEqual([-10, 0])
  expect(drawn.end).toEqual([70, 0])
  scene.onPointerUp(pointerEvent(430, 300))
  expect(scene.draggingIds.size).toBe(0)
  expect(drawn.start).toEqual([-10, 0])

  canvas.destroy()
})

test('box selection applies independent entity and whole-entity switches', () => {
  const selectable = makeLine('marquee-selectable', [-20, 0], [20, 0], '可选')
  const pinned = makeLine('marquee-pinned', [-20, 0], [20, 0], '框选关闭')
  pinned.interaction = { boxSelect: false }
  const inert = makeLine('marquee-inert', [-20, 0], [20, 0], '整体关闭')
  inert.interaction = false
  const { canvas } = mount({
    entities: [selectable, pinned, inert],
    viewport: { center: [0, 0], zoom: 1 },
  })
  const scene = internals(canvas)
  const events: string[][] = []
  canvas.on('boxSelect', (event) => events.push([...event.entityIds]))

  scene.onPointerDown(pointerEvent(100, 100))
  scene.onPointerMove(pointerEvent(150, 150))
  scene.onPointerMove(pointerEvent(700, 500))
  scene.onPointerUp(pointerEvent(700, 500))
  expect(canvas.getSelectedIds()).toEqual([selectable.id])
  expect(events).toEqual([[selectable.id]])
  canvas.destroy()
})

test('routes double-click and context-menu switches independently', () => {
  const line = makeLine('auxiliary-click-line', [-40, 0], [40, 0], '附加点击')
  line.interaction = {
    hover: false,
    click: false,
    drag: false,
    doubleClick: true,
    contextMenu: false,
  }
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  const drawn = scene.getEntityById(line.id)!
  let clicks = 0
  let doubleClicks = 0
  let contextMenus = 0
  canvas.on('click', () => {
    clicks += 1
  })
  canvas.on('doubleClick', () => {
    doubleClicks += 1
  })
  canvas.on('contextMenu', () => {
    contextMenus += 1
  })

  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.hoveredId).toBeNull()
  expect(scene.host.style.cursor).toBe('')
  scene.onClick(mouseEvent(400, 300))
  expect(canvas.getSelectedIds()).toEqual([])
  expect(clicks).toBe(0)

  scene.onDoubleClick(mouseEvent(400, 300))
  expect(doubleClicks).toBe(1)
  const blockedMenu = mouseEvent(400, 300)
  scene.onContextMenu(blockedMenu)
  expect(contextMenus).toBe(0)
  expect(blockedMenu.defaultPrevented).toBe(false)

  drawn.interaction = {
    hover: true,
    click: true,
    drag: false,
    doubleClick: false,
    contextMenu: true,
  }
  scene.onClick(mouseEvent(400, 300))
  expect(canvas.getSelectedIds()).toEqual([line.id])
  expect(clicks).toBe(1)
  scene.onDoubleClick(mouseEvent(400, 300))
  expect(doubleClicks).toBe(1)
  scene.onContextMenu(mouseEvent(400, 300))
  expect(contextMenus).toBe(1)
  canvas.destroy()
})

function navigationEvent(button: number) {
  const event = pointerEvent(400, 300) as PointerEvent & { stopped?: boolean }
  Object.assign(event, {
    button,
    buttons: button === 1 ? 4 : 0,
    defaultPrevented: false,
    preventDefault() {
      Object.assign(event, { defaultPrevented: true })
    },
    stopImmediatePropagation() {
      event.stopped = true
    },
  })
  return event
}

test('middle double-click on a standalone canvas fits like the menu command', () => {
  const line = makeLine('middle-fit', [10, 20], [130, 40], 'Fit target')
  const initial = { center: [300, 200] as [number, number], zoom: 2 }
  const { canvas } = mount({ entities: [line], viewport: initial, ui: false })
  const scene = internals(canvas)
  canvas.fitToView()
  const fitted = canvas.getViewport()
  canvas.setViewport(initial)
  const changes: string[] = []
  canvas.on('viewportChange', ({ reason }) => changes.push(reason))

  const event = (timeStamp: number, clientX = 400) =>
    Object.assign(navigationEvent(1), {
      pointerType: 'mouse',
      timeStamp,
      clientX,
    })
  const click = (time: number) => {
    scene.onViewportPointerDownCapture(event(time))
    scene.onPointerUp(event(time + 10))
  }
  click(10)
  expect(canvas.getViewport()).toEqual(initial)
  scene.onViewportPointerDownCapture(event(100))
  scene.onPointerMove(event(110, 420))
  scene.onPointerUp(event(120))
  click(200)
  expect(changes).toEqual([])
  click(800)
  expect(changes).toEqual([])
  scene.onPointerCancel(event(820))
  click(900)
  expect(changes).toEqual([])
  click(1000)
  expect(changes).toEqual(['fit'])
  expect(canvas.getViewport()).toEqual(fitted)
  click(1100)
  expect(changes).toEqual(['fit'])

  canvas.setInteractionOptions({ zoom: false })
  canvas.setViewport(initial)
  click(1200)
  click(1300)
  expect(canvas.getViewport()).toEqual(initial)
  canvas.destroy()
})

test('skips geometry picking for unrestricted navigation and inactive pointer tracking', () => {
  const line = makeLine('skip-navigation-pick', [-60, 0], [60, 0], '线段')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    interaction: { hover: false, click: false },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  const pick = spyOn(scene, 'findHitTarget')

  const pan = navigationEvent(1)
  const wheel = navigationEvent(0)
  scene.onViewportPointerDownCapture(pan)
  scene.onViewportWheelCapture(wheel as unknown as WheelEvent)
  scene.onPointerMove(pointerEvent(400, 300))
  expect(pick).not.toHaveBeenCalled()
  expect(pan.defaultPrevented).toBe(false)
  expect(wheel.defaultPrevented).toBe(false)

  // A renderer can retain and mutate the live entity without a scene rebuild.
  scene.getEntityById(line.id)!.interaction = { zoom: false }
  scene.onViewportPointerDownCapture(navigationEvent(1))
  expect(pick).not.toHaveBeenCalled()
  scene.onViewportWheelCapture(wheel as unknown as WheelEvent)
  expect(pick).toHaveBeenCalledTimes(1)
  expect(wheel.defaultPrevented).toBe(true)

  // Click alone still requires pointer tracking to set the cursor.
  canvas.setInteractionOptions({ click: true })
  scene.onPointerMove(pointerEvent(400, 300))
  expect(pick).toHaveBeenCalledTimes(2)
  expect(scene.host.style.cursor).toBe('pointer')
  pick.mockRestore()
  canvas.destroy()
})

test('still picks custom parts that can block viewport navigation', () => {
  const line = makeLine('part-navigation-pick', [-60, 0], [60, 0], '线段')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: () => [
      {
        node: new Rect({ x: -15, y: -15, width: 30, height: 30, fill: '#fff' }),
        interaction: false,
      },
    ],
  })
  const scene = internals(canvas)
  const pan = navigationEvent(1)
  const wheel = navigationEvent(0)
  scene.onViewportPointerDownCapture(pan)
  scene.onViewportWheelCapture(wheel as unknown as WheelEvent)
  expect(pan.defaultPrevented).toBe(true)
  expect(wheel.defaultPrevented).toBe(true)
  canvas.destroy()
})

test('captures middle-button pan and wheel zoom only for enabled targets', () => {
  const lower = makeLine('navigation-lower', [-60, 0], [60, 0], '下层')
  const upper = makeLine('navigation-upper', [-60, 0], [60, 0], '上层')
  upper.interaction = { pan: false, zoom: false }
  const { canvas } = mount({
    entities: [lower, upper],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  const drawnUpper = scene.getEntityById(upper.id)!

  const blockedPan = navigationEvent(1)
  scene.onViewportPointerDownCapture(blockedPan)
  expect(blockedPan.defaultPrevented).toBe(true)
  expect(blockedPan.stopped).toBe(true)
  const blockedWheel = navigationEvent(0) as unknown as WheelEvent & {
    stopped?: boolean
  }
  scene.onViewportWheelCapture(blockedWheel)
  expect(blockedWheel.defaultPrevented).toBe(true)
  expect(blockedWheel.stopped).toBe(true)

  // Ignoring a whole entity lets the lower entity accept native navigation.
  drawnUpper.interaction = false
  const allowedPan = navigationEvent(1)
  scene.onViewportPointerDownCapture(allowedPan)
  expect(allowedPan.defaultPrevented).toBe(false)
  expect(allowedPan.stopped).toBeUndefined()
  const allowedWheel = navigationEvent(0) as unknown as WheelEvent
  scene.onViewportWheelCapture(allowedWheel)
  expect(allowedWheel.defaultPrevented).toBe(false)
  expect(
    (allowedWheel as unknown as { stopped?: boolean }).stopped,
  ).toBeUndefined()

  // A canvas master switch still wins over an omitted target option.
  canvas.setInteractionOptions({ pan: false, zoom: false })
  const masterPan = navigationEvent(1)
  scene.onViewportPointerDownCapture(masterPan)
  expect(masterPan.defaultPrevented).toBe(true)
  expect(masterPan.stopped).toBe(true)
  const masterWheel = navigationEvent(0) as unknown as WheelEvent
  scene.onViewportWheelCapture(masterWheel)
  expect(masterWheel.defaultPrevented).toBe(true)
  expect((masterWheel as unknown as { stopped?: boolean }).stopped).toBe(true)

  canvas.destroy()
})

function draftingKey(
  key: string,
  init: Partial<KeyboardEvent> = {},
): KeyboardEvent & { defaultPrevented: boolean } {
  const event = {
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    repeat: false,
    isComposing: false,
    defaultPrevented: false,
    target: null,
    ...init,
  } as KeyboardEvent & { defaultPrevented: boolean }
  event.preventDefault = () => {
    event.defaultPrevented = true
  }
  return event
}

function draftingEntity<T extends CadEntityData['type']>(
  id: string,
  data: { type: T } & Record<string, unknown>,
): Extract<CadEntityData, { type: T }>
function draftingEntity(
  id: string,
  data: Record<string, unknown>,
): CadEntityData
function draftingEntity(
  id: string,
  data: Record<string, unknown>,
): CadEntityData {
  return createCadEntity({ ...data, id: testUuid(id) } as never).toObject()
}

test('line endpoint grips stretch one endpoint and midpoint grips translate the line', () => {
  const line = makeLine('grip-line', [-40, 0], [40, 0], '夹点线')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([line.id])

  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(410, 280))
  const moved = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(moved.start).toEqual([-30, 20])
  expect(moved.end).toEqual([50, 20])
  scene.onPointerUp(pointerEvent(410, 280))
  scene.onClick(mouseEvent(410, 280))

  scene.onPointerMove(pointerEvent(370, 280))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(370, 280))
  scene.onPointerMove(pointerEvent(380, 270))
  const stretched = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(stretched.start).toEqual([-20, 30])
  expect(stretched.end).toEqual([50, 20])
  scene.onPointerUp(pointerEvent(380, 270))
  scene.onClick(mouseEvent(380, 270))
  expect(canvas.getSelectedIds()).toEqual([line.id])
  canvas.destroy()
})

test('the move grip translates entities that expose a move grip', () => {
  const cases: {
    id: string
    data: Record<string, unknown>
    fields: string[]
    expected: Record<string, unknown>
  }[] = [
    {
      id: 'grip-circle',
      data: { type: 'circle', center: [0, 0], radius: 20 },
      fields: ['center', 'radius'],
      expected: { center: [10, 20], radius: 20 },
    },
    {
      id: 'grip-arc',
      data: {
        type: 'arc',
        center: [0, 0],
        radius: 20,
        startAngle: 0,
        endAngle: 90,
      },
      fields: ['center', 'radius', 'startAngle', 'endAngle'],
      expected: { center: [10, 20], radius: 20, startAngle: 0, endAngle: 90 },
    },
    {
      id: 'grip-ellipse',
      data: {
        type: 'ellipse',
        center: [0, 0],
        radiusX: 30,
        radiusY: 15,
        rotation: 25,
      },
      fields: ['center', 'radiusX', 'radiusY', 'rotation'],
      expected: { center: [10, 20], radiusX: 30, radiusY: 15, rotation: 25 },
    },
    {
      id: 'grip-mtext',
      data: {
        type: 'mtext',
        position: [0, 0],
        text: 'A',
        height: 10,
        rotation: 15,
      },
      fields: ['position', 'text', 'height', 'rotation'],
      expected: { position: [10, 20], text: 'A', height: 10, rotation: 15 },
    },
  ]
  for (const item of cases) {
    const data = draftingEntity(item.id, item.data)
    const { canvas } = mount({
      entities: [data] as never,
      viewport: { center: [0, 0], zoom: 1 },
      entityRenderer: filledShapeRenderer,
    })
    const scene = internals(canvas)
    canvas.setSelectedIds([data.id])
    scene.onPointerMove(pointerEvent(400, 300))
    scene.onPointerDown(pointerEvent(400, 300))
    scene.onPointerMove(pointerEvent(410, 280))
    expect(scene.draggingIds.has(data.id), item.id).toBe(true)
    const moved = canvas.getEntity(data.id)!.toObject() as unknown as Record<
      string,
      unknown
    >
    expect(
      Object.fromEntries(item.fields.map((field) => [field, moved[field]])),
      item.id,
    ).toEqual(item.expected)
    scene.onPointerUp(pointerEvent(410, 280))
    canvas.destroy()
  }
})

test('grouped entities expose a single move grip at the merged bounding-box center', () => {
  const first = makeLine('group-grip-first', [-40, 0], [40, 0], '组内一')
  const second = makeLine('group-grip-second', [-40, 20], [40, 20], '组内二')
  const { canvas } = mount({
    entities: [first, second],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.group([first.id, second.id])
  canvas.setSelectedIds([first.id])
  expect(canvas.getSelectedIds().sort()).toEqual([first.id, second.id].sort())

  // The line endpoint is still pickable inside the unit, but is not a grip.
  scene.onPointerMove(pointerEvent(360, 300))
  expect(scene.host.style.cursor).toBe('pointer')
  scene.onPointerDown(pointerEvent(360, 300))
  scene.onPointerMove(pointerEvent(385, 280))
  expect(scene.draggingIds.size).toBe(0)
  expect(
    (canvas.getEntity(first.id)!.toObject() as typeof first).start,
  ).toEqual([-40, 0])
  scene.onPointerUp(pointerEvent(385, 280))

  scene.onClick(mouseEvent(360, 300))
  // The single move grip sits at the merged bounds center [0, 10].
  scene.onPointerMove(pointerEvent(400, 290))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(400, 290))
  scene.onPointerMove(pointerEvent(410, 280))
  expect(
    (canvas.getEntity(first.id)!.toObject() as typeof first).start,
  ).toEqual([-30, 10])
  expect(
    (canvas.getEntity(second.id)!.toObject() as typeof second).start,
  ).toEqual([-30, 30])
  scene.onPointerUp(pointerEvent(410, 280))
  canvas.destroy()
})

test('orthographic dragging constrains to the dominant axis and cancels cleanly', () => {
  const line = makeLine('ortho-line', [-40, 0], [40, 0], '正交线')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([line.id])
  canvas.setOrthoEnabled(true)
  scene.onPointerMove(pointerEvent(400, 300))
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(413, 290))
  let current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-27, 0])
  expect(current.end).toEqual([53, 0])
  scene.onPointerMove(pointerEvent(403, 276))
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-40, 24])
  expect(current.end).toEqual([40, 24])
  const escaped = draftingKey('Escape')
  scene.onKeyDown(escaped)
  expect(escaped.defaultPrevented).toBe(true)
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-40, 0])
  expect(current.end).toEqual([40, 0])
  expect(scene.draggingIds.size).toBe(0)
  expect(scene.host.style.cursor).not.toBe('grabbing')
  scene.onPointerUp(pointerEvent(403, 276))
  canvas.destroy()
})

test('orthographic line endpoint grips constrain along the starting grip axis', () => {
  const line = makeLine('ortho-endpoint-line', [-40, 0], [40, 30], '正交端点')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([line.id])
  canvas.setOrthoEnabled(true)

  // The pointer moves mostly down; ortho constrains through the starting grip
  // point [40, 30], so the endpoint keeps x = 40.
  scene.onPointerMove(pointerEvent(440, 270))
  scene.onPointerDown(pointerEvent(440, 270))
  scene.onPointerMove(pointerEvent(445, 290))
  let current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-40, 0])
  expect(current.end).toEqual([40, 10])

  // A mostly-horizontal move keeps the endpoint on the y = 30 axis.
  scene.onPointerMove(pointerEvent(300, 190))
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-40, 0])
  expect(current.end).toEqual([-100, 30])

  scene.onKeyDown(draftingKey('Escape'))
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-40, 0])
  expect(current.end).toEqual([40, 30])
  scene.onPointerUp(pointerEvent(300, 190))

  // Stretching the start endpoint is anchored to its own grip point [-40, 0].
  scene.onPointerMove(pointerEvent(360, 300))
  scene.onPointerDown(pointerEvent(360, 300))
  scene.onPointerMove(pointerEvent(365, 280))
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-40, 20])
  expect(current.end).toEqual([40, 30])
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(365, 280))
  canvas.destroy()
})

test('object snapping wins over ortho when a precise snap is within tolerance', () => {
  const moving = makeLine(
    'ortho-snap-endpoint',
    [-40, 0],
    [40, 30],
    '正交端点捕捉',
  )
  const aligned = draftingEntity('ortho-snap-aligned', {
    type: 'line',
    start: [60, -10],
    end: [60, 10],
  })
  const offAxis = draftingEntity('ortho-snap-off-axis', {
    type: 'line',
    start: [60, 20],
    end: [80, 0],
  })
  const { canvas } = mount({
    entities: [moving, aligned, offAxis] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([moving.id])
  canvas.setObjectSnapEnabled(true)
  canvas.setOrthoEnabled(true)
  scene.onPointerMove(pointerEvent(440, 270))
  scene.onPointerDown(pointerEvent(440, 270))

  // The aligned line midpoint is the nearest snap, so it wins.
  scene.onPointerMove(pointerEvent(462, 296))
  let current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([-40, 0])
  expect(current.end).toEqual([60, 0])
  let gesture = (
    scene as unknown as {
      gesture: { snap?: { kind: string; point: number[] } } | null
    }
  ).gesture
  expect(gesture?.snap).toMatchObject({ kind: 'midpoint', point: [60, 0] })

  // A precise off-axis snap wins over ortho and pulls the endpoint to it.
  scene.onPointerMove(pointerEvent(468, 288))
  current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([-40, 0])
  expect(current.end).toEqual([70, 10])
  gesture = (
    scene as unknown as {
      gesture: { snap?: { kind: string; point: number[] } } | null
    }
  ).gesture
  expect(gesture?.snap).toMatchObject({ kind: 'midpoint', point: [70, 10] })
  scene.onPointerUp(pointerEvent(468, 288))
  canvas.destroy()
})

test('Shift temporarily enables orthographic dragging until key release', () => {
  const line = makeLine('shift-ortho-line', [-40, 0], [40, 0], '临时正交')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([line.id])
  scene.onPointerMove(pointerEvent(400, 300))
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(413, 290))
  let current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-27, 10])

  const down = draftingKey('Shift')
  scene.onKeyDown(down)
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-27, 0])
  expect(canvas.getOrthoEnabled()).toBe(false)
  // A repeated keydown must not toggle the override twice.
  scene.onKeyDown(draftingKey('Shift', { repeat: true }))
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-27, 0])

  const up = draftingKey('Shift')
  scene.onKeyUp(up)
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-27, 10])
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(413, 290))
  canvas.setOrthoEnabled(true)
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(Object.assign(pointerEvent(413, 290), { shiftKey: true }))
  current = canvas.getEntity(line.id)!.toObject() as typeof line
  expect(current.start).toEqual([-27, 0])
  expect(canvas.getOrthoEnabled()).toBe(true)
  canvas.destroy()
})

test('F3 and F8 toggle drawing aids through their window keyboard handler', () => {
  const { canvas } = mount({
    entities: [],
    viewport: { center: [0, 0], zoom: 1 },
  })
  const scene = internals(canvas)
  const changes: {
    objectSnapEnabled: boolean
    orthoEnabled: boolean
    originalEvent: KeyboardEvent | null
  }[] = []
  canvas.on('draftingChange', (event) => {
    changes.push(event)
  })

  const f3 = draftingKey('F3')
  scene.onKeyDown(f3)
  expect(f3.defaultPrevented).toBe(true)
  expect(canvas.getObjectSnapEnabled()).toBe(true)
  expect(canvas.getOrthoEnabled()).toBe(false)
  const repeated = draftingKey('F3', { repeat: true })
  scene.onKeyDown(repeated)
  expect(repeated.defaultPrevented).toBe(true)
  expect(canvas.getObjectSnapEnabled()).toBe(true)
  scene.onKeyDown(draftingKey('F8'))
  expect(canvas.getOrthoEnabled()).toBe(true)
  expect(changes).toHaveLength(2)
  expect(changes[0].originalEvent).toBe(f3)
  expect(changes[1]).toMatchObject({
    objectSnapEnabled: true,
    orthoEnabled: true,
  })

  const blocked = [
    draftingKey('F3', { ctrlKey: true }),
    draftingKey('F3', { altKey: true }),
    draftingKey('F3', { metaKey: true }),
    draftingKey('F3', { isComposing: true }),
    draftingKey('F3', { defaultPrevented: true }),
  ]
  for (const event of blocked) {
    scene.onKeyDown(event)
  }
  expect(blocked.slice(0, 4).every((event) => !event.defaultPrevented)).toBe(
    true,
  )
  expect(canvas.getObjectSnapEnabled()).toBe(true)
  const destroyed = (() => {
    canvas.destroy()
    return draftingKey('F3')
  })()
  scene.onKeyDown(destroyed)
  expect(destroyed.defaultPrevented).toBe(false)
  expect(() => canvas.getOrthoEnabled()).toThrow()
  expect(() => scene.onKeyUp(draftingKey('Shift'))).not.toThrow()
})

test('drafting shortcuts remain available from the owning command panel', () => {
  const { canvas, container } = mount({ entities: [] })
  const scene = internals(canvas)
  const panel = new FakeHTMLElement()
  panel.classList.add('cad-create-panel')
  const chrome = new FakeHTMLElement()
  chrome.classList.add('cad-workbench-chrome')
  const root = container.children[0]
  const f3 = draftingKey('F3', {
    composedPath: () => [panel, chrome, root] as unknown as EventTarget[],
  })
  scene.onKeyDown(f3)
  expect(f3.defaultPrevented).toBe(true)
  expect(canvas.getObjectSnapEnabled()).toBe(true)
  const foreignF8 = draftingKey('F8', {
    composedPath: () => [panel, chrome] as unknown as EventTarget[],
  })
  scene.onKeyDown(foreignF8)
  expect(foreignF8.defaultPrevented).toBe(false)
  expect(canvas.getOrthoEnabled()).toBe(false)
})

test('object snapping is opt-in, uses stationary geometry, and previews before release', () => {
  const moving = makeLine('snap-moving-line', [-40, 0], [40, 0], '移动线')
  const reference = draftingEntity('snap-reference', {
    type: 'line',
    start: [50, 30],
    end: [100, 30],
    visible: true,
  })
  const { canvas } = mount({
    entities: [moving, reference] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([moving.id])
  expect(canvas.getObjectSnapEnabled()).toBe(false)
  canvas.setObjectSnapEnabled(true)
  scene.onPointerMove(pointerEvent(400, 300))
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(449, 271))
  let current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([10, 30])
  expect(current.end).toEqual([90, 30])
  const gesture = (
    scene as unknown as {
      gesture: { snap?: { kind: string; point: number[] } } | null
    }
  ).gesture
  expect(gesture?.snap).toMatchObject({ kind: 'endpoint', point: [50, 30] })

  // Toggling snapping mid-drag recomputes from the stored pointer position.
  scene.onKeyDown(draftingKey('F3'))
  current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([9, 29])
  expect(current.end).toEqual([89, 29])
  scene.onKeyDown(draftingKey('F3'))
  current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([10, 30])
  scene.onPointerUp(pointerEvent(449, 271))
  // Object snap remains enabled for the next drag, and never references the moving unit.
  scene.onPointerMove(pointerEvent(450, 270))
  scene.onPointerDown(pointerEvent(450, 270))
  scene.onPointerMove(pointerEvent(411, 269))
  current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([-29, 31])
  expect(current.end).toEqual([51, 31])
  scene.onPointerUp(pointerEvent(411, 269))
  canvas.destroy()
})

test('object snapping wins over ortho and only references visible geometry', () => {
  const moving = makeLine('snap-types-moving', [-40, 0], [40, 0], '移动线')
  const vertical = draftingEntity('snap-vertical', {
    type: 'line',
    start: [30, -20],
    end: [30, 20],
  })
  const diagonal = draftingEntity('snap-diagonal', {
    type: 'line',
    start: [-10, 5],
    end: [40, 14],
  })
  const hidden = draftingEntity('snap-hidden', {
    type: 'circle',
    center: [55, 0],
    radius: 2,
    visible: false,
  })
  const { canvas } = mount({
    entities: [moving, vertical, diagonal, hidden] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([moving.id])
  canvas.setObjectSnapEnabled(true)
  canvas.setOrthoEnabled(true)
  scene.onPointerMove(pointerEvent(400, 300))
  scene.onPointerDown(pointerEvent(400, 300))

  // The nearby vertical midpoint is the nearest snap and wins.
  scene.onPointerMove(pointerEvent(431, 295))
  let current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([-10, 0])
  expect(current.end).toEqual([70, 0])

  // The diagonal endpoint snaps even though it leaves the horizontal axis.
  scene.onPointerMove(pointerEvent(381, 295))
  current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([-50, 5])
  expect(current.end).toEqual([30, 5])
  // A hidden circle is not a snap reference.
  scene.onPointerMove(pointerEvent(456, 300))
  current = canvas.getEntity(moving.id)!.toObject() as typeof moving
  expect(current.start).toEqual([16, 0])
  expect(current.end).toEqual([96, 0])
  scene.onPointerUp(pointerEvent(456, 300))
  canvas.destroy()
})

test('object snap geometry covers endpoints, midpoints, quadrants, centers, insertions and dimensions', () => {
  const data = (id: string, fields: Record<string, unknown>) =>
    createCadEntity({ ...fields, id: testUuid(id) } as never).toObject()
  const line = data('snap-kind-line', {
    type: 'line',
    start: [-20, 0],
    end: [20, 0],
  })
  expect(findObjectSnaps([line], [-19.5, 0.2], 1)).toEqual([
    { point: [-20, 0], kind: 'endpoint' },
  ])
  expect(findObjectSnaps([line], [0.5, 0.2], 1)[0]).toEqual({
    point: [0, 0],
    kind: 'midpoint',
  })

  const circle = data('snap-kind-circle', {
    type: 'circle',
    center: [5, 5],
    radius: 10,
  })
  expect(findObjectSnaps([circle], [5.2, 5.2], 1)).toEqual([
    { point: [5, 5], kind: 'center' },
  ])
  expect(findObjectSnaps([circle], [5.2, 15.2], 1)).toEqual([
    { point: [5, 15], kind: 'quadrant' },
  ])

  const arc = data('snap-kind-arc', {
    type: 'arc',
    center: [0, 0],
    radius: 10,
    startAngle: 0,
    endAngle: 90,
  })
  const arcMidpoints = findObjectSnaps([arc], [7.4, 6.7], 0.5)
  expect(arcMidpoints).toHaveLength(1)
  expect(arcMidpoints[0].kind).toBe('midpoint')
  expect(arcMidpoints[0].point[0]).toBeCloseTo(Math.SQRT1_2 * 10, 10)
  expect(arcMidpoints[0].point[1]).toBeCloseTo(Math.SQRT1_2 * 10, 10)
  expect(findObjectSnaps([arc], [-9.9, 0.1], 1)).toEqual([])
  expect(
    findObjectSnaps([arc], [10.1, 0.2], 1).map(({ kind }) => kind),
  ).toContain('endpoint')

  const ellipse = data('snap-kind-ellipse', {
    type: 'ellipse',
    center: [0, 0],
    radiusX: 20,
    radiusY: 10,
    rotation: 90,
  })
  expect(findObjectSnaps([ellipse], [0.1, 19.8], 1)).toEqual([
    { point: [0, 20], kind: 'quadrant' },
  ])

  const polyline = data('snap-kind-polyline', {
    type: 'polyline',
    points: [
      [0, 0],
      [20, 0],
      [20, 20],
    ],
    closed: true,
  })
  expect(
    findObjectSnaps([polyline], [0.1, 0.1], 0.5).map(({ kind }) => kind),
  ).toEqual(['endpoint'])
  const spline = data('snap-kind-spline', {
    type: 'spline',
    points: [
      [0, 0],
      [10, 10],
      [20, 0],
    ],
    closed: false,
  })
  expect(findObjectSnaps([spline], [10.2, 9.8], 1)).toEqual([
    { point: [10, 10], kind: 'node' },
  ])
  const text = data('snap-kind-mtext', {
    type: 'mtext',
    position: [3, 4],
    text: 'A',
    height: 5,
  })
  expect(findObjectSnaps([text], [3.2, 4.1], 1)).toEqual([
    { point: [3, 4], kind: 'insertion' },
  ])
  const dimension = data('snap-kind-dimension', {
    type: 'dimension',
    dimensionType: 'aligned',
    start: [-10, 0],
    end: [10, 0],
    dimensionLinePoint: [0, 8],
  })
  expect(findObjectSnaps([dimension], [0.2, 7.8], 1)).toEqual([
    { point: [0, 8], kind: 'node' },
  ])
})

test('object snap intersections include crossing lines and arcs, without edge-join false positives', () => {
  const first = draftingEntity('snap-cross-first', {
    type: 'line',
    start: [-10, -5],
    end: [20, 10],
  })
  const second = draftingEntity('snap-cross-second', {
    type: 'line',
    start: [-5, 10],
    end: [25, -5],
  })
  const crossings = findObjectSnaps([first, second], [7.5, 3.75], 1)
  expect(crossings.filter(({ kind }) => kind === 'intersection')).toEqual([
    { point: [7.5, 3.75], kind: 'intersection' },
  ])
  expect(
    findObjectSnaps([first, second], [9.5, 3], 1).some(
      ({ kind }) => kind === 'intersection',
    ),
  ).toBe(false)

  const tangent = draftingEntity('snap-tangent', {
    type: 'line',
    start: [-10, 0],
    end: [20, 0],
  })
  const circle = draftingEntity('snap-tangent-circle', {
    type: 'circle',
    center: [0, 5],
    radius: 5,
  })
  expect(findObjectSnaps([tangent, circle], [0.2, 0.2], 1)).toContainEqual({
    point: [0, 0],
    kind: 'intersection',
  })
  const polyline = draftingEntity('snap-edge-join', {
    type: 'polyline',
    points: [
      [0, 0],
      [20, 0],
      [20, 20],
    ],
    closed: true,
  })
  expect(
    findObjectSnaps([polyline], [0, 0], 0.01).some(
      ({ kind }) => kind === 'intersection',
    ),
  ).toBe(false)
  const sameLines = findObjectSnaps([first, first], [-10, -5], 0.01)
  expect(sameLines.filter(({ kind }) => kind === 'endpoint')).toHaveLength(1)
  expect(findObjectSnaps([first], [0, 0], Number.NaN)).toEqual([])
  expect(findObjectSnaps([first], [0, 0], -1)).toEqual([])
})

function expectPointClose(
  actual: readonly number[],
  expected: readonly number[],
  digits = 9,
) {
  expect(actual[0]).toBeCloseTo(expected[0], digits)
  expect(actual[1]).toBeCloseTo(expected[1], digits)
}

interface SelectedGripInfo {
  kind: string
  point: number[]
  index?: number
}

function selectedGripList(canvas: CadCanvas): SelectedGripInfo[] {
  const scene = internals(canvas)
  const grips = (
    scene as unknown as {
      selectedGrips(): Iterable<SelectedGripInfo>
    }
  ).selectedGrips()
  return [...grips].map((grip) => ({
    kind: grip.kind,
    point: [...grip.point],
    ...(grip.index === undefined ? {} : { index: grip.index }),
  }))
}

test('grips cover circle quadrants, arc tri-point recompute and rotated ellipse axes', () => {
  const circle = draftingEntity('shape-grip-circle', {
    type: 'circle',
    center: [10, 20],
    radius: 30,
  })
  const circleGrips = computeEntityGrips(circle)
  expect(circleGrips.map((grip) => grip.kind)).toEqual([
    'move',
    'quadrant',
    'quadrant',
    'quadrant',
    'quadrant',
  ])
  expect(circleGrips[0]).toEqual({ kind: 'move', point: [10, 20] })
  expect(circleGrips.slice(1).map((grip) => grip.index)).toEqual([
    0, 90, 180, 270,
  ])
  expectPointClose(circleGrips[1]!.point, [40, 20])
  expectPointClose(circleGrips[2]!.point, [10, 50])
  expectPointClose(circleGrips[3]!.point, [-20, 20])
  expectPointClose(circleGrips[4]!.point, [10, -10])

  const arc = draftingEntity('shape-grip-arc', {
    type: 'arc',
    center: [0, 0],
    radius: 20,
    startAngle: 30,
    endAngle: 150,
  })
  const arcGrips = computeEntityGrips(arc)
  expect(arcGrips.map((grip) => grip.kind)).toEqual([
    'move',
    'arc-start',
    'arc-mid',
    'arc-end',
  ])
  expect(arcGrips[0]).toEqual({ kind: 'move', point: [0, 0] })
  expectPointClose(arcGrips[1]!.point, [20 * Math.cos(Math.PI / 6), 10])
  expectPointClose(arcGrips[2]!.point, [0, 20])
  expectPointClose(arcGrips[3]!.point, [-20 * Math.cos(Math.PI / 6), 10])

  const fullArc = draftingEntity('shape-grip-full-arc', {
    type: 'arc',
    center: [0, 0],
    radius: 20,
    startAngle: 0,
    endAngle: 360,
  })
  expect(computeEntityGrips(fullArc).map((grip) => grip.kind)).toEqual([
    'move',
    'quadrant',
    'quadrant',
    'quadrant',
    'quadrant',
  ])

  const ellipse = draftingEntity('shape-grip-ellipse', {
    type: 'ellipse',
    center: [0, 0],
    radiusX: 30,
    radiusY: 15,
    rotation: 90,
  })
  const ellipseGrips = computeEntityGrips(ellipse)
  expect(ellipseGrips.map((grip) => grip.kind)).toEqual([
    'move',
    'axis-end',
    'axis-end',
    'axis-end',
    'axis-end',
  ])
  expect(ellipseGrips.slice(1).map((grip) => grip.index)).toEqual([0, 1, 2, 3])
  expectPointClose(ellipseGrips[1]!.point, [0, 30])
  expectPointClose(ellipseGrips[2]!.point, [0, -30])
  expectPointClose(ellipseGrips[3]!.point, [-15, 0])
  expectPointClose(ellipseGrips[4]!.point, [15, 0])
})

test('circle quadrant grips resize the radius and the center grip translates', () => {
  const circle = draftingEntity('grip-circle-quadrant', {
    type: 'circle',
    center: [0, 0],
    radius: 20,
  })
  const { canvas } = mount({
    entities: [circle] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  const dragEvents: {
    delta: number[]
    grip: { kind: string; point: number[] } | undefined
  }[] = []
  canvas.on('drag', (event) => {
    dragEvents.push({
      delta: [...event.delta],
      grip: event.grip
        ? { kind: event.grip.kind, point: [...event.grip.point] }
        : undefined,
    })
  })
  canvas.setSelectedIds([circle.id])
  const grips = selectedGripList(canvas)
  expect(grips.map((grip) => grip.kind)).toEqual([
    'move',
    'quadrant',
    'quadrant',
    'quadrant',
    'quadrant',
  ])
  expect(grips.slice(1).map((grip) => grip.index)).toEqual([0, 90, 180, 270])
  expectPointClose(grips[1]!.point, [20, 0])
  expectPointClose(grips[2]!.point, [0, 20])
  expectPointClose(grips[3]!.point, [-20, 0])
  expectPointClose(grips[4]!.point, [0, -20])

  // Right quadrant grip at CAD [20, 0] -> screen [420, 300].
  scene.onPointerMove(pointerEvent(420, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(420, 300))
  scene.onPointerMove(pointerEvent(435, 300))
  let current = canvas.getEntity(circle.id)!.toObject() as typeof circle
  expect(current.center).toEqual([0, 0])
  expect(current.radius).toBeCloseTo(35, 9)
  expect(dragEvents.at(-1)).toEqual({
    delta: [15, 0],
    grip: { kind: 'quadrant', point: [20, 0] },
  })
  // Collapsing the radius onto the center is invalid: keep the last valid frame.
  scene.onPointerMove(pointerEvent(400, 300))
  current = canvas.getEntity(circle.id)!.toObject() as typeof circle
  expect(current.radius).toBeCloseTo(35, 9)
  // Previews are always recomputed from the original snapshot, not accumulated.
  scene.onPointerMove(pointerEvent(440, 300))
  current = canvas.getEntity(circle.id)!.toObject() as typeof circle
  expect(current.radius).toBeCloseTo(40, 9)
  scene.onPointerUp(pointerEvent(440, 300))

  // The center grip still translates the whole circle and keeps the radius.
  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(410, 285))
  current = canvas.getEntity(circle.id)!.toObject() as typeof circle
  expect(current.center).toEqual([10, 15])
  expect(current.radius).toBeCloseTo(40, 9)
  scene.onPointerUp(pointerEvent(410, 285))
  canvas.destroy()
})

test('arc grips recompute radius and angles from the three arc points', () => {
  const arc = draftingEntity('grip-arc-three-points', {
    type: 'arc',
    center: [0, 0],
    radius: 20,
    startAngle: 0,
    endAngle: 180,
  })
  const { canvas } = mount({
    entities: [arc] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([arc.id])
  const grips = selectedGripList(canvas)
  expect(grips.map((grip) => grip.kind)).toEqual([
    'move',
    'arc-start',
    'arc-mid',
    'arc-end',
  ])
  expectPointClose(grips[1]!.point, [20, 0])
  expectPointClose(grips[2]!.point, [0, 20])
  expectPointClose(grips[3]!.point, [-20, 0])

  // Drag the end grip from CAD [-20, 0] to [-20, 20]: radius and end angle follow.
  scene.onPointerMove(pointerEvent(380, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(380, 300))
  scene.onPointerMove(pointerEvent(380, 280))
  let current = canvas.getEntity(arc.id)!.toObject() as typeof arc
  expect(current.center).toEqual([0, 0])
  expect(current.startAngle).toBeCloseTo(0, 9)
  expect(current.endAngle).toBeCloseTo(135, 9)
  expect(current.radius).toBeCloseTo(Math.hypot(20, 20), 9)
  scene.onKeyDown(draftingKey('Escape'))
  current = canvas.getEntity(arc.id)!.toObject() as typeof arc
  expect(current.endAngle).toBe(180)
  expect(current.radius).toBe(20)
  scene.onPointerUp(pointerEvent(380, 280))

  // Drag the start grip outward: radius grows and the start angle is preserved.
  scene.onPointerMove(pointerEvent(420, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(420, 300))
  scene.onPointerMove(pointerEvent(440, 300))
  current = canvas.getEntity(arc.id)!.toObject() as typeof arc
  expect(current.startAngle).toBeCloseTo(0, 9)
  expect(current.endAngle).toBe(180)
  expect(current.radius).toBeCloseTo(40, 9)
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(440, 300))

  // Drag the arc midpoint grip: only the radius changes, angles stay put.
  scene.onPointerMove(pointerEvent(400, 280))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(400, 280))
  scene.onPointerMove(pointerEvent(400, 290))
  current = canvas.getEntity(arc.id)!.toObject() as typeof arc
  expect(current.center).toEqual([0, 0])
  expect(current.startAngle).toBeCloseTo(0, 9)
  expect(current.endAngle).toBe(180)
  expect(current.radius).toBeCloseTo(10, 9)
  scene.onPointerUp(pointerEvent(400, 290))
  canvas.destroy()
})

test('full-circle arcs expose quadrant grips that resize the radius', () => {
  const arc = draftingEntity('grip-arc-full-circle', {
    type: 'arc',
    center: [0, 0],
    radius: 20,
    startAngle: 0,
    endAngle: 360,
  })
  const { canvas } = mount({
    entities: [arc] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([arc.id])
  expect(selectedGripList(canvas).map((grip) => grip.kind)).toEqual([
    'move',
    'quadrant',
    'quadrant',
    'quadrant',
    'quadrant',
  ])
  scene.onPointerMove(pointerEvent(420, 300))
  scene.onPointerDown(pointerEvent(420, 300))
  scene.onPointerMove(pointerEvent(425, 300))
  const current = canvas.getEntity(arc.id)!.toObject() as typeof arc
  expect(current.radius).toBeCloseTo(25, 9)
  expect(current.startAngle).toBe(0)
  expect(current.endAngle).toBe(360)
  scene.onPointerUp(pointerEvent(425, 300))
  canvas.destroy()
})

test('rotated ellipse axis grips edit local radii and reject a collapsed axis', () => {
  const ellipse = draftingEntity('grip-ellipse-axes', {
    type: 'ellipse',
    center: [0, 0],
    radiusX: 30,
    radiusY: 15,
    rotation: 90,
  })
  const { canvas } = mount({
    entities: [ellipse] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([ellipse.id])
  const grips = selectedGripList(canvas)
  expect(grips.map((grip) => grip.kind)).toEqual([
    'move',
    'axis-end',
    'axis-end',
    'axis-end',
    'axis-end',
  ])
  expectPointClose(grips[1]!.point, [0, 30])
  expectPointClose(grips[2]!.point, [0, -30])
  expectPointClose(grips[3]!.point, [-15, 0])
  expectPointClose(grips[4]!.point, [15, 0])

  // rotation 90: local +X points to world +Y. Index 0 sits at CAD [0, 30].
  scene.onPointerMove(pointerEvent(400, 270))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(400, 270))
  scene.onPointerMove(pointerEvent(400, 260))
  let current = canvas.getEntity(ellipse.id)!.toObject() as typeof ellipse
  expect(current.center).toEqual([0, 0])
  expect(current.radiusX).toBeCloseTo(40, 9)
  expect(current.radiusY).toBeCloseTo(15, 9)
  expect(current.rotation).toBe(90)
  // Collapsing the radius to zero is rejected; the last valid frame stays.
  scene.onPointerMove(pointerEvent(400, 300))
  current = canvas.getEntity(ellipse.id)!.toObject() as typeof ellipse
  expect(current.radiusX).toBeCloseTo(40, 9)
  scene.onKeyDown(draftingKey('Escape'))
  current = canvas.getEntity(ellipse.id)!.toObject() as typeof ellipse
  expect(current.radiusX).toBe(30)
  scene.onPointerUp(pointerEvent(400, 300))

  // Index 2 is the local +Y end, at CAD [-15, 0] because of the 90° rotation.
  scene.onPointerMove(pointerEvent(385, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(385, 300))
  scene.onPointerMove(pointerEvent(375, 300))
  current = canvas.getEntity(ellipse.id)!.toObject() as typeof ellipse
  expect(current.radiusX).toBeCloseTo(30, 9)
  expect(current.radiusY).toBeCloseTo(25, 9)
  expect(current.center).toEqual([0, 0])
  scene.onPointerUp(pointerEvent(375, 300))
  canvas.destroy()
})

test('polyline vertex grips move one point and edge grips translate both edge ends', () => {
  const polyline = draftingEntity('grip-polyline-open', {
    type: 'polyline',
    points: [
      [0, 0],
      [20, 0],
      [20, 20],
    ],
    closed: false,
  })
  const { canvas } = mount({
    entities: [polyline] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([polyline.id])
  const grips = selectedGripList(canvas)
  expect(grips.map((grip) => grip.kind)).toEqual([
    'vertex',
    'vertex',
    'vertex',
    'edge',
    'edge',
    'move',
  ])
  expect(grips.map((grip) => grip.index)).toEqual([0, 1, 2, 0, 1, undefined])
  expect(grips.slice(0, 3).map((grip) => grip.point)).toEqual([
    [0, 0],
    [20, 0],
    [20, 20],
  ])
  expect(grips.slice(3, 5).map((grip) => grip.point)).toEqual([
    [10, 0],
    [20, 10],
  ])
  expect(grips[5]?.point).toEqual([10, 10])

  // Move the whole open polyline, then cancel to exercise its other grips.
  scene.onPointerDown(pointerEvent(410, 290))
  scene.onPointerMove(pointerEvent(420, 275))
  expect(canvas.getEntity(polyline.id)?.toObject()).toMatchObject({
    points: [
      [10, 15],
      [30, 15],
      [30, 35],
    ],
    closed: false,
  })
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(420, 275))

  // Vertex 1 at CAD [20, 0] -> screen [420, 300]; drag to CAD [30, 15].
  scene.onPointerMove(pointerEvent(420, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(420, 300))
  scene.onPointerMove(pointerEvent(430, 285))
  let current = canvas.getEntity(polyline.id)!.toObject() as typeof polyline
  expect(current.points).toEqual([
    [0, 0],
    [30, 15],
    [20, 20],
  ])
  expect(current.closed).toBe(false)
  scene.onKeyDown(draftingKey('Escape'))
  current = canvas.getEntity(polyline.id)!.toObject() as typeof polyline
  expect(current.points).toEqual([
    [0, 0],
    [20, 0],
    [20, 20],
  ])
  scene.onPointerUp(pointerEvent(430, 285))

  // Edge 0 midpoint at CAD [10, 0] -> screen [410, 300]; drag +10 in CAD X.
  scene.onPointerMove(pointerEvent(410, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(410, 300))
  scene.onPointerMove(pointerEvent(420, 300))
  current = canvas.getEntity(polyline.id)!.toObject() as typeof polyline
  expect(current.points).toEqual([
    [10, 0],
    [30, 0],
    [20, 20],
  ])
  scene.onPointerUp(pointerEvent(420, 300))
  canvas.destroy()
})

test('closed polyline grips include the closing edge midpoint', () => {
  const closed = draftingEntity('grip-polyline-closed', {
    type: 'polyline',
    points: [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
    ],
    closed: true,
  })
  const grips = computeEntityGrips(closed)
  expect(grips.map((grip) => grip.kind)).toEqual([
    'vertex',
    'vertex',
    'vertex',
    'vertex',
    'edge',
    'edge',
    'edge',
    'edge',
    'move',
  ])
  expect(grips.slice(4, 8).map((grip) => grip.point)).toEqual([
    [10, 0],
    [20, 10],
    [10, 20],
    [0, 10],
  ])
  expect(grips.slice(4, 8).map((grip) => grip.index)).toEqual([0, 1, 2, 3])
  expect(grips[8]).toEqual({ kind: 'move', point: [10, 10] })

  const { canvas } = mount({
    entities: [closed] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([closed.id])
  // Closing edge midpoint at CAD [0, 10] -> screen [400, 290]; drag down to y = 0.
  scene.onPointerMove(pointerEvent(400, 290))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(400, 290))
  scene.onPointerMove(pointerEvent(400, 300))
  const current = canvas.getEntity(closed.id)!.toObject() as typeof closed
  expect(current.points).toEqual([
    [0, -10],
    [20, 0],
    [20, 20],
    [0, 10],
  ])
  expect(current.closed).toBe(true)
  scene.onPointerUp(pointerEvent(400, 300))
  canvas.destroy()
})

test('two-point polyline move grip does not cover the edge grip', () => {
  const polyline = draftingEntity('grip-polyline-two-points', {
    type: 'polyline',
    points: [
      [0, 0],
      [40, 0],
    ],
    closed: false,
  })
  const grips = computeEntityGrips(polyline)
  expect(grips.slice(2)).toEqual([
    { kind: 'edge', point: [20, 0], index: 0 },
    { kind: 'move', point: [20, 10] },
  ])
})

test('spline grips edit interpolation nodes and translate from the bounding-box center', () => {
  const points: [number, number][] = [
    [0, 0],
    [20, 20],
    [40, 0],
  ]
  const spline = draftingEntity('grip-spline', {
    type: 'spline',
    points,
    closed: false,
  })
  const bounds = getSplineBounds(points, false)
  const center: [number, number] = [
    (bounds.minX + bounds.maxX) / 2,
    (bounds.minY + bounds.maxY) / 2,
  ]
  const grips = computeEntityGrips(spline)
  expect(grips.slice(0, 3)).toEqual([
    { kind: 'node', point: [0, 0], index: 0 },
    { kind: 'node', point: [20, 20], index: 1 },
    { kind: 'node', point: [40, 0], index: 2 },
  ])
  expect(grips[3]!.kind).toBe('move')
  expectPointClose(grips[3]!.point, center)

  const { canvas } = mount({
    entities: [spline] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([spline.id])
  expect(selectedGripList(canvas).map((grip) => grip.kind)).toEqual([
    'node',
    'node',
    'node',
    'move',
  ])

  // Node 1 at CAD [20, 20] -> screen [420, 280]; drag to CAD [30, 30].
  scene.onPointerMove(pointerEvent(420, 280))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(420, 280))
  scene.onPointerMove(pointerEvent(430, 270))
  let current = canvas.getEntity(spline.id)!.toObject() as typeof spline
  expect(current.points).toEqual([
    [0, 0],
    [30, 30],
    [40, 0],
  ])
  scene.onKeyDown(draftingKey('Escape'))
  current = canvas.getEntity(spline.id)!.toObject() as typeof spline
  expect(current.points).toEqual(points)
  scene.onPointerUp(pointerEvent(430, 270))

  // Bounding-box center grip translates every interpolation point.
  const centerScreen: [number, number] = [400 + center[0], 300 - center[1]]
  scene.onPointerMove(pointerEvent(centerScreen[0], centerScreen[1]))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(centerScreen[0], centerScreen[1]))
  scene.onPointerMove(pointerEvent(centerScreen[0] + 10, centerScreen[1] - 20))
  current = canvas.getEntity(spline.id)!.toObject() as typeof spline
  expect(current.points).toEqual([
    [10, 20],
    [30, 40],
    [50, 20],
  ])
  scene.onPointerUp(pointerEvent(centerScreen[0] + 10, centerScreen[1] - 20))
  canvas.destroy()
})

test('mtext grips translate the insertion point and edit rotated wrap width', () => {
  const text = draftingEntity('grip-mtext-width', {
    type: 'mtext',
    position: [0, 0],
    text: 'AB',
    height: 10,
    width: 40,
    rotation: 30,
  })
  const radians = Math.PI / 6
  const grips = computeEntityGrips(text)
  expect(grips.map((grip) => grip.kind)).toEqual(['move', 'width'])
  expect(grips[0]).toEqual({ kind: 'move', point: [0, 0] })
  expectPointClose(grips[1]!.point, [
    40 * Math.cos(radians),
    40 * Math.sin(radians),
  ])

  const plain = draftingEntity('grip-mtext-plain', {
    type: 'mtext',
    position: [5, 5],
    text: 'X',
    height: 8,
  })
  expect(computeEntityGrips(plain)).toEqual([{ kind: 'move', point: [5, 5] }])

  const { canvas } = mount({
    entities: [text] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([text.id])
  const widthPoint = grips[1]!.point
  const widthScreen: [number, number] = [
    400 + widthPoint[0],
    300 - widthPoint[1],
  ]
  // Drag 10 units along the rotated local X axis: width grows from 40 to 50.
  const alongX = [10 * Math.cos(radians), 10 * Math.sin(radians)] as const
  scene.onPointerMove(pointerEvent(widthScreen[0], widthScreen[1]))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(widthScreen[0], widthScreen[1]))
  scene.onPointerMove(
    pointerEvent(widthScreen[0] + alongX[0], widthScreen[1] - alongX[1]),
  )
  let current = canvas.getEntity(text.id)!.toObject() as typeof text
  expect(current.width).toBeCloseTo(50, 9)
  expect(current.position).toEqual([0, 0])
  expect(current.rotation).toBe(30)
  expect(current.text).toBe('AB')
  expect(current.height).toBe(10)
  scene.onKeyDown(draftingKey('Escape'))
  current = canvas.getEntity(text.id)!.toObject() as typeof text
  expect(current.width).toBe(40)
  scene.onPointerUp(
    pointerEvent(widthScreen[0] + alongX[0], widthScreen[1] - alongX[1]),
  )

  // Insertion grip at CAD [0, 0] -> screen [400, 300]; drag by CAD [10, 10].
  scene.onPointerMove(pointerEvent(400, 300))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(410, 290))
  current = canvas.getEntity(text.id)!.toObject() as typeof text
  expect(current.position).toEqual([10, 10])
  expect(current.width).toBe(40)
  expect(current.rotation).toBe(30)
  scene.onPointerUp(pointerEvent(410, 290))
  canvas.destroy()
})

test('dimension text moves only through its selected grip', () => {
  const dimension = draftingEntity('grip-dim-text', {
    type: 'dimension',
    dimensionType: 'aligned',
    start: [0, 0],
    end: [40, 0],
    dimensionLinePoint: [20, 15],
    textOverride: 'Dimension label',
    dimOverride: { dimgap: 20 },
  }) as CadAlignedDimensionData
  const { canvas } = mount({
    entities: [dimension],
    viewport: { center: [0, 0], zoom: 1 },
  })
  const scene = internals(canvas)
  const current = () =>
    canvas.getEntity(dimension.id)!.toObject() as CadAlignedDimensionData
  const before = current()
  const [x, y] = getDimensionLayout(dimension).text.position
  const sx = 400 + x
  const sy = 300 - y
  const markers = () =>
    scene.overlayLayer.children.filter((node) => node.fill === '#0891b2')

  expect(markers()).toHaveLength(0)
  scene.onPointerDown(pointerEvent(sx, sy))
  scene.onPointerMove(pointerEvent(sx + 30, sy - 10))
  scene.onPointerUp(pointerEvent(sx + 30, sy - 10))
  expect(current()).toEqual(before)

  scene.onClick(mouseEvent(sx, sy))
  expect(canvas.getSelectedIds()).toEqual([dimension.id])
  expect(markers()).toHaveLength(4)

  // Clicking within the label but outside the grip still cannot move it.
  expect(scene.findHitTarget([x + 12, y])?.entity.id).toBe(dimension.id)
  scene.onPointerDown(pointerEvent(sx + 12, sy))
  scene.onPointerMove(pointerEvent(sx + 30, sy - 10))
  scene.onPointerUp(pointerEvent(sx + 30, sy - 10))
  expect(current()).toEqual(before)

  scene.onPointerMove(pointerEvent(sx, sy))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(sx, sy))
  scene.onPointerMove(pointerEvent(sx + 30, sy - 10))
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(sx + 30, sy - 10))
  expect(current()).toEqual(before)

  scene.onPointerDown(pointerEvent(sx, sy))
  scene.onPointerMove(pointerEvent(sx + 30, sy - 10))
  scene.onPointerUp(pointerEvent(sx + 30, sy - 10))
  expect(current()).toEqual({ ...before, textPosition: [x + 30, y + 10] })
  canvas.setSelectedIds([])
  expect(markers()).toHaveLength(0)
  canvas.destroy()
})

test('named dimension styles update rendering and hit geometry without rewriting overrides', () => {
  const dimension = draftingEntity('managed-dimension', {
    type: 'dimension',
    dimensionType: 'aligned',
    start: [0, 0],
    end: [100, 0],
    dimensionLinePoint: [0, 20],
    color: '#ff0000',
    dimOverride: { dimasz: 4 },
  }) as CadAlignedDimensionData
  const locked = {
    ...dimension,
    id: testUuid('locked-dimension'),
    layer: 'LOCKED',
  }
  const { canvas } = mount({
    layers: [{ name: 'LOCKED', locked: true }],
    entities: [dimension, locked],
    viewport: { center: [0, 0], zoom: 1 },
  })
  const scene = internals(canvas)
  const renderedPart = (name: string) =>
    scene.entityViews
      .get(dimension.id)!
      .children!.find((node) => node.name === name)!
  const renderedText = () => renderedPart('dimension-text')
  const actions: string[] = []
  const updates: string[][] = []
  canvas.on('dimensionStyleChange', (event) => {
    actions.push(event.action)
    event.styles[0]!.name = 'Detached'
  })
  canvas.on('entitiesChange', (event) => updates.push(event.updatedIds))

  expect(canvas.getActiveDimensionStyleId()).toBe('standard')
  const style = canvas.addDimensionStyle({
    name: '  Technical  ',
    dimtxt: 8,
    dimasz: 3,
    dimgap: 25,
    dimscale: 2,
  })
  expect(style.name).toBe('Technical')
  style.dimtxt = 99
  expect(canvas.getDimensionStyle(style.id)?.dimtxt).toBe(8)
  expect(() => canvas.addDimensionStyle({ name: 'TECHNICAL' })).toThrow(
    'Duplicate',
  )
  expect(() =>
    canvas.updateDimensionStyle('standard', { name: 'Other' }),
  ).toThrow('Standard')

  canvas.setActiveDimensionStyle(style.id)
  expect(() => canvas.removeDimensionStyle(style.id)).toThrow('current')
  expect(
    canvas.applyDimensionStyle(
      [dimension.id, locked.id, dimension.id],
      style.id,
    ),
  ).toEqual([dimension.id])
  expect(canvas.applyDimensionStyle([dimension.id], style.id)).toEqual([])
  expect(updates).toEqual([[dimension.id]])
  expect(canvas.getEntity(locked.id)?.toObject()).not.toHaveProperty(
    'dimensionStyleId',
  )
  expect(canvas.getEntity(dimension.id)?.toObject()).toEqual({
    ...dimension,
    dimensionStyleId: style.id,
  })
  expect(renderedText()).toMatchObject({
    fill: '#ff0000',
    fontSize: 16,
  })
  expect(renderedPart('dimension-line').stroke).toBe('#ff0000')
  expect(renderedPart('extension-line-0').stroke).toBe('#ff0000')
  expect(renderedPart('arrow-0').fill).toBe('#ff0000')
  const textLocation = (offset: number) =>
    getDimensionLayout({ ...dimension, dimOverride: { dimgap: offset } }).text
      .position
  expect(hitEntity(scene, textLocation(50))?.id).toBe(dimension.id)
  canvas.updateDimensionStyle(style.id, {
    dimgap: 65,
    dimtxt: 12,
  })
  expect(renderedText()).toMatchObject({ fill: '#ff0000', fontSize: 24 })
  expect(hitEntity(scene, textLocation(50))).toBeNull()
  expect(hitEntity(scene, textLocation(130))?.id).toBe(dimension.id)
  canvas.setActiveDimensionStyle('standard')
  expect(() => canvas.removeDimensionStyle(style.id)).toThrow('in use')
  canvas.applyDimensionStyle([dimension.id], 'standard')
  expect(canvas.removeDimensionStyle(style.id)).toBe(true)
  expect(canvas.getDimensionStyles()).toEqual([
    { id: 'standard', name: 'Standard' },
  ])
  expect(actions).toEqual([
    'add',
    'set-active',
    'update',
    'set-active',
    'remove',
  ])
  canvas.destroy()
})

test('dimension style documents restore definitions and scaled block references', () => {
  const dimension = draftingEntity('style-block-source', {
    type: 'dimension',
    dimensionType: 'aligned',
    start: [0, 0],
    end: [40, 0],
    dimensionLinePoint: [0, 10],
    dimensionStyleId: 'detail',
    dimOverride: { dimgap: 3 },
  })
  const { canvas } = mount({
    dimensionStyles: [
      { id: 'detail', name: 'Detail', dimtxt: 5, dimscale: 1.5 },
    ],
    activeDimensionStyleId: 'detail',
    entities: [dimension],
  })
  canvas.createBlock('DETAIL-DIM', [dimension.id], [0, 0])
  const instance = canvas.insertBlock('DETAIL-DIM', [100, 0], { scale: 2 })
  const member = instance.entityIds[0]!
  expect(canvas.getEntity(member)?.toObject()).toMatchObject({
    dimensionStyleId: 'detail',
    dimOverride: { dimgap: 3, dimscale: 3 },
  })
  const memberData = canvas.getEntity(member)?.toObject()
  expect(memberData?.type === 'dimension' && memberData.dimOverride).toEqual({
    dimgap: 3,
    dimscale: 3,
  })
  const json = canvas.exportToJson()
  const { canvas: copy } = mount({})
  const actions: string[] = []
  copy.on('dimensionStyleChange', ({ action }) => actions.push(action))
  copy.importJson(json)
  expect(copy.exportToJson()).toBe(json)
  expect(copy.getActiveDimensionStyleId()).toBe('detail')
  const fontSize = (id: string) =>
    (
      internals(copy)
        .entityViews.get(id)!
        .children!.find(
          (node) => node.name === 'dimension-text',
        ) as InstanceType<typeof Text>
    ).fontSize
  expect(fontSize(dimension.id)).toBe(7.5)
  expect(fontSize(member)).toBe(15)

  const broken = copy.exportDocument()
  broken.dimensionStyles = []
  broken.activeDimensionStyleId = 'standard'
  expect(() => copy.importDocument(broken)).toThrow(
    'blocks[0].entities[0].dimensionStyleId',
  )
  expect(copy.exportToJson()).toBe(json)
  copy.updateDimensionStyle('detail', { dimtxt: 7 })
  expect(fontSize(member)).toBe(21)
  expect(actions).toEqual(['import', 'update'])
  copy.destroy()
  canvas.destroy()
})

test('dimension grips edit definition points, line offset and arc radius', () => {
  const aligned = draftingEntity('grip-dim-aligned', {
    type: 'dimension',
    dimensionType: 'aligned',
    start: [0, 0],
    end: [40, 0],
    dimensionLinePoint: [20, 15],
  }) as CadAlignedDimensionData
  expect(computeEntityGrips(aligned)).toEqual([
    {
      kind: 'dimension-text',
      point: getDimensionLayout(aligned).text.position,
    },
    { kind: 'definition', point: [0, 0], index: 0 },
    { kind: 'definition', point: [40, 0], index: 1 },
    { kind: 'offset', point: [20, 15] },
  ])
  const linear = draftingEntity('grip-dim-linear', {
    type: 'dimension',
    dimensionType: 'linear',
    start: [0, 0],
    end: [40, 0],
    dimensionLinePoint: [20, 10],
    axis: 'horizontal',
  }) as CadLinearDimensionData
  expect(computeEntityGrips(linear)).toEqual([
    { kind: 'dimension-text', point: getDimensionLayout(linear).text.position },
    { kind: 'definition', point: [0, 0], index: 0 },
    { kind: 'definition', point: [40, 0], index: 1 },
    { kind: 'offset', point: [20, 10] },
  ])
  const angular = draftingEntity('grip-dim-angular', {
    type: 'dimension',
    dimensionType: 'angular',
    center: [0, 0],
    start: [20, 0],
    end: [0, 20],
    radius: 20,
  }) as CadAngularDimensionData
  const angularGrips = computeEntityGrips(angular)
  expect(angularGrips.map((grip) => grip.kind)).toEqual([
    'dimension-text',
    'definition',
    'definition',
    'definition',
    'radius',
  ])
  expect(angularGrips.slice(1, 4)).toEqual([
    { kind: 'definition', point: [0, 0], index: 0 },
    { kind: 'definition', point: [20, 0], index: 1 },
    { kind: 'definition', point: [0, 20], index: 2 },
  ])
  expectPointClose(angularGrips[4]!.point, [
    20 * Math.cos(Math.PI / 4),
    20 * Math.sin(Math.PI / 4),
  ])

  const { canvas } = mount({
    entities: [aligned, linear, angular] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.setSelectedIds([aligned.id])

  // Offset grip at CAD [20, 15] -> screen [420, 285]; drag up by CAD +20 Y.
  scene.onPointerMove(pointerEvent(420, 285))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(420, 285))
  scene.onPointerMove(pointerEvent(420, 265))
  let current = canvas.getEntity(aligned.id)!.toObject() as typeof aligned
  expect(current.dimensionLinePoint).toEqual([20, 35])
  expect(current.start).toEqual([0, 0])
  expect(current.end).toEqual([40, 0])
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(420, 265))

  // Start definition grip at CAD [0, 0] -> screen [400, 300].
  scene.onPointerMove(pointerEvent(400, 300))
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(390, 310))
  current = canvas.getEntity(aligned.id)!.toObject() as typeof aligned
  expect(current.start).toEqual([-10, -10])
  expect(current.end).toEqual([40, 0])
  expect(current.dimensionLinePoint).toEqual([20, 15])
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(390, 310))

  // End definition grip at CAD [40, 0] -> screen [440, 300].
  scene.onPointerMove(pointerEvent(440, 300))
  scene.onPointerDown(pointerEvent(440, 300))
  scene.onPointerMove(pointerEvent(450, 300))
  current = canvas.getEntity(aligned.id)!.toObject() as typeof aligned
  expect(current.end).toEqual([50, 0])
  expect(current.start).toEqual([0, 0])
  scene.onPointerUp(pointerEvent(450, 300))

  // Linear dimensions keep their axis while their definition points move.
  canvas.setSelectedIds([linear.id])
  scene.onPointerMove(pointerEvent(400, 300))
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(410, 290))
  const linearCurrent = canvas.getEntity(linear.id)!.toObject() as typeof linear
  expect(linearCurrent.start).toEqual([10, 10])
  expect(linearCurrent.axis).toBe('horizontal')
  expect(linearCurrent.dimensionLinePoint).toEqual([20, 10])
  scene.onPointerUp(pointerEvent(410, 290))

  // Angular radius grip at the 45° arc midpoint.
  canvas.setSelectedIds([angular.id])
  const radiusGrip = angularGrips[4]!.point
  const radiusScreen: [number, number] = [
    400 + radiusGrip[0],
    300 - radiusGrip[1],
  ]
  scene.onPointerMove(pointerEvent(radiusScreen[0], radiusScreen[1]))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(radiusScreen[0], radiusScreen[1]))
  scene.onPointerMove(pointerEvent(radiusScreen[0], radiusScreen[1] - 10))
  let angularCurrent = canvas
    .getEntity(angular.id)!
    .toObject() as typeof angular
  expect(angularCurrent.radius).toBeCloseTo(
    Math.hypot(radiusGrip[0], radiusGrip[1] + 10),
    9,
  )
  expect(angularCurrent.center).toEqual([0, 0])
  expect(angularCurrent.start).toEqual([20, 0])
  expect(angularCurrent.end).toEqual([0, 20])
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(radiusScreen[0], radiusScreen[1] - 10))

  // Center definition grip at CAD [0, 0] -> screen [400, 300]; drag to CAD [10, 10].
  scene.onPointerMove(pointerEvent(400, 300))
  scene.onPointerDown(pointerEvent(400, 300))
  scene.onPointerMove(pointerEvent(410, 290))
  angularCurrent = canvas.getEntity(angular.id)!.toObject() as typeof angular
  expect(angularCurrent.center).toEqual([10, 10])
  expect(angularCurrent.start).toEqual([20, 0])
  expect(angularCurrent.end).toEqual([0, 20])
  expect(angularCurrent.radius).toBe(20)
  scene.onKeyDown(draftingKey('Escape'))
  scene.onPointerUp(pointerEvent(410, 290))

  // End definition grip at CAD [0, 20] -> screen [400, 280].
  scene.onPointerMove(pointerEvent(400, 280))
  scene.onPointerDown(pointerEvent(400, 280))
  scene.onPointerMove(pointerEvent(380, 280))
  angularCurrent = canvas.getEntity(angular.id)!.toObject() as typeof angular
  expect(angularCurrent.end).toEqual([-20, 20])
  expect(angularCurrent.center).toEqual([0, 0])
  expect(angularCurrent.start).toEqual([20, 0])
  scene.onPointerUp(pointerEvent(380, 280))
  canvas.destroy()
})

test('block instances expose one merged-center grip and translate atomically', () => {
  const first = makeLine('block-grip-first', [-40, 0], [40, 0], '块线一')
  const second = makeLine('block-grip-second', [-40, 20], [40, 20], '块线二')
  const { canvas } = mount({
    entities: [first, second],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.createBlock('GRIP-BLOCK', [first.id, second.id], [0, 0])
  const instance = canvas.insertBlock('GRIP-BLOCK', [100, 0])
  const [firstId, secondId] = instance.entityIds as [string, string]
  const dragEvents: {
    delta: number[]
    affectedIds: string[]
    grip: { kind: string; point: number[] } | undefined
  }[] = []
  canvas.on('drag', (event) => {
    dragEvents.push({
      delta: [...event.delta],
      affectedIds: [...event.affectedIds],
      grip: event.grip
        ? { kind: event.grip.kind, point: [...event.grip.point] }
        : undefined,
    })
  })
  canvas.setSelectedIds([firstId])
  const grips = selectedGripList(canvas)
  expect(grips).toHaveLength(1)
  expect(grips[0]).toEqual({ kind: 'move', point: [100, 10] })

  // Member endpoints are not grips inside a block instance.
  scene.onPointerMove(pointerEvent(460, 300))
  expect(scene.host.style.cursor).toBe('pointer')
  scene.onPointerDown(pointerEvent(460, 300))
  scene.onPointerMove(pointerEvent(470, 290))
  expect(scene.draggingIds.size).toBe(0)
  scene.onPointerUp(pointerEvent(470, 290))

  // The single move grip sits at the merged bounds center [100, 10].
  scene.onPointerMove(pointerEvent(500, 290))
  expect(scene.host.style.cursor).toBe('grab')
  scene.onPointerDown(pointerEvent(500, 290))
  scene.onPointerMove(pointerEvent(510, 280))
  const movedFirst = canvas.getEntity(firstId)!.toObject() as typeof first
  const movedSecond = canvas.getEntity(secondId)!.toObject() as typeof second
  expect(movedFirst.start).toEqual([70, 10])
  expect(movedFirst.end).toEqual([150, 10])
  expect(movedSecond.start).toEqual([70, 30])
  expect(movedSecond.end).toEqual([150, 30])
  expect(dragEvents.at(-1)).toEqual({
    delta: [10, 10],
    affectedIds: [firstId, secondId],
    grip: { kind: 'move', point: [100, 10] },
  })
  scene.onPointerUp(pointerEvent(510, 280))
  canvas.destroy()
})

test('a group with a non-draggable member exposes no grip', () => {
  const first = makeLine('group-blocked-first', [-40, 0], [40, 0], '组内一')
  const second = draftingEntity('group-blocked-second', {
    type: 'line',
    start: [-40, 20],
    end: [40, 20],
    interaction: { drag: false },
  })
  const { canvas } = mount({
    entities: [first, second] as never,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: filledShapeRenderer,
  })
  const scene = internals(canvas)
  canvas.group([first.id, second.id])
  canvas.setSelectedIds([first.id])
  expect(selectedGripList(canvas)).toHaveLength(0)
  scene.onPointerMove(pointerEvent(400, 290))
  scene.onPointerDown(pointerEvent(400, 290))
  scene.onPointerMove(pointerEvent(410, 280))
  expect(scene.draggingIds.size).toBe(0)
  scene.onPointerUp(pointerEvent(410, 280))
  expect(
    (canvas.getEntity(first.id)!.toObject() as typeof first).start,
  ).toEqual([-40, 0])
  canvas.destroy()
})

test('drafting options API reads, updates and never persists into documents', () => {
  const { canvas } = mount({
    entities: [],
    viewport: { center: [0, 0], zoom: 1 },
    drafting: { objectSnapEnabled: true },
  })
  expect(canvas.getDraftingOptions()).toEqual({
    objectSnapEnabled: true,
    orthoEnabled: false,
  })
  const changes: {
    type: string
    objectSnapEnabled: boolean
    orthoEnabled: boolean
    originalEvent: KeyboardEvent | null
  }[] = []
  canvas.on('draftingChange', (event) => {
    changes.push({
      type: event.type,
      objectSnapEnabled: event.objectSnapEnabled,
      orthoEnabled: event.orthoEnabled,
      originalEvent: event.originalEvent,
    })
  })
  canvas.setDraftingOptions({ orthoEnabled: true })
  expect(canvas.getDraftingOptions()).toEqual({
    objectSnapEnabled: true,
    orthoEnabled: true,
  })
  expect(changes).toEqual([
    {
      type: 'draftingChange',
      objectSnapEnabled: true,
      orthoEnabled: true,
      originalEvent: null,
    },
  ])
  // Same values or an empty patch never emit another change.
  canvas.setDraftingOptions({ orthoEnabled: true })
  canvas.setDraftingOptions({})
  expect(changes).toHaveLength(1)
  // F3/F8 keyboard toggles stay in sync with the options getter.
  internals(canvas).onKeyDown(draftingKey('F3'))
  expect(canvas.getDraftingOptions()).toEqual({
    objectSnapEnabled: false,
    orthoEnabled: true,
  })
  expect(changes).toHaveLength(2)
  expect(changes[1]!.originalEvent).not.toBeNull()
  canvas.setDraftingOptions({ objectSnapEnabled: false, orthoEnabled: false })
  expect(canvas.getDraftingOptions()).toEqual({
    objectSnapEnabled: false,
    orthoEnabled: false,
  })
  expect(changes).toHaveLength(3)
  expect(changes[2]!.originalEvent).toBeNull()

  for (const invalid of [null, 'snap', 3, []]) {
    expect(() => canvas.setDraftingOptions(invalid as never)).toThrow(TypeError)
  }
  // Drafting state is session-only: never part of documents or JSON exports.
  canvas.setDraftingOptions({ objectSnapEnabled: true, orthoEnabled: true })
  expect(JSON.stringify(canvas.exportDocument())).not.toContain('orthoEnabled')
  expect(JSON.stringify(canvas.exportDocument())).not.toContain(
    'objectSnapEnabled',
  )
  expect(canvas.exportToJson()).not.toContain('orthoEnabled')
  expect(canvas.exportToJson()).not.toContain('objectSnapEnabled')

  // Clones start with both drafting modes off.
  const cloneContainer = new FakeHTMLElement()
  const clone = canvas.clone(cloneContainer as unknown as HTMLElement)
  expect(clone.getDraftingOptions()).toEqual({
    objectSnapEnabled: false,
    orthoEnabled: false,
  })
  clone.destroy()

  canvas.destroy()
  expect(() => canvas.getDraftingOptions()).toThrow()
  expect(() => canvas.setDraftingOptions({})).toThrow()
  expect(() =>
    mount({
      entities: [],
      drafting: { orthoEnabled: 'yes' as never },
    }),
  ).toThrow(TypeError)
})

// A per-entity box placed at the line start lets selection-mode tests click
// distinct targets without depending on the DOM drawing canvas.
const positionedShapeRenderer: CadEntityRenderer = ({ entity }) => {
  const [x, y] = (entity.toObject() as { start: [number, number] }).start
  return new Rect({ x: x - 20, y: y - 20, width: 40, height: 40, fill: '#fff' })
}

function mountSelectionMode(
  mode: 'single' | 'multiple' | undefined,
  entities: CadEntityData[],
) {
  return mount({
    entities,
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: positionedShapeRenderer,
    ...(mode === undefined ? {} : { selectionMode: mode }),
  })
}

test('selection mode defaults to single and replaces the selection on click', () => {
  const first = makeLine('mode-single-first', [-200, 0], [-160, 0], '单选一')
  const second = makeLine('mode-single-second', [0, 0], [40, 0], '单选二')
  const { canvas } = mountSelectionMode(undefined, [first, second])
  const scene = internals(canvas)
  expect(canvas.getSelectionMode()).toBe('single')

  scene.onClick(mouseEvent(200, 300))
  expect(canvas.getSelectedIds()).toEqual([first.id])
  scene.onClick(mouseEvent(200, 300))
  expect(canvas.getSelectedIds()).toEqual([first.id])
  scene.onClick(mouseEvent(400, 300))
  expect(canvas.getSelectedIds()).toEqual([second.id])
  canvas.destroy()
})

test('multiple selection mode adds plainly clicked entities and keeps modifiers toggling', () => {
  const first = makeLine('mode-multiple-first', [-200, 0], [-160, 0], '多选一')
  const second = makeLine('mode-multiple-second', [0, 0], [40, 0], '多选二')
  const third = makeLine('mode-multiple-third', [200, 0], [240, 0], '多选三')
  const { canvas } = mountSelectionMode('multiple', [first, second, third])
  const scene = internals(canvas)
  expect(canvas.getSelectionMode()).toBe('multiple')

  const events: string[][] = []
  canvas.on('selectionChange', (event) => events.push([...event.selectedIds]))

  scene.onClick(mouseEvent(200, 300))
  expect(canvas.getSelectedIds()).toEqual([first.id])
  scene.onClick(mouseEvent(400, 300))
  expect(canvas.getSelectedIds()).toEqual([first.id, second.id])
  // Clicking an already-selected entity is a no-op, not a toggle.
  scene.onClick(mouseEvent(200, 300))
  expect(canvas.getSelectedIds()).toEqual([first.id, second.id])
  expect(events).toEqual([[first.id], [first.id, second.id]])

  // A modifier click still toggles the whole unit.
  scene.onClick(Object.assign(mouseEvent(400, 300), { shiftKey: true }))
  expect(canvas.getSelectedIds()).toEqual([first.id])
  scene.onClick(Object.assign(mouseEvent(600, 300), { ctrlKey: true }))
  expect(canvas.getSelectedIds()).toEqual([first.id, third.id])

  // Clicking empty canvas still clears the whole selection.
  scene.onClick(mouseEvent(700, 60))
  expect(canvas.getSelectedIds()).toEqual([])
  canvas.destroy()
})

test('blank clicks can preserve selection without disabling explicit clearing', () => {
  const line = makeLine('retained-selection', [0, 0], [40, 0], '保留选择')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
    entityRenderer: positionedShapeRenderer,
    clearSelectionOnBlankClick: false,
    selectionMode: 'multiple',
  })
  const scene = internals(canvas)
  scene.onClick(mouseEvent(400, 300))
  scene.onClick(mouseEvent(700, 60))
  expect(canvas.getSelectedIds()).toEqual([line.id])
  canvas.setSelectionMode('single')
  scene.onClick(mouseEvent(700, 60))
  expect(canvas.getSelectedIds()).toEqual([line.id])
  canvas.clearSelection()
  expect(canvas.getSelectedIds()).toEqual([])
  canvas.destroy()
})

test('multiple selection mode merges box selection and reports its mode', () => {
  const first = makeLine('mode-box-first', [-200, 0], [-160, 0], '框选一')
  const second = makeLine('mode-box-second', [0, 0], [40, 0], '框选二')
  const events: {
    entityIds: string[]
    selectedIds: string[]
    addedIds: string[]
    removedIds: string[]
    additive: boolean
    selectionMode: string
  }[] = []

  const multiple = mountSelectionMode('multiple', [first, second])
  const multipleScene = internals(multiple.canvas)
  multiple.canvas.on('boxSelect', (event) => events.push({ ...event }))
  multiple.canvas.setSelectedIds([first.id])
  events.length = 0
  multipleScene.onPointerDown(pointerEvent(350, 250))
  multipleScene.onPointerMove(pointerEvent(360, 260))
  multipleScene.onPointerMove(pointerEvent(450, 350))
  multipleScene.onPointerUp(pointerEvent(450, 350))
  expect(multiple.canvas.getSelectedIds()).toEqual([first.id, second.id])
  expect(events).toHaveLength(1)
  expect(events[0]).toMatchObject({
    entityIds: [second.id],
    selectedIds: [first.id, second.id],
    addedIds: [second.id],
    removedIds: [],
    additive: true,
    selectionMode: 'multiple',
  })
  multiple.canvas.destroy()

  const single = mountSelectionMode('single', [first, second])
  const singleScene = internals(single.canvas)
  const singleEvents: typeof events = []
  single.canvas.on('boxSelect', (event) => singleEvents.push({ ...event }))
  single.canvas.setSelectedIds([first.id])
  singleScene.onPointerDown(pointerEvent(350, 250))
  singleScene.onPointerMove(pointerEvent(360, 260))
  singleScene.onPointerMove(pointerEvent(450, 350))
  singleScene.onPointerUp(pointerEvent(450, 350))
  expect(single.canvas.getSelectedIds()).toEqual([second.id])
  expect(singleEvents[0]).toMatchObject({
    entityIds: [second.id],
    selectedIds: [second.id],
    addedIds: [second.id],
    removedIds: [first.id],
    additive: false,
    selectionMode: 'single',
  })
  single.canvas.destroy()
})

test('multiple selection mode subtracts alt box matches and expands groups', () => {
  const first = makeLine('mode-group-first', [-200, 0], [-160, 0], '编组一')
  const second = makeLine('mode-group-second', [-200, 60], [-160, 60], '编组二')
  const third = makeLine('mode-group-third', [0, 0], [40, 0], '编组三')
  const { canvas } = mountSelectionMode('multiple', [first, second, third])
  const scene = internals(canvas)
  canvas.group([first.id, second.id])
  canvas.clearSelection()

  scene.onClick(mouseEvent(400, 300))
  scene.onClick(mouseEvent(200, 300))
  expect(canvas.getSelectedIds().sort()).toEqual(
    [first.id, second.id, third.id].sort(),
  )

  // Alt box selection removes the matched group members from the selection.
  const events: { additive: boolean; removedIds: string[] }[] = []
  canvas.on('boxSelect', (event) => events.push({ ...event }))
  const altDown = Object.assign(pointerEvent(100, 100), { altKey: true })
  const altMove = Object.assign(pointerEvent(250, 250), { altKey: true })
  const altUp = Object.assign(pointerEvent(250, 340), { altKey: true })
  scene.onPointerDown(altDown)
  scene.onPointerMove(altMove)
  scene.onPointerMove(altUp)
  scene.onPointerUp(altUp)
  expect(canvas.getSelectedIds()).toEqual([third.id])
  expect(events[0]).toMatchObject({
    additive: false,
    removedIds: [first.id, second.id],
  })
  canvas.destroy()
})

test('selection mode is validated, announced, cloned, and kept out of documents', () => {
  const line = makeLine('mode-api-line', [-40, 0], [40, 0], '模式接口')
  const { canvas } = mount({
    entities: [line],
    viewport: { center: [0, 0], zoom: 1 },
  })
  expect(canvas.getSelectionMode()).toBe('single')
  const changes: {
    type: string
    selectionMode: string
    previousSelectionMode: string
  }[] = []
  canvas.on('selectionModeChange', (event) => changes.push({ ...event }))
  canvas.setSelectionMode('multiple')
  expect(changes).toEqual([
    {
      type: 'selectionModeChange',
      selectionMode: 'multiple',
      previousSelectionMode: 'single',
    },
  ])
  canvas.setSelectionMode('multiple')
  expect(changes).toHaveLength(1)
  // Switching modes never rewrites the current selection.
  canvas.setSelectedIds([line.id])
  canvas.setSelectionMode('single')
  expect(canvas.getSelectedIds()).toEqual([line.id])
  expect(changes).toHaveLength(2)

  for (const invalid of [null, undefined, '', 'all', 'MULTIPLE', 1, true, {}]) {
    expect(() => canvas.setSelectionMode(invalid as never)).toThrow(TypeError)
  }
  for (const invalid of [null, '', 'all', 1, true, {}]) {
    expect(() => mount({ selectionMode: invalid as never })).toThrow(TypeError)
  }

  // Selection mode is session state: it never enters documents or JSON.
  canvas.setSelectionMode('multiple')
  expect(JSON.stringify(canvas.exportDocument())).not.toContain('selectionMode')
  expect(canvas.exportToJson()).not.toContain('selectionMode')

  const cloneContainer = new FakeHTMLElement()
  const clone = canvas.clone(cloneContainer as unknown as HTMLElement)
  expect(clone.getSelectionMode()).toBe('multiple')
  clone.destroy()

  canvas.destroy()
  expect(() => canvas.getSelectionMode()).toThrow()
  expect(() => canvas.setSelectionMode('single')).toThrow()
})
