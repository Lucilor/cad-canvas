import '@awesome.me/webawesome/dist/components/tab-group/tab-group.js'
import type { WaTabShowEvent } from '@awesome.me/webawesome/dist/events/tab-show.js'
import type { CadCanvas } from './CadCanvas'
import { serializeCadColor, type CadColorInput } from './color'
import { createCadColorField } from './workbenchColorPicker'
import type { CadBounds } from './geometry'
import { parseCadLineType } from './lineStyle'
import {
  createInspectorLineTypeSelect,
  inspectorLineText,
  readInspectorLineWeight,
} from './workbenchInspector'
import type { CadWorkbenchLocale } from './workbenchLocale'
import { createCadMenuIcon } from './workbenchMenuIcons'
import {
  createCadInspectorSection,
  createCadInspectorSectionState,
  type CadInspectorSectionOptions,
  type CadInspectorSectionState,
} from './workbenchInspectorSection'
import {
  createInspectorSearch,
  getInspectorSearchTitles,
} from './workbenchInspectorSearch'
import {
  workbenchInput,
  workbenchOption,
  workbenchSelect,
} from './workbenchControls'

const tabs = ['document', 'entity', 'layer'] as const
export type CadInspectorTab = (typeof tabs)[number]
const defaultTab: CadInspectorTab = 'document'

export function normalizeCadInspectorTab(value: unknown) {
  return tabs.find((tab) => tab === value)
}

export interface CadInspectorTabOptions {
  initial?: CadInspectorTab
  onChange?: (tab: CadInspectorTab) => void
  sections?: CadInspectorSectionOptions
}

