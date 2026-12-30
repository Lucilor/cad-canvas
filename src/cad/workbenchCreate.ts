import type { CadCanvas } from './CadCanvas'
import type { CadEntityInput, CadPoint } from './types'
import {
  canPlaceCadDimension,
  createCadToolEntity,
  type CadCreateTool,
  type CadDimensionCreateMode,
} from './workbenchCreateGeometry'
import type { CadWorkbenchLocale } from './workbenchLocale'
import { renderCadCreatePreview } from './workbenchCreatePreview'
import type { CadCircleTangentTarget } from './workbenchCreateCircleModes'
import {
  buildCadCreateEntity,
  describeCadArcSource,
  getCadRoundSteps,
  type CadArcContinuation,
  type CadCreateMode,
} from './workbenchCreateRound'

interface PickedPoint {
  point: CadPoint
  snapped: boolean
}

export interface CadCreateDrafting {
  begin(): void
  setCommandSelection(active: boolean): void
  resolve(
    x: number,
    y: number,
    anchor: CadPoint | undefined,
    shift: boolean,
    polylinePoints?: readonly CadPoint[],
  ): PickedPoint
  pickTangent(x: number, y: number): CadCircleTangentTarget | undefined
  pickEntity(x: number, y: number): { id: string; point: CadPoint } | undefined
}

const steps = {
  line: [
    ['指定直线起点', 'Pick the line start'],
    ['指定直线终点', 'Pick the line end'],
  ],
  polyline: [
    ['指定多段线起点', 'Pick the polyline start'],
    ['指定下一顶点', 'Pick the next vertex'],
  ],
  circle: [
    ['指定圆心', 'Pick the center'],
    ['指定半径上的点', 'Pick a point on the circumference'],
  ],
  arc: [
    ['指定圆弧起点', 'Pick the arc start'],
    ['指定圆弧经过的点', 'Pick a point on the arc'],
    ['指定圆弧终点', 'Pick the arc end'],
  ],
  rectangle: [
    ['指定矩形第一角点', 'Pick the first rectangle corner'],
    ['指定矩形对角点', 'Pick the opposite corner'],
  ],
  text: [['指定文字插入点', 'Pick the text insertion point']],
  dimension: [
    ['指定标注起点', 'Pick the first dimension point'],
    ['指定标注终点', 'Pick the second dimension point'],
    ['指定尺寸线位置', 'Pick the dimension line position'],
  ],
  leader: [
    ['指定引线箭头位置', 'Pick the leader arrow position'],
    ['指定引线折点', 'Pick the leader elbow'],
    ['指定引线终点', 'Pick the leader end'],
  ],
} as const

const angularPrompts = [
  ['指定角的顶点', 'Pick the angle vertex'],
  ['指定第一条边上的点', 'Pick a point on the first ray'],
  ['指定第二条边上的点', 'Pick a point on the second ray'],
  ['指定标注圆弧位置', 'Pick the dimension arc position'],
] as const

