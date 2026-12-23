import type { CadCanvas } from './CadCanvas'
import {
  CAD_BUILT_IN_ACTION_SHORTCUTS,
  getCadSelectableEntityIds,
} from './defaultActions'
import type { CadPoint, CadScreenPoint } from './types'

/**
 * Information about the pointer position and, when applicable, the entity when
 * a context menu opens. `entity` and `entityId` are `undefined` for a menu
 * opened on blank canvas space. All coordinates are in CAD units; `screenPoint`
 * is relative to the canvas host.
 */
export interface CadContextMenuContext {
  canvas: CadCanvas
  /** A snapshot of the hit entity, or `undefined` when opened on blank canvas space. */
  entity?: import('./entities/CadEntity').CadEntity
  /** Id of the hit entity, or `undefined` when opened on blank canvas space. */
  entityId?: string
  point: CadPoint
  screenPoint: CadScreenPoint
  originalEvent: MouseEvent
  /**
   * The effective action targets: the selection when the entity is selected,
   * otherwise its whole group/block instance. On blank canvas space this is the
   * current selection (possibly empty).
   */
  targetIds: string[]
  selectedIds: string[]
}

/** Passed to a button's `action`. The menu is already closed when the action runs. */
export interface CadContextMenuActionContext extends CadContextMenuContext {
  /** No-op when the menu has already closed. */
  close(): void
}

export type CadContextMenuLabel =
  string | ((context: CadContextMenuContext) => string)
export type CadContextMenuPredicate =
  boolean | ((context: CadContextMenuContext) => boolean)

export interface CadContextMenuButton {
  /** Unique across built-in and custom buttons. Built-in ids are reserved. */
  id: string
  /** Static text, or a function evaluated when the menu opens. */
  label: CadContextMenuLabel
  icon?: string
  shortcut?: string
  danger?: boolean
  disabled?: CadContextMenuPredicate
  /** Whether to show this button. Only `true` shows it; evaluated on every open. Defaults to showing the button. */
  visible?: CadContextMenuPredicate
  /** Legacy inverse visibility switch: `true` hides the button. Evaluated on every open. */
  hidden?: CadContextMenuPredicate
  /** Leaf buttons require an action. */
  action?: (context: CadContextMenuActionContext) => void | Promise<void>
  /** A nested menu. A button cannot define both `action` and `children`. */
  children?: readonly CadContextMenuItem[]
}

export interface CadContextMenuSeparator {
  type: 'separator'
}

export type CadContextMenuItem = CadContextMenuButton | CadContextMenuSeparator

export interface CadRegisterContextMenuButtonOptions {
  /** Register inside this custom submenu button. */
  parentId?: string
  /** Insert before this sibling button id. */
  before?: string
  /** Insert after this sibling button id. */
  after?: string
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export const isCadContextMenuSeparator = (
  item: CadContextMenuItem,
): item is CadContextMenuSeparator =>
  'type' in item && item.type === 'separator'

/** Ids owned by the built-in menu. Custom buttons may not replace them. */
const RESERVED_MENU_IDS = [
  'copy',
  'paste',
  'delete',
  'group',
  'group-create',
  'group-remove',
  'group-select',
  'block-explode',
  'select-all',
  'clear-selection',
] as const

/** Whether an id belongs to the built-in menu and can't be reused by custom buttons. */
export function isReservedCadContextMenuId(id: string): boolean {
  return (RESERVED_MENU_IDS as readonly string[]).includes(id)
}

function readMenuId(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new TypeError(`${label} must be a non-empty string`)
  }
  return value.trim()
}

function readOptionalAnchor(value: unknown, label: string): string | undefined {
  if (value === undefined) return undefined
  return readMenuId(value, label)
}

function readFlag(
  value: unknown,
  label: string,
): CadContextMenuPredicate | undefined {
  if (value === undefined) return undefined
  if (typeof value === 'function')
    return value as (context: CadContextMenuContext) => boolean
  if (typeof value === 'boolean') return value
  throw new TypeError(`${label} must be a boolean or a predicate function`)
}

