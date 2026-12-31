import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test'
import { Creator } from '@leafer/core'
import { Selector } from '@leafer/selector'
import * as core from '@leafer-ui/core'
import { Leafer } from 'leafer-ui'

import { CadCanvas } from '../src/cad/CadCanvas'
import type {
  CadCanvasOptions,
  CadEntitiesChangeEvent,
  CadHistoryChangeEvent,
  CadLineData,
} from '../src/cad/types'
import { testUuid } from './helpers'

class TestEventTarget {
  private readonly listeners = new Map<
    string,
    Array<(event: unknown) => void>
  >()

  addEventListener(type: string, listener: (event: unknown) => void): void {
    const listeners = this.listeners.get(type) ?? []
    listeners.push(listener)
    this.listeners.set(type, listeners)
  }

  dispatch(type: string, event: unknown): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event)
  }
}

class TestElement extends TestEventTarget {
  readonly style: Record<string, string> = {}
  readonly dataset: Record<string, string> = {}
  readonly clientWidth = 800
  readonly clientHeight = 600
  child?: TestElement

  appendChild(child: TestElement): void {
    this.child = child
  }

  remove(): void {}
  setPointerCapture(): void {}
  releasePointerCapture(): void {}
  hasPointerCapture(): boolean {
    return true
  }

  getBoundingClientRect() {
    return {
      left: 0,
      top: 0,
      width: this.clientWidth,
      height: this.clientHeight,
    }
  }
}

// Stub only the DOM and the Leafer root; CAD document and scene logic stay real.
class TestLeafer {
  zoomLayer: unknown = undefined

  add(): void {}
  on(): void {}
  destroy(): void {}
}

class TestResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

const originalGlobals = new Map<string, PropertyDescriptor | undefined>()
let originalLeafer: typeof Leafer
let originalSelector: typeof Creator.selector
let canvas: CadCanvas

function mount(options: CadCanvasOptions = {}): TestElement {
  const container = new TestElement()
  canvas = new CadCanvas(container as unknown as HTMLElement, {
    viewport: { center: [0, 0], zoom: 1 },
    persistence: false,
    ...options,
  })
  return container.child!
}

function line(
  seed: string,
  end: CadLineData['end'] = [40, 0],
): CadLineData & { id: string } {
  return { type: 'line', id: testUuid(seed), start: [0, 0], end }
}

function pointer(host: TestElement, type: string, x: number, y: number): void {
  host.dispatch(type, {
    type,
    pointerId: 1,
    pointerType: 'pen',
    button: 0,
    buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
    clientX: x,
    clientY: y,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
  })
}

