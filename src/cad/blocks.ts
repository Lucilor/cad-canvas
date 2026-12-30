import { createCadEntities, createCadEntity } from './entities/factory'
import type { CadEntity } from './entities/CadEntity'
import { CadDimension } from './entities/CadDimension'
import { parseCadColor } from './color'
import { createCadUuid } from './ids'
import type {
  CadBlockDefinition,
  CadBlockInsertOptions,
  CadDimensionStyleData,
  CadPoint,
} from './types'

function copyPoint(point: CadPoint): CadPoint {
  return [point[0], point[1]]
}

function assertPoint(value: unknown, label: string): asserts value is CadPoint {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    typeof value[0] !== 'number' ||
    typeof value[1] !== 'number' ||
    !Number.isFinite(value[0]) ||
    !Number.isFinite(value[1])
  ) {
    throw new TypeError(`${label} must be a finite [x, y] tuple`)
  }
}

function clearOrganizationMetadata(entity: CadEntity): void {
  entity.groupId = undefined
  entity.blockInstanceId = undefined
  entity.blockName = undefined
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Validates a caller-supplied block definition and returns a detached copy. */
export function normalizeBlockDefinition(value: unknown): CadBlockDefinition {
  if (!isRecord(value)) {
    throw new TypeError('Block definition must be an object')
  }
  const name = typeof value.name === 'string' ? value.name.trim() : ''
  if (name === '') {
    throw new TypeError('Block definition name must be a non-empty string')
  }
  assertPoint(value.basePoint, 'Block base point')
  if (!Array.isArray(value.entities) || value.entities.length === 0) {
    throw new TypeError('Block definition entities must be a non-empty array')
  }
  const localEntities = createCadEntities(value.entities)
  for (const entity of localEntities) clearOrganizationMetadata(entity)
  return {
    name,
    basePoint: copyPoint(value.basePoint),
    entities: localEntities.map((entity) => entity.toObject()),
  }
}

/**
 * Builds a block definition from a selection. Definition geometry is copied
 * into local coordinates relative to `basePoint`; source entities are not
 * modified. Group and block membership are intentionally flattened.
 */
export function createBlockDefinition(
  name: string,
  entities: readonly CadEntity[],
  entityIds: readonly string[],
  basePoint: CadPoint,
): CadBlockDefinition {
  const trimmedName = typeof name === 'string' ? name.trim() : ''
  if (trimmedName === '') {
    throw new TypeError('Block name must be a non-empty string')
  }
  assertPoint(basePoint, 'Block base point')
  if (entityIds.length === 0) {
    throw new RangeError('At least one entity is required to define a block')
  }

  const uniqueIds = new Set(entityIds)
  const byId = new Map(entities.map((entity) => [entity.id, entity]))
  const selected: CadEntity[] = []
  for (const id of uniqueIds) {
    const entity = byId.get(id)
    if (entity === undefined)
      throw new RangeError(`Unknown CAD entity id "${id}"`)
    selected.push(entity)
  }

  const localEntities = selected.map((source) => {
    const copy = source.clone({ resetId: true })
    clearOrganizationMetadata(copy)
    copy.translate(-basePoint[0], -basePoint[1])
    return copy.toObject()
  })

  return {
    name: trimmedName,
    basePoint: copyPoint(basePoint),
    entities: localEntities,
  }
}

/**
 * Instantiates a block definition at `point`. Every member gets a fresh UUID
 * and shared block ownership metadata.
 */
export function createBlockInstanceEntities(
  definition: CadBlockDefinition,
  instanceId: string,
  point: CadPoint,
  options: CadBlockInsertOptions = {},
  dimensionStyles?: ReadonlyMap<string, CadDimensionStyleData>,
): CadEntity[] {
  assertPoint(point, 'Block insertion point')
  const rotation = options.rotation ?? 0
  const scale = options.scale ?? 1
  if (typeof rotation !== 'number' || !Number.isFinite(rotation)) {
    throw new TypeError('Block rotation must be a finite number')
  }
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) {
    throw new RangeError('Block scale must be a finite number greater than 0')
  }
  if (typeof instanceId !== 'string' || instanceId.trim() === '') {
    throw new TypeError('Block instance id must be a non-empty string')
  }
  if (options.color !== undefined) {
    parseCadColor(options.color, 'Block instance color')
  }
  let insertLayer: string | undefined
  if (options.layer !== undefined) {
    if (typeof options.layer !== 'string' || options.layer.trim() === '') {
      throw new TypeError('Block insert layer must be a non-empty string')
    }
    insertLayer = options.layer.trim()
  }

  const usedIds = new Set(definition.entities.map((entity) => entity.id))
  return definition.entities.map((localData) => {
    const entity = createCadEntity(localData)
    if (
      entity instanceof CadDimension &&
      entity.dimensionStyleId !== undefined
    ) {
      entity._setDimensionStyle(dimensionStyles?.get(entity.dimensionStyleId))
    }
    entity.translate(point[0], point[1])
    if (rotation !== 0) entity.rotate(rotation, point)
    if (scale !== 1) entity.scale(scale, point)
    const data = entity.toObject()
    const id = createCadUuid(usedIds, data.id)
    usedIds.add(id)
    data.id = id
    data.groupId = undefined
    data.blockInstanceId = instanceId
    data.blockName = definition.name
    if (insertLayer !== undefined) data.layer = insertLayer
    return createCadEntity(data)
  })
}

/**
 * Removes block ownership from every member of `instanceId` and returns their
 * ids in entity-list order. Geometry is left untouched.
 */
export function explodeBlockEntities(
  entities: CadEntity[],
  instanceId: string,
): string[] {
  const members = entities.filter(
    (entity) => entity.blockInstanceId === instanceId,
  )
  if (members.length === 0) {
    throw new RangeError(`Unknown CAD block instance "${instanceId}"`)
  }
  for (const entity of members) {
    entity.blockInstanceId = undefined
    entity.blockName = undefined
  }
  return members.map((entity) => entity.id)
}

export function cloneBlockDefinition(
  definition: CadBlockDefinition,
): CadBlockDefinition {
  return {
    name: definition.name,
    basePoint: copyPoint(definition.basePoint),
    entities: definition.entities.map((entity) =>
      createCadEntity(entity).toObject(),
    ),
  }
}

/** Returns a copy with fresh UUIDs for every block-local entity. */
export function resetCadBlockDefinitionIds(
  definition: CadBlockDefinition,
  usedIds?: Set<string>,
): CadBlockDefinition {
  const taken =
    usedIds ?? new Set(definition.entities.map((entity) => entity.id))
  for (const entity of definition.entities) taken.add(entity.id)
  return {
    name: definition.name,
    basePoint: copyPoint(definition.basePoint),
    entities: definition.entities.map((entity) => {
      const id = createCadUuid(taken, entity.id)
      taken.add(id)
      return { ...entity, id }
    }),
  }
}