function cloneMenuButton(
  value: unknown,
  ids: Set<string>,
  stack: WeakSet<object>,
): CadContextMenuButton {
  if (!isRecord(value))
    throw new TypeError('Context menu button must be an object')
  if (stack.has(value))
    throw new TypeError('Context menu buttons cannot contain cycles')
  stack.add(value)
  try {
    const id = readMenuId(value.id, 'Context menu button id')
    if ((RESERVED_MENU_IDS as readonly string[]).includes(id)) {
      throw new RangeError(
        `Context menu button id "${id}" is reserved for the built-in menu`,
      )
    }
    if (ids.has(id))
      throw new RangeError(`Context menu button id "${id}" already exists`)
    ids.add(id)

    const label = value.label
    if (
      !(typeof label === 'string' && label.trim().length > 0) &&
      typeof label !== 'function'
    ) {
      throw new TypeError(
        `Context menu button "${id}" label must be a non-empty string or a function`,
      )
    }
    for (const key of ['icon', 'shortcut'] as const) {
      if (value[key] !== undefined && typeof value[key] !== 'string') {
        throw new TypeError(
          `Context menu button "${id}" ${key} must be a string`,
        )
      }
    }
    if (value.danger !== undefined && typeof value.danger !== 'boolean') {
      throw new TypeError(
        `Context menu button "${id}" danger must be a boolean`,
      )
    }
    const disabled = readFlag(
      value.disabled,
      `Context menu button "${id}" disabled`,
    )
    const hidden = readFlag(value.hidden, `Context menu button "${id}" hidden`)
    const visible = readFlag(
      value.visible,
      `Context menu button "${id}" visible`,
    )

    const button: CadContextMenuButton = {
      id,
      label: label as CadContextMenuLabel,
      ...(value.icon !== undefined ? { icon: value.icon as string } : {}),
      ...(value.shortcut !== undefined
        ? { shortcut: value.shortcut as string }
        : {}),
      ...(value.danger !== undefined
        ? { danger: value.danger as boolean }
        : {}),
      ...(disabled !== undefined ? { disabled } : {}),
      ...(hidden !== undefined ? { hidden } : {}),
      ...(visible !== undefined ? { visible } : {}),
    }

    if (value.children !== undefined) {
      if (value.action !== undefined) {
        throw new TypeError(
          `Context menu button "${id}" cannot define both children and action`,
        )
      }
      if (!Array.isArray(value.children)) {
        throw new TypeError(
          `Context menu button "${id}" children must be an array`,
        )
      }
      const children: CadContextMenuItem[] = []
      for (const child of value.children) {
        children.push(cloneMenuItem(child, ids, stack))
      }
      button.children = children
    } else if (typeof value.action === 'function') {
      button.action = value.action as CadContextMenuButton['action']
    } else {
      throw new TypeError(
        `Context menu button "${id}" requires an action or children`,
      )
    }
    return button
  } finally {
    stack.delete(value)
  }
}

function cloneMenuItem(
  value: unknown,
  ids: Set<string>,
  stack: WeakSet<object>,
): CadContextMenuItem {
  if (!isRecord(value))
    throw new TypeError('Context menu item must be an object')
  if (value.type === 'separator') return { type: 'separator' }
  if (value.type !== undefined) {
    throw new TypeError(
      'Context menu item type must be "separator" when provided',
    )
  }
  return cloneMenuButton(value, ids, stack)
}

function collectMenuIds(
  items: readonly CadContextMenuItem[],
  ids: Set<string>,
): void {
  for (const item of items) {
    if (isCadContextMenuSeparator(item)) continue
    ids.add(item.id)
    if (item.children !== undefined) collectMenuIds(item.children, ids)
  }
}

function findMenuButton(
  items: readonly CadContextMenuItem[],
  id: string,
): CadContextMenuButton | undefined {
  for (const item of items) {
    if (isCadContextMenuSeparator(item)) continue
    if (item.id === id) return item
    if (item.children !== undefined) {
      const child = findMenuButton(item.children, id)
      if (child !== undefined) return child
    }
  }
  return undefined
}

/**
 * Owns the custom context-menu buttons of one CadCanvas. Registrations are
 * validated and cloned, so later edits to the caller's object have no effect.
 */
export class CadContextMenuRegistry {
  private readonly roots: CadContextMenuButton[] = []

