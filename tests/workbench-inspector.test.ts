import { describe, expect, test } from 'bun:test'
import type { CadCanvas } from '../src/cad/CadCanvas'
import {
  createCadSettingsPersistence,
  type CadCanvasSettings,
} from '../src/cad/canvasSettings'
import { renderCadInspector } from '../src/cad/workbenchInspector'
import { CadLayer } from '../src/cad/CadLayer'
import { mountCadInspectorTabs } from '../src/cad/workbenchInspectorTabs'

function selectionFixture(ids: string[]) {
  type Message = { textContent: string }
  const node = {
    ownerDocument: {
      createElement: () => ({ textContent: '', setAttribute() {} }),
    },
    lang: '',
    message: undefined as Message | undefined,
    list: undefined as Message | undefined,
    contains(message: Message) {
      return this.list === message
    },
    get childElementCount() {
      return this.message === undefined ? 0 : 1
    },
    replaceChildren(message: Message, list?: Message) {
      this.message = message
      this.list = list
    },
  }
  const canvas = {
    getSelectedIds: () => ids,
    getEntity: () => undefined,
  } as unknown as CadCanvas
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
    expect(node.message?.textContent).toBe('已选择 3 个实体。')
    renderCadInspector(root, canvas, [], report, false, 'en')
    expect(node.message?.textContent).toBe('3 entities selected.')
  })
})

