import { expect, test } from 'bun:test'
import type { CadCanvas } from '../src/cad/CadCanvas'
import type { CadAlignedDimensionData, CadLineData } from '../src/cad/types'
import { renderCadInspector } from '../src/cad/workbenchInspector'

class FakeElement {
  readonly ownerDocument = {
    createElement: (tag: string) => new FakeElement(tag.toUpperCase()),
    createDocumentFragment: () => new FakeElement('#fragment'),
  }
  readonly attrs = new Map<string, string>()
  readonly listeners = new Map<string, (event: object) => void>()
  readonly validity = { valid: true, badInput: false }
  readonly classList = { add() {} }
  children: FakeElement[] = []
  parent: FakeElement | undefined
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
  const refresh = () =>
    renderCadInspector(root as unknown as HTMLElement, canvas, [], (error) => {
      throw error
    })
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
  const canvas = {
    getSelectedIds: () => ['line'],
    getEntity: () => ({ ...model, toObject: () => structuredClone(model) }),
    getLayers: () => [{ name: '0', locked: false }],
    getLayer: () => ({ locked: false }),
    updateEntity(_id: string, next: CadLineData) {
      model = next
      updates.push(next)
    },
  } as unknown as CadCanvas
  const refresh = () =>
    renderCadInspector(root as unknown as HTMLElement, canvas, [], (error) => {
      throw error
    })
  refresh()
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
  expect(model.visible).toBe(false)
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
