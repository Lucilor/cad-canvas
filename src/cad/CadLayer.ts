import { CAD_DEFAULT_ACI_COLOR, parseLayerColor } from './color'
import type { CadColor } from './color'
import { createCadUuid, readCadCloneOptions, readCadId } from './ids'
import { cloneCadProperties, isEmptyCadProperties } from './json'
import { parseCadLineType, parseCadLineWeight } from './lineStyle'
import type {
  CadCloneOptions,
  CadDocumentProperties,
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
 * CAD layer value with a concrete color, visibility, lock flags, custom JSON
 * properties, and an id. All values except the identity managed by
 * `resetIds()` are immutable.
 */
export class CadLayer {
  private _id: string
  readonly name: string
  /** Opaque JSON-only data, independent from built-in CAD fields. */
  readonly properties: CadDocumentProperties
  readonly color: CadColor
  readonly visible: boolean
  readonly locked: boolean
  readonly lineType: import('./types').CadLineType | undefined
  readonly lineWeight: import('./types').CadLineWeight | undefined

  constructor(data: CadLayerData) {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      throw new TypeError('Layer must be an object with a name')
    }
    this._id =
      data.id === undefined ? createCadUuid() : readCadId(data.id, 'Layer id')
    this.name = parseLayerName(data.name)
    this.properties = cloneCadProperties(
      data.properties === undefined ? {} : data.properties,
      'layer properties',
    )
    this.color = parseLayerColor(
      data.color ?? CAD_DEFAULT_ACI_COLOR,
      `Layer "${this.name}" color`,
    )
    this.visible = parseBooleanOption(data.visible, 'Layer visible') ?? true
    this.locked = parseBooleanOption(data.locked, 'Layer locked') ?? false
    this.lineType =
      data.lineType === undefined
        ? undefined
        : parseCadLineType(data.lineType, 'Layer lineType')
    this.lineWeight =
      data.lineWeight === undefined
        ? undefined
        : parseCadLineWeight(data.lineWeight, 'Layer lineWeight')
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
      properties: this.properties,
      color: this.color,
      visible: this.visible,
      locked: this.locked,
      lineType: this.lineType,
      lineWeight: this.lineWeight,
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
        name: update.name === undefined ? this.name : update.name,
        properties:
          update.properties === undefined ? this.properties : update.properties,
        color: update.color === undefined ? this.color : update.color,
        visible: update.visible === undefined ? this.visible : update.visible,
        locked: update.locked === undefined ? this.locked : update.locked,
        lineType:
          update.lineType === undefined ? this.lineType : update.lineType,
        lineWeight:
          update.lineWeight === undefined ? this.lineWeight : update.lineWeight,
      }
    }
    if (resetId) next.id = createCadUuid(undefined, this.id)
    return new CadLayer(next)
  }

  toObject(): CadLayerOutputData {
    const data: CadLayerOutputData = {
      id: this.id,
      name: this.name,
      color: this.color,
      visible: this.visible,
      locked: this.locked,
      ...(this.lineType === undefined ? {} : { lineType: this.lineType }),
      ...(this.lineWeight === undefined ? {} : { lineWeight: this.lineWeight }),
    }
    const properties = cloneCadProperties(this.properties, 'layer properties')
    if (!isEmptyCadProperties(properties)) data.properties = properties
    return data
  }
}