export function mountCadWorkbenchCreate(
  {
    host,
    chrome,
    drafting,
  }: { host: HTMLElement; chrome: HTMLElement; drafting: CadCreateDrafting },
  canvas: CadCanvas,
  initialLocale: CadWorkbenchLocale,
  report: (error: unknown) => void,
  onChange: (tool: CadCreateTool | undefined) => void,
) {
  const doc = host.ownerDocument
  const controller = new AbortController()
  const signal = controller.signal
  const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg')
  svg.classList.add('cad-create-preview')
  svg.setAttribute('aria-hidden', 'true')
  const panel = doc.createElement('div')
  panel.className = 'cad-create-panel'
  const instruction = doc.createElement('div')
  instruction.setAttribute('role', 'status')
  const form = doc.createElement('form')
  form.autocomplete = 'off'
  const label = doc.createElement('label')
  const labelText = doc.createElement('span')
  const input = doc.createElement('textarea')
  input.name = 'drawingText'
  input.required = true
  input.rows = 2
  input.autocomplete = 'off'
  const next = doc.createElement('button')
  next.type = 'submit'
  label.append(labelText, input)
  const numericLabel = doc.createElement('label')
  const numericText = doc.createElement('span')
  const numericInput = doc.createElement('input')
  numericInput.name = 'value'
  numericInput.type = 'number'
  numericInput.step = 'any'
  numericLabel.append(numericText, numericInput)
  const coordinates = doc.createElement('div')
  coordinates.className = 'cad-command-fields'
  function coordinate(axis: string) {
    const field = doc.createElement('label')
    const control = doc.createElement('input')
    control.name = axis
    control.type = 'number'
    control.step = 'any'
    control.required = true
    field.append(axis.toUpperCase(), control)
    coordinates.append(field)
    return control
  }
  const xInput = coordinate('x')
  const yInput = coordinate('y')
  form.append(label, numericLabel, coordinates, next)
  const actions = doc.createElement('div')
  actions.className = 'cad-create-actions'
  const finish = doc.createElement('button')
  const cancel = doc.createElement('button')
  finish.type = cancel.type = 'button'
  actions.append(finish, cancel)
  panel.append(instruction, form, actions)
  chrome.prepend(svg, panel)

  let locale = initialLocale
  let tool: CadCreateTool | undefined
  let mode: CadCreateMode | undefined
  let dimensionMode: CadDimensionCreateMode = 'aligned'
  let points: CadPoint[] = []
  let targets: CadCircleTangentTarget[] = []
  let continuation: CadArcContinuation | undefined
  let lastSource: { id: string; reversed: boolean } | undefined
  let missingSource = false
  let pointer: { x: number; y: number; shift: boolean } | undefined
  let text: string | undefined
  let textHeight: number | undefined
  let invalid = false
  let returnFocus: (() => void) | undefined
  const savedTabIndex = host.getAttribute('tabindex')
  if (savedTabIndex === null) host.tabIndex = -1
  const t = (zh: string, en: string) => (locale === 'zh-CN' ? zh : en)
  const round = () => getCadRoundSteps(tool, mode)
  const promptsFor = (current: CadCreateTool) =>
    round()?.prompts ??
    (current === 'dimension' && dimensionMode === 'angular'
      ? angularPrompts
      : steps[current])
  function typedPoint(): CadPoint | undefined {
    const x = xInput.valueAsNumber
    const y = yInput.valueAsNumber
    return Number.isFinite(x) && Number.isFinite(y) ? [x, y] : undefined
  }
  function focusParameter() {
    const field = !input.disabled
      ? input
      : !numericInput.disabled
        ? numericInput
        : !xInput.disabled
          ? xInput
          : host
    field.focus({ preventScroll: true })
  }
  const build = (
    currentTool: CadCreateTool,
    picked: readonly CadPoint[],
    value?: number,
    pickedTargets = targets,
  ): CadEntityInput | undefined => {
    const draft = buildCadCreateEntity(currentTool, mode, picked, {
      text,
      textHeight,
      dimensionMode,
      value,
      targets: pickedTargets,
      continuation,
    })
    const data = draft && 'toObject' in draft ? draft.toObject() : draft
    if (data?.type === 'dimension') {
      return { ...data, dimensionStyleId: canvas.getActiveDimensionStyleId() }
    }
    return draft
  }

  function updatePanel() {
    panel.hidden = !tool
    svg.toggleAttribute('hidden', !tool)
    const config = round()
    const count = config?.tangency ? targets.length : points.length
    const numeric =
      config?.numeric && count === config.prompts.length
        ? config.numeric
        : undefined
    const enteringText = tool === 'text' && text === undefined
    const enteringPoint =
      !!tool && !missingSource && !enteringText && !numeric && !config?.tangency
    form.hidden = !enteringText && !numeric && !enteringPoint
    coordinates.hidden = xInput.disabled = yInput.disabled = !enteringPoint
    label.hidden = input.disabled = !enteringText
    numericLabel.hidden = numericInput.disabled = !numeric
    numericInput.required = !!numeric
    cancel.textContent = t('取消 (Esc)', 'Cancel (Esc)')
    finish.textContent = t('完成 (Enter)', 'Finish (Enter)')
    finish.hidden = tool !== 'polyline'
    finish.disabled = points.length < 2
    labelText.textContent = t('文字内容（必填）', 'Text (required)')
    next.textContent = numeric
      ? t('创建', 'Create')
      : enteringText
        ? t('选取插入点', 'Pick insertion point')
        : t('确认坐标', 'Confirm coordinates')
    numericText.textContent = numeric ? t(...numeric) : ''
    if (!tool) {
      instruction.textContent = ''
      return
    }
    if (missingSource) {
      instruction.textContent = t(
        '请先绘制直线、开放多段线或圆弧。',
        'Draw a line, open polyline, or arc first.',
      )
      return
    }
    const prompts = promptsFor(tool)
    const prompt =
      tool === 'dimension' && dimensionMode === 'linear' && count === 2
        ? ([
            '指定尺寸线位置（自动判断水平或垂直）',
            'Pick the dimension line position (horizontal or vertical)',
          ] as const)
        : prompts[Math.min(count, prompts.length - 1)]!
    instruction.textContent = [
      invalid
        ? t(
            '无法用当前选择创建实体，请重试。',
            'Cannot create the entity from the current selection. Try again.',
          )
        : '',
      enteringText
        ? t('输入要放入图纸的文字', 'Enter the text to place in the drawing')
        : numeric
          ? ''
          : t(...prompt),
    ]
      .filter(Boolean)
      .join(' ')
  }

  function resolve(position: NonNullable<typeof pointer>) {
    const last = points.at(-1)
    // Free diagonal corners and arc endpoints; orthogonal constraints apply to segments.
    const anchor =
      tool === 'line' ||
      tool === 'polyline' ||
      tool === 'leader' ||
      (tool === 'dimension' &&
        dimensionMode !== 'angular' &&
        points.length === 1)
        ? last
        : undefined
    return drafting.resolve(
      position.x,
      position.y,
      anchor,
      position.shift,
      tool === 'polyline' ? points : undefined,
    )
  }

  function preview() {
    if (!tool || missingSource || !input.disabled) {
      svg.replaceChildren()
      return
    }
    const config = round()
    const candidateTarget =
      config?.tangency && pointer && drafting.pickTangent(pointer.x, pointer.y)
    const precise = !xInput.disabled && typedPoint()
    const picked = precise
      ? { point: precise, snapped: false }
      : pointer && !xInput.disabled
        ? resolve(pointer)
        : undefined
    const all = picked ? [...points, picked.point] : points
    const selectedTargets = candidateTarget
      ? [...targets, candidateTarget]
      : targets
    const draft = build(
      tool,
      all,
      numericInput.disabled ? undefined : numericInput.valueAsNumber,
      selectedTargets,
    )
    const guides = config?.tangency
      ? candidateTarget
        ? [candidateTarget.pick]
        : []
      : continuation
        ? [continuation.point, ...all]
        : tool === 'dimension' && dimensionMode === 'angular' && all.length >= 3
          ? [all[1]!, all[0]!, ...all.slice(2)]
          : all
    renderCadCreatePreview(
      svg,
      canvas,
      tool,
      guides,
      draft,
      !!candidateTarget || (picked?.snapped ?? false),
    )
  }

  function reset(restore = false) {
    const focus = returnFocus
    tool = undefined
    mode = undefined
    dimensionMode = 'aligned'
    targets = []
    continuation = undefined
    missingSource = false
    points = []
    pointer = undefined
    text = textHeight = undefined
    invalid = false
    returnFocus = undefined
    host.removeAttribute('data-cad-creating')
    updatePanel()
    preview()
    onChange(undefined)
    if (restore) focus?.()
  }

  function commit(entity: CadEntityInput, picked = points) {
    const first =
      continuation?.point ?? picked[mode?.startsWith('center-start') ? 1 : 0]
    const source = describeCadArcSource(entity)
    const other =
      entity.type === 'arc' ? describeCadArcSource(entity, true) : undefined
    const reversed = !!(
      first &&
      source &&
      other &&
      Math.hypot(first[0] - source.point[0], first[1] - source.point[1]) <
        Math.hypot(first[0] - other.point[0], first[1] - other.point[1])
    )
    const canContinue = tool === 'line' || tool === 'polyline' || tool === 'arc'
    if (entity.type === 'circle' || tool === 'rectangle') {
      const data = 'toObject' in entity ? entity.toObject() : entity
      entity = {
        ...data,
        style: { ...data.style, fill: 'none' },
        selectedStyle: { ...data.selectedStyle, fill: 'none' },
        hoverStyle: { ...data.hoverStyle, fill: 'none' },
      }
    }
    // Leave drawing mode before emitting document/selection events.
    reset(true)
    try {
      const created = canvas.addEntity(entity)
      if (canContinue) lastSource = { id: created.id, reversed }
      canvas.setSelectedIds([created.id])
    } catch (error) {
      report(error)
    }
  }

  function finishPolyline() {
    if (tool !== 'polyline' || points.length < 2) return
    const entity = createCadToolEntity(tool, points)
    if (entity) commit(entity)
  }

  function acceptPoint(point: CadPoint) {
    if (!tool) return
    const config = round()
    const candidate = [...points, point]
    const polyline = tool === 'polyline'
    const enough = candidate.length >= (polyline ? 2 : promptsFor(tool).length)
    const entity =
      enough && !config?.numeric ? build(tool, candidate) : undefined
    const last = points.at(-1)
    invalid =
      (enough && !config?.numeric && !entity) ||
      (tool === 'dimension' &&
        !canPlaceCadDimension(dimensionMode, candidate)) ||
      (!entity &&
        last !== undefined &&
        last[0] === point[0] &&
        last[1] === point[1])
    if (!invalid) {
      if (entity && !polyline) return commit(entity, candidate)
      points = candidate
      xInput.value = yInput.value = ''
    }
    pointer = undefined
    updatePanel()
    preview()
    if (!invalid) focusParameter()
  }

  function capturePrimary(event: MouseEvent) {
    if (!tool || missingSource || event.button !== 0) return false
    event.stopImmediatePropagation()
    return true
  }
  host.addEventListener(
    'pointerdown',
    (event) => {
      if (!capturePrimary(event)) return
      event.preventDefault()
      if (form.hidden) host.focus({ preventScroll: true })
    },
    { signal, capture: true },
  )
  host.addEventListener('pointerup', capturePrimary, { signal, capture: true })
  host.addEventListener('dblclick', capturePrimary, { signal, capture: true })
  host.addEventListener(
    'click',
    (event) => {
      if (
        !capturePrimary(event) ||
        !tool ||
        !input.disabled ||
        !numericInput.disabled
      )
        return
      const config = round()
      if (config?.tangency) {
        const target = drafting.pickTangent(event.clientX, event.clientY)
        const candidate = target ? [...targets, target] : targets
        const enough = candidate.length === config.prompts.length
        const entity =
          enough && !config.numeric
            ? build(tool, [], undefined, candidate)
            : undefined
        invalid = !target || (enough && !config.numeric && !entity)
        if (!invalid) {
          if (entity) return commit(entity)
          targets = candidate
        }
        pointer = undefined
        updatePanel()
        preview()
        if (!numericInput.disabled) focusParameter()
        return
      }
      const picked = resolve({
        x: event.clientX,
        y: event.clientY,
        shift: event.shiftKey,
      })
      acceptPoint(picked.point)
    },
    { signal, capture: true },
  )
  host.addEventListener(
    'pointermove',
    (event) => {
      if (!tool || !input.disabled || !numericInput.disabled) return
      pointer = { x: event.clientX, y: event.clientY, shift: event.shiftKey }
      preview()
    },
    { signal },
  )
  host.addEventListener(
    'pointerleave',
    () => {
      if (!tool) return
      pointer = undefined
      preview()
    },
    { signal },
  )

  function handleKey(event: KeyboardEvent) {
    if (!tool || event.isComposing || event.defaultPrevented) return
    if (
      event.key === 'Escape' &&
      chrome.querySelector('.cad-toolbar-mode-menu:popover-open')
    )
      return
    if (
      event.key === 'Escape' ||
      (event.key === 'Enter' &&
        tool === 'polyline' &&
        (event.target === host ||
          ((event.target === xInput || event.target === yInput) &&
            !xInput.value &&
            !yInput.value &&
            !xInput.validity.badInput &&
            !yInput.validity.badInput &&
            points.length >= 2)))
    ) {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') reset(true)
      else finishPolyline()
    }
    if (event.key === 'Shift' && pointer) {
      pointer.shift = event.shiftKey
      preview()
    }
  }
  host.addEventListener('keydown', handleKey, { signal })
  host.addEventListener(
    'keyup',
    (event) => {
      if (event.key === 'Shift') handleKey(event)
    },
    { signal },
  )
  chrome.addEventListener('keydown', handleKey, { signal, capture: true })
  chrome.addEventListener(
    'keyup',
    (event) => {
      if (event.key === 'Shift') handleKey(event)
    },
    { signal, capture: true },
  )
  finish.onclick = finishPolyline
  cancel.onclick = () => reset(true)
  input.oninput = () => input.setCustomValidity('')
  xInput.oninput = yInput.oninput = preview
  numericInput.oninput = () => {
    numericInput.setCustomValidity('')
    preview()
  }
  form.onsubmit = (event) => {
    event.preventDefault()
    if (tool && !numericInput.disabled) {
      const entity = build(tool, points, numericInput.valueAsNumber)
      if (entity) return commit(entity)
      numericInput.setCustomValidity(
        t(
          '此数值不能构造实体，请更改数值。',
          'This value cannot define the entity. Enter a different value.',
        ),
      )
      numericInput.reportValidity()
      return
    }
    if (!xInput.disabled) {
      const point = typedPoint()
      if (point) acceptPoint(point)
      return
    }
    if (tool !== 'text') return
    const value = input.value.trim()
    if (!value) {
      input.setCustomValidity(t('请输入文字内容。', 'Enter some text.'))
      input.reportValidity()
      return
    }
    text = value
    textHeight = 18 / canvas.getViewport().zoom
    updatePanel()
    focusParameter()
  }
  const disposers = [
    canvas.on('viewportChange', () => {
      if (tool) preview()
    }),
    canvas.on('draftingChange', () => {
      if (tool) preview()
    }),
    canvas.on('dimensionStyleChange', () => {
      if (tool === 'dimension') preview()
    }),
    canvas.on('documentChange', () => {
      if (tool) reset()
    }),
  ]
  updatePanel()
  return {
    activeTool: () => tool,
    start(
      nextTool: CadCreateTool,
      focus: () => void,
      nextMode?: CadCreateMode,
      nextDimensionMode: CadDimensionCreateMode = 'aligned',
    ) {
      if (
        nextTool === tool &&
        nextMode === mode &&
        nextDimensionMode === dimensionMode
      ) {
        reset(true)
        return
      }
      reset()
      if (nextTool === 'arc' && nextMode === 'continue') {
        const source =
          lastSource &&
          canvas.getEntities().find(({ id }) => id === lastSource?.id)
        continuation =
          source &&
          describeCadArcSource(source.toObject(), lastSource?.reversed)
        missingSource = !continuation
      }
      drafting.begin()
      tool = nextTool
      mode = nextMode
      dimensionMode = nextDimensionMode
      returnFocus = focus
      input.value = ''
      input.setCustomValidity('')
      numericInput.value = ''
      xInput.value = yInput.value = ''
      numericInput.setCustomValidity('')
      if (!missingSource) host.setAttribute('data-cad-creating', '')
      updatePanel()
      onChange(tool)
      focusParameter()
    },
    cancel: () => {
      if (tool) reset()
    },
    setLocale(nextLocale: CadWorkbenchLocale) {
      locale = nextLocale
      input.setCustomValidity('')
      updatePanel()
    },
    destroy() {
      reset()
      controller.abort()
      for (const dispose of disposers) dispose()
      if (savedTabIndex === null) host.removeAttribute('tabindex')
      svg.remove()
      panel.remove()
    },
  }
}