  register(
    input: CadContextMenuButton,
    options: CadRegisterContextMenuButtonOptions = {},
  ): () => boolean {
    if (!isRecord(options))
      throw new TypeError('Context menu registration options must be an object')
    const parentId = readOptionalAnchor(
      options.parentId,
      'Context menu parentId',
    )
    const before = readOptionalAnchor(options.before, 'Context menu before')
    const after = readOptionalAnchor(options.after, 'Context menu after')
    if (before !== undefined && after !== undefined) {
      throw new TypeError(
        'Context menu registration accepts either before or after, not both',
      )
    }

    const ids = new Set<string>(RESERVED_MENU_IDS)
    collectMenuIds(this.roots, ids)
    const button = cloneMenuButton(input, ids, new WeakSet())

    let siblings: CadContextMenuItem[]
    if (parentId !== undefined) {
      const parent = findMenuButton(this.roots, parentId)
      if (parent === undefined)
        throw new RangeError(`Unknown context menu parent "${parentId}"`)
      if (parent.children === undefined) {
        throw new RangeError(
          `Context menu button "${parentId}" is not a submenu`,
        )
      }
      siblings = parent.children as CadContextMenuItem[]
    } else {
      siblings = this.roots as CadContextMenuItem[]
    }

    const anchorId = before ?? after
    if (anchorId === undefined) {
      siblings.push(button)
    } else {
      const index = siblings.findIndex(
        (item) => !isCadContextMenuSeparator(item) && item.id === anchorId,
      )
      if (index < 0)
        throw new RangeError(`Unknown context menu button "${anchorId}"`)
      siblings.splice(before !== undefined ? index : index + 1, 0, button)
    }

    return () =>
      // A stale disposer must not remove a newer registration that reuses the id.
      this.removeMatching((candidate) => candidate === button)
  }

  unregister(id: string): boolean {
    if (typeof id !== 'string' || id.trim().length === 0) return false
    const targetId = id.trim()
    return this.removeMatching((button) => button.id === targetId)
  }

  private removeMatching(
    matches: (button: CadContextMenuButton) => boolean,
  ): boolean {
    const removeFrom = (items: CadContextMenuItem[]): boolean => {
      for (let index = items.length - 1; index >= 0; index -= 1) {
        const item = items[index]
        if (item === undefined || isCadContextMenuSeparator(item)) continue
        if (matches(item)) {
          items.splice(index, 1)
          return true
        }
        if (
          item.children !== undefined &&
          removeFrom(item.children as CadContextMenuItem[])
        ) {
          return true
        }
      }
      return false
    }
    return removeFrom(this.roots as CadContextMenuItem[])
  }

  list(): readonly CadContextMenuButton[] {
    return this.roots
  }

  /** All registered button ids, including nested submenu items. */
  listIds(): string[] {
    const ids = new Set<string>()
    collectMenuIds(this.roots, ids)
    return [...ids]
  }
}

function evaluateFlag(
  flag: CadContextMenuPredicate | undefined,
  context: CadContextMenuContext,
): boolean {
  if (flag === undefined) return false
  return typeof flag === 'function' ? flag(context) === true : flag
}

interface ResolvedButton {
  kind: 'button'
  button: CadContextMenuButton
  label: string
  disabled: boolean
  items: ResolvedItem[] | undefined
}

interface ResolvedSeparator {
  kind: 'separator'
}

type ResolvedItem = ResolvedButton | ResolvedSeparator

interface MenuPanel {
  el: HTMLDivElement
  items: ResolvedItem[]
  trigger: HTMLButtonElement | null
  parent: MenuPanel | null
  entries: Map<HTMLButtonElement, ResolvedButton>
}

function resolveMenuItems(
  raw: readonly CadContextMenuItem[],
  context: CadContextMenuContext,
): ResolvedItem[] {
  const resolved: ResolvedItem[] = []
  for (const item of raw) {
    if (isCadContextMenuSeparator(item)) {
      const last = resolved.at(-1)
      if (last !== undefined && last.kind !== 'separator')
        resolved.push({ kind: 'separator' })
      continue
    }
    if (item.visible !== undefined && !evaluateFlag(item.visible, context)) {
      continue
    }
    if (evaluateFlag(item.hidden, context)) continue
    const evaluatedLabel =
      typeof item.label === 'function' ? item.label(context) : item.label
    const label =
      typeof evaluatedLabel === 'string' && evaluatedLabel.trim().length > 0
        ? evaluatedLabel
        : item.id
    let children: ResolvedItem[] | undefined
    if (item.children !== undefined) {
      children = resolveMenuItems(item.children, context)
      if (children.length === 0) continue
    }
    resolved.push({
      kind: 'button',
      button: item,
      label,
      disabled: evaluateFlag(item.disabled, context),
      items: children,
    })
  }
  while (resolved.at(-1)?.kind === 'separator') resolved.pop()
  return resolved
}

