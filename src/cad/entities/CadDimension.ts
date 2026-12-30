import { Group, Line, Text } from 'leafer-ui'
import type {
  CadCloneOptions,
  CadDimensionData,
  CadDimensionInputData,
  CadDimensionOverride,
  CadDimensionStyleData,
  CadLinearDimensionAxis,
  CadMirrorAxis,
  CadPoint,
} from '../types'
import {
  applyTransform,
  assertRadius,
  mirrorDirection,
  mirrorMatrix,
  readSimilarityTransform,
  rotationMatrix,
  scalingMatrix,
  translationMatrix,
  type CadTransformMatrix,
} from '../transforms'
import { resolveCadDimensionStyle } from '../dimensionStyles'
import { getDimensionLayout, normalizeDegrees } from '../geometry'
import { createCadUuid, readCadCloneOptions } from '../ids'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'

type WithoutDimensionEntityType<T> = T extends unknown ? Omit<T, 'type'> : never

export type CadDimensionProps =
  WithoutDimensionEntityType<CadDimensionInputData>

export class CadDimension extends CadEntity {
  readonly type = 'dimension' as const
  readonly element: Group
  readonly dimensionType: CadDimensionData['dimensionType']
  private _start: CadPoint | undefined
  private _end: CadPoint | undefined
  private _center: CadPoint | undefined
  private _dimensionLinePoint: CadPoint | undefined
  private _axis: CadLinearDimensionAxis | undefined
  private _radius: number | undefined
  private _rotation: number
  private _dimensionStyleId: string | undefined
  private _dimensionStyle: CadDimensionStyleData | undefined
  private _dimOverride: CadDimensionOverride | undefined
  private _textOverride: string | undefined
  private _textPosition: CadPoint | undefined
  private _textRotation: number | undefined

  constructor(props: CadDimensionProps) {
    const data = validateEntity({ ...props, type: 'dimension' })
    if (data.type !== 'dimension') {
      throw new Error('Expected dimension entity data')
    }
    super(data)
    this.dimensionType = data.dimensionType
    this._rotation = data.dimensionType === 'linear' ? (data.rotation ?? 0) : 0
    this.element = new Group()
    this.applyDimensionData(data)
  }

  get start(): CadPoint {
    if (this._start === undefined) {
      throw new Error('Dimension start is unavailable')
    }
    return [this._start[0], this._start[1]]
  }

  set start(value: CadPoint) {
    this.updateDimension({ start: value })
  }

  get end(): CadPoint {
    if (this._end === undefined) throw new Error('Dimension end is unavailable')
    return [this._end[0], this._end[1]]
  }

  set end(value: CadPoint) {
    this.updateDimension({ end: value })
  }

  get center(): CadPoint | undefined {
    return this._center === undefined
      ? undefined
      : [this._center[0], this._center[1]]
  }

  set center(value: CadPoint | undefined) {
    if (value !== undefined && this.dimensionType !== 'angular') {
      throw new TypeError('Only angular dimensions have a center')
    }
    if (value !== undefined) this.updateDimension({ center: value })
  }

  get dimensionLinePoint(): CadPoint | undefined {
    return this._dimensionLinePoint === undefined
      ? undefined
      : [this._dimensionLinePoint[0], this._dimensionLinePoint[1]]
  }

  set dimensionLinePoint(value: CadPoint | undefined) {
    if (value !== undefined && this.dimensionType === 'angular') {
      throw new TypeError(
        'Angular dimensions do not have a dimension line point',
      )
    }
    if (value !== undefined) this.updateDimension({ dimensionLinePoint: value })
  }

  get axis(): CadLinearDimensionAxis | undefined {
    return this._axis
  }

  set axis(value: CadLinearDimensionAxis | undefined) {
    if (value !== undefined && this.dimensionType !== 'linear') {
      throw new TypeError('Only linear dimensions have an axis')
    }
    if (value !== undefined) this.updateDimension({ axis: value })
  }

  get radius(): number | undefined {
    return this._radius
  }

  set radius(value: number | undefined) {
    if (value !== undefined && this.dimensionType !== 'angular') {
      throw new TypeError('Only angular dimensions have a radius')
    }
    if (value !== undefined) this.updateDimension({ radius: value })
  }

  get rotation(): number {
    return this._rotation
  }

  set rotation(value: number) {
    if (this.dimensionType !== 'linear') {
      throw new TypeError('Only linear dimensions have a rotation')
    }
    this.updateDimension({ rotation: value })
  }

  get dimensionStyleId(): string | undefined {
    return this._dimensionStyleId
  }

  set dimensionStyleId(value: string | undefined) {
    this.updateDimension({ dimensionStyleId: value })
  }

