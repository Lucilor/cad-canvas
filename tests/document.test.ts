import { describe, expect, it } from 'bun:test'
import { testUuid } from './helpers'

import {
  createBlockDefinition,
  createBlockInstanceEntities,
} from '../src/cad/blocks'
import { CadLayer } from '../src/cad/CadLayer'
import {
  CAD_DOCUMENT_FORMAT,
  CAD_DOCUMENT_VERSION,
  normalizeCadDocument,
  parseCadDocument,
  serializeCadDocument,
} from '../src/cad/document'
import { CadDocumentError, type CadDocumentErrorCode } from '../src/cad/errors'
import { CadCircle, CadLine, CadPolyline } from '../src/cad/entities'
import type {
  CadAlignedDimensionData,
  CadDimensionStyleData,
  CadDocument,
} from '../src/cad/types'

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function makeDocument(): CadDocument {
  const depthSource = new CadCircle({
    id: testUuid('definition-source'),
    center: [1, 0],
    radius: 0.5,
    properties: { role: 'definition-source' },
  })
  const block = createBlockDefinition(
    'BOLT',
    [depthSource],
    [depthSource.id],
    [1, 0],
  )
  const instanceId = 'insert-1'
  const [member] = createBlockInstanceEntities(block, instanceId, [20, 30], {
    layer: 'WALLS',
    color: '#123456',
  })
  if (member === undefined) throw new Error('Expected one block member')

  const first = new CadLine({
    id: testUuid('first'),
    start: [0, 0],
    end: [100, 0],
    layer: 'WALLS',
    color: '#336699',
    groupId: 'pair-1',
    properties: {
      name: '外墙',
      tags: ['承重', 'A1'],
      metadata: { active: true, revision: 3, note: null, zero: 0 },
      id: 'custom-id',
      layer: 'custom-layer',
    },
  })
  const second = new CadPolyline({
    id: testUuid('second'),
    points: [
      [0, 0],
      [20, 0],
      [20, 10],
    ],
    closed: true,
    layer: 'WALLS',
    groupId: 'pair-1',
    color: 1,
    style: {
      stroke: '#abcdef',
      fill: '#102030',
      strokeWidth: 2.5,
      lineCap: 'round',
    },
    hoverStyle: { stroke: '#ff0000', opacity: 0.75 },
    interaction: false,
  })
  return normalizeCadDocument({
    format: CAD_DOCUMENT_FORMAT,
    version: CAD_DOCUMENT_VERSION,
    canvasId: testUuid('canvas'),
    properties: {
      title: 'CAD 文档',
      settings: {
        grid: true,
        unit: 'mm',
        count: 2,
        camera: null,
        revisions: [1, 2],
      },
    },
    layers: [
      new CadLayer({ name: '0' }).toObject(),
      new CadLayer({
        id: testUuid('wall-layer'),
        name: 'WALLS',
        color: '#336699',
        locked: true,
      }).toObject(),
    ],
    blocks: [block],
    blockInstances: [
      {
        id: instanceId,
        blockName: 'BOLT',
        entityIds: [member.id],
        layer: 'WALLS',
        color: '#123456',
      },
    ],
    entities: [first.toObject(), second.toObject(), member.toObject()],
  })
}

function clone<T>(value: T): T {
  return structuredClone(value)
}

function expectInvalid(document: unknown, pattern?: RegExp): void {
  expect(() => normalizeCadDocument(document)).toThrow(
    pattern ?? /Invalid CAD document/,
  )
}

