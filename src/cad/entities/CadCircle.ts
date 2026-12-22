import { Ellipse } from 'leafer-ui'
import type {
  CadCircleData,
  CadCircleInputData,
  CadCloneOptions,
  CadMirrorAxis,
  CadPoint,
} from '../types'
import { createCadUuid, readCadCloneOptions } from '../ids'
import {
  applyTransform,
  assertRadius,
  mirrorMatrix,
  readSimilarityTransform,
  rotationMatrix,
  scalingMatrix,
  translationMatrix,
  type CadTransformMatrix,
} from '../transforms'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'

export type CadCircleProps = Omit<CadCircleInputData, 'type'>

export class CadCircle extends CadEntity {
  readonly type = 'circle' as const
  readonly element: Ellipse

  constructor(props: CadCircleProps) {
    const data = validateEntity({ ...props, type: 'circle' })
    if (data.type !== 'circle') throw new Error('Expected circle entity data')
    super(data)
    this.element = new Ellipse({
      x: data.center[0] - data.radius,
      y: data.center[1] - data.radius,
      width: data.radius * 2,
      height: data.radius * 2,
      origin: 'center',
    })
  }

  get center(): CadPoint {
    return [
      Number(this.element.x) + Number(this.element.width) / 2,
      Number(this.element.y) + Number(this.element.height) / 2,
    ]
  }

  set center(point: CadPoint) {
    const radius = this.radius
    this.element.set({
      x: point[0] - radius,
      y: point[1] - radius,
    })
  }

  get radius(): number {
    return Number(this.element.width) / 2
  }

  set radius(value: number) {
    const center = this.center
    this.element.set({
      x: center[0] - value,
      y: center[1] - value,
      width: value * 2,
      height: value * 2,
    })
  }

  clone(options?: CadCloneOptions): CadCircle {
    const resetId = readCadCloneOptions(options, 'Circle')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    return new CadCircle(data)
  }

  toObject(): CadCircleData {
    return {
      ...this.copyBaseData(),
      type: 'circle',
      center: [this.center[0], this.center[1]],
      radius: this.radius,
    }
  }

  translate(dx: number, dy: number): this {
    const matrix = translationMatrix(dx, dy)
    this.center = applyTransform(matrix, this.center)
    return this
  }

  rotate(angle: number, origin?: CadPoint): this {
    return this.applyMatrix(rotationMatrix(angle, origin))
  }

  scale(factor: number, origin?: CadPoint): this {
    const matrix = scalingMatrix(factor, origin)
    const center = applyTransform(matrix, this.center)
    const radius = assertRadius(this.radius * factor)
    this.center = center
    this.radius = radius
    return this
  }

  mirror(axis: CadMirrorAxis): this {
    return this.applyMatrix(mirrorMatrix(axis))
  }

  protected applyTransformMatrix(matrix: CadTransformMatrix): this {
    const similarity = readSimilarityTransform(matrix)
    if (similarity === undefined) {
      throw new RangeError(
        'circle transforms must use a uniform scale, rotation, or reflection',
      )
    }
    const center = applyTransform(matrix, this.center)
    const radius = assertRadius(this.radius * similarity.scale)
    this.element.set({
      x: center[0] - radius,
      y: center[1] - radius,
      width: radius * 2,
      height: radius * 2,
    })
    return this
  }

  private applyMatrix(matrix: CadTransformMatrix): this {
    this.center = applyTransform(matrix, this.center)
    return this
  }
}