/** The slim, serialisable view of a resolved item returned by `resolveCadContextMenuItems`. */
export interface CadResolvedContextMenuItem {
  readonly id: string
  readonly label: string
  readonly icon?: string
  readonly shortcut?: string
  readonly danger: boolean
  readonly disabled: boolean
  readonly items?: readonly CadResolvedContextMenuItem[]
}

function toResolvedContextMenuItem(
  item: ResolvedItem,
): CadResolvedContextMenuItem {
  if (item.kind === 'separator') {
    throw new TypeError('Separators are not resolved context menu items')
  }
  return {
    id: item.button.id,
    label: item.label,
    ...(item.button.icon === undefined ? {} : { icon: item.button.icon }),
    ...(item.button.shortcut === undefined
      ? {}
      : { shortcut: item.button.shortcut }),
    danger: item.button.danger === true,
    disabled: item.disabled,
    ...(item.items === undefined
      ? {}
      : {
          items: item.items
            .filter((child): child is ResolvedButton => child.kind === 'button')
            .map(toResolvedContextMenuItem),
        }),
  }
}

function buildDefaultContextMenuItems(
  context: CadContextMenuContext,
): CadContextMenuItem[] {
  const canvas = context.canvas
  const hasTargets = (): boolean => context.targetIds.length > 0
  const groupIds = (): string[] => {
    const ids = new Set<string>()
    for (const id of context.targetIds) {
      const groupId = canvas.getEntity(id)?.groupId
      if (groupId !== undefined) ids.add(groupId)
    }
    return [...ids]
  }
  const instanceIds = (): string[] => {
    const ids = new Set<string>()
    for (const id of context.targetIds) {
      const instanceId = canvas.getEntity(id)?.blockInstanceId
      if (instanceId !== undefined) ids.add(instanceId)
    }
    return [...ids]
  }
  const canGroup = (): boolean => {
    if (context.targetIds.length < 2) return false
    for (const id of context.targetIds) {
      const entity = canvas.getEntity(id)
      if (
        entity === undefined ||
        entity.groupId !== undefined ||
        entity.blockInstanceId !== undefined
      ) {
        return false
      }
    }
    return true
  }
  const selectableIds = (): string[] => getCadSelectableEntityIds(canvas)
  const allSelectableSelected = (): boolean => {
    const selected = new Set(context.selectedIds)
    return selectableIds().every((id) => selected.has(id))
  }

  return [
    {
      id: 'copy',
      label: '复制',
      icon: '❐',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.copy,
      visible: () => hasTargets(),
      action: (actionContext) => {
        actionContext.canvas.copyEntities(
          actionContext.targetIds,
          actionContext.point,
        )
      },
    },
    {
      id: 'paste',
      label: '粘贴',
      icon: '▤',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.paste,
      visible: () => context.entityId !== undefined || canvas.hasClipboard(),
      disabled: () => !canvas.hasClipboard(),
      action: (actionContext) => {
        actionContext.canvas.pasteEntities(actionContext.point)
      },
    },
    {
      id: 'delete',
      label: '删除',
      icon: '✕',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.delete,
      danger: true,
      visible: () => hasTargets(),
      action: (actionContext) => {
        actionContext.canvas.removeEntities(actionContext.targetIds)
      },
    },
    { type: 'separator' },
    {
      id: 'group',
      label: '组合',
      icon: '▣',
      visible: () => hasTargets(),
      children: [
        {
          id: 'group-create',
          label: '组合所选',
          icon: '＋',
          shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.group,
          disabled: () => !canGroup(),
          action: (actionContext) => {
            actionContext.canvas.group(actionContext.targetIds)
          },
        },
        {
          id: 'group-remove',
          label: '取消组合',
          icon: '－',
          shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.group,
          disabled: () => groupIds().length === 0,
          action: (actionContext) => {
            for (const groupId of groupIds())
              actionContext.canvas.ungroup(groupId)
          },
        },
        {
          id: 'group-select',
          label: '选择整个组合',
          icon: '☑',
          disabled: () => groupIds().length === 0,
          action: (actionContext) => {
            actionContext.canvas.setSelectedIds(actionContext.targetIds)
          },
        },
        { type: 'separator' },
        {
          id: 'block-explode',
          label: '分解块实例',
          icon: '◇',
          disabled: () => instanceIds().length === 0,
          action: (actionContext) => {
            for (const instanceId of instanceIds())
              actionContext.canvas.explodeBlock(instanceId)
          },
        },
      ],
    },
    { type: 'separator' },
    {
      id: 'select-all',
      label: '选择全部',
      icon: '▦',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS['select-all'],
      visible: () => selectableIds().length > 0,
      disabled: allSelectableSelected,
      action: (actionContext) => {
        actionContext.canvas.setSelectedIds(selectableIds())
      },
    },
    {
      id: 'clear-selection',
      label: '取消选中全部',
      icon: '◻',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS['clear-selection'],
      visible: () => context.selectedIds.length > 0,
      action: (actionContext) => {
        actionContext.canvas.clearSelection()
      },
    },
  ]
}

