import { describe, expect, test } from 'bun:test'
import type { CadCanvas } from '../src/cad/CadCanvas'
import { renderCadInspector } from '../src/cad/workbenchInspector'
import { CadLayer } from '../src/cad/CadLayer'
import { mountCadInspectorTabs } from '../src/cad/workbenchInspectorTabs'

function selectionFixture(ids: string[]) {
  type Message = { textContent: string }
  const node = {
    ownerDocument: { createElement: () => ({ textContent: '' }) },
    lang: '',
    message: undefined as Message | undefined,
    get childElementCount() {
      return this.message === undefined ? 0 : 1
    },
    replaceChildren(message: Message) {
      this.message = message
    },
  }
  const canvas = { getSelectedIds: () => ids } as CadCanvas
  const root = node as unknown as HTMLElement
  const report = (error: unknown) => {
    throw error
  }
  return { canvas, node, report, root }
}

describe('workbench inspector locale', () => {
  test('defaults to English and changes locale even when selection is unchanged', () => {
    const { canvas, node, report, root } = selectionFixture([])
    renderCadInspector(root, canvas, [], report)
    expect(node.message?.textContent).toBe(
      'Select an entity to view its details.',
    )
    expect(node.lang).toBe('en')

    renderCadInspector(root, canvas, [], report, false, 'zh-CN')
    expect(node.message?.textContent).toBe('请选择一个实体查看详情。')
    expect(node.lang).toBe('zh-CN')

    const previous = node.message
    renderCadInspector(root, canvas, [], report, false, 'zh-CN')
    expect(node.message).toBe(previous)
  })

  test('reports the selected entity count in the selected language', () => {
    const { canvas, node, report, root } = selectionFixture(['A', 'B', 'C'])
    renderCadInspector(root, canvas, [], report, false, 'zh-CN')
    expect(node.message?.textContent).toBe(
      '已选择 3 个实体。请选择单个实体查看详情。',
    )
    renderCadInspector(root, canvas, [], report, false, 'en')
    expect(node.message?.textContent).toBe(
      '3 entities selected. Select one entity to view its details.',
    )
  })
})

