import { describe, expect, it } from 'bun:test'
import { getArcSweep } from '../src/cad/geometry'
import type {
  CadArcInputData,
  CadEntityInput,
  CadPoint,
} from '../src/cad/types'
import { createCadArcMode } from '../src/cad/workbenchCreateArcModes'

function requireArc(result: CadEntityInput | undefined): CadArcInputData {
  if (result?.type !== 'arc' || !('center' in result)) {
    throw new Error('Expected arc')
  }
  return result
}

function pointAt(arc: CadArcInputData, degrees: number): CadPoint {
  const angle = (degrees * Math.PI) / 180
  return [
    arc.center[0] + arc.radius * Math.cos(angle),
    arc.center[1] + arc.radius * Math.sin(angle),
  ]
}

function expectPoint(actual: CadPoint, expected: CadPoint): void {
  expect(actual[0]).toBeCloseTo(expected[0], 9)
  expect(actual[1]).toBeCloseTo(expected[1], 9)
}

function expectTraversal(
  arc: CadArcInputData,
  start: CadPoint,
  end: CadPoint,
  signedSweep: number,
): void {
  expect(getArcSweep(arc.startAngle, arc.endAngle)).toBeCloseTo(
    Math.abs(signedSweep),
    9,
  )
  expectPoint(pointAt(arc, arc.startAngle), signedSweep > 0 ? start : end)
  expectPoint(pointAt(arc, arc.endAngle), signedSweep > 0 ? end : start)
}

describe('createCadArcMode', () => {
  const center: CadPoint = [3, -2]
  const start: CadPoint = [7, -2]
  const end: CadPoint = [3, 2]

  it('takes the end bearing independent of end pick radius in either center order', () => {
    const endPick: CadPoint = [3, 100]
    const arc = requireArc(
      createCadArcMode('start-center-end', [start, center, endPick]),
    )
    expect(arc.center).toEqual(center)
    expect(arc.center).not.toBe(center)
    expect(arc.radius).toBe(4)
    expectTraversal(arc, start, end, 90)
    expect(
      createCadArcMode('center-start-end', [center, start, endPick]),
    ).toEqual(arc)
    expectTraversal(
      requireArc(
        createCadArcMode('center-start-end', [center, start, [3, -3]]),
      ),
      start,
      [3, -6],
      270,
    )
  })

  it('uses signed included angles in either center order', () => {
    const positive = requireArc(
      createCadArcMode('start-center-angle', [start, center], 90),
    )
    expectTraversal(positive, start, end, 90)
    expect(createCadArcMode('center-start-angle', [center, start], 90)).toEqual(
      positive,
    )
    const negative = requireArc(
      createCadArcMode('center-start-angle', [center, start], -90),
    )
    expectTraversal(negative, start, [3, -6], -90)
    expect(
      createCadArcMode('start-center-angle', [start, center], -90),
    ).toEqual(negative)
  })

  it('uses chord length, not curve length, and selects a major arc for a negative chord', () => {
    const chord = Math.hypot(4, 4)
    for (const signedChord of [chord, -chord, 8, -8]) {
      const arc = requireArc(
        createCadArcMode('start-center-length', [start, center], signedChord),
      )
      const [last, sweep]: [CadPoint, number] =
        Math.abs(signedChord) === 8
          ? [[-1, -2], 180]
          : signedChord > 0
            ? [end, 90]
            : [[3, -6], 270]
      expectTraversal(arc, start, last, sweep)
      expect(
        createCadArcMode('center-start-length', [center, start], signedChord),
      ).toEqual(arc)
    }
  })

  it('finds the center for signed minor, major, and semicircle sweeps between two endpoints', () => {
    for (const sweep of [45, -45, 180, -180, 270, -270]) {
      expectTraversal(
        requireArc(createCadArcMode('start-end-angle', [start, end], sweep)),
        start,
        end,
        sweep,
      )
    }
  })

  it('uses signed radii to select the minor or major arc between two endpoints', () => {
    const minor = requireArc(
      createCadArcMode('start-end-radius', [start, end], 4),
    )
    expectPoint(minor.center, center)
    expectTraversal(minor, start, end, 90)
    const major = requireArc(
      createCadArcMode('start-end-radius', [start, end], -4),
    )
    expectPoint(major.center, [7, 2])
    expectTraversal(major, start, end, 270)
    const halfChord = Math.hypot(4, 4) / 2
    expectTraversal(
      requireArc(createCadArcMode('start-end-radius', [start, end], halfChord)),
      start,
      end,
      180,
    )
  })

  it('measures the direction pick from the start and follows forward tangents', () => {
    for (const [tangent, sweep, expectedCenter] of [
      [[0, 2], 90, center],
      [[0, -2], -270, center],
      [[-2, 0], -90, [7, 2]],
      [[2, 0], 270, [7, 2]],
    ] satisfies [CadPoint, number, CadPoint][]) {
      const pick: CadPoint = [start[0] + tangent[0], start[1] + tangent[1]]
      const arc = requireArc(
        createCadArcMode('start-end-direction', [start, end, pick]),
      )
      expectPoint(arc.center, expectedCenter)
      expectTraversal(arc, start, end, sweep)
      expect(
        createCadArcMode('continue', [end], undefined, {
          point: start,
          direction: tangent,
        }),
      ).toEqual(arc)
    }
  })

  it('rejects incomplete, excess, nonfinite, and geometrically impossible inputs', () => {
    expect(
      createCadArcMode('start-center-end', [start, center]),
    ).toBeUndefined()
    expect(
      createCadArcMode('start-center-end', [start, center, start]),
    ).toBeUndefined()
    expect(
      createCadArcMode('start-center-end', [start, center, center]),
    ).toBeUndefined()
    expect(
      createCadArcMode('start-center-end', [start, center, [0, Infinity]]),
    ).toBeUndefined()
    expect(
      createCadArcMode('center-start-angle', [start, start], 45),
    ).toBeUndefined()
    expect(
      createCadArcMode('center-start-angle', [center, start, end], 45),
    ).toBeUndefined()
    for (const invalidAngle of [undefined, 0, -360, 361, Infinity, NaN]) {
      expect(
        createCadArcMode('center-start-angle', [center, start], invalidAngle),
      ).toBeUndefined()
      expect(
        createCadArcMode('start-end-angle', [start, end], invalidAngle),
      ).toBeUndefined()
    }
    for (const length of [0, -9, 9]) {
      expect(
        createCadArcMode('center-start-length', [center, start], length),
      ).toBeUndefined()
    }
    for (const radius of [0, -2, 2]) {
      expect(
        createCadArcMode('start-end-radius', [start, end], radius),
      ).toBeUndefined()
    }
    expect(
      createCadArcMode('start-end-radius', [start, start], 4),
    ).toBeUndefined()
    expect(
      createCadArcMode('start-end-direction', [start, end, start]),
    ).toBeUndefined()
    expect(
      createCadArcMode('start-end-direction', [start, end, end]),
    ).toBeUndefined()
    expect(createCadArcMode('continue', [end])).toBeUndefined()
    expect(
      createCadArcMode('continue', [end], undefined, {
        point: start,
        direction: [0, 0],
      }),
    ).toBeUndefined()
  })
})
