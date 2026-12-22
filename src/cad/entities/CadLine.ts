import { Line } from 'leafer-ui'
import type {
  CadCloneOptions,
  CadLineData,
  CadLineInputData,
  CadMirrorAxis,
  CadPoint,
} from '../types'
import { createCadUuid, readCadCloneOptions } from '../ids'
import {
  applyTransform,
  mirrorMatrix,
  rotationMatrix,
  scalingMatrix,
  translationMatrix,
  type CadTransformMatrix,
} from '../transforms'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'
import { readLeaferPoints, writeLeaferPoints } from './leafer-elements'

export type CadLineProps = Omit<CadLineInputData, 'type'>

export class CadLine extends CadEntity {
  readonly type = 'line' as const
  readonly element: Line

  constructor(props: CadLineProps) {
    const data = validateEntity({ ...props, type: 'line' })
    if (data.type !== 'line') throw new Error('Expected line entity data')
    super(data)
    this.element = new Line({
      points: [data.start[0], data.start[1], data.end[0], data.end[1]],
    })
  }

  get start(): CadPoint {
    return readLeaferPoints(this.element)[0]
  }

  set start(point: CadPoint) {
    writeLeaferPoints(this.element, [point, this.end])
  }

  get end(): CadPoint {
    return readLeaferPoints(this.element)[1]
  }

  set end(point: CadPoint) {
    writeLeaferPoints(this.element, [this.start, point])
  }

  clone(options?: CadCloneOptions): CadLine {
    const resetId = readCadCloneOptions(options, 'Line')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    return new CadLine(data)
  }

  toObject(): CadLineData {
    return {
      ...this.copyBaseData(),
      type: 'line',
      start: [this.start[0], this.start[1]],
      end: [this.end[0], this.end[1]],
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
    writeLeaferPoints(this.element, [
      applyTransform(matrix, this.start),
      applyTransform(matrix, this.end),
    ])
    return this
  }
}
