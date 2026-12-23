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

Object.assign(globalThis, {
  HTMLElement: FakeHTMLElement,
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
  entityViews: Map<string, TestNode>
  customEntityIds: Set<string>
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
