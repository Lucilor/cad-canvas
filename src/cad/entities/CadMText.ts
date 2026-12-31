import { Text } from 'leafer-ui'
import type {
  CadCloneOptions,
  CadMTextAlign,
  CadMTextData,
  CadMTextInputData,
  CadMirrorAxis,
  CadPoint,
} from '../types'
import {
  applyTransform,
  assertRadius,
  mirrorDirection,
  mirrorMatrix,
  readSimilarityTransform,
  resolveMirrorAxis,
  rotationMatrix,
  scalingMatrix,
  translationMatrix,
  type CadTransformMatrix,
} from '../transforms'
import { getMTextLayout, normalizeDegrees } from '../geometry'
import { createCadUuid, readCadCloneOptions } from '../ids'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'

export type CadMTextProps = Omit<CadMTextInputData, 'type'>

export class CadMText extends CadEntity {
  readonly type = 'mtext' as const
  readonly element: Text
  private _position: CadPoint
  private _text: string
  private _height: number
  private _width: number | undefined
  private _rotation: number
  private _align: CadMTextAlign
  private _anchor: CadPoint | undefined
  private _fontFamily: string | undefined
  private _lineHeight: number

  constructor(props: CadMTextProps) {
    const data = validateEntity({ ...props, type: 'mtext' })
    if (data.type !== 'mtext') throw new Error('Expected mtext entity data')
    super(data)
    this._position = [data.position[0], data.position[1]]
    this._text = data.text
    this._height = data.height
    this._width = data.width
    this._rotation = normalizeDegrees(data.rotation ?? 0)
    this._align = data.align ?? 'top-left'
    this._anchor = data.anchor
    this._fontFamily = data.fontFamily
    this._lineHeight = data.lineHeight ?? 1.2
    this.element = new Text()
    this.syncElement()
  }

  get position(): CadPoint {
    return [this._position[0], this._position[1]]
  }

  set position(value: CadPoint) {
    const data = this.validateUpdate({ position: value })
    this._position = [data.position[0], data.position[1]]
    this.syncElement()
  }

  get text(): string {
    return this._text
  }

  set text(value: string) {
    const data = this.validateUpdate({ text: value })
    this._text = data.text
    this.syncElement()
  }

  get height(): number {
    return this._height
  }

  set height(value: number) {
    const data = this.validateUpdate({ height: value })
    this._height = data.height
    this.syncElement()
  }

  get width(): number | undefined {
    return this._width
  }

  set width(value: number | undefined) {
    const data = this.validateUpdate({ width: value })
    this._width = data.width
    this.syncElement()
  }

  get rotation(): number {
    return this._rotation
  }

  set rotation(value: number) {
    const data = this.validateUpdate({ rotation: value })
    this._rotation = normalizeDegrees(data.rotation ?? 0)
    this.syncElement()
  }

  get align(): CadMTextAlign {
    return this._align
  }

  set align(value: CadMTextAlign) {
    const data = this.validateUpdate({ align: value })
    this._align = data.align ?? 'top-left'
    this.syncElement()
  }

  get anchor(): CadPoint | undefined {
    return this._anchor && [...this._anchor]
  }

  set anchor(value: CadPoint | undefined) {
    const data = this.validateUpdate({ anchor: value })
    this._anchor = data.anchor
    this.syncElement()
  }

  get fontFamily(): string | undefined {
    return this._fontFamily
  }

  set fontFamily(value: string | undefined) {
    const data = this.validateUpdate({ fontFamily: value })
    this._fontFamily = data.fontFamily
    this.syncElement()
  }

  get lineHeight(): number {
    return this._lineHeight
  }

  set lineHeight(value: number) {
    const data = this.validateUpdate({ lineHeight: value })
    this._lineHeight = data.lineHeight ?? 1.2
    this.syncElement()
  }

  clone(options?: CadCloneOptions): CadMText {
    const resetId = readCadCloneOptions(options, 'MText')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    return new CadMText(data)
  }

