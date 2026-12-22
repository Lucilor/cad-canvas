import { Ellipse } from 'leafer-ui'
import type {
  CadCloneOptions,
  CadEllipseData,
  CadEllipseInputData,
  CadMirrorAxis,
  CadPoint,
} from '../types'
import { createCadUuid, readCadCloneOptions } from '../ids'
import {
  applyTransform,
  assertRadius,
  mirrorMatrix,
  mirrorDirection,
  normalizeEllipseRotation,
  resolveMirrorAxis,
  rotationMatrix,
  scalingMatrix,
  transformEllipseShape,
  translationMatrix,
  type CadTransformMatrix,
} from '../transforms'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'

export type CadEllipseProps = Omit<CadEllipseInputData, 'type'>

export class CadEllipse extends CadEntity {
  readonly type = 'ellipse' as const
  readonly element: Ellipse

  constructor(props: CadEllipseProps) {
    const data = validateEntity({ ...props, type: 'ellipse' })
    if (data.type !== 'ellipse') throw new Error('Expected ellipse entity data')
    super(data)
    this.element = new Ellipse({
      x: data.center[0] - data.radiusX,
      y: data.center[1] - data.radiusY,
      width: data.radiusX * 2,
      height: data.radiusY * 2,
      rotation: normalizeEllipseRotation(data.rotation ?? 0),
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
    const radiusX = this.radiusX
    const radiusY = this.radiusY
    this.element.set({
      x: point[0] - radiusX,
      y: point[1] - radiusY,
    })
  }

  get radiusX(): number {
    return Number(this.element.width) / 2
  }

  set radiusX(value: number) {
    const center = this.center
    this.element.set({
      x: center[0] - value,
      width: value * 2,
    })
  }

  get radiusY(): number {
    return Number(this.element.height) / 2
  }

  set radiusY(value: number) {
    const center = this.center
    this.element.set({
      y: center[1] - value,
      height: value * 2,
    })
  }

  /** Rotation of the major-axis frame, in degrees counter-clockwise from +X. */
  get rotation(): number {
    return normalizeEllipseRotation(Number(this.element.rotation ?? 0))
  }

  set rotation(angle: number) {
    this.element.rotation = normalizeEllipseRotation(angle)
  }

  clone(options?: CadCloneOptions): CadEllipse {
    const resetId = readCadCloneOptions(options, 'Ellipse')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    return new CadEllipse(data)
  }

  toObject(): CadEllipseData {
    return {
      ...this.copyBaseData(),
      type: 'ellipse',
      center: [this.center[0], this.center[1]],
      radiusX: this.radiusX,
      radiusY: this.radiusY,
      rotation: this.rotation,
    }
  }

  translate(dx: number, dy: number): this {
    const matrix = translationMatrix(dx, dy)
    this.center = applyTransform(matrix, this.center)
    return this
  }

  rotate(angle: number, origin?: CadPoint): this {
    const matrix = rotationMatrix(angle, origin)
    const center = applyTransform(matrix, this.center)
    const rotation = normalizeEllipseRotation(this.rotation + angle)
    this.center = center
    this.rotation = rotation
    return this
  }

  scale(factor: number, origin?: CadPoint): this {
    const matrix = scalingMatrix(factor, origin)
    const center = applyTransform(matrix, this.center)
    const radiusX = assertRadius(this.radiusX * factor, 'radiusX')
    const radiusY = assertRadius(this.radiusY * factor, 'radiusY')
    this.center = center
    this.radiusX = radiusX
    this.radiusY = radiusY
    return this
  }

  mirror(axis: CadMirrorAxis): this {
    const matrix = mirrorMatrix(axis)
    const { angle } = resolveMirrorAxis(axis)
    const center = applyTransform(matrix, this.center)
    const rotation = normalizeEllipseRotation(
      mirrorDirection(this.rotation, angle),
    )
    this.center = center
    this.rotation = rotation
    return this
  }

  protected applyTransformMatrix(matrix: CadTransformMatrix): this {
    const center = applyTransform(matrix, this.center)
    const shape = transformEllipseShape(
      this.radiusX,
      this.radiusY,
      this.rotation,
      matrix,
    )
    this.element.set({
      x: center[0] - shape.radiusX,
      y: center[1] - shape.radiusY,
      width: shape.radiusX * 2,
      height: shape.radiusY * 2,
      rotation: shape.rotation,
    })
    return this
  }
}
