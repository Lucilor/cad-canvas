import { describe, expect, it } from 'bun:test'

import { CadActionRegistry, type CadActionConfig } from '../src/cad/actions'
import type { CadCanvas } from '../src/cad/CadCanvas'
import {
  CAD_BUILT_IN_ACTION_IDS,
  CAD_BUILT_IN_ACTION_SHORTCUTS,
  createCadBuiltInActions,
  getCadSelectableEntityIds,
  type CadBuiltInActionId,
} from '../src/cad/defaultActions'
import {
  CadContextMenuRegistry,
  resolveCadContextMenuItems,
} from '../src/cad/contextMenu'
import type { CadContextMenuContext } from '../src/cad/contextMenu'
import type { CadPoint, CadScreenPoint } from '../src/cad/types'

interface FakeEntity {
  id: string
  layer: string
  visible?: boolean
  interactive?: boolean
  groupId?: string
  blockInstanceId?: string
}

interface FakeLayer {
  name: string
  visible: boolean
  locked: boolean
}

interface FakeCanvas {
  canvas: CadCanvas
  calls: Array<{ name: string; args: unknown[] }>
  entities: FakeEntity[]
  layers: FakeLayer[]
  clipboard: boolean
}

const createFakeCanvas = (
  entities: FakeEntity[] = [
    { id: 'a', layer: '0' },
    { id: 'b', layer: '0' },
  ],
  layers: FakeLayer[] = [{ name: '0', visible: true, locked: false }],
): FakeCanvas => {
  const calls: FakeCanvas['calls'] = []
  const state: FakeCanvas = {
    canvas: undefined as unknown as CadCanvas,
    calls,
    entities,
    layers,
    clipboard: false,
  }
  const getEntity = (id: string): FakeEntity | undefined =>
    entities.find((entity) => entity.id === id)
  const record = (name: string, ...args: unknown[]): void => {
    calls.push({ name, args })
  }
  const canvas = {
    getEntities: () =>
      entities.map((entity) => ({
        ...entity,
        visible: entity.visible !== false,
        interactive: entity.interactive !== false,
      })),
    getLayers: () => layers.map((layer) => ({ ...layer })),
    getEntity: (id: string) => {
      const entity = getEntity(id)
      return entity === undefined ? undefined : { ...entity }
    },
    getViewport: () => ({ center: [100, 200], zoom: 1 }),
    hasClipboard: () => state.clipboard,
    copyEntities: (ids: readonly string[], anchor: CadPoint) => {
      record('copyEntities', [...ids], anchor)
      return [...ids]
    },
    pasteEntities: (point: CadPoint) => {
      record('pasteEntities', point)
      return []
    },
    removeEntities: (ids: readonly string[]) => {
      record('removeEntities', [...ids])
      return [...ids]
    },
    group: (ids: readonly string[]) => {
      record('group', [...ids])
      for (const entity of entities) {
        if (ids.includes(entity.id)) entity.groupId = 'group-1'
      }
      return 'group-1'
    },
    ungroup: (id: string) => {
      record('ungroup', id)
      const members: string[] = []
      for (const entity of entities) {
        if (entity.groupId === id) {
          entity.groupId = undefined
          members.push(entity.id)
        }
      }
      return members
    },
    setSelectedIds: (ids: readonly string[]) => {
      record('setSelectedIds', [...ids])
    },
    clearSelection: () => {
      record('clearSelection')
    },
  }
  state.canvas = canvas as unknown as CadCanvas
  return state
}

const fake = (entities: FakeEntity[], layers?: FakeLayer[]): FakeCanvas =>
  createFakeCanvas(entities, layers)

const actions = createCadBuiltInActions()
const action = (id: CadBuiltInActionId): CadActionConfig => {
  const result = actions.find((candidate) => candidate.id === id)
  if (result === undefined) throw new Error(`Missing built-in action ${id}`)
  return result
}

const shortcutContext = (
  canvas: CadCanvas,
  selectedIds: string[] = [],
  point?: CadPoint,
): Parameters<CadActionConfig['action']>[0] => ({
  source: 'shortcut',
  canvas,
  selectedIds,
  targetIds: selectedIds,
  originalEvent: {} as KeyboardEvent,
  ...(point === undefined ? {} : { point }),
})

const run = (config: CadActionConfig, context: unknown): void => {
  const result = config.action(
    context as Parameters<CadActionConfig['action']>[0],
  )
  if (result instanceof Promise) throw new Error('Unexpected async action')
}

const isDisabled = (config: CadActionConfig, context: unknown): boolean => {
  const predicate = config.disabled
  return typeof predicate === 'function'
    ? predicate(context as Parameters<CadActionConfig['action']>[0]) === true
    : predicate === true
}

