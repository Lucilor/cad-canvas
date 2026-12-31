import '@awesome.me/webawesome/dist/components/divider/divider.js'
import '@awesome.me/webawesome/dist/components/dropdown-item/dropdown-item.js'
import type { CadCanvas } from './CadCanvas'
import {
  CAD_BUILT_IN_ACTION_SHORTCUTS as shortcuts,
  getCadSelectableEntityIds,
} from './defaultActions'
import { parseCadDocument } from './document'
import { MAX_CAD_ZOOM, MIN_CAD_ZOOM } from './viewport'
import type { CadWorkbenchLocale } from './workbenchLocale'
import { createCadMenuIcon } from './workbenchMenuIcons'
import type { CadWorkbenchModule } from './workbench'
import {
  setWorkbenchButtonAria,
  workbenchButton,
  workbenchInput,
} from './workbenchControls'

/** Stable built-in item IDs for `menuOverrides` and DOM data attributes. */
export const CAD_WORKBENCH_MENU_IDS = {
  importJson: 'file.import-json',
  exportJson: 'file.export-json',
  exportPng: 'file.export-png',
  undo: 'edit.undo',
  redo: 'edit.redo',
  copy: 'edit.copy',
  paste: 'edit.paste',
  delete: 'edit.delete',
  selectAll: 'edit.select-all',
  clearSelection: 'edit.clear-selection',
  zoom: 'view.zoom',
  resetZoom: 'view.reset-zoom',
  zoomIn: 'view.zoom-in',
  zoomOut: 'view.zoom-out',
  fit: 'view.fit',
  toolbar: 'view.toolbar',
  inspector: 'view.inspector',
  statusBar: 'view.status-bar',
  lineWeightSettings: 'view.lineweight-settings',
  resetSettings: 'view.reset-settings',
  objectSnap: 'drafting.object-snap',
  ortho: 'drafting.ortho',
  dimensionStyles: 'drafting.dimension-styles',
} as const

/** Current state provided to dynamic item callbacks. */
export interface CadMenuContext {
  canvas: CadCanvas
  selectedIds: readonly string[]
  locale: CadWorkbenchLocale
}

export interface CadMenuActionContext extends CadMenuContext {
  originalEvent: MouseEvent
}

type CadMenuValue<T> = T | ((context: CadMenuContext) => T)

export type CadMenuIcon =
  | 'import'
  | 'save'
  | 'image'
  | 'copy'
  | 'paste'
  | 'delete'
  | 'select-all'
  | 'clear-selection'
  | 'zoom'
  | 'fit'
  | 'zoom-in'
  | 'zoom-out'
  | 'actual-size'
  | 'snap'
  | 'ortho'

interface CadMenuEntryBase {
  /** Unique across the workbench menu. Built-in IDs are reserved. */
  id: string
  label: CadMenuValue<string>
  icon?: CadMenuIcon
  disabled?: CadMenuValue<boolean>
  visible?: CadMenuValue<boolean>
}

export interface CadMenuItem extends CadMenuEntryBase {
  type?: 'item'
  /** Display hint only; does not bind a shortcut. */
  shortcut?: string
  /** When defined, the item is announced as a toggle button. */
  checked?: CadMenuValue<boolean>
  action: (context: CadMenuActionContext) => void | Promise<void>
}

export interface CadMenuSubmenu extends CadMenuEntryBase {
  type: 'submenu'
  items: readonly CadMenuEntry[]
}

export interface CadMenuSeparator {
  type: 'separator'
}

export type CadMenuEntry = CadMenuItem | CadMenuSubmenu | CadMenuSeparator

export type CadMenuOverride = Partial<Omit<CadMenuItem, 'id' | 'type'>> | false

export interface CadMenuGroup {
  /** `file`, `edit`, `view`, and `drafting` identify built-in groups. */
  id: string
  /** A callback is evaluated when the menu is mounted. */
  label: CadMenuValue<string>
  items: readonly CadMenuEntry[]
}

export interface CadWorkbenchMenuOptions {
  /** Custom groups, or additional items and a label for groups with matching IDs. */
  menus?: readonly CadMenuGroup[]
  /** Patch entries by ID, or hide an entry and its descendants with `false`. */
  menuOverrides?: Readonly<Record<string, CadMenuOverride>>
}

interface MenuCommands {
  openJson: () => void
  saveJson: () => void
  savePng: () => void
  openLineWeightSettings?: CadMenuItem['action']
  openDimensionStyles?: CadMenuItem['action']
}

const ids = CAD_WORKBENCH_MENU_IDS
const zoomFactor = 1.25
let nextPanelId = 0

const zhCN = {
  file: '文件',
  edit: '编辑',
  view: '查看',
  drafting: '绘图辅助',
  importJson: '导入 JSON…',
  exportJson: '导出 JSON',
  exportPng: '导出 PNG',
  undo: '撤销',
  redo: '重做',
  copy: '复制',
  paste: '粘贴',
  delete: '删除',
  selectAll: '全选',
  clearSelection: '取消选择',
  fit: '适应视图',
  zoom: '缩放',
  zoomIn: '放大',
  zoomOut: '缩小',
  resetZoom: '实际大小（100%）',
  inspector: '属性栏',
  toolbar: '工具栏',
  statusBar: '底部状态栏',
  lineWeightSettings: '线宽设置…',
  resetSettings: '恢复默认设置',
  objectSnap: '对象捕捉',
  ortho: '正交模式',
  dimensionStyles: '标注样式…',
} satisfies Record<
  keyof typeof ids | 'file' | 'edit' | 'view' | 'drafting',
  string
