import { CAD_DEFAULT_ACI_COLOR, parseLayerColor } from './color'
import type { CadColor } from './color'
import { createCadUuid, readCadCloneOptions, readCadUuid } from './ids'
import type {
  CadCloneOptions,
  CadLayerData,
  CadLayerOutputData,
  CadLayerUpdate,
} from './types'

function parseLayerName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new TypeError('Layer name must be a non-empty string')
  }
  const name = value.trim()
  if (name.length === 0) {
    throw new RangeError('Layer name must be a non-empty string')
  }
  return name
}

function parseBooleanOption(
  value: unknown,
  label: string,
): boolean | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'boolean') {
    throw new TypeError(`${label} must be a boolean`)
  }
  return value
}

/**
 * CAD layer value with a concrete color, visibility, lock flags, and a UUID.
 * All values except the identity managed by `resetIds()` are immutable.
 */
export class CadLayer {
  private _id: string
  readonly name: string
  readonly color: CadColor
  readonly visible: boolean
  readonly locked: boolean

  constructor(data: CadLayerData) {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      throw new TypeError('Layer must be an object with a name')
    }
    this._id =
      data.id === undefined ? createCadUuid() : readCadUuid(data.id, 'Layer id')
    this.name = parseLayerName(data.name)
    this.color = parseLayerColor(
      data.color ?? CAD_DEFAULT_ACI_COLOR,
      `Layer "${this.name}" color`,
    )
    this.visible = parseBooleanOption(data.visible, 'Layer visible') ?? true
    this.locked = parseBooleanOption(data.locked, 'Layer locked') ?? false
  }

  get id(): string {
    return this._id
  }

  /** Replaces this layer's UUID while keeping its name and appearance. */
  resetIds(): this {
    return this._resetIds()
  }

  /** @internal Assigns a fresh id, optionally avoiding ids reserved by a bulk reset. */
  _resetIds(used?: ReadonlySet<string>): this {
    this._id = createCadUuid(used, this._id)
    return this
  }

  /** Returns a validated copy, optionally applying a partial update. */
  clone(update?: CadLayerUpdate, options?: CadCloneOptions): CadLayer {
    const resetId = readCadCloneOptions(options, 'Layer')
    let next: CadLayerData = {
      id: this.id,
      name: this.name,
      color: this.color,
      visible: this.visible,
      locked: this.locked,
    }
    if (update !== undefined) {
      if (
        typeof update !== 'object' ||
        update === null ||
        Array.isArray(update)
      ) {
        throw new TypeError('Layer update must be an object')
      }
      next = {
        id: this.id,
        name: this.name,
        color: update.color === undefined ? this.color : update.color,
        visible: update.visible === undefined ? this.visible : update.visible,
        locked: update.locked === undefined ? this.locked : update.locked,
      }
    }
    if (resetId) next.id = createCadUuid(undefined, this.id)
    return new CadLayer(next)
  }

  toObject(): CadLayerOutputData {
    return {
      id: this.id,
      name: this.name,
      color: this.color,
      visible: this.visible,
      locked: this.locked,
    }
  }
}
