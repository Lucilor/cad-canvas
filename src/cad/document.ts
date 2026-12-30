import { normalizeBlockDefinition, resetCadBlockDefinitionIds } from './blocks'
import { CadLayer } from './CadLayer'
import { CAD_DEFAULT_ACI_COLOR, serializeCadColor } from './color'
import {
  CAD_STANDARD_DIMENSION_STYLE_ID,
  normalizeCadDimensionStyles,
  resolveCadDimensionStyle,
} from './dimensionStyles'
import { CadDocumentError } from './errors'
import { createCadUuid, readCadId } from './ids'
import { cloneCadProperties } from './json'
import type {
  CadDocument,
  CadDocumentBlockInstance,
  CadDocumentProperties,
  CadDimensionStyleData,
  CadEntityData,
} from './types'
import { validateEntity } from './validators'
import { parseCadLineType, parseCadLineWeight } from './lineStyle'

export const CAD_DOCUMENT_FORMAT = 'cad-canvas' as const
export const CAD_DOCUMENT_VERSION = 1 as const

function fail(message: string, path = '$', cause?: unknown): never {
  throw new CadDocumentError(
    `Invalid CAD document at ${path}: ${message}`,
    path,
    'INVALID_DOCUMENT',
    cause,
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const entityStyleKeys = [
  'style',
  'hoverStyle',
  'selectedStyle',
  'draggingStyle',
] as const

/** Drawing files ignore renderer widths, even when the value is invalid. */
function withoutEntityPixelLineWidths(value: unknown): unknown {
  if (!isRecord(value)) return value
  const fields = Object.getOwnPropertyDescriptors(value)
  for (const key of entityStyleKeys) {
    const field = fields[key]
    if (field === undefined || !isRecord(field.value)) continue
    const styleFields = Object.getOwnPropertyDescriptors(field.value)
    if (!Object.hasOwn(styleFields, 'strokeWidth')) continue
    delete styleFields.strokeWidth
    if (Reflect.ownKeys(styleFields).length === 0) delete fields[key]
    else field.value = Object.defineProperties({}, styleFields)
  }
  return Object.defineProperties({}, fields)
}

function toSerializedEntity(entity: CadEntityData): CadEntityData {
  if (entity.color === undefined) return entity
  return { ...entity, color: serializeCadColor(entity.color, 'Entity color') }
}

function assertKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
  path: string,
): void {
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'symbol' || !allowed.includes(key)) {
      fail(`${label} contains unknown field ${String(key)}`, path)
    }
  }
}

function readDocumentProperties(value: unknown): CadDocumentProperties {
  if (value === undefined) return {}
  try {
    return cloneCadProperties(value, 'document properties')
  } catch (error) {
    fail(
      error instanceof Error ? error.message : 'properties is invalid',
      'properties',
      error,
    )
  }
}

