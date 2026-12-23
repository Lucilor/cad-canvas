import { Path } from 'leafer-ui'
import type {
  CadCloneOptions,
  CadMirrorAxis,
  CadPoint,
  CadSplineData,
  CadSplineInputData,
} from '../types'
import { buildSplinePathData } from '../geometry'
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

export type CadSplineProps = Omit<CadSplineInputData, 'type'>

/**
 * A smooth curve interpolating every point in `points` with cubic segments.
 * Open splines end at the first and last points; closed splines join smoothly.
 */
export class CadSpline extends CadEntity {
  readonly type = 'spline' as const
  readonly element: Path
  private _points: CadPoint[]
  private _closed: boolean

  constructor(props: CadSplineProps) {
    const data = validateEntity({ ...props, type: 'spline' })
    if (data.type !== 'spline') throw new Error('Expected spline data')
    super(data)
    this._points = data.points.map(([x, y]) => [x, y])
    this._closed = data.closed ?? false
    this.element = new Path({
      path: buildSplinePathData(this._points, this._closed),
    })
  }

  get points(): CadPoint[] {
    return this._points.map(([x, y]) => [x, y])
  }

  set points(points: CadPoint[]) {
    this._points = points.map(([x, y]) => [x, y])
    this.syncElementPath()
  }

  get closed(): boolean {
    return this._closed
  }

  set closed(value: boolean) {
    this._closed = value
    this.syncElementPath()
  }

  private syncElementPath(): void {
    this.element.path = buildSplinePathData(this._points, this._closed)
  }

  clone(options?: CadCloneOptions): CadSpline {
    const resetId = readCadCloneOptions(options, 'Spline')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    return new CadSpline(data)
  }

  toObject(): CadSplineData {
    return {
      ...this.copyBaseData(),
      type: 'spline',
      points: this.points,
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
    this._points = this._points.map((point) => applyTransform(matrix, point))
    this.syncElementPath()
    return this
  }
}
