import type {
  CadCloneOptions,
  CadMirrorAxis,
  CadPoint,
  CadPolylineData,
  CadPolylineInputData,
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

export type CadPolylineProps = Omit<CadPolylineInputData, 'type'>

export class CadPolyline extends CadEntity {
  readonly type = 'polyline' as const
  points: CadPoint[]
  closed: boolean

  constructor(props: CadPolylineProps) {
    const data = validateEntity({ ...props, type: 'polyline' })
    if (data.type !== 'polyline') throw new Error('Expected polyline data')
    super(data)
    this.points = data.points.map(([x, y]) => [x, y])
    this.closed = data.closed ?? false
  }

  clone(options?: CadCloneOptions): CadPolyline {
    const resetId = readCadCloneOptions(options, 'Polyline')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    return new CadPolyline(data)
  }

  toObject(): CadPolylineData {
    return {
      ...this.copyBaseData(),
      type: 'polyline',
      points: this.points.map(([x, y]) => [x, y]),
      closed: this.closed,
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
    const points = this.points.map((point) => applyTransform(matrix, point))
    this.points = points
    return this
  }
}
