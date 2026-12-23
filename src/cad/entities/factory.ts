import type { CadEntityData, CadEntityInput } from '../types'
import { CadEntityError } from '../errors'
import { validateEntity } from '../validators'
import { CadArc } from './CadArc'
import { CadCircle } from './CadCircle'
import { CadDimension } from './CadDimension'
import { CadEllipse } from './CadEllipse'
import { CadEntity } from './CadEntity'
import { CadLine } from './CadLine'
import { CadMText } from './CadMText'
import { CadPolyline } from './CadPolyline'
import { CadSpline } from './CadSpline'

function instantiate(data: CadEntityData): CadEntity {
  switch (data.type) {
    case 'line':
      return new CadLine(data)
    case 'polyline':
      return new CadPolyline(data)
    case 'spline':
      return new CadSpline(data)
    case 'circle':
      return new CadCircle(data)
    case 'arc':
      return new CadArc(data)
    case 'ellipse':
      return new CadEllipse(data)
    case 'mtext':
      return new CadMText(data)
    case 'dimension':
      return new CadDimension(data)
  }
}

/** Creates a validated entity instance from plain data or another instance. */
export function createCadEntity(input: CadEntityInput): CadEntity {
  if (input instanceof CadEntity) return input.clone()
  return instantiate(validateEntity(input))
}

/**
 * Creates validated entity instances while rejecting invalid and duplicate ids.
 * Instances and plain data can be mixed in the same input array.
 */
export function createCadEntities(input: readonly CadEntityInput[]): CadEntity[]
export function createCadEntities(input: unknown): CadEntity[]
export function createCadEntities(input: unknown): CadEntity[] {
  if (!Array.isArray(input)) {
    throw new TypeError('Invalid CadCanvas entities: expected an array')
  }

  const seen = new Set<string>()
  return (input as readonly CadEntityInput[]).map((item) => {
    if (item instanceof CadEntity) {
      if (seen.has(item.id)) {
        throw new CadEntityError(item.id, `duplicate entity id "${item.id}"`)
      }
      seen.add(item.id)
      return item.clone()
    }
    return instantiate(validateEntity(item, seen))
  })
}
