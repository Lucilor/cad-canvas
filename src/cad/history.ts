import type {
  CadBlockDefinition,
  CadBlockInstance,
  CadDimensionStyleData,
  CadDocumentProperties,
  CadEntityData,
  CadLayerOutputData,
} from './types'

/** Runtime snapshots retain entity styling and interaction, unlike JSON export. */
export interface CadHistorySnapshot {
  id: string
  properties: CadDocumentProperties
  entities: CadEntityData[]
  layers: CadLayerOutputData[]
  blocks: CadBlockDefinition[]
  instances: CadBlockInstance[]
  dimensionStyles: CadDimensionStyleData[]
  activeDimensionStyleId: string
}

export interface CadHistoryEntry {
  operation: string
  before: CadHistorySnapshot
  after: CadHistorySnapshot
}

export const CAD_HISTORY_LIMIT = 50

/** Compare plain snapshot data without treating property order as a change. */
export function equalCadHistoryData(left: unknown, right: unknown): boolean {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object')
    return false
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((value, index) => equalCadHistoryData(value, right[index]))
    )
  }
  const a = left as Record<string, unknown>
  const b = right as Record<string, unknown>
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      (key) => Object.hasOwn(b, key) && equalCadHistoryData(a[key], b[key]),
    )
  )
}

/** Share previously detached records that did not change. Never share live data. */
export function shareCadHistoryRecords<T>(
  next: T[],
  previous: readonly T[],
  key: (value: T) => string,
): T[] {
  const old = new Map(previous.map((value) => [key(value), value]))
  return next.map((value) => {
    const existing = old.get(key(value))
    return existing !== undefined && equalCadHistoryData(existing, value)
      ? existing
      : value
  })
}
