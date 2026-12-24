import { afterAll, expect, mock, test } from 'bun:test'
import type {
  CadCanvasOptions,
  CadEntityRenderer,
  CadResolvedStyle,
} from '../src/index'
import type { CadCanvas } from '../src/cad/CadCanvas'
import { testUuid } from './helpers'

class FakeEventTarget {
  addEventListener(): void {}
  removeEventListener(): void {}
}

class FakeHTMLElement extends FakeEventTarget {
  style: Record<string, string> = {}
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
  document: { createElement: () => new FakeHTMLElement() },
  ResizeObserver: class {
    observe(): void {}
    disconnect(): void {}
  },
})

class FakeLeafer {
  zoomLayer: unknown = undefined
  pixelRatio = 1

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
const { Platform, Text, UI } = await import('leafer-ui')

// Text measurement reads the canvas font and uses measureText in Node.
Platform.canvas = {
  font: '',
  measureText: (text: string) => ({ width: text.length * 8 }),
} as unknown as typeof Platform.canvas

interface TestNode {
  name?: string
  hittable?: boolean
  fill?: unknown
  text?: string
  children?: TestNode[]
}

interface CanvasInternals {
  worldLayer: { children: TestNode[] }
  overlayLayer: { children: TestNode[] }
  entityViews: Map<string, TestNode>
  customEntityIds: Set<string>
  leafer: FakeLeafer
  exporting: boolean
  hoveredIds: Set<string>
  draggingIds: Set<string>
  marqueePreview: {
    bounds: { minX: number; minY: number; maxX: number; maxY: number }
    mode: 'window' | 'crossing'
  } | null
  findHitEntity(point: [number, number]): { id: string } | null
}

function internals(canvas: CadCanvas): CanvasInternals {
  return canvas as unknown as CanvasInternals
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

function mount(options: CadCanvasOptions) {
  const container = new FakeHTMLElement()
  const canvas = new TestCanvas(container as unknown as HTMLElement, options)
  return { canvas, container }
}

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
  expect(scene.findHitEntity([0, 0])?.id).toBe(id)
  expect(scene.findHitEntity([0, 12])).toBeNull()
  expect(scene.findHitEntity([0, 30])).toBeNull()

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
  expect(scene.findHitEntity([75, 0])?.id).toBe(second.id)

  // `null` keeps a whole default view; `[]` hides one without disabling picking.
  canvas.setEntityRenderer(({ entity }) => (entity.id === first.id ? null : []))
  expect(scene.worldLayer.children).toHaveLength(1)
  expect(scene.worldLayer.children[0].name).toBe(first.id)
  expect([...scene.customEntityIds]).toEqual([second.id])
  expect(scene.findHitEntity([75, 0])?.id).toBe(second.id)

  const hideAll: CadEntityRenderer = () => []
  canvas.setEntityRenderer(hideAll)
  expect(scene.worldLayer.children).toHaveLength(0)
  expect(scene.customEntityIds.size).toBe(2)
  expect(scene.findHitEntity([-75, 0])?.id).toBe(first.id)
  expect(scene.findHitEntity([75, 0])?.id).toBe(second.id)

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
  expect(scene.findHitEntity([-80, 0])).toBeNull()
  expect(scene.findHitEntity([-60, 0])?.id).toBe(outline.id)
  expect(scene.findHitEntity([80, 0])?.id).toBe(filled.id)
  expect(scene.findHitEntity([100, 0])?.id).toBe(filled.id)
  expect(scene.findHitEntity([120, 0])).toBeNull()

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
