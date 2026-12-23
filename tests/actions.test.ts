import { describe, expect, spyOn, test } from 'bun:test'
import { CadActionRegistry, resolveCadShortcut } from '../src/cad/actions'
import type {
  CadActionConfig,
  CadActionContext,
  CadShortcutActionContext,
  CadShortcutOptions,
} from '../src/cad/actions'
import type { CadCanvas } from '../src/cad/CadCanvas'
import {
  CadContextMenuRegistry,
  isReservedCadContextMenuId,
  type CadContextMenuActionContext,
  type CadContextMenuContext,
  type CadContextMenuPredicate,
} from '../src/cad/contextMenu'

function keyEvent(
  key: string,
  flags: Partial<
    Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>
  > = {},
): KeyboardEvent {
  return {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...flags,
  } as KeyboardEvent
}

function shortcutContext(
  overrides: Partial<CadShortcutActionContext> = {},
): CadShortcutActionContext {
  return {
    source: 'shortcut',
    canvas: {} as CadCanvas,
    selectedIds: [],
    targetIds: [],
    originalEvent: keyEvent('d', { shiftKey: true }),
    ...overrides,
  }
}

const menuContext: CadContextMenuContext = {
  canvas: {} as CadCanvas,
  entity: {} as never,
  entityId: 'a',
  point: [10, 20],
  screenPoint: { x: 30, y: 40 },
  originalEvent: {} as MouseEvent,
  targetIds: ['a', 'b'],
  selectedIds: ['a', 'b'],
}

function menuActionContext(
  close: () => void = () => {},
): CadContextMenuActionContext {
  return { ...menuContext, close }
}

function predicateAt(
  predicate: CadContextMenuPredicate | undefined,
  context: CadContextMenuContext,
): boolean {
  if (typeof predicate !== 'function')
    throw new TypeError('Expected a predicate function')
  return predicate(context)
}

describe('resolveCadShortcut', () => {
  test('normalizes key names, modifier order, and display text', () => {
    expect(resolveCadShortcut('shift + h')).toEqual({
      key: 'H',
      ctrl: false,
      meta: false,
      alt: false,
      shift: true,
      label: 'Shift+H',
      signature: resolveCadShortcut('Shift+H').signature,
    })
    expect(resolveCadShortcut('ctrl+shift+z')).toMatchObject({
      key: 'Z',
      ctrl: true,
      shift: true,
      label: 'Ctrl+Shift+Z',
    })
    expect(resolveCadShortcut('cmd+option+arrowup')).toMatchObject({
      key: 'ArrowUp',
      meta: true,
      alt: true,
      label: 'Alt+Meta+ArrowUp',
    })
    expect(resolveCadShortcut('esc').label).toBe('Escape')
    expect(resolveCadShortcut('control+return').label).toBe('Ctrl+Enter')
    expect(resolveCadShortcut('f12').label).toBe('F12')
    expect(resolveCadShortcut('space').label).toBe('Space')
    expect(resolveCadShortcut('Delete').label).toBe('Delete')
  })

  test('accepts key and modifier options and rejects invalid flags', () => {
    expect(
      resolveCadShortcut({ key: 'g', ctrl: true, shift: true }),
    ).toMatchObject({
      key: 'G',
      ctrl: true,
      shift: true,
      alt: false,
      meta: false,
      label: 'Ctrl+Shift+G',
    })
    expect(resolveCadShortcut({ key: ' ' }).label).toBe('Space')
    expect(() =>
      resolveCadShortcut({
        key: 'g',
        ctrl: 'yes' as unknown as boolean,
      }),
    ).toThrow(TypeError)
    expect(() => resolveCadShortcut([] as unknown as string)).toThrow(TypeError)
  })

  test('rejects unknown keys, modifier-only keys, duplicate flags, and empty modifiers', () => {
    for (const input of [
      '',
      'Ctrl+',
      'Ctrl++Z',
      'Ctrl+Ctrl+Z',
      'Ctrl+Nope',
      'Ctrl',
      'Shift',
      { key: 'Control', ctrl: true },
    ]) {
      expect(() => resolveCadShortcut(input as string)).toThrow(TypeError)
    }
  })

  test('produces the same signature for equivalent spellings', () => {
    expect(resolveCadShortcut('Control+Shift+D').signature).toBe(
      resolveCadShortcut('ctrl+shift+d').signature,
    )
    expect(resolveCadShortcut('Shift+D').signature).not.toBe(
      resolveCadShortcut('Ctrl+D').signature,
    )
  })
})