>

function builtInMenus(
  commands: MenuCommands,
  locale: CadWorkbenchLocale,
  platform: string,
): CadMenuGroup[] {
  const isApple = /^(Mac|iPhone|iPad|iPod)/i.test(platform)
  const t = (id: keyof typeof zhCN, english: string) =>
    locale === 'zh-CN' ? zhCN[id] : english
  const noSelection = ({ selectedIds }: CadMenuContext) =>
    selectedIds.length === 0
  const moduleToggle = (
    module: 'toolbar' | 'inspector' | 'statusBar',
    english: string,
  ): CadMenuItem => ({
    id: ids[module],
    label: t(module, english),
    checked: ({ canvas }) => canvas.workbench?.isModuleVisible(module) ?? false,
    action: ({ canvas }) => {
      const workbench = canvas.workbench
      if (workbench)
        workbench.setModuleVisible(module, !workbench.isModuleVisible(module))
    },
  })
  return [
    {
      id: 'file',
      label: t('file', 'File'),
      items: [
        {
          id: ids.importJson,
          label: t('importJson', 'Import JSON…'),
          icon: 'import',
          action: commands.openJson,
        },
        { type: 'separator' },
        {
          id: ids.exportJson,
          label: t('exportJson', 'Export JSON'),
          icon: 'save',
          action: commands.saveJson,
        },
        {
          id: ids.exportPng,
          label: t('exportPng', 'Export PNG'),
          icon: 'image',
          action: commands.savePng,
        },
      ],
    },
    {
      id: 'edit',
      label: t('edit', 'Edit'),
      items: [
        {
          id: ids.undo,
          label: t('undo', 'Undo'),
          shortcut: isApple ? 'Cmd+Z' : 'Ctrl+Z',
          disabled: ({ canvas }) => !canvas.canUndo(),
          action: ({ canvas }) => {
            canvas.undo()
          },
        },
        {
          id: ids.redo,
          label: t('redo', 'Redo'),
          shortcut: isApple ? 'Cmd+Shift+Z' : 'Ctrl+Shift+Z, Ctrl+Y',
          disabled: ({ canvas }) => !canvas.canRedo(),
          action: ({ canvas }) => {
            canvas.redo()
          },
        },
        { type: 'separator' },
        {
          id: ids.copy,
          label: t('copy', 'Copy'),
          icon: 'copy',
          shortcut: shortcuts.copy,
          disabled: noSelection,
          action: ({ canvas, selectedIds }) => {
            canvas.copyEntities(selectedIds, canvas.getViewport().center)
          },
        },
        {
          id: ids.paste,
          label: t('paste', 'Paste'),
          icon: 'paste',
          shortcut: shortcuts.paste,
          disabled: ({ canvas }) => !canvas.hasClipboard(),
          action: ({ canvas }) => {
            canvas.pasteEntities(canvas.getViewport().center)
          },
        },
        {
          id: ids.delete,
          label: t('delete', 'Delete'),
          icon: 'delete',
          shortcut: shortcuts.delete,
          disabled: noSelection,
          action: ({ canvas, selectedIds }) => {
            canvas.removeEntities(selectedIds)
          },
        },
        { type: 'separator' },
        {
          id: ids.selectAll,
          label: t('selectAll', 'Select All'),
          icon: 'select-all',
          shortcut: shortcuts['select-all'],
          disabled: ({ canvas, selectedIds }) => {
            const selected = new Set(selectedIds)
            return getCadSelectableEntityIds(canvas).every((id) =>
              selected.has(id),
            )
          },
          action: ({ canvas }) =>
            canvas.setSelectedIds(getCadSelectableEntityIds(canvas)),
        },
        {
          id: ids.clearSelection,
          label: t('clearSelection', 'Clear Selection'),
          icon: 'clear-selection',
          disabled: noSelection,
          action: ({ canvas }) => canvas.clearSelection(),
        },
      ],
    },
    {
      id: 'view',
      label: t('view', 'View'),
      items: [
        {
          type: 'submenu',
          id: ids.zoom,
          label: t('zoom', 'Zoom'),
          icon: 'zoom',
          items: [
            {
              id: ids.resetZoom,
              label: t('resetZoom', 'Actual Size (100%)'),
              icon: 'actual-size',
              disabled: ({ canvas }) => canvas.getViewport().zoom === 1,
              action: ({ canvas }) =>
                canvas.setViewport({ ...canvas.getViewport(), zoom: 1 }),
            },
            {
              id: ids.zoomIn,
              label: t('zoomIn', 'Zoom In'),
              icon: 'zoom-in',
              disabled: ({ canvas }) =>
                canvas.getViewport().zoom >= MAX_CAD_ZOOM,
              action: ({ canvas }) => {
                const viewport = canvas.getViewport()
                canvas.setViewport({
                  ...viewport,
                  zoom: viewport.zoom * zoomFactor,
                })
              },
            },
            {
              id: ids.zoomOut,
              label: t('zoomOut', 'Zoom Out'),
              icon: 'zoom-out',
              disabled: ({ canvas }) =>
                canvas.getViewport().zoom <= MIN_CAD_ZOOM,
              action: ({ canvas }) => {
                const viewport = canvas.getViewport()
                canvas.setViewport({
                  ...viewport,
                  zoom: viewport.zoom / zoomFactor,
                })
              },
            },
            { type: 'separator' },
            {
              id: ids.fit,
              label: t('fit', 'Fit to View'),
              icon: 'fit',
              shortcut: locale === 'zh-CN' ? '双击中键' : 'Middle double-click',
              action: ({ canvas }) => canvas.fitToView(),
            },
          ],
        },
        { type: 'separator' },
        moduleToggle('toolbar', 'Toolbar'),
        moduleToggle('inspector', 'Properties Panel'),
        moduleToggle('statusBar', 'Bottom Status Bar'),
        {
          id: ids.lineWeightSettings,
          label: t('lineWeightSettings', 'Lineweight Settings…'),
          action: commands.openLineWeightSettings ?? (() => {}),
        },
        { type: 'separator' },
        {
          id: ids.resetSettings,
          label: t('resetSettings', 'Restore Default Settings'),
          action: ({ canvas }) => canvas.resetSettings(),
        },
      ],
    },
    {
      id: 'drafting',
      label: t('drafting', 'Drafting'),
      items: [
        {
          id: ids.objectSnap,
          label: t('objectSnap', 'Object Snap'),
          icon: 'snap',
          shortcut: 'F3',
          checked: ({ canvas }) => canvas.getObjectSnapEnabled(),
          action: ({ canvas }) =>
            canvas.setObjectSnapEnabled(!canvas.getObjectSnapEnabled()),
        },
        {
          id: ids.ortho,
          label: t('ortho', 'Ortho'),
          icon: 'ortho',
          shortcut: 'F8',
          checked: ({ canvas }) => canvas.getOrthoEnabled(),
          action: ({ canvas }) =>
            canvas.setOrthoEnabled(!canvas.getOrthoEnabled()),
        },
        { type: 'separator' },
        {
          id: ids.dimensionStyles,
          label: t('dimensionStyles', 'Dimension Styles…'),
          action: commands.openDimensionStyles ?? (() => {}),
        },
      ],
    },
  ]
}

