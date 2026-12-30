import { createCadEntity } from './entities/factory'
import { CadEntityError } from './errors'
import { translateEntityData } from './grips'
import type { CadEntityData, CadPoint } from './types'
import { validateEntity } from './validators'

export type CadModifyTransform = 'move' | 'copy' | 'rotate' | 'mirror'

/**
 * Computes a preview or edit from the original entity data. IDs are preserved;
 * the caller decides whether to replace the original or insert a new entity.
 * Rotation is counter-clockwise in degrees, defaulting to the direction from
 * `base` to `end` measured from the CAD +X axis.
 */
export function transformCadEntity(
  tool: CadModifyTransform,
  entity: CadEntityData,
  base: CadPoint,
  end: CadPoint,
  angle?: number,
): CadEntityData | undefined {
  if (!base.every(Number.isFinite) || !end.every(Number.isFinite)) return
  const dx = end[0] - base[0]
  const dy = end[1] - base[1]
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return

  try {
    if (tool === 'move' || tool === 'copy') {
      return validateEntity(translateEntityData(entity, dx, dy))
    }

    const explicitAngle = tool === 'rotate' ? angle : undefined
    if (explicitAngle === undefined && dx === 0 && dy === 0) return
    const direction = explicitAngle ?? (Math.atan2(dy, dx) * 180) / Math.PI
    if (!Number.isFinite(direction)) return

    // Reuse the entities' geometry rules on a detached instance, including
    // arc winding, ellipse orientation, and dimension/text geometry.
    const transformed = createCadEntity(entity)
    if (tool === 'rotate') transformed.rotate(direction % 360, base)
    else transformed.mirror({ point: base, angle: direction })
    return transformed.toObject()
  } catch (error) {
    // A cursor position may move valid geometry outside the coordinate range.
    if (!(error instanceof RangeError || error instanceof CadEntityError)) {
      throw error
    }
    return undefined
  }
}
