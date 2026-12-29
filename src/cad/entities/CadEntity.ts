import type {
  CadCloneOptions,
  CadDocumentProperties,
  CadEntityData,
  CadEntityDataBase,
  CadEntityType,
  CadInteractionConfig,
  CadMirrorAxis,
  CadPoint,
  CadStyle,
} from '../types'
import type {
  Ellipse,
  IBoundsData,
  IBoundsType,
  ILeaf,
  ILayoutBoundsData,
  ILocationType,
  IMatrixData,
  IPointData,
  ITransition,
  Group,
  Line,
  Path,
  Text,
} from 'leafer-ui'
import { parseCadColor } from '../color'
import type { CadColor } from '../color'
import { createCadUuid } from '../ids'
import { cloneInteractionConfig } from '../interactionConfig'
import {
  cloneCadProperties,
  cloneOptionalCadProperties,
  isEmptyCadProperties,
} from '../json'
import { readTransformMatrix, type CadTransformMatrix } from '../transforms'
import { parseCadLineType, parseCadLineWeight } from '../lineStyle'

/**
 * Base class for every CAD entity.
 *
 * Transforms mutate the entity in place and return `this` so calls can be
 * chained. All angles are expressed in degrees and follow the CAD convention
 * (counter-clockwise, +Y pointing up).
 */
export abstract class CadEntity {
  private _id: string
  private identityListener:
    | ((entity: CadEntity, previousId: string, nextId: string) => void)
    | undefined
  /** Opaque JSON-only data, independent from CAD fields such as `layer`. */
  properties: CadDocumentProperties
  abstract readonly type: CadEntityType
  /** Native Leafer element that represents this entity's geometry. */
  abstract readonly element: CadLeaferElement
  groupId: string | undefined
  blockInstanceId: string | undefined
  blockName: string | undefined
  layer: string
  color: CadColor | undefined
  lineType: import('../types').CadLineType | undefined
  lineWeight: import('../types').CadLineWeight | undefined
  visible: boolean
  interaction: CadInteractionConfig | undefined
  style: CadStyle | undefined
  hoverStyle: CadStyle | undefined
  selectedStyle: CadStyle | undefined
  draggingStyle: CadStyle | undefined

  protected constructor(data: CadEntityDataBase) {
    if (typeof data.id !== 'string' || data.id.trim() === '') {
      throw new TypeError('Entity id must be a non-empty string')
    }
    // Entity ids historically are arbitrary strings. New and reset ids are
    // UUIDs, while explicit legacy ids remain stable and exportable.
    this._id = data.id
    this.properties = cloneCadProperties(
      data.properties ?? {},
      'entity properties',
    )
    this.groupId = data.groupId
    this.blockInstanceId = data.blockInstanceId
    this.blockName = data.blockName
    this.layer = data.layer ?? '0'
    this.color =
      data.color === undefined ? undefined : parseCadColor(data.color)
    this.lineType =
      data.lineType === undefined ? undefined : parseCadLineType(data.lineType)
    this.lineWeight =
      data.lineWeight === undefined
        ? undefined
        : parseCadLineWeight(data.lineWeight)
    this.visible = data.visible ?? true
    this.interaction =
      data.interaction === undefined
        ? undefined
        : cloneInteractionConfig(data.interaction)
    this.style = data.style === undefined ? undefined : { ...data.style }
    this.hoverStyle =
      data.hoverStyle === undefined ? undefined : { ...data.hoverStyle }
    this.selectedStyle =
      data.selectedStyle === undefined ? undefined : { ...data.selectedStyle }
    this.draggingStyle =
      data.draggingStyle === undefined ? undefined : { ...data.draggingStyle }
  }

  get id(): string {
    return this._id
  }

  /** Replaces this entity's UUID. The old id is never reused by this call. */
  resetIds(): this {
    return this._resetIds()
  }

  /** @internal Assigns a fresh id, optionally avoiding ids reserved by a bulk reset. */
  _resetIds(used?: ReadonlySet<string>): this {
    const previousId = this._id
    const nextId = createCadUuid(used, previousId)
    this._id = nextId
    this.identityListener?.(this, previousId, nextId)
    return this
  }

