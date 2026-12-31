import { expect, test } from 'bun:test'
import type { CadCanvas } from '../src/cad/CadCanvas'
import type {
  CadAlignedDimensionData,
  CadLineData,
  CadMTextData,
} from '../src/cad/types'
import { renderCadInspector } from '../src/cad/workbenchInspector'
import { createCadInspectorSectionState } from '../src/cad/workbenchInspectorSection'
import type { CadWorkbenchLocale } from '../src/cad/workbenchLocale'

class FakeElement {
  readonly ownerDocument = {
    createElement: (tag: string) => new FakeElement(tag.toUpperCase()),
    createDocumentFragment: () => new FakeElement('#fragment'),
  }
  readonly attrs = new Map<string, string>()
  readonly listeners = new Map<string, (event: object) => void>()
  readonly validity = { valid: true, badInput: false }
  readonly classList = { add() {} }
  readonly style = { left: '', top: '' }
  private pointerId: number | undefined
  children: FakeElement[] = []
  parent: FakeElement | undefined
  className = ''
  open = false
  disabled = false
  textContent = ''
  value = ''
  declare checked: boolean
  name = ''
  readonly tagName: string
  constructor(tagName: string) {
    this.tagName = tagName
    if (tagName === 'WA-CHECKBOX') this.checked = false
  }
  get localName() {
    return this.tagName.toLowerCase()
  }
  get input() {
    return this
  }
  addEventListener(type: string, callback: (event: object) => void) {
    this.listeners.set(type, callback)
  }
  dispatch(type: string, event: object = {}) {
    this.listeners.get(type)?.(event)
  }
  focus() {}
  reportValidity() {}
  getBoundingClientRect() {
    return { left: 10, top: 20, width: 200, height: 100 }
  }
  setPointerCapture(id: number) {
    this.pointerId = id
  }
  hasPointerCapture(id: number) {
    return this.pointerId === id
  }
  releasePointerCapture(id: number) {
    if (this.hasPointerCapture(id)) this.pointerId = undefined
  }
  get childElementCount() {
    return this.children.length
  }
  get valueAsNumber() {
    return Number(this.value)
  }
  getRootNode() {
    return { activeElement: null }
  }
  removeAttribute(name: string) {
    this.attrs.delete(name)
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value)
  }
  contains(target: FakeElement): boolean {
    return (
      this === target || this.children.some((child) => child.contains(target))
    )
  }
  append(...nodes: FakeElement[]) {
    for (const node of nodes) {
      if (node.tagName === '#fragment') this.append(...node.children)
      else {
        this.children.push(node)
        node.parent = this
      }
    }
  }
  prepend(node: FakeElement) {
    this.children.unshift(node)
  }
  replaceChildren(...nodes: FakeElement[]) {
    this.children = []
    this.append(...nodes)
  }
  insertBefore(node: FakeElement, reference: FakeElement | null) {
    node.remove()
    const index =
      reference === null
        ? this.children.length
        : this.children.indexOf(reference)
    this.children.splice(index, 0, node)
    node.parent = this
  }
  remove() {
    if (!this.parent) return
    this.parent.children = this.parent.children.filter(
      (child) => child !== this,
    )
    this.parent = undefined
  }
  field(name: string): FakeElement | undefined {
    if (this.name === name) return this
    for (const child of this.children) {
      const match = child.field(name)
      if (match) return match
    }
  }
  querySelectorAll(selector: string): FakeElement[] {
    return this.children.flatMap((node) => [
      ...(node.localName === 'details' &&
      selector.includes(`.${node.className}`)
        ? [node]
        : []),
      ...node.querySelectorAll(selector),
    ])
  }
}

