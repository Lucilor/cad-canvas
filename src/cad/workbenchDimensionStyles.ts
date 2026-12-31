import type { CadCanvas } from './CadCanvas'
import {
  CAD_STANDARD_DIMENSION_STYLE_ID,
  resolveCadDimensionStyle,
} from './dimensionStyles'
import type { CadEntity } from './entities/CadEntity'
import { getDimensionLayout } from './geometry'
import { isEntityInteractionEnabled } from './interactionConfig'
import type {
  CadDimensionArrowBlock,
  CadDimensionData,
  CadDimensionOverride,
  CadDimensionStyleData,
  CadPoint,
} from './types'
import { cadWorkbenchDimensionStylesCss } from './workbenchDimensionStylesCss'
import type { CadWorkbenchLocale } from './workbenchLocale'
import { createCadWorkbenchTheme } from './workbenchTheme'

const messages = {
  en: {
    title: 'Dimension Styles',
    styles: 'Styles',
    active: 'Current',
    edit: 'Edit style',
    editTarget: 'Edit target',
    entityTarget: 'This dimension only',
    sharedTarget: 'Shared named style',
    entityEdit: 'Dimension overrides',
    entityHint:
      'Leave a field blank to inherit its base value. Lengths are in drawing units.',
    inherit: 'Inherit',
    base: (name: string) => `Base style: ${name}`,
    builtIn: 'Built-in defaults',
    noSharedStyle: 'This dimension has no named style to edit.',
    sharedHint:
      'Changes affect all dimensions that reference this style. Local overrides are kept.',
    sharedSaved:
      'Shared style saved. Dimensions that reference it use the updated style.',
    entityUnavailable:
      'This dimension must still be selected and editable to save its overrides.',
    clearOverrides: 'Clear Overrides',
    saveOverrides: 'Save Overrides',
    overridesSaved: 'Overrides saved for this dimension only.',
    overridesCleared:
      'All overrides cleared. This dimension now inherits its base values.',
    newStyle: 'New Style…',
    copy: 'Copy as new…',
    create: 'New style',
    duplicate: 'Copy style',
    name: 'Style name',
    settings: 'Appearance',
    dimblk: 'Arrowhead',
    auto: 'Auto',
    closed: 'Closed filled',
    open: 'Open',
    tick: 'Oblique tick',
    dimasz: 'Arrow size',
    dimtxt: 'Text height',
    dimgap: 'Text gap',
    dimexo: 'Extension line offset',
    dimexe: 'Extension line overshoot',
    dimscale: 'Overall scale',
    fieldHint:
      'Lengths are in drawing units. Leave a length blank for Auto, or leave scale blank for 1.',
    preview: 'Preview',
    previewNote: 'Sample drawing · not to scale',
    activeNote:
      'The current style is used for new dimensions drawn in the workbench.',
    applyNote:
      'Applying a saved style skips locked layers and keeps local dimension overrides.',
    standardNote: 'Standard can be edited but cannot be renamed or deleted.',
    setActive: 'Set Current',
    apply: 'Apply to Selection',
    remove: 'Delete Style',
    save: 'Save Changes',
    saveNew: 'Create Style',
    cancel: 'Cancel',
    close: 'Close',
    copySuffix: 'Copy',
    saved: 'Style saved.',
    created: 'Style created.',
    set: 'Current style updated.',
    removed: 'Style deleted.',
    missingName: 'Enter a style name.',
    duplicateName: 'A style with that name already exists.',
    missingStyle: 'This style is no longer available.',
    currentProtected:
      'The current style cannot be deleted. Set a different style as current first.',
    usedProtected: 'This style cannot be deleted while it is in use.',
    noSelection: 'Select an editable dimension to apply this style.',
    unchanged: 'No selected dimensions needed a style change.',
    applied: (count: number) => `Dimensions updated: ${count}.`,
  },
  'zh-CN': {
    title: '标注样式',
    styles: '样式',
    active: '当前',
    edit: '编辑样式',
    editTarget: '编辑范围',
    entityTarget: '仅此标注',
    sharedTarget: '共享命名样式',
    entityEdit: '标注的局部覆盖',
    entityHint: '留空时继承基础值。长度采用图纸单位。',
    inherit: '继承',
    base: (name: string) => `基础样式：${name}`,
    builtIn: '内置默认值',
    noSharedStyle: '此标注未关联可编辑的命名样式。',
    sharedHint: '更改会影响所有引用此样式的标注，并保留其局部覆盖。',
    sharedSaved: '已保存共享样式。引用它的标注将使用更新后的样式。',
    entityUnavailable: '标注须仍处于选中且可编辑的状态，才能保存局部覆盖。',
    clearOverrides: '清空局部覆盖',
    saveOverrides: '保存局部覆盖',
    overridesSaved: '仅保存此标注的局部覆盖。',
    overridesCleared: '已清空局部覆盖。此标注现在继承基础值。',
    newStyle: '新建样式…',
    copy: '复制为新样式…',
    create: '新建样式',
    duplicate: '复制样式',
    name: '样式名称',
    settings: '外观',
    dimblk: '箭头类型',
    auto: '自动',
    closed: '闭合实心',
    open: '开放',
    tick: '斜线标记',
    dimasz: '箭头大小',
    dimtxt: '文字高度',
    dimgap: '文字间距',
    dimexo: '尺寸界线起点偏移',
    dimexe: '尺寸界线超出长度',
    dimscale: '全局比例',
    fieldHint: '长度采用图纸单位，留空时自动计算。全局比例留空时为 1。',
    preview: '预览',
    previewNote: '示例标注 · 不按比例',
    activeNote: '工作台新绘制的标注使用当前样式。',
    applyNote: '应用已保存的样式时会跳过锁定图层，并保留标注的局部覆盖。',
    standardNote: '可以编辑 Standard 的外观，但不能重命名或删除。',
    setActive: '设为当前',
    apply: '应用到所选标注',
    remove: '删除样式',
    save: '保存更改',
    saveNew: '创建样式',
    cancel: '取消',
    close: '关闭',
    copySuffix: '副本',
    saved: '已保存样式。',
    created: '已创建样式。',
    set: '已更新当前样式。',
    removed: '已删除样式。',
    missingName: '请输入样式名称。',
    duplicateName: '已有同名样式。',
    missingStyle: '此样式已不存在。',
    currentProtected: '无法删除当前样式，请先将其他样式设为当前。',
    usedProtected: '样式使用中，无法删除。',
    noSelection: '请先选择可编辑的标注。',
    unchanged: '所选标注无需更改样式。',
    applied: (count: number) => `已更新 ${count} 个标注。`,
  },
} as const