  /** @internal Called by CadCanvas to keep identity-based state in sync. */
  _setIdentityListener(
    listener:
      | ((entity: CadEntity, previousId: string, nextId: string) => void)
      | undefined,
  ): void {
    this.identityListener = listener
  }

  /** Returns a deep, independent copy of this entity. */
  abstract clone(options?: CadCloneOptions): CadEntity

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

  /**
   * Applies a Leafer matrix transform and writes it back into geometry fields.
   *
   * Geometry is updated synchronously. Leafer's `resize`, `transition`, and
   * `boundsType` arguments are accepted for signature compatibility but do
   * not add any extra resize or animation behavior.
   */
  setTransform(
    transform?: IMatrixData,
    resize?: boolean,
    transition?: ITransition,
    boundsType?: IBoundsType,
  ): void {
    this.writeTransform(transform, resize, transition, boundsType)
  }

  /** Returns the entity's transform matrix, matching Leafer's `getTransform`. */
  getTransform(relative?: ILocationType | ILeaf | CadEntity): IMatrixData {
    return this.element.getTransform(resolveLeaferRelative(relative))
  }

  /** Applies a Leafer matrix transform and writes it back into geometry fields. */
  transform(
    transform?: IMatrixData,
    resize?: boolean,
    transition?: ITransition,
    boundsType?: IBoundsType,
  ): void {
    this.writeTransform(transform, resize, transition, boundsType)
  }

  /** Returns the entity's bounds in Leafer's coordinate space. */
  getBounds(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
  ): IBoundsData {
    return this.element.getBounds(type, resolveLeaferRelative(relative))
  }

  /** Returns the entity's layout bounds in Leafer's coordinate space. */
  getLayoutBounds(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
    unscale?: boolean,
  ): ILayoutBoundsData {
    return this.element.getLayoutBounds(
      type,
      resolveLeaferRelative(relative),
      unscale,
    )
  }

  /** Returns the entity's layout corner points in Leafer's coordinate space. */
  getLayoutPoints(
    type?: IBoundsType,
    relative?: ILocationType | ILeaf | CadEntity,
  ): IPointData[] {
    return this.element.getLayoutPoints(type, resolveLeaferRelative(relative))
  }

  protected copyStyle(): CadStyle | undefined {
    return this.style === undefined ? undefined : { ...this.style }
  }

  /**
   * Applies a validated affine matrix to the concrete geometry representation.
   * Implementations must finish validation before mutating element fields.
   */
  protected abstract applyTransformMatrix(matrix: CadTransformMatrix): this

  private writeTransform(
    transform: IMatrixData | undefined,
    _resize: boolean | undefined,
    _transition: ITransition | undefined,
    _boundsType: IBoundsType | undefined,
  ): void {
    if (transform === undefined) return
    this.applyTransformMatrix(readTransformMatrix(transform))
  }

  /** Copies the plain base fields shared by every concrete entity. */
  protected copyBaseData(): CadEntityDataBase {
    const data: CadEntityDataBase = {
      id: this.id,
      visible: this.visible,
    }
    const properties = cloneOptionalCadProperties(
      this.properties,
      'entity properties',
    )
    if (properties !== undefined && !isEmptyCadProperties(properties)) {
      data.properties = properties
    }
    if (this.groupId !== undefined) data.groupId = this.groupId
    if (this.blockInstanceId !== undefined) {
      data.blockInstanceId = this.blockInstanceId
    }
    if (this.blockName !== undefined) data.blockName = this.blockName
    if (this.layer !== '0') data.layer = this.layer
    if (this.color !== undefined) data.color = this.color
    if (this.lineType !== undefined) data.lineType = this.lineType
    if (this.lineWeight !== undefined) data.lineWeight = this.lineWeight
    if (this.interaction !== undefined) {
      data.interaction = cloneInteractionConfig(this.interaction)
    }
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

export type CadLeaferElement = Line | Ellipse | Text | Group | Path

/** Lets bounds queries treat another CAD entity as the relative Leafer leaf. */
function resolveLeaferRelative(
  relative: ILocationType | ILeaf | CadEntity | undefined,
): ILocationType | ILeaf | undefined {
  return relative instanceof CadEntity ? relative.element : relative
}
