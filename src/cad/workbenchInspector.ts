import type { CadCanvas } from './CadCanvas'
import { serializeCadColor, type CadColorInput } from './color'
import { createCadColorField } from './workbenchColorPicker'
import {
  createCadInspectorSection,
  type CadInspectorSectionState,
} from './workbenchInspectorSection'
import type { CadEntity } from './entities/CadEntity'
import { getMTextAnchor } from './geometry'
import {
  CAD_LINE_TYPES,
  parseCadLineType,
  parseCadLineWeight,
} from './lineStyle'
import type {
  CadDimensionStyleData,
  CadEntityData,
  CadLineType,
  CadPoint,
} from './types'
import { createMTextAnchorEditor } from './workbenchMTextAnchor'
import type { CadWorkbenchLocale } from './workbenchLocale'
import { canAssignDimensionStyle } from './workbenchDimensionStyles'
import {
  setWorkbenchButtonAria,
  workbenchButton,
  workbenchInput,
  workbenchOption,
  workbenchSelect,
} from './workbenchControls'

export interface CadInspectorContext {
  readonly canvas: CadCanvas
  /** Detached snapshot of the selected entity. */
  readonly entity: CadEntity
  readonly editable: boolean
  /** Locale of the built-in inspector; custom fields may use it for their own labels. */
  readonly locale: CadWorkbenchLocale
  /** Update the entity if it is still selected and its layer is unlocked. */
  update(transform: (data: CadEntityData) => CadEntityData): boolean
}

export interface CadInspectorField {
  id: string
  /** Return a custom control or section, or null if it does not apply. */
  render(context: CadInspectorContext): HTMLElement | null
}

export const inspectorLineText = {
  en: {
    lineType: 'Line type',
    lineWeight: 'Line weight (mm)',
    default: 'Default',
    weightHint: 'Enter a non-negative number, ByLayer, or ByBlock.',
    entityWeightHint: 'Leave blank for the default.',
    layerWeightHint: 'Leave blank to use the drawing default (ByLayer).',
    types: {
      Continuous: 'Continuous',
      Dashed: 'Dashed',
      Dotted: 'Dotted',
      DashDot: 'Dash-dot',
      ByLayer: 'ByLayer',
      ByBlock: 'ByBlock',
    },
  },
  'zh-CN': {
    lineType: '线型',
    lineWeight: '线宽（毫米）',
    default: '默认',
    weightHint: '请输入非负数、ByLayer 或 ByBlock。',
    entityWeightHint: '留空则使用默认值。',
    layerWeightHint: '留空则使用图纸默认值（ByLayer）。',
    types: {
      Continuous: '实线',
      Dashed: '虚线',
      Dotted: '点线',
      DashDot: '点划线',
      ByLayer: '随图层',
      ByBlock: '随块',
    },
  },
} satisfies Record<
  CadWorkbenchLocale,
  { types: Record<CadLineType, string> } & Record<string, unknown>
>

export function createInspectorLineTypeSelect(
  doc: Document,
  locale: CadWorkbenchLocale,
  allowUnset: boolean,
) {
  const control = workbenchSelect(doc)
  const text = inspectorLineText[locale]
  const values = allowUnset
    ? (['', ...CAD_LINE_TYPES] as const)
    : CAD_LINE_TYPES
  for (const value of values) {
    control.append(
      workbenchOption(
        doc,
        value,
        value === '' ? text.default : text.types[value],
      ),
    )
  }
  return control
}

export function readInspectorLineWeight(
  value: string,
  locale: CadWorkbenchLocale,
) {
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)
  try {
    return parseCadLineWeight(numeric ? Number(trimmed) : trimmed)
  } catch {
    throw new Error(inspectorLineText[locale].weightHint)
  }
}