type StyleValues = Omit<CadDimensionStyleData, 'id'>
const numericFields = [
  'dimasz',
  'dimtxt',
  'dimgap',
  'dimexo',
  'dimexe',
  'dimscale',
] as const
const variableFields = ['dimblk', ...numericFields] as const
type Variable = (typeof variableFields)[number]
type AppearanceNumbers = Pick<
  CadDimensionOverride,
  (typeof numericFields)[number]
>

/** @internal Sends explicit undefined values to clear existing named style fields. */
export function readCadWorkbenchStyleDraft(fields: StyleValues): StyleValues {
  return {
    name: fields.name.trim(),
    dimblk: fields.dimblk,
    dimasz: fields.dimasz,
    dimtxt: fields.dimtxt,
    dimgap: fields.dimgap,
    dimexo: fields.dimexo,
    dimexe: fields.dimexe,
    dimscale: fields.dimscale,
  }
}

/** @internal Matches the canvas restrictions on reassigning a dimension style. */
export function canAssignDimensionStyle(
  canvas: Pick<CadCanvas, 'getLayer' | 'getBlockInstance'>,
  entity: CadEntity | undefined,
): boolean {
  if (
    entity?.type !== 'dimension' ||
    (canvas.getLayer(entity.layer) ?? canvas.getLayer('0'))?.locked ||
    !isEntityInteractionEnabled(entity.interaction)
  )
    return false
  if (entity.blockInstanceId === undefined) return true
  const block = canvas.getBlockInstance(entity.blockInstanceId)
  return !canvas.getLayer(block?.layer ?? '0')?.locked
}

/** @internal Filters the workbench selection before delegating to the canvas. */
export function getSelectedEditableDimensions(
  canvas: Pick<
    CadCanvas,
    'getSelectedIds' | 'getEntity' | 'getLayer' | 'getBlockInstance'
  >,
): string[] {
  return canvas
    .getSelectedIds()
    .filter((id) => canAssignDimensionStyle(canvas, canvas.getEntity(id)))
}