test('multi-selection shows ordered collapsed details and edits only the expanded entity', () => {
  const root = new FakeElement('DIV')
  const line = (id: string, x: number): CadLineData => ({
    id,
    type: 'line',
    layer: '0',
    start: [x, 0],
    end: [10, 20],
  })
  const models = new Map([
    ['one', line('one', 1)],
    ['two', line('two', 2)],
    ['three', line('three', 3)],
  ])
  let selected = ['two', 'one']
  const canvas = {
    runOperation: <T>(_operation: string, run: () => T) => run(),
    getSelectedIds: () => selected,
    getEntity(id: string) {
      const model = models.get(id)
      return model && { ...model, toObject: () => structuredClone(model) }
    },
    getLayers: () => [{ name: '0', locked: false }],
    getLayer: () => ({ locked: false }),
    updateEntity(id: string, data: CadLineData) {
      models.set(id, data)
    },
  } as unknown as CadCanvas
  function refresh(
    target = root,
    sections?: ReturnType<typeof createCadInspectorSectionState>,
  ) {
    renderCadInspector(
      target as unknown as HTMLElement,
      canvas,
      [],
      (error) => {
        throw error
      },
      false,
      'en',
      undefined,
      undefined,
      sections,
    )
  }
  refresh()
  const [count, list] = root.children
  const [second, first] = list.children
  expect(count.textContent).toBe('2 entities selected.')
  expect(second.children[0].textContent).toBe('1. Line · 0')
  expect(first.children[0].textContent).toBe('2. Line · 0')
  expect(
    list.children.every(
      (row) => !row.open && row.children[1].children.length === 0,
    ),
  ).toBe(true)

  second.open = true
  second.dispatch('toggle')
  first.open = true
  first.dispatch('toggle')
  const x = second.field('start-x')!
  expect(x.value).toBe('2')
  expect(first.field('start-x')?.value).toBe('1')
  x.value = '22'
  x.dispatch('blur')
  expect(models.get('two')?.start[0]).toBe(22)
  expect(models.get('one')?.start[0]).toBe(1)

  selected = ['one', 'three']
  refresh()
  expect(list.children[0]).toBe(first)
  expect(first.open).toBe(true)
  expect(list.children[1].open).toBe(false)
  x.value = '99'
  x.dispatch('blur')
  expect(models.get('two')?.start[0]).toBe(22)

  selected = ['one']
  refresh()
  expect(root.field('start-x')?.value).toBe('1')

  const original = new FakeElement('DIV')
  const originalPanel = original as unknown as HTMLElement
  let saved: Record<string, boolean> | undefined
  const state = createCadInspectorSectionState(originalPanel, {
    onChange: (next) => {
      saved = next
    },
  })
  selected = ['two', 'one']
  refresh(original, state)
  const [, originalList] = original.children
  const [originalRow] = originalList.children
  originalRow.open = true
  originalRow.dispatch('toggle')
  const [originalGeneral] = originalRow.children[1].children[0].children
  originalGeneral.open = false
  originalGeneral.dispatch('toggle')
  expect(Object.values(saved ?? {})).toEqual([true, false])

  const restored = new FakeElement('DIV')
  const restoredPanel = restored as unknown as HTMLElement
  const writes: (typeof saved)[] = []
  const restoredState = createCadInspectorSectionState(restoredPanel, {
    initial: saved,
    onChange: (next) => writes.push(next),
  })
  refresh(restored, restoredState)
  const [, restoredList] = restored.children
  const [restoredRow, closedRow] = restoredList.children
  const [restoredGeneral] = restoredRow.children[1].children[0].children
  expect([restoredRow.open, restoredGeneral.open, closedRow.open]).toEqual([
    true,
    false,
    false,
  ])
  expect(closedRow.children[1].children).toHaveLength(0)
  expect(writes).toHaveLength(0)
  restoredState.setAll(restoredPanel, false)
  expect([restoredRow.open, restoredGeneral.open, closedRow.open]).toEqual([
    false,
    false,
    false,
  ])
  expect(writes).toHaveLength(1)
  restoredState.setAll(restoredPanel, true)
  expect([restoredRow.open, restoredGeneral.open, closedRow.open]).toEqual([
    true,
    true,
    true,
  ])
  expect(closedRow.field('start-x')?.value).toBe('1')
  expect(writes).toHaveLength(2)
  restoredState.reset()
  expect([restoredRow.open, restoredGeneral.open, closedRow.open]).toEqual([
    false,
    true,
    false,
  ])
  restoredRow.dispatch('toggle')
  restoredGeneral.dispatch('toggle')
  expect(writes).toHaveLength(2)
})

