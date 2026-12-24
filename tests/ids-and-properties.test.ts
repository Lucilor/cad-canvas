import { describe, expect, it } from 'bun:test'
import { testUuid } from './helpers'

import { CadLayer } from '../src/cad/CadLayer'
import { CadEntityError } from '../src/cad/errors'
import {
  CadArc,
  CadCircle,
  CadEllipse,
  CadEntity,
  CadLine,
  CadPolyline,
  createCadEntities,
  createCadEntity,
} from '../src/cad/entities'
import type { CadEntityInputData } from '../src/cad/types'

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function lineData(id: string): CadEntityInputData {
  return { id, type: 'line', start: [0, 0], end: [10, 0] }
}

function allEntityTypes(id: string): CadEntity[] {
  return [
    new CadLine({ id, start: [1, 2], end: [3, 4] }),
    new CadPolyline({
      id,
      points: [
        [0, 0],
        [2, 0],
        [2, 2],
      ],
      properties: { role: 'outline' },
    }),
    new CadCircle({
      id,
      center: [1, 2],
      radius: 3,
      properties: { role: 'hole' },
    }),
    new CadArc({
      id,
      center: [1, 2],
      radius: 3,
      startAngle: 0,
      endAngle: 90,
    }),
    new CadEllipse({
      id,
      center: [1, 2],
      radiusX: 4,
      radiusY: 2,
    }),
  ]
}

describe('CAD identities', () => {
  it('generates UUIDv4 ids for layers and accepts explicit non-empty string ids', () => {
    const first = new CadLayer({ name: 'WALLS' })
    const second = new CadLayer({ name: 'WALLS' })
    expect(first.id).toMatch(UUID_V4)
    expect(second.id).toMatch(UUID_V4)
    expect(first.id).not.toBe(second.id)
    expect(first.toObject().id).toBe(first.id)
    expect(new CadLayer({ id: first.id, name: 'COPY' }).id).toBe(first.id)

    expect(new CadLayer({ id: 'walls', name: 'WALLS' }).id).toBe('walls')
    expect(
      new CadLayer({
        id: '00000000-0000-4000-7000-800000000000',
        name: 'LEGACY',
      }).id,
    ).toBe('00000000-0000-4000-7000-800000000000')
    expect(
      new CadLayer({ id: 'layer:walls', name: 'WALLS' }).toObject().id,
    ).toBe('layer:walls')
    expect(() => new CadLayer({ id: '   ', name: 'WALLS' })).toThrow(
      /Layer id must be a non-empty string/,
    )
    expect(() => new CadLayer({ id: 123 as never, name: 'WALLS' })).toThrow(
      /Layer id must be a non-empty string/,
    )
  })

  it('accepts legacy entity ids and generates UUIDs when omitted', () => {
    for (const type of [
      'line',
      'polyline',
      'circle',
      'arc',
      'ellipse',
    ] as const) {
      const input =
        type === 'line'
          ? { type, start: [0, 0], end: [1, 1] }
          : type === 'polyline'
            ? {
                type,
                points: [
                  [0, 0],
                  [1, 1],
                ],
              }
            : type === 'circle'
              ? { type, center: [0, 0], radius: 1 }
              : type === 'arc'
                ? {
                    type,
                    center: [0, 0],
                    radius: 1,
                    startAngle: 0,
                    endAngle: 90,
                  }
                : { type, center: [0, 0], radiusX: 2, radiusY: 1 }
      expect(
        createCadEntity({ ...input, id: 'legacy-line-1' } as never).id,
      ).toBe('legacy-line-1')
      expect(createCadEntity(input as never).id).toMatch(UUID_V4)
    }
    const upper = testUuid('uppercase').toUpperCase()
    expect(createCadEntity(lineData(upper)).id).toBe(upper)
  })

  it('resetIds changes only that instance identity and is chainable', () => {
    const line = new CadLine({
      id: testUuid('entity-original'),
      start: [1, 2],
      end: [3, 4],
      groupId: 'grp',
      properties: { name: 'part' },
    })
    const before = line.toObject()
    const oldId = line.id
    expect(line.resetIds()).toBe(line)
    expect(line.id).toMatch(UUID_V4)
    expect(line.id).not.toBe(oldId)
    expect(line.toObject()).toEqual({ ...before, id: line.id })
    expect(line.groupId).toBe('grp')
    const original = new CadLayer({ id: testUuid('layer-original'), name: 'A' })
    expect(original.resetIds()).toBe(original)
    expect(original.id).toMatch(UUID_V4)
    expect(original.id).not.toBe(testUuid('layer-original'))
    expect(original.toObject()).toEqual({
      id: original.id,
      name: 'A',
      color: 7,
      visible: true,
      locked: false,
    })
  })

  it('keeps ids by default and resets only the cloned root id on request', () => {
    for (const entity of allEntityTypes(testUuid('clone-source'))) {
      const kept = entity.clone()
      expect(kept).not.toBe(entity)
      expect(kept.id).toBe(entity.id)
      const fresh = entity.clone({ resetId: true })
      expect(fresh.id).toMatch(UUID_V4)
      expect(fresh.id).not.toBe(entity.id)
      expect(entity.id).toBe(testUuid('clone-source'))
      expect(fresh.toObject()).toEqual({ ...entity.toObject(), id: fresh.id })
      expect(() => entity.clone({ resetId: 'yes' as never })).toThrow(
        /resetId must be a boolean/,
      )
      expect(() => entity.clone(null as never)).toThrow(/clone options/)
    }

    const layer = new CadLayer({
      id: testUuid('layer-clone'),
      name: 'A',
      color: 2,
    })
    expect(layer.clone().id).toBe(layer.id)
    expect(layer.clone({ color: 1 }).id).toBe(layer.id)
    const freshLayer = layer.clone(undefined, { resetId: true })
    expect(freshLayer.id).toMatch(UUID_V4)
    expect(freshLayer.id).not.toBe(layer.id)
    expect(freshLayer.toObject()).toEqual({
      ...layer.toObject(),
      id: freshLayer.id,
    })
    expect(layer.id).toBe(testUuid('layer-clone'))
    expect(() => layer.clone(undefined, { resetId: 1 as never })).toThrow(
      /resetId must be a boolean/,
    )
  })
})

