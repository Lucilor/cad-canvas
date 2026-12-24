import { describe, expect, it } from 'bun:test'
import { testUuid } from './helpers'

import { CadLayer } from '../src/cad/CadLayer'
import {
  createBlockDefinition,
  createBlockInstanceEntities,
  normalizeBlockDefinition,
} from '../src/cad/blocks'
import { CadEntityError } from '../src/cad/errors'
import { createCadEntity } from '../src/cad/entities/factory'

describe('CadLayer', () => {
  it('normalizes names and defaults to a visible, unlocked white layer', () => {
    const layer = new CadLayer({ name: '  walls  ' })
    expect(layer.name).toBe('walls')
    expect(layer.color).toBe(7)
    expect(layer.visible).toBe(true)
    expect(layer.locked).toBe(false)
    expect(layer.properties).toEqual({})
    expect(layer.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    )
    expect(Object.isFrozen(layer)).toBe(false)
    expect(layer.toObject()).toEqual({
      id: layer.id,
      name: 'walls',
      color: 7,
      visible: true,
      locked: false,
    })
    expect('properties' in layer.toObject()).toBe(false)
  })

  it('accepts concrete ACI and RGB colors and validates layer options', () => {
    expect(new CadLayer({ name: 'a', color: 1 }).color).toBe(1)
    expect(new CadLayer({ name: 'a', color: '#336699' }).color).toEqual({
      r: 51,
      g: 102,
      b: 153,
    })
    expect(() => new CadLayer({ name: '   ' })).toThrow(RangeError)
    expect(() => new CadLayer({ name: 4 as unknown as string })).toThrow(
      TypeError,
    )
    expect(() => new CadLayer({ name: 'a', color: 'ByLayer' })).toThrow(
      'must be a concrete ACI index (1..255) or RGB color, not ByBlock or ByLayer',
    )
    expect(() => new CadLayer({ name: 'a', color: 'ByBlock' })).toThrow(
      RangeError,
    )
    expect(
      () => new CadLayer({ name: 'a', visible: 1 as unknown as boolean }),
    ).toThrow('Layer visible must be a boolean')
    expect(
      () => new CadLayer({ name: 'a', locked: 'yes' as unknown as boolean }),
    ).toThrow('Layer locked must be a boolean')
  })

  it('clones with a partial update without mutating the source', () => {
    const layer = new CadLayer({ name: 'walls', color: 1 })
    expect(() => layer.clone({ color: 'ByLayer' } as never)).toThrow(RangeError)
    const valid = layer.clone({ color: '#123456', locked: true })
    expect(layer.locked).toBe(false)
    expect(layer.color).toBe(1)
    expect(valid.name).toBe('walls')
    expect(valid.color).toEqual({ r: 18, g: 52, b: 86 })
    expect(valid.locked).toBe(true)
    expect(valid.visible).toBe(true)
    expect(() => layer.clone({ visible: 'no' as never })).toThrow(TypeError)
  })

  it('clones with a trimmed new name while keeping the source and other fields intact', () => {
    const layer = new CadLayer({
      id: testUuid('rename-source'),
      name: 'walls',
      color: 2,
      visible: false,
      locked: true,
      properties: { discipline: 'structural' },
    })
    const renamed = layer.clone({ name: '  structure  ' })
    expect(renamed.name).toBe('structure')
    expect(renamed.id).toBe(layer.id)
    expect(renamed.color).toBe(2)
    expect(renamed.visible).toBe(false)
    expect(renamed.locked).toBe(true)
    expect(renamed.properties).toEqual({ discipline: 'structural' })
    expect(layer.name).toBe('walls')
    expect(layer.properties).toEqual({ discipline: 'structural' })
    expect(() => layer.clone({ name: '   ' })).toThrow(RangeError)
    expect(() => layer.clone({ name: null as never })).toThrow(TypeError)
  })

  it('keeps validated JSON properties detached across construction, cloning, and updates', () => {
    const input = {
      id: testUuid('wall-layer-properties'),
      name: 'walls',
      properties: {
        name: '承重墙',
        id: 'custom-layer-id',
        layer: 'not-the-layer-name',
        tags: ['wall'],
        metadata: { enabled: true, count: 2, note: null },
      },
    }
    const layer = new CadLayer(input)
    expect(layer.properties).toEqual({
      name: '承重墙',
      id: 'custom-layer-id',
      layer: 'not-the-layer-name',
      tags: ['wall'],
      metadata: { enabled: true, count: 2, note: null },
    })
    expect(layer.id).toBe(testUuid('wall-layer-properties'))
    expect(layer.name).toBe('walls')
    expect(layer.toObject().properties).toEqual(layer.properties)

    input.properties.tags.push('changed input')
    expect(layer.properties.tags).toEqual(['wall'])

    const clone = layer.clone()
    expect(clone.properties).toEqual(layer.properties)
    expect(clone.properties).not.toBe(layer.properties)
    ;(clone.properties.tags as string[]).push('changed clone')
    expect(layer.properties.tags).toEqual(['wall'])

    const copy = layer.toObject()
    ;(copy.properties!.tags as string[]).push('changed copy')
    expect(layer.properties.tags).toEqual(['wall'])

    const updated = layer.clone({ color: 2, properties: { label: 'updated' } })
    expect(updated.color).toBe(2)
    expect(updated.properties).toEqual({ label: 'updated' })
    expect(layer.properties.tags).toEqual(['wall'])
    expect(updated.clone({ locked: true }).properties).toEqual({
      label: 'updated',
    })

    const cleared = updated.clone({ properties: {} })
    expect(cleared.properties).toEqual({})
    expect('properties' in cleared.toObject()).toBe(false)

    const fresh = layer.clone(undefined, { resetId: true })
    expect(fresh.id).not.toBe(layer.id)
    expect(fresh.properties).toEqual(layer.properties)
    expect(fresh.properties).not.toBe(layer.properties)
  })

  it('rejects layer properties that cannot round-trip as plain JSON', () => {
    for (const properties of [null, [], 'text', 4, new Date()]) {
      expect(
        () =>
          new CadLayer({
            name: 'a',
            properties: properties as never,
          }),
      ).toThrow(/Invalid layer properties/)
    }

    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    for (const value of [
      undefined,
      NaN,
      Infinity,
      1n,
      () => 1,
      cyclic,
      new Map(),
    ]) {
      expect(
        () =>
          new CadLayer({
            name: 'a',
            properties: { bad: value } as never,
          }),
      ).toThrow(/Invalid layer properties/)
    }

    const layer = new CadLayer({ name: 'a', properties: { ok: true } })
    expect(() =>
      layer.clone({ properties: { bad: undefined } as never }),
    ).toThrow(/Invalid layer properties/)
    expect(layer.properties).toEqual({ ok: true })
  })
})