describe('CAD document normalization and serialization', () => {
  it('round-trips DIMSTYLE attributes without rewriting entity overrides', () => {
    const source = makeDocument()
    const dimension = {
      id: 'detail-dimension',
      type: 'dimension',
      dimensionType: 'aligned',
      start: [0, 0],
      end: [40, 0],
      dimensionLinePoint: [0, 10],
      dimensionStyleId: 'detail',
      textRotation: 15,
      dimOverride: {
        dimblk: 'OPEN' as const,
        dimtxt: 9,
        dimscale: 2,
      },
    }
    const raw = {
      ...source,
      activeDimensionStyleId: 'detail',
      entities: [...source.entities, dimension],
      dimensionStyles: [
        { id: 'standard', name: 'Standard', dimblk: '' },
        {
          id: 'detail',
          name: 'Detail',
          dimblk: 'OBLIQUE',
          dimasz: 3,
          dimtxt: 4,
          dimexo: 1,
          dimexe: 2,
          dimgap: -3,
          dimscale: 1.5,
        },
      ] satisfies CadDimensionStyleData[],
    }
    const parsed = parseCadDocument(JSON.stringify(raw))
    expect(parsed.dimensionStyles).toEqual(raw.dimensionStyles)
    expect(parsed.activeDimensionStyleId).toBe('detail')
    expect(parsed.entities.at(-1)).toMatchObject(dimension)
    const parsedDimension = parsed.entities.at(-1)
    expect(
      parsedDimension?.type === 'dimension' && parsedDimension.dimOverride,
    ).toEqual(dimension.dimOverride)
    expect(parseCadDocument(serializeCadDocument(parsed))).toEqual(parsed)
  })

  it('rejects effective dimension length overflow with the new override path', () => {
    const source = makeDocument()
    const dimension = {
      id: 'detail-dimension',
      type: 'dimension',
      dimensionType: 'aligned',
      start: [0, 0],
      end: [40, 0],
      dimensionLinePoint: [0, 10],
      dimOverride: { dimtxt: Number.MAX_VALUE, dimscale: 2 },
    }
    expect(() =>
      normalizeCadDocument({ ...source, entities: [dimension] }),
    ).toThrow('entities[0].dimOverride.dimscale')
  })

  it('ignores legacy renderer widths on entities and block members', () => {
    const source = makeDocument()
    Object.assign(source.entities[0]!, {
      lineWeight: 0.35,
      hoverStyle: { strokeWidth: 3 },
      selectedStyle: { strokeWidth: 'invalid', opacity: 0.5 },
      properties: { strokeWidth: 'user metadata' },
    })
    Object.assign(source.blocks[0]!.entities[0]!, {
      style: { strokeWidth: 5 },
      lineWeight: 'ByBlock',
    })
    const parsed = parseCadDocument(JSON.stringify(source))
    expect(parsed.entities[0]?.lineWeight).toBe(0.35)
    expect(parsed.entities[0]?.hoverStyle).toBeUndefined()
    expect(parsed.entities[0]?.selectedStyle).toEqual({ opacity: 0.5 })
    expect(parsed.entities[0]?.properties).toEqual({
      strokeWidth: 'user metadata',
    })
    expect(parsed.blocks[0]?.entities[0]?.style).toBeUndefined()
    expect(parsed.blocks[0]?.entities[0]?.lineWeight).toBe('ByBlock')
    expect(parseCadDocument(serializeCadDocument(source))).toEqual(parsed)
  })

  it('ignores removed settings when importing dimensions, named styles, and overrides', () => {
    const source = makeDocument()
    const dimension: CadAlignedDimensionData = {
      id: 'detail-dimension',
      type: 'dimension',
      dimensionType: 'aligned',
      start: [0, 0],
      end: [40, 0],
      dimensionLinePoint: [0, 10],
      dimensionStyleId: 'detail',
    }
    const detail = { id: 'detail', name: 'Detail', dimtxt: 5 }
    const removed = {
      dimensionLineStyle: { stroke: 'red' },
      extensionLineStyle: { strokeWidth: 3 },
      arrowStyle: { fill: 'blue' },
      textStyle: { height: 10 },
      arrow: { type: 'tick' },
      dimensionStyleScale: 2,
    }
    const dimensionWithExtras = {
      ...dimension,
      ...removed,
      dimOverride: { ...removed, dimasz: 3 },
    }
    const raw = {
      ...source,
      entities: [...source.entities, dimensionWithExtras],
      blocks: [
        ...source.blocks,
        { name: 'DETAIL', basePoint: [0, 0], entities: [dimensionWithExtras] },
      ],
      dimensionStyles: [{ ...detail, ...removed }],
    }
    const parsed = parseCadDocument(JSON.stringify(raw))
    const expected = { ...dimension, dimOverride: { dimasz: 3 } }
    expect(parsed.dimensionStyles?.find(({ id }) => id === 'detail')).toEqual(
      detail,
    )
    expect(parsed.entities.at(-1)).toEqual(expected)
    expect(parsed.blocks.at(-1)?.entities).toEqual([
      { ...expected, visible: true },
    ])
    expect(parseCadDocument(serializeCadDocument(parsed))).toEqual(parsed)
  })

  it('round-trips a complete document without losing built-in or custom data', () => {
    const source = makeDocument()
    const normalized = normalizeCadDocument(source)
    const text = serializeCadDocument(source)
    expect(text).toContain('\n  "format": "cad-canvas"')
    expect(parseCadDocument(text)).toEqual(normalized)
    expect(normalizeCadDocument(normalized)).toEqual(normalized)

    expect(normalized).toMatchObject({
      format: 'cad-canvas',
      version: 1,
      canvasId: testUuid('canvas'),
      properties: {
        title: 'CAD 文档',
        settings: { revisions: [1, 2], camera: null },
      },
      blockInstances: [
        {
          id: 'insert-1',
          blockName: 'BOLT',
          entityIds: [source.entities[2]!.id],
          layer: 'WALLS',
        },
      ],
    })
    const line = normalized.entities.find(
      (entity) => entity.id === testUuid('first'),
    )
    expect(line).toMatchObject({
      type: 'line',
      layer: 'WALLS',
      groupId: 'pair-1',
      properties: {
        name: '外墙',
        id: 'custom-id',
        layer: 'custom-layer',
        metadata: { active: true, revision: 3, note: null, zero: 0 },
      },
    })
    const polyline = normalized.entities.find(
      (entity) => entity.id === testUuid('second'),
    )
    expect(polyline).toMatchObject({
      closed: true,
      style: { fill: '#102030', lineCap: 'round' },
      hoverStyle: { opacity: 0.75 },
      interaction: false,
    })
    const member = normalized.entities.find(
      (entity) => entity.id === source.entities[2]!.id,
    )
    expect(member).toMatchObject({
      type: 'circle',
      blockName: 'BOLT',
      blockInstanceId: 'insert-1',
      layer: 'WALLS',
      properties: { role: 'definition-source' },
    })
    expect('groupId' in member!).toBe(false)
    expect(normalized.blocks[0]!.entities[0]!.properties).toEqual({
      role: 'definition-source',
    })
    expect(normalized.blocks[0]!.entities[0]!.id).not.toBe(
      testUuid('definition-source'),
    )
  })

  it('exports every built-in CAD color as lowercase hex or an ACI index', () => {
    const source = clone(makeDocument())
    source.layers[1]!.color = { r: 255, g: 128, b: 0 }
    source.entities[0]!.color = '#AbC'
    source.entities[1]!.color = 'ByLayer'
    source.blocks[0]!.entities[0]!.color = '#FEDCBA'
    // Older documents may contain RGB objects; normalization still accepts
    // them even though the exported CadDocument type is already canonical.
    source.blockInstances[0]!.color = { r: 0, g: 0, b: 0 } as never

    const normalized = normalizeCadDocument(source)
    expect(normalized.layers[0]!.color).toBe(7)
    expect(normalized.layers[1]!.color).toBe('#ff8000')
    expect(normalized.entities[0]!.color).toBe('#aabbcc')
    expect(normalized.entities[1]!.color).toBe(256)
    expect(normalized.entities[2]!.color).toBeUndefined()
    expect(normalized.blocks[0]!.entities[0]!.color).toBe('#fedcba')
    expect(normalized.blockInstances[0]!.color).toBe('#000000')

    const text = serializeCadDocument(source)
    const parsed = parseCadDocument(text)
    expect(parsed).toEqual(normalized)
    expect(text).not.toMatch(/"color": \{/)
    const colors = [...text.matchAll(/"color": ([^,\n]+)/g)].map(
      (match) => JSON.parse(match[1]!) as unknown,
    )
    expect(colors).toHaveLength(6)
    for (const color of colors) {
      expect(
        typeof color === 'number'
          ? Number.isInteger(color) && color >= 0 && color <= 256
          : typeof color === 'string' && /^#[0-9a-f]{6}$/.test(color),
      ).toBe(true)
    }
    expect(normalizeCadDocument(parsed)).toEqual(normalized)
  })

  it('deep-detaches normalized documents from input, returned state, and serialized output', () => {
    const source = makeDocument()
    const normalized = normalizeCadDocument(source)
    const snapshot = clone(normalized)
    const snapshotText = serializeCadDocument(snapshot)

    ;(source.properties.settings as { revisions: number[] }).revisions.push(99)
    ;(source.blocks[0]!.basePoint as [number, number])[0] = 777
    source.layers[0]!.locked = true
    expect(normalized.properties).toEqual(snapshot.properties)
    expect(normalized.blocks).toEqual(snapshot.blocks)
    expect(normalized.layers[0]!.locked).toBe(false)

    ;(normalized.properties.settings as { revisions: number[] }).revisions.push(
      100,
    )
    ;(normalized.entities[0]!.properties!.tags as string[]).push('changed')
    ;(
      normalized.entities[1] as unknown as { points: number[][] }
    ).points[0]![0] = 999
    normalized.layers[0]!.locked = true
    const parsed = parseCadDocument(snapshotText)
    expect(parsed).toEqual(snapshot)
  })

  it('round-trips detached layer properties and omits empty layer properties', () => {
    const source = makeDocument()
    source.layers[1]!.properties = {
      name: '承重墙',
      tags: ['wall'],
      metadata: { level: 2, enabled: true, note: null },
    }

    const normalized = normalizeCadDocument(source)
    const expected = {
      name: '承重墙',
      tags: ['wall'],
      metadata: { level: 2, enabled: true, note: null },
    }
    expect(normalized.layers[1]!.properties).toEqual(expected)
    expect('properties' in normalized.layers[0]!).toBe(false)

    const parsed = parseCadDocument(serializeCadDocument(source))
    expect(parsed.layers[1]!.properties).toEqual(expected)
    expect('properties' in parsed.layers[0]!).toBe(false)

    source.layers[1]!.properties!.tags = ['changed input']
    ;(normalized.layers[1]!.properties!.tags as string[]).push('changed output')
    expect(parsed.layers[1]!.properties).toEqual(expected)
    expect(normalizeCadDocument(parsed)).toEqual(parsed)
  })

  it('round-trips renamed layer references in entities and block instances', () => {
    const source = makeDocument()
    source.layers[1]!.name = 'STRUCTURE'
    for (const entity of source.entities) {
      if (entity.layer === 'WALLS') entity.layer = 'STRUCTURE'
    }
    for (const instance of source.blockInstances) {
      if (instance.layer === 'WALLS') instance.layer = 'STRUCTURE'
    }

    const normalized = normalizeCadDocument(source)
    expect(normalized.layers[1]!.name).toBe('STRUCTURE')
    expect(normalized.entities.map((entity) => entity.layer)).toEqual([
      'STRUCTURE',
      'STRUCTURE',
      'STRUCTURE',
    ])
    expect(normalized.blockInstances[0]!.layer).toBe('STRUCTURE')
    const parsed = parseCadDocument(serializeCadDocument(normalized))
    expect(parsed).toEqual(normalized)
  })

  it('generates UUIDs once for missing optional identities and keeps them stable', () => {
    const input = {
      format: 'cad-canvas',
      version: 1,
      properties: {},
      layers: [{ name: '0' }],
      blocks: [],
      blockInstances: [],
      entities: [{ type: 'line', start: [0, 0], end: [1, 1] }],
    }
    const first = normalizeCadDocument(input)
    const second = normalizeCadDocument(input)
    expect(first.canvasId).toMatch(UUID_V4)
    expect(second.canvasId).toMatch(UUID_V4)
    expect(first.canvasId).not.toBe(second.canvasId)
    expect(first.layers[0]!.id).toMatch(UUID_V4)
    expect(first.layers[0]!.id).not.toBe(second.layers[0]!.id)
    expect(first.entities[0]!.id).toMatch(UUID_V4)
    expect(first.entities[0]!.id).not.toBe(second.entities[0]!.id)
    expect(normalizeCadDocument(first)).toEqual(first)
    expect(serializeCadDocument(first)).toBe(serializeCadDocument(first))
  })

  it('accepts and preserves explicit non-UUID canvas, layer, and entity ids', () => {
    const base = makeDocument()
    const canvasId = 'sheet:01/主视图'
    const layerIds = ['layer:zero', 'layer/walls']
    const firstEntityId = 'entity-walls-001'
    const input = {
      ...base,
      canvasId,
      layers: base.layers.map((layer, index) => ({
        ...layer,
        id: layerIds[index]!,
      })),
      entities: base.entities.map((entity, index) =>
        index === 0 ? { ...entity, id: firstEntityId } : entity,
      ),
    }
    const normalized = normalizeCadDocument(input)
    expect(normalized.canvasId).toBe(canvasId)
    expect(normalized.layers.map((layer) => layer.id)).toEqual(layerIds)
    expect(normalized.entities[0]!.id).toBe(firstEntityId)
    expect(normalized.blockInstances[0]!.id).toBe('insert-1')
    expect(parseCadDocument(serializeCadDocument(normalized))).toEqual(
      normalized,
    )
  })

  it('accepts pretty or compact text and a single UTF-8 BOM', () => {
    const fixture = makeDocument()
    const compact = JSON.stringify(fixture)
    expect(parseCadDocument(compact)).toEqual(normalizeCadDocument(fixture))
    expect(parseCadDocument(`\ufeff${compact}`)).toEqual(
      normalizeCadDocument(fixture),
    )
    expect(() => parseCadDocument(`\ufeff\ufeff${compact}`)).toThrow(
      /Invalid CAD document JSON/,
    )
    expect(parseCadDocument('\r\n\t  ' + compact + '\n')).toEqual(
      normalizeCadDocument(fixture),
    )
    expect(serializeCadDocument(fixture).endsWith('\n')).toBe(true)
  })

  it('fills omitted optional document fields with safe defaults once', () => {
    const first = normalizeCadDocument({ format: 'cad-canvas', version: 1 })
    expect(first).toMatchObject({
      format: 'cad-canvas',
      version: 1,
      properties: {},
      blocks: [],
      blockInstances: [],
      entities: [],
    })
    expect(first.canvasId).toMatch(UUID_V4)
    expect(first.layers).toHaveLength(1)
    expect(first.layers[0]).toMatchObject({ name: '0' })
    expect(first.layers[0]!.id).toMatch(UUID_V4)
    expect(normalizeCadDocument(first)).toEqual(first)
  })

  it('preserves an own __proto__ property as inert custom JSON data', () => {
    const fixture = makeDocument()
    const text = JSON.stringify(fixture).replace(
      '"properties":{"title"',
      '"properties":{"__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"title"',
    )
    const parsed = parseCadDocument(text)
    expect(Object.getPrototypeOf(parsed.properties)).toBe(Object.prototype)
    expect(Object.hasOwn(parsed.properties, '__proto__')).toBe(true)
    expect(
      Object.getOwnPropertyDescriptor(parsed.properties, '__proto__')?.value,
    ).toEqual({ polluted: 'yes' })
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    expect(serializeCadDocument(parsed)).toContain('"__proto__": {')
    expect(parseCadDocument(serializeCadDocument(parsed))).toEqual(parsed)
  })
})

describe('CAD document validation', () => {
  for (const input of [null, undefined, 42, 'text', [], true]) {
    it(`rejects non-object input ${JSON.stringify(input)}`, () => {
      expectInvalid(input, /expected an object/)
    })
  }

  it('rejects unsupported format or version, unknown fields, and malformed structure', () => {
    const base = makeDocument()
    const variants: Array<[unknown, RegExp]> = [
      [{ ...base, format: 'other' }, /format must be "cad-canvas"/],
      [{ ...base, format: undefined }, /format must be/],
      [{ ...base, version: 2 }, /version 2 is not supported/],
      [{ ...base, version: '1' }, /version 1 is not supported/],
      [{ ...base, version: undefined }, /not supported/],
      [{ ...base, extra: true }, /unknown field extra/],
      [{ ...base, properties: [] }, /plain JSON object/],
      [{ ...base, properties: { n: Number.NaN } }, /numbers must be finite/],
      [{ ...base, properties: { bad: undefined } }, /expected a JSON value/],
      [{ ...base, canvasId: '' }, /non-empty string/],
      [{ ...base, canvasId: '   ' }, /non-empty string/],
      [{ ...base, canvasId: 42 }, /non-empty string/],
      [{ ...base, blocks: {} }, /blocks must be an array/],
      [{ ...base, blockInstances: {} }, /blockInstances must be an array/],
    ]
    for (const [variant, pattern] of variants) expectInvalid(variant, pattern)
  })

  it('validates layer identity, uniqueness, default layer, and fields', () => {
    const base = makeDocument()
    const withLayerProperties = (properties: unknown) => ({
      ...base,
      layers: base.layers.map((layer, index) =>
        index === 0 ? { ...layer, properties } : layer,
      ),
    })
    const bad: Array<[unknown, RegExp]> = [
      [{ ...base, layers: { length: 2 } }, /layers must be an array/],
      [{ ...base, layers: [base.layers[1]] }, /default layer "0"/],
      [{ ...base, layers: [{ ...base.layers[0], name: '  ' }] }, /Layer name/],
      [
        {
          ...base,
          layers: [
            base.layers[0],
            { ...base.layers[1], id: base.layers[0]!.id, name: 'OTHER' },
          ],
        },
        /duplicate layer id/,
      ],
      [
        { ...base, layers: [base.layers[0], { ...base.layers[1], name: '0' }] },
        /duplicate layer name/,
      ],
      [
        { ...base, layers: [{ ...base.layers[0], id: '' }] },
        /non-empty string/,
      ],
      [
        { ...base, layers: [{ ...base.layers[0], id: '   ' }] },
        /non-empty string/,
      ],
      [
        { ...base, layers: [{ ...base.layers[0], id: 42 }] },
        /non-empty string/,
      ],
      [
        { ...base, layers: [{ ...base.layers[0], custom: true }] },
        /unknown field custom/,
      ],
      [
        { ...base, layers: [{ ...base.layers[0], color: 'not-a-color' }] },
        /color/,
      ],
      [
        {
          ...base,
          layers: [base.layers[0], { ...base.layers[1], visible: 'yes' }],
        },
        /visible must be a boolean/,
      ],
      [withLayerProperties(null), /plain JSON object/],
      [withLayerProperties([]), /plain JSON object/],
      [
        withLayerProperties({ invalid: Number.POSITIVE_INFINITY }),
        /numbers must be finite/,
      ],
      [withLayerProperties({ invalid: undefined }), /expected a JSON value/],
    ]
    for (const [variant, pattern] of bad) expectInvalid(variant, pattern)
  })

  it('rejects invalid entity identities, custom data, fields, and layer references', () => {
    const base = makeDocument()
    const line = base.entities[0]!
    const bad: Array<[unknown, RegExp]> = [
      [{ ...base, entities: 'none' }, /entities must be an array/],
      [
        { ...base, entities: [{ ...line, id: '   ' }] },
        /id must be a non-empty string/,
      ],
      [{ ...base, entities: [line, { ...line }] }, /duplicate entity id/],
      [
        { ...base, entities: [{ ...line, owner: 'nobody' }] },
        /unknown field owner/,
      ],
      [
        { ...base, entities: [{ ...line, properties: { n: Infinity } }] },
        /numbers must be finite/,
      ],
      [
        { ...base, entities: [{ ...line, properties: null }] },
        /plain JSON object/,
      ],
      [
        { ...base, entities: [{ ...line, layer: 'UNKNOWN' }] },
        /unknown layer "UNKNOWN"/,
      ],
      [
        { ...base, entities: [{ ...line, groupId: 'alone' }] },
        /at least two entities/,
      ],
      [{ ...base, entities: [line] }, /group "pair-1"|at least two entities/],
      [
        { ...base, entities: [{ ...line, start: [0, Infinity] }] },
        /finite number/,
      ],
      [
        { ...base, entities: [{ ...line, id: undefined }] },
        /at least two entities/,
      ],
    ]
    for (const [variant, pattern] of bad) expectInvalid(variant, pattern)
  })

  it('preserves explicit legacy entity ids and generates missing ones without touching blocks', () => {
    const base = makeDocument()
    const legacy = normalizeCadDocument({
      ...base,
      entities: base.entities.map((entity, index) =>
        index === 0 ? { ...entity, id: 'legacy:line-1' } : entity,
      ),
    })
    expect(legacy.entities[0]!.id).toBe('legacy:line-1')
    expect(legacy.entities[2]).toEqual(base.entities[2])
    expect(legacy.blocks).toEqual(base.blocks)

    const missing = normalizeCadDocument({
      ...base,
      entities: base.entities.map((entity, index) =>
        index === 0 ? { ...entity, id: undefined } : entity,
      ),
    })
    expect(missing.entities[0]!.id).toMatch(UUID_V4)
    expect(missing.entities[0]!.id).not.toBe(base.entities[0]!.id)
    expect(normalizeCadDocument(missing)).toEqual(missing)
  })

  it('validates block definitions, local entities, instances, and membership consistency', () => {
    const base = makeDocument()
    const member = base.entities[2]!
    const instance = base.blockInstances[0]!
    const replace = (change: Record<string, unknown>) => ({
      ...base,
      ...change,
    })
    const bad: Array<[unknown, RegExp]> = [
      [
        replace({ blocks: [{ ...base.blocks[0]!, custom: 1 }] }),
        /blocks\[0\] contains unknown field custom/,
      ],
      [
        replace({ blocks: [{ ...base.blocks[0]!, name: '' }] }),
        /Block definition name/,
      ],
      [
        replace({ blocks: [base.blocks[0]!, { ...base.blocks[0]! }] }),
        /duplicate block name/,
      ],
      [
        replace({ blocks: [{ ...base.blocks[0]!, basePoint: [0, NaN] }] }),
        /finite \[x, y\]/,
      ],
      [
        replace({ blocks: [{ ...base.blocks[0]!, entities: [] }] }),
        /entities must be a non-empty array|non-empty array/,
      ],
      [
        replace({
          blocks: [
            {
              ...base.blocks[0]!,
              entities: [{ ...base.blocks[0]!.entities[0]!, custom: true }],
            },
          ],
        }),
        /unknown field custom|blocks\[0\]/,
      ],
      [replace({ blocks: [] }), /unknown block definition/],
      [
        replace({ blockInstances: [{ ...instance, id: '' }] }),
        /blockInstances\[0\]\.id/,
      ],
      [
        replace({ blockInstances: [{ ...instance, id: 'other' }] }),
        /unknown block instance|does not belong/,
      ],
      [
        replace({ blockInstances: [instance, { ...instance }] }),
        /duplicate block instance id/,
      ],
      [
        replace({ blockInstances: [{ ...instance, entityIds: [] }] }),
        /non-empty array/,
      ],
      [
        replace({ blockInstances: [{ ...instance, entityIds: ['missing'] }] }),
        /missing|unknown entity/,
      ],
      [
        replace({
          blockInstances: [{ ...instance, entityIds: [member.id, member.id] }],
        }),
        /duplicate/,
      ],
      [
        replace({ blockInstances: [{ ...instance, layer: 'UNKNOWN' }] }),
        /unknown layer/,
      ],
      [
        replace({ blockInstances: [{ ...instance, color: 'bogus' }] }),
        /color|Color/,
      ],
      [
        replace({ blockInstances: [{ ...instance, extra: true }] }),
        /contains unknown field extra/,
      ],
      [replace({ blockInstances: [] }), /unknown block instance/],
      [
        replace({
          entities: base.entities.map((entity) =>
            entity === member ? { ...entity, blockName: 'OTHER' } : entity,
          ),
        }),
        /mismatched blockName/,
      ],
      [
        replace({
          entities: base.entities.map((entity) =>
            entity === member ? { ...entity, groupId: 'pair-1' } : entity,
          ),
        }),
        /both a group and a block/,
      ],
      [
        replace({
          entities: base.entities.map((entity) =>
            entity === member
              ? { ...entity, blockInstanceId: 'missing' }
              : entity,
          ),
        }),
        /unknown block instance "missing"/,
      ],
    ]
    for (const [variant, pattern] of bad) expectInvalid(variant, pattern)
  })

  it('strictly distinguishes parsing failures from document schema failures', () => {
    const capture = (fn: () => unknown): CadDocumentError => {
      try {
        fn()
      } catch (error) {
        expect(error).toBeInstanceOf(CadDocumentError)
        return error as CadDocumentError
      }
      throw new Error('Expected a CadDocumentError')
    }
    const check = (
      fn: () => unknown,
      code: CadDocumentErrorCode,
      path: string,
    ): CadDocumentError => {
      const error = capture(fn)
      expect(error.code).toBe(code)
      expect(error.path).toBe(path)
      return error
    }

    expect(
      check(() => parseCadDocument(null as never), 'INVALID_JSON', '$'),
    ).toHaveProperty('message', expect.stringContaining('must be a string'))
    expect(
      check(() => parseCadDocument(''), 'INVALID_JSON', '$').message,
    ).toContain('input is empty')
    expect(
      check(() => parseCadDocument(' \n\t'), 'INVALID_JSON', '$').message,
    ).toContain('input is empty')
    const malformed = check(
      () => parseCadDocument('{broken'),
      'INVALID_JSON',
      '$',
    )
    expect(malformed.message).toContain('Invalid CAD document JSON')
    expect(malformed.cause).toBeInstanceOf(SyntaxError)
    expect(
      check(() => parseCadDocument('[]'), 'INVALID_DOCUMENT', '$').message,
    ).toContain('expected an object')
    expect(
      check(() => parseCadDocument('null'), 'INVALID_DOCUMENT', '$').message,
    ).toContain('expected an object')
    expect(
      check(
        () => parseCadDocument('{"format":"other","version":1}'),
        'UNSUPPORTED_FORMAT',
        'format',
      ).message,
    ).toContain('format must be "cad-canvas"')
    expect(
      check(
        () => parseCadDocument('{"format":"cad-canvas","version":999}'),
        'UNSUPPORTED_VERSION',
        'version',
      ).message,
    ).toContain('version 999 is not supported')
    const nested = check(
      () => normalizeCadDocument({ ...makeDocument(), layers: 'none' }),
      'INVALID_DOCUMENT',
      'layers',
    )
    expect(nested.message).toContain('layers must be an array')
    const entity = check(
      () =>
        normalizeCadDocument({
          ...makeDocument(),
          entities: [{ type: 'circle', center: [0, 0], radius: 0 }],
        }),
      'INVALID_DOCUMENT',
      'entities[0]',
    )
    expect(entity.cause).toHaveProperty('name', 'CadEntityError')
  })
})
