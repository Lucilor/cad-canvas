import type { CadActionConfig } from './actions'
import type { CadCanvas } from './CadCanvas'
import type { CadPoint } from './types'
import { isEntityInteractionEnabled } from './interactionConfig'

/** Ids of the actions that every CadCanvas registers by default. */
export const CAD_BUILT_IN_ACTION_IDS = [
  'copy',
  'paste',
  'delete',
  'group',
  'select-all',
  'clear-selection',
] as const

export type CadBuiltInActionId = (typeof CAD_BUILT_IN_ACTION_IDS)[number]

/** Shortcut labels for the built-in actions. Also used by the built-in menu. */
export const CAD_BUILT_IN_ACTION_SHORTCUTS: Readonly<
  Record<CadBuiltInActionId, string>
> = {
  copy: 'Ctrl+C',
  paste: 'Ctrl+V',
  delete: 'Delete',
  group: 'G',
  'select-all': 'Ctrl+A',
  'clear-selection': 'Esc',
}

export function isCadBuiltInActionId(id: string): id is CadBuiltInActionId {
  return (CAD_BUILT_IN_ACTION_IDS as readonly string[]).includes(id)
}

/**
 * Ids of the entities that "select all" considers: rendered, visible and
 * interactive entities on a visible, unlocked layer, in entity-list order.
 */
export function getCadSelectableEntityIds(canvas: CadCanvas): string[] {
  const layers = new Map(
    canvas.getLayers().map((layer) => [layer.name, layer] as const),
  )
  return canvas
    .getEntities()
    .filter((entity) => {
      if (
        !isEntityInteractionEnabled(entity.interaction) ||
        entity.visible === false
      ) {
        return false
      }
      const layer = layers.get(entity.layer) ?? layers.get('0')
      return layer !== undefined && layer.visible && !layer.locked
    })
    .map((entity) => entity.id)
}

function actionPoint(context: {
  canvas: CadCanvas
  point?: CadPoint
}): CadPoint {
  if (context.point !== undefined) return [context.point[0], context.point[1]]
  const center = context.canvas.getViewport().center
  return [center[0], center[1]]
}

function targetGroupIds(canvas: CadCanvas, ids: readonly string[]): string[] {
  const groups = new Set<string>()
  for (const id of ids) {
    const groupId = canvas.getEntity(id)?.groupId
    if (groupId !== undefined) groups.add(groupId)
  }
  return [...groups]
}

function canCreateGroup(canvas: CadCanvas, ids: readonly string[]): boolean {
  if (ids.length < 2) return false
  for (const id of ids) {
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

function canToggleGroup(canvas: CadCanvas, ids: readonly string[]): boolean {
  return targetGroupIds(canvas, ids).length > 0 || canCreateGroup(canvas, ids)
}

function toggleGroup(canvas: CadCanvas, ids: readonly string[]): void {
  const groups = targetGroupIds(canvas, ids)
  if (groups.length > 0) {
    for (const groupId of groups) canvas.ungroup(groupId)
    return
  }
  if (canCreateGroup(canvas, ids)) canvas.group(ids)
}

/** Creates fresh definitions for CadCanvas's built-in shortcuts. */
export function createCadBuiltInActions(): CadActionConfig[] {
  return [
    {
      id: 'copy',
      label: '复制',
      icon: '❐',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.copy,
      disabled: (context) => context.targetIds.length === 0,
      action: (context) => {
        context.canvas.copyEntities(context.targetIds, actionPoint(context))
      },
    },
    {
      id: 'paste',
      label: '粘贴',
      icon: '▤',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.paste,
      disabled: (context) => !context.canvas.hasClipboard(),
      action: (context) => {
        context.canvas.pasteEntities(actionPoint(context))
      },
    },
    {
      id: 'delete',
      label: '删除',
      icon: '✕',
      danger: true,
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.delete,
      disabled: (context) => context.targetIds.length === 0,
      action: (context) => {
        context.canvas.removeEntities(context.targetIds)
      },
    },
    {
      id: 'group',
      label: '组合 / 取消组合',
      icon: '▣',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS.group,
      disabled: (context) => !canToggleGroup(context.canvas, context.targetIds),
      action: (context) => {
        toggleGroup(context.canvas, context.targetIds)
      },
    },
    {
      id: 'select-all',
      label: '选择全部',
      icon: '▦',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS['select-all'],
      disabled: (context) => {
        const selected = new Set(context.selectedIds)
        return getCadSelectableEntityIds(context.canvas).every((id) =>
          selected.has(id),
        )
      },
      action: (context) => {
        context.canvas.setSelectedIds(getCadSelectableEntityIds(context.canvas))
      },
    },
    {
      id: 'clear-selection',
      label: '取消选中全部',
      icon: '◻',
      shortcut: CAD_BUILT_IN_ACTION_SHORTCUTS['clear-selection'],
      disabled: (context) => context.selectedIds.length === 0,
      action: (context) => {
        context.canvas.clearSelection()
      },
    },
  ]
}