describe('entity layer and color metadata', () => {
  it('keeps default layer/color out of serialized data for backward compatibility', () => {
    const entity = createCadEntity({
      id: testUuid('line:1'),
      type: 'line',
      start: [0, 0],
      end: [10, 0],
    })
    expect(entity.layer).toBe('0')
    expect(entity.color).toBeUndefined()
    expect('layer' in entity.toObject()).toBe(false)
    expect('color' in entity.toObject()).toBe(false)
  })

  it('normalizes and serializes custom layer and color values', () => {
    const entity = createCadEntity({
      id: testUuid('circle:1'),
      type: 'circle',
      center: [20, 30],
      radius: 4,
      layer: '  annotation  ',
      color: 'byblock',
    })
    expect(entity.layer).toBe('annotation')
    expect(entity.color).toBe(0)
    expect(entity.toObject()).toMatchObject({
      layer: 'annotation',
      color: 0,
    })
    const rgbEntity = createCadEntity({
      id: testUuid('arc:1'),
      type: 'arc',
      center: [0, 0],
      radius: 5,
      startAngle: 0,
      endAngle: 90,
      color: '#336699',
    })
    expect(rgbEntity.color).toEqual({ r: 51, g: 102, b: 153 })
    expect(Object.isFrozen(rgbEntity.color)).toBe(true)
  })

  it('rejects invalid layer and color metadata with CadEntityError', () => {
    expect(() =>
      createCadEntity({
        id: testUuid('line:1'),
        type: 'line',
        start: [0, 0],
        end: [1, 1],
        layer: '   ',
      }),
    ).toThrow(CadEntityError)
    expect(() =>
      createCadEntity({
        id: testUuid('line:1'),
        type: 'line',
        start: [0, 0],
        end: [1, 1],
        color: 300,
      }),
    ).toThrow(CadEntityError)
    expect(() =>
      createCadEntity({
        id: testUuid('line:1'),
        type: 'line',
        start: [0, 0],
        end: [1, 1],
        color: 'red' as never,
      }),
    ).toThrow(CadEntityError)
  })
})

