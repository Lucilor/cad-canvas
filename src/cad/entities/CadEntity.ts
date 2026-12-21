import type {
  CadEntityData,
  CadEntityDataBase,
  CadEntityType,
  CadMirrorAxis,
  CadPoint,
  CadStyle,
} from '../types'
import { parseCadColor } from '../color'
import type { CadColor } from '../color'

/**
 * Base class for every CAD entity.
 *
 * Transforms mutate the entity in place and return `this` so calls can be
 * chained. All angles are expressed in degrees and follow the CAD convention
 * (counter-clockwise, +Y pointing up).
 */
export abstract class CadEntity {
  readonly id: string
  abstract readonly type: CadEntityType
  groupId: string | undefined
  blockInstanceId: string | undefined
  blockName: string | undefined
  layer: string
  color: CadColor | undefined
  visible: boolean
  interactive: boolean
  draggable: boolean
  style: CadStyle | undefined
  hoverStyle: CadStyle | undefined
  selectedStyle: CadStyle | undefined
  draggingStyle: CadStyle | undefined

  protected constructor(data: CadEntityDataBase) {
    this.id = data.id
    this.groupId = data.groupId
    this.blockInstanceId = data.blockInstanceId
    this.blockName = data.blockName
    this.layer = data.layer ?? '0'
    this.color =
      data.color === undefined ? undefined : parseCadColor(data.color)
    this.visible = data.visible ?? true
    this.interactive = data.interactive ?? true
    this.draggable = data.draggable ?? true
    this.style = data.style === undefined ? undefined : { ...data.style }
    this.hoverStyle =
      data.hoverStyle === undefined ? undefined : { ...data.hoverStyle }
    this.selectedStyle =
      data.selectedStyle === undefined ? undefined : { ...data.selectedStyle }
    this.draggingStyle =
      data.draggingStyle === undefined ? undefined : { ...data.draggingStyle }
  }

  /** Returns a deep, independent copy of this entity. */
  abstract clone(): CadEntity

  /** Returns plain entity data detached from the live instance. */
  abstract toObject(): CadEntityData

  /** Moves the entity by `(dx, dy)` in CAD coordinates. */
  abstract translate(dx: number, dy: number): this

  /** Rotates the entity counter-clockwise around `origin` (default `[0, 0]`). */
  abstract rotate(angle: number, origin?: CadPoint): this

  /** Scales the entity uniformly around `origin` (default `[0, 0]`). */
  abstract scale(factor: number, origin?: CadPoint): this

  /** Mirrors the entity across the X axis, Y axis, or an arbitrary line. */
  abstract mirror(axis: CadMirrorAxis): this

  protected copyStyle(): CadStyle | undefined {
    return this.style === undefined ? undefined : { ...this.style }
  }

  /** Copies the plain base fields shared by every concrete entity. */
  protected copyBaseData(): CadEntityDataBase {
    const data: CadEntityDataBase = {
      id: this.id,
      visible: this.visible,
    }
    if (this.groupId !== undefined) data.groupId = this.groupId
    if (this.blockInstanceId !== undefined) {
      data.blockInstanceId = this.blockInstanceId
    }
    if (this.blockName !== undefined) data.blockName = this.blockName
    if (this.layer !== '0') data.layer = this.layer
    if (this.color !== undefined) data.color = this.color
    if (!this.interactive) data.interactive = false
    if (!this.draggable) data.draggable = false
    if (this.style !== undefined) data.style = { ...this.style }
    if (this.hoverStyle !== undefined) data.hoverStyle = { ...this.hoverStyle }
    if (this.selectedStyle !== undefined) {
      data.selectedStyle = { ...this.selectedStyle }
    }
    if (this.draggingStyle !== undefined) {
      data.draggingStyle = { ...this.draggingStyle }
    }
    return data
  }
}