describe('custom JSON properties', () => {
  it('stores user fields under a namespace separate from built-in fields', () => {
    const id = testUuid('property-owner')
    const line = new CadLine({
      id,
      start: [0, 0],
      end: [5, 0],
      layer: 'WALLS',
      properties: {
        name: '承重墙',
        id: 'not-the-entity-id',
        type: 'not-the-entity-type',
        layer: 'not-the-layer',
        style: { stroke: '#ff0000' },
        visible: false,
        tags: ['a', 'b'],
        metadata: { nullValue: null, enabled: true, count: 0 },
      },
    })
    expect(line.id).toBe(id)
    expect(line.type).toBe('line')
    expect(line.layer).toBe('WALLS')
    expect(line.visible).toBe(true)
    expect(line.style).toBeUndefined()
    expect(line.properties).toEqual({
      name: '承重墙',
      id: 'not-the-entity-id',
      type: 'not-the-entity-type',
      layer: 'not-the-layer',
      style: { stroke: '#ff0000' },
      visible: false,
      tags: ['a', 'b'],
      metadata: { nullValue: null, enabled: true, count: 0 },
    })
    expect(line.toObject()).toMatchObject({
      id,
      type: 'line',
      layer: 'WALLS',
      properties: line.properties,
    })
    expect(line.toObject().visible).toBe(true)
  })

  it('does not allow arbitrary top-level data to impersonate properties', () => {
    expect(() =>
      createCadEntity({
        ...lineData(testUuid('unknown-field')),
        name: 'wall',
      } as never),
    ).toThrow(CadEntityError)
    expect(() =>
      createCadEntity({
        ...lineData(testUuid('bad-props')),
        properties: 'wall',
      } as never),
    ).toThrow(CadEntityError)
    const withProperties = createCadEntity({
      ...lineData(testUuid('ok-props')),
      properties: { name: 'wall' },
    })
    expect('properties' in withProperties.toObject()).toBe(true)
    expect(createCadEntity(lineData(testUuid('no-props'))).properties).toEqual(
      {},
    )
  })

  it('deep-clones properties on construction, cloning, toObject, and factory calls', () => {
    const input = {
      ...lineData(testUuid('detached')),
      properties: { nested: { list: [1, { label: 'x' }] } },
    }
    const line = createCadEntity(input)
    ;(input.properties.nested.list[1] as { label: string }).label =
      'changed input'
    expect(line.properties).toEqual({ nested: { list: [1, { label: 'x' }] } })

    const clone = line.clone()
    ;(clone.properties.nested as { list: unknown[] }).list.push('extra')
    expect(line.properties).toEqual({ nested: { list: [1, { label: 'x' }] } })

    const copy = line.toObject()
    ;(copy.properties!.nested as { list: unknown[] }).list.push('copy')
    expect(line.properties).toEqual({ nested: { list: [1, { label: 'x' }] } })
    expect(copy.properties).not.toBe(line.properties)

    const entities = createCadEntities([line])
    ;(entities[0]!.properties.nested as { list: unknown[] }).list[0] = 99
    expect(line.properties.nested).toEqual({ list: [1, { label: 'x' }] })
  })

  it('accepts nested JSON values and normalizes negative zero', () => {
    const line = new CadLine({
      id: testUuid('json-values'),
      start: [0, 0],
      end: [1, 1],
      properties: {
        empty: '',
        zero: -0,
        integer: 9007199254740991,
        decimal: -1.25,
        falseValue: false,
        nothing: null,
        array: [null, '文本', 2, true, { deep: [] }],
      },
    })
    expect(Object.is(line.properties.zero, 0)).toBe(true)
    expect(line.toObject().properties).toEqual(line.properties)
  })

  it('rejects values that cannot round-trip as plain JSON', () => {
    const cyclic: Record<string, unknown> = {}
    cyclic.self = cyclic
    const sparse: unknown[] = []
    sparse[2] = 'hole'
    const symbolKey = { [Symbol('hidden')]: 1 }
    const getter = {}
    Object.defineProperty(getter, 'value', {
      enumerable: true,
      get() {
        return 1
      },
    })
    const nonEnumerable = {}
    Object.defineProperty(nonEnumerable, 'value', {
      enumerable: false,
      value: 1,
    })

    const invalidValues: unknown[] = [
      undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      1n,
      () => 1,
      new Date(),
      new Map(),
      /regex/,
      sparse,
      cyclic,
      symbolKey,
      getter,
      nonEnumerable,
    ]
    for (const invalid of invalidValues) {
      expect(
        () =>
          new CadLine({
            id: testUuid('invalid-properties'),
            start: [0, 0],
            end: [1, 1],
            properties: { invalid } as never,
          }),
      ).toThrow(/Invalid entity properties/)
    }
    for (const invalid of [null, [], 'text', 4]) {
      expect(
        () =>
          new CadLine({
            id: testUuid('invalid-properties-root'),
            start: [0, 0],
            end: [1, 1],
            properties: invalid as never,
          }),
      ).toThrow(/Invalid entity properties/)
    }
  })

  it('allows a shared acyclic sub-object without treating it as a cycle', () => {
    const shared = { enabled: true }
    const line = new CadLine({
      id: testUuid('shared-property'),
      start: [0, 0],
      end: [1, 1],
      properties: { first: shared, second: shared },
    })
    expect(line.properties.first).toEqual({ enabled: true })
    expect(line.properties.first).not.toBe(line.properties.second)
  })
})
