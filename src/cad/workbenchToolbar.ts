import type { CadCanvas } from './CadCanvas'
import {
  mountCadWorkbenchCreate,
  type CadCreateDrafting,
} from './workbenchCreate'
import type {
  CadCreateTool,
  CadDimensionCreateMode,
} from './workbenchCreateGeometry'
import type { CadCreateMode } from './workbenchCreateRound'
import type { CadWorkbenchLocale } from './workbenchLocale'
import {
  resolveCadWorkbenchMenus,
  type CadMenuContext,
  type CadMenuEntry,
  type CadMenuItem,
  type CadWorkbenchMenuOptions,
} from './workbenchMenu'
import { createCadMenuIcon } from './workbenchMenuIcons'
import {
  cadModifyTools,
  mountCadWorkbenchModify,
  type CadModifyTool,
} from './workbenchModify'

type Tool =
  | string
  | readonly [icon: CadCreateTool | CadModifyTool, zh: string, en: string]
type RoundTool = 'circle' | 'arc'
type ModeTool = RoundTool | 'dimension'
type ToolMode = CadCreateMode | CadDimensionCreateMode
const modeOptions: Record<
  ModeTool,
  readonly (readonly [ToolMode, string, string])[]
> = {
  circle: [
    ['center-radius', '圆心、半径', 'Center, Radius'],
    ['center-diameter', '圆心、直径', 'Center, Diameter'],
    ['two-point', '两点', '2-Point'],
    ['three-point', '三点', '3-Point'],
    ['tangent-radius', '相切、相切、半径', 'Tan, Tan, Radius'],
    ['three-tangent', '相切、相切、相切', 'Tan, Tan, Tan'],
  ],
  arc: [
    ['three-point', '三点', '3-Point'],
    ['start-center-end', '起点、圆心、端点', 'Start, Center, End'],
    ['start-center-angle', '起点、圆心、角度', 'Start, Center, Angle'],
    ['start-center-length', '起点、圆心、长度', 'Start, Center, Length'],
    ['start-end-angle', '起点、端点、角度', 'Start, End, Angle'],
    ['start-end-direction', '起点、端点、方向', 'Start, End, Direction'],
    ['start-end-radius', '起点、端点、半径', 'Start, End, Radius'],
    ['center-start-end', '圆心、起点、端点', 'Center, Start, End'],
    ['center-start-angle', '圆心、起点、角度', 'Center, Start, Angle'],
    ['center-start-length', '圆心、起点、长度', 'Center, Start, Length'],
    ['continue', '继续', 'Continue'],
  ],
  dimension: [
    ['linear', '线性标注', 'Linear dimension'],
    ['aligned', '对齐标注', 'Aligned dimension'],
    ['angular', '角度标注', 'Angular dimension'],
  ],
}
let toolbarId = 0

function modeIcon(doc: Document, tool: ModeTool, mode: ToolMode) {
  const ns = 'http://www.w3.org/2000/svg'
  const svg = doc.createElementNS(ns, 'svg')
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  const mark = (name: string, attrs: Record<string, string>) => {
    const element = doc.createElementNS(ns, name)
    for (const [key, val] of Object.entries(attrs))
      element.setAttribute(key, val)
    svg.append(element)
  }
  const line = (d: string) =>
    mark('path', { d, 'stroke-width': '1', 'data-mode-guide': '' })
  const dot = (cx: number, cy: number) =>
    mark('circle', {
      cx: String(cx),
      cy: String(cy),
      r: '1.4',
      fill: 'currentColor',
      stroke: 'none',
    })
  if (tool === 'dimension') {
    const paths = {
      linear: 'M4 6V20M20 6V20M4 16H20M7 13L4 16L7 19M17 13L20 16L17 19',
      aligned: 'M3 12L10 20M14 3L21 11M7 17L18 8M11 17H7V13M14 8H18V12',
      angular: 'M20 18H5L15 5M14 18A9 9 0 0 0 10.5 11M12 15L14 18L16 15',
    }
    mark('path', {
      d: paths[mode as CadDimensionCreateMode],
      'stroke-width': '1.5',
    })
    return svg
  }
  mark('path', {
    d:
      tool === 'circle'
        ? 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16Z'
        : 'M4 17Q7 8 12 7Q18 5 20 14',
    'stroke-width': '1.5',
  })
  if (tool === 'circle') {
    if (mode === 'center-radius') line('M12 12L17.5 6.5')
    if (mode === 'center-diameter' || mode === 'two-point')
      line('M6.5 17.5L17.5 6.5')
    if (mode === 'center-radius' || mode === 'center-diameter') dot(12, 12)
    if (mode === 'two-point' || mode === 'three-point') {
      dot(6.5, 17.5)
      dot(17.5, 6.5)
      if (mode === 'three-point') dot(4, 12)
    }
    if (mode === 'tangent-radius' || mode === 'three-tangent') {
      line('M4 5V18M6 20H20')
      dot(4, 12)
      dot(12, 20)
      if (mode === 'tangent-radius') line('M12 12L17.5 6.5')
      else {
        line('M20 5V18')
        dot(20, 12)
      }
    }
  } else if (mode === 'three-point') dot(12, 7)
  else if (mode === 'continue') line('M3 17L1 22M17 9H22M20 7L22 9L20 11')
  else {
    if (mode.includes('center') || mode.endsWith('radius')) {
      line('M4 17L12 17L18 10')
      dot(12, 17)
    }
    if (mode.endsWith('angle')) line('M9 16Q12 12 15 14')
    if (mode.endsWith('length')) line('M4 19L21 14')
    if (mode.endsWith('direction')) line('M2 19L10 10M6 11L10 10L9 14')
    if (mode.endsWith('end')) dot(20, 14)
  }
  return svg
}
const groups: readonly {
  label: readonly [string, string]
  large?: boolean
  tools: readonly Tool[]
}[] = [
  {
    label: ['绘图', 'Draw'],
    large: true,
    tools: [
      ['line', '直线', 'Line'],
      ['polyline', '多段线', 'Polyline'],
      ['circle', '圆', 'Circle'],
      ['arc', '圆弧', 'Arc'],
      ['rectangle', '矩形', 'Rectangle'],
    ],
  },
  {
    label: ['修改', 'Modify'],
    tools: cadModifyTools,
  },
  {
    label: ['注释', 'Annotate'],
    large: true,
    tools: [
      ['text', '文字', 'Text'],
      ['dimension', '标注', 'Dimension'],
      ['leader', '引线', 'Leader'],
    ],
  },
]