function resolveContextMenuRoot(
  context: CadContextMenuContext,
  customButtons: readonly CadContextMenuButton[],
): ResolvedItem[] {
  const rootItems = resolveMenuItems(
    buildDefaultContextMenuItems(context),
    context,
  )
  const customItems = resolveMenuItems(customButtons, context)
  if (customItems.length > 0) {
    if (rootItems.at(-1)?.kind !== 'separator')
      rootItems.push({ kind: 'separator' })
    rootItems.push(...customItems)
  }
  return rootItems
}

/**
 * Resolves the built-in menu and custom buttons for a context without touching
 * the DOM. Predicates, labels, visibility filters and empty submenus are
 * evaluated against `context`, so an empty result means no menu will open.
 */
export function resolveCadContextMenuItems(
  context: CadContextMenuContext,
  customButtons: readonly CadContextMenuButton[] = [],
): CadResolvedContextMenuItem[] {
  const rootItems = resolveContextMenuRoot(context, customButtons)
  return rootItems
    .filter((item): item is ResolvedButton => item.kind === 'button')
    .map(toResolvedContextMenuItem)
}

const STYLE_ELEMENT_ID = 'cad-canvas-context-menu-styles'
const MENU_STYLE = `
.cad-context-menu {
  position: fixed;
  z-index: 2147483000;
  box-sizing: border-box;
  min-width: 212px;
  max-width: 320px;
  max-height: calc(100vh - 16px);
  overflow-y: auto;
  padding: 6px;
  margin: 0;
  background: #0f1a2b;
  color: #dbe7f5;
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 10px;
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45), 0 4px 14px rgba(0, 0, 0, 0.3);
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  font-size: 13px;
  line-height: 1.2;
  text-align: left;
  outline: none;
}
.cad-context-menu-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  margin: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
  outline: none;
}
.cad-context-menu-item:hover:not(:disabled),
.cad-context-menu-item:focus-visible {
  background: rgba(56, 189, 248, 0.16);
  color: #f8fafc;
}
.cad-context-menu-item:disabled {
  opacity: 0.38;
  cursor: default;
}
.cad-context-menu-item[data-danger="true"]:not(:disabled) {
  color: #fda4af;
}
.cad-context-menu-item[data-danger="true"]:hover:not(:disabled),
.cad-context-menu-item[data-danger="true"]:focus-visible {
  background: rgba(244, 63, 94, 0.16);
  color: #ffe4e6;
}
.cad-context-menu-icon {
  flex: 0 0 18px;
  text-align: center;
  font-size: 13px;
  opacity: 0.85;
}
.cad-context-menu-label {
  flex: 1 1 auto;
  overflow: hidden;
  text-overflow: ellipsis;
}
.cad-context-menu-shortcut {
  flex: 0 0 auto;
  color: #7c8ea6;
  font-size: 11px;
  letter-spacing: 0.02em;
}
.cad-context-menu-arrow {
  flex: 0 0 auto;
  color: #7c8ea6;
  font-size: 11px;
}
.cad-context-menu-separator {
  height: 1px;
  margin: 5px 6px;
  background: rgba(148, 163, 184, 0.16);
}
`