export interface CadInspectorFormOptions {
  /** A non-blank title wraps the form in a collapsible section. */
  title?: string
  /** A stable key, unique within the tab, to retain state when the title changes. */
  sectionId?: string
}
const labels = {
  en: {
    inspector: 'Properties',
    document: 'Drawing properties',
    entity: 'Entity properties',
    layer: 'Layer properties',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    drawingId: 'Drawing ID',
    name: 'Name',
    size: 'Drawing size',
    general: 'General',
    noLayer: 'No layers.',
    chooseLayer: 'Layer',
    id: 'Layer ID',
    color: 'Color',
    visible: 'Visible',
    locked: 'Locked',
  },
  'zh-CN': {
    inspector: '属性',
    document: '图纸属性',
    entity: '实体属性',
    layer: '图层属性',
    expandAll: '全部展开',
    collapseAll: '全部折叠',
    drawingId: '图纸 ID',
    name: '名字',
    size: '图纸大小',
    general: '常规',
    noLayer: '暂无图层。',
    chooseLayer: '图层',
    id: '图层 ID',
    color: '颜色',
    visible: '可见',
    locked: '锁定',
  },
} as const
export function mountCadInspectorTabs(
  root: HTMLElement,
  canvas: CadCanvas,
  onTabChange: () => void,
  getBounds: () => CadBounds | null,
  report: (error: unknown) => void,
  commonColors?: readonly CadColorInput[],
  options?: CadInspectorTabOptions,
) {
  const doc = root.ownerDocument
  const sections = createCadInspectorSectionState(root, options?.sections)
  const list = doc.createElement('wa-tab-group')
  list.className = 'cad-inspector-tabs'
  let active = normalizeCadInspectorTab(options?.initial) ?? defaultTab
  list.active = active
  list.withoutScrollControls = true
  let text: (typeof labels)[CadWorkbenchLocale] = labels.en
  const items = tabs.map((key) => {
    const button = doc.createElement('wa-tab')
    button.panel = key
    button.active = key === active
    list.append(button)
    const panel = doc.createElement('wa-tab-panel')
    panel.className = 'cad-inspector-tab-panel'
    panel.name = key
    panel.active = key === active
    panel.tabIndex = panel.active ? 0 : -1
    const builtIn = doc.createElement('div')
    const custom = doc.createElement('div')
    custom.className = 'cad-inspector-custom-forms'
    const actions = doc.createElement('div')
    actions.className = 'cad-inspector-section-actions'
    function action(label: 'expandAll' | 'collapseAll', open: boolean) {
      const control = doc.createElement('button')
      control.type = 'button'
      const icon = createCadMenuIcon(doc, open ? 'expand-all' : 'collapse-all')
      if (icon) control.append(icon)
      control.addEventListener('click', () => sections.setAll(panel, open))
      actions.append(control)
      return { control, label }
    }
    const sectionActions = [
      action('expandAll', true),
      action('collapseAll', false),
    ]
    panel.append(actions, builtIn, custom)
    return { key, button, panel, builtIn, custom, sectionActions }
  })
  list.append(...items.map(({ panel }) => panel))
  root.append(list)
  list.addEventListener('wa-tab-show', (event) => {
    if (event.target !== list) return
    const selected = items.find(
      ({ key }) => key === (event as WaTabShowEvent).detail.name,
    )
    if (!selected || !setActive(selected.key)) return
    options?.onChange?.(active)
    onTabChange()
  })

  function setActive(next: CadInspectorTab) {
    if (next === active) return false
    active = next
    // Keep the beginning of each panel reachable, including read-only details.
    for (const { key, panel } of items) panel.tabIndex = key === active ? 0 : -1
    return true
  }

  const [drawing, entity, layer] = items.map(({ builtIn }) => builtIn)
  let renderEntity: (
    root: HTMLElement,
    sections: CadInspectorSectionState,
  ) => void = () => {}
  const search = createInspectorSearch(doc, () => {
    for (const key of tabs) {
      try {
        renderTab(key)
      } catch (error) {
        report(error)
      }
    }
    return items.flatMap(({ key, panel }) =>
      getInspectorSearchTitles(panel).map(({ title, target, groups }) => ({
        title,
        context: [text[key], ...groups].join(' › '),
        select: () => void reveal(key, panel, target),
      })),
    )
  })
  root.before(search.node)

  async function reveal(
    key: CadInspectorTab,
    panel: HTMLElementTagNameMap['wa-tab-panel'],
    target: HTMLElement,
  ) {
    if (!panel.contains(target)) return
    const switched = setActive(key)
    if (switched) {
      list.active = key
      options?.onChange?.(key)
      onTabChange()
      await list.updateComplete
      await panel.updateComplete
      if (active !== key || !panel.contains(target)) return
    }
    for (
      let node = target.parentElement;
      node && node !== panel;
      node = node.parentElement
    ) {
      if (node.localName === 'details') (node as HTMLDetailsElement).open = true
    }
    const destination = target.getBoundingClientRect()
    const viewport = root.getBoundingClientRect()
    root.scrollTop +=
      destination.top -
      viewport.top -
      Math.max(0, (root.clientHeight - destination.height) / 2)
    if (
      !target.hasAttribute('tabindex') &&
      target.tabIndex < 0 &&
      target.localName !== 'summary'
    )
      target.tabIndex = -1
    target.focus({ preventScroll: true })
  }

  const forms = new WeakMap<HTMLElement, () => void>()
  const formKeys = new Set<string>()
  const picker = workbenchSelect(doc)
  picker.className = 'cad-inspector-field'
  const drawingGeneral = createCadInspectorSection(doc, text.general)
  const layerGeneral = createCadInspectorSection(doc, text.general)
  sections.bind(drawingGeneral.node, 'document:general')
  sections.bind(layerGeneral.node, 'layer:general')
  const layerDetails = doc.createElement('div')
  drawing.append(drawingGeneral.node)
  layerGeneral.body.append(picker, layerDetails)
  layer.append(layerGeneral.node)

  let lastSelection: string | undefined
  let layerId = ''
  let optionsSignature = ''
  let drawingFields: ReturnType<typeof createDrawingFields> | undefined
  let layerFields: ReturnType<typeof createLayerFields> | undefined
  picker.addEventListener('change', () => {
    layerId = String(picker.value ?? '')
    refreshLayer()
    search.refresh()
  })

  function hint(message: string) {
    const paragraph = doc.createElement('p')
    paragraph.className = 'cad-inspector-hint'
    paragraph.textContent = message
    return paragraph
  }
  function binding(
    label: string,
    read: () => string,
    write?: (value: string) => void,
    input: HTMLElementTagNameMap['wa-input' | 'wa-select'] = workbenchInput(
      doc,
    ),
  ) {
    const select = !('readonly' in input)
    if (select) input.disabled = !write
    else input.readonly = !write
    input.label = label
    input.classList.add('cad-inspector-field')
    let baseline = read()
    input.value = baseline
    let failed: string | undefined
    function sync() {
      const next = read()
      if (input.value === baseline) input.value = next
      baseline = next
    }
    function commit() {
      if (!write || input.value === baseline || input.value === failed) return
      try {
        write(String(input.value ?? ''))
        baseline = read()
        input.value = baseline
        input.removeAttribute('aria-invalid')
      } catch (error) {
        failed = String(input.value ?? '')
        input.setAttribute('aria-invalid', 'true')
        report(error)
      }
    }
    if (write) {
      input.addEventListener('input', () => {
        failed = undefined
        input.removeAttribute('aria-invalid')
      })
      if (select) input.addEventListener('change', commit)
      else {
        input.addEventListener('blur', commit)
        input.addEventListener('keydown', (rawEvent) => {
          const event = rawEvent as KeyboardEvent
          if (event.key !== 'Enter' || event.isComposing) return
          event.preventDefault()
          event.stopPropagation()
          commit()
        })
      }
    }
    return { wrapper: input, sync }
  }
  function createDrawingFields() {
    const id = binding(text.drawingId, () => canvas.id)
    const name = binding(
      text.name,
      () => {
        const value = canvas.getDocumentProperties().name
        return typeof value === 'string' ? value : ''
      },
      (name) => {
        const next = canvas.getDocumentProperties()
        if (name) next.name = name
        else delete next.name
        canvas.runOperation('inspector.updateDocument', () =>
          canvas.setDocumentProperties(next),
        )
      },
    )
    const size = binding(text.size, () => {
      const bounds = getBounds()
      if (!bounds) return '—'
      const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
      return `${format.format(bounds.maxX - bounds.minX)} × ${format.format(bounds.maxY - bounds.minY)}`
    })
    const fields = [id, name, size]
    drawingGeneral.body.replaceChildren(...fields.map(({ wrapper }) => wrapper))
    return fields
  }
  let locale: CadWorkbenchLocale = 'en'
  function refreshDrawing() {
    drawingFields ??= createDrawingFields()
    for (const field of drawingFields) field.sync()
  }
  function createLayerFields(
    initial: NonNullable<ReturnType<CadCanvas['getLayer']>>,
  ) {
    let current = initial
    const update = (patch: Parameters<CadCanvas['updateLayer']>[1]) => {
      const existing = canvas.getLayer(current.name)
      if (existing?.id !== initial.id) return
      current = canvas.runOperation('inspector.updateLayer', () =>
        canvas.updateLayer(existing.name, patch),
      )
    }
    const id = binding(text.id, () => current.id)
    const name = binding(
      text.name,
      () => current.name,
      current.name === '0' ? undefined : (name) => update({ name }),
    )
    const color = createCadColorField(doc, {
      label: text.color,
      locale,
      commonColors,
      value: serializeCadColor(current.color),
      onChange(value) {
        if (value === undefined) return
        try {
          update({ color: value })
          color.sync(serializeCadColor(current.color))
        } catch (error) {
          report(error)
        }
      },
    })
    const lineText = inspectorLineText[locale]
    const typeControl = createInspectorLineTypeSelect(doc, locale, false)
    typeControl.name = 'line-type'
    const lineType = binding(
      lineText.lineType,
      () => current.lineType ?? 'ByLayer',
      (value) => update({ lineType: parseCadLineType(value) }),
      typeControl,
    )
    const weightControl = workbenchInput(doc)
    weightControl.name = 'line-weight'
    weightControl.spellcheck = false
    const lineWeight = binding(
      lineText.lineWeight,
      () => String(current.lineWeight ?? ''),
      (value) => {
        update({
          lineWeight: readInspectorLineWeight(value, locale) ?? 'ByLayer',
        })
      },
      weightControl,
    )
    weightControl.hint = `${lineText.weightHint} ${lineText.layerWeightHint}`
    function flag(key: 'visible' | 'locked') {
      const input = doc.createElement('wa-checkbox')
      input.size = 's'
      input.className = 'cad-inspector-field'
      input.textContent = text[key]
      const sync = () => {
        input.checked = current[key]
      }
      input.addEventListener('change', () => {
        try {
          update({ [key]: input.checked })
        } catch (error) {
          report(error)
        }
        sync()
      })
      return { wrapper: input, sync }
    }
    const fields = [
      id,
      name,
      {
        wrapper: color.wrapper,
        sync: () => color.sync(serializeCadColor(current.color)),
      },
      lineType,
      lineWeight,
      flag('visible'),
      flag('locked'),
    ]
    layerDetails.replaceChildren(...fields.map(({ wrapper }) => wrapper))
    return {
      id: initial.id,
      sync(next: typeof initial) {
        current = next
        for (const field of fields) field.sync()
      },
    }
  }
  function refreshLayer() {
    const layers = canvas.getLayers()
    const selected = canvas.getSelectedIds()
    const single =
      selected.length === 1 ? canvas.getEntity(selected[0]) : undefined
    const entityLayer = layers.find(
      ({ name }) => name === (single?.layer ?? '0'),
    )
    const selection = single
      ? JSON.stringify([single.id, entityLayer?.id])
      : undefined
    if (selection !== lastSelection && single && entityLayer)
      layerId = entityLayer.id
    lastSelection = selection
    const current =
      layers.find(({ id }) => id === layerId) ??
      layers.find(({ name }) => name === '0') ??
      layers[0]
    layerId = current?.id ?? ''

    const choices = layers.map(({ id, name }) => [id, name])
    const nextOptions = JSON.stringify(choices)
    if (nextOptions !== optionsSignature) {
      picker.replaceChildren(
        ...choices.map(([id, name]) => workbenchOption(doc, id, name)),
      )
      optionsSignature = nextOptions
    }
    picker.value = layerId
    picker.hidden = !layers.length
    if (!current) {
      layerFields = undefined
      layerDetails.replaceChildren(hint(text.noLayer))
      return
    }
    if (layerFields?.id !== current.id) layerFields = createLayerFields(current)
    layerFields.sync(current)
  }

  function renderTab(key: CadInspectorTab) {
    if (key === 'document') refreshDrawing()
    else if (key === 'layer') refreshLayer()
    else renderEntity(entity, sections)
  }

  return {
    addForm(
      tab: CadInspectorTab,
      form: HTMLElement,
      options?: CadInspectorFormOptions,
    ): (() => void) | undefined {
      const target = items.find(({ key }) => key === tab)?.custom
      if (!target) return undefined
      const title = options?.title?.trim()
      forms.get(form)?.()
      const group = title ? createCadInspectorSection(doc, title) : undefined
      let formKey: string | undefined
      if (group) {
        const id = options?.sectionId?.trim()
        const prefix = `${tab}:form:${JSON.stringify(id ? ['id', id] : ['title', title])}`
        formKey = prefix
        for (let i = 2; formKeys.has(formKey); i++) formKey = `${prefix}:${i}`
        formKeys.add(formKey)
        sections.bind(group.node, formKey)
      }
      group?.body.append(form)
      const node = group?.node ?? form
      target.append(node)
      const remove = () => {
        if (forms.get(form) !== remove) return
        forms.delete(form)
        if (formKey !== undefined) formKeys.delete(formKey)
        if (node.parentNode === target) node.remove()
        search.refresh()
      }
      forms.set(form, remove)
      search.refresh()
      return remove
    },
    setLocale(next: CadWorkbenchLocale) {
      locale = next
      text = labels[next]
      search.setLocale(next)
      drawingFields = undefined
      layerFields = undefined
      root.setAttribute('aria-label', text.inspector)
      void list.updateComplete.then(() => {
        list.shadowRoot
          ?.querySelector('[role="tablist"]')
          ?.setAttribute('aria-label', text.inspector)
      })
      for (const { key, button, sectionActions } of items) {
        button.textContent = text[key]
        for (const { control, label } of sectionActions) {
          control.setAttribute('aria-label', text[label])
          control.title = text[label]
        }
      }
      drawingGeneral.setTitle(text.general)
      layerGeneral.setTitle(text.general)
      picker.label = text.chooseLayer
      search.refresh()
    },
    reset() {
      sections.reset()
      if (!setActive(defaultTab)) return
      list.active = defaultTab
      onTabChange()
    },
    refresh(
      render: (root: HTMLElement, sections: CadInspectorSectionState) => void,
    ) {
      renderEntity = render
      if (!search.refresh()) renderTab(active)
    },
  }
}