test('property tabs show localized live drawing and layer details', () => {
  class Node {
    ownerDocument = { createElement: (tag: string) => new Node(tag) }
    readonly tag: string
    constructor(tag = 'div') {
      this.tag = tag
    }
    get tagName() {
      return this.tag.toUpperCase()
    }
    parentNode: Node | null = null
    children: Node[] = []
    attrs = new Map<string, string>()
    listeners = new Map<string, (event?: unknown) => void>()
    hidden = false
    checked = false
    readOnly = false
    value = ''
    textContent = ''
    append(...nodes: Node[]) {
      for (const node of nodes) {
        node.remove()
        this.children.push(node)
        node.parentNode = this
      }
    }
    replaceChildren(...nodes: Node[]) {
      for (const child of [...this.children]) child.remove()
      this.append(...nodes)
    }
    after(node: Node) {
      if (!this.parentNode) return
      node.remove()
      node.parentNode = this.parentNode
      this.parentNode.children.splice(
        this.parentNode.children.indexOf(this) + 1,
        0,
        node,
      )
    }
    remove() {
      if (!this.parentNode) return
      this.parentNode.children = this.parentNode.children.filter(
        (child) => child !== this,
      )
      this.parentNode = null
    }
    setAttribute(name: string, value: string) {
      this.attrs.set(name, value)
    }
    removeAttribute(name: string) {
      this.attrs.delete(name)
    }
    addEventListener(name: string, fn: (event?: unknown) => void) {
      this.listeners.set(name, fn)
    }
    scrollIntoView() {}
    get text(): string {
      return this.textContent + this.children.map((node) => node.text).join(' ')
    }
  }
  let properties: ReturnType<CadCanvas['getDocumentProperties']> = {
    drawingNumber: 'A-101',
    name: 'Plan',
    sheet: { scale: 1, printable: true, tags: ['A3'] },
  }
  let documentUpdates = 0
  let layers = [
    new CadLayer({ id: 'default', name: '0' }),
    new CadLayer({
      id: 'walls',
      name: 'Walls',
      color: 4,
      properties: { category: 'interior' },
    }),
  ]
  const canvas = {
    id: 'cad-id',
    getDocumentProperties: () => structuredClone(properties),
    setDocumentProperties: (next: typeof properties) => {
      properties = next
      documentUpdates++
    },
    getLayers: () => layers,
    getLayer: (name: string) => layers.find((layer) => layer.name === name),
    updateLayer: (
      name: string,
      patch: Parameters<CadCanvas['updateLayer']>[1],
    ) => {
      const index = layers.findIndex((layer) => layer.name === name)
      return (layers[index] = layers[index].clone(patch))
    },
    getSelectedIds: () => ['wall'],
    getEntity: () => ({ id: 'wall', layer: 'Walls' }),
  } as unknown as CadCanvas
  const root = new Node()
  const errors: unknown[] = []
  const enter = { key: 'Enter', preventDefault() {}, stopPropagation() {} }
  const renderEntity = (panel: HTMLElement) => {
    panel.textContent = 'entity renderer'
  }
  const controller = mountCadInspectorTabs(
    root as unknown as HTMLElement,
    canvas,
    () => controller.refresh(renderEntity),
    () => ({ minX: 2, minY: 1, maxX: 24, maxY: 8 }),
    (error) => errors.push(error),
  )
  controller.setLocale('zh-CN')
  controller.refresh(renderEntity)
  const [list, document, entity, layer] = root.children
  expect(list.children.map(({ textContent }) => textContent)).toEqual([
    '图纸属性',
    '实体属性',
    '图层属性',
  ])
  expect(entity.hidden).toBe(false)
  expect(entity.children[0].textContent).toBe('entity renderer')
  list.children[0].listeners.get('click')?.()
  expect(entity.hidden).toBe(true)
  const [builtInDrawing, extensions] = document.children
  const [general] = builtInDrawing.children
  const [id, name, size] = general.children
    .slice(1)
    .map((field) => field.children[1])
  expect(general.text).toContain('常规')
  expect(builtInDrawing.children).toEqual([general])
  expect(general.children).toHaveLength(4)
  expect(extensions.children).toHaveLength(0)
  const form = new Node()
  form.textContent = '自定义审批表单'
  form.value = 'draft'
  const removeForm = controller.addForm(
    'document',
    form as unknown as HTMLElement,
  )
  expect(extensions.children[0]).toBe(form)
  expect(id.value).toBe('cad-id')
  expect(id.readOnly).toBe(true)
  expect(size.value).toBe('22 × 7')
  name.value = 'New name'
  name.listeners.get('keydown')?.(enter)
  name.listeners.get('blur')?.()
  expect(documentUpdates).toBe(1)
  expect(properties).toMatchObject({
    name: 'New name',
    drawingNumber: 'A-101',
    sheet: { scale: 1, printable: true, tags: ['A3'] },
  })
  controller.refresh(renderEntity)
  expect(general.children[2].children[1]).toBe(name)
  list.children[2].listeners.get('click')?.()
  const [builtInLayer, layerForms] = layer.children
  const picker = builtInLayer.children[0].children[1]
  expect(picker.value).toBe('walls')
  layers = [layers[0], layers[1].clone({ locked: true })]
  controller.refresh(renderEntity)
  const details = builtInLayer.children[1]
  expect(details.children).toHaveLength(8)
  const [, layerName, layerColor, lineType, lineWeight, , , locked] =
    details.children.map((field) => field.children[1])
  expect(details.text).toContain('线型')
  expect(details.text).toContain('线宽（毫米）')
  expect(
    lineType.children.find((option) => option.value === 'Dotted')?.textContent,
  ).toBe('点线')
  expect(lineType.value).toBe('ByLayer')
  lineType.value = 'Dotted'
  lineType.listeners.get('change')?.()
  lineWeight.value = '0.35'
  lineWeight.listeners.get('keydown')?.(enter)
  expect(layers[1].lineWeight).toBe(0.35)
  lineWeight.value = ''
  lineWeight.listeners.get('blur')?.()
  expect(layers[1].lineWeight).toBe('ByLayer')
  expect(locked.checked).toBe(true)
  layerName.value = 'Partition'
  layerName.listeners.get('blur')?.()
  layerColor.value = '6'
  layerColor.listeners.get('keydown')?.(enter)
  locked.checked = false
  locked.listeners.get('change')?.()
  expect(layers[1].toObject()).toMatchObject({
    name: 'Partition',
    color: 6,
    locked: false,
    lineType: 'Dotted',
    lineWeight: 'ByLayer',
    properties: { category: 'interior' },
  })
  picker.value = 'default'
  picker.listeners.get('change')?.()
  controller.setLocale('en')
  controller.refresh(renderEntity)
  expect(picker.value).toBe('default')
  expect(layer.text).toContain('Layer ID')
  expect(details.children[0].children[1].value).toBe('default')
  expect(details.children[1].children[1].readOnly).toBe(true)
  list.children[0].listeners.get('click')?.()
  expect(extensions.children[0]).toBe(form)
  expect(form.value).toBe('draft')
  const removeMoved = controller.addForm(
    'layer',
    form as unknown as HTMLElement,
    { title: '  审批  ' },
  )
  removeForm?.()
  expect(extensions.children).toHaveLength(0)
  const [fieldset] = layerForms.children
  expect(fieldset.tag).toBe('fieldset')
  expect(fieldset.children[0].tag).toBe('legend')
  expect(fieldset.children[0].textContent).toBe('审批')
  expect(fieldset.children[1]).toBe(form)
  const removeUntitled = controller.addForm(
    'document',
    form as unknown as HTMLElement,
    { title: ' ' },
  )
  removeMoved?.()
  expect(layerForms.children).toHaveLength(0)
  expect(extensions.children).toEqual([form])
  removeUntitled?.()
  removeUntitled?.()
  expect(extensions.children).toHaveLength(0)
  expect(errors).toHaveLength(0)
})