function ensureMenuStyles(): void {
  if (
    typeof document === 'undefined' ||
    document.getElementById(STYLE_ELEMENT_ID) !== null
  )
    return
  const style = document.createElement('style')
  style.id = STYLE_ELEMENT_ID
  style.textContent = MENU_STYLE
  document.head.appendChild(style)
}

/**
 * Renders the entity context menu in a top-layer-like fixed panel on
 * document.body so that it is never clipped by the canvas host.
 */
export class CadContextMenuController {
  private readonly panels: MenuPanel[] = []
  private context: CadContextMenuContext | null = null
  private previousFocus: HTMLElement | null = null
  private opened = false

  /** Whether a menu or one of its submenus is currently shown. */
  get isOpen(): boolean {
    return this.opened
  }
  private documentAbort: AbortController | null = null

  open(
    context: CadContextMenuContext,
    customButtons: readonly CadContextMenuButton[],
  ): boolean {
    if (typeof document === 'undefined') return false
    if (this.opened) this.close(false)
    const rootItems = resolveContextMenuRoot(context, customButtons)
    if (rootItems.length === 0) return false
    ensureMenuStyles()

    this.context = context
    this.previousFocus =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const root = this.createPanel(
      rootItems,
      null,
      null,
      context.entity === undefined ? '画布操作' : '实体操作',
    )
    document.body.appendChild(root.el)
    this.panels.push(root)
    this.positionRoot(
      root.el,
      context.originalEvent.clientX,
      context.originalEvent.clientY,
    )
    this.bindDocument()
    this.opened = true
    this.focusFirstEnabled(root.el)
    return true
  }

  close(restoreFocus = true): void {
    if (!this.opened) return
    this.opened = false
    this.unbindDocument()
    const previous = this.previousFocus
    this.previousFocus = null
    for (const panel of this.panels) panel.el.remove()
    this.panels.length = 0
    this.context = null
    if (restoreFocus && previous !== null && previous.isConnected) {
      previous.focus({ preventScroll: true })
    }
  }

  destroy(): void {
    this.close(false)
  }

  private bindDocument(): void {
    const controller = new AbortController()
    this.documentAbort = controller
    const { signal } = controller
    document.addEventListener('pointerdown', this.onPointerDownOutside, {
      capture: true,
      signal,
    })
    document.addEventListener('keydown', this.onDocumentKeyDown, {
      capture: true,
      signal,
    })
    document.addEventListener('scroll', this.onDocumentScroll, {
      capture: true,
      signal,
    })
    window.addEventListener('resize', this.onWindowResize, { signal })
    window.addEventListener('blur', this.onWindowBlur, { signal })
  }

  private unbindDocument(): void {
    this.documentAbort?.abort()
    this.documentAbort = null
  }

  private readonly onPointerDownOutside = (event: PointerEvent): void => {
    const target = event.target
    if (target instanceof Node && this.isInsideMenu(target)) return
    this.close()
  }

  private readonly onDocumentScroll = (event: Event): void => {
    const target = event.target
    if (target instanceof Node && this.isInsideMenu(target)) return
    this.close()
  }

  private readonly onWindowResize = (): void => {
    this.close()
  }

  private readonly onWindowBlur = (): void => {
    this.close(false)
  }