/** @internal */
export function resolveCadWorkbenchMenus(
  options: CadWorkbenchMenuOptions,
  commands: MenuCommands,
  locale: CadWorkbenchLocale = 'en',
  isModuleEnabled: (module: CadWorkbenchModule) => boolean = () => true,
  platform = '',
): CadMenuGroup[] {
  const groups = new Map<
    string,
    { id: string; label: CadMenuGroup['label']; items: CadMenuEntry[] }
  >()
  const itemIds = new Set<string>()
  const overrides = options.menuOverrides
  function resolveItem(item: CadMenuEntry): CadMenuEntry | undefined {
    if (item.type === 'separator') return { type: 'separator' }
    if (typeof item.id !== 'string' || item.id.trim() === '') {
      throw new TypeError('Workbench menu items require a non-empty ID')
    }
    if (itemIds.has(item.id)) {
      throw new RangeError(`Duplicate workbench menu item ID: ${item.id}`)
    }
    itemIds.add(item.id)
    if (
      (item.id === ids.toolbar && !isModuleEnabled('toolbar')) ||
      (item.id === ids.inspector && !isModuleEnabled('inspector')) ||
      (item.id === ids.statusBar && !isModuleEnabled('statusBar'))
    )
      return undefined
    const override =
      overrides && Object.hasOwn(overrides, item.id)
        ? overrides[item.id]
        : undefined
    if (item.type === 'submenu') {
      // Validate descendants even if hidden so a built-in ID stays reserved.
      const items = trimSeparators(item.items.map(resolveItem))
      if (override === false || items.length === 0) return undefined
      return { ...item, ...override, id: item.id, type: 'submenu', items }
    }
    if (override === false) return undefined
    return { ...item, ...override, id: item.id, type: item.type }
  }
  function trimSeparators(
    items: readonly (CadMenuEntry | undefined)[],
  ): CadMenuEntry[] {
    const output: CadMenuEntry[] = []
    for (const item of items) {
      if (
        !item ||
        (item.type === 'separator' &&
          (!output.length || output.at(-1)?.type === 'separator'))
      )
        continue
      output.push(item)
    }
    if (output.at(-1)?.type === 'separator') output.pop()
    return output
  }
  for (const group of [
    ...builtInMenus(commands, locale, platform),
    ...(options.menus ?? []),
  ]) {
    if (
      group.id.trim() === '' ||
      (typeof group.label !== 'function' && group.label.trim() === '')
    ) {
      throw new TypeError(
        'Workbench menu groups require a non-empty ID and label',
      )
    }
    const merged = groups.get(group.id) ?? { ...group, items: [] }
    merged.label = group.label
    groups.set(group.id, merged)
    for (const item of group.items) {
      const resolved = resolveItem(item)
      if (resolved) merged.items.push(resolved)
    }
  }
  return [...groups.values()]
    .map((group) => ({ ...group, items: trimSeparators(group.items) }))
    .filter(({ items }) => items.length > 0)
}

