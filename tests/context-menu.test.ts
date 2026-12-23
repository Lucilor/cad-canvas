import { describe, expect, it, spyOn } from 'bun:test'

import {
  CadContextMenuRegistry,
  isCadContextMenuSeparator,
  isCadResolvedContextMenuSeparatorData,
  invokeCadContextMenuAction,
  resolveCadContextMenuData,
  resolveCadContextMenuItems,
  type CadContextMenuButton,
  type CadContextMenuContext,
} from '../src/cad/contextMenu'

const leaf = (id: string, label = id): CadContextMenuButton => ({
  id,
  label,
  action: () => {},
})

const buttonIds = (buttons: readonly CadContextMenuButton[]): string[] =>
  buttons.map((button) => button.id)

describe('CadContextMenuRegistry', () => {
  it('appends root buttons in registration order and hides separators from button ids', () => {
    const registry = new CadContextMenuRegistry()
    registry.register(leaf('first', '第一项'))
    registry.register({
      id: 'tools',
      label: '工具',
      children: [
        leaf('mirror', '镜像'),
        { type: 'separator' },
        leaf('offset', '偏移'),
      ],
    })

    const list = registry.list()
    expect(buttonIds(list)).toEqual(['first', 'tools'])
    expect(isCadContextMenuSeparator(list[1]!.children![1]!)).toBe(true)
    expect(
      buttonIds(
        registry
          .list()[1]!
          .children!.filter(
            (item) => !isCadContextMenuSeparator(item),
          ) as CadContextMenuButton[],
      ),
    ).toEqual(['mirror', 'offset'])
  })

  it('clones registrations so later caller mutations do not leak into the menu', () => {
    const registry = new CadContextMenuRegistry()
    const input: CadContextMenuButton = {
      id: 'export',
      label: '导出',
      action: () => {},
      children: undefined,
    }
    registry.register(input)
    input.label = '已修改'
    input.action = () => {
      throw new Error('mutated callback')
    }
    const children = [leaf('svg')]
    const parent: CadContextMenuButton = {
      id: 'share',
      label: '分享',
      children,
    }
    registry.register(parent)
    children.push(leaf('pdf'))
    parent.label = '已修改'

    const stored = registry.list()[0]!
    expect(stored.label).toBe('导出')
    expect(stored.action).not.toBe(input.action)
    expect(registry.list()[1]!.label).toBe('分享')
    expect(
      buttonIds(registry.list()[1]!.children as CadContextMenuButton[]),
    ).toEqual(['svg'])
  })

  it('inserts before or after a sibling, at the root or in a custom submenu', () => {
    const registry = new CadContextMenuRegistry()
    registry.register(leaf('a'))
    registry.register(leaf('c'))
    registry.register(leaf('b'), { before: 'c' })
    registry.register({
      id: 'folder',
      label: '文件夹',
      children: [leaf('x'), leaf('z')],
    })
    registry.register(leaf('y'), { parentId: 'folder', before: 'z' })
    registry.register(leaf('w'), { parentId: 'folder', after: 'x' })

    expect(buttonIds(registry.list())).toEqual(['a', 'b', 'c', 'folder'])
    const children = registry.list()[3]!.children as CadContextMenuButton[]
    expect(buttonIds(children)).toEqual(['x', 'w', 'y', 'z'])
  })

  it('unregisters nested buttons and removes a whole custom subtree', () => {
    const registry = new CadContextMenuRegistry()
    registry.register({
      id: 'tools',
      label: '工具',
      children: [leaf('mirror'), leaf('offset')],
    })

    expect(registry.unregister('mirror')).toBe(true)
    expect(registry.unregister('mirror')).toBe(false)
    expect(registry.unregister('missing')).toBe(false)
    expect(registry.unregister('  ')).toBe(false)
    expect(
      buttonIds(registry.list()[0]!.children as CadContextMenuButton[]),
    ).toEqual(['offset'])

    expect(registry.unregister('tools')).toBe(true)
    expect(registry.list()).toEqual([])
    expect(registry.unregister('offset')).toBe(false)
  })

  it('returns an idempotent disposer that cannot remove a newer registration with the same id', () => {
    const registry = new CadContextMenuRegistry()
    const disposeFirst = registry.register(leaf('custom', '第一次'))
    expect(disposeFirst()).toBeTruthy()
    expect(registry.unregister('custom')).toBe(false)

    registry.register(leaf('custom', '第二次'))
    disposeFirst()
    expect(buttonIds(registry.list())).toEqual(['custom'])
    expect(registry.list()[0]!.label).toBe('第二次')
  })

  it('can register the same id again after unregistering it', () => {
    const registry = new CadContextMenuRegistry()
    const action = () => {}
    registry.register({ id: 'repeat', label: '旧', action })
    registry.unregister('repeat')
    registry.register({ id: 'repeat', label: '新', action: () => {} })

    expect(registry.list()).toHaveLength(1)
    expect(registry.list()[0]!.label).toBe('新')
  })

  it('rejects invalid definitions and reserved, duplicate, or cyclic ids', () => {
    const registry = new CadContextMenuRegistry()
    expect(() =>
      registry.register({ id: '', label: '空', action: () => {} }),
    ).toThrow(TypeError)
    expect(() =>
      registry.register({ id: 'bad-label', label: '  ', action: () => {} }),
    ).toThrow(TypeError)
    expect(() =>
      registry.register({ id: 'no-action', label: '空操作' }),
    ).toThrow(TypeError)
    expect(() =>
      registry.register({
        id: 'both',
        label: '冲突',
        action: () => {},
        children: [leaf('child')],
      }),
    ).toThrow(TypeError)
    expect(() =>
      registry.register({
        id: 'bad-children',
        label: '坏子项',
        children: 'not-an-array' as unknown as CadContextMenuButton[],
      }),
    ).toThrow(TypeError)
    expect(() => registry.register({ ...leaf('copy'), id: 'copy' })).toThrow(
      RangeError,
    )
    expect(() =>
      registry.register({ ...leaf('group-create'), id: 'group-create' }),
    ).toThrow(RangeError)

    registry.register(leaf('existing'))
    expect(() => registry.register(leaf('existing'))).toThrow(RangeError)
    expect(() =>
      registry.register({
        id: 'outer',
        label: '外层',
        children: [leaf('existing')],
      }),
    ).toThrow(RangeError)

    const cyclic: CadContextMenuButton = {
      id: 'loop',
      label: '循环',
      children: [],
    }
    ;(cyclic.children as CadContextMenuButton[]).push(cyclic)
    expect(() => registry.register(cyclic)).toThrow(TypeError)
    expect(registry.list()).toHaveLength(1)
  })

  it('validates registration anchors and options', () => {
    const registry = new CadContextMenuRegistry()
    registry.register(leaf('a'))
    registry.register(leaf('plain'))

    expect(() =>
      registry.register(leaf('x'), { before: 'a', after: 'a' }),
    ).toThrow(TypeError)
    expect(() => registry.register(leaf('x'), { parentId: 'missing' })).toThrow(
      RangeError,
    )
    expect(() => registry.register(leaf('x'), { parentId: 'plain' })).toThrow(
      RangeError,
    )
    expect(() => registry.register(leaf('x'), { before: 'missing' })).toThrow(
      RangeError,
    )
    expect(() =>
      registry.register(leaf('x'), 'invalid' as unknown as { before?: string }),
    ).toThrow(TypeError)
    expect(buttonIds(registry.list())).toEqual(['a', 'plain'])
  })
})