  private readonly onDocumentKeyDown = (event: KeyboardEvent): void => {
    if (!this.opened) return
    const focused = document.activeElement
    const activeButton =
      focused instanceof HTMLButtonElement &&
      focused.closest('.cad-context-menu') !== null
        ? focused
        : null
    const panel =
      activeButton !== null
        ? this.panels.find((candidate) => candidate.el.contains(activeButton))
        : undefined
    const targetPanel = panel ?? this.panels.at(-1)
    if (targetPanel === undefined) return

    const buttons = this.enabledButtons(targetPanel.el)
    const index = activeButton === null ? -1 : buttons.indexOf(activeButton)
    const consume = (): void => {
      event.preventDefault()
      event.stopPropagation()
    }

    switch (event.key) {
      case 'Escape':
        consume()
        this.close()
        return
      case 'Tab':
        consume()
        this.close()
        return
      case 'ArrowDown':
        consume()
        if (buttons.length > 0)
          this.focusButton(buttons[(index + 1) % buttons.length] ?? null)
        return
      case 'ArrowUp':
        consume()
        if (buttons.length > 0) {
          this.focusButton(
            buttons[(index - 1 + buttons.length) % buttons.length] ?? null,
          )
        }
        return
      case 'Home':
        consume()
        this.focusButton(buttons[0] ?? null)
        return
      case 'End':
        consume()
        this.focusButton(buttons.at(-1) ?? null)
        return
      case 'ArrowRight': {
        if (activeButton === null) return
        const entry = targetPanel.entries.get(activeButton)
        if (entry?.items === undefined) return
        consume()
        this.openSubmenu(targetPanel, activeButton, entry)
        this.focusFirstEnabled((this.panels.at(-1) ?? targetPanel).el)
        return
      }
      case 'ArrowLeft': {
        if (targetPanel.parent === null) return
        consume()
        const trigger = targetPanel.trigger
        const parent = targetPanel.parent
        this.closePanelsAfter(this.panels.indexOf(parent))
        this.focusButton(trigger)
        return
      }
      case 'Enter':
      case ' ': {
        if (activeButton === null) return
        const entry = targetPanel.entries.get(activeButton)
        if (entry === undefined) return
        consume()
        if (entry.items !== undefined) {
          this.openSubmenu(targetPanel, activeButton, entry)
          this.focusFirstEnabled((this.panels.at(-1) ?? targetPanel).el)
          return
        }
        this.runAction(entry.button)
        return
      }
      default:
        return
    }
  }