type DimensionEntityAccess = Pick<
  CadCanvas,
  'getSelectedIds' | 'getEntity' | 'getLayer' | 'getBlockInstance'
>

function getEditableDimension(
  canvas: DimensionEntityAccess,
  id: string,
): CadDimensionData | undefined {
  if (!canvas.getSelectedIds().includes(id)) return undefined
  const entity = canvas.getEntity(id)
  if (!canAssignDimensionStyle(canvas, entity)) return undefined
  const data = entity?.toObject()
  return data?.type === 'dimension' ? data : undefined
}

/** @internal Recheck the entity and update only its local dimension variables. */
export function saveCadWorkbenchDimensionOverride(
  canvas: DimensionEntityAccess & Pick<CadCanvas, 'updateEntity'>,
  id: string,
  override: CadDimensionOverride,
): boolean {
  const data = getEditableDimension(canvas, id)
  if (!data) return false
  const hasOverride = variableFields.some((key) => override[key] !== undefined)
  if (
    hasOverride
      ? variableFields.every((key) => override[key] === data.dimOverride?.[key])
      : data.dimOverride === undefined
  )
    return true
  if (hasOverride) data.dimOverride = override
  else delete data.dimOverride
  canvas.updateEntity(id, data)
  return true
}

let nextDialogId = 0
const svgNamespace = 'http://www.w3.org/2000/svg'

function renderPreview(
  svg: SVGSVGElement,
  style?: CadDimensionStyleData,
  override?: CadDimensionOverride,
): void {
  const doc = svg.ownerDocument
  const start: CadPoint = [0, 0]
  const end: CadPoint = [80, 0]
  const resolved = resolveCadDimensionStyle(
    {
      type: 'dimension',
      dimensionType: 'linear',
      id: 'style-preview',
      axis: 'horizontal',
      start,
      end,
      dimensionLinePoint: [0, 16],
      dimOverride: override,
    },
    style,
  )
  const { dimensionLine, extensionLines, arrows, text } =
    getDimensionLayout(resolved)
  const [left, right] = dimensionLine
  const points = [
    start,
    end,
    ...dimensionLine,
    ...extensionLines.flat(),
    ...arrows.flatMap(({ points }) => points),
    ...text.corners,
  ]
  const xs = points.map(([x]) => x)
  const ys = points.map(([, y]) => -y)
  const minX = Math.min(...xs) - 7
  const minY = Math.min(...ys) - 7
  const width = Math.max(...xs) - minX + 7
  const height = Math.max(...ys) - minY + 7
  if (![minX, minY, width, height].every(Number.isFinite)) return
  svg.setAttribute('viewBox', `${minX} ${minY} ${width} ${height}`)
  function polyline(points: CadPoint[], closed = false) {
    const element = doc.createElementNS(
      svgNamespace,
      closed ? 'polygon' : 'polyline',
    )
    element.setAttribute(
      'points',
      points.map(([x, y]) => `${x},${-y}`).join(' '),
    )
    element.setAttribute('fill', closed ? 'currentColor' : 'none')
    element.setAttribute('stroke', 'currentColor')
    element.setAttribute('stroke-width', '0.45')
    return element
  }
  const object = polyline([start, end])
  object.setAttribute('class', 'cad-dimension-styles-object')
  const label = doc.createElementNS(svgNamespace, 'text')
  label.setAttribute('x', String(text.position[0]))
  label.setAttribute('y', String(-text.position[1]))
  label.setAttribute('fill', 'currentColor')
  label.setAttribute('font-size', String(text.height))
  label.setAttribute('text-anchor', 'middle')
  label.setAttribute('dominant-baseline', 'central')
  label.textContent = text.value
  svg.replaceChildren(
    object,
    polyline([left, right]),
    ...extensionLines.map((points) => polyline(points)),
    ...arrows.map(({ points, closed }) => polyline(points, closed)),
    label,
  )
}

