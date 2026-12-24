import type { CadInteractionConfig, CadInteractionOptions } from './types'

export type ResolvedCadInteraction = Required<CadInteractionOptions>

export const DEFAULT_INTERACTION: Readonly<ResolvedCadInteraction> = {
  hover: true,
  click: true,
  doubleClick: true,
  drag: true,
  contextMenu: true,
  boxSelect: true,
  pan: true,
  zoom: true,
  hitTolerance: 6,
  dragThreshold: 4,
}

const BOOLEAN_KEYS = [
  'hover',
  'click',
  'doubleClick',
  'drag',
  'contextMenu',
  'boxSelect',
  'pan',
  'zoom',
] as const
const NUMBER_KEYS = ['hitTolerance', 'dragThreshold'] as const
const INTERACTION_FIELDS: ReadonlySet<string> = new Set([
  ...BOOLEAN_KEYS,
  ...NUMBER_KEYS,
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Parses one partial entity/part config or one complete canvas object. */
export function readInteractionObject(
  value: unknown,
  invalid: (reason: string) => never,
  invalidField: (key: string, reason: string) => never,
): CadInteractionOptions {
  if (!isRecord(value)) return invalid('expected a boolean or an object')
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === 'symbol' || !INTERACTION_FIELDS.has(key)) {
      return invalid(`unknown field ${String(key)}`)
    }
  }
  const result: CadInteractionOptions = {}
  for (const key of BOOLEAN_KEYS) {
    const field = value[key]
    if (field === undefined) continue
    if (typeof field !== 'boolean') {
      return invalidField(key, 'expected a boolean')
    }
    result[key] = field
  }
  for (const key of NUMBER_KEYS) {
    const field = value[key]
    if (field === undefined) continue
    if (typeof field !== 'number' || !Number.isFinite(field) || field < 0) {
      return invalidField(key, 'expected a finite number >= 0')
    }
    result[key] = field
  }
  return result
}

/** Deep-copies an interaction config while preserving explicitly supplied keys. */
export function cloneInteractionConfig(
  config: CadInteractionConfig,
): CadInteractionConfig {
  return typeof config === 'boolean' ? config : { ...config }
}

export function isEntityInteractionEnabled(
  config: CadInteractionConfig | undefined,
): boolean {
  return config !== false
}

function booleanOverride(
  config: CadInteractionConfig | undefined,
  key: (typeof BOOLEAN_KEYS)[number],
): boolean | undefined {
  if (config === undefined || config === true) return undefined
  if (config === false) return false
  return config[key]
}

function numberOverride(
  config: CadInteractionConfig | undefined,
  key: (typeof NUMBER_KEYS)[number],
): number | undefined {
  return typeof config === 'object' ? config[key] : undefined
}

/**
 * Resolves a hit target: canvas switches are masters; explicit values on the
 * part override the entity, and omitted values enable the capability. Numeric
 * values use part -> entity -> canvas.
 */
export function resolveTargetInteraction(
  canvas: ResolvedCadInteraction,
  entity?: CadInteractionConfig,
  part?: CadInteractionConfig,
): ResolvedCadInteraction {
  const resolved = { ...canvas }
  for (const key of BOOLEAN_KEYS) {
    const target =
      booleanOverride(part, key) ?? booleanOverride(entity, key) ?? true
    resolved[key] = canvas[key] && target
  }
  for (const key of NUMBER_KEYS) {
    resolved[key] =
      numberOverride(part, key) ?? numberOverride(entity, key) ?? canvas[key]
  }
  return resolved
}

export function resolveEntityInteraction(
  canvas: ResolvedCadInteraction,
  entity?: CadInteractionConfig,
): ResolvedCadInteraction {
  return resolveTargetInteraction(canvas, entity)
}

export function entityAllowsBoxSelect(entity: {
  interaction?: CadInteractionConfig
}): boolean {
  const config = entity.interaction
  return (
    isEntityInteractionEnabled(config) &&
    booleanOverride(config, 'boxSelect') !== false
  )
}
