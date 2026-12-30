import { expect, test } from 'bun:test'
import type { CadEntityData } from '../src/cad/types'
import { transformCadEntity } from '../src/cad/workbenchModifyTransform'

const line = {
  id: 'line',
  type: 'line',
  start: [2, 1],
  end: [4, 1],
  layer: 'Walls',
  properties: { tag: 'original' },
} satisfies CadEntityData

test('move and copy apply the base-to-end displacement without changing identity', () => {
  for (const tool of ['move', 'copy'] as const) {
    expect(transformCadEntity(tool, line, [10, -4], [6, 3])).toMatchObject({
      ...line,
      start: [-2, 8],
      end: [0, 8],
    })
  }
  expect(line.start).toEqual([2, 1])
  expect(line.end).toEqual([4, 1])
})

test('rotate uses a picked direction or explicit signed angle about the supplied pivot', () => {
  expect(transformCadEntity('rotate', line, [1, 1], [1, 3])).toMatchObject({
    ...line,
    start: [1, 2],
    end: [1, 4],
  })
  expect(transformCadEntity('rotate', line, [1, 1], [1, 1], -90)).toMatchObject(
    { start: [1, 0], end: [1, -2] },
  )
})

test('mirror reflects around an offset axis in either direction', () => {
  for (const end of [
    [3, 2],
    [1, 0],
  ] as const) {
    expect(transformCadEntity('mirror', line, [2, 1], [...end])).toMatchObject({
      start: [2, 1],
      end: [2, 3],
    })
  }
})

test('reflecting an arc reverses its endpoints without changing the sweep', () => {
  const arc = {
    id: 'arc',
    type: 'arc',
    center: [2, 3],
    radius: 5,
    startAngle: 300,
    endAngle: 40,
  } satisfies CadEntityData
  expect(transformCadEntity('mirror', arc, [0, 1], [2, 1])).toMatchObject({
    center: [2, -1],
    radius: 5,
    startAngle: 320,
    endAngle: 60,
  })
})

test('point curves and circles preserve their entity-specific geometry', () => {
  for (const type of ['polyline', 'spline'] as const) {
    const points = {
      id: type,
      type,
      points: [
        [0, 1],
        [2, 3],
        [4, 0],
      ],
      closed: true,
    } satisfies CadEntityData
    expect(transformCadEntity('mirror', points, [0, 0], [1, 0])).toMatchObject({
      type,
      closed: true,
      points: [
        [0, -1],
        [2, -3],
        [4, 0],
      ],
    })
  }
  expect(
    transformCadEntity(
      'rotate',
      { id: 'circle', type: 'circle', center: [1, 2], radius: 5 },
      [0, 0],
      [-1, 0],
    ),
  ).toMatchObject({ type: 'circle', center: [-1, -2], radius: 5 })
})

test('ellipse and text orientation follow the transformed frame', () => {
  const ellipse = {
    id: 'ellipse',
    type: 'ellipse',
    center: [5, 2],
    radiusX: 4,
    radiusY: 2,
    rotation: 20,
  } satisfies CadEntityData
  expect(transformCadEntity('mirror', ellipse, [0, 1], [1, 1])).toMatchObject({
    ...ellipse,
    center: [5, 0],
    rotation: -20,
  })
  const text = {
    id: 'text',
    type: 'mtext',
    position: [1, 2],
    text: 'Note',
    height: 4,
    width: 12,
    rotation: 20,
    align: 'middle-right',
  } satisfies CadEntityData
  expect(transformCadEntity('rotate', text, [0, 0], [0, 1])).toMatchObject({
    ...text,
    position: [-2, 1],
    rotation: 110,
  })
})

test('linear dimensions retain their axis and transform definition and text geometry', () => {
  const dimension = {
    id: 'dimension',
    type: 'dimension',
    dimensionType: 'linear',
    axis: 'horizontal',
    start: [0, 0],
    end: [8, 3],
    dimensionLinePoint: [2, 6],
    textPosition: [4, 6],
    textRotation: 20,
    dimOverride: { dimtxt: 8 },
  } satisfies CadEntityData
  expect(transformCadEntity('rotate', dimension, [0, 0], [0, 1])).toMatchObject(
    {
      dimensionType: 'linear',
      axis: 'horizontal',
      rotation: 90,
      start: [0, 0],
      end: [-3, 8],
      dimensionLinePoint: [-6, 2],
      textPosition: [-6, 4],
      textRotation: 110,
      dimOverride: { dimtxt: 8 },
    },
  )
  expect(dimension.textRotation).toBe(20)
})

test('invalid directions or out-of-range geometry return no transform', () => {
  expect(transformCadEntity('mirror', line, [1, 1], [1, 1])).toBeUndefined()
  expect(transformCadEntity('rotate', line, [1, 1], [1, 1])).toBeUndefined()
  expect(
    transformCadEntity('rotate', line, [0, 0], [1, 0], Infinity),
  ).toBeUndefined()
  expect(transformCadEntity('move', line, [0, 0], [NaN, 0])).toBeUndefined()
  expect(transformCadEntity('mirror', line, [1e9, 0], [1e9, 1])).toBeUndefined()
  expect(
    transformCadEntity('copy', line, [-1e308, 0], [1e308, 0]),
  ).toBeUndefined()
})