function readLayers(value: unknown): CadLayer[] {
  if (value === undefined) return [new CadLayer({ name: '0' })]
  if (!Array.isArray(value)) fail('layers must be an array', 'layers')
  const names = new Set<string>()
  const ids = new Set<string>()
  return value.map((raw, index) => {
    const label = `layers[${index}]`
    if (!isRecord(raw)) fail(`${label} must be an object`, label)
    assertKeys(
      raw,
      [
        'id',
        'name',
        'properties',
        'color',
        'visible',
        'locked',
        'lineType',
        'lineWeight',
      ],
      label,
      label,
    )
    let layer: CadLayer
    try {
      layer = new CadLayer(raw as never)
      if (raw.id === undefined && ids.has(layer.id)) layer._resetIds(ids)
    } catch (error) {
      fail(
        `layers[${index}] is invalid: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
        label,
        error,
      )
    }
    if (names.has(layer.name)) {
      fail(`duplicate layer name "${layer.name}"`, `${label}.name`)
    }
    if (ids.has(layer.id)) {
      fail(`duplicate layer id "${layer.id}"`, `${label}.id`)
    }
    names.add(layer.name)
    ids.add(layer.id)
    return layer
  })
}

function readBlockInstances(
  value: unknown,
  blockNames: ReadonlySet<string>,
  layerNames: ReadonlySet<string>,
): CadDocumentBlockInstance[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) {
    fail('blockInstances must be an array', 'blockInstances')
  }
  const ids = new Set<string>()
  const members = new Set<string>()
  return value.map((raw, index) => {
    const label = `blockInstances[${index}]`
    if (!isRecord(raw)) fail(`${label} must be an object`, label)
    assertKeys(
      raw,
      [
        'id',
        'blockName',
        'entityIds',
        'layer',
        'color',
        'lineType',
        'lineWeight',
      ],
      label,
      label,
    )
    const { id, blockName, entityIds, layer } = raw
    if (typeof id !== 'string' || id.trim() === '') {
      fail(`${label}.id must be a non-empty string`, `${label}.id`)
    }
    if (ids.has(id)) {
      fail(`duplicate block instance id "${id}"`, `${label}.id`)
    }
    ids.add(id)
    if (typeof blockName !== 'string' || !blockNames.has(blockName)) {
      fail(
        `${label}.blockName references an unknown block definition`,
        `${label}.blockName`,
      )
    }
    if (typeof layer !== 'string' || !layerNames.has(layer)) {
      fail(`${label}.layer references an unknown layer`, `${label}.layer`)
    }
    let color
    try {
      color = serializeCadColor(raw.color, `${label}.color`)
    } catch (error) {
      fail(
        error instanceof Error ? error.message : `${label}.color is invalid`,
        `${label}.color`,
        error,
      )
    }
    let lineType
    let lineWeight
    try {
      lineType =
        raw.lineType === undefined
          ? undefined
          : parseCadLineType(raw.lineType, `${label}.lineType`)
      lineWeight =
        raw.lineWeight === undefined
          ? undefined
          : parseCadLineWeight(raw.lineWeight, `${label}.lineWeight`)
    } catch (error) {
      fail(
        error instanceof Error ? error.message : 'line style is invalid',
        label,
        error,
      )
    }
    if (!Array.isArray(entityIds) || entityIds.length === 0) {
      fail(`${label}.entityIds must be a non-empty array`, `${label}.entityIds`)
    }
    const unique = new Set<string>()
    entityIds.forEach((entityId, memberIndex) => {
      const path = `${label}.entityIds[${memberIndex}]`
      if (typeof entityId !== 'string' || entityId.trim() === '') {
        fail(`${label}.entityIds must contain non-empty strings`, path)
      }
      if (unique.has(entityId)) {
        fail(`${label}.entityIds contains duplicate "${entityId}"`, path)
      }
      if (members.has(entityId)) {
        fail(
          `entity "${entityId}" belongs to more than one block instance`,
          path,
        )
      }
      unique.add(entityId)
      members.add(entityId)
    })
    return {
      id,
      blockName,
      entityIds: [...unique],
      layer,
      color,
      ...(lineType === undefined ? {} : { lineType }),
      ...(lineWeight === undefined ? {} : { lineWeight }),
    } as CadDocumentBlockInstance
  })
}

function assertOrganization(
  entities: readonly CadEntityData[],
  blockInstances: readonly CadDocumentBlockInstance[],
): void {
  const entityPaths = new Map(
    entities.map((entity, index) => [entity.id, `entities[${index}]`]),
  )
  const instancePaths = new Map(
    blockInstances.map((instance, index) => [
      instance.id,
      `blockInstances[${index}]`,
    ]),
  )
  const byId = new Map(entities.map((entity) => [entity.id, entity]))
  const groups = new Map<string, string[]>()
  const expectedMembers = new Map<string, ReadonlySet<string>>(
    blockInstances.map((instance) => [
      instance.id,
      new Set(instance.entityIds),
    ]),
  )
  const instances = new Map(
    blockInstances.map((instance) => [instance.id, instance]),
  )

  for (const entity of entities) {
    const path = entityPaths.get(entity.id) ?? 'entities'
    if (entity.groupId !== undefined) {
      if (entity.blockInstanceId !== undefined) {
        fail(
          `entity "${entity.id}" cannot belong to both a group and a block`,
          path,
        )
      }
      const group = groups.get(entity.groupId) ?? []
      group.push(entity.id)
      groups.set(entity.groupId, group)
    }
    if (entity.blockInstanceId !== undefined) {
      const instance = instances.get(entity.blockInstanceId)
      if (instance === undefined) {
        fail(
          `entity "${entity.id}" references unknown block instance "${entity.blockInstanceId}"`,
          path,
        )
      }
      if (entity.blockName !== instance.blockName) {
        fail(`entity "${entity.id}" has a mismatched blockName`, path)
      }
      if (!expectedMembers.get(instance.id)?.has(entity.id)) {
        fail(
          `entity "${entity.id}" is missing from block instance "${instance.id}"`,
          path,
        )
      }
    }
  }
  for (const [groupId, members] of groups) {
    if (members.length < 2) {
      fail(
        `group "${groupId}" must contain at least two entities`,
        entityPaths.get(members[0]) ?? 'entities',
      )
    }
  }
  for (const instance of blockInstances) {
    const instancePath = instancePaths.get(instance.id) ?? 'blockInstances'
    instance.entityIds.forEach((entityId, memberIndex) => {
      const memberPath = `${instancePath}.entityIds[${memberIndex}]`
      const entity = byId.get(entityId)
      if (entity === undefined) {
        fail(
          `block instance "${instance.id}" references unknown entity "${entityId}"`,
          memberPath,
        )
      }
      if (
        entity.blockInstanceId !== instance.id ||
        entity.blockName !== instance.blockName
      ) {
        fail(
          `entity "${entityId}" does not belong to block instance "${instance.id}"`,
          memberPath,
        )
      }
    })
  }
}

/**
 * Validates an untrusted version-1 document and returns a fully detached copy.
 * Missing canvas, layer, and entity ids are generated exactly once here.
 * Caller-supplied ids may be any non-empty string.
 */
export function normalizeCadDocument(input: unknown): CadDocument {
  if (!isRecord(input)) fail('expected an object')
  assertKeys(
    input,
    [
      'format',
      'version',
      'canvasId',
      'properties',
      'layers',
      'blocks',
      'blockInstances',
      'entities',
      'dimensionStyles',
      'activeDimensionStyleId',
    ],
    'document',
    '$',
  )
  if (input.format !== CAD_DOCUMENT_FORMAT) {
    throw new CadDocumentError(
      `Invalid CAD document: format must be "${CAD_DOCUMENT_FORMAT}"`,
      'format',
      'UNSUPPORTED_FORMAT',
    )
  }
  if (input.version !== CAD_DOCUMENT_VERSION) {
    throw new CadDocumentError(
      `Invalid CAD document: version ${String(input.version)} is not supported`,
      'version',
      'UNSUPPORTED_VERSION',
    )
  }
  let canvasId: string
  try {
    canvasId =
      input.canvasId === undefined
        ? createCadUuid()
        : readCadId(input.canvasId, 'canvasId')
  } catch (error) {
    fail(
      error instanceof Error ? error.message : 'canvasId is invalid',
      'canvasId',
      error,
    )
  }
  const properties = readDocumentProperties(input.properties)
  const layers = readLayers(input.layers)
  const layerNames = new Set(layers.map((layer) => layer.name))
  if (!layerNames.has('0')) {
    fail('layers must include the default layer "0"', 'layers')
  }

  let dimensionStyles: Map<string, CadDimensionStyleData>
  try {
    dimensionStyles = normalizeCadDimensionStyles(input.dimensionStyles)
  } catch (error) {
    fail(
      error instanceof Error ? error.message : 'dimension styles are invalid',
      'dimensionStyles',
      error,
    )
  }
  const activeDimensionStyleId =
    input.activeDimensionStyleId === undefined
      ? CAD_STANDARD_DIMENSION_STYLE_ID
      : typeof input.activeDimensionStyleId === 'string'
        ? input.activeDimensionStyleId.trim()
        : ''
  if (!dimensionStyles.has(activeDimensionStyleId)) {
    fail('active dimension style is not defined', 'activeDimensionStyleId')
  }
  const checkDimensionStyle = (entity: CadEntityData, path: string) => {
    if (entity.type !== 'dimension') return
    const styleId = entity.dimensionStyleId
    const style =
      styleId === undefined ? undefined : dimensionStyles.get(styleId)
    if (styleId !== undefined && style === undefined) {
      fail(
        `dimension references unknown style "${styleId}"`,
        `${path}.dimensionStyleId`,
      )
    }
    try {
      resolveCadDimensionStyle(entity, style)
    } catch (error) {
      fail(
        error instanceof Error
          ? error.message
          : 'dimension style cannot be resolved',
        `${path}.dimOverride.dimscale`,
        error,
      )
    }
  }

  if (input.blocks !== undefined && !Array.isArray(input.blocks)) {
    fail('blocks must be an array', 'blocks')
  }
  const blockNames = new Set<string>()
  const blocks = (input.blocks ?? []).map((raw, index) => {
    const label = `blocks[${index}]`
    if (!isRecord(raw)) fail(`${label} must be an object`, label)
    assertKeys(raw, ['name', 'basePoint', 'entities'], label, label)
    let block
    try {
      block = normalizeBlockDefinition(
        Array.isArray(raw.entities)
          ? { ...raw, entities: raw.entities.map(withoutEntityPixelLineWidths) }
          : raw,
      )
    } catch (error) {
      fail(
        `blocks[${index}] is invalid: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
        label,
        error,
      )
    }
    if (blockNames.has(block.name)) {
      fail(`duplicate block name "${block.name}"`, `${label}.name`)
    }
    block.entities.forEach((entity, entityIndex) => {
      const layerName = entity.layer ?? '0'
      if (!layerNames.has(layerName)) {
        fail(
          `block entity "${entity.id}" references unknown layer "${layerName}"`,
          `${label}.entities[${entityIndex}].layer`,
        )
      }
      checkDimensionStyle(entity, `${label}.entities[${entityIndex}]`)
    })
    blockNames.add(block.name)
    return {
      ...block,
      entities: block.entities.map(toSerializedEntity),
    }
  })

  const blockInstances = readBlockInstances(
    input.blockInstances,
    blockNames,
    layerNames,
  )
  if (input.entities !== undefined && !Array.isArray(input.entities)) {
    fail('entities must be an array', 'entities')
  }
  const seenEntityIds = new Set<string>()
  const entities: CadEntityData[] = (input.entities ?? []).map((raw, index) => {
    const label = `entities[${index}]`
    try {
      return validateEntity(withoutEntityPixelLineWidths(raw), seenEntityIds)
    } catch (error) {
      fail(
        error instanceof Error ? error.message : 'entities are invalid',
        label,
        error,
      )
    }
  })
  entities.forEach((entity, index) => {
    const name = entity.layer ?? '0'
    if (!layerNames.has(name)) {
      fail(
        `entity "${entity.id}" references unknown layer "${name}"`,
        `entities[${index}].layer`,
      )
    }
    checkDimensionStyle(entity, `entities[${index}]`)
  })
  assertOrganization(entities, blockInstances)

  return {
    format: CAD_DOCUMENT_FORMAT,
    version: CAD_DOCUMENT_VERSION,
    canvasId,
    properties,
    layers: layers.map((layer) => {
      const data = layer.toObject()
      return {
        ...data,
        color: serializeCadColor(
          data.color ?? CAD_DEFAULT_ACI_COLOR,
          'Layer color',
        ),
      }
    }),
    blocks,
    blockInstances,
    entities: entities.map(toSerializedEntity),
    ...(input.dimensionStyles !== undefined
      ? { dimensionStyles: [...dimensionStyles.values()] }
      : {}),
    ...(input.activeDimensionStyleId !== undefined
      ? { activeDimensionStyleId }
      : {}),
  }
}