const menuContext = (
  fakeCanvas: FakeCanvas,
  overrides: Partial<CadContextMenuContext> = {},
): CadContextMenuContext => ({
  canvas: fakeCanvas.canvas,
  point: [0, 0],
  screenPoint: { x: 0, y: 0 } as CadScreenPoint,
  originalEvent: {} as MouseEvent,
  targetIds: [],
  selectedIds: [],
  ...overrides,
})

describe('built-in actions', () => {
  it('registers default shortcuts in an action registry', () => {
    const registry = new CadActionRegistry()
    for (const config of actions) registry.register(config)

    expect(registry.list().map((config) => config.id)).toEqual([
      ...CAD_BUILT_IN_ACTION_IDS,
    ])
    expect(registry.menuButtons()).toEqual([])

    const cases: Array<[string, Partial<KeyboardEvent>, CadBuiltInActionId]> = [
      ['c', { ctrlKey: true }, 'copy'],
      ['v', { ctrlKey: true }, 'paste'],
      ['Delete', {}, 'delete'],
      ['g', {}, 'group'],
      ['a', { ctrlKey: true }, 'select-all'],
      ['Escape', {}, 'clear-selection'],
    ]
    for (const [key, modifiers, id] of cases) {
      const event = { key, ...modifiers } as KeyboardEvent
      expect(registry.matchShortcut(event)?.config.id).toBe(id)
      expect(registry.get(id)?.shortcut).toBe(CAD_BUILT_IN_ACTION_SHORTCUTS[id])
    }
  })

  it('copies selected targets at the pointer or viewport center', () => {
    const state = fake([])
    run(action('copy'), shortcutContext(state.canvas, ['a', 'b'], [7, 8]))
    run(action('copy'), shortcutContext(state.canvas, ['a']))
    expect(state.calls).toEqual([
      {
        name: 'copyEntities',
        args: [
          ['a', 'b'],
          [7, 8],
        ],
      },
      { name: 'copyEntities', args: [['a'], [100, 200]] },
    ])
    expect(isDisabled(action('copy'), shortcutContext(state.canvas, []))).toBe(
      true,
    )
  })

  it('pastes only with a clipboard and removes the selected targets', () => {
    const state = fake([])
    expect(isDisabled(action('paste'), shortcutContext(state.canvas))).toBe(
      true,
    )
    state.clipboard = true
    run(action('paste'), shortcutContext(state.canvas, [], [11, 12]))
    run(action('delete'), shortcutContext(state.canvas, ['a', 'b']))
    expect(state.calls).toEqual([
      { name: 'pasteEntities', args: [[11, 12]] },
      { name: 'removeEntities', args: [['a', 'b']] },
    ])
    expect(
      isDisabled(action('delete'), shortcutContext(state.canvas, [])),
    ).toBe(true)
  })

  it('uses G to group ungrouped targets and to ungroup members', () => {
    const state = fake([
      { id: 'a', layer: '0' },
      { id: 'b', layer: '0' },
    ])
    const group = action('group')
    const context = shortcutContext(state.canvas, ['a', 'b'])
    expect(isDisabled(group, context)).toBe(false)
    run(group, context)
    expect(state.calls).toEqual([{ name: 'group', args: [['a', 'b']] }])

    expect(state.entities.map((entity) => entity.groupId)).toEqual([
      'group-1',
      'group-1',
    ])
    expect(isDisabled(group, context)).toBe(false)
    run(group, context)
    expect(state.calls.at(-1)).toEqual({ name: 'ungroup', args: ['group-1'] })
    expect(state.entities.map((entity) => entity.groupId)).toEqual([
      undefined,
      undefined,
    ])
  })

  it('ungroups each selected group and ignores selections it cannot group', () => {
    const state = fake([
      { id: 'a', layer: '0', groupId: 'g1' },
      { id: 'b', layer: '0', groupId: 'g2' },
      { id: 'c', layer: '0' },
    ])
    const group = action('group')
    expect(isDisabled(group, shortcutContext(state.canvas, ['c']))).toBe(true)

    const mixed = shortcutContext(state.canvas, ['a', 'b', 'c'])
    expect(isDisabled(group, mixed)).toBe(false)
    run(group, mixed)
    expect(state.calls).toEqual([
      { name: 'ungroup', args: ['g1'] },
      { name: 'ungroup', args: ['g2'] },
    ])

    const block = fake([
      { id: 'member', layer: '0', blockInstanceId: 'block-1' },
    ])
    expect(isDisabled(group, shortcutContext(block.canvas, ['member']))).toBe(
      true,
    )
  })

  it('selects only rendered, interactive entities on visible unlocked layers', () => {
    const state = fake(
      [
        { id: 'a', layer: '0' },
        { id: 'hidden', layer: '0', visible: false },
        { id: 'inert', layer: '0', interactive: false },
        { id: 'locked', layer: 'locked' },
        { id: 'invisible-layer', layer: 'hidden' },
        { id: 'b', layer: '0' },
      ],
      [
        { name: '0', visible: true, locked: false },
        { name: 'locked', visible: true, locked: true },
        { name: 'hidden', visible: false, locked: false },
      ],
    )
    const selectable = ['a', 'b']
    expect(getCadSelectableEntityIds(state.canvas)).toEqual(selectable)

    const selectAll = action('select-all')
    expect(isDisabled(selectAll, shortcutContext(state.canvas, []))).toBe(false)
    run(selectAll, shortcutContext(state.canvas, []))
    expect(state.calls).toEqual([
      { name: 'setSelectedIds', args: [selectable] },
    ])
    expect(
      isDisabled(selectAll, shortcutContext(state.canvas, ['a', 'b'])),
    ).toBe(true)
    expect(isDisabled(selectAll, shortcutContext(state.canvas, ['a']))).toBe(
      false,
    )
  })

  it('clears the selection with Escape only when there is a selection', () => {
    const state = fake([])
    const clear = action('clear-selection')
    expect(isDisabled(clear, shortcutContext(state.canvas, []))).toBe(true)
    expect(isDisabled(clear, shortcutContext(state.canvas, ['a']))).toBe(false)
    run(clear, shortcutContext(state.canvas, ['a']))
    expect(state.calls).toEqual([{ name: 'clearSelection', args: [] }])
  })
})

