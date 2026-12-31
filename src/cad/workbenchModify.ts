import type { CadCanvas } from './CadCanvas'
import type { CadEntityData, CadPoint } from './types'
import type { CadCreateDrafting } from './workbenchCreate'
import { renderCadCreatePreview } from './workbenchCreatePreview'
import type { CadWorkbenchLocale } from './workbenchLocale'
import { cutCadEntity } from './workbenchModifyCut'
import {
  transformCadEntity,
  type CadModifyTransform,
} from './workbenchModifyTransform'

export const cadModifyTools = [
  ['move', '移动', 'Move'],
  ['copy', '复制', 'Copy'],
  ['rotate', '旋转', 'Rotate'],
  ['mirror', '镜像', 'Mirror'],
  ['trim', '修剪', 'Trim'],
  ['extend', '延伸', 'Extend'],
] as const
export type CadModifyTool = (typeof cadModifyTools)[number][0]
type Phase = 'select' | 'base' | 'point' | 'erase' | 'cut'

export function mountCadWorkbenchModify(
  {
    host,
    chrome,
    drafting,
  }: { host: HTMLElement; chrome: HTMLElement; drafting: CadCreateDrafting },
  canvas: CadCanvas,
  locale: CadWorkbenchLocale,
  report: (error: unknown) => void,
  onChange: (tool?: CadModifyTool) => void,
) {
  const doc = host.ownerDocument
  const controller = new AbortController()
  const { signal } = controller
  const panel = doc.createElement('div')
  panel.className = 'cad-create-panel'
  const prompt = doc.createElement('div')
  prompt.setAttribute('role', 'status')
  const form = doc.createElement('form')
  form.noValidate = true
  function field(name: string) {
    const label = doc.createElement('label')
    const text = doc.createElement('span')
    const input = doc.createElement('input')
    input.name = name
    input.type = 'number'
    input.step = 'any'
    input.autocomplete = 'off'
    label.append(text, input)
    return { label, text, input }
  }
  const x = field('x')
  const y = field('y')
  const angle = field('angle')
  const distance = field('distance')
  const direction = field('direction')
  const fields = [x, y, angle, distance, direction]
  function row(...items: typeof fields) {
    const group = doc.createElement('div')
    group.className = 'cad-command-fields'
    group.append(...items.map(({ label }) => label))
    return group
  }
  const coordinates = row(x, y)
  const displacement = row(distance, direction)
  const hint = doc.createElement('div')
  hint.className = 'cad-command-hint'
  const apply = doc.createElement('button')
  apply.type = 'submit'
  form.append(coordinates, hint, displacement, angle.label, apply)
  const actions = doc.createElement('div')
  actions.className = 'cad-create-actions'
  const button = () =>
    Object.assign(doc.createElement('button'), { type: 'button' })
  const accept = button(),
    erase = button(),
    cancel = button()
  actions.append(accept, erase, cancel)
  panel.append(prompt, form, actions)
  const ns = 'http://www.w3.org/2000/svg'
  const overlay = doc.createElementNS(ns, 'svg')
  overlay.classList.add('cad-create-preview')
  overlay.setAttribute('aria-hidden', 'true')
  chrome.prepend(overlay, panel)

  let tool: CadModifyTool | undefined
  let phase: Phase = 'select'
  let ids: string[] = []
  let base: CadPoint | undefined
  let mirrored: CadEntityData[] = []
  let pointer: { x: number; y: number; shift: boolean } | undefined
  let pointerInside = false
  let returnFocus: (() => void) | undefined
  let invalid = false
  let entryError: [string, string] | undefined
  const t = (zh: string, en: string) => (locale === 'zh-CN' ? zh : en)
  const cutting = () => tool === 'trim' || tool === 'extend'
  const editable = (data: CadEntityData) =>
    !canvas.getLayer(data.layer ?? '0')?.locked
  const sources = () =>
    ids.flatMap((id) => {
      const data = canvas.getEntity(id)?.toObject()
      return data && editable(data) ? [data] : []
    })
  const isDisplacement = () =>
    phase === 'point' && (tool === 'move' || tool === 'copy')
  const hasValue = (input: HTMLInputElement) =>
    input.value !== '' || input.validity.badInput
  const hasCoordinates = () => hasValue(x.input) || hasValue(y.input)
  const hasDisplacement = () =>
    hasValue(distance.input) || hasValue(direction.input)
  function clearFields() {
    for (const { input } of fields) input.value = ''
    entryError = undefined
  }
  function focusStep() {
    const next = !form.hidden
      ? angle.label.hidden
        ? x.input
        : angle.input
      : phase === 'erase'
        ? accept
        : host
    next.focus({ preventScroll: true })
  }
  function refresh() {
    panel.hidden = !tool
    overlay.toggleAttribute('hidden', !tool)
    drafting.setCommandSelection(!!tool && phase === 'select')
    host.toggleAttribute(
      'data-cad-modifying',
      !!tool && phase !== 'select' && phase !== 'erase',
    )
    if (!tool) return
    const [, zh, en] = cadModifyTools.find(([id]) => id === tool)!
    const messages = {
      select: cutting()
        ? t(
            '选择边界后按 Enter；不选则使用所有可见边界',
            'Select boundaries and press Enter; no selection uses all visible boundaries',
          )
        : t('选择对象后按 Enter 确认', 'Select objects and press Enter'),
      base:
        tool === 'mirror'
          ? t('指定镜像轴第一点', 'Specify the first mirror-axis point')
          : t('指定基点', 'Specify the base point'),
      point:
        tool === 'mirror'
          ? t('指定镜像轴第二点', 'Specify the second mirror-axis point')
          : tool === 'rotate'
            ? t(
                '指定方向或输入旋转角度',
                'Pick a direction or enter a rotation angle',
              )
            : tool === 'copy'
              ? t(
                  '指定目标点，可连续复制；按 Enter 结束',
                  'Pick destinations to make copies; Enter finishes',
                )
              : t('指定目标点', 'Specify the destination point'),
      erase: t('是否删除源对象？', 'Erase source objects?'),
      cut: t(
        '点选要处理的一侧，按 Enter 结束',
        'Pick the portion to modify; Enter finishes',
      ),
    }
    const error = entryError
      ? t(...entryError)
      : invalid
        ? t(
            '当前选择无法执行，请重试。',
            'Unable to apply to this selection; try again.',
          )
        : ''
    prompt.textContent = `${t(zh, en)}：${messages[phase]}${error ? ` ${error}` : ''}`
    form.hidden = phase !== 'base' && phase !== 'point'
    const rotation = phase === 'point' && tool === 'rotate'
    coordinates.hidden = rotation
    angle.label.hidden = !rotation
    displacement.hidden = hint.hidden = !isDisplacement()
    hint.textContent = t(
      '输入目标坐标或距离。方向留空则沿光标方向；无光标方向时沿 +X。角度从 +X 起算，逆时针为正。',
      'Enter destination coordinates or a distance. A blank direction follows the cursor (+X if unavailable). Angles are measured counterclockwise from +X.',
    )
    x.text.textContent = 'X'
    y.text.textContent = 'Y'
    angle.text.textContent = t(
      '旋转角度（°，逆时针为正）',
      'Rotation angle (°; positive counterclockwise)',
    )
    distance.text.textContent = t('距离', 'Distance')
    direction.text.textContent = t('方向（°，可选）', 'Direction (°, optional)')
    apply.textContent = t('应用', 'Apply')
    accept.hidden = !(
      phase === 'select' ||
      phase === 'erase' ||
      phase === 'cut' ||
      (phase === 'point' && tool === 'copy')
    )
    accept.textContent =
      phase === 'erase'
        ? t('保留源对象', 'Keep source objects')
        : phase === 'select'
          ? t('确认 (Enter)', 'Confirm (Enter)')
          : t('完成 (Enter)', 'Finish (Enter)')
    erase.hidden = phase !== 'erase'
    erase.textContent = t('删除源对象', 'Erase source objects')
    cancel.textContent = t('取消 (Esc)', 'Cancel (Esc)')
  }
  function reset(restore = false) {
    if (!tool) return
    tool = undefined
    base = pointer = undefined
    pointerInside = false
    mirrored = []
    ids = []
    invalid = false
    clearFields()
    const previous = returnFocus
    returnFocus = undefined
    refresh()
    overlay.replaceChildren()
    onChange()
    if (restore) previous?.()
  }
  function pick(at: NonNullable<typeof pointer>) {
    return drafting.resolve(
      at.x,
      at.y,
      tool === 'rotate' ? undefined : base,
      at.shift,
    )
  }
  function enteredPoint(): CadPoint | undefined {
    const coords: CadPoint = [x.input.valueAsNumber, y.input.valueAsNumber]
    if (coords.every(Number.isFinite)) return coords
  }
  function enteredDistance(cursor?: CadPoint): CadPoint | undefined {
    if (!base || !isDisplacement() || hasCoordinates()) return
    const length = distance.input.valueAsNumber
    const degrees = direction.input.valueAsNumber
    if (!Number.isFinite(length) || length <= 0) return
    if (hasValue(direction.input) && !Number.isFinite(degrees)) return
    const radians = Number.isFinite(degrees)
      ? ((degrees % 360) * Math.PI) / 180
      : cursor
        ? Math.atan2(cursor[1] - base[1], cursor[0] - base[0])
        : 0
    return [
      base[0] + length * Math.cos(radians),
      base[1] + length * Math.sin(radians),
    ]
  }
  function transform(end: CadPoint, degrees?: number) {
    if (!base || !tool || tool === 'trim' || tool === 'extend') return []
    const origin = base
    const action: CadModifyTransform = tool
    return sources().map((data) =>
      transformCadEntity(action, data, origin, end, degrees),
    )
  }
  function preview() {
    overlay.replaceChildren()
    if (!base || (phase !== 'point' && phase !== 'erase')) return
    const cursor = pointer && pick(pointer)
    const visibleCursor = pointerInside ? cursor : undefined
    const value = tool === 'rotate' ? angle.input.valueAsNumber : NaN
    const degrees = Number.isFinite(value) ? value : undefined
    const numeric =
      phase === 'point'
        ? (enteredDistance(cursor?.point) ??
          (hasDisplacement() ? undefined : enteredPoint()))
        : undefined
    const numericEnd = numeric?.every(Number.isFinite) ? numeric : undefined
    const end = numericEnd ?? visibleCursor?.point
    const guide = doc.createElementNS(ns, 'g')
    renderCadCreatePreview(
      guide,
      canvas,
      'line',
      end ? [base, end] : [base],
      undefined,
      !numericEnd && !!visibleCursor?.snapped,
    )
    overlay.append(guide)
    for (const entity of phase === 'erase'
      ? mirrored
      : end || degrees !== undefined
        ? transform(end ?? base, degrees)
        : []) {
      if (!entity) continue
      const group = doc.createElementNS(ns, 'g')
      renderCadCreatePreview(group, canvas, 'line', [], entity, false)
      overlay.append(group)
    }
  }
  function confirmSelection() {
    drafting.begin()
    ids = canvas.getSelectedIds()
    if (cutting()) phase = 'cut'
    else if (sources().length) phase = 'base'
    invalid = phase === 'select'
    refresh()
    focusStep()
  }
  function commitBase(point: CadPoint) {
    base = point
    phase = 'point'
    invalid = false
    clearFields()
    refresh()
    focusStep()
    preview()
  }
  function duplicate(entities: CadEntityData[]) {
    const groups = new Map<string, string>()
    return canvas.addEntities(
      entities.map((data) => {
        if (data.groupId && !groups.has(data.groupId))
          groups.set(data.groupId, crypto.randomUUID())
        return {
          ...data,
          id: undefined,
          groupId: data.groupId && groups.get(data.groupId),
          blockInstanceId: undefined,
          blockName: undefined,
        }
      }),
    )
  }
  function commitTransform(end: CadPoint, degrees?: number) {
    const result = transform(end, degrees)
    const entities = result.filter((data) => data !== undefined)
    invalid = !result.length || entities.length !== result.length
    if (!invalid) {
      if (tool === 'mirror') {
        clearFields()
        mirrored = entities
        phase = 'erase'
      } else if (tool === 'copy') {
        canvas.setSelectedIds(duplicate(entities).map(({ id }) => id))
        clearFields()
      } else {
        const operation = tool ?? 'transform'
        reset(true)
        canvas.runOperation(operation, () => {
          for (const data of entities) canvas.updateEntity(data.id, data)
        })
        return
      }
    }
    refresh()
    preview()
    if (!invalid && (phase === 'erase' || tool === 'copy')) focusStep()
  }
  function commitMirror(remove: boolean) {
    const entities = mirrored
    reset(true)
    canvas.runOperation('mirror', () => {
      if (remove)
        for (const data of entities) canvas.updateEntity(data.id, data)
      else canvas.setSelectedIds(duplicate(entities).map(({ id }) => id))
    })
  }
  function cut(at: NonNullable<typeof pointer>) {
    if (tool !== 'trim' && tool !== 'extend') return
    const hit = drafting.pickEntity(at.x, at.y)
    const target = hit && canvas.getEntity(hit.id)?.toObject()
    const boundaries = canvas
      .getEntities()
      .map((entity) => entity.toObject())
      .filter(
        (data) =>
          data.id !== target?.id &&
          canvas.getLayer(data.layer ?? '0')?.visible !== false &&
          data.visible !== false &&
          (!ids.length || ids.includes(data.id)),
      )
    const result =
      hit && target && editable(target) && !target.blockInstanceId
        ? cutCadEntity(tool, target, boundaries, hit.point)
        : undefined
    invalid = !result
    if (result && target) {
      canvas.runOperation(tool, () => {
        const [first, ...others] = result.replacements
        if (first) canvas.updateEntity(target.id, first)
        else canvas.removeEntity(target.id)
        if (others.length)
          canvas.addEntities(others.map((data) => ({ ...data, id: undefined })))
      })
    }
    refresh()
  }
  function safely(run: () => void) {
    try {
      run()
    } catch (error) {
      reset(true)
      report(error)
    }
  }
  function consume(event: MouseEvent) {
    if (!tool || phase === 'select' || event.button !== 0) return false
    event.stopImmediatePropagation()
    return true
  }
  host.addEventListener(
    'pointerdown',
    (event) => {
      if (consume(event)) {
        event.preventDefault()
        if (phase === 'cut') focus()
      }
    },
    { signal, capture: true },
  )
  for (const name of ['pointerup', 'dblclick'] as const)
    host.addEventListener(name, consume, { signal, capture: true })
  host.addEventListener(
    'click',
    (event) => {
      if (!consume(event)) return
      const at = { x: event.clientX, y: event.clientY, shift: event.shiftKey }
      safely(() => {
        if (phase === 'cut') cut(at)
        else if (phase === 'base' || phase === 'point') {
          pointer = at
          pointerInside = true
          const { point } = pick(at)
          entryError = undefined
          if (phase === 'base') commitBase(point)
          else commitTransform(enteredDistance(point) ?? point)
        }
      })
    },
    { signal, capture: true },
  )
  host.addEventListener(
    'pointermove',
    (event) => {
      if (!tool || (phase !== 'base' && phase !== 'point')) return
      pointer = { x: event.clientX, y: event.clientY, shift: event.shiftKey }
      pointerInside = true
      if (phase === 'point') safely(preview)
    },
    { signal },
  )
  host.addEventListener(
    'pointerleave',
    () => {
      pointerInside = false
      safely(preview)
    },
    { signal },
  )
  function confirm() {
    if (phase === 'select') confirmSelection()
    else if (phase === 'erase') commitMirror(false)
    else if (phase === 'cut' || (tool === 'copy' && phase === 'point'))
      reset(true)
  }
  host.addEventListener(
    'contextmenu',
    (event) => {
      if (!tool) return
      event.preventDefault()
      event.stopImmediatePropagation()
      safely(confirm)
    },
    { signal, capture: true },
  )
  function onKey(event: KeyboardEvent) {
    if (
      !tool ||
      event.defaultPrevented ||
      event.isComposing ||
      chrome.querySelector('.cad-toolbar-mode-menu:popover-open')
    )
      return
    if (
      (event.key === 'Escape' && event.type === 'keydown') ||
      (event.key === 'Enter' &&
        event.type === 'keydown' &&
        ((event.target === host && !accept.hidden) ||
          (phase === 'point' &&
            tool === 'copy' &&
            fields.some(({ input }) => input === event.target) &&
            !hasCoordinates() &&
            !hasDisplacement())))
    ) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') reset(true)
      else safely(confirm)
    } else if (event.key === 'Shift' && pointer) {
      pointer.shift = event.shiftKey
      safely(preview)
    }
  }
  host.addEventListener('keydown', onKey, { signal })
  host.addEventListener('keyup', onKey, { signal })
  chrome.addEventListener('keydown', onKey, { signal, capture: true })
  chrome.addEventListener('keyup', onKey, { signal })
  accept.onclick = () => safely(confirm)
  erase.onclick = () => safely(() => commitMirror(true))
  cancel.onclick = () => reset(true)
  form.oninput = () => {
    if (entryError || invalid) {
      entryError = undefined
      invalid = false
      refresh()
    }
    safely(preview)
  }
  function reject(input: HTMLInputElement, zh: string, en: string) {
    entryError = [zh, en]
    refresh()
    input.focus({ preventScroll: true })
  }
  form.onsubmit = (event) => {
    event.preventDefault()
    if (!tool || form.hidden) return
    safely(() => {
      entryError = undefined
      if (tool === 'rotate' && phase === 'point' && base) {
        const degrees = angle.input.valueAsNumber
        if (Number.isFinite(degrees)) commitTransform(base, degrees)
        else
          reject(
            angle.input,
            '请输入有效的旋转角度。',
            'Enter a valid rotation angle.',
          )
      } else if (isDisplacement() && hasDisplacement()) {
        if (hasCoordinates())
          return reject(
            distance.input,
            '请填写坐标或距离，不要同时填写。',
            'Enter either coordinates or a distance, not both.',
          )
        const length = distance.input.valueAsNumber
        if (!Number.isFinite(length) || length <= 0)
          return reject(
            distance.input,
            '请输入大于零的距离。',
            'Enter a distance greater than zero.',
          )
        const end = enteredDistance(pointer && pick(pointer).point)
        if (end) commitTransform(end)
        else
          reject(
            direction.input,
            '请输入有效的方向角度，或留空以沿光标方向。',
            'Enter a valid direction angle, or leave it blank to follow the cursor.',
          )
      } else {
        const point = enteredPoint()
        if (!point)
          return reject(
            Number.isFinite(x.input.valueAsNumber) ? y.input : x.input,
            '请输入有效的 X 和 Y 坐标。',
            'Enter valid X and Y coordinates.',
          )
        if (phase === 'base') commitBase(point)
        else commitTransform(point)
      }
    })
  }
  const off = [
    canvas.on('viewportChange', () => safely(preview)),
    canvas.on('draftingChange', () => safely(preview)),
    canvas.on('dimensionStyleChange', () => safely(preview)),
    canvas.on('documentChange', () => reset()),
  ]
  refresh()
  return {
    activeTool: () => tool,
    start(next: CadModifyTool, restore: () => void) {
      if (next === tool) {
        reset(true)
        return
      }
      reset()
      drafting.begin()
      phase = 'select'
      tool = next
      returnFocus = restore
      onChange(tool)
      if (!cutting() && canvas.getSelectedIds().length) confirmSelection()
      else {
        refresh()
        focusStep()
      }
    },
    cancel: () => reset(),
    setLocale(next: CadWorkbenchLocale) {
      locale = next
      refresh()
    },
    destroy() {
      reset()
      controller.abort()
      off.forEach((dispose) => dispose())
      panel.remove()
      overlay.remove()
    },
  }
}