describe('CadActionRegistry registrations', () => {
  test('registers actions, matches shortcuts by key and exact modifiers, and invokes them', () => {
    const registry = new CadActionRegistry()
    const contexts: CadActionContext[] = []
    const dispose = registry.register({
      id: ' demo ',
      label: '演示动作',
      icon: '✦',
      shortcut: 'Shift+D',
      contextMenu: true,
      action: (context) => {
        contexts.push(context)
      },
    })

    expect(registry.has('demo')).toBe(true)
    expect(registry.get(' demo ')).toEqual({
      id: 'demo',
      label: '演示动作',
      icon: '✦',
      shortcut: 'Shift+D',
      contextMenu: true,
      action: expect.any(Function),
    })
    const match = registry.matchShortcut(keyEvent('d', { shiftKey: true }))
    expect(match?.config.id).toBe('demo')
    expect(match?.shortcut?.label).toBe('Shift+D')
    expect(registry.matchShortcut(keyEvent('D'))).toBeUndefined()
    expect(
      registry.matchShortcut(keyEvent('d', { shiftKey: true, ctrlKey: true })),
    ).toBeUndefined()

    const context = shortcutContext({ selectedIds: ['a'], targetIds: ['a'] })
    expect(registry.invoke(match!, context)).toBe(true)
    expect(contexts).toEqual([context])
    expect(dispose()).toBe(true)
    expect(
      registry.matchShortcut(keyEvent('d', { shiftKey: true })),
    ).toBeUndefined()
  })

  test('hides actions from menus by default and generates context-menu buttons for opted-in actions', async () => {
    const registry = new CadActionRegistry()
    registry.register({ id: 'plain', action: () => {} })
    expect(registry.get('plain')?.contextMenu).toBe(false)
    expect(registry.menuButtons()).toEqual([])

    const calls: CadActionContext[] = []
    registry.register({
      id: 'favorite',
      label: (context) =>
        context.source === 'shortcut'
          ? '快捷键收藏'
          : `${context.targetIds.length} 个图元`,
      icon: '★',
      danger: true,
      shortcut: 'ctrl+shift+f',
      contextMenu: true,
      disabled: (context) => context.targetIds.length === 1,
      hidden: false,
      action: (context) => {
        calls.push(context)
      },
    })
    const [button, ...rest] = registry.menuButtons()
    expect(rest).toEqual([])
    expect(button).toMatchObject({
      id: 'favorite',
      icon: '★',
      shortcut: 'Ctrl+Shift+F',
      danger: true,
    })
    expect(typeof button?.label).toBe('function')
    expect(
      (button?.label as (context: CadContextMenuContext) => string)(
        menuContext,
      ),
    ).toBe('2 个图元')
    expect(
      (button?.disabled as (context: CadContextMenuContext) => boolean)(
        menuContext,
      ),
    ).toBe(false)
    expect(
      (button?.hidden as (context: CadContextMenuContext) => boolean)(
        menuContext,
      ),
    ).toBe(false)

    let closed = false
    await button?.action?.(
      menuActionContext(() => {
        closed = true
      }),
    )
    expect(calls).toHaveLength(1)
    const menuCall = calls[0] as CadActionContext
    expect(menuCall).toMatchObject({
      source: 'contextMenu',
      targetIds: ['a', 'b'],
      entityId: 'a',
    })
    expect(menuCall.source).toBe('contextMenu')
    if (menuCall.source === 'contextMenu') {
      menuCall.close()
      expect(closed).toBe(true)
    }

    const single = registry.get('favorite')!
    const disabledButton = registry.menuButtons()[0]!
    expect(
      (disabledButton.disabled as (context: CadContextMenuContext) => boolean)({
        ...menuContext,
        targetIds: ['a'],
      }),
    ).toBe(true)
    expect(single.id).toBe('favorite')
  })

  test('skips disabled actions and catches synchronous and asynchronous errors', async () => {
    const errorSpy = spyOn(console, 'error').mockImplementation(() => {})
    try {
      const registry = new CadActionRegistry()
      let called = 0
      registry.register({
        id: 'disabled',
        shortcut: 'Ctrl+E',
        disabled: () => true,
        action: () => {
          called += 1
        },
      })
      const disabled = registry.matchShortcut(keyEvent('e', { ctrlKey: true }))!
      expect(registry.invoke(disabled, shortcutContext())).toBe(false)
      expect(called).toBe(0)

      registry.register({
        id: 'throws',
        shortcut: 'Ctrl+T',
        action: () => {
          throw new Error('sync boom')
        },
      })
      const throws = registry.matchShortcut(keyEvent('t', { ctrlKey: true }))!
      expect(registry.invoke(throws, shortcutContext())).toBe(false)
      expect(errorSpy).toHaveBeenCalledTimes(1)

      registry.register({
        id: 'rejects',
        shortcut: 'Ctrl+R',
        action: async () => {
          throw new Error('async boom')
        },
      })
      const rejects = registry.matchShortcut(keyEvent('r', { ctrlKey: true }))!
      expect(registry.invoke(rejects, shortcutContext())).toBe(true)
      await Promise.resolve()
      expect(errorSpy).toHaveBeenCalledTimes(2)
    } finally {
      errorSpy.mockRestore()
    }
  })

  test('rejects duplicate ids or shortcuts without partially changing state', () => {
    const registry = new CadActionRegistry()
    registry.register({ id: 'a', shortcut: 'Ctrl+K', action: () => {} })
    expect(() =>
      registry.register({
        id: 'b',
        shortcut: 'ctrl+k',
        action: () => {},
      }),
    ).toThrow(RangeError)
    expect(registry.has('b')).toBe(false)
    expect(() => registry.register({ id: ' a ', action: () => {} })).toThrow(
      RangeError,
    )
    expect(registry.list()).toHaveLength(1)
    expect(
      registry.matchShortcut(keyEvent('k', { ctrlKey: true }))?.config.id,
    ).toBe('a')
  })

  test('uses an identity-bound disposer, and unregister releases the id and shortcut', () => {
    const registry = new CadActionRegistry()
    const disposeFirst = registry.register({
      id: 'a',
      shortcut: 'Ctrl+K',
      action: () => {},
    })
    expect(disposeFirst()).toBe(true)
    expect(disposeFirst()).toBe(false)
    expect(registry.has('a')).toBe(false)
    expect(
      registry.matchShortcut(keyEvent('k', { ctrlKey: true })),
    ).toBeUndefined()

    const disposeSecond = registry.register({
      id: 'a',
      shortcut: 'ctrl+k',
      action: () => {},
    })
    expect(disposeFirst()).toBe(false)
    expect(registry.has('a')).toBe(true)
    expect(registry.unregister(' missing ')).toBe(false)
    expect(registry.unregister('a')).toBe(true)
    expect(registry.unregister('a')).toBe(false)
    expect(disposeSecond()).toBe(false)
    expect(
      registry.matchShortcut(keyEvent('k', { ctrlKey: true })),
    ).toBeUndefined()

    registry.register({ id: 'b', shortcut: 'Ctrl+K', action: () => {} })
    expect(registry.unregister('b')).toBe(true)
    expect(registry.has('b')).toBe(false)
  })

  test('returns detached config snapshots and clones shortcut options', () => {
    const registry = new CadActionRegistry()
    const shortcut: CadShortcutOptions = { key: 'g', ctrl: true, shift: true }
    const input: CadActionConfig = {
      id: 'go',
      label: '前往',
      shortcut,
      action: () => {},
    }
    registry.register(input)
    shortcut.key = 'x'
    input.label = 'changed'

    expect(registry.get('go')?.label).toBe('前往')
    expect(registry.get('go')?.shortcut).toEqual({
      key: 'g',
      ctrl: true,
      shift: true,
    })
    const listed = registry.list()
    expect(listed).toHaveLength(1)
    ;(listed[0]!.shortcut as CadShortcutOptions).key = 'z'
    expect(
      (registry.get('go')?.shortcut as CadShortcutOptions | undefined)?.key,
    ).toBe('g')
    expect(registry.list()).not.toBe(listed)
    expect(registry.get('missing')).toBeUndefined()
    expect(registry.unregister('missing')).toBe(false)
  })

  test('validates action configs before storing them', () => {
    const registry = new CadActionRegistry()
    const action = () => {}
    expect(() =>
      registry.register({ id: ' ', action } as CadActionConfig),
    ).toThrow(TypeError)
    expect(() => registry.register({ id: 'a', action: null as never })).toThrow(
      TypeError,
    )
    expect(() =>
      registry.register({ id: 'a', action, shortcut: 'Ctrl+Nope' }),
    ).toThrow(TypeError)
    expect(() =>
      registry.register({
        id: 'a',
        action,
        contextMenu: 'yes' as never,
      }),
    ).toThrow(TypeError)
    expect(() =>
      registry.register({ id: 'a', action, disabled: 'yes' as never }),
    ).toThrow(TypeError)
    expect(() => registry.register({} as unknown as CadActionConfig)).toThrow(
      TypeError,
    )
    expect(registry.list()).toEqual([])
  })
})

