import { describe, expect, it } from 'bun:test'
import type { CadEntityData } from '../src/cad/types'
import { nearestTangentTarget } from '../src/cad/workbenchTangentPick'

describe('workbench tangent picking', () => {
  it('picks a polyline closing edge and preserves the pointer side', () => {
    const polyline: CadEntityData = {
      id: 'polyline',
      type: 'polyline',
      points: [
        [0, 0],
        [10, 0],
        [10, 10],
      ],
      closed: true,
    }
    expect(nearestTangentTarget([polyline], [4.8, 5], 0.5)).toEqual({
      type: 'line',
      start: [10, 10],
      end: [0, 0],
      pick: [4.8, 5],
    })
    expect(
      nearestTangentTarget([{ ...polyline, closed: false }], [4.8, 5], 0.5),
    ).toBeUndefined()
  })

  it('selects the closest finite segment, skipping degenerates', () => {
    const line: CadEntityData = {
      id: 'line',
      type: 'line',
      start: [0, 0],
      end: [10, 0],
    }
    const degenerate: CadEntityData = { ...line, end: line.start }
    const farther: CadEntityData = { ...line, start: [0, 0.7], end: [10, 0.7] }
    expect(
      nearestTangentTarget([degenerate, farther, line], [0, 0.1], 1),
    ).toEqual({
      type: 'line',
      start: line.start,
      end: line.end,
      pick: [0, 0.1],
    })
    expect(nearestTangentTarget([line], [12, 0], 1)).toBeUndefined()
  })

  it('qualifies only a nearby circular outline and projects the pick onto it', () => {
    const circle: CadEntityData = {
      id: 'circle',
      type: 'circle',
      center: [0, 0],
      radius: 5,
    }
    expect(nearestTangentTarget([circle], [5.4, 0], 0.5)).toEqual({
      type: 'circle',
      center: [0, 0],
      radius: 5,
      pick: [5, 0],
    })
    expect(nearestTangentTarget([circle], [0, 0], 0.5)).toBeUndefined()
  })

  it('clips arc hits to the rendered sweep and includes nearby endpoints', () => {
    const arc: CadEntityData = {
      id: 'arc',
      type: 'arc',
      center: [0, 0],
      radius: 5,
      startAngle: 270,
      endAngle: 0,
    }
    expect(nearestTangentTarget([arc], [5, 0.2], 0.5)).toEqual({
      type: 'circle',
      center: [0, 0],
      radius: 5,
      pick: [5, 0],
    })
    expect(nearestTangentTarget([arc], [-5, 0], 0.5)).toBeUndefined()
  })
})
