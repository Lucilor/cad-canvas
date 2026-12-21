import { CAD_DEFAULT_ACI_COLOR, parseLayerColor } from './color'
import type { CadColor } from './color'
import type { CadLayerData, CadLayerUpdate } from './types'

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

/** Immutable CAD layer with a concrete color plus visibility and lock flags. */
export class CadLayer {
  readonly name: string
  readonly color: CadColor
  readonly visible: boolean
  readonly locked: boolean

  constructor(data: CadLayerData) {
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      throw new TypeError('Layer must be an object with a name')
    }
    this.name = parseLayerName(data.name)
    this.color = parseLayerColor(
      data.color ?? CAD_DEFAULT_ACI_COLOR,
      `Layer "${this.name}" color`,
    )
    this.visible = parseBooleanOption(data.visible, 'Layer visible') ?? true
    this.locked = parseBooleanOption(data.locked, 'Layer locked') ?? false
    Object.freeze(this)
  }

  /** Returns a validated copy, optionally applying a partial update. */
  clone(update?: CadLayerUpdate): CadLayer {
    let next: CadLayerData = {
      name: this.name,
      color: this.color,
      visible: this.visible,
      locked: this.locked,
    }
    if (update !== undefined) {
      if (typeof update !== 'object' || update === null || Array.isArray(update)) {
        throw new TypeError('Layer update must be an object')
      }
      next = {
        name: this.name,
        color: update.color === undefined ? this.color : update.color,
        visible:
          update.visible === undefined ? this.visible : update.visible,
        locked: update.locked === undefined ? this.locked : update.locked,
      }
    }
    return new CadLayer(next)
  }

  toObject(): CadLayerData {
    return {
      name: this.name,
      color: this.color,
      visible: this.visible,
      locked: this.locked,
    }
  }
}
