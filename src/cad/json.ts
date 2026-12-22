import type {
  CadDocumentProperties,
  CadJsonObject,
  CadJsonValue,
} from './types'

function isPlainObject(value: object): boolean {
  const prototype = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

function describePath(path: string): string {
  return path === '$' ? 'root' : path
}

/**
 * Validates a JSON-compatible value and returns a fully independent plain copy.
 * Only enumerable data properties are accepted; nothing is dropped silently.
 */
function cloneJsonValue(
  value: unknown,
  path: string,
  ancestors: Set<object>,
  label: string,
): CadJsonValue {
  const fail = (reason: string): never => {
    throw new TypeError(`Invalid ${label} at ${describePath(path)}: ${reason}`)
  }
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return value
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return fail('numbers must be finite')
    return Object.is(value, -0) ? 0 : value
  }
  if (typeof value !== 'object') {
    return fail('expected a JSON value')
  }
  if (ancestors.has(value)) return fail('circular references are not allowed')

  if (Array.isArray(value)) {
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      return fail('expected a plain array')
    }
    ancestors.add(value)
    try {
      for (const key of Reflect.ownKeys(value)) {
        if (typeof key === 'symbol') {
          return fail('symbol properties are not allowed')
        }
        if (key !== 'length' && !/^(0|[1-9]\d*)$/.test(key)) {
          return fail('arrays cannot have named properties')
        }
      }
      const result: CadJsonValue[] = []
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.prototype.hasOwnProperty.call(value, index)) {
          return fail('sparse arrays are not allowed')
        }
        const descriptor = Object.getOwnPropertyDescriptor(value, String(index))
        if (descriptor === undefined || !('value' in descriptor)) {
          return fail('accessor properties are not allowed')
        }
        if (!descriptor.enumerable) {
          return fail('non-enumerable properties are not allowed')
        }
        result.push(
          cloneJsonValue(
            descriptor.value,
            `${path}[${index}]`,
            ancestors,
            label,
          ),
        )
      }
      return result
    } finally {
      ancestors.delete(value)
    }
  }

  if (!isPlainObject(value)) {
    return fail('expected a plain object, array, or JSON primitive')
  }
  ancestors.add(value)
  try {
    const result: CadJsonObject = {}
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === 'symbol') {
        return fail('symbol properties are not allowed')
      }
      const descriptor = Object.getOwnPropertyDescriptor(value, key)
      if (descriptor === undefined || !('value' in descriptor)) {
        return fail(`property ${JSON.stringify(key)} is an accessor`)
      }
      if (!descriptor.enumerable) {
        return fail(`property ${JSON.stringify(key)} is non-enumerable`)
      }
      const copied = cloneJsonValue(
        descriptor.value,
        `${path}[${JSON.stringify(key)}]`,
        ancestors,
        label,
      )
      Object.defineProperty(result, key, {
        value: copied,
        enumerable: true,
        writable: true,
        configurable: true,
      })
    }
    return result
  } finally {
    ancestors.delete(value)
  }
}

/** Validates and deep-clones a custom-properties object. */
export function cloneCadProperties(
  value: unknown,
  label = 'CAD properties',
): CadDocumentProperties {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TypeError(
      `Invalid ${label} at root: expected a plain JSON object`,
    )
  }
  return cloneJsonValue(value, '$', new Set(), label) as CadDocumentProperties
}

/** Validates a data-property value without requiring an outer object. */
export function cloneCadJsonValue(
  value: unknown,
  label = 'CAD properties',
): CadJsonValue {
  return cloneJsonValue(value, '$', new Set(), label)
}

export function cloneOptionalCadProperties(
  value: unknown,
  label = 'CAD properties',
): CadDocumentProperties | undefined {
  return value === undefined ? undefined : cloneCadProperties(value, label)
}

export function isEmptyCadProperties(properties: CadJsonObject): boolean {
  return Object.keys(properties).length === 0
}
