import { Ellipse } from 'leafer-ui'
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
  readSimilarityTransform,
  resolveMirrorAxis,
  rotationMatrix,
  scalingMatrix,
  translationMatrix,
  type CadTransformMatrix,
} from '../transforms'
import { validateEntity } from '../validators'
import { CadEntity } from './CadEntity'

export type CadArcProps = Omit<CadArcInputData, 'type'>

export class CadArc extends CadEntity {
  readonly type = 'arc' as const
  readonly element: Ellipse
  private _startAngle: number
  private _endAngle: number

  constructor(props: CadArcProps) {
    const data = validateEntity({ ...props, type: 'arc' })
    if (data.type !== 'arc') throw new Error('Expected arc entity data')
    super(data)
    this._startAngle = data.startAngle
    this._endAngle = data.endAngle
    this.element = new Ellipse({
      x: data.center[0] - data.radius,
      y: data.center[1] - data.radius,
      width: data.radius * 2,
      height: data.radius * 2,
      ...this.getRenderAngles(),
      origin: 'center',
      // Leafer closes ellipse paths by default, which turns an arc into a
      // pie slice with two radii. Arc entities only draw the curve itself.
      closed: false,
    })
  }

  /**
   * Leafer treats equal start/end angles as an empty path, and treats any
   * other pair as an open arc only when `closed` is false. CAD arcs use equal
   * angles to mean a full circle, so expand that case to a 360-degree sweep.
   */
  private getRenderAngles(): { startAngle: number; endAngle: number } {
    const startAngle = this._startAngle
    const endAngle = this._endAngle
    return normalizeDegrees(startAngle) === normalizeDegrees(endAngle)
      ? { startAngle, endAngle: startAngle + 360 }
      : { startAngle, endAngle }
  }

  private syncElementAngles(): void {
    this.element.set(this.getRenderAngles())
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

  /** Start angle in degrees, counter-clockwise from +X. */
  get startAngle(): number {
    return this._startAngle
  }

  set startAngle(value: number) {
    this._startAngle = value
    this.syncElementAngles()
  }

  /** End angle in degrees, counter-clockwise from +X. */
  get endAngle(): number {
    return this._endAngle
  }

  set endAngle(value: number) {
    this._endAngle = value
    this.syncElementAngles()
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
    if (normalizeDegrees(this.startAngle) === normalizeDegrees(this.endAngle)) {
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

  protected applyTransformMatrix(matrix: CadTransformMatrix): this {
    const similarity = readSimilarityTransform(matrix)
    if (similarity === undefined) {
      throw new RangeError(
        'arc transforms must use a uniform scale, rotation, or reflection',
      )
    }
    const center = applyTransform(matrix, this.center)
    const radius = assertRadius(this.radius * similarity.scale)
    let startAngle = this.startAngle
    let endAngle = this.endAngle
    if (similarity.reflected) {
      if (normalizeDegrees(startAngle) !== normalizeDegrees(endAngle)) {
        const reflectedStart = normalizeDegrees(
          2 * similarity.reflectionAxis - endAngle,
        )
        const reflectedEnd = normalizeDegrees(
          2 * similarity.reflectionAxis - startAngle,
        )
        startAngle = reflectedStart
        endAngle = reflectedEnd
      }
    } else {
      startAngle = normalizeDegrees(startAngle + similarity.rotation)
      endAngle = normalizeDegrees(endAngle + similarity.rotation)
    }
    this._startAngle = startAngle
    this._endAngle = endAngle
    this.element.set({
      x: center[0] - radius,
      y: center[1] - radius,
      width: radius * 2,
      height: radius * 2,
      ...this.getRenderAngles(),
    })
    return this
  }
}
