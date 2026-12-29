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
import {
  workbenchInput,
  workbenchOption,
  workbenchSelect,
} from './workbenchControls'

const tabs = ['document', 'entity', 'layer'] as const
export type CadInspectorTab = (typeof tabs)[number]
export interface CadInspectorFormOptions {
  /** A non-blank title wraps the form in a fieldset with a legend. */
  title?: string
}
const labels = {
  en: {
    inspector: 'Properties',
    document: 'Drawing properties',
    entity: 'Entity properties',
    layer: 'Layer properties',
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
) {
  const doc = root.ownerDocument
  const list = doc.createElement('wa-tab-group')
  list.className = 'cad-inspector-tabs'
  let active: CadInspectorTab = 'entity'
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
    panel.append(builtIn, custom)
    return { key, button, panel, builtIn, custom }
  })
  list.append(...items.map(({ panel }) => panel))
  root.append(list)
  list.addEventListener('wa-tab-show', (event) => {
    if (event.target !== list) return
    const selected = items.find(
      ({ key }) => key === (event as WaTabShowEvent).detail.name,
    )
    if (!selected || selected.key === active) return
    active = selected.key
    // Keep the beginning of each panel reachable, including read-only details.
    for (const { key, panel } of items) panel.tabIndex = key === active ? 0 : -1
    onTabChange()
  })

  const [drawing, entity, layer] = items.map(({ builtIn }) => builtIn)
  const forms = new WeakMap<HTMLElement, () => void>()
  const picker = workbenchSelect(doc)
  picker.className = 'cad-inspector-field'
  const layerDetails = doc.createElement('div')
  layer.append(picker, layerDetails)

  let lastSelection: string | undefined
  let layerId = ''
  let optionsSignature = ''
  let drawingFields: ReturnType<typeof createDrawingFields> | undefined
  let layerFields: ReturnType<typeof createLayerFields> | undefined
  picker.addEventListener('change', () => {
    layerId = String(picker.value ?? '')
    refreshLayer()
  })

  function hint(message: string) {
    const paragraph = doc.createElement('p')
    paragraph.className = 'cad-inspector-hint'
    paragraph.textContent = message
    return paragraph
  }
  function section(title: string) {
    const group = doc.createElement('fieldset')
    const legend = doc.createElement('legend')
    legend.textContent = title
    group.append(legend)
    return group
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
        canvas.setDocumentProperties(next)
      },
    )
    const size = binding(text.size, () => {
      const bounds = getBounds()
      if (!bounds) return '—'
      const format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
      return `${format.format(bounds.maxX - bounds.minX)} × ${format.format(bounds.maxY - bounds.minY)}`
    })
    const fields = [id, name, size]
    const general = section(text.general)
    general.append(...fields.map(({ wrapper }) => wrapper))
    drawing.replaceChildren(general)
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
      current = canvas.updateLayer(existing.name, patch)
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

  return {
    addForm(
      tab: CadInspectorTab,
      form: HTMLElement,
      options?: CadInspectorFormOptions,
    ): (() => void) | undefined {
      const target = items.find(({ key }) => key === tab)?.custom
      if (!target) return undefined
      const title = options?.title?.trim()
      const group = title ? section(title) : undefined
      forms.get(form)?.()
      group?.append(form)
      const node = group ?? form
      target.append(node)
      const remove = () => {
        if (forms.get(form) !== remove) return
        forms.delete(form)
        if (node.parentNode === target) node.remove()
      }
      forms.set(form, remove)
      return remove
    },
    setLocale(next: CadWorkbenchLocale) {
      locale = next
      text = labels[next]
      drawingFields = undefined
      layerFields = undefined
      root.setAttribute('aria-label', text.inspector)
      void list.updateComplete.then(() => {
        list.shadowRoot
          ?.querySelector('[role="tablist"]')
          ?.setAttribute('aria-label', text.inspector)
      })
      for (const { key, button } of items) button.textContent = text[key]
      picker.label = text.chooseLayer
    },
    refresh(renderEntity: (root: HTMLElement) => void) {
      if (active === 'document') refreshDrawing()
      else if (active === 'layer') refreshLayer()
      else renderEntity(entity)
    },
  }
}