  get dimOverride(): CadDimensionOverride | undefined {
    return this._dimOverride === undefined
      ? undefined
      : { ...this._dimOverride }
  }

  set dimOverride(value: CadDimensionOverride | undefined) {
    this.updateDimension({ dimOverride: value })
  }

  get textOverride(): string | undefined {
    return this._textOverride
  }

  set textOverride(value: string | undefined) {
    this.updateDimension({ textOverride: value })
  }

  get textPosition(): CadPoint | undefined {
    return this._textPosition === undefined
      ? undefined
      : [...this._textPosition]
  }

  set textPosition(value: CadPoint | undefined) {
    this.updateDimension({ textPosition: value })
  }

  get textRotation(): number | undefined {
    return this._textRotation
  }

  set textRotation(value: number | undefined) {
    this.updateDimension({ textRotation: value })
  }

  clone(options?: CadCloneOptions): CadDimension {
    const resetId = readCadCloneOptions(options, 'Dimension')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    const clone = new CadDimension(data)
    if (this._dimensionStyle !== undefined) {
      clone._setDimensionStyle(this._dimensionStyle)
    }
    return clone
  }

  /** Returns a data snapshot with inherited settings applied for rendering and geometry. */
  getResolvedData(): CadDimensionData {
    return resolveCadDimensionStyle(this.toObject(), this._dimensionStyle)
  }

  /** @internal Binds the current canvas style without adding local overrides. */
  _setDimensionStyle(style: CadDimensionStyleData | undefined): void {
    const matching = style?.id === this._dimensionStyleId ? style : undefined
    this.syncElement(resolveCadDimensionStyle(this.toObject(), matching))
    this._dimensionStyle = matching
  }

  toObject(): CadDimensionData {
    const common = {
      ...this.copyBaseData(),
      type: 'dimension' as const,
      ...(this._dimensionStyleId === undefined
        ? {}
        : { dimensionStyleId: this._dimensionStyleId }),
      ...(this._dimOverride === undefined
        ? {}
        : { dimOverride: this.dimOverride }),
      ...(this._textOverride === undefined
        ? {}
        : { textOverride: this._textOverride }),
      ...(this._textPosition === undefined
        ? {}
        : { textPosition: this.textPosition }),
      ...(this._textRotation === undefined
        ? {}
        : { textRotation: this._textRotation }),
    }
    if (this.dimensionType === 'angular') {
      if (
        this._center === undefined ||
        this._start === undefined ||
        this._end === undefined ||
        this._radius === undefined
      ) {
        throw new Error('Invalid angular dimension state')
      }
      return {
        ...common,
        dimensionType: 'angular',
        center: [this._center[0], this._center[1]],
        start: [this._start[0], this._start[1]],
        end: [this._end[0], this._end[1]],
        radius: this._radius,
      }
    }
    if (
      this._start === undefined ||
      this._end === undefined ||
      this._dimensionLinePoint === undefined
    ) {
      throw new Error('Invalid linear dimension state')
    }
    if (this.dimensionType === 'linear') {
      if (this._axis === undefined) throw new Error('Invalid linear axis')
      return {
        ...common,
        dimensionType: 'linear',
        start: [this._start[0], this._start[1]],
        end: [this._end[0], this._end[1]],
        dimensionLinePoint: [
          this._dimensionLinePoint[0],
          this._dimensionLinePoint[1],
        ],
        axis: this._axis,
        rotation: this._rotation,
      }
    }
    return {
      ...common,
      dimensionType: 'aligned',
      start: [this._start[0], this._start[1]],
      end: [this._end[0], this._end[1]],
      dimensionLinePoint: [
        this._dimensionLinePoint[0],
        this._dimensionLinePoint[1],
      ],
    }
  }

  translate(dx: number, dy: number): this {
    return this.applyTransformMatrix(translationMatrix(dx, dy))
  }

  rotate(angle: number, origin?: CadPoint): this {
    return this.applyTransformMatrix(rotationMatrix(angle, origin))
  }

  scale(factor: number, origin?: CadPoint): this {
    return this.applyTransformMatrix(scalingMatrix(factor, origin))
  }

  mirror(axis: CadMirrorAxis): this {
    return this.applyTransformMatrix(mirrorMatrix(axis))
  }