describe('data-only context menus', () => {
  it('returns serialisable data with separators at the root and in submenus', () => {
    const custom: CadContextMenuButton[] = [
      leaf('first', '第一项'),
      {
        id: 'tools',
        label: '工具',
        icon: '⚙',
        children: [
          leaf('mirror', '镜像'),
          { type: 'separator' },
          leaf('offset', '偏移'),
        ],
      },
    ]
    const context = menuContext()
    const data = resolveCadContextMenuData(context, custom)

    expect(data.context).toBe(context)
    expect(data.items).toEqual([
      {
        id: 'first',
        label: '第一项',
        danger: false,
        disabled: false,
      },
      {
        id: 'tools',
        label: '工具',
        icon: '⚙',
        danger: false,
        disabled: false,
        items: [
          { id: 'mirror', label: '镜像', danger: false, disabled: false },
          { type: 'separator' },
          { id: 'offset', label: '偏移', danger: false, disabled: false },
        ],
      },
    ])
    expect(isCadResolvedContextMenuSeparatorData(data.items[0]!)).toBe(false)
    const tools = data.items[1]
    expect(tools && 'items' in tools && tools.items).toBeTruthy()
    expect(
      tools && 'items' in tools && tools.items
        ? isCadResolvedContextMenuSeparatorData(tools.items[1]!)
        : false,
    ).toBe(true)

    const withBuiltins = resolveCadContextMenuData(
      menuContext({ targetIds: ['a'] }),
      [leaf('custom')],
    )
    expect(
      withBuiltins.items.map((entry) =>
        isCadResolvedContextMenuSeparatorData(entry) ? 'separator' : entry.id,
      ),
    ).toEqual(['copy', 'delete', 'separator', 'group', 'separator', 'custom'])
  })

  it('prunes hidden entries and surrounding separators from the returned data', () => {
    const custom: CadContextMenuButton[] = [
      { ...leaf('hidden'), visible: false },
      {
        id: 'tools',
        label: '工具',
        children: [
          { type: 'separator' },
          { ...leaf('hidden-child'), hidden: true },
          { type: 'separator' },
        ],
      },
      {
        id: 'mixed',
        label: '混合',
        children: [
          { type: 'separator' },
          leaf('shown-child', '显示'),
          { type: 'separator' },
          { type: 'separator' },
          leaf('shown-child-2', '也显示'),
          { type: 'separator' },
        ],
      },
      leaf('shown'),
    ]

    expect(resolveCadContextMenuData(menuContext(), custom).items).toEqual([
      {
        id: 'mixed',
        label: '混合',
        danger: false,
        disabled: false,
        items: [
          { id: 'shown-child', label: '显示', danger: false, disabled: false },
          { type: 'separator' },
          {
            id: 'shown-child-2',
            label: '也显示',
            danger: false,
            disabled: false,
          },
        ],
      },
      { id: 'shown', label: 'shown', danger: false, disabled: false },
    ])
  })

  it('invokes visible, enabled actions at any depth with the supplied context', () => {
    const calls: string[] = []
    const context = menuContext({ targetIds: ['a', 'b'] })
    const custom: CadContextMenuButton[] = [
      {
        id: 'tools',
        label: '工具',
        children: [
          {
            ...leaf('mirror', '镜像'),
            action: (actionContext) => {
              expect(actionContext).toMatchObject(context)
              expect(actionContext.close()).toBeUndefined()
              calls.push(`mirror:${actionContext.targetIds.join(',')}`)
            },
          },
          {
            ...leaf('disabled', '禁用'),
            disabled: (actionContext) => actionContext.targetIds.length > 1,
            action: () => calls.push('disabled'),
          },
        ],
      },
    ]

    expect(invokeCadContextMenuAction('mirror', context, custom)).toBe(true)
    expect(calls).toEqual(['mirror:a,b'])
    expect(invokeCadContextMenuAction('disabled', context, custom)).toBe(false)
    expect(invokeCadContextMenuAction('disabled', menuContext(), custom)).toBe(
      true,
    )
    expect(calls).toEqual(['mirror:a,b', 'disabled'])
    expect(invokeCadContextMenuAction('missing', context, custom)).toBe(false)
    expect(invokeCadContextMenuAction('', context, custom)).toBe(false)
  })

  it('reports synchronous and asynchronous action failures without leaving them unhandled', async () => {
    const log = spyOn(console, 'error').mockImplementation(() => {})
    try {
      const syncError = new Error('sync failure')
      const asyncError = new Error('async failure')
      const custom: CadContextMenuButton[] = [
        {
          ...leaf('sync', '同步失败'),
          action: () => {
            throw syncError
          },
        },
        {
          ...leaf('async', '异步失败'),
          action: () => Promise.reject(asyncError),
        },
      ]

      expect(invokeCadContextMenuAction('sync', menuContext(), custom)).toBe(
        false,
      )
      expect(log).toHaveBeenCalledWith(
        '[CadCanvas] Context menu action "sync" failed:',
        syncError,
      )
      expect(invokeCadContextMenuAction('async', menuContext(), custom)).toBe(
        true,
      )
      await Promise.resolve()
      expect(log).toHaveBeenCalledWith(
        '[CadCanvas] Context menu action "async" failed:',
        asyncError,
      )
    } finally {
      log.mockRestore()
    }
  })
})

