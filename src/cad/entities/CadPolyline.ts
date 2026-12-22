import { Line } from 'leafer-ui'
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
import { readLeaferPoints, writeLeaferPoints } from './leafer-elements'

export type CadPolylineProps = Omit<CadPolylineInputData, 'type'>

export class CadPolyline extends CadEntity {
  readonly type = 'polyline' as const
  readonly element: Line

  constructor(props: CadPolylineProps) {
    const data = validateEntity({ ...props, type: 'polyline' })
    if (data.type !== 'polyline') throw new Error('Expected polyline data')
    super(data)
    this.element = new Line({
      points: data.points.flatMap(([x, y]) => [x, y]),
      closed: data.closed ?? false,
    })
  }

  get points(): CadPoint[] {
    return readLeaferPoints(this.element).map(([x, y]) => [x, y])
  }

  set points(points: CadPoint[]) {
    writeLeaferPoints(this.element, points)
  }

  get closed(): boolean {
    return this.element.closed === true
  }

  set closed(value: boolean) {
    this.element.closed = value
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
    const points = this.points.map((point) => applyTransform(matrix, point))
    writeLeaferPoints(this.element, points)
    return this
  }
}