describe('CadCanvas history', () => {
  beforeEach(() => {
    const globals = {
      HTMLElement: TestElement,
      document: { createElement: () => new TestElement() },
      window: new TestEventTarget(),
      ResizeObserver: TestResizeObserver,
    }
    for (const [key, value] of Object.entries(globals)) {
      originalGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key))
      Object.defineProperty(globalThis, key, { value, configurable: true })
    }
    originalLeafer = Leafer
    mock.module('leafer-ui', () => ({ ...core, Leafer: TestLeafer }))
    originalSelector = Creator.selector
    Creator.selector = (target) => new Selector(target!)
  })

  afterEach(() => {
    try {
      canvas?.destroy()
    } finally {
      mock.module('leafer-ui', () => ({ ...core, Leafer: originalLeafer }))
      Creator.selector = originalSelector
      for (const [key, descriptor] of originalGlobals) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor)
        else Reflect.deleteProperty(globalThis, key)
      }
      originalGlobals.clear()
    }
  })

  it('replays add, update, and remove with fresh change events and discards a redo branch', () => {
    mount()
    const original = line('crud')
    const id = original.id
    const branch = line('branch')
    const history: CadHistoryChangeEvent[] = []
    const observed: string[] = []
    const deltas: CadEntitiesChangeEvent[] = []
    canvas.on('historyChange', (event) => {
      history.push(event)
      observed.push('history')
    })
    canvas.on('entitiesChange', (event) => {
      deltas.push(event)
      observed.push('entities')
    })
    canvas.on('documentChange', ({ reason, document }) => {
      if (reason === 'undo' || reason === 'redo') {
        expect(document).toEqual(canvas.exportDocument())
        observed.push(reason)
      }
    })

    expect(canvas.canUndo()).toBe(false)
    expect(canvas.canRedo()).toBe(false)
    expect(canvas.undo()).toBe(false)
    expect(canvas.redo()).toBe(false)
    expect(history).toEqual([])

    canvas.addEntities([original])
    canvas.updateEntity(id, line('crud', [60, 5]))
    canvas.removeEntities([id])
    expect(canvas.getEntity(id)).toBeUndefined()
    expect(history.map(({ action, operation }) => [action, operation])).toEqual(
      [
        ['commit', 'addEntities'],
        ['commit', 'updateEntity'],
        ['commit', 'removeEntities'],
      ],
    )

    const replay = (
      action: 'undo' | 'redo',
      operation: string,
      expected: Partial<CadEntitiesChangeEvent>,
    ) => {
      observed.length = 0
      const start = deltas.length
      expect(canvas[action]()).toBe(true)
      expect(deltas.slice(start)).toEqual([
        {
          type: 'entitiesChange',
          addedIds: [],
          updatedIds: [],
          removedIds: [],
          originalEvent: null,
          ...expected,
        },
      ])
      expect(observed.at(-1)).toBe('history')
      expect(observed.slice(0, -1).sort()).toEqual(['entities', action].sort())
      expect(history.at(-1)).toMatchObject({
        type: 'historyChange',
        action,
        operation,
        canUndo: canvas.canUndo(),
        canRedo: canvas.canRedo(),
      })
    }
    replay('undo', 'removeEntities', { addedIds: [id] })
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({ end: [60, 5] })
    replay('undo', 'updateEntity', { updatedIds: [id] })
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({ end: [40, 0] })
    replay('undo', 'addEntities', { removedIds: [id] })
    expect(canvas.getEntities()).toEqual([])
    expect(canvas.canUndo()).toBe(false)
    replay('redo', 'addEntities', { addedIds: [id] })
    replay('redo', 'updateEntity', { updatedIds: [id] })
    replay('redo', 'removeEntities', { removedIds: [id] })
    expect(canvas.getEntities()).toEqual([])
    expect(canvas.canRedo()).toBe(false)
    replay('undo', 'removeEntities', { addedIds: [id] })
    expect(canvas.canRedo()).toBe(true)

    canvas.addEntities([branch])
    expect(canvas.canRedo()).toBe(false)
    expect(canvas.redo()).toBe(false)
    expect(canvas.getEntities().map((entity) => entity.id)).toEqual([
      id,
      branch.id,
    ])
    expect(history.at(-1)).toMatchObject({
      action: 'commit',
      canUndo: true,
      canRedo: false,
    })
  })

  it('batches nested edits into one synchronous entry and reports the net replay delta', () => {
    const first = line('grouped-first')
    const second = line('grouped-second')
    const third = line('grouped-third')
    mount({ entities: [first, second] })
    const history: CadHistoryChangeEvent[] = []
    const deltas: CadEntitiesChangeEvent[] = []
    canvas.on('historyChange', (event) => history.push(event))
    canvas.on('entitiesChange', (event) => deltas.push(event))
    const before = canvas.exportDocument()
    const result = canvas.runOperation('custom.layout', () => {
      canvas.updateEntity(first.id, line('grouped-first', [80, 5]))
      canvas.runOperation('nested', () => {
        canvas.removeEntities([second.id])
        canvas.addEntities([third])
      })
      expect(history).toEqual([])
      return { changed: 3 }
    })
    expect(result).toEqual({ changed: 3 })
    const after = canvas.exportDocument()
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({
      action: 'commit',
      operation: 'custom.layout',
    })

    deltas.length = 0
    expect(canvas.undo()).toBe(true)
    expect(canvas.exportDocument()).toEqual(before)
    expect(canvas.canUndo()).toBe(false)
    expect(deltas).toHaveLength(1)
    expect(deltas[0]).toMatchObject({
      addedIds: [second.id],
      updatedIds: [first.id],
      removedIds: [third.id],
    })
    deltas.length = 0
    expect(canvas.redo()).toBe(true)
    expect(canvas.exportDocument()).toEqual(after)
    expect(deltas).toHaveLength(1)
    expect(deltas[0]).toMatchObject({
      addedIds: [third.id],
      updatedIds: [first.id],
      removedIds: [second.id],
    })
    expect(history.map(({ action, operation }) => [action, operation])).toEqual(
      [
        ['commit', 'custom.layout'],
        ['undo', 'custom.layout'],
        ['redo', 'custom.layout'],
      ],
    )
  })

  it('preserves the redo branch through no-ops, failed validation, and view changes', () => {
    const first = line('existing')
    const second = line('redoable')
    mount({ entities: [first] })
    canvas.addEntities([second])
    expect(canvas.undo()).toBe(true)
    const history: CadHistoryChangeEvent[] = []
    canvas.on('historyChange', (event) => history.push(event))

    expect(canvas.addEntities([])).toEqual([])
    expect(canvas.removeEntities([second.id])).toEqual([])
    expect(() => canvas.addEntities([first])).toThrow(/already exists/)
    expect(() =>
      canvas.runOperation('invalid', () =>
        canvas.updateEntity(second.id, second),
      ),
    ).toThrow(/Unknown CAD entity id/)
    canvas.runOperation('unchanged', () => {
      canvas.updateEntity(first.id, first)
    })
    canvas.setSelectedIds([first.id])
    const viewport = { center: [20, 30] as [number, number], zoom: 2 }
    canvas.setViewport(viewport)
    expect(canvas.canUndo()).toBe(false)
    expect(canvas.canRedo()).toBe(true)
    expect(history).toEqual([])
    expect(canvas.redo()).toBe(true)
    expect(canvas.getEntity(second.id)).toBeDefined()
    expect(canvas.getSelectedIds()).toEqual([first.id])
    expect(canvas.getViewport()).toEqual(viewport)
  })

  it('restores layer identity, order, properties, and member references across a rename', () => {
    const entity = { ...line('layer-member'), layer: 'walls' }
    mount({
      entities: [entity],
      layers: [
        {
          name: 'walls',
          id: testUuid('layer-walls'),
          color: 2,
          properties: { label: 'Exterior' },
        },
        { name: 'doors', id: testUuid('layer-doors') },
      ],
    })
    const before = canvas.exportDocument()
    canvas.renameLayer('walls', 'partitions')
    expect(canvas.getLayer('walls')).toBeUndefined()
    expect(canvas.getEntity(entity.id)?.layer).toBe('partitions')
    const after = canvas.exportDocument()

    expect(canvas.undo()).toBe(true)
    expect(canvas.exportDocument()).toEqual(before)
    expect(canvas.getLayer('partitions')).toBeUndefined()
    expect(canvas.getEntity(entity.id)?.layer).toBe('walls')
    expect(canvas.redo()).toBe(true)
    expect(canvas.exportDocument()).toEqual(after)
    expect(canvas.getEntity(entity.id)?.layer).toBe('partitions')
  })

  it('retains live style overrides that document export intentionally drops', () => {
    const first = {
      ...line('styled'),
      style: { stroke: '#112233', strokeWidth: 2.5 },
      hoverStyle: { strokeWidth: 4 },
      selectedStyle: { strokeWidth: 6, opacity: 0.5 },
    } satisfies CadLineData
    mount({ entities: [first] })
    const id = first.id
    const before = canvas.getEntity(id)?.toObject()
    expect(before).toMatchObject({
      style: first.style,
      hoverStyle: first.hoverStyle,
      selectedStyle: first.selectedStyle,
    })
    expect(
      canvas.exportDocument().entities[0]?.style?.strokeWidth,
    ).toBeUndefined()

    canvas.updateEntity(id, {
      ...first,
      style: { stroke: '#445566', strokeWidth: 3 },
      end: [60, 10],
    })
    const after = canvas.getEntity(id)?.toObject()
    expect(after).toMatchObject({ style: { strokeWidth: 3 }, end: [60, 10] })
    expect(canvas.undo()).toBe(true)
    expect(canvas.getEntity(id)?.toObject()).toEqual(before)
    expect(canvas.redo()).toBe(true)
    expect(canvas.getEntity(id)?.toObject()).toEqual(after)
  })

  it('records one grip drag on release and no history for a canceled preview', () => {
    const first = line('grip')
    const id = first.id
    const host = mount({ entities: [first] })
    canvas.setSelectedIds([id])
    const history: CadHistoryChangeEvent[] = []
    canvas.on('historyChange', (event) => history.push(event))

    pointer(host, 'pointerdown', 400, 300)
    pointer(host, 'pointermove', 420, 290)
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({
      start: [20, 10],
      end: [40, 0],
    })
    expect(canvas.canUndo()).toBe(false)
    pointer(host, 'pointerup', 430, 285)
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({
      start: [30, 15],
      end: [40, 0],
    })
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({ action: 'commit', operation: 'drag' })

    pointer(host, 'pointerdown', 430, 285)
    pointer(host, 'pointermove', 450, 275)
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({ start: [50, 25] })
    pointer(host, 'pointercancel', 450, 275)
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({
      start: [30, 15],
      end: [40, 0],
    })
    expect(history).toHaveLength(1)
    expect(canvas.undo()).toBe(true)
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({
      start: [0, 0],
      end: [40, 0],
    })
    expect(canvas.canUndo()).toBe(false)
    expect(canvas.redo()).toBe(true)
    expect(canvas.getEntity(id)?.toObject()).toMatchObject({
      start: [30, 15],
      end: [40, 0],
    })
  })
})