test('entity changes commit independently on Enter and blur without replacing the form', () => {
  const root = new FakeElement('DIV')
  let model: CadLineData = {
    id: 'line',
    type: 'line',
    start: [0, 0],
    end: [10, 20],
    layer: '0',
    visible: true,
  }
  const updates: CadLineData[] = []
  const operations: string[] = []
  const canvas = {
    runOperation<T>(operation: string, run: () => T): T {
      operations.push(operation)
      return run()
    },
    getSelectedIds: () => ['line'],
    getEntity: () => ({ ...model, toObject: () => structuredClone(model) }),
    getLayers: () => [{ name: '0', locked: false }],
    getLayer: () => ({ locked: false }),
    updateEntity(_id: string, next: CadLineData) {
      model = next
      updates.push(next)
    },
  } as unknown as CadCanvas
  const refresh = (locale?: CadWorkbenchLocale) =>
    renderCadInspector(
      root as unknown as HTMLElement,
      canvas,
      [],
      (error) => {
        throw error
      },
      false,
      locale,
    )
  refresh()
  const [general, geometry] = root.children[0].children
  expect([general.open, geometry.open]).toEqual([true, true])
  general.open = false
  const x = root.field('start-x')!
  const y = root.field('end-y')!
  expect(x.localName).toBe('wa-input')
  x.value = '5'
  y.value = '30'
  x.dispatch('keydown', { key: 'Enter', preventDefault() {} })
  expect(updates).toHaveLength(1)
  expect(model.start).toEqual([5, 0])
  expect(model.end).toEqual([10, 20])
  refresh()
  expect(root.children[0].children[0]).toBe(general)
  expect(general.open).toBe(false)
  expect(root.field('end-y')).toBe(y)
  expect(y.value).toBe('30')
  x.dispatch('blur')
  expect(updates).toHaveLength(1)
  y.dispatch('blur')
  expect(updates).toHaveLength(2)
  expect(model.end).toEqual([10, 30])
  const visible = root.field('visible')!
  visible.checked = false
  visible.dispatch('change')
  expect(updates).toHaveLength(3)
  expect(operations).toEqual(Array(3).fill('inspector.update'))
  expect(model.visible).toBe(false)
  refresh('zh-CN')
  const [localizedGeneral, localizedGeometry] = root.children[0].children
  expect(localizedGeneral.children[0].textContent).toBe('常规')
  expect([localizedGeneral.open, localizedGeometry.open]).toEqual([false, true])
})

test('entity line style fields accept supported values and restore inheritance', () => {
  const root = new FakeElement('DIV')
  let model: CadLineData = {
    id: 'line',
    type: 'line',
    start: [0, 0],
    end: [10, 20],
    layer: '0',
    style: { strokeWidth: 3 },
  }
  const errors: unknown[] = []
  const canvas = {
    runOperation: <T>(_operation: string, run: () => T) => run(),
    getSelectedIds: () => ['line'],
    getEntity: () => ({ ...model, toObject: () => structuredClone(model) }),
    getLayers: () => [{ name: '0', locked: false }],
    getLayer: () => ({ locked: false }),
    updateEntity(_id: string, next: CadLineData) {
      model = next
    },
  } as unknown as CadCanvas
  renderCadInspector(root as unknown as HTMLElement, canvas, [], (error) =>
    errors.push(error),
  )
  const type = root.field('line-type')!
  const weight = root.field('line-weight')!
  expect(type.localName).toBe('wa-select')
  type.value = 'DashDot'
  type.dispatch('change')
  weight.value = 'byblock'
  weight.dispatch('blur')
  expect(model).toMatchObject({
    lineType: 'DashDot',
    lineWeight: 'ByBlock',
    style: { strokeWidth: 3 },
  })
  weight.value = '-0.1'
  weight.dispatch('input')
  weight.dispatch('blur')
  expect(weight.attrs.get('aria-invalid')).toBe('true')
  expect(errors).toHaveLength(1)
  expect(model.lineWeight).toBe('ByBlock')
  weight.value = ''
  weight.dispatch('input')
  weight.dispatch('blur')
  type.value = ''
  type.dispatch('change')
  expect(weight.attrs.get('aria-invalid')).toBeUndefined()
  expect(model.lineWeight).toBeUndefined()
  expect(model.lineType).toBeUndefined()
})

