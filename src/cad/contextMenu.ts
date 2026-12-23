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

/** Passed to a button's `action`. Close the external menu before invoking it. */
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

/** A separator in the serialisable menu data returned for external UIs. */
export interface CadResolvedContextMenuSeparatorData {
  readonly type: 'separator'
}

/**
 * A serialisable context-menu item. It mirrors the public button data and,
 * unlike {@link CadResolvedContextMenuItem}, keeps separators inside submenus.
 */
export interface CadResolvedContextMenuDataItem extends Omit<
  CadResolvedContextMenuItem,
  'items'
> {
  readonly items?: readonly CadResolvedContextMenuEntry[]
}

/** One entry in the data returned for an externally rendered context menu. */
export type CadResolvedContextMenuEntry =
  CadResolvedContextMenuDataItem | CadResolvedContextMenuSeparatorData

/** Whether a data entry is a separator. */
export const isCadResolvedContextMenuSeparatorData = (
  entry: CadResolvedContextMenuEntry,
): entry is CadResolvedContextMenuSeparatorData =>
  'type' in entry && entry.type === 'separator'

/** Serialisable menu description emitted with the `contextMenuRequest` event. */
export interface CadContextMenuData {
  readonly context: CadContextMenuContext
  readonly items: readonly CadResolvedContextMenuEntry[]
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

function toResolvedContextMenuEntryData(
  item: ResolvedItem,
): CadResolvedContextMenuEntry {
  if (item.kind === 'separator') return { type: 'separator' }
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
      : { items: item.items.map(toResolvedContextMenuEntryData) }),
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
    if (rootItems.length > 0 && rootItems.at(-1)?.kind !== 'separator')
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

/**
 * Resolves the menu as serialisable data, including separators at the top
 * level and inside submenus. The returned items never own DOM state or need
 * the canvas to open a UI.
 */
export function resolveCadContextMenuData(
  context: CadContextMenuContext,
  customButtons: readonly CadContextMenuButton[] = [],
): CadContextMenuData {
  return {
    context,
    items: resolveContextMenuRoot(context, customButtons).map(
      toResolvedContextMenuEntryData,
    ),
  }
}

function findResolvedButton(
  items: readonly ResolvedItem[],
  id: string,
): ResolvedButton | undefined {
  for (const item of items) {
    if (item.kind === 'separator') continue
    if (item.button.id === id) return item
    if (item.items !== undefined) {
      const child = findResolvedButton(item.items, id)
      if (child !== undefined) return child
    }
  }
  return undefined
}

/**
 * Runs a resolved context menu action by id. Returns `false` when the item is
 * unavailable or disabled. This lets an external menu execute the same
 * built-in and registered action buttons without rendering library-owned UI.
 */
export function invokeCadContextMenuAction(
  id: string,
  context: CadContextMenuContext,
  customButtons: readonly CadContextMenuButton[] = [],
): boolean {
  if (typeof id !== 'string' || id.trim().length === 0) return false
  const item = findResolvedButton(
    resolveContextMenuRoot(context, customButtons),
    id,
  )
  if (item === undefined || item.disabled) return false
  if (item.button.action === undefined) return false
  const actionContext: CadContextMenuActionContext = {
    ...context,
    close: () => {},
  }
  try {
    const result = item.button.action(actionContext)
    Promise.resolve(result).catch((error: unknown) => {
      console.error(
        `[CadCanvas] Context menu action "${item.button.id}" failed:`,
        error,
      )
    })
    return true
  } catch (error) {
    console.error(
      `[CadCanvas] Context menu action "${item.button.id}" failed:`,
      error,
    )
    return false
  }
}