/** @internal One manager is shared by the workbench menu and inspector. */
export function mountCadDimensionStyles(
  root: HTMLElement,
  canvas: CadCanvas,
): {
  open(locale: CadWorkbenchLocale, entityId?: string): void
  close(): void
} {
  let disposeDialog: (() => void) | undefined

  function open(locale: CadWorkbenchLocale, entityId?: string): void {
    if (disposeDialog || !root.isConnected) return
    const dimension =
      entityId === undefined
        ? undefined
        : getEditableDimension(canvas, entityId)
    if (entityId !== undefined && dimension === undefined) return
    const entityEditor = entityId !== undefined
    const t = messages[locale]
    const doc = root.ownerDocument
    // Keep the dialog out of the chrome capture listeners so Escape is native.
    const scope = root.closest('.cad-workbench-shell') ?? doc.body
    const dialog = doc.createElement('dialog')
    dialog.className = 'cad-dimension-styles'
    dialog.lang = locale
    const title = doc.createElement('h1')
    const id = `cad-dimension-styles-${++nextDialogId}`
    title.id = `${id}-title`
    title.textContent = t.title
    dialog.setAttribute('aria-labelledby', title.id)
    const stylesheet = doc.createElement('style')
    stylesheet.textContent = cadWorkbenchDimensionStylesCss
    const theme = createCadWorkbenchTheme(dialog.style)
    const syncTheme = () => theme.setTheme(canvas.workbench?.getTheme())
    const themeObserver = new MutationObserver(syncTheme)

    const button = (label: string, type: 'button' | 'submit' = 'button') => {
      const element = doc.createElement('button')
      element.type = type
      element.textContent = label
      return element
    }
    const note = (text: string) => {
      const element = doc.createElement('p')
      element.className = 'cad-dimension-styles-note'
      element.textContent = text
      return element
    }
    function field<T extends HTMLInputElement | HTMLSelectElement>(
      label: string,
      input: T,
    ) {
      const element = doc.createElement('label')
      element.append(label, input)
      return element
    }
    const header = doc.createElement('header')
    const closeForm = doc.createElement('form')
    closeForm.method = 'dialog'
    closeForm.append(button(t.close, 'submit'))
    header.append(title, closeForm)

    const manager = doc.createElement('div')
    manager.className = 'cad-dimension-styles-manager'
    if (entityEditor)
      manager.classList.add('cad-dimension-styles-manager--entity')
    const sidebar = doc.createElement('div')
    sidebar.className = 'cad-dimension-styles-sidebar'
    const list = doc.createElement('select')
    list.autofocus = !entityEditor
    list.size = 5
    const currentNote = note(t.activeNote)
    const standardNote = note(t.standardNote)
    const sidebarActions = doc.createElement('div')
    sidebarActions.className = 'cad-dimension-styles-actions'
    const create = button(t.newStyle)
    const copy = button(t.copy)
    const setActive = button(t.setActive)
    const remove = button(t.remove)
    remove.className = 'cad-dimension-styles-danger'
    sidebarActions.append(create, copy, setActive, remove)
    sidebar.append(
      field(t.styles, list),
      sidebarActions,
      currentNote,
      standardNote,
    )

    const form = doc.createElement('form')
    form.className = 'cad-dimension-styles-editor'
    const heading = doc.createElement('h2')
    const name = doc.createElement('input')
    name.name = 'name'
    name.required = true
    const group = doc.createElement('fieldset')
    const legend = doc.createElement('legend')
    legend.textContent = t.settings
    const inputs = doc.createElement('div')
    inputs.className = 'cad-dimension-styles-inputs'
    const arrow = doc.createElement('select')
    arrow.name = 'dimblk'
    const automatic = 'auto'
    const arrowOptions = [
      [automatic, t.auto],
      ['', t.closed],
      ['OPEN', t.open],
      ['OBLIQUE', t.tick],
    ] as const
    for (const [value, label] of arrowOptions) {
      const option = doc.createElement('option')
      option.textContent = label
      option.value = value
      arrow.append(option)
    }
    const hint = note(t.fieldHint)
    hint.id = `${id}-units`
    const inheritedValues = new Map<Variable, HTMLSpanElement>()
    function variableField(
      key: Variable,
      input: HTMLInputElement | HTMLSelectElement,
    ) {
      const label = field(`${t[key]} (${key.toUpperCase()})`, input)
      input.setAttribute('aria-describedby', hint.id)
      if (!entityEditor) return label
      const inherited = doc.createElement('span')
      inherited.className = 'cad-dimension-styles-inherited'
      inherited.id = `${id}-inherited-${key}`
      inheritedValues.set(key, inherited)
      const wrapper = doc.createElement('div')
      wrapper.append(label, inherited)
      return wrapper
    }
    inputs.append(variableField('dimblk', arrow))
    const values = new Map<keyof AppearanceNumbers, HTMLInputElement>()
    for (const key of numericFields) {
      const input = doc.createElement('input')
      input.name = key
      input.type = 'number'
      input.step = 'any'
      input.placeholder = key === 'dimscale' ? '1' : t.auto
      if (key !== 'dimgap') input.min = '0'
      values.set(key, input)
      inputs.append(variableField(key, input))
    }
    group.append(legend, inputs, hint)

    const figure = doc.createElement('figure')
    const caption = doc.createElement('figcaption')
    caption.textContent = `${t.preview} · ${t.previewNote}`
    const svg = doc.createElementNS(svgNamespace, 'svg')
    svg.setAttribute('aria-hidden', 'true')
    figure.append(caption, svg)
    const formActions = doc.createElement('div')
    formActions.className = 'cad-dimension-styles-actions'
    const save = button(t.save, 'submit')
    save.className = 'cad-dimension-styles-primary'
    const cancel = button(t.cancel)
    const clear = button(t.clearOverrides)
    formActions.append(save, entityEditor ? clear : cancel)
    const nameField = field(t.name, name)
    const editTarget = doc.createElement('select')
    editTarget.name = 'edit-target'
    editTarget.autofocus = entityEditor
    const entityOption = doc.createElement('option')
    entityOption.value = 'entity'
    entityOption.textContent = t.entityTarget
    const sharedOption = doc.createElement('option')
    sharedOption.value = 'shared'
    sharedOption.textContent = t.sharedTarget
    editTarget.append(entityOption, sharedOption)
    const targetNote = note('')
    targetNote.id = `${id}-target-note`
    editTarget.setAttribute('aria-describedby', targetNote.id)
    form.append(heading, nameField, group, figure, formActions)
    if (entityEditor) {
      const target = doc.createElement('div')
      target.className = 'cad-dimension-styles-target'
      target.append(field(t.editTarget, editTarget), targetNote)
      manager.append(target, form)
    } else manager.append(sidebar, form)

    const footer = doc.createElement('footer')
    const apply = button(t.apply)
    const applyNote = note(t.applyNote)
    const selectionNote = note(t.noSelection)
    const status = doc.createElement('p')
    status.className = 'cad-dimension-styles-status'
    status.setAttribute('role', 'status')
    const error = doc.createElement('p')
    error.className = 'cad-dimension-styles-error'
    error.setAttribute('role', 'alert')
    if (!entityEditor) footer.append(apply, applyNote, selectionNote)
    footer.append(status, error)
    dialog.append(stylesheet, header, manager, footer)

    let selected = canvas.getActiveDimensionStyleId()
    let base: CadDimensionStyleData | undefined
    let mode: 'edit' | 'create' | 'copy' = 'edit'
    let dirty = false
    type FormDraft = { name: string; arrow: string; lengths: string[] }
    let entityTarget = 'entity'
    let localDraft: FormDraft | undefined
    let sharedDraft: FormDraft | undefined
    let sharedDraftId: string | undefined
    const unsubscribe: (() => void)[] = []

    function notify(text = '', failure = false) {
      status.textContent = failure ? '' : text
      error.textContent = failure ? text : ''
    }
    function attempt(action: () => void) {
      notify()
      try {
        action()
      } catch (cause) {
        notify(cause instanceof Error ? cause.message : String(cause), true)
      }
    }
    function readVariables(): CadDimensionOverride | undefined {
      const variables: CadDimensionOverride = {}
      for (const [key, input] of values) {
        const value = input.valueAsNumber
        if (
          !input.validity.valid ||
          (input.value !== '' && !Number.isFinite(value))
        )
          return undefined
        if (Number.isFinite(value)) variables[key] = value
      }
      if (arrow.value !== automatic)
        variables.dimblk = arrow.value as CadDimensionArrowBlock
      return variables
    }
    function readDraft(): CadDimensionStyleData | undefined {
      const variables = readVariables()
      if (!base || !variables) return undefined
      return {
        id: base.id,
        ...readCadWorkbenchStyleDraft({ ...variables, name: name.value }),
      }
    }
    function writeVariables(variables?: CadDimensionOverride) {
      arrow.value = variables?.dimblk ?? automatic
      for (const [key, input] of values) {
        input.value = variables?.[key]?.toString() ?? ''
        input.setCustomValidity('')
      }
    }
    function refreshForm(style: CadDimensionStyleData, proposedName?: string) {
      base = style
      dirty = false
      const standard =
        style.id === CAD_STANDARD_DIMENSION_STYLE_ID && mode === 'edit'
      name.value = proposedName ?? style.name
      name.readOnly = standard
      name.setCustomValidity('')
      heading.textContent =
        mode === 'edit' ? t.edit : mode === 'copy' ? t.duplicate : t.create
      cancel.hidden = mode === 'edit'
      writeVariables(style)
      save.textContent = mode === 'edit' ? t.save : t.saveNew
      renderPreview(svg, style)
    }
    function snapshotDraft(): FormDraft {
      return {
        name: name.value,
        arrow: arrow.value,
        lengths: Array.from(values.values(), (input) => input.value),
      }
    }
    function restoreDraft(draft: FormDraft) {
      name.value = draft.name
      arrow.value = draft.arrow
      for (const [index, input] of [...values.values()].entries())
        input.value = draft.lengths[index]
    }
    function refreshPreview() {
      try {
        if (entityEditor && entityTarget === 'entity') {
          const draft = readVariables()
          if (draft) renderPreview(svg, base, draft)
        } else {
          const draft = readDraft()
          if (draft) renderPreview(svg, draft)
        }
      } catch (cause) {
        // Keep the last valid preview while the user types a length or scale.
        if (!(cause instanceof RangeError)) throw cause
      }
    }
    function refreshEntityEditor() {
      if (entityId === undefined) return
      const current = canvas.getEntity(entityId)?.toObject()
      const data = current?.type === 'dimension' ? current : undefined
      const editable = getEditableDimension(canvas, entityId) !== undefined
      const style =
        data?.dimensionStyleId === undefined
          ? undefined
          : canvas.getDimensionStyle(data.dimensionStyleId)
      if (sharedDraftId !== style?.id) sharedDraft = undefined
      sharedDraftId = style?.id
      sharedOption.disabled = style === undefined
      if (!style) entityTarget = 'entity'
      editTarget.value = entityTarget
      const editingLocal = entityTarget === 'entity'
      base = style
      targetNote.textContent = editingLocal
        ? `${t.base(style?.name ?? t.builtIn)}${style ? '' : ` · ${t.noSharedStyle}`}`
        : t.sharedHint
      heading.textContent = editingLocal ? t.entityEdit : t.edit
      nameField.hidden = editingLocal
      name.disabled = editingLocal || !editable
      name.value = style?.name ?? ''
      name.readOnly = style?.id === CAD_STANDARD_DIMENSION_STYLE_ID
      name.setCustomValidity('')
      hint.textContent = editingLocal ? t.entityHint : t.fieldHint
      arrow.options[0].textContent = editingLocal ? t.inherit : t.auto
      for (const [key, inherited] of inheritedValues) {
        const control = key === 'dimblk' ? arrow : values.get(key)!
        inherited.hidden = !editingLocal
        if (editingLocal) {
          const value =
            key === 'dimblk'
              ? arrowOptions.find(
                  ([code]) => code === (style?.dimblk ?? ''),
                )?.[1]
              : (style?.[key] ?? (key === 'dimscale' ? '1' : t.auto))
          inherited.textContent = `${t.inherit}: ${value}`
          control.setAttribute('aria-describedby', `${hint.id} ${inherited.id}`)
          if (key !== 'dimblk') values.get(key)!.placeholder = t.inherit
        } else {
          control.setAttribute('aria-describedby', hint.id)
          if (key !== 'dimblk')
            values.get(key)!.placeholder = key === 'dimscale' ? '1' : t.auto
        }
      }
      group.disabled = !editable
      writeVariables(editingLocal ? data?.dimOverride : style)
      const draft = editingLocal ? localDraft : sharedDraft
      if (draft) restoreDraft(draft)
      clear.hidden = !editingLocal
      save.textContent = editingLocal ? t.saveOverrides : t.save
      updateEntityButtons(editable)
      if (!editable) notify(t.entityUnavailable, true)
      refreshPreview()
    }
    function updateEntityButtons(
      editable = entityId !== undefined &&
        getEditableDimension(canvas, entityId) !== undefined,
    ) {
      save.disabled =
        !editable || (entityTarget === 'entity' ? !localDraft : !sharedDraft)
      clear.disabled =
        !editable ||
        (arrow.value === automatic &&
          [...values.values()].every(
            (input) => input.value === '' && !input.validity.badInput,
          ))
    }
    function refreshAvailability() {
      const active = canvas.getActiveDimensionStyleId()
      const standard = selected === CAD_STANDARD_DIMENSION_STYLE_ID
      const eligible = getSelectedEditableDimensions(canvas).length > 0
      const editing = mode === 'edit'
      list.disabled = !editing
      create.disabled = !editing
      copy.disabled = !editing
      setActive.disabled = !editing || selected === active
      remove.disabled = !editing || standard
      standardNote.hidden = !standard || !editing
      apply.disabled = !editing || !eligible
      selectionNote.hidden = eligible
      save.disabled = editing && !dirty
    }
    function refreshStyles(resetForm = false) {
      const active = canvas.getActiveDimensionStyleId()
      const styles = canvas.getDimensionStyles()
      const style =
        styles.find(({ id }) => id === selected) ??
        styles.find(({ id }) => id === active) ??
        styles[0]
      list.replaceChildren(
        ...styles.map(({ id, name }) => {
          const option = doc.createElement('option')
          option.value = id
          option.textContent = id === active ? `${name} · ${t.active}` : name
          return option
        }),
      )
      selected = style.id
      list.value = selected
      if (resetForm || (mode === 'edit' && base?.id !== selected)) {
        mode = 'edit'
        refreshForm(style)
      }
      refreshAvailability()
    }

    list.addEventListener('change', () =>
      attempt(() => {
        selected = list.value
        refreshStyles(true)
      }),
    )
    editTarget.addEventListener('change', () =>
      attempt(() => {
        entityTarget = editTarget.value
        refreshEntityEditor()
      }),
    )
    clear.addEventListener('click', () => {
      writeVariables()
      localDraft = snapshotDraft()
      updateEntityButtons()
      save.focus()
      notify()
      refreshPreview()
    })
    form.addEventListener('input', () => {
      name.setCustomValidity('')
      for (const input of values.values()) input.setCustomValidity('')
      if (entityEditor) {
        if (entityTarget === 'entity') localDraft = snapshotDraft()
        else sharedDraft = snapshotDraft()
        updateEntityButtons()
      } else {
        dirty = true
        save.disabled = false
      }
      notify()
      refreshPreview()
    })
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      attempt(() => {
        for (const key of ['dimasz', 'dimtxt', 'dimscale'] as const) {
          const input = values.get(key)!
          if (input.valueAsNumber === 0) {
            input.setCustomValidity(
              locale === 'zh-CN'
                ? '请输入大于 0 的数值，或留空。'
                : 'Enter a number greater than 0, or leave this blank.',
            )
            input.reportValidity()
            return
          }
        }
        if (entityId !== undefined) {
          const current = getEditableDimension(canvas, entityId)
          if (!current) return notify(t.entityUnavailable, true)
          if (entityTarget === 'entity') {
            if (!localDraft) return
            const draft = readVariables()
            if (!draft) return
            if (
              !canvas.runOperation('inspector.update', () =>
                saveCadWorkbenchDimensionOverride(canvas, entityId, draft),
              )
            )
              return notify(t.entityUnavailable, true)
            localDraft = undefined
            editTarget.focus()
            refreshEntityEditor()
            notify(
              variableFields.some((key) => draft[key] !== undefined)
                ? t.overridesSaved
                : t.overridesCleared,
            )
            return
          }
          if (!base || current.dimensionStyleId !== base.id)
            return notify(t.missingStyle, true)
          if (!sharedDraft) return
        }
        const nameValue = name.value.trim()
        if (!nameValue) {
          name.setCustomValidity(t.missingName)
          name.reportValidity()
          return
        }
        if (
          canvas
            .getDimensionStyles()
            .some(
              (style) =>
                (mode !== 'edit' || style.id !== base?.id) &&
                style.name.toLowerCase() === nameValue.toLowerCase(),
            )
        ) {
          name.setCustomValidity(t.duplicateName)
          name.reportValidity()
          return
        }
        const draft = readDraft()
        if (!draft) return
        const { id, ...fields } = draft
        const isNew = mode !== 'edit'
        const saved = isNew
          ? canvas.addDimensionStyle(fields)
          : canvas.updateDimensionStyle(id, fields)
        if (entityEditor) {
          sharedDraft = undefined
          editTarget.focus()
          refreshEntityEditor()
          notify(t.sharedSaved)
          return
        }
        selected = saved.id
        refreshStyles(true)
        // Saving may disable the submit button currently holding focus.
        list.focus()
        notify(isNew ? t.created : t.saved)
      })
    })
    function beginNew(
      modeToStart: 'create' | 'copy',
      source: CadDimensionStyleData,
      prefix: string,
    ) {
      let proposed = prefix
      let suffix = 2
      const taken = new Set(
        canvas.getDimensionStyles().map(({ name }) => name.toLowerCase()),
      )
      while (taken.has(proposed.toLowerCase()))
        proposed = `${prefix} ${suffix++}`
      mode = modeToStart
      refreshForm(source, proposed)
      refreshAvailability()
      name.focus()
      name.select()
    }
    create.addEventListener('click', () =>
      attempt(() =>
        beginNew('create', { id: selected, name: t.create }, t.create),
      ),
    )
    copy.addEventListener('click', () =>
      attempt(() => {
        const source = canvas.getDimensionStyle(selected)
        if (!source) return notify(t.missingStyle, true)
        beginNew(
          'copy',
          dirty ? (readDraft() ?? source) : source,
          `${source.name} ${t.copySuffix}`,
        )
      }),
    )
    cancel.addEventListener('click', () =>
      attempt(() => {
        const trigger = mode === 'copy' ? copy : create
        refreshStyles(true)
        trigger.focus()
      }),
    )
    setActive.addEventListener('click', () =>
      attempt(() => {
        canvas.setActiveDimensionStyle(selected)
        list.focus()
        notify(t.set)
      }),
    )
    apply.addEventListener('click', () =>
      attempt(() => {
        const eligible = getSelectedEditableDimensions(canvas)
        if (!eligible.length) return notify(t.noSelection, true)
        const changed = canvas.applyDimensionStyle(eligible, selected)
        notify(changed.length ? t.applied(changed.length) : t.unchanged)
      }),
    )
    remove.addEventListener('click', () =>
      attempt(() => {
        try {
          if (!canvas.removeDimensionStyle(selected))
            return notify(t.missingStyle, true)
        } catch (cause) {
          if (selected === canvas.getActiveDimensionStyleId())
            return notify(t.currentProtected, true)
          if (
            cause instanceof RangeError &&
            cause.message ===
              'Cannot remove a dimension style while it is in use'
          )
            return notify(t.usedProtected, true)
          throw cause
        }
        list.focus()
        notify(t.removed)
      }),
    )

    // The dialog is outside the workbench chrome. Prevent document-level CAD
    // shortcuts but leave all native form, select, Tab and Escape defaults intact.
    dialog.addEventListener('keydown', (event) => event.stopPropagation())
    dialog.addEventListener('keyup', (event) => event.stopPropagation())
    function dispose() {
      if (disposeDialog !== dispose) return
      disposeDialog = undefined
      themeObserver.disconnect()
      for (const stop of unsubscribe) stop()
      if (dialog.open) dialog.close()
      dialog.remove()
    }
    dialog.addEventListener('close', dispose)
    disposeDialog = dispose
    try {
      syncTheme()
      themeObserver.observe(root, {
        attributes: true,
        attributeFilter: ['style'],
      })
      if (entityEditor) {
        unsubscribe.push(
          ...(
            [
              'dimensionStyleChange',
              'selectionChange',
              'entitiesChange',
              'layersChange',
              'blocksChange',
            ] as const
          ).map((event) => canvas.on(event, refreshEntityEditor)),
          canvas.on('documentChange', ({ reason }) => {
            if (reason !== 'properties') dispose()
          }),
        )
        refreshEntityEditor()
      } else {
        unsubscribe.push(
          canvas.on('dimensionStyleChange', ({ action, styleId }) =>
            refreshStyles(
              action === 'import' ||
                action === 'undo' ||
                action === 'redo' ||
                (mode === 'edit' &&
                  !dirty &&
                  action === 'update' &&
                  styleId === selected),
            ),
          ),
          ...(
            ['selectionChange', 'entitiesChange', 'layersChange'] as const
          ).map((event) => canvas.on(event, refreshAvailability)),
        )
        refreshStyles(true)
      }
      scope.append(dialog)
      dialog.showModal()
    } catch (cause) {
      dispose()
      throw cause
    }
  }

  return { open, close: () => disposeDialog?.() }
}