/** Serializes a normalized document as indented UTF-8-compatible JSON text. */
export function serializeCadDocument(document: CadDocument): string {
  return `${JSON.stringify(normalizeCadDocument(document), null, 2)}\n`
}

/** Strictly parses version-1 JSON text. Legacy bare arrays are not accepted. */
export function parseCadDocument(text: string): CadDocument {
  if (typeof text !== 'string') {
    throw new CadDocumentError(
      'Invalid CAD document JSON: input must be a string',
      '$',
      'INVALID_JSON',
    )
  }
  const withoutBom = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  if (withoutBom.trim() === '') {
    throw new CadDocumentError(
      'Invalid CAD document: input is empty',
      '$',
      'INVALID_JSON',
    )
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(withoutBom) as unknown
  } catch (error) {
    throw new CadDocumentError(
      `Invalid CAD document JSON: ${
        error instanceof Error ? error.message : 'unable to parse'
      }`,
      '$',
      'INVALID_JSON',
      error,
    )
  }
  return normalizeCadDocument(parsed)
}

/**
 * Reassigns every document, layer, entity, and block-local entity id. Block
 * instance ids, group ids, names, appearance, and geometry stay unchanged;
 * block instance membership is remapped to the new entity ids.
 */
export function resetCadDocumentIds(document: CadDocument): CadDocument {
  const source = normalizeCadDocument(document)
  const entityIds = new Map<string, string>()
  const usedEntityIds = new Set(source.entities.map((entity) => entity.id))
  for (const entity of source.entities) {
    const id = createCadUuid(usedEntityIds, entity.id)
    usedEntityIds.add(id)
    entityIds.set(entity.id, id)
  }
  const layerIds = new Set(source.layers.map((layer) => layer.id))
  const layers = source.layers.map((layer) => {
    const id = createCadUuid(layerIds, layer.id)
    layerIds.add(id)
    return { ...layer, id }
  })
  return normalizeCadDocument({
    format: CAD_DOCUMENT_FORMAT,
    version: CAD_DOCUMENT_VERSION,
    canvasId: createCadUuid(undefined, source.canvasId),
    properties: source.properties,
    dimensionStyles: source.dimensionStyles,
    activeDimensionStyleId: source.activeDimensionStyleId,
    layers,
    blocks: source.blocks.map((block) =>
      resetCadBlockDefinitionIds(block, usedEntityIds),
    ),
    blockInstances: source.blockInstances.map((instance) => ({
      ...instance,
      entityIds: instance.entityIds.map((id) => entityIds.get(id) ?? id),
    })),
    entities: source.entities.map((entity) => ({
      ...entity,
      id: entityIds.get(entity.id) ?? entity.id,
    })),
  })
}