test('MTEXT lets Enter insert a line break and commits on blur only', () => {
  const root = new FakeElement('DIV')
  const original: CadMTextData = {
    id: 'note',
    type: 'mtext',
    layer: '0',
    position: [0, 0],
    height: 10,
    text: 'First line',
  }
  let model = original
  const operations: string[] = []
  const canvas = {
    runOperation<T>(operation: string, run: () => T): T {
      operations.push(operation)
      return run()
    },
    getSelectedIds: () => [model.id],
    getEntity: () => ({ ...model, toObject: () => structuredClone(model) }),
    getLayers: () => [{ name: '0', locked: false }],
    getLayer: () => ({ locked: false }),
    updateEntity(_id: string, next: CadMTextData) {
      model = next
    },
  } as unknown as CadCanvas
  renderCadInspector(root as unknown as HTMLElement, canvas, [], (error) => {
    throw error
  })
  const editor = root.field('text')!
  editor.value = 'Edited line'
  let prevented = false
  editor.dispatch('keydown', {
    key: 'Enter',
    preventDefault() {
      prevented = true
    },
  })
  expect(prevented).toBe(false)
  expect(model).toBe(original)
  expect(operations).toEqual([])

  // The real textarea inserts the newline through its default action.
  editor.value += '\nSecond line'
  editor.dispatch('input')
  editor.dispatch('blur')
  editor.dispatch('blur')
  expect(model.text).toBe('Edited line\nSecond line')
  expect(operations).toEqual(['inspector.update'])
})

test('MTEXT anchor editor previews, snaps, cancels, and accepts precise coordinates', () => {
  const root = new FakeElement('DIV')
  const initial: CadMTextData = {
    id: 'note',
    type: 'mtext',
    layer: '0',
    position: [15, 20],
    text: 'First line\nSecond line',
    height: 10,
    width: 40,
    rotation: 30,
  }
  let model = initial
  const layer = { name: '0', locked: false }
  const canvas = {
    runOperation: <T>(_operation: string, run: () => T) => run(),
    getSelectedIds: () => [model.id],
    getEntity: () => ({ ...model, toObject: () => structuredClone(model) }),
    getLayers: () => [layer],
    getLayer: () => layer,
    updateEntity(_id: string, next: CadMTextData) {
      model = next
    },
  } as unknown as CadCanvas
  const refresh = () =>
    renderCadInspector(
      root as unknown as HTMLElement,
      canvas,
      [],
      (error) => {
        throw error
      },
      false,
      'zh-CN',
    )
  refresh()
  const preview = root.field('anchor-preview')!
  const x = root.field('anchor-x')!
  const y = root.field('anchor-y')!
  const marker = preview.children[0].children[9]
  const pointer = (type: string, clientX: number, clientY: number) =>
    preview.dispatch(type, { pointerId: 1, button: 0, clientX, clientY })
  expect(preview.parent!.children[0].textContent).toBe('文字锚点')
  expect([x.value, y.value]).toEqual(['0', '0'])
  for (const input of [x, y]) {
    expect(input).toHaveProperty('min', '0')
    expect(input).toHaveProperty('max', '1')
  }
  expect(preview.children[0].children).toHaveLength(10)
  pointer('pointerdown', 10, 20)
  pointer('pointermove', 107, 73)
  expect(preview.hasPointerCapture(1)).toBe(true)
  expect(marker.style).toEqual({ left: '50%', top: '50%' })
  expect([x.value, y.value]).toEqual(['0.5', '0.5'])
  expect(model).toBe(initial)
  pointer('pointermove', 68, 91)
  expect(marker.style).toEqual({ left: '29%', top: '71%' })
  pointer('pointerup', 68, 91)
  expect(preview.hasPointerCapture(1)).toBe(false)
  expect(model).toEqual({ ...initial, anchor: [0.29, 0.71] })

  pointer('pointerdown', 68, 91)
  pointer('pointermove', 205, 116)
  expect([x.value, y.value]).toEqual(['1', '1'])
  pointer('pointercancel', 205, 116)
  expect([x.value, y.value]).toEqual(['0.29', '0.71'])
  expect(model.anchor).toEqual([0.29, 0.71])
  pointer('pointerdown', 205, 116)
  pointer('pointerup', 205, 116)
  expect(model.anchor).toEqual([1, 1])

  x.value = '0.4925'
  x.dispatch('change')
  y.value = '0.25'
  y.dispatch('keydown', { key: 'Enter', preventDefault() {} })
  expect(model).toEqual({ ...initial, anchor: [0.4925, 0.25] })
  expect(marker.style).toEqual({ left: '49.25%', top: '25%' })
  x.value = '1.01'
  x.dispatch('change')
  expect(x.attrs.get('aria-invalid')).toBe('true')
  expect(model.anchor).toEqual([0.4925, 0.25])

  model = { ...initial, align: 'middle-center' }
  refresh()
  expect(root.field('anchor-preview')).toBe(preview)
  expect([x.value, y.value]).toEqual(['0.5', '0.5'])
  expect(x.attrs.has('aria-invalid')).toBe(false)

  layer.locked = true
  refresh()
  const locked = root.field('anchor-preview')!
  const lockedX = root.field('anchor-x')!
  expect(lockedX.value).toBe('0.5')
  expect(locked.disabled).toBe(true)
  expect(lockedX).toHaveProperty('readOnly', true)
  lockedX.value = '0'
  lockedX.dispatch('change')
  expect(model.align).toBe('middle-center')
  expect(model.anchor).toBeUndefined()
})