test('property tabs show localized live drawing and layer details', async () => {
  class Node {
    ownerDocument = {
      createElement: (tag: string) => new Node(tag),
      createElementNS: (_namespace: string, tag: string) => new Node(tag),
    }
    readonly classList = {
      add() {},
      contains: (name: string) => this.className.split(' ').includes(name),
    }
    readonly updateComplete = Promise.resolve(true)
    readonly tag: string
    constructor(tag = 'div') {
      this.tag = tag
      if (tag === 'wa-input') this.readonly = false
    }
    get tagName() {
      return this.tag.toUpperCase()
    }
    get localName() {
      return this.tag
    }
    parentNode: Node | null = null
    get parentElement() {
      return this.parentNode
    }
    children: Node[] = []
    attrs = new Map<string, string>()
    listeners = new Map<string, (event?: unknown) => void>()
    hidden = false
    open = false
    className = ''
    checked = false
    declare readonly: boolean
    label = ''
    active = false
    tabIndex = 0
    value = ''
    textContent = ''
    scrollTop = 0
    clientHeight = 100
    top = 0
    focused = false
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
    before(node: Node) {
      if (!this.parentNode) return
      node.remove()
      node.parentNode = this.parentNode
      this.parentNode.children.splice(
        this.parentNode.children.indexOf(this),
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
    contains(node: Node): boolean {
      return (
        this === node || this.children.some((child) => child.contains(node))
      )
    }
    setAttribute(name: string, value: string) {
      this.attrs.set(name, value)
    }
    removeAttribute(name: string) {
      this.attrs.delete(name)
    }
    hasAttribute(name: string) {
      return this.attrs.has(name)
    }
    addEventListener(name: string, fn: (event?: unknown) => void) {
      this.listeners.set(name, fn)
    }
    querySelectorAll(selector: string): Node[] {
      const selectors = selector.split(', ')
      const visit = (node: Node): Node[] => [
        ...(selectors.includes(node.tag) ||
        selectors.some(
          (part) =>
            part.startsWith('.') && node.classList.contains(part.slice(1)),
        ) ||
        (node.tag === 'details' && selector.includes(`.${node.className}`))
          ? [node]
          : []),
        ...node.children.flatMap(visit),
      ]
      return this.children.flatMap(visit)
    }
    querySelector(selector: string) {
      if (selector === ':scope > summary')
        return this.children.find((node) => node.tag === 'summary')
      return this.querySelectorAll(selector)[0] ?? null
    }
    closest(selector: string): Node | null {
      return selector === '[hidden]' && this.hidden
        ? this
        : (this.parentNode?.closest(selector) ?? null)
    }
    getBoundingClientRect() {
      return { top: this.top, bottom: this.top + 20, height: 20 }
    }
    focus() {
      this.focused = true
    }
    scrollIntoView() {}
    get text(): string {
      return (
        this.label +
        this.textContent +
        this.children.map((node) => node.text).join(' ')
      )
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
    runOperation: <T>(_operation: string, run: () => T) => run(),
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
  let saved: unknown = {
    version: 1,
    inspectorTab: 'invalid',
    inspectorSectionStates: { 'document:general': 'invalid', '': false },
    locale: 'zh-CN',
  }
  const snapshots: CadCanvasSettings[] = []
  const persistence = () =>
    createCadSettingsPersistence(root as unknown as HTMLElement, 'inspector', {
      storage: {
        load: () => saved,
        save: (_: string, settings: CadCanvasSettings) => {
          saved = settings
          snapshots.push(settings)
        },
      },
    })!
  const preferences = persistence()
  expect(preferences.initial.inspectorSectionStates).toBeUndefined()
  const sectionOptions = (
    preferences: NonNullable<ReturnType<typeof persistence>>,
  ) => ({
    initial: preferences.initial.inspectorSectionStates,
    onChange: (
      inspectorSectionStates: CadCanvasSettings['inspectorSectionStates'],
    ) => preferences.update({ inspectorSectionStates }),
  })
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
    undefined,
    {
      initial: preferences.initial.inspectorTab,
      onChange: (inspectorTab) => preferences.update({ inspectorTab }),
      sections: sectionOptions(preferences),
    },
  )
  controller.setLocale('zh-CN')
  controller.refresh(renderEntity)
  const [list] = root.children
  expect(list.tag).toBe('wa-tab-group')
  const [drawingTab, , layerTab, document, entity, layer] = list.children
  const selectTab = (name: string) =>
    list.listeners.get('wa-tab-show')?.({ target: list, detail: { name } })
  expect(
    list.children.slice(0, 3).map(({ textContent }) => textContent),
  ).toEqual(['图纸属性', '实体属性', '图层属性'])
  expect(drawingTab.tag).toBe('wa-tab')
  expect(layerTab.tag).toBe('wa-tab')
  expect(drawingTab.active).toBe(true)
  expect(document.active).toBe(true)
  expect(snapshots).toHaveLength(0)
  selectTab('entity')
  expect(entity.children[1].textContent).toBe('entity renderer')
  expect(entity.tabIndex).toBe(0)
  expect(snapshots.at(-1)).toEqual({
    version: 1,
    inspectorTab: 'entity',
    locale: 'zh-CN',
  })
  selectTab('document')
  expect(entity.tabIndex).toBe(-1)
  expect(document.tabIndex).toBe(0)
  const [actions, builtInDrawing, extensions] = document.children
  const [expand, collapse] = actions.children
  const [general] = builtInDrawing.children
  const [, body] = general.children
  const [id, name, size] = body.children
  expect(general.text).toContain('常规')
  expect(general.open).toBe(true)
  expect(general.children[0].tag).toBe('summary')
  expect(expand.attrs.get('aria-label')).toBe('全部展开')
  expect(collapse.attrs.get('aria-label')).toBe('全部折叠')
  expect(extensions.children).toHaveLength(0)
  const form = new Node()
  form.textContent = '自定义审批表单'
  form.value = 'draft'
  const removeForm = controller.addForm(
    'document',
    form as unknown as HTMLElement,
  )
  expect(extensions.children[0]).toBe(form)
  const titled = new Node('form')
  const removeTitled = controller.addForm(
    'document',
    titled as unknown as HTMLElement,
    { title: ' 审批 ', sectionId: 'approval' },
  )
  const [, titledSection] = extensions.children
  expect(titledSection.open).toBe(true)
  general.open = false
  general.listeners.get('toggle')?.()
  expect(titledSection.open).toBe(true)
  expect(snapshots.at(-1)?.inspectorSectionStates).toEqual({
    'document:general': false,
  })
  expand.listeners.get('click')?.()
  expect(general.open).toBe(true)
  expect(snapshots.at(-1)?.inspectorSectionStates).toBeUndefined()
  const beforeCollapse = snapshots.length
  collapse.listeners.get('click')?.()
  expect(general.open).toBe(false)
  expect(titledSection.open).toBe(false)
  expect(snapshots).toHaveLength(beforeCollapse + 1)
  expect(snapshots.at(-1)?.inspectorSectionStates).toEqual({
    'document:general': false,
    'document:form:["id","approval"]': false,
  })
  expect(form.parentNode).toBe(extensions)
  expect(layer.children[1].children[0].open).toBe(true)
  removeTitled?.()
  expect(id.value).toBe('cad-id')
  expect(id.readonly).toBe(true)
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
  expect(body.children[1]).toBe(name)
  selectTab('layer')
  const beforeReselect = snapshots.length
  selectTab('layer')
  expect(snapshots).toHaveLength(beforeReselect)
  const [, builtInLayer, layerForms] = layer.children
  const [layerGroup] = builtInLayer.children
  const [, layerBody] = layerGroup.children
  const [picker, details] = layerBody.children
  expect(picker.value).toBe('walls')
  layers = [layers[0], layers[1].clone({ locked: true })]
  controller.refresh(renderEntity)
  expect(details.children).toHaveLength(7)
  const [, layerName, layerColor, lineType, lineWeight, , locked] =
    details.children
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
  expect(layerColor.text).toContain('ACI 4')
  locked.checked = false
  locked.listeners.get('change')?.()
  expect(layers[1].toObject()).toMatchObject({
    name: 'Partition',
    color: 4,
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
  expect(details.children[0].value).toBe('default')
  expect(details.children[1].readonly).toBe(true)
  selectTab('document')
  expect(general.open).toBe(false)
  expect(extensions.children[0]).toBe(form)
  expect(form.value).toBe('draft')
  const removeMoved = controller.addForm(
    'layer',
    form as unknown as HTMLElement,
    { title: '  审批  ' },
  )
  removeForm?.()
  expect(extensions.children).toHaveLength(0)
  const [section] = layerForms.children
  expect(section.tag).toBe('details')
  expect(section.children[0].tag).toBe('summary')
  expect(section.children[0].textContent).toBe('审批')
  expect(section.children[1].children[0]).toBe(form)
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

  selectTab('layer')
  layerGroup.open = false
  layerGroup.listeners.get('toggle')?.()
  const restoredPreferences = persistence()
  const restoredRoot = new Node()
  const restored = mountCadInspectorTabs(
    restoredRoot as unknown as HTMLElement,
    canvas,
    () => {},
    () => null,
    (error) => {
      throw error
    },
    undefined,
    {
      initial: restoredPreferences.initial.inspectorTab,
      sections: sectionOptions(restoredPreferences),
    },
  )
  const [restoredList] = restoredRoot.children
  expect(restoredList.children[2].active).toBe(true)
  expect(restoredList.children[5].tabIndex).toBe(0)
  restored.refresh(renderEntity)
  expect(restoredList.children[5].text).toContain('Layer ID')
  const [, restoredDrawing, restoredExtensions] =
    restoredList.children[3].children
  const restoredLayer = restoredList.children[5].children[1].children[0]
  expect(restoredDrawing.children[0].open).toBe(false)
  expect(restoredLayer.open).toBe(false)
  restored.addForm('document', new Node('form') as unknown as HTMLElement, {
    title: 'Approval',
    sectionId: 'approval',
  })
  const [restoredForm] = restoredExtensions.children
  expect(restoredForm.open).toBe(false)
  restored.reset()
  const beforeReset = snapshots.length
  expect(restoredDrawing.children[0].open).toBe(true)
  expect(restoredLayer.open).toBe(true)
  expect(restoredForm.open).toBe(true)
  expect(restoredList.children[3].tabIndex).toBe(0)
  expect(restoredList.children[5].tabIndex).toBe(-1)
  restoredForm.listeners.get('toggle')?.()
  expect(snapshots).toHaveLength(beforeReset)
  restoredPreferences.reset()
  expect(persistence().initial.inspectorTab).toBeUndefined()
  expect(persistence().initial.inspectorSectionStates).toBeUndefined()

  const inspector = new Node()
  const scroll = new Node()
  inspector.append(scroll)
  const changes: string[] = []
  const searchable = mountCadInspectorTabs(
    scroll as unknown as HTMLElement,
    canvas,
    () => {},
    () => null,
    (error) => {
      throw error
    },
    undefined,
    { onChange: (tab) => changes.push(tab) },
  )
  searchable.setLocale('en')
  searchable.refresh(renderEntity)
  const [search] = inspector.children
  const [input, popup] = search.children
  const [suggestions, empty] = popup.children
  function searchFor(value: string) {
    input.value = value
    input.listeners.get('input')?.()
  }
  expect(popup.hidden).toBe(true)
  searchFor('cad-id')
  expect(suggestions.children).toHaveLength(0)
  expect(empty.hidden).toBe(false)
  searchFor(' NAME ')
  expect(
    suggestions.children.map((result) =>
      result.children.map((part) => part.textContent),
    ),
  ).toEqual([
    ['Name', 'Drawing properties › General'],
    ['Name', 'Layer properties › General'],
  ])
  const [, , , , , searchLayer] = scroll.children[0].children
  const layerSection = searchLayer.children[1].children[0]
  layerSection.open = false
  const layerNameField = layerSection.children[1].children[1].children[1]
  layerNameField.top = 240
  const key = (value: string) =>
    input.listeners.get('keydown')?.({ ...enter, key: value })
  key('ArrowDown')
  key('ArrowDown')
  key('Enter')
  await Promise.resolve()
  await Promise.resolve()
  expect(changes).toEqual(['layer'])
  expect(layerSection.open).toBe(true)
  expect(layerNameField.focused).toBe(true)
  expect(scroll.scrollTop).toBe(200)
  expect(popup.hidden).toBe(true)

  const addedForm = new Node('form')
  const removeAdded = searchable.addForm(
    'document',
    addedForm as unknown as HTMLElement,
    { title: 'Approval' },
  )
  searchFor('Approval')
  expect(suggestions.children).toHaveLength(1)
  removeAdded?.()
  expect(suggestions.children).toHaveLength(0)
})
