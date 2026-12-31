import { describe, expect, mock, test } from 'bun:test'
import type { CadCanvas } from '../src/cad/CadCanvas'
import {
  CAD_WORKBENCH_MENU_IDS as ids,
  type CadMenuContext,
  type CadMenuEntry,
  type CadMenuItem,
  type CadMenuSubmenu,
  resolveCadWorkbenchMenus,
} from '../src/cad/workbenchMenu'

const file = { openJson() {}, saveJson() {}, savePng() {} }

function nodes(entries: readonly CadMenuEntry[]) {
  const result: Exclude<CadMenuEntry, { type: 'separator' }>[] = []
  for (const entry of entries) {
    if (entry.type === 'separator') continue
    result.push(entry)
    if (entry.type === 'submenu') result.push(...nodes(entry.items))
  }
  return result
}

function isAction(entry: CadMenuEntry): entry is CadMenuItem {
  return entry.type !== 'submenu' && entry.type !== 'separator'
}

describe('workbench menu configuration', () => {
  test('exposes every stable built-in ID exactly once in predictable order', () => {
    const groups = resolveCadWorkbenchMenus({}, file)
    expect(groups.map(({ id }) => id)).toEqual([
      'file',
      'edit',
      'view',
      'drafting',
    ])
    expect(
      groups.flatMap(({ items }) => nodes(items).map(({ id }) => id)),
    ).toEqual(Object.values(ids))
  })

  test('localizes built-in labels without changing IDs, shortcuts or custom text', () => {
    const groups = resolveCadWorkbenchMenus(
      { menuOverrides: { [ids.copy]: { label: 'Copy item' } } },
      file,
      'zh-CN',
    )
    expect(groups.map(({ label }) => label)).toEqual([
      '文件',
      '编辑',
      '查看',
      '绘图辅助',
    ])
    const items = groups.flatMap(({ items }) => nodes(items))
    expect(items.map(({ id }) => id)).toEqual(Object.values(ids))
    expect(items.find(({ id }) => id === ids.fit)?.label).toBe('适应视图')
    expect(items.find(({ id }) => id === ids.copy)).toMatchObject({
      label: 'Copy item',
      shortcut: 'Ctrl+C',
    })
    expect(resolveCadWorkbenchMenus({}, file)[0]?.label).toBe('File')
  })

  test('localizes Edit history commands and shows platform-specific shortcuts', () => {
    for (const [locale, platform, undoLabel, redoLabel, undo, redo] of [
      ['en', 'MacIntel', 'Undo', 'Redo', 'Cmd+Z', 'Cmd+Shift+Z'],
      ['zh-CN', 'Win32', '撤销', '重做', 'Ctrl+Z', 'Ctrl+Shift+Z, Ctrl+Y'],
      ['en', 'Linux x86_64', 'Undo', 'Redo', 'Ctrl+Z', 'Ctrl+Shift+Z, Ctrl+Y'],
      ['en', '', 'Undo', 'Redo', 'Ctrl+Z', 'Ctrl+Shift+Z, Ctrl+Y'],
    ] as const) {
      const items = resolveCadWorkbenchMenus(
        {},
        file,
        locale,
        undefined,
        platform,
      ).find(({ id }) => id === 'edit')?.items
      expect(items?.slice(0, 3)).toMatchObject([
        { id: ids.undo, label: undoLabel, shortcut: undo },
        {
          id: ids.redo,
          label: redoLabel,
          shortcut: redo,
        },
        { type: 'separator' },
      ])
    }
  })

  test('Edit history actions read current availability and call the canvas', () => {
    let position = 0
    let length = 0
    const undo = mock(() => {
      position--
      return true
    })
    const redo = mock(() => {
      position++
      return true
    })
    const canvas = {
      canUndo: () => position > 0,
      canRedo: () => position < length,
      undo,
      redo,
    } as unknown as CadCanvas
    const event = {
      canvas,
      selectedIds: [],
      locale: 'en',
      originalEvent: {} as MouseEvent,
    } as const
    const items = resolveCadWorkbenchMenus({}, file)
      .find(({ id }) => id === 'edit')
      ?.items.filter(isAction)
    const undoItem = items?.find(({ id }) => id === ids.undo)
    const redoItem = items?.find(({ id }) => id === ids.redo)
    const disabled = (item: CadMenuItem | undefined) =>
      typeof item?.disabled === 'function'
        ? item.disabled(event)
        : item?.disabled

    expect([disabled(undoItem), disabled(redoItem)]).toEqual([true, true])
    position = length = 1
    expect([disabled(undoItem), disabled(redoItem)]).toEqual([false, true])
    undoItem?.action(event)
    expect(undo).toHaveBeenCalledTimes(1)
    expect([disabled(undoItem), disabled(redoItem)]).toEqual([true, false])
    redoItem?.action(event)
    expect(redo).toHaveBeenCalledTimes(1)
    expect([disabled(undoItem), disabled(redoItem)]).toEqual([false, true])
  })

  test('restores preferences from the localized View menu', () => {
    const resetSettings = mock(() => {})
    const canvas = { resetSettings } as unknown as CadCanvas
    for (const [locale, label] of [
      ['en', 'Restore Default Settings'],
      ['zh-CN', '恢复默认设置'],
    ] as const) {
      const view = resolveCadWorkbenchMenus({}, file, locale).find(
        ({ id }) => id === 'view',
      )
      const item = view?.items
        .filter(isAction)
        .find(({ id }) => id === ids.resetSettings)
      expect(item?.label).toBe(label)
      item?.action({
        canvas,
        selectedIds: [],
        locale,
        originalEvent: {} as MouseEvent,
      })
    }
    expect(resetSettings).toHaveBeenCalledTimes(2)
  })

  test('preserves locale-dependent labels supplied by an extension', () => {
    const label = ({ locale }: CadMenuContext) =>
      locale === 'zh-CN' ? '项目' : 'Project'
    const groups = resolveCadWorkbenchMenus(
      {
        menus: [
          {
            id: 'project',
            label,
            items: [{ id: 'project.run', label, action() {} }],
          },
        ],
      },
      file,
      'zh-CN',
    )
    const group = groups.at(-1)
    expect(group?.label).toBe(label)
    expect(group?.items.filter(isAction)[0]?.label).toBe(label)
  })

  test('extends existing groups, adds new groups, and overrides items by ID', () => {
    const action = mock(() => {})
    const groups = resolveCadWorkbenchMenus(
      {
        menus: [
          {
            id: 'edit',
            label: 'Modify',
            items: [{ id: 'edit.extra', label: 'Extra', action }],
          },
          {
            id: 'tools',
            label: 'Tools',
            items: [{ id: 'tools.run', label: 'Run', action }],
          },
        ],
        menuOverrides: {
          [ids.delete]: false,
          [ids.copy]: { label: 'Duplicate', action },
          'tools.run': { label: 'Start' },
        },
      },
      file,
    )
    const edit = groups.find(({ id }) => id === 'edit')
    expect(edit?.label).toBe('Modify')
    const editActions = edit?.items.filter(isAction)
    expect(editActions?.at(-1)?.id).toBe('edit.extra')
    expect(editActions?.some(({ id }) => id === ids.delete)).toBe(false)
    expect(editActions?.find(({ id }) => id === ids.copy)).toMatchObject({
      label: 'Duplicate',
      shortcut: 'Ctrl+C',
      action,
    })
    expect(groups.at(-1)?.items.filter(isAction)[0]?.label).toBe('Start')
  })

  test('supports overriding nested actions and cleans up empty submenus and separators', () => {
    const groups = resolveCadWorkbenchMenus(
      {
        menuOverrides: {
          [ids.zoom]: { label: 'Magnify' },
          [ids.zoomIn]: { label: 'Increase' },
          [ids.resetZoom]: false,
        },
      },
      file,
    )
    const zoom = groups
      .find(({ id }) => id === 'view')
      ?.items.find((entry): entry is CadMenuSubmenu => entry.type === 'submenu')
    expect(zoom?.label).toBe('Magnify')
    expect(
      zoom?.items.map((entry) =>
        entry.type === 'separator' ? 'separator' : entry.id,
      ),
    ).toEqual([ids.zoomIn, ids.zoomOut, 'separator', ids.fit])
    expect(zoom?.items.filter(isAction)[0]?.label).toBe('Increase')

    const withoutZoom = resolveCadWorkbenchMenus(
      {
        menuOverrides: {
          [ids.zoomIn]: false,
          [ids.zoomOut]: false,
          [ids.resetZoom]: false,
          [ids.fit]: false,
          [ids.toolbar]: false,
          [ids.inspector]: false,
          [ids.statusBar]: false,
          [ids.lineWeightSettings]: false,
          [ids.resetSettings]: false,
        },
      },
      file,
    )
    expect(withoutZoom.some(({ id }) => id === 'view')).toBe(false)
  })

  test('omits unavailable modules but allows toggling an enabled hidden module', () => {
    let visible = false
    const setModuleVisible = mock((_module: string, next: boolean) => {
      visible = next
    })
    const canvas = {
      workbench: { isModuleVisible: () => visible, setModuleVisible },
    } as unknown as CadCanvas
    const context = { canvas, selectedIds: [], locale: 'zh-CN' } as const
    const groups = resolveCadWorkbenchMenus(
      { menuOverrides: { [ids.statusBar]: { visible: true } } },
      file,
      context.locale,
      (module) => module !== 'statusBar',
    )
    const items = groups.find(({ id }) => id === 'view')?.items.filter(isAction)
    expect(items?.map(({ id, label }) => [id, label])).toEqual([
      [ids.toolbar, '工具栏'],
      [ids.inspector, '属性栏'],
      [ids.lineWeightSettings, '线宽设置…'],
      [ids.resetSettings, '恢复默认设置'],
    ])
    const toggle = items?.[0]
    const checked = toggle?.checked as (context: CadMenuContext) => boolean
    expect(checked(context)).toBe(false)
    const event = { ...context, originalEvent: {} as MouseEvent }
    toggle?.action(event)
    expect(setModuleVisible).toHaveBeenLastCalledWith('toolbar', true)
    expect(checked(context)).toBe(true)
    toggle?.action(event)
    expect(setModuleVisible).toHaveBeenLastCalledWith('toolbar', false)
    expect(checked(context)).toBe(false)
  })

  test('omits the toolbar command when the toolbar module is disabled', () => {
    const groups = resolveCadWorkbenchMenus(
      {},
      file,
      'en',
      (module) => module !== 'toolbar',
    )
    expect(
      groups.flatMap(({ items }) => nodes(items)).map(({ id }) => id),
    ).not.toContain(ids.toolbar)
  })

  test('opens lineweight settings from the localized View command', () => {
    const openLineWeightSettings = mock(() => {})
    const commands = { ...file, openLineWeightSettings }
    const findItem = (locale: CadMenuContext['locale']) =>
      resolveCadWorkbenchMenus({}, commands, locale)
        .find(({ id }) => id === 'view')
        ?.items.filter(isAction)
        .find(({ id }) => id === ids.lineWeightSettings)
    expect(findItem('en')?.label).toBe('Lineweight Settings…')
    const chinese = findItem('zh-CN')
    expect(chinese?.label).toBe('线宽设置…')
    const event = {
      canvas: {} as CadCanvas,
      locale: 'zh-CN',
      selectedIds: [],
      originalEvent: {} as MouseEvent,
    } as const
    chinese?.action(event)
    expect(openLineWeightSettings).toHaveBeenCalledWith(event)
  })

  test('keeps IDs reserved throughout a hidden submenu', () => {
    expect(() =>
      resolveCadWorkbenchMenus(
        {
          menus: [
            {
              id: 'extensions',
              label: 'Extensions',
              items: [
                {
                  type: 'submenu',
                  id: 'extensions.duplicate',
                  label: 'Nested',
                  items: [{ id: ids.zoomIn, label: 'Imposter', action() {} }],
                },
              ],
            },
          ],
          menuOverrides: { [ids.zoom]: false },
        },
        file,
      ),
    ).toThrow(RangeError)
  })

  test('zoom submenu changes magnification without moving the view center', () => {
    const center = { x: 37, y: -16 }
    let viewport = { center, zoom: 2 }
    const canvas = {
      getViewport: () => viewport,
      setViewport: (next: typeof viewport) => {
        viewport = next
      },
    } as unknown as CadCanvas
    const context = { canvas, selectedIds: [], locale: 'en' } as const
    const event = { ...context, originalEvent: {} as MouseEvent }
    const items = resolveCadWorkbenchMenus({}, file)
      .flatMap(({ items }) => nodes(items))
      .filter(isAction)
    const reset = items.find(({ id }) => id === ids.resetZoom)
    items.find(({ id }) => id === ids.zoomIn)?.action(event)
    expect(viewport).toEqual({ center, zoom: 2.5 })
    items.find(({ id }) => id === ids.zoomOut)?.action(event)
    expect(viewport).toEqual({ center, zoom: 2 })
    reset?.action(event)
    expect(viewport).toEqual({ center, zoom: 1 })
    expect(
      typeof reset?.disabled === 'function' && reset.disabled(context),
    ).toBe(true)
  })

  test('removing a built-in item does not allow another item to impersonate its ID', () => {
    expect(() =>
      resolveCadWorkbenchMenus(
        {
          menus: [
            {
              id: 'tools',
              label: 'Tools',
              items: [{ id: ids.delete, label: 'Other', action() {} }],
            },
          ],
          menuOverrides: { [ids.delete]: false },
        },
        file,
      ),
    ).toThrow(RangeError)
  })

  test('selection and drafting state callbacks read current state', () => {
    let snap = false
    const setObjectSnapEnabled = mock((enabled: boolean) => {
      snap = enabled
    })
    const canvas = {
      getObjectSnapEnabled: () => snap,
      setObjectSnapEnabled,
    } as unknown as CadCanvas
    const groups = resolveCadWorkbenchMenus({}, file)
    const selected: string[] = []
    const state: CadMenuContext = {
      canvas,
      selectedIds: selected,
      locale: 'en',
    }
    const items = groups.flatMap(({ items }) => nodes(items)).filter(isAction)
    const copy = items.find(({ id }) => id === ids.copy)
    const snapItem = items.find(({ id }) => id === ids.objectSnap)
    const isCopyDisabled = copy?.disabled as (
      context: CadMenuContext,
    ) => boolean
    const isSnapChecked = snapItem?.checked as (
      context: CadMenuContext,
    ) => boolean
    expect(isCopyDisabled(state)).toBe(true)
    selected.push('entity')
    expect(isCopyDisabled(state)).toBe(false)
    expect(isSnapChecked(state)).toBe(false)
    snapItem?.action({ ...state, originalEvent: {} as MouseEvent })
    expect(setObjectSnapEnabled).toHaveBeenCalledWith(true)
    expect(isSnapChecked(state)).toBe(true)
  })
})
