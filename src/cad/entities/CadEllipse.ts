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
  translationMatrix,
} from '../transforms'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'

export type CadEllipseProps = Omit<CadEllipseInputData, 'type'>

export class CadEllipse extends CadEntity {
  readonly type = 'ellipse' as const
  center: CadPoint
  radiusX: number
  radiusY: number
  private rotationValue: number

  constructor(props: CadEllipseProps) {
    const data = validateEntity({ ...props, type: 'ellipse' })
    if (data.type !== 'ellipse') throw new Error('Expected ellipse entity data')
    super(data)
    this.center = [data.center[0], data.center[1]]
    this.radiusX = data.radiusX
    this.radiusY = data.radiusY
    this.rotationValue = normalizeEllipseRotation(data.rotation ?? 0)
  }

  /** Rotation of the major-axis frame, in degrees counter-clockwise from +X. */
  get rotation(): number {
    return this.rotationValue
  }

  set rotation(angle: number) {
    this.rotationValue = normalizeEllipseRotation(angle)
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
      rotation: this.rotationValue,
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
    const rotation = normalizeEllipseRotation(this.rotationValue + angle)
    this.center = center
    this.rotationValue = rotation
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
      mirrorDirection(this.rotationValue, angle),
    )
    this.center = center
    this.rotationValue = rotation
    return this
  }
}
