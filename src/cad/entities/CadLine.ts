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

export type CadLineProps = Omit<CadLineInputData, 'type'>

export class CadLine extends CadEntity {
  readonly type = 'line' as const
  start: CadPoint
  end: CadPoint

  constructor(props: CadLineProps) {
    const data = validateEntity({ ...props, type: 'line' })
    if (data.type !== 'line') throw new Error('Expected line entity data')
    super(data)
    this.start = [data.start[0], data.start[1]]
    this.end = [data.end[0], data.end[1]]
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
    return this.applyMatrix(translationMatrix(dx, dy))
  }

  rotate(angle: number, origin?: CadPoint): this {
    return this.applyMatrix(rotationMatrix(angle, origin))
  }

  scale(factor: number, origin?: CadPoint): this {
    return this.applyMatrix(scalingMatrix(factor, origin))
  }

  mirror(axis: CadMirrorAxis): this {
    return this.applyMatrix(mirrorMatrix(axis))
  }

  private applyMatrix(matrix: CadTransformMatrix): this {
    const start = applyTransform(matrix, this.start)
    const end = applyTransform(matrix, this.end)
    this.start = start
    this.end = end
    return this
  }
}