test('dimension properties switch named styles and open the editor for the entity, even without a named style', () => {
  const root = new FakeElement('DIV')
  let model: CadAlignedDimensionData = {
    id: 'dimension',
    type: 'dimension',
    dimensionType: 'aligned',
    start: [0, 0],
    end: [10, 20],
    dimensionLinePoint: [0, 30],
    layer: '0',
    dimensionStyleId: 'detail',
    dimOverride: { dimscale: 2, dimtxt: 9 },
  }
  const styles = [
    { id: 'standard', name: 'Standard' },
    { id: 'detail', name: 'Detail' },
  ]
  const layer = { name: '0', locked: false }
  const opened: string[] = []
  const open = (id: string) => opened.push(id)
  const canvas = {
    runOperation: <T>(_operation: string, run: () => T) => run(),
    getSelectedIds: () => ['dimension'],
    getEntity: () => ({ ...model, toObject: () => structuredClone(model) }),
    getLayers: () => [layer],
    getLayer: () => layer,
    getDimensionStyles: () => styles,
    updateEntity(_id: string, next: CadAlignedDimensionData) {
      model = next
    },
  } as unknown as CadCanvas
  const refresh = () =>
    renderCadInspector(
      root as unknown as HTMLElement,
      canvas,
      [],
      (error) => {
        throw error
      },
      false,
      'zh-CN',
      undefined,
      open,
    )
  refresh()
  const select = root.field('dimension-style')!
  const labels = () => select.children.map((option) => option.textContent)
  const edit = select.parent!.parent!.children[1]
  expect(select.value).toBe('detail')
  expect(labels()).toEqual(['无命名样式', 'Standard', 'Detail'])
  expect(edit.textContent).toBe('编辑样式…')
  expect(edit.attrs.get('aria-haspopup')).toBe('dialog')
  edit.dispatch('click')
  expect(opened).toEqual(['dimension'])

  select.value = 'standard'
  select.dispatch('change')
  expect(model).toMatchObject({
    dimensionStyleId: 'standard',
    dimOverride: { dimscale: 2, dimtxt: 9 },
  })
  styles[1].name = 'Assembly'
  styles.push({ id: 'large', name: 'Large' })
  refresh()
  expect(root.field('dimension-style')).toBe(select)
  expect(select.value).toBe('standard')
  expect(labels()).toEqual(['无命名样式', 'Standard', 'Assembly', 'Large'])
  edit.dispatch('click')
  expect(opened).toEqual(['dimension', 'dimension'])

  layer.locked = true
  select.value = 'detail'
  select.dispatch('change')
  edit.dispatch('click')
  expect(model.dimensionStyleId).toBe('standard')
  expect(select.value).toBe('standard')
  expect(opened).toEqual(['dimension', 'dimension'])
  refresh()
  const locked = root.field('dimension-style')!
  expect(locked.value).toBe('standard')
  expect(locked.disabled).toBe(true)
  expect(locked.parent!.parent!.children[1].disabled).toBe(true)

  layer.locked = false
  refresh()
  const unlocked = root.field('dimension-style')!
  unlocked.value = ''
  unlocked.dispatch('change')
  expect(model.dimensionStyleId).toBeUndefined()
  expect(model.dimOverride).toEqual({ dimscale: 2, dimtxt: 9 })
  unlocked.parent!.parent!.children[1].dispatch('click')
  expect(opened).toEqual(['dimension', 'dimension', 'dimension'])

  const rotation = root.field('textRotation')!
  rotation.value = '20'
  rotation.dispatch('blur')
  expect(model.textRotation).toBe(20)
  expect(model.dimOverride).toEqual({ dimscale: 2, dimtxt: 9 })
})