const inspectorText = {
  en: {
    entities: {
      line: 'Line',
      polyline: 'Polyline',
      spline: 'Spline',
      circle: 'Circle',
      arc: 'Arc',
      ellipse: 'Ellipse',
      mtext: 'Multiline text',
      dimension: 'Dimension',
    },
    dimensions: { aligned: 'Aligned', linear: 'Linear', angular: 'Angular' },
    dimensionLabel: (type: string, subtype: string) => `${type} (${subtype})`,
    noSelection: 'Select an entity to view its details.',
    multipleSelection: (count: number) => `${count} entities selected.`,
    details: 'Entity details',
    general: 'General',
    type: 'Type',
    id: 'Entity ID',
    block: 'Block',
    lockedLayer: (name: string) => `${name} (locked)`,
    layer: 'Layer',
    color: 'Color',
    colorHint: 'Hex, ACI 0–256, ByLayer or ByBlock. Leave blank for default.',
    visible: 'Visible',
    geometry: 'Geometry',
    start: 'Start',
    end: 'End',
    center: 'Center',
    radius: 'Radius',
    startAngle: 'Start angle (°)',
    endAngle: 'End angle (°)',
    radiusX: 'X radius',
    radiusY: 'Y radius',
    rotation: 'Rotation (°)',
    position: 'Position',
    mtextAnchor: {
      title: 'Text anchor',
      hint: 'Drag or click the preview to snap near any of the nine points. For an exact position, enter X and Y from 0 to 1: (0, 0) is the top left.',
      handle:
        'Text anchor preview. Use arrow keys to move; hold Shift for larger steps.',
    },
    text: 'Text',
    height: 'Height',
    wrapWidth: 'Wrap width',
    points: 'Points',
    pointsHint: 'Enter one X, Y pair per line.',
    closed: 'Closed',
    dimensionLine: 'Dimension line',
    dimensionStyle: 'Dimension style',
    noDimensionStyle: 'No named style',
    editDimensionStyle: 'Edit style…',
    displayText: 'Display text',
    textRotation: 'Text rotation (°)',
    invalidValue: 'Enter a valid value.',
    multilineHint: 'Press Shift+Enter to insert a line break.',
    readOnly: 'This entity is on a locked layer. Its details are read-only.',
    chooseUnlockedLayer: 'Choose an unlocked layer.',
    entityTypeChanged:
      'The entity type has changed. Reopen its details before editing.',
    custom: 'Custom fields',
    invalidPoint: (line: number) =>
      `Points: enter two finite coordinates on line ${line}.`,
  },
  'zh-CN': {
    entities: {
      line: '直线',
      polyline: '多段线',
      spline: '样条曲线',
      circle: '圆',
      arc: '圆弧',
      ellipse: '椭圆',
      mtext: '多行文字',
      dimension: '标注',
    },
    dimensions: { aligned: '对齐', linear: '线性', angular: '角度' },
    dimensionLabel: (type: string, subtype: string) => `${type}（${subtype}）`,
    noSelection: '请选择一个实体查看详情。',
    multipleSelection: (count: number) => `已选择 ${count} 个实体。`,
    details: '实体详情',
    general: '常规',
    type: '类型',
    id: '实体 ID',
    block: '块',
    lockedLayer: (name: string) => `${name}（已锁定）`,
    layer: '图层',
    color: '颜色',
    colorHint:
      '可输入十六进制颜色、ACI 0–256、ByLayer 或 ByBlock。留空则使用默认值。',
    visible: '可见',
    geometry: '几何',
    start: '起点',
    end: '终点',
    center: '中心',
    radius: '半径',
    startAngle: '起始角（°）',
    endAngle: '终止角（°）',
    radiusX: 'X 向半径',
    radiusY: 'Y 向半径',
    rotation: '旋转角（°）',
    position: '位置',
    mtextAnchor: {
      title: '文字锚点',
      hint: '拖动或点击预览，靠近九个标准点时会吸附。也可输入 0 到 1 的 X、Y 坐标，左上角为 (0, 0)。',
      handle: '文字锚点预览。用方向键微调，按住 Shift 可加大步长。',
    },
    text: '文字',
    height: '高度',
    wrapWidth: '换行宽度',
    points: '坐标点',
    pointsHint: '每行输入一组 X、Y 坐标，并用英文逗号分隔。',
    closed: '闭合',
    dimensionLine: '尺寸线',
    dimensionStyle: '标注样式',
    noDimensionStyle: '无命名样式',
    editDimensionStyle: '编辑样式…',
    displayText: '显示文字',
    textRotation: '文字旋转角（°）',
    invalidValue: '请输入有效值。',
    multilineHint: '按 Shift+Enter 插入换行。',
    readOnly: '此实体所在的图层已锁定，详情仅供查看。',
    chooseUnlockedLayer: '请选择未锁定的图层。',
    entityTypeChanged: '实体类型已更改，请重新打开详情后再编辑。',
    custom: '自定义字段',
    invalidPoint: (line: number) =>
      `坐标点：请在第 ${line} 行输入两个有限数值。`,
  },
} satisfies Record<
  CadWorkbenchLocale,
  {
    entities: Record<CadEntityData['type'], string>
    dimensions: Record<
      Extract<CadEntityData, { type: 'dimension' }>['dimensionType'],
      string
    >
    mtextAnchor: { title: string; hint: string; handle: string }
  } & Record<string, unknown>