describe('context-menu ids shared with actions', () => {
  test('lists nested button ids and exposes the reserved built-in ids', () => {
    const registry = new CadContextMenuRegistry()
    expect(registry.listIds()).toEqual([])
    registry.register({
      id: 'tools',
      label: '工具',
      children: [{ id: 'inner', label: '内部', action: () => {} }],
    })
    expect(registry.listIds()).toEqual(['tools', 'inner'])
    expect(isReservedCadContextMenuId('delete')).toBe(true)
    expect(isReservedCadContextMenuId('inner')).toBe(false)
  })
})

describe('CadActionRegistry context-menu configuration and visibility', () => {
  test('accepts per-menu overrides and evaluates them on every open', async () => {
    const registry = new CadActionRegistry()
    const calls: CadActionContext[] = []
    const menuOptions = {
      label: (context: CadContextMenuContext) =>
        `${context.targetIds.length} 个目标`,
      icon: '✦',
      danger: true,
      disabled: () => false,
      hidden: false,
      visible: (context: CadContextMenuContext) => context.targetIds.length > 1,
    }
    registry.register({
      id: 'enhance',
      label: '顶层标签',
      icon: 'A',
      danger: false,
      shortcut: 'Ctrl+Shift+E',
      contextMenu: menuOptions,
      disabled: () => true,
      hidden: true,
      visible: () => false,
      action: (context) => {
        calls.push(context)
      },
    })
    menuOptions.icon = 'mutated'
    menuOptions.label = () => 'mutated'

    const config = registry.get('enhance')!
    expect(config.contextMenu).toEqual({
      label: expect.any(Function),
      icon: '✦',
      danger: true,
      disabled: expect.any(Function),
      hidden: false,
      visible: expect.any(Function),
    })
    expect(registry.get('enhance')!.contextMenu).not.toBe(
      registry.get('enhance')!.contextMenu,
    )

    const [button, ...rest] = registry.menuButtons()
    expect(rest).toEqual([])
    expect(button).toMatchObject({
      id: 'enhance',
      icon: '✦',
      shortcut: 'Ctrl+Shift+E',
      danger: true,
    })
    const menuLabel = button!.label as (
      context: CadContextMenuContext,
    ) => string
    expect(menuLabel(menuContext)).toBe('2 个目标')
    expect(menuLabel({ ...menuContext, targetIds: [] })).toBe('0 个目标')
    expect(predicateAt(button!.disabled, menuContext)).toBe(false)
    expect(predicateAt(button!.hidden, menuContext)).toBe(false)
    expect(predicateAt(button!.visible, menuContext)).toBe(true)
    expect(
      predicateAt(button!.visible, { ...menuContext, targetIds: ['a'] }),
    ).toBe(false)

    // The shortcut still honours the top-level disabled predicate.
    const record = registry.matchShortcut(
      keyEvent('e', { ctrlKey: true, shiftKey: true }),
    )!
    expect(registry.invoke(record, shortcutContext())).toBe(false)
    expect(calls).toEqual([])

    // The menu entry uses its own disabled override.
    await button!.action!(menuActionContext())
    expect(calls).toHaveLength(1)
    expect(calls[0]!.source).toBe('contextMenu')
  })

  test('supports top-level visible and nested overrides, including disabled menu entries', async () => {
    const registry = new CadActionRegistry()
    let called = 0
    registry.register({
      id: 'top-level',
      contextMenu: true,
      visible: (context) => context.targetIds.length === 1,
      disabled: () => true,
      action: () => {
        called += 1
      },
    })
    registry.register({
      id: 'empty-config',
      contextMenu: {},
      action: () => {},
    })
    registry.register({
      id: 'nested-disabled',
      contextMenu: { disabled: true, visible: true },
      action: () => {
        called += 1
      },
    })

    const buttons = registry.menuButtons()
    const top = buttons.find((button) => button.id === 'top-level')!
    expect(predicateAt(top.visible, menuContext)).toBe(false)
    expect(predicateAt(top.visible, { ...menuContext, targetIds: ['a'] })).toBe(
      true,
    )
    expect(predicateAt(top.disabled, menuContext)).toBe(true)
    await top.action!(menuActionContext())
    expect(called).toBe(0)

    const empty = buttons.find((button) => button.id === 'empty-config')!
    expect(
      (empty.label as (context: CadContextMenuContext) => string)(menuContext),
    ).toBe('empty-config')
    expect(empty.visible).toBeUndefined()

    const nestedDisabled = buttons.find(
      (button) => button.id === 'nested-disabled',
    )!
    expect(predicateAt(nestedDisabled.disabled, menuContext)).toBe(true)
    await nestedDisabled.action!(menuActionContext())
    expect(called).toBe(0)
  })

  test('validates nested context-menu options before storing anything', () => {
    const registry = new CadActionRegistry()
    const action = () => {}
    for (const contextMenu of [
      { label: ' ' },
      { label: 1 },
      { icon: 1 },
      { danger: 'yes' },
      { disabled: 'yes' },
      { hidden: 1 },
      { visible: 'yes' },
      [],
    ]) {
      expect(() =>
        registry.register({
          id: 'invalid',
          action,
          contextMenu: contextMenu as never,
        }),
      ).toThrow(TypeError)
    }
    expect(() =>
      registry.register({ id: 'invalid', action, visible: 'yes' as never }),
    ).toThrow(TypeError)
    expect(registry.list()).toEqual([])
  })
})