describe('block definitions and colors', () => {
  const line = createCadEntity({
    id: testUuid('line:1'),
    type: 'line',
    start: [0, 0],
    end: [10, 0],
    layer: 'walls',
    color: 1,
  })

  it('preserves member layers and colors in definitions', () => {
    const definition = createBlockDefinition(
      'stamp',
      [line],
      [testUuid('line:1')],
      [0, 0],
    )
    expect(definition.entities[0]).toMatchObject({ layer: 'walls', color: 1 })
    const normalized = normalizeBlockDefinition(definition)
    expect(normalized.entities[0]).toMatchObject({
      layer: 'walls',
      color: 1,
    })
  })

  it('keeps ByLayer / ByBlock / RGB colors on inserted members and validates option', () => {
    const byLayer = createBlockDefinition(
      'layer',
      [line],
      [testUuid('line:1')],
      [0, 0],
    )
    const members = createBlockInstanceEntities(
      byLayer,
      testUuid('block:1'),
      [10, 10],
      { color: 'ByBlock' },
    )
    expect(members[0]).toMatchObject({
      layer: 'walls',
      color: 1,
      blockInstanceId: testUuid('block:1'),
      blockName: 'layer',
    })
    expect(() =>
      createBlockInstanceEntities(byLayer, testUuid('block:2'), [0, 0], {
        color: 300,
      }),
    ).toThrow(RangeError)
  })

  it('allows ByBlock and ByLayer on definition members', () => {
    const members = [
      createCadEntity({
        id: testUuid('solid'),
        type: 'line',
        start: [0, 0],
        end: [2, 0],
        layer: 'walls',
        color: 'ByBlock',
      }),
      createCadEntity({
        id: testUuid('edge'),
        type: 'line',
        start: [0, 2],
        end: [2, 2],
        layer: 'walls',
        color: 'ByLayer',
      }),
    ]
    const definition = createBlockDefinition(
      'mixed',
      members,
      [testUuid('solid'), testUuid('edge')],
      [0, 0],
    )
    expect(definition.entities.map((entity) => entity.color)).toEqual([0, 256])
  })

  it('applies an insert layer to block members and validates the layer option', () => {
    const definition = createBlockDefinition(
      'layer-test',
      [line],
      [testUuid('line:1')],
      [0, 0],
    )
    const [member] = createBlockInstanceEntities(
      definition,
      testUuid('block:layer'),
      [0, 0],
      { layer: '  symbols  ' },
    )
    expect(member).toMatchObject({ layer: 'symbols', color: 1 })

    const [inheritedMember] = createBlockInstanceEntities(
      definition,
      testUuid('block:inherit'),
      [0, 0],
    )
    expect(inheritedMember?.layer).toBe('walls')
    expect(() =>
      createBlockInstanceEntities(definition, testUuid('block:bad'), [0, 0], {
        layer: '   ',
      }),
    ).toThrow('Block insert layer must be a non-empty string')
  })
})