  private createPanel(
    items: ResolvedItem[],
    trigger: HTMLButtonElement | null,
    parent: MenuPanel | null,
    label: string,
  ): MenuPanel {
    const el = document.createElement('div')
    el.className = 'cad-context-menu'
    el.setAttribute('role', 'menu')
    el.setAttribute('aria-label', label)
    el.dataset.cadContextMenu = parent === null ? 'root' : 'submenu'
    el.addEventListener('contextmenu', (event) => {
      event.preventDefault()
      event.stopPropagation()
    })
    const panel: MenuPanel = { el, items, trigger, parent, entries: new Map() }

    for (const item of items) {
      if (item.kind === 'separator') {
        const separator = document.createElement('div')
        separator.className = 'cad-context-menu-separator'
        separator.setAttribute('role', 'separator')
        el.appendChild(separator)
        continue
      }
      const button = item.button
      const buttonEl = document.createElement('button')
      buttonEl.type = 'button'
      buttonEl.className = 'cad-context-menu-item'
      buttonEl.setAttribute('role', 'menuitem')
      buttonEl.dataset.menuItemId = button.id
      if (button.danger === true) buttonEl.dataset.danger = 'true'
      if (item.disabled) {
        buttonEl.disabled = true
        buttonEl.setAttribute('aria-disabled', 'true')
      }
      if (item.items !== undefined) {
        buttonEl.setAttribute('aria-haspopup', 'menu')
        buttonEl.setAttribute('aria-expanded', 'false')
      }

      const icon = document.createElement('span')
      icon.className = 'cad-context-menu-icon'
      icon.setAttribute('aria-hidden', 'true')
      icon.textContent = button.icon ?? ''
      buttonEl.appendChild(icon)

      const labelEl = document.createElement('span')
      labelEl.className = 'cad-context-menu-label'
      labelEl.textContent = item.label
      buttonEl.appendChild(labelEl)

      if (button.shortcut !== undefined) {
        const shortcut = document.createElement('span')
        shortcut.className = 'cad-context-menu-shortcut'
        shortcut.textContent = button.shortcut
        buttonEl.appendChild(shortcut)
      }
      if (item.items !== undefined) {
        const arrow = document.createElement('span')
        arrow.className = 'cad-context-menu-arrow'
        arrow.setAttribute('aria-hidden', 'true')
        arrow.textContent = '▸'
        buttonEl.appendChild(arrow)
      }

      panel.entries.set(buttonEl, item)
      buttonEl.addEventListener('pointerenter', () => {
        if (buttonEl.disabled) return
        if (item.items === undefined) {
          this.closeSubmenusAfter(panel)
          return
        }
        this.openSubmenu(panel, buttonEl, item)
      })
      buttonEl.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
        if (buttonEl.disabled) return
        if (item.items !== undefined) {
          this.openSubmenu(panel, buttonEl, item)
          this.focusFirstEnabled((this.panels.at(-1) ?? panel).el)
          return
        }
        this.runAction(item.button)
      })
      el.appendChild(buttonEl)
    }
    return panel
  }

  private openSubmenu(
    panel: MenuPanel,
    trigger: HTMLButtonElement,
    item: ResolvedButton,
  ): void {
    const items = item.items
    if (items === undefined) return
    const index = this.panels.indexOf(panel)
    if (index < 0) return
    const existing = this.panels[index + 1]
    if (existing !== undefined && existing.trigger === trigger) return
    this.closePanelsAfter(index)

    const submenu = this.createPanel(items, trigger, panel, item.label)
    document.body.appendChild(submenu.el)
    trigger.setAttribute('aria-expanded', 'true')
    this.panels.push(submenu)
    this.positionSubmenu(submenu.el, trigger)
  }

  private closePanelsAfter(index: number): void {
    for (let cursor = this.panels.length - 1; cursor > index; cursor -= 1) {
      const panel = this.panels[cursor]
      if (panel === undefined) continue
      panel.el.remove()
      panel.trigger?.setAttribute('aria-expanded', 'false')
    }
    this.panels.length = index + 1
  }

  private closeSubmenusAfter(panel: MenuPanel): void {
    const index = this.panels.indexOf(panel)
    if (index >= 0) this.closePanelsAfter(index)
  }

  private runAction(button: CadContextMenuButton): void {
    const context = this.context
    const action = button.action
    this.close()
    if (context === null || action === undefined) return
    const actionContext: CadContextMenuActionContext = {
      ...context,
      close: () => this.close(),
    }
    try {
      const result = action(actionContext)
      if (result !== undefined) {
        void result.catch((error: unknown) => {
          console.error('[CadCanvas] Context menu action failed', error)
        })
      }
    } catch (error) {
      console.error('[CadCanvas] Context menu action failed', error)
    }
  }

  private positionRoot(
    el: HTMLElement,
    clientX: number,
    clientY: number,
  ): void {
    const margin = 8
    const width = el.offsetWidth
    const height = el.offsetHeight
    let left = clientX
    let top = clientY
    if (left + width > window.innerWidth - margin)
      left = window.innerWidth - width - margin
    if (top + height > window.innerHeight - margin)
      top = window.innerHeight - height - margin
    left = Math.max(margin, left)
    top = Math.max(margin, top)
    el.style.left = `${Math.round(left)}px`
    el.style.top = `${Math.round(top)}px`
  }

  private positionSubmenu(el: HTMLElement, trigger: HTMLButtonElement): void {
    const margin = 4
    const rect = trigger.getBoundingClientRect()
    const width = el.offsetWidth
    const height = el.offsetHeight
    let left = rect.right + 4
    if (left + width > window.innerWidth - margin) left = rect.left - width - 4
    if (left < margin)
      left = Math.max(margin, window.innerWidth - width - margin)
    let top = rect.top - 6
    if (top + height > window.innerHeight - margin)
      top = window.innerHeight - height - margin
    if (top < margin) top = margin
    el.style.left = `${Math.round(left)}px`
    el.style.top = `${Math.round(top)}px`
  }

  private enabledButtons(el: HTMLElement): HTMLButtonElement[] {
    return [
      ...el.querySelectorAll<HTMLButtonElement>(
        '.cad-context-menu-item:not(:disabled)',
      ),
    ]
  }

  private firstEnabled(el: HTMLElement): HTMLButtonElement | null {
    return this.enabledButtons(el)[0] ?? null
  }

  private focusFirstEnabled(el: HTMLElement): void {
    this.focusButton(this.firstEnabled(el))
  }

  private focusButton(button: HTMLButtonElement | null): void {
    button?.focus({ preventScroll: true })
  }

  private isInsideMenu(target: Node): boolean {
    return this.panels.some((panel) => panel.el.contains(target))
  }
}
