import { describe, expect, test } from 'bun:test'
import { CadLayer } from '../src/cad/CadLayer'
import { CadDimension } from '../src/cad/entities/CadDimension'
import type { CadEntity } from '../src/cad/entities/CadEntity'
import { CadLine } from '../src/cad/entities/CadLine'
import type {
  CadAlignedDimensionData,
  CadBlockInstance,
} from '../src/cad/types'
import {
  getSelectedEditableDimensions,
  readCadWorkbenchStyleDraft,
  saveCadWorkbenchDimensionOverride,
} from '../src/cad/workbenchDimensionStyles'
import {
  CAD_WORKBENCH_MENU_IDS,
  resolveCadWorkbenchMenus,
  type CadMenuActionContext,
} from '../src/cad/workbenchMenu'

describe('workbench dimension styles', () => {
  test('offers a locale-independent drafting command which can be hidden', () => {
    const actions: CadMenuActionContext[] = []
    const commands = {
      openJson() {},
      saveJson() {},
      savePng() {},
      openDimensionStyles: (context: CadMenuActionContext) => {
        actions.push(context)
      },
    }
    const id = CAD_WORKBENCH_MENU_IDS.dimensionStyles
    expect(id).toBe('drafting.dimension-styles')
    for (const [locale, label] of [
      ['en', 'Dimension Styles…'],
      ['zh-CN', '标注样式…'],
    ] as const) {
      const group = resolveCadWorkbenchMenus({}, commands, locale).find(
        ({ id }) => id === 'drafting',
      )
      const item = group?.items.find((item) => 'id' in item && item.id === id)
      expect(item).toMatchObject({
        id,
        label,
        action: commands.openDimensionStyles,
      })
    }
    expect(
      resolveCadWorkbenchMenus({ menuOverrides: { [id]: false } }, commands)
        .flatMap(({ items }) => items)
        .some((item) => 'id' in item && item.id === id),
    ).toBe(false)
  })

  test('writes only the named style fields and explicitly clears blank values', () => {
    const draft = readCadWorkbenchStyleDraft({
      name: '  Assembly  ',
      dimblk: '',
      dimgap: -2,
      dimexe: 3,
      dimscale: 3,
    })
    expect(draft).toEqual({
      name: 'Assembly',
      dimblk: '',
      dimasz: undefined,
      dimtxt: undefined,
      dimexo: undefined,
      dimexe: 3,
      dimscale: 3,
      dimgap: -2,
    })
  })

  test('only the current editable dimension receives overrides; clearing does not affect its style or geometry', () => {
    const layer = new CadLayer({ name: '0' })
    const model: CadAlignedDimensionData = {
      id: 'one',
      type: 'dimension',
      dimensionType: 'aligned',
      layer: layer.name,
      start: [0, 0],
      end: [20, 0],
      dimensionLinePoint: [0, 6],
      textRotation: 15,
      dimensionStyleId: 'shared',
      dimOverride: { dimtxt: 8 },
    }
    const entities = new Map([
      ['one', new CadDimension(model)],
      ['two', new CadDimension({ ...model, id: 'two' })],
    ])
    let selected = ['one', 'two']
    let locked = false
    const updates: string[] = []
    const canvas = {
      getLayer: () => new CadLayer({ name: layer.name, locked }),
      getBlockInstance: () => undefined,
      getSelectedIds: () => selected,
      getEntity: (id: string) => entities.get(id),
      updateEntity(id: string, next: unknown) {
        updates.push(id)
        const updated = new CadDimension(next as CadAlignedDimensionData)
        entities.set(id, updated)
        return updated
      },
    }
    expect(
      saveCadWorkbenchDimensionOverride(canvas, 'one', {
        dimblk: '',
        dimgap: -2,
        dimexo: 0,
      }),
    ).toBe(true)
    expect(entities.get('one')?.toObject()).toMatchObject({
      dimensionStyleId: 'shared',
      dimOverride: { dimblk: '', dimgap: -2, dimexo: 0 },
      textRotation: 15,
    })
    expect(entities.get('two')?.toObject().dimOverride).toEqual({ dimtxt: 8 })
    locked = true
    expect(saveCadWorkbenchDimensionOverride(canvas, 'one', {})).toBe(false)
    locked = false
    selected = ['two']
    expect(saveCadWorkbenchDimensionOverride(canvas, 'one', {})).toBe(false)
    selected = ['one']
    expect(saveCadWorkbenchDimensionOverride(canvas, 'one', {})).toBe(true)
    expect(entities.get('one')?.toObject().dimOverride).toBeUndefined()
    expect(saveCadWorkbenchDimensionOverride(canvas, 'one', {})).toBe(true)
    expect(updates).toEqual(['one', 'one'])
  })

  test('excludes locked dimensions, locked block instances, disabled dimensions and other entities', () => {
    const editableLayer = new CadLayer({ name: 'editable' })
    const lockedLayer = new CadLayer({ name: 'locked', locked: true })
    const dimension = (
      id: string,
      options: {
        layer?: string
        blockInstanceId?: string
        blockName?: string
        interaction?: false
      } = {},
    ) =>
      new CadDimension({
        id,
        dimensionType: 'linear',
        axis: 'horizontal',
        start: [0, 0],
        end: [20, 0],
        dimensionLinePoint: [0, 6],
        layer: editableLayer.name,
        ...options,
      })
    const entities = new Map<string, CadEntity>(
      [
        dimension('editable'),
        dimension('locked', { layer: lockedLayer.name }),
        dimension('block-locked', {
          blockInstanceId: 'instance',
          blockName: 'block',
        }),
        dimension('disabled', { interaction: false }),
        new CadLine({ id: 'line', start: [0, 0], end: [20, 0] }),
      ].map((entity) => [entity.id, entity]),
    )
    expect(
      getSelectedEditableDimensions({
        getSelectedIds: () => [
          'line',
          'editable',
          'locked',
          'block-locked',
          'disabled',
          'missing',
        ],
        getEntity: (id) => entities.get(id),
        getLayer: (name) =>
          name === lockedLayer.name ? lockedLayer : editableLayer,
        getBlockInstance: () =>
          ({ layer: lockedLayer.name }) as CadBlockInstance,
      }),
    ).toEqual(['editable'])
  })
})