function value<T>(input: CadMenuValue<T>, context: CadMenuContext): T {
  return typeof input === 'function'
    ? (input as (context: CadMenuContext) => T)(context)
    : input
}

type MenuButton = HTMLElementTagNameMap['wa-button']
type MenuItem = HTMLElementTagNameMap['wa-dropdown-item']
type MenuTrigger = MenuButton | MenuItem

interface Disclosure {
  trigger: MenuTrigger
  panel: HTMLDivElement
  parent?: Disclosure
  rows: MenuItem[]
  refresh(): void
}

/** @internal Mounts the workbench's disclosure buttons. */
export function renderCadWorkbenchMenu(
  root: HTMLElement,
  canvas: CadCanvas,
  options: CadWorkbenchMenuOptions,
  report: (error: unknown) => void,
  locale: CadWorkbenchLocale = 'en',
  isModuleEnabled?: (module: CadWorkbenchModule) => boolean,
  openDimensionStyles?: () => void,
): { refresh(): void; destroy(): void } {
  const doc = root.ownerDocument
  const fileInput = doc.createElement('input')
  fileInput.type = 'file'
  fileInput.accept = '.json,application/json'
  fileInput.hidden = true
  let disposed = false
  const open: Disclosure[] = []
  const listeners = new AbortController()
  const { signal } = listeners
  const reportIfMounted = (error: unknown) => {
    if (!disposed) report(error)
  }
  const zh = locale === 'zh-CN'
  const settings = doc.createElement('div')
  const settingsForm = doc.createElement('form')
  const settingsTitle = doc.createElement('h2')
  do {
    settings.id = `cad-workbench-lineweight-settings-${++nextPanelId}`
    settingsTitle.id = `${settings.id}-title`
  } while (
    doc.getElementById(settings.id) ||
    doc.getElementById(settingsTitle.id)
  )
  settings.hidden = true
  settings.className =
    'cad-workbench-menu-panel cad-workbench-lineweight-settings'
  settings.setAttribute('role', 'dialog')
  settings.setAttribute('aria-labelledby', settingsTitle.id)
  settingsTitle.textContent = zh ? '线宽设置' : 'Lineweight Settings'
  settingsForm.noValidate = true
  const visible = doc.createElement('wa-checkbox')
  visible.size = 's'
  visible.name = 'visible'
  visible.textContent = zh ? '显示线宽' : 'Show Lineweights'
  function numberField(name: string, text: string) {
    const input = workbenchInput(doc)
    input.type = 'number'
    input.name = name
    input.step = 'any'
    input.min = 0
    input.required = true
    input.label = text
    settingsForm.append(input)
    return input
  }
  settingsForm.append(visible)
  const weight = numberField(
    'defaultLayerWeight',
    zh ? '默认图层线宽（毫米）' : 'Default Layer Lineweight (mm)',
  )
  const scale = numberField('scale', zh ? '显示比例' : 'Display Scale')
  const validation = doc.createElement('p')
  validation.id = `${settings.id}-error`
  validation.setAttribute('role', 'alert')
  const actions = doc.createElement('div')
  actions.className = 'cad-workbench-lineweight-actions'
  const cancel = workbenchButton(doc, 'outlined')
  cancel.textContent = zh ? '取消' : 'Cancel'
  const apply = workbenchButton(doc, 'outlined')
  apply.type = 'submit'
  apply.variant = 'brand'
  apply.textContent = zh ? '应用' : 'Apply'
  actions.append(cancel, apply)
  settingsForm.append(validation, actions)
  settings.append(settingsTitle, settingsForm)
  let settingsAnchor: MenuTrigger | undefined
  function clearValidation(): void {
    validation.textContent = ''
    for (const input of [weight, scale]) {
      input.removeAttribute('aria-invalid')
      input.hint = ''
    }
  }
  function closeSettings(restore = false): void {
    const anchor = settingsAnchor
    settingsAnchor = undefined
    settings.hidden = true
    if (restore) anchor?.focus({ preventScroll: true })
  }
  const openLineWeightSettings: CadMenuItem['action'] = ({ originalEvent }) => {
    const opener = originalEvent.currentTarget as MenuItem
    const menu = topMenus.find(({ panel }) => panel.contains(opener))
    if (!menu) return
    const current = canvas.getLineWeightSettings()
    clearValidation()
    visible.checked = current.visible
    weight.value = String(current.defaultLayerWeight)
    scale.value = String(current.scale)
    settingsAnchor = menu.trigger
    settings.hidden = false
    positionPanels()
    void visible.updateComplete.then(() => {
      if (!disposed && !settings.hidden) {
        positionPanels()
        visible.focus({ preventScroll: true })
      }
    })
  }
  settingsForm.addEventListener('input', clearValidation, { signal })
  settingsForm.addEventListener(
    'submit',
    (event) => {
      event.preventDefault()
      if (disposed || settings.hidden) return
      const defaultLayerWeight = weight.input.valueAsNumber
      const displayScale = scale.input.valueAsNumber
      clearValidation()
      const invalid =
        !Number.isFinite(defaultLayerWeight) || defaultLayerWeight < 0
          ? weight
          : !Number.isFinite(displayScale) || displayScale <= 0
            ? scale
            : undefined
      if (invalid) {
        invalid.setAttribute('aria-invalid', 'true')
        const errorText =
          invalid === weight
            ? zh
              ? '请输入大于或等于 0 的线宽。'
              : 'Enter a lineweight of 0 or greater.'
            : zh
              ? '请输入大于 0 的显示比例。'
              : 'Enter a display scale greater than 0.'
        invalid.hint = errorText
        validation.textContent = errorText
        void invalid.updateComplete.then(() => {
          if (!disposed && !settings.hidden) positionPanels()
        })
        invalid.focus()
        return
      }
      try {
        canvas.setLineWeightSettings({
          visible: visible.checked,
          defaultLayerWeight,
          scale: displayScale,
        })
        closeSettings(true)
      } catch (error) {
        reportIfMounted(error)
      }
    },
    { signal },
  )
  cancel.addEventListener('click', () => closeSettings(true), { signal })
  for (const input of [weight, scale]) {
    input.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229)
          return
        event.preventDefault()
        settingsForm.requestSubmit()
      },
      { signal },
    )
  }

  function download(href: string, extension: string): void {
    const drawingNumber = canvas.getDocumentProperties().drawingNumber
    const name =
      typeof drawingNumber === 'string'
        ? drawingNumber.replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '')
        : ''
    const anchor = doc.createElement('a')
    anchor.href = href
    anchor.download = `${name || 'drawing'}.${extension}`
    anchor.hidden = true
    root.append(anchor)
    try {
      anchor.click()
    } finally {
      anchor.remove()
    }
  }
  const groups = resolveCadWorkbenchMenus(
    options,
    {
      openJson: () => fileInput.click(),
      saveJson: () => {
        const url = URL.createObjectURL(
          new Blob([canvas.exportToJson()], { type: 'application/json' }),
        )
        try {
          download(url, 'json')
        } finally {
          // The browser may still need the Blob after the initiating click returns.
          setTimeout(() => URL.revokeObjectURL(url), 60_000)
        }
      },
      savePng: () => download(canvas.toDataURL({ type: 'image/png' }), 'png'),
      openLineWeightSettings,
      openDimensionStyles,
    },
    locale,
    isModuleEnabled,
    doc.defaultView?.navigator.platform,
  )

  const context = (): CadMenuContext => ({
    canvas,
    selectedIds: canvas.getSelectedIds(),
    locale,
  })
  let hover: ReturnType<typeof setTimeout> | undefined
  function cancelHover(): void {
    if (hover !== undefined) clearTimeout(hover)
    hover = undefined
  }
  function triggerAria(
    trigger: MenuTrigger,
    name: `aria-${string}`,
    value: string,
  ) {
    if (trigger.tagName === 'WA-BUTTON')
      setWorkbenchButtonAria(trigger as MenuButton, name, value)
    else trigger.setAttribute(name, value)
  }
  const activeElement = () =>
    (root.getRootNode() as Document | ShadowRoot).activeElement
  function closeFrom(level: number, restore = false): void {
    cancelHover()
    const closing = open.splice(level)
    for (const { trigger, panel } of closing) {
      triggerAria(trigger, 'aria-expanded', 'false')
      panel.hidden = true
    }
    if (restore) closing[0]?.trigger.focus({ preventScroll: true })
  }
  function positionPanels(): void {
    const panels: readonly Pick<Disclosure, 'trigger' | 'panel' | 'parent'>[] =
      settingsAnchor ? [{ trigger: settingsAnchor, panel: settings }] : open
    if (!panels.length) return
    const nav = root.getBoundingClientRect()
    const shell = root.closest('.cad-workbench-shell')?.getBoundingClientRect()
    const left = Math.max(0, nav.left)
    const right = Math.min(doc.documentElement.clientWidth, nav.right)
    const top = Math.max(0, shell?.top ?? 0)
    const bottom = Math.min(
      doc.documentElement.clientHeight,
      shell?.bottom ?? Infinity,
    )
    if (right <= left || bottom <= top) return
    for (const [level, { panel, parent, trigger }] of panels.entries()) {
      const anchor = trigger.getBoundingClientRect()
      const bounds = parent?.panel.getBoundingClientRect()
      if (
        bounds &&
        (anchor.bottom <= bounds.top || anchor.top >= bounds.bottom)
      ) {
        closeFrom(
          level,
          open
            .slice(level)
            .some(({ panel }) => panel.contains(activeElement())),
        )
        break
      }
      panel.style.boxSizing = 'border-box'
      panel.style.minWidth = ''
      panel.style.maxWidth = ''
      let size = panel.getBoundingClientRect()
      if (size.width > right - left) {
        panel.style.minWidth = '0'
        panel.style.maxWidth = `${right - left}px`
        size = panel.getBoundingClientRect()
      }
      let x = anchor.left + (bounds ? 8 : 0)
      let y = anchor.bottom
      let availableHeight = bottom - top
      let flip = false
      if (bounds && bounds.right + size.width <= right) {
        x = bounds.right - 1
        y = anchor.top
      } else if (bounds && bounds.left - size.width >= left) {
        x = bounds.left - size.width + 1
        y = anchor.top
      } else {
        // If neither side fits, place the flyout above or below the trigger.
        const below = bottom - anchor.bottom
        const above = anchor.top - top
        // Read the scrollable height without expanding the panel temporarily:
        // expanding it on every scroll would reset the scrolling position.
        const contentHeight =
          panel.scrollHeight + size.height - panel.clientHeight
        flip = contentHeight > below && above > below
        availableHeight = Math.max(0, flip ? above : below)
      }
      panel.style.maxHeight = `${availableHeight}px`
      size = panel.getBoundingClientRect()
      if (flip) y = anchor.top - size.height
      panel.style.left = `${Math.max(left, Math.min(x, right - size.width)) - nav.left - root.clientLeft}px`
      panel.style.top = `${Math.max(top, Math.min(y, bottom - size.height)) - nav.top - root.clientTop}px`
    }
  }
  function focusItem(
    menu: Disclosure,
    direction: 'first' | 'last' | 'next' | 'prev',
  ): void {
    const rows = menu.rows.filter((row) => !row.hidden)
    if (!rows.length) {
      menu.trigger.focus({ preventScroll: true })
      return
    }
    const current = rows.findIndex((row) => row === activeElement())
    let index = 0
    if (direction === 'last' || (direction === 'prev' && current < 0))
      index = rows.length - 1
    else if (direction === 'next') index = (current + 1) % rows.length
    else if (direction === 'prev')
      index = (current - 1 + rows.length) % rows.length
    rows[index]?.focus()
  }
  function show(menu: Disclosure, focus?: 'first' | 'last'): void {
    closeSettings()
    const level = menu.parent ? open.indexOf(menu.parent) + 1 : 0
    if (menu.parent && level === 0) return
    if (open[level] !== menu) {
      closeFrom(level)
      menu.refresh()
      if (disposed || !menu.rows.some((row) => !row.hidden)) return
      open.push(menu)
      menu.panel.hidden = false
      triggerAria(menu.trigger, 'aria-expanded', 'true')
      positionPanels()
    }
    if (focus) focusItem(menu, focus)
  }
  function refreshOpen(): void {
    for (const menu of [...open]) {
      if (!open.includes(menu)) break
      menu.refresh()
      if (!menu.rows.some((row) => !row.hidden)) {
        const level = open.indexOf(menu)
        if (level >= 0) closeFrom(level, true)
        break
      }
    }
    positionPanels()
  }

  const groupsFragment = doc.createDocumentFragment()
  const panelsFragment = doc.createDocumentFragment()
  const mounted: HTMLElement[] = []
  const topMenus: Disclosure[] = []
  // Keep our sibling flyouts: WA dropdown positioning uses viewport bounds rather
  // than the CAD shell, and its selection event doesn't retain the real MouseEvent.
  const submenus = new Map<MenuItem, Disclosure>()
  function buildPanel(
    groupId: string,
    trigger: MenuTrigger,
    entries: readonly CadMenuEntry[],
    parent?: Disclosure,
  ): Disclosure {
    const panel = doc.createElement('div')
    panel.className = `cad-workbench-menu-panel${parent ? ' cad-workbench-menu-flyout' : ''}`
    panel.dataset.menuGroup = groupId
    do {
      panel.id = `cad-workbench-menu-panel-${++nextPanelId}`
      trigger.id = `cad-workbench-menu-trigger-${nextPanelId}`
    } while (doc.getElementById(panel.id) || doc.getElementById(trigger.id))
    panel.hidden = true
    panel.setAttribute('role', 'menu')
    panel.setAttribute('aria-labelledby', trigger.id)
    triggerAria(trigger, 'aria-controls', panel.id)
    triggerAria(trigger, 'aria-haspopup', 'menu')
    triggerAria(trigger, 'aria-expanded', 'false')
    const rows: {
      entry: Exclude<CadMenuEntry, { type: 'separator' }>
      button: MenuItem
      label: HTMLElement
    }[] = []
    const menu: Disclosure = {
      trigger,
      panel,
      parent,
      rows: [],
      refresh() {
        const state = context()
        for (const { entry, button, label } of rows) {
          const focused = activeElement() === button
          try {
            button.hidden = !value(entry.visible ?? true, state)
            if (!button.hidden) {
              label.textContent = value(entry.label, state)
              button.disabled = value(entry.disabled ?? false, state)
              if (entry.type !== 'submenu' && entry.checked !== undefined)
                button.checked = value(entry.checked, state)
            }
          } catch (error) {
            button.hidden = true
            reportIfMounted(error)
          }
          const child = submenus.get(button)
          if (
            child &&
            open.includes(child) &&
            (button.hidden || button.disabled)
          ) {
            const level = open.indexOf(child)
            const childFocused = open
              .slice(level)
              .some(({ panel }) => panel.contains(activeElement()))
            closeFrom(level, childFocused && !button.hidden)
            if (childFocused && button.hidden) focusItem(menu, 'first')
          }
          if (focused && button.hidden) focusItem(menu, 'first')
        }
        let hasRow = false
        let separator: HTMLElement | undefined
        for (const node of panel.children) {
          const child = node as HTMLElement
          if (child.localName === 'wa-divider') {
            child.hidden = true
            separator = child
          } else if (!child.hidden) {
            if (hasRow && separator) separator.hidden = false
            hasRow = true
            separator = undefined
          }
        }
      },
    }
    // Sibling panels let a flyout cross the scrolling parent's bounds.
    panelsFragment.append(panel)
    mounted.push(panel)
    for (const entry of entries) {
      if (entry.type === 'separator') {
        const separator = doc.createElement('wa-divider')
        separator.className = 'cad-workbench-menu-separator'
        separator.setAttribute('role', 'separator')
        panel.append(separator)
        continue
      }
      const button = doc.createElement('wa-dropdown-item')
      button.size = 's'
      button.tabIndex = -1
      button.className = 'cad-workbench-menu-item'
      button.dataset.menuItem = entry.id
      button.type =
        entry.type !== 'submenu' && entry.checked !== undefined
          ? 'checkbox'
          : 'normal'
      if (entry.type !== 'submenu' && entry.action === openLineWeightSettings) {
        button.setAttribute('aria-haspopup', 'dialog')
        button.setAttribute('aria-controls', settings.id)
      }
      if (entry.type !== 'submenu' && entry.action === openDimensionStyles) {
        button.setAttribute('aria-haspopup', 'dialog')
      }
      const icon = doc.createElement('span')
      icon.slot = 'icon'
      icon.className = 'cad-workbench-menu-icon'
      icon.setAttribute('aria-hidden', 'true')
      const svg =
        entry.icon === undefined
          ? undefined
          : createCadMenuIcon(doc, entry.icon)
      if (svg) icon.append(svg)
      if (button.type === 'checkbox') {
        const check = createCadMenuIcon(doc, 'check')!
        check.classList.add('cad-workbench-menu-check')
        icon.append(check)
      }
      const label = doc.createElement('span')
      label.className = 'cad-workbench-menu-label'
      button.append(icon, label)
      if (entry.type === 'submenu') {
        button.classList.add('cad-workbench-menu-submenu')
        const arrow = doc.createElement('span')
        arrow.slot = 'details'
        arrow.className = 'cad-workbench-menu-arrow'
        arrow.setAttribute('aria-hidden', 'true')
        arrow.textContent = '›'
        button.append(arrow)
        submenus.set(button, buildPanel(groupId, button, entry.items, menu))
      } else if (entry.shortcut) {
        const shortcut = doc.createElement('span')
        shortcut.slot = 'details'
        shortcut.className = 'cad-workbench-menu-shortcut'
        shortcut.setAttribute('aria-hidden', 'true')
        shortcut.textContent = entry.shortcut
        button.append(shortcut)
      }
      button.addEventListener(
        'pointerenter',
        (event) => {
          if (event.pointerType !== 'mouse' && event.pointerType !== 'pen')
            return
          cancelHover()
          hover = setTimeout(() => {
            const level = open.indexOf(menu)
            if (level < 0 || !button.matches(':hover')) return
            const childFocused = open
              .slice(level + 1)
              .some(({ panel }) => panel.contains(activeElement()))
            if (childFocused) button.focus({ preventScroll: true })
            const child = submenus.get(button)
            if (child && !button.disabled) show(child)
            else closeFrom(level + 1)
          }, 140)
        },
        { signal },
      )
      button.addEventListener(
        'click',
        (originalEvent) => {
          if (
            disposed ||
            !open.includes(menu) ||
            button.hidden ||
            button.disabled
          )
            return
          if (entry.type === 'submenu') {
            const child = submenus.get(button)
            if (child)
              show(child, originalEvent.detail === 0 ? 'first' : undefined)
            return
          }
          if (entry.checked === undefined) closeFrom(0, true)
          try {
            Promise.resolve(entry.action({ ...context(), originalEvent }))
              .then(refreshOpen)
              .catch(reportIfMounted)
          } catch (error) {
            reportIfMounted(error)
          }
        },
        { signal },
      )
      panel.append(button)
      menu.rows.push(button)
      rows.push({ entry, button, label })
    }
    panel.addEventListener('pointerenter', cancelHover, { signal })
    return menu
  }

  for (const definition of groups) {
    let label: string
    try {
      label = value(definition.label, context())
      if (typeof label !== 'string' || label.trim() === '')
        throw new TypeError('Workbench menu groups require a non-empty label')
    } catch (error) {
      reportIfMounted(error)
      continue
    }
    const group = doc.createElement('div')
    group.className = 'cad-workbench-menu-group'
    group.dataset.menuGroup = definition.id
    const trigger = workbenchButton(doc)
    trigger.className = 'cad-workbench-menu-trigger'
    trigger.textContent = label
    const menu = buildPanel(definition.id, trigger, definition.items)
    topMenus.push(menu)
    trigger.addEventListener(
      'click',
      (event) => {
        if (open[0] === menu) closeFrom(0, true)
        else show(menu, event.detail === 0 ? 'first' : undefined)
      },
      { signal },
    )
    group.append(trigger)
    groupsFragment.append(group)
    mounted.push(group)
  }

  function dismissFromOutside(event: Event): void {
    const path = event.composedPath()
    if (settingsAnchor && !path.includes(settings)) closeSettings()
    if (open.length && !path.includes(root)) closeFrom(0)
  }
  doc.addEventListener('pointerdown', dismissFromOutside, {
    capture: true,
    signal,
  })
  doc.addEventListener('focusin', dismissFromOutside, { signal })
  root.addEventListener(
    'keydown',
    (event) => {
      if (settingsAnchor && event.composedPath().includes(settings)) {
        if (
          event.key === 'Escape' &&
          !event.isComposing &&
          !event.defaultPrevented
        ) {
          event.preventDefault()
          closeSettings(true)
        }
        event.stopPropagation()
        return
      }
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return
      const active = activeElement()
      const top = topMenus.find((menu) => menu.trigger === active)
      const current = open.find((menu) => menu.panel.contains(active))
      const submenu = current?.rows.find(
        (row) => row === active && !row.disabled,
      )
      const child = submenu && submenus.get(submenu)
      if (event.key === 'Tab' && open.length) {
        closeFrom(0, true)
        return // Let Tab leave the command list using normal focus order.
      }
      if (
        current &&
        current.rows.includes(active as MenuItem) &&
        (event.key === 'Enter' || event.key === ' ')
      ) {
        if (submenu && !event.repeat) submenu.click()
      } else if (event.key === 'Escape' && open.length) {
        closeFrom(current ? open.indexOf(current) : 0, true)
      } else if (
        top &&
        (event.key === 'ArrowDown' || event.key === 'ArrowUp')
      ) {
        show(top, event.key === 'ArrowDown' ? 'first' : 'last')
      } else if (current && event.key === 'ArrowRight' && child) {
        show(child, 'first')
      } else if (current?.parent && event.key === 'ArrowLeft') {
        closeFrom(open.indexOf(current), true)
      } else if (
        current &&
        ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)
      ) {
        closeFrom(open.indexOf(current) + 1)
        focusItem(
          current,
          event.key === 'ArrowDown'
            ? 'next'
            : event.key === 'ArrowUp'
              ? 'prev'
              : event.key === 'Home'
                ? 'first'
                : 'last',
        )
      } else if (
        (top || (current && !current.parent)) &&
        (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
      ) {
        const index = topMenus.findIndex((menu) => menu === (top ?? current))
        const delta = event.key === 'ArrowRight' ? 1 : -1
        const next =
          topMenus[(index + delta + topMenus.length) % topMenus.length]
        if (next) {
          next.trigger.focus({ preventScroll: true })
          if (open.length) show(next, current ? 'first' : undefined)
        }
      } else if (current && event.key.length === 1 && event.key.trim()) {
        const rows = current.rows.filter((row) => !row.hidden)
        const index = rows.findIndex((row) => row === active) + 1
        const ordered = [...rows.slice(index), ...rows.slice(0, index)]
        const match = ordered.find((row) =>
          row
            .querySelector('.cad-workbench-menu-label')
            ?.textContent.trim()
            .toLocaleLowerCase(locale)
            .startsWith(event.key.toLocaleLowerCase(locale)),
        )
        if (!match) return
        closeFrom(open.indexOf(current) + 1)
        match.focus()
      } else return
      cancelHover()
      event.preventDefault()
      event.stopPropagation()
    },
    { signal },
  )
  fileInput.addEventListener(
    'change',
    () => {
      const file = fileInput.files?.[0]
      fileInput.value = ''
      if (!file) return
      void file
        .text()
        .then((json) => {
          if (disposed) return
          const drawing = parseCadDocument(json)
          if (
            doc.defaultView?.confirm(
              locale === 'zh-CN'
                ? `导入“${file.name}”并替换当前图纸？`
                : `Import “${file.name}” and replace the current drawing?`,
            ) &&
            !disposed
          ) {
            canvas.importDocument(drawing)
          }
        })
        .catch(reportIfMounted)
    },
    { signal },
  )

  const events = [
    'selectionChange',
    'clipboardChange',
    'viewportChange',
    'entitiesChange',
    'layersChange',
    'draftingChange',
    'documentChange',
    'historyChange',
  ] as const
  const unsubscribe = events.map((event) => canvas.on(event, refreshOpen))
  const sizing = new ResizeObserver(positionPanels)
  sizing.observe(root)
  doc.defaultView?.addEventListener('resize', positionPanels, { signal })
  doc.addEventListener('scroll', positionPanels, {
    capture: true,
    passive: true,
    signal,
  })
  root.classList.add('cad-workbench-menu')
  root.append(groupsFragment, panelsFragment, fileInput, settings)
  function destroy() {
    if (disposed) return
    disposed = true
    closeFrom(0)
    closeSettings()
    listeners.abort()
    sizing.disconnect()
    for (const dispose of unsubscribe) dispose()
    for (const group of mounted) group.remove()
    fileInput.remove()
    settings.remove()
    root.classList.remove('cad-workbench-menu')
  }
  return { refresh: refreshOpen, destroy }
}