>

type Control = HTMLElementTagNameMap[
  'wa-input' | 'wa-select' | 'wa-textarea' | 'wa-checkbox' | 'select']
type ControlValue = string | boolean
type DimensionStyleOption = Pick<CadDimensionStyleData, 'id' | 'name'>
interface InspectorForm {
  schema: string
  node: HTMLFormElement
  notice: HTMLParagraphElement
  bindings: Map<
    string,
    { initial: ControlValue; sync(value: ControlValue): void }
  >
  syncDimensionStyles?: (styles: readonly DimensionStyleOption[]) => void
  syncMTextAnchor?: (point: CadPoint) => void
}
const views = new WeakMap<
  HTMLElement,
  {
    canvas: CadCanvas
    prefix: string
    signature: string
    id: string | undefined
    fields: readonly CadInspectorField[]
    sections: Map<string, HTMLDetailsElement>
    form?: InspectorForm
  }
>()
let nextId = 0

interface EntityDisclosure {
  node: HTMLDetailsElement
  summary: HTMLElement
  body: HTMLElement
}

const selectionViews = new WeakMap<
  HTMLElement,
  {
    canvas: CadCanvas
    count: HTMLElement
    list: HTMLElement
    rows: Map<string, EntityDisclosure>
    render(row: EntityDisclosure, id: string): void
  }
>()

function inspectorTypeName(data: CadEntityData, locale: CadWorkbenchLocale) {
  const text = inspectorText[locale]
  return data.type === 'dimension'
    ? text.dimensionLabel(
        text.entities.dimension,
        text.dimensions[data.dimensionType],
      )
    : text.entities[data.type]
}

/** Render selection details, with separate disclosures for multiple entities. */
export function renderCadInspector(
  root: HTMLElement,
  canvas: CadCanvas,
  fields: readonly CadInspectorField[],
  report: (error: unknown) => void,
  force = false,
  locale: CadWorkbenchLocale = 'en',
  commonColors?: readonly CadColorInput[],
  openDimensionStyles?: (entityId: string) => void,
  sections?: CadInspectorSectionState,
): void {
  const ids = canvas.getSelectedIds()
  if (ids.length <= 1) {
    selectionViews.delete(root)
    renderEntityDetails(
      root,
      canvas,
      fields,
      report,
      force,
      locale,
      commonColors,
      ids[0],
      openDimensionStyles,
      sections,
    )
    return
  }

  root.lang = locale
  const doc = root.ownerDocument
  let view = selectionViews.get(root)
  if (!view || view.canvas !== canvas || !root.contains(view.list)) {
    views.delete(root)
    const count = doc.createElement('p')
    count.className = 'cad-inspector-selection-count'
    count.setAttribute('role', 'status')
    const list = doc.createElement('div')
    list.className = 'cad-inspector-entity-list'
    view = { canvas, count, list, rows: new Map(), render() {} }
    selectionViews.set(root, view)
    root.replaceChildren(count, list)
  }
  const { count, list, rows } = view
  const countLabel = inspectorText[locale].multipleSelection(ids.length)
  if (count.textContent !== countLabel) count.textContent = countLabel
  const render = (row: EntityDisclosure, id: string) => {
    if (!row.node.open) return
    renderEntityDetails(
      row.body,
      canvas,
      fields,
      report,
      force,
      locale,
      commonColors,
      id,
      openDimensionStyles,
      sections,
      () => root.contains(row.body) && row.node.open,
    )
  }
  view.render = render

  const selected = new Set(ids)
  for (const [id, row] of rows) {
    if (selected.has(id)) continue
    row.node.remove()
    rows.delete(id)
  }

  let position = 0
  for (const id of ids) {
    const entity = canvas.getEntity(id)
    if (!entity) continue
    let row = rows.get(id)
    if (!row) {
      const node = doc.createElement('details')
      const summary = doc.createElement('summary')
      const body = doc.createElement('div')
      node.className = 'cad-inspector-entity'
      body.className = 'cad-inspector-entity-body'
      node.append(summary, body)
      const disclosure = { node, summary, body }
      function renderRow() {
        const current = selectionViews.get(root)
        if (current?.rows.get(id) === disclosure) current.render(disclosure, id)
      }
      if (sections)
        sections.bind(
          node,
          `entity:row:${JSON.stringify(id)}`,
          false,
          renderRow,
        )
      else node.addEventListener('toggle', renderRow)
      rows.set(id, disclosure)
      row = disclosure
    }
    const label = `${position + 1}. ${inspectorTypeName(entity.toObject(), locale)} · ${entity.layer}`
    if (row.summary.textContent !== label) row.summary.textContent = label
    const next = list.children[position++]
    if (next !== row.node) list.insertBefore(row.node, next ?? null)
    render(row, id)
  }
}

