import { describe, expect, it } from 'bun:test'
import { testUuid } from './helpers'

import { createCadEntity } from '../src/cad/entities/factory'
import {
  expandSelectionUnitIds,
  matchEntitiesInBox,
  selectionAfterClickUnits,
  selectionAfterDragStartUnits,
} from '../src/cad/selection'
import type { CadEntityData } from '../src/cad/types'

function line(
  id: string,
  start: [number, number],
  end: [number, number],
  extra: Partial<CadEntityData> = {},
): CadEntityData {
  return { id, type: 'line', start, end, ...extra } as CadEntityData
}

function circle(
  id: string,
  center: [number, number],
  radius: number,
  extra: Partial<CadEntityData> = {},
): CadEntityData {
  return { id, type: 'circle', center, radius, ...extra } as CadEntityData
}

describe('selection units', () => {
  it('expands a seed to its complete group and block, transitively, in entity order', () => {
    const entities = [
      { id: 'a', groupId: 'team' },
      { id: 'b', groupId: 'team', blockInstanceId: 'insert' },
      { id: 'c', blockInstanceId: 'insert' },
      { id: 'd' },
      { id: 'e', groupId: 'team' },
    ]
    expect(expandSelectionUnitIds(entities, ['b'])).toEqual([
      'a',
      'b',
      'c',
      'e',
    ])
    expect(expandSelectionUnitIds(entities, ['d', 'c', 'missing'])).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ])
    expect(expandSelectionUnitIds(entities, ['d'])).toEqual(['d'])
    expect(expandSelectionUnitIds(entities, ['missing'])).toEqual([])
    expect(expandSelectionUnitIds([], ['a'])).toEqual([])
  })

  it('clicks a whole unit and toggles the complete unit with a modifier', () => {
    expect(selectionAfterClickUnits([], ['a', 'b'], false)).toEqual(['a', 'b'])
    expect(selectionAfterClickUnits(['x', 'a'], ['a', 'b'], false)).toEqual([
      'a',
      'b',
    ])
    expect(selectionAfterClickUnits(['x', 'a'], ['a', 'b'], true)).toEqual([
      'x',
      'a',
      'b',
    ])
    expect(selectionAfterClickUnits(['x', 'a', 'b'], ['a', 'b'], true)).toEqual(
      ['x'],
    )
    expect(selectionAfterClickUnits([], [], false)).toEqual([])
    expect(selectionAfterClickUnits(['x'], [], true)).toEqual(['x'])
  })

  it('isolates or adds each dragged unit without changing an equivalent selection', () => {
    expect(selectionAfterDragStartUnits(['a', 'b'], ['a', 'b'], false)).toEqual(
      ['a', 'b'],
    )
    expect(selectionAfterDragStartUnits(['x'], ['a', 'b'], false)).toEqual([
      'a',
      'b',
    ])
    expect(selectionAfterDragStartUnits(['x'], ['a', 'b'], true)).toEqual([
      'x',
      'a',
      'b',
    ])
    expect(selectionAfterDragStartUnits(['x'], [], false)).toEqual(['x'])
  })
})

describe('matchEntitiesInBox', () => {
  const entities: CadEntityData[] = [
    line('line-inside', [2, 2], [8, 8]),
    line('line-crossing', [5, 5], [15, 5]),
    line('line-outside', [20, 20], [30, 30]),
    circle('circle-inside', [5, 5], 1),
    circle('circle-partial', [10, 5], 2),
    createCadEntity({
      id: testUuid('polyline-through'),
      type: 'polyline',
      points: [
        [-1, 4],
        [11, 4],
        [11, 6],
        [-1, 6],
      ],
      closed: true,
    }).toObject(),
    line('line-hidden', [3, 3], [4, 4], { visible: false }),
    line('line-locked', [3, 6], [4, 6], { interactive: false }),
    createCadEntity({
      id: testUuid('arc-through'),
      type: 'arc',
      center: [10, 0],
      radius: 4,
      startAngle: 0,
      endAngle: 180,
    }).toObject(),
  ]
  const box = { minX: 0, minY: 0, maxX: 10, maxY: 10 }

  it('window selection returns only fully enclosed, visible, interactive entities', () => {
    expect(matchEntitiesInBox(entities, box, 'window')).toEqual([
      'line-inside',
      'circle-inside',
    ])
  })

  it('crossing selection also returns entities whose outline touches or crosses the box', () => {
    expect(matchEntitiesInBox(entities, box, 'crossing')).toEqual([
      'line-inside',
      'line-crossing',
      'circle-inside',
      'circle-partial',
      testUuid('polyline-through'),
      testUuid('arc-through'),
    ])
  })

  it('normalizes reversed bounds and includes outlines on the boundary', () => {
    const boundary = line('edge', [0, 0], [10, 10])
    const reversed = { minX: 10, minY: 10, maxX: 0, maxY: 0 }
    expect(matchEntitiesInBox([boundary], reversed, 'window')).toEqual(['edge'])
    expect(matchEntitiesInBox([boundary], reversed, 'crossing')).toEqual([
      'edge',
    ])
  })

  it('does not treat the interior of an unfilled closed outline as crossing geometry', () => {
    const frame = createCadEntity({
      id: testUuid('frame'),
      type: 'polyline',
      points: [
        [-5, -5],
        [15, -5],
        [15, 15],
        [-5, 15],
      ],
      closed: true,
    }).toObject()
    expect(matchEntitiesInBox([frame], box, 'window')).toEqual([])
    expect(matchEntitiesInBox([frame], box, 'crossing')).toEqual([])
  })
})