  toObject(): CadMTextData {
    return {
      ...this.copyBaseData(),
      type: 'mtext',
      position: this.position,
      text: this._text,
      height: this._height,
      ...(this._width === undefined ? {} : { width: this._width }),
      rotation: this._rotation,
      align: this._align,
      ...(this._anchor === undefined ? {} : { anchor: this.anchor }),
      ...(this._fontFamily === undefined
        ? {}
        : { fontFamily: this._fontFamily }),
      lineHeight: this._lineHeight,
    }
  }

  translate(dx: number, dy: number): this {
    const matrix = translationMatrix(dx, dy)
    this._position = applyTransform(matrix, this._position)
    this.syncElement()
    return this
  }

  rotate(angle: number, origin?: CadPoint): this {
    const matrix = rotationMatrix(angle, origin)
    const similarity = readSimilarityTransform(matrix)
    if (similarity === undefined) {
      throw new RangeError('mtext rotation must use a similarity transform')
    }
    this._position = applyTransform(matrix, this._position)
    this._rotation = normalizeDegrees(this._rotation + similarity.rotation)
    this.syncElement()
    return this
  }

  scale(factor: number, origin?: CadPoint): this {
    const matrix = scalingMatrix(factor, origin)
    const position = applyTransform(matrix, this._position)
    const height = assertRadius(this._height * factor, 'height')
    const width =
      this._width === undefined
        ? undefined
        : assertRadius(this._width * factor, 'width')
    this._position = position
    this._height = height
    this._width = width
    this.syncElement()
    return this
  }

  mirror(axis: CadMirrorAxis): this {
    const matrix = mirrorMatrix(axis)
    const { angle } = resolveMirrorAxis(axis)
    this._position = applyTransform(matrix, this._position)
    this._rotation = normalizeDegrees(mirrorDirection(this._rotation, angle))
    this.syncElement()
    return this
  }

  protected applyTransformMatrix(matrix: CadTransformMatrix): this {
    const similarity = readSimilarityTransform(matrix)
    if (similarity === undefined) {
      throw new RangeError(
        'mtext transforms must use a uniform scale, rotation, or reflection',
      )
    }
    const position = applyTransform(matrix, this._position)
    const height = assertRadius(this._height * similarity.scale, 'height')
    const width =
      this._width === undefined
        ? undefined
        : assertRadius(this._width * similarity.scale, 'width')
    const rotation = normalizeDegrees(
      similarity.reflected
        ? 2 * similarity.reflectionAxis - this._rotation
        : this._rotation + similarity.rotation,
    )
    this._position = position
    this._height = height
    this._width = width
    this._rotation = rotation
    this.syncElement()
    return this
  }

  private validateUpdate(update: Partial<CadMTextInputData>): CadMTextData {
    const data = validateEntity({ ...this.toObject(), ...update })
    if (data.type !== 'mtext') throw new Error('Expected mtext entity data')
    return data
  }

  private syncElement(): void {
    const layout = getMTextLayout(this.toObject())
    const horizontal = this._align.split('-')[1]
    const vertical = this._align.split('-')[0]
    const textAlign =
      horizontal === 'center'
        ? 'center'
        : horizontal === 'right'
          ? 'right'
          : 'left'
    const verticalAlign =
      vertical === 'middle'
        ? 'middle'
        : vertical === 'bottom'
          ? 'bottom'
          : 'top'

    this.element.set({
      x: layout.unrotatedMinX,
      y: layout.unrotatedMaxY,
      width: layout.width,
      height: layout.height,
      scaleY: -1,
      rotation: this._rotation,
      around: {
        x: this._position[0] - layout.unrotatedMinX,
        y: layout.unrotatedMaxY - this._position[1],
        type: 'px',
      },
      text: this._text,
      fontSize: this._height,
      fontFamily: this._fontFamily,
      lineHeight: this._height * this._lineHeight,
      textAlign,
      verticalAlign,
      textWrap: this._width === undefined ? 'none' : 'normal',
    })
  }
}