const canvasStub = (hasClipboard = false): CadContextMenuContext['canvas'] =>
  ({
    hasClipboard: () => hasClipboard,
    getEntity: () => undefined,
    getEntities: () => [],
    getLayers: () => [],
    getViewport: () => ({ center: [0, 0], zoom: 1 }),
    setSelectedIds: () => {},
    clearSelection: () => {},
  }) as unknown as CadContextMenuContext['canvas']

const menuContext = (
  overrides: Partial<CadContextMenuContext> = {},
): CadContextMenuContext => ({
  canvas: canvasStub(),
  point: [0, 0],
  screenPoint: { x: 0, y: 0 },
  originalEvent: {} as MouseEvent,
  targetIds: [],
  selectedIds: [],
  ...overrides,
})

describe('context menu visibility', () => {
  it('validates visible flags and preserves them on the stored button', () => {
    const registry = new CadContextMenuRegistry()
    expect(() =>
      registry.register({
        ...leaf('bad'),
        visible: 'yes' as unknown as boolean,
      }),
    ).toThrow(TypeError)
    expect(() =>
      registry.register({
        ...leaf('bad-child'),
        children: [{ ...leaf('child'), visible: 1 as unknown as boolean }],
      }),
    ).toThrow(TypeError)
    expect(registry.list()).toEqual([])

    const visible = () => true
    registry.register({ ...leaf('shown'), visible })
    expect(registry.list()[0]!.visible).toBe(visible)
  })

  it('opens no default menu on blank canvas unless the selection or clipboard applies', () => {
    expect(resolveCadContextMenuItems(menuContext())).toEqual([])
    expect(
      resolveCadContextMenuItems(menuContext({ canvas: canvasStub(true) })).map(
        (item) => item.id,
      ),
    ).toEqual(['paste'])
    expect(
      resolveCadContextMenuItems(menuContext({ targetIds: ['a'] })).map(
        (item) => item.id,
      ),
    ).toEqual(['copy', 'delete', 'group'])
    expect(
      resolveCadContextMenuItems(
        menuContext({
          entityId: 'a',
          targetIds: ['a'],
          canvas: canvasStub(true),
        }),
      ).map((item) => item.id),
    ).toEqual(['copy', 'paste', 'delete', 'group'])
  })

  it('keeps copy and paste disabled states and drops an empty trailing separator', () => {
    const blankWithClipboard = resolveCadContextMenuItems(
      menuContext({ canvas: canvasStub(true) }),
    )
    expect(blankWithClipboard.map((item) => item.id)).toEqual(['paste'])
    expect(blankWithClipboard[0]!.disabled).toBe(false)

    const hitWithoutClipboard = resolveCadContextMenuItems(
      menuContext({ entityId: 'a', targetIds: ['a'] }),
    )
    expect(hitWithoutClipboard.map((item) => item.id)).toEqual([
      'copy',
      'paste',
      'delete',
      'group',
    ])
    expect(hitWithoutClipboard[1]!.disabled).toBe(true)
  })

  it('shows a custom button only when visible returns exactly true', () => {
    let visible = false
    const custom: CadContextMenuButton[] = [
      {
        ...leaf('gated'),
        visible: () => visible,
      },
      {
        ...leaf('truthy'),
        visible: (() => 1) as unknown as boolean,
      },
      { ...leaf('legacy'), hidden: true },
      { ...leaf('conflict'), visible: true, hidden: true },
      {
        id: 'tools',
        label: '工具',
        visible: () => visible,
        children: [
          leaf('always'),
          { ...leaf('hidden-child'), visible: () => false },
        ],
      },
    ]
    expect(resolveCadContextMenuItems(menuContext(), custom)).toEqual([])

    visible = true
    const root = resolveCadContextMenuItems(menuContext(), custom)
    expect(root.map((item) => item.id)).toEqual(['gated', 'tools'])
    expect(root[1]!.items?.map((item) => item.id)).toEqual(['always'])
  })

  it('removes a submenu when every child is hidden and keeps dynamic labels and shortcuts in the result', () => {
    const custom: CadContextMenuButton[] = [
      {
        id: 'empty',
        label: '空菜单',
        visible: true,
        children: [
          { ...leaf('hidden', '隐藏'), visible: false },
          { ...leaf('legacy', '旧'), hidden: true },
        ],
      },
    ]
    expect(resolveCadContextMenuItems(menuContext(), custom)).toEqual([])

    const visibleCustom: CadContextMenuButton[] = [
      {
        ...leaf('dynamic', '初始'),
        shortcut: 'Ctrl+Shift+K',
        label: (context) => `${context.targetIds.length} 个选中`,
        disabled: (context) => context.targetIds.length === 0,
      },
    ]
    const item = resolveCadContextMenuItems(
      menuContext({ targetIds: ['a', 'b'] }),
      visibleCustom,
    ).find((candidate) => candidate.id === 'dynamic')
    expect(item).toEqual({
      id: 'dynamic',
      label: '2 个选中',
      shortcut: 'Ctrl+Shift+K',
      danger: false,
      disabled: false,
    })
  })
})