export function mountCadWorkbenchToolbar(
  root: HTMLElement,
  canvas: CadCanvas,
  options: CadWorkbenchMenuOptions,
  initialLocale: CadWorkbenchLocale,
  report: (error: unknown) => void,
  creation: {
    host: HTMLElement
    chrome: HTMLElement
    drafting: CadCreateDrafting
  },
) {
  const doc = root.ownerDocument
  const uid = ++toolbarId
  const lastMode: Record<ModeTool, ToolMode> = {
    circle: 'center-radius',
    arc: 'three-point',
    dimension: 'aligned',
  }
  let locale = initialLocale
  const noop = () => {}
  const commands = { openJson: noop, saveJson: noop, savePng: noop }
  const t = (zh: string, en: string) => (locale === 'zh-CN' ? zh : en)
  const context = (): CadMenuContext => ({
    canvas,
    locale,
    selectedIds: canvas.getSelectedIds(),
  })
  const value = <T>(
    source: T | ((ctx: CadMenuContext) => T),
    ctx: CadMenuContext,
  ): T =>
    typeof source === 'function'
      ? (source as (ctx: CadMenuContext) => T)(ctx)
      : source

  root.className = 'cad-workbench-toolbar'
  root.setAttribute('role', 'toolbar')
  root.setAttribute('focusgroup', 'toolbar wrap')

  let items: { button: HTMLButtonElement; item: CadMenuItem }[] = []
  let buttons: HTMLButtonElement[] = []
  const modify = mountCadWorkbenchModify(
    creation,
    canvas,
    initialLocale,
    report,
    (tool) => {
      for (const button of buttons) {
        if (button.hasAttribute('data-modify-tool'))
          button.setAttribute(
            'aria-pressed',
            String(button.dataset.toolbarItem === tool),
          )
      }
    },
  )
  const create = mountCadWorkbenchCreate(
    creation,
    canvas,
    initialLocale,
    report,
    (tool) => {
      for (const button of buttons) {
        if (button.hasAttribute('data-create-tool'))
          button.setAttribute(
            'aria-pressed',
            String(button.dataset.toolbarItem === tool),
          )
      }
    },
  )
  function start(tool: CadCreateTool, mode?: ToolMode) {
    modify.cancel()
    create.start(
      tool,
      () => {
        buttons
          .find((candidate) => candidate.dataset.toolbarItem === tool)
          ?.focus({ preventScroll: true })
      },
      tool === 'dimension' ? undefined : (mode as CadCreateMode | undefined),
      tool === 'dimension'
        ? (mode as CadDimensionCreateMode | undefined)
        : undefined,
    )
  }

  function splitTool(button: HTMLButtonElement, tool: ModeTool, name: string) {
    const split = doc.createElement('div')
    split.className = 'cad-toolbar-split'
    const trigger = doc.createElement('button')
    trigger.className = 'cad-toolbar-mode-trigger'
    trigger.type = 'button'
    trigger.id = `cad-toolbar-${uid}-${tool}-trigger`
    trigger.dataset.toolbarItem = `${tool}-modes`
    trigger.title =
      tool === 'dimension'
        ? t('标注类型', 'Dimension type')
        : t(`${name}绘制方式`, `${name} drawing modes`)
    trigger.setAttribute('aria-label', trigger.title)
    trigger.setAttribute('aria-haspopup', 'menu')
    trigger.setAttribute('aria-expanded', 'false')
    const popover = doc.createElement('div')
    popover.id = `cad-toolbar-${uid}-${tool}-modes`
    popover.className = 'cad-toolbar-mode-menu'
    popover.popover = 'auto'
    trigger.setAttribute('aria-controls', popover.id)
    trigger.setAttribute('commandfor', popover.id)
    trigger.setAttribute('command', 'toggle-popover')
    const menu = doc.createElement('div')
    menu.setAttribute('role', 'menu')
    menu.setAttribute('aria-labelledby', trigger.id)
    const choices = doc.createElement('div')
    choices.setAttribute('role', 'group')
    choices.setAttribute('aria-label', trigger.title)
    const entries = modeOptions[tool].map(([mode, zh, en]) => {
      const item = doc.createElement('button')
      item.type = 'button'
      item.tabIndex = -1
      item.setAttribute('role', 'menuitemradio')
      item.dataset.createMode = mode
      const label = doc.createElement('span')
      label.textContent = t(zh, en)
      item.append(modeIcon(doc, tool, mode), label)
      item.onclick = () => {
        lastMode[tool] = mode
        syncMode()
        popover.hidePopover()
        start(tool, mode)
      }
      return item
    })
    function syncMode() {
      for (const entry of entries)
        entry.setAttribute(
          'aria-checked',
          String(entry.dataset.createMode === lastMode[tool]),
        )
      const option = modeOptions[tool].find(
        ([mode]) => mode === lastMode[tool],
      )!
      button.title = `${name} — ${t(option[1], option[2])}`
      button.setAttribute('aria-label', button.title)
      button.firstElementChild?.replaceWith(modeIcon(doc, tool, lastMode[tool]))
    }
    syncMode()
    button.onclick = () => {
      popover.hidePopover()
      start(tool, lastMode[tool])
    }
    let enterOnOpen: 'first' | 'last' | undefined
    const isOpen = () => popover.matches(':popover-open')
    trigger.addEventListener('click', (event) => {
      if (!isOpen() && event.detail === 0) enterOnOpen ??= 'first'
    })
    popover.addEventListener('toggle', () => {
      const open = isOpen()
      trigger.setAttribute('aria-expanded', String(open))
      if (open && enterOnOpen)
        entries[enterOnOpen === 'first' ? 0 : entries.length - 1]?.focus()
      enterOnOpen = undefined
    })
    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && isOpen()) {
        event.preventDefault()
        event.stopPropagation()
        popover.hidePopover()
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        event.stopPropagation()
        const first = event.key === 'ArrowDown'
        if (isOpen()) entries[first ? 0 : entries.length - 1]?.focus()
        else {
          enterOnOpen = first ? 'first' : 'last'
          trigger.click()
        }
      }
    })
    menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' || event.key === 'Tab') {
        if (event.key === 'Escape') event.preventDefault()
        event.stopPropagation()
        popover.hidePopover()
        trigger.focus({ preventScroll: true })
        return
      }
      const index = entries.indexOf(event.target as HTMLButtonElement)
      let next: number
      switch (event.key) {
        case 'ArrowDown':
          next = (index + 1) % entries.length
          break
        case 'ArrowUp':
          next = (index - 1 + entries.length) % entries.length
          break
        case 'Home':
          next = 0
          break
        case 'End':
          next = entries.length - 1
          break
        default:
          return
      }
      event.preventDefault()
      event.stopPropagation()
      entries[next]?.focus()
    })
    split.addEventListener('focusout', (event) => {
      if (
        isOpen() &&
        event.relatedTarget &&
        !split.contains(event.relatedTarget as Node)
      )
        popover.hidePopover()
    })
    choices.append(...entries)
    menu.append(choices)
    popover.append(menu)
    split.append(button, trigger, popover)
    buttons.push(trigger)
    return split
  }

  function refresh() {
    const ctx = context()
    for (const { button, item } of items) {
      try {
        button.hidden = item.visible !== undefined && !value(item.visible, ctx)
        button.setAttribute(
          'aria-disabled',
          String(value(item.disabled, ctx) ?? false),
        )
        if (item.checked !== undefined)
          button.setAttribute('aria-pressed', String(value(item.checked, ctx)))
        const label = value(item.label, ctx)
        button.lastElementChild!.textContent = label
        button.title = item.shortcut ? `${label} (${item.shortcut})` : label
      } catch (error) {
        button.setAttribute('aria-disabled', 'true')
        report(error)
      }
    }
  }
  function render() {
    const active = (root.getRootNode() as Document | ShadowRoot).activeElement
    const focusedId = buttons.find((button) => button === active)?.dataset
      .toolbarItem
    items = []
    buttons = []
    const byId = new Map<string, CadMenuItem>()
    function collect(entries: readonly CadMenuEntry[]) {
      for (const entry of entries) {
        if (entry.type === 'submenu') collect(entry.items)
        else if (entry.type !== 'separator') byId.set(entry.id, entry)
      }
    }
    for (const group of resolveCadWorkbenchMenus(
      { menuOverrides: options.menuOverrides },
      commands,
      locale,
    ))
      collect(group.items)

    root.setAttribute('aria-label', t('CAD 工具栏', 'CAD toolbar'))
    const content = doc.createDocumentFragment()
    for (const group of groups) {
      const panel = doc.createElement('div')
      const tools = doc.createElement('div')
      panel.className = 'cad-toolbar-group'
      panel.setAttribute('role', 'group')
      panel.setAttribute('aria-label', t(...group.label))
      tools.className = group.large
        ? 'cad-toolbar-tools cad-toolbar-tools-large'
        : 'cad-toolbar-tools'
      for (const tool of group.tools) {
        const item = typeof tool === 'string' ? byId.get(tool) : undefined
        if (typeof tool === 'string' && !item) continue
        const button = doc.createElement('button')
        button.type = 'button'
        button.dataset.toolbarItem = typeof tool === 'string' ? tool : tool[0]
        const icon = typeof tool === 'string' ? item?.icon : tool[0]
        const svg = icon && createCadMenuIcon(doc, icon)
        if (svg) button.append(svg)
        const label = doc.createElement('span')
        button.append(label)
        if (item) {
          items.push({ button, item })
          button.onclick = async (event) => {
            if (button.getAttribute('aria-disabled') === 'true') return
            try {
              await item.action({ ...context(), originalEvent: event })
            } catch (error) {
              report(error)
            }
          }
        } else if (typeof tool !== 'string') {
          label.textContent = t(tool[1], tool[2])
          button.title = label.textContent
          const id = tool[0]
          if (cadModifyTools.some(([command]) => command === id)) {
            button.setAttribute('data-modify-tool', '')
            button.setAttribute(
              'aria-pressed',
              String(modify.activeTool() === id),
            )
            button.onclick = () => {
              create.cancel()
              modify.start(id as CadModifyTool, () =>
                root
                  .querySelector<HTMLButtonElement>(
                    `[data-toolbar-item="${id}"]`,
                  )
                  ?.focus({ preventScroll: true }),
              )
            }
          } else {
            button.setAttribute('data-create-tool', '')
            button.setAttribute(
              'aria-pressed',
              String(create.activeTool() === id),
            )
            button.onclick = () => start(id as CadCreateTool)
          }
        }
        buttons.push(button)
        tools.append(
          !item && (icon === 'circle' || icon === 'arc' || icon === 'dimension')
            ? splitTool(button, icon, label.textContent ?? '')
            : button,
        )
      }
      if (!tools.childElementCount) continue
      const caption = doc.createElement('div')
      caption.className = 'cad-toolbar-caption'
      caption.textContent = t(...group.label)
      caption.setAttribute('aria-hidden', 'true')
      if (content.childElementCount) {
        const divider = doc.createElement('div')
        divider.className = 'cad-toolbar-divider'
        divider.setAttribute('role', 'separator')
        divider.setAttribute('aria-orientation', 'vertical')
        content.append(divider)
      }
      panel.append(tools, caption)
      content.append(panel)
    }
    root.replaceChildren(content)
    refresh()
    if (focusedId)
      buttons
        .find(
          (button) =>
            button.dataset.toolbarItem === focusedId && !button.hidden,
        )
        ?.focus({ preventScroll: true })
  }

  render()
  const disposers = (
    [
      'selectionChange',
      'clipboardChange',
      'documentChange',
      'entitiesChange',
      'layersChange',
      'viewportChange',
      'draftingChange',
    ] as const
  ).map((event) => canvas.on(event, refresh))
  return {
    cancelCreation: () => {
      create.cancel()
      modify.cancel()
    },
    setLocale(next: CadWorkbenchLocale) {
      locale = next
      render()
      create.setLocale(next)
      modify.setLocale(next)
    },
    destroy() {
      create.destroy()
      modify.destroy()
      for (const dispose of disposers) dispose()
      root.replaceChildren()
    },
  }
}
