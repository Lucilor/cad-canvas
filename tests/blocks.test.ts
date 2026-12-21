import { describe, expect, it } from 'vitest'

import {
  cloneBlockDefinition,
  createBlockDefinition,
  createBlockInstanceEntities,
  explodeBlockEntities,
  normalizeBlockDefinition,
} from '../src/cad/blocks'
import { createCadEntities, createCadEntity } from '../src/cad/entities/factory'
import type { CadBlockDefinition } from '../src/cad/types'

function fixture() {
  const line = createCadEntity({
    id: 'line-1',
    type: 'line',
    start: [0, 0],
    end: [10, 0],
    groupId: 'source-group',
  })
  const circle = createCadEntity({
    id: 'circle-1',
    type: 'circle',
    center: [10, 0],
    radius: 2,
  })
  return [line, circle]
}

function definition(): CadBlockDefinition {
  return createBlockDefinition('bolt', fixture(), ['line-1', 'circle-1'], [10, 0])
}

describe('block definitions', () => {
  it('copies selected geometry into block-local coordinates without touching sources', () => {
    const entities = fixture()
    const before = entities.map((entity) => entity.toObject())
    const block = createBlockDefinition(
      '  bolt  ',
      entities,
      ['line-1', 'circle-1', 'line-1'],
      [10, 0],
    )

    expect(block.name).toBe('bolt')
    expect(block.basePoint).toEqual([10, 0])
    expect(block.entities).toHaveLength(2)
    expect(block.entities[0]).toMatchObject({
      id: 'line-1',
      type: 'line',
      start: [-10, 0],
      end: [0, 0],
    })
    expect(block.entities[0].groupId).toBeUndefined()
    expect(block.entities[1]).toMatchObject({
      id: 'circle-1',
      type: 'circle',
      center: [0, 0],
      radius: 2,
    })
    expect(entities.map((entity) => entity.toObject())).toEqual(before)
  })

  it('validates names, base points, ids, and definition structure', () => {
    const entities = fixture()
    expect(() => createBlockDefinition('', entities, ['line-1'], [0, 0])).toThrow(
      'Block name must be a non-empty string',
    )
    expect(() => createBlockDefinition('x', entities, [], [0, 0])).toThrow(
      'At least one entity is required',
    )
    expect(() =>
      createBlockDefinition('x', entities, ['missing'], [0, 0]),
    ).toThrow('Unknown CAD entity id "missing"')
    expect(() =>
      createBlockDefinition('x', entities, ['line-1'], [Number.NaN, 0]),
    ).toThrow(TypeError)

    expect(() => normalizeBlockDefinition(null)).toThrow(TypeError)
    expect(() =>
      normalizeBlockDefinition({ name: 'x', basePoint: [0, 0], entities: [] }),
    ).toThrow('Block definition entities must be a non-empty array')
    const normalized = normalizeBlockDefinition({
      name: '  stamp  ',
      basePoint: [3, 4],
      entities: [
        {
          id: 'inner',
          type: 'line',
          start: [0, 0],
          end: [1, 1],
          blockInstanceId: 'old',
          blockName: 'old',
          groupId: 'old',
        },
      ],
    })
    expect(normalized.name).toBe('stamp')
    expect(normalized.entities[0].groupId).toBeUndefined()
    expect(normalized.entities[0].blockInstanceId).toBeUndefined()
    expect(normalized.entities[0].blockName).toBeUndefined()
  })

  it('returns detached definition copies', () => {
    const block = definition()
    const copy = cloneBlockDefinition(block)
    copy.basePoint[0] = 99
    copy.entities[0].id = 'changed'
    expect(block.basePoint).toEqual([10, 0])
    expect(block.entities[0].id).toBe('line-1')
  })
})

describe('block instances', () => {
  it('inserts with scale, rotation, unique member ids, and block ownership', () => {
    const block = definition()
    const inserted = createBlockInstanceEntities(
      block,
      'block-7',
      [100, 50],
      { rotation: 90, scale: 2 },
    )
    expect(inserted.map((entity) => entity.id)).toEqual([
      'block-7:1',
      'block-7:2',
    ])
    expect(inserted[0].toObject()).toMatchObject({
      type: 'line',
      start: [100, 30],
      end: [100, 50],
      blockInstanceId: 'block-7',
      blockName: 'bolt',
    })
    expect(inserted[1].toObject()).toMatchObject({
      type: 'circle',
      center: [100, 50],
      radius: 4,
      blockInstanceId: 'block-7',
      blockName: 'bolt',
    })
    expect(inserted.every((entity) => entity.groupId === undefined)).toBe(true)
  })

  it('defaults to no rotation or scaling and validates insertion options', () => {
    const inserted = createBlockInstanceEntities(definition(), 'i', [20, 10])
    expect(inserted[0].toObject()).toMatchObject({
      start: [10, 10],
      end: [20, 10],
    })
    expect(inserted[1].toObject()).toMatchObject({ center: [20, 10], radius: 2 })
    expect(() =>
      createBlockInstanceEntities(definition(), '', [0, 0]),
    ).toThrow(TypeError)
    expect(() =>
      createBlockInstanceEntities(definition(), 'i', [0, Number.NaN]),
    ).toThrow(TypeError)
    expect(() =>
      createBlockInstanceEntities(definition(), 'i', [0, 0], { rotation: Infinity }),
    ).toThrow(TypeError)
    expect(() =>
      createBlockInstanceEntities(definition(), 'i', [0, 0], { scale: 0 }),
    ).toThrow('Block scale must be a finite number greater than 0')
  })

  it('explodes only the requested instance while preserving geometry', () => {
    const entities = createCadEntities([
      ...createBlockInstanceEntities(definition(), 'a', [0, 0]).map((entity) =>
        entity.toObject(),
      ),
      ...createBlockInstanceEntities(definition(), 'b', [50, 50]).map((entity) =>
        entity.toObject(),
      ),
    ])
    expect(explodeBlockEntities(entities, 'a')).toEqual(['a:1', 'a:2'])
    const after = entities[0].toObject()
    expect(after.blockInstanceId).toBeUndefined()
    expect(after.blockName).toBeUndefined()
    expect(after).toMatchObject({ type: 'line', start: [-10, 0], end: [0, 0] })
    expect(entities[2].blockInstanceId).toBe('b')
    expect(entities[3].blockInstanceId).toBe('b')
    expect(() => explodeBlockEntities(entities, 'missing')).toThrow(
      'Unknown CAD block instance "missing"',
    )
  })
})