  protected applyTransformMatrix(matrix: CadTransformMatrix): this {
    const similarity = readSimilarityTransform(matrix)
    if (similarity === undefined) {
      throw new RangeError(
        'dimension transforms must use a uniform scale, rotation, or reflection',
      )
    }
    const data = this.toObject()
    const transformed = { ...data }
    if (transformed.dimensionType === 'angular') {
      transformed.center = applyTransform(matrix, transformed.center)
      transformed.radius = assertRadius(
        transformed.radius * similarity.scale,
        'radius',
      )
    }
    transformed.start = applyTransform(matrix, transformed.start)
    transformed.end = applyTransform(matrix, transformed.end)
    if (transformed.textPosition !== undefined) {
      transformed.textPosition = applyTransform(
        matrix,
        transformed.textPosition,
      )
    }
    if (transformed.dimensionType !== 'angular') {
      transformed.dimensionLinePoint = applyTransform(
        matrix,
        transformed.dimensionLinePoint,
      )
    }
    if (transformed.dimensionType === 'linear') {
      transformed.rotation = normalizeDegrees(
        similarity.reflected
          ? mirrorDirection(
              transformed.rotation ?? 0,
              similarity.reflectionAxis,
            )
          : (transformed.rotation ?? 0) + similarity.rotation,
      )
    }
    if (similarity.scale !== 1) {
      transformed.dimOverride = {
        ...transformed.dimOverride,
        dimscale:
          (transformed.dimOverride?.dimscale ??
            this._dimensionStyle?.dimscale ??
            1) * similarity.scale,
      }
    }
    if (transformed.textRotation !== undefined) {
      transformed.textRotation = normalizeDegrees(
        similarity.reflected
          ? mirrorDirection(transformed.textRotation, similarity.reflectionAxis)
          : transformed.textRotation + similarity.rotation,
      )
    }
    const validated = validateEntity(transformed)
    if (validated.type !== 'dimension') {
      throw new Error('Expected transformed dimension data')
    }
    this.applyDimensionData(validated)
    return this
  }

  private updateDimension(update: Partial<Record<string, unknown>>): void {
    const data = validateEntity({ ...this.toObject(), ...update })
    if (data.type !== 'dimension') {
      throw new Error('Expected dimension entity data')
    }
    this.applyDimensionData(data)
  }

  private applyDimensionData(data: CadDimensionData): void {
    const style =
      this._dimensionStyleId === data.dimensionStyleId
        ? this._dimensionStyle
        : undefined
    const rotation =
      data.dimensionType === 'linear' ? normalizeDegrees(data.rotation ?? 0) : 0
    const resolved = resolveCadDimensionStyle(
      data.dimensionType === 'linear' ? { ...data, rotation } : data,
      style,
    )
    this.syncElement(resolved)
    this._start = [data.start[0], data.start[1]]
    this._end = [data.end[0], data.end[1]]
    this._center =
      data.dimensionType === 'angular'
        ? [data.center[0], data.center[1]]
        : undefined
    this._dimensionLinePoint =
      data.dimensionType === 'angular'
        ? undefined
        : [data.dimensionLinePoint[0], data.dimensionLinePoint[1]]
    this._axis = data.dimensionType === 'linear' ? data.axis : undefined
    this._radius = data.dimensionType === 'angular' ? data.radius : undefined
    this._rotation = rotation
    this._dimensionStyle = style
    this._dimensionStyleId = data.dimensionStyleId
    this._dimOverride = data.dimOverride
    this._textOverride = data.textOverride
    this._textPosition = data.textPosition
    this._textRotation = data.textRotation
  }

  private syncElement(resolved: CadDimensionData): void {
    const layout = getDimensionLayout(resolved)
    this.element.clear()
    this.element.add(lineElement('dimension-line', layout.dimensionLine, false))
    layout.extensionLines.forEach((points, index) => {
      this.element.add(lineElement(`extension-line-${index}`, points, false))
    })
    layout.arrows.forEach((arrow, index) => {
      this.element.add(
        lineElement(`arrow-${index}`, arrow.points, arrow.closed),
      )
    })
    const text = new Text({
      name: 'dimension-text',
      x: layout.text.unrotatedMinX,
      y: layout.text.unrotatedMaxY,
      width: layout.text.width,
      height: layout.text.boxHeight,
      scaleY: -1,
      rotation: layout.text.rotation,
      around: {
        x: layout.text.position[0] - layout.text.unrotatedMinX,
        y: layout.text.unrotatedMaxY - layout.text.position[1],
        type: 'px',
      },
      text: layout.text.value,
      fontSize: layout.text.height,
      lineHeight: layout.text.lineHeight,
      textAlign: 'center',
      verticalAlign: 'middle',
      textWrap: 'none',
    })
    this.element.add(text)
  }
}

function lineElement(
  name: string,
  points: readonly CadPoint[],
  closed: boolean,
): Line {
  return new Line({
    name,
    points: points.flatMap(([x, y]) => [x, y]),
    closed,
  })
}
