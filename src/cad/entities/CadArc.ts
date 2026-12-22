import type {
  CadArcData,
  CadArcInputData,
  CadCloneOptions,
  CadMirrorAxis,
  CadPoint,
} from '../types'
import { createCadUuid, readCadCloneOptions } from '../ids'
import { normalizeDegrees } from '../geometry'
import {
  applyTransform,
  assertRadius,
  mirrorMatrix,
  resolveMirrorAxis,
  rotationMatrix,
  scalingMatrix,
  translationMatrix,
} from '../transforms'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'

export type CadArcProps = Omit<CadArcInputData, 'type'>

export class CadArc extends CadEntity {
  readonly type = 'arc' as const
  center: CadPoint
  radius: number
  /** Start angle in degrees, counter-clockwise from +X. */
  startAngle: number
  /** End angle in degrees, counter-clockwise from +X. */
  endAngle: number

  constructor(props: CadArcProps) {
    const data = validateEntity({ ...props, type: 'arc' })
    if (data.type !== 'arc') throw new Error('Expected arc entity data')
    super(data)
    this.center = [data.center[0], data.center[1]]
    this.radius = data.radius
    this.startAngle = data.startAngle
    this.endAngle = data.endAngle
  }

  clone(options?: CadCloneOptions): CadArc {
    const resetId = readCadCloneOptions(options, 'Arc')
    const data = this.toObject()
    if (resetId) data.id = createCadUuid(undefined, data.id)
    return new CadArc(data)
  }

  toObject(): CadArcData {
    return {
      ...this.copyBaseData(),
      type: 'arc',
      center: [this.center[0], this.center[1]],
      radius: this.radius,
      startAngle: this.startAngle,
      endAngle: this.endAngle,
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
    this.center = center
    this.startAngle = normalizeDegrees(this.startAngle + angle)
    this.endAngle = normalizeDegrees(this.endAngle + angle)
    return this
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
    const matrix = mirrorMatrix(axis)
    const { angle } = resolveMirrorAxis(axis)
    const center = applyTransform(matrix, this.center)
    if (
      normalizeDegrees(this.startAngle) === normalizeDegrees(this.endAngle)
    ) {
      this.center = center
      return this
    }
    // Reflecting reverses winding. Swap the reflected endpoints so the arc
    // still describes the same point set while remaining counter-clockwise.
    const startAngle = normalizeDegrees(2 * angle - this.endAngle)
    const endAngle = normalizeDegrees(2 * angle - this.startAngle)
    this.center = center
    this.startAngle = startAngle
    this.endAngle = endAngle
    return this
  }

}
