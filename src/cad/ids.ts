import type { CadCloneOptions } from './types'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/** Whether `value` is a canonical, hyphenated UUID with a supported version and variant. */
export function isCadUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

function generateUuidV4(): string {
  const crypto = globalThis.crypto
  if (crypto === undefined) {
    throw new Error('Cannot generate a CAD id: Web Crypto is unavailable')
  }
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  if (typeof crypto.getRandomValues !== 'function') {
    throw new Error('Cannot generate a CAD id: Web Crypto is unavailable')
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0'))
  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10, 16).join(''),
  ].join('-')
}

/** Creates a lowercase UUID v4, avoiding ids in `used` when supplied. */
export function createCadUuid(
  used?: Iterable<string>,
  previous?: string,
): string {
  const taken = used === undefined ? undefined : new Set(used)
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const id = generateUuidV4()
    if (id === previous || taken?.has(id)) continue
    return id
  }
  throw new Error('Unable to generate a unique CAD id')
}

/** Validates an explicitly supplied id while leaving UUID generation to callers. */
export function readCadId(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${label} must be a non-empty string`)
  }
  return value
}

export function readCadCloneOptions(
  options: CadCloneOptions | undefined,
  label: string,
): boolean {
  if (options === undefined) return false
  if (
    typeof options !== 'object' ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new TypeError(`${label} clone options must be an object`)
  }
  if (options.resetId === undefined) return false
  if (typeof options.resetId !== 'boolean') {
    throw new TypeError(`${label} clone resetId must be a boolean`)
  }
  return options.resetId
}
