import type { CadCanvas } from './CadCanvas'
import { parseLayerColor, serializeCadColor } from './color'
import type { CadBounds } from './geometry'
import { parseCadLineType } from './lineStyle'
import {
  createInspectorLineTypeSelect,
  inspectorLineText,
  readInspectorLineWeight,
} from './workbenchInspector'
import type { CadWorkbenchLocale } from './workbenchLocale'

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
let nextId = 0

export function mountCadInspectorTabs(
  root: HTMLElement,
  canvas: CadCanvas,
  onTabChange: () => void,
  getBounds: () => CadBounds | null,
  report: (error: unknown) => void,
) {
  const doc = root.ownerDocument
  const list = doc.createElement('div')
  list.className = 'cad-inspector-tabs'
  list.setAttribute('role', 'tablist')
  const prefix = `cad-inspector-tabs-${++nextId}`
  let active: CadInspectorTab = 'entity'
  let text: (typeof labels)[CadWorkbenchLocale] = labels.en
  const items = tabs.map((key) => {
    const button = doc.createElement('button')
    button.type = 'button'
    button.id = `${prefix}-${key}`
    button.setAttribute('role', 'tab')
    button.addEventListener('click', () => select(key))
    list.append(button)
    const panel = doc.createElement('div')
    panel.className = 'cad-inspector-tab-panel'
    panel.setAttribute('role', 'tabpanel')
    panel.setAttribute('aria-labelledby', button.id)
    const builtIn = doc.createElement('div')
    const custom = doc.createElement('div')
    custom.className = 'cad-inspector-custom-forms'
    panel.append(builtIn, custom)
    return { key, button, panel, builtIn, custom }
  })
  root.append(list, ...items.map(({ panel }) => panel))

  function updateTabs() {
    for (const { key, button, panel } of items) {
      const selected = key === active
      button.setAttribute('aria-selected', String(selected))
      button.tabIndex = selected ? 0 : -1
      panel.hidden = !selected
      // Keep the beginning of each panel reachable, including read-only details.
      panel.tabIndex = selected ? 0 : -1
    }
  }
  function select(key: CadInspectorTab) {
    if (active === key) return
    active = key
    updateTabs()
    items
      .find((item) => item.key === key)
      ?.button.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        container: 'nearest',
      } as ScrollIntoViewOptions)
    onTabChange()
  }
  list.addEventListener('keydown', (event) => {
    const index = tabs.indexOf(active)
    let next: number
    switch (event.key) {
      case 'ArrowLeft':
        next = (index + tabs.length - 1) % tabs.length
        break
      case 'ArrowRight':
        next = (index + 1) % tabs.length
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = tabs.length - 1
        break
      default:
        return
    }
    event.preventDefault()
    event.stopPropagation()
    select(items[next].key)
    items[next].button.focus({ preventScroll: true })
  })
  updateTabs()

  const [drawing, entity, layer] = items.map(({ builtIn }) => builtIn)
  const forms = new WeakMap<HTMLElement, () => void>()
  const picker = doc.createElement('select')
  const pickerLabel = doc.createElement('span')
  const layerLabel = doc.createElement('label')
  layerLabel.className = 'cad-inspector-field'
  layerLabel.append(pickerLabel, picker)
  const layerDetails = doc.createElement('div')
  layer.append(layerLabel, layerDetails)

  let lastSelection: string | undefined
  let layerId = ''
  let optionsSignature = ''
  let drawingFields: ReturnType<typeof createDrawingFields> | undefined
  let layerFields: ReturnType<typeof createLayerFields> | undefined
  picker.addEventListener('change', () => {
    layerId = picker.value
    refreshLayer()
  })

  function hint(message: string) {
    const paragraph = doc.createElement('p')
    paragraph.className = 'cad-inspector-hint'
    paragraph.textContent = message
    return paragraph
  }
  function field(label: string, control: HTMLElement) {
    const wrapper = doc.createElement('label')
    wrapper.className = 'cad-inspector-field'
    const caption = doc.createElement('span')
    caption.textContent = label
    wrapper.append(caption, control)
    return wrapper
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
    input: HTMLInputElement | HTMLSelectElement = doc.createElement('input'),
  ) {
    const select = input.tagName === 'SELECT'
    if (select) input.disabled = !write
    else (input as HTMLInputElement).readOnly = !write
    const wrapper = field(label, input)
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
        write(input.value)
        baseline = read()
        input.value = baseline
        input.removeAttribute('aria-invalid')
      } catch (error) {
        failed = input.value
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
    return { wrapper, sync }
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
    const color = binding(
      text.color,
      () => String(serializeCadColor(current.color)),
      (value) => {
        const normalized = value.trim()
        update({
          color: parseLayerColor(
            /^\d+$/.test(normalized) ? Number(normalized) : normalized,
          ),
        })
      },
    )
    const lineText = inspectorLineText[locale]
    const typeControl = createInspectorLineTypeSelect(doc, locale, false)
    typeControl.name = 'line-type'
    const lineType = binding(
      lineText.lineType,
      () => current.lineType ?? 'ByLayer',
      (value) => update({ lineType: parseCadLineType(value) }),
      typeControl,
    )
    const weightControl = doc.createElement('input')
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
    const weightHint = hint(
      `${lineText.weightHint} ${lineText.layerWeightHint}`,
    )
    weightHint.id = `${prefix}-layer-line-weight-hint`
    weightControl.setAttribute('aria-describedby', weightHint.id)
    function flag(key: 'visible' | 'locked') {
      const input = doc.createElement('input')
      input.type = 'checkbox'
      const wrapper = field(text[key], input)
      wrapper.className = 'cad-inspector-check'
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
      return { wrapper, sync }
    }
    const fields = [
      id,
      name,
      color,
      lineType,
      lineWeight,
      flag('visible'),
      flag('locked'),
    ]
    layerDetails.replaceChildren(...fields.map(({ wrapper }) => wrapper))
    lineWeight.wrapper.after(weightHint)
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
        ...choices.map(([id, name]) => {
          const option = doc.createElement('option')
          option.value = id
          option.textContent = name
          return option
        }),
      )
      optionsSignature = nextOptions
    }
    picker.value = layerId
    layerLabel.hidden = !layers.length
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
      list.setAttribute('aria-label', text.inspector)
      for (const { key, button } of items) button.textContent = text[key]
      pickerLabel.textContent = text.chooseLayer
    },
    refresh(renderEntity: (root: HTMLElement) => void) {
      if (active === 'document') refreshDrawing()
      else if (active === 'layer') refreshLayer()
      else renderEntity(entity)
    },
  }
}