function renderEntityDetails(
  root: HTMLElement,
  canvas: CadCanvas,
  fields: readonly CadInspectorField[],
  report: (error: unknown) => void,
  force: boolean,
  locale: CadWorkbenchLocale,
  commonColors: readonly CadColorInput[] | undefined,
  id: string | undefined,
  openDimensionStyles: ((entityId: string) => void) | undefined,
  sections: CadInspectorSectionState | undefined,
  canEdit?: () => boolean,
): void {
  const doc = root.ownerDocument
  const text = inspectorText[locale]
  const lineText = inspectorLineText[locale]
  const entity = id === undefined ? undefined : canvas.getEntity(id)
  const data = entity?.toObject()
  const layers = entity ? canvas.getLayers() : []
  const dimensionStyles =
    data?.type === 'dimension' ? canvas.getDimensionStyles() : []
  const dimensionStyleOptions = dimensionStyles.map(({ id, name }) => ({
    id,
    name,
  }))
  const dimensionStyleEditable =
    data?.type === 'dimension' && canAssignDimensionStyle(canvas, entity)
  const signature = JSON.stringify([
    locale,
    id,
    data,
    layers.map(({ name, locked }) => [name, locked]),
    dimensionStyleOptions,
    dimensionStyleEditable,
    openDimensionStyles !== undefined,
  ])
  const previous = views.get(root)
  if (
    !force &&
    previous?.canvas === canvas &&
    previous.signature === signature &&
    previous.fields.length === fields.length &&
    previous.fields.every((field, index) => field === fields[index]) &&
    root.childElementCount > 0
  )
    return
  const prefix = previous?.prefix ?? `cad-inspector-${++nextId}`
  const view = {
    canvas,
    prefix,
    signature,
    id: entity?.id,
    fields: [...fields],
    sections: new Map(),
  } as NonNullable<ReturnType<typeof views.get>>
  views.set(root, view)
  root.lang = locale

  if (!entity || !data) {
    const message = doc.createElement('p')
    message.textContent = text.noSelection
    root.replaceChildren(message)
    return
  }

  const editable = !layers.find((layer) => layer.name === entity.layer)?.locked
  let form = doc.createElement('form')
  form.setAttribute('aria-label', text.details)
  form.autocomplete = 'off'
  const bindings: InspectorForm['bindings'] = new Map()
  let syncDimensionStyles: InspectorForm['syncDimensionStyles']
  let syncMTextAnchor: InspectorForm['syncMTextAnchor']

  const previousSections =
    previous?.canvas === canvas && previous.id === entity.id
      ? previous.sections
      : undefined
  const sectionPrefix = canEdit
    ? `entity:selection:${JSON.stringify(entity.id)}:`
    : 'entity:'
  function group(key: string, label: string) {
    const section = createCadInspectorSection(
      doc,
      label,
      previousSections?.get(key)?.open,
    )
    sections?.bind(section.node, `${sectionPrefix}${key}`)
    view.sections.set(key, section.node)
    return section
  }

  function bind(
    parent: HTMLElement,
    key: string,
    title: string,
    control: Control,
    hint?: string,
  ) {
    control.id = `${prefix}-${key}`
    control.name = key
    control.classList.add('cad-inspector-field')
    if ('label' in control) {
      control.label = title
      if (hint) control.hint = hint
    } else control.textContent = title
    parent.append(control)
  }

  function input(
    parent: HTMLElement,
    key: string,
    title: string,
    value: string,
    readOnly = !editable,
    hint?: string,
  ) {
    const control = workbenchInput(doc)
    control.readonly = readOnly
    control.value = value
    bind(parent, key, title, control, hint)
    return control
  }

  function track<T>(
    control: Control,
    read: () => T,
    apply: (next: CadEntityData, value: T) => void,
    canCommit?: () => boolean,
  ) {
    const select =
      control.localName === 'wa-select' || control.localName === 'select'
    const multiline = control.localName === 'wa-textarea'
    const raw = () =>
      'checked' in control ? control.checked : String(control.value ?? '')
    let baseline = raw()
    let rejected: ControlValue | undefined
    function write(value: ControlValue) {
      if ('checked' in control) control.checked = value === true
      else control.value = String(value)
    }
    function commit() {
      const current = raw()
      if (current === rejected) return
      if (!control.validity.valid) {
        control.setAttribute('aria-invalid', 'true')
        notice.textContent = control.validationMessage || text.invalidValue
        rejected = current
        return
      }
      if (current === baseline) return
      if (canCommit && !canCommit()) {
        write(baseline)
        return
      }
      const success = context.update((next) => {
        if (
          next.type !== data?.type ||
          (next.type === 'dimension' &&
            data.type === 'dimension' &&
            next.dimensionType !== data.dimensionType)
        )
          throw new Error(text.entityTypeChanged)
        apply(next, read())
        return next
      })
      if (success) baseline = current
      else {
        rejected = current
        control.setAttribute('aria-invalid', 'true')
        if (select || 'checked' in control) write(baseline)
      }
    }
    bindings.set(control.name ?? '', {
      initial: baseline,
      sync(next) {
        if (
          select
            ? next !== raw()
            : baseline === raw() &&
              !control.validity.badInput &&
              next !== baseline
        )
          write(next)
        baseline = next
      },
    })
    if (!editable) return
    control.addEventListener('input', () => {
      rejected = undefined
      control.removeAttribute('aria-invalid')
      notice.textContent = ''
    })
    if (select || 'checked' in control)
      control.addEventListener('change', commit)
    else {
      control.addEventListener('blur', commit)
      control.addEventListener('keydown', (event) => {
        const key = event as KeyboardEvent
        if (
          key.key !== 'Enter' ||
          key.isComposing ||
          key.keyCode === 229 ||
          (multiline && key.shiftKey)
        )
          return
        key.preventDefault()
        commit()
      })
    }
  }

  function number(
    parent: HTMLElement,
    key: string,
    title: string,
    value: number | undefined,
    apply: (next: CadEntityData, value: number | undefined) => void,
    optional = false,
  ) {
    const control = workbenchInput(doc)
    control.type = 'number'
    control.step = 'any'
    control.required = !optional
    control.value = value === undefined ? '' : String(value)
    control.readonly = !editable
    bind(parent, key, title, control)
    track(
      control,
      () =>
        control.input.value === '' ? undefined : control.input.valueAsNumber,
      apply,
    )
  }

  function checkbox(
    parent: HTMLElement,
    key: string,
    title: string,
    value: boolean,
    apply: (next: CadEntityData, value: boolean) => void,
  ) {
    const control = doc.createElement('wa-checkbox')
    control.size = 's'
    control.checked = value
    control.disabled = !editable
    bind(parent, key, title, control)
    track(control, () => control.checked, apply)
  }

  const generalSection = group('general', text.general)
  form.append(generalSection.node)
  const general = generalSection.body
  const typeName = inspectorTypeName(data, locale)
  input(general, 'type', text.type, typeName, true)
  input(general, 'id', text.id, entity.id, true)
  if (entity.blockName)
    input(general, 'block', text.block, entity.blockName, true)
  if (data.type === 'dimension') {
    const row = doc.createElement('div')
    row.className = 'cad-inspector-dimension-style'
    const label = doc.createElement('label')
    label.textContent = text.dimensionStyle
    const style = doc.createElement('select')
    style.id = `${prefix}-dimension-style`
    style.name = 'dimension-style'
    label.htmlFor = style.id
    const field = doc.createElement('div')
    field.className = 'cad-inspector-field'
    field.append(label, style)
    row.append(field)
    let optionKey: string | undefined
    syncDimensionStyles = (options) => {
      const nextKey = JSON.stringify(options)
      if (nextKey === optionKey) return
      optionKey = nextKey
      const option = (id: string, name: string) => {
        const element = doc.createElement('option')
        element.value = id
        element.textContent = name
        return element
      }
      style.replaceChildren(
        option('', text.noDimensionStyle),
        ...options.map(({ id, name }) => option(id, name)),
      )
    }
    syncDimensionStyles(dimensionStyleOptions)
    style.value = data.dimensionStyleId ?? ''
    style.disabled = !dimensionStyleEditable
    if (dimensionStyleEditable) {
      track(
        style,
        () => String(style.value ?? ''),
        (next, value) => {
          if (next.type !== 'dimension') return
          if (value) next.dimensionStyleId = value
          else delete next.dimensionStyleId
        },
        () => canAssignDimensionStyle(canvas, canvas.getEntity(entity.id)),
      )
    } else {
      bindings.set('dimension-style', {
        initial: data.dimensionStyleId ?? '',
        sync: (value) => {
          style.value = String(value)
        },
      })
    }
    if (openDimensionStyles) {
      const edit = workbenchButton(doc, 'outlined')
      edit.id = `${prefix}-edit-dimension-style`
      edit.type = 'button'
      edit.textContent = text.editDimensionStyle
      edit.disabled = !dimensionStyleEditable
      setWorkbenchButtonAria(edit, 'aria-haspopup', 'dialog')
      edit.addEventListener('click', () => {
        if (
          !root.contains(form) ||
          canEdit?.() === false ||
          !canvas.getSelectedIds().includes(entity.id)
        )
          return
        try {
          const current = canvas.getEntity(entity.id)
          if (canAssignDimensionStyle(canvas, current))
            openDimensionStyles(entity.id)
        } catch (error) {
          report(error)
        }
      })
      row.append(edit)
    }
    general.append(row)
  }
  const layer = workbenchSelect(doc)
  for (const item of layers) {
    const option = workbenchOption(
      doc,
      item.name,
      item.locked ? text.lockedLayer(item.name) : item.name,
    )
    option.disabled = item.locked && item.name !== entity.layer
    layer.append(option)
  }
  layer.value = entity.layer
  layer.disabled = !editable
  bind(general, 'layer', text.layer, layer)
  track(
    layer,
    () => String(layer.value ?? ''),
    (next, value) => {
      next.layer = value
    },
  )
  const initialColor =
    entity.color === undefined ? undefined : serializeCadColor(entity.color)
  const color = createCadColorField(doc, {
    label: text.color,
    locale,
    value: initialColor,
    commonColors,
    allowInheritance: true,
    disabled: !editable,
    onChange(value) {
      if (
        context.update((next) => {
          if (value === undefined) delete next.color
          else next.color = value
          return next
        })
      )
        color.sync(value)
    },
  })
  general.append(color.wrapper)
  bindings.set('color', {
    initial: initialColor === undefined ? '' : String(initialColor),
    sync(value) {
      const raw = String(value)
      color.sync(!raw ? undefined : raw.startsWith('#') ? raw : Number(raw))
    },
  })
  const lineType = createInspectorLineTypeSelect(doc, locale, true)
  lineType.value = data.lineType ?? ''
  lineType.disabled = !editable
  bind(general, 'line-type', lineText.lineType, lineType)
  track(
    lineType,
    () => (!lineType.value ? undefined : parseCadLineType(lineType.value)),
    (next, value) => {
      if (value === undefined) delete next.lineType
      else next.lineType = value
    },
  )
  const lineWeight = input(
    general,
    'line-weight',
    lineText.lineWeight,
    String(data.lineWeight ?? ''),
    !editable,
    `${lineText.weightHint} ${lineText.entityWeightHint}`,
  )
  lineWeight.spellcheck = false
  track(
    lineWeight,
    () => readInspectorLineWeight(lineWeight.value ?? '', locale),
    (next, value) => {
      if (value === undefined) delete next.lineWeight
      else next.lineWeight = value
    },
  )
  checkbox(general, 'visible', text.visible, entity.visible, (next, value) => {
    next.visible = value
  })

  const geometrySection = group('geometry', text.geometry)
  form.append(geometrySection.node)
  const geometry = geometrySection.body
  function numeric(
    key: string,
    title: string,
    value: number | undefined,
    optional = false,
  ) {
    number(
      geometry,
      key,
      title,
      value,
      (next, edited) => {
        if (edited === undefined) Reflect.deleteProperty(next, key)
        else Object.assign(next, { [key]: edited })
      },
      optional,
    )
  }
  function point(key: string, title: string, value: CadPoint) {
    for (const [index, axis] of ['X', 'Y'].entries()) {
      number(
        geometry,
        `${key}-${axis.toLowerCase()}`,
        `${title} ${axis}`,
        value[index],
        (next, edited) => {
          if (edited !== undefined)
            (Reflect.get(next, key) as CadPoint)[index] = edited
        },
      )
    }
  }
  function textarea(
    key: string,
    title: string,
    value: string,
    apply: (next: CadEntityData, value: string) => void,
    hint?: string,
  ) {
    const control = doc.createElement('wa-textarea')
    control.size = 's'
    control.rows = hint ? 4 : 2
    control.value = value
    control.readonly = !editable
    bind(
      geometry,
      key,
      title,
      control,
      hint ? `${hint} ${text.multilineHint}` : text.multilineHint,
    )
    track(control, () => control.value ?? '', apply)
  }

  switch (data.type) {
    case 'line':
      point('start', text.start, data.start)
      point('end', text.end, data.end)
      break
    case 'arc':
    case 'circle':
      point('center', text.center, data.center)
      numeric('radius', text.radius, data.radius)
      if (data.type === 'arc') {
        numeric('startAngle', text.startAngle, data.startAngle)
        numeric('endAngle', text.endAngle, data.endAngle)
      }
      break
    case 'ellipse':
      point('center', text.center, data.center)
      numeric('radiusX', text.radiusX, data.radiusX)
      numeric('radiusY', text.radiusY, data.radiusY)
      numeric('rotation', text.rotation, data.rotation, true)
      break
    case 'mtext': {
      point('position', text.position, data.position)
      const anchor = createMTextAnchorEditor(
        doc,
        `${prefix}-mtext-anchor`,
        getMTextAnchor(data),
        editable,
        text.mtextAnchor,
        (value) =>
          context.update((next) => {
            if (next.type !== 'mtext') throw new Error(text.entityTypeChanged)
            return { ...next, anchor: value }
          }),
      )
      geometry.append(anchor.node)
      syncMTextAnchor = anchor.sync
      textarea('text', text.text, data.text, (next, value) => {
        if (next.type === 'mtext') next.text = value
      })
      numeric('height', text.height, data.height)
      numeric('width', text.wrapWidth, data.width, true)
      numeric('rotation', text.rotation, data.rotation, true)
      break
    }
    case 'polyline':
    case 'spline':
      textarea(
        'points',
        text.points,
        data.points.map(([x, y]) => `${x}, ${y}`).join('\n'),
        (next, value) => {
          if (next.type === 'polyline' || next.type === 'spline')
            next.points = readPoints(value, text.invalidPoint)
        },
        text.pointsHint,
      )
      checkbox(
        geometry,
        'closed',
        text.closed,
        data.closed ?? false,
        (next, value) => {
          if (next.type === 'polyline' || next.type === 'spline')
            next.closed = value
        },
      )
      break
    case 'dimension':
      point('start', text.start, data.start)
      point('end', text.end, data.end)
      if (data.dimensionType === 'angular') {
        point('center', text.center, data.center)
        numeric('radius', text.radius, data.radius)
      } else {
        point('dimensionLinePoint', text.dimensionLine, data.dimensionLinePoint)
        if (data.dimensionType === 'linear')
          numeric('rotation', text.rotation, data.rotation, true)
      }
      numeric('textRotation', text.textRotation, data.textRotation, true)
      textarea(
        'textOverride',
        text.displayText,
        data.textOverride ?? '',
        (next, value) => {
          if (next.type !== 'dimension') return
          if (value) next.textOverride = value
          else delete next.textOverride
        },
      )
      break
  }

  let notice = doc.createElement('p')
  notice.setAttribute('role', 'status')
  if (!editable) notice.textContent = text.readOnly
  form.append(notice)
  form.addEventListener('submit', (event) => event.preventDefault())

  const schema = JSON.stringify([
    locale,
    editable,
    dimensionStyleEditable,
    openDimensionStyles !== undefined,
    entity.blockName,
    typeName,
    layers.map(({ name, locked }) => [
      name,
      locked,
      locked && name === entity.layer,
    ]),
  ])
  const previousForm =
    previous?.canvas === canvas && previous.id === entity.id
      ? previous.form
      : undefined
  const reuseForm =
    previousForm?.schema === schema && root.contains(previousForm.node)
  if (reuseForm) {
    previousForm.syncDimensionStyles?.(dimensionStyleOptions)
    if (data.type === 'mtext')
      previousForm.syncMTextAnchor?.(getMTextAnchor(data))
    for (const [key, binding] of bindings)
      previousForm.bindings.get(key)?.sync(binding.initial)
    form = previousForm.node
    notice = previousForm.notice
    view.form = previousForm
    for (const [key, section] of previousSections ?? []) {
      if (view.sections.has(key)) view.sections.set(key, section)
    }
  } else
    view.form = {
      schema,
      node: form,
      notice,
      bindings,
      syncDimensionStyles,
      syncMTextAnchor,
    }

  const context: CadInspectorContext = {
    canvas,
    entity,
    editable,
    locale,
    update(transform) {
      try {
        if (!root.contains(form) || !editable || canEdit?.() === false)
          return false
        if (!canvas.getSelectedIds().includes(entity.id)) return false
        const current = canvas.getEntity(entity.id)
        if (!current || canvas.getLayer(current.layer)?.locked) return false
        const existing = current.toObject()
        const before = JSON.stringify(existing)
        const next = transform(existing)
        if (canvas.getLayer(next.layer ?? '0')?.locked)
          throw new Error(text.chooseUnlockedLayer)
        if (JSON.stringify(next) !== before)
          canvas.updateEntity(current.id, next)
        notice.textContent = ''
        return true
      } catch (error) {
        notice.textContent =
          error instanceof Error ? error.message : String(error)
        report(error)
        return false
      }
    },
  }
  const content = doc.createDocumentFragment()
  if (fields.length > 0) {
    const extensions = group('custom', text.custom)
    for (const field of fields) {
      try {
        const node = field.render(context)
        if (!node) continue
        const row = doc.createElement('div')
        row.dataset.inspectorField = field.id
        row.append(node)
        extensions.body.append(row)
      } catch (error) {
        report(error)
      }
    }
    if (extensions.body.childElementCount > 0) content.append(extensions.node)
  }

  if (reuseForm) {
    // Keep the form attached: replacing it on blur would steal focus from the next field.
    for (const child of [...root.children]) if (child !== form) child.remove()
    root.append(content)
    return
  }
  content.prepend(form)

  const active = (root.getRootNode() as Document | ShadowRoot).activeElement
  const activeId =
    active && root.contains(active) && active.id.startsWith(`${prefix}-`)
      ? active.id
      : undefined
  root.replaceChildren(content)
  if (previous?.id === entity.id && activeId) {
    const control = root.querySelector<
      Control | HTMLElementTagNameMap['wa-button']
    >(`#${activeId}`)
    if (control)
      void Promise.resolve(
        'updateComplete' in control ? control.updateComplete : undefined,
      ).then(() => {
        if (
          root.contains(control) &&
          !(root.getRootNode() as Document | ShadowRoot).activeElement?.closest(
            '.cad-workbench-chrome',
          )
        )
          control.focus({ preventScroll: true })
      })
  }
}

function readPoints(
  value: string,
  invalidPoint: (line: number) => string,
): CadPoint[] {
  return value
    .trim()
    .split(/\r?\n/)
    .map((line, index) => {
      const coordinates = line.split(',').map((part) => part.trim())
      const [x, y] = coordinates.map(Number)
      if (
        coordinates.length !== 2 ||
        coordinates.some((part) => part === '') ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      ) {
        throw new Error(invalidPoint(index + 1))
      }
      return [x, y]
    })
}