describe('built-in context menu shortcuts', () => {
  it('shows shortcut hints for built-in operations and selection commands', () => {
    const state = fake([
      { id: 'a', layer: '0', groupId: 'g1' },
      { id: 'b', layer: '0', groupId: 'g1' },
    ])
    state.clipboard = true
    const items = resolveCadContextMenuItems(
      menuContext(state, {
        entityId: 'a',
        targetIds: ['a', 'b'],
        selectedIds: ['a', 'b'],
      }),
    )
    expect(items.map((item) => item.id)).toEqual([
      'copy',
      'paste',
      'delete',
      'group',
      'select-all',
      'clear-selection',
    ])
    expect(items.find((item) => item.id === 'copy')?.shortcut).toBe('Ctrl+C')
    expect(items.find((item) => item.id === 'paste')?.shortcut).toBe('Ctrl+V')
    expect(items.find((item) => item.id === 'delete')?.shortcut).toBe('Delete')
    expect(items.find((item) => item.id === 'select-all')?.shortcut).toBe(
      'Ctrl+A',
    )
    expect(items.find((item) => item.id === 'clear-selection')?.shortcut).toBe(
      'Esc',
    )
    const group = items.find((item) => item.id === 'group')
    expect(
      group?.items?.find((item) => item.id === 'group-create')?.shortcut,
    ).toBe('G')
    expect(
      group?.items?.find((item) => item.id === 'group-remove')?.shortcut,
    ).toBe('G')
    expect(
      group?.items?.find((item) => item.id === 'group-remove')?.disabled,
    ).toBe(false)
    expect(items.find((item) => item.id === 'select-all')?.disabled).toBe(true)
    expect(items.find((item) => item.id === 'clear-selection')?.disabled).toBe(
      false,
    )
  })

  it('offers Select All on blank canvas and hides commands with no targets', () => {
    const state = fake([{ id: 'a', layer: '0' }])
    expect(resolveCadContextMenuItems(menuContext(state))).toMatchObject([
      { id: 'select-all', shortcut: 'Ctrl+A', disabled: false },
    ])

    const empty = fake([])
    expect(resolveCadContextMenuItems(menuContext(empty))).toEqual([])
  })

  it('shows clear selection for a selection even when no entity is under the pointer', () => {
    const state = fake([{ id: 'a', layer: '0' }])
    const items = resolveCadContextMenuItems(
      menuContext(state, { selectedIds: ['a'], targetIds: ['a'] }),
    )
    expect(items.map((item) => item.id)).toEqual([
      'copy',
      'delete',
      'group',
      'select-all',
      'clear-selection',
    ])
    expect(items.find((item) => item.id === 'select-all')?.disabled).toBe(true)
  })

  it('keeps new built-in ids reserved', () => {
    expect(() =>
      new CadContextMenuRegistry().register({
        id: 'select-all',
        label: '自定义',
        action: () => {},
      }),
    ).toThrow(RangeError)
  })
})
