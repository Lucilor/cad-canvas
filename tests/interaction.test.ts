import { describe, expect, it } from 'bun:test'

import {
  isFillVisible,
  resolveCadStyle,
  selectionAfterClick,
  selectionAfterDragStart,
  selectionDelta,
} from '../src/cad/interaction'

describe('resolveCadStyle', () => {
  it('resolves defaults and merges layers in cascade order', () => {
    expect(resolveCadStyle([])).toEqual({
      stroke: '#1f2937',
      fill: undefined,
      strokeWidth: 1,
      lineCap: 'butt',
      lineJoin: 'miter',
      opacity: 1,
    })

    const base = { stroke: '#111111', fill: '#222222', strokeWidth: 1 }
    const canvasHover = { strokeWidth: 3, lineCap: 'round' as const }
    const entityHover = { stroke: '#ff0000', opacity: 0.6 }

    expect(resolveCadStyle([base, canvasHover, entityHover])).toEqual({
      stroke: '#ff0000',
      fill: '#222222',
      strokeWidth: 3,
      lineCap: 'round',
      lineJoin: 'miter',
      opacity: 0.6,
    })
  })

  it('lets an explicit empty or transparent fill override an earlier layer', () => {
    expect(
      resolveCadStyle([
        { stroke: '#111111', fill: '#222222' },
        { fill: 'none' },
      ]).fill,
    ).toBe('none')
  })

  it('expands a state-style color into both stroke and fill', () => {
    expect(
      resolveCadStyle([
        { stroke: '#111111', fill: '#222222', strokeWidth: 1 },
        { color: '#ff0000', strokeWidth: 3 },
      ]),
    ).toEqual({
      stroke: '#ff0000',
      fill: '#ff0000',
      strokeWidth: 3,
      lineCap: 'butt',
      lineJoin: 'miter',
      opacity: 1,
    })
  })

  it('lets explicit stroke and fill override the color shorthand in the same layer', () => {
    expect(
      resolveCadStyle([{ color: '#ff0000', stroke: '#00ff00', fill: 'none' }]),
    ).toMatchObject({ stroke: '#00ff00', fill: 'none' })
  })

  it('ignores undefined layers', () => {
    expect(
      resolveCadStyle([undefined, { opacity: 0.2 }, undefined]).opacity,
    ).toBe(0.2)
  })
})

describe('isFillVisible', () => {
  it('treats missing, empty, none, and transparent fills as invisible', () => {
    expect(isFillVisible({})).toBe(false)
    expect(isFillVisible({ fill: '' })).toBe(false)
    expect(isFillVisible({ fill: '   ' })).toBe(false)
    expect(isFillVisible({ fill: 'NONE' })).toBe(false)
    expect(isFillVisible({ fill: ' transparent ' })).toBe(false)
  })

  it('treats any other fill string as visible', () => {
    expect(isFillVisible({ fill: '#123456' })).toBe(true)
    expect(isFillVisible({ fill: 'rgba(0, 0, 0, 0.2)' })).toBe(true)
  })
})

describe('selectionAfterClick', () => {
  it('selects one entity or clears selection on empty space', () => {
    expect(selectionAfterClick(['a', 'b'], 'c', false)).toEqual(['c'])
    expect(selectionAfterClick(['a', 'b'], null, false)).toEqual([])
    expect(selectionAfterClick(['a', 'b'], null, true)).toEqual([])
  })

  it('toggles entities when the modifier is held', () => {
    expect(selectionAfterClick(['a', 'b'], 'c', true)).toEqual(['a', 'b', 'c'])
    expect(selectionAfterClick(['a', 'b'], 'a', true)).toEqual(['b'])
    expect(selectionAfterClick([], 'a', true)).toEqual(['a'])
  })
})

describe('selectionAfterDragStart', () => {
  it('isolates a plain-dragged entity without replacing an equivalent selection', () => {
    const current = ['a']
    const unchanged = selectionAfterDragStart(current, 'a', false)
    expect(unchanged).toEqual(['a'])
    expect(unchanged).not.toBe(current)
    expect(selectionAfterDragStart(['a', 'b'], 'b', false)).toEqual(['b'])
    expect(selectionAfterDragStart([], 'a', false)).toEqual(['a'])
  })

  it('adds a modifier-dragged entity without dropping other selections', () => {
    expect(selectionAfterDragStart(['a', 'b'], 'a', true)).toEqual(['a', 'b'])
    expect(selectionAfterDragStart(['a'], 'b', true)).toEqual(['a', 'b'])
    expect(selectionAfterDragStart([], 'a', true)).toEqual(['a'])
  })
})

describe('selectionDelta', () => {
  it('reports selected, added, and removed ids', () => {
    const previous = new Set(['a', 'b'])
    const next = new Set(['b', 'c'])
    const delta = selectionDelta(previous, next)

    expect(delta.selectedIds).toEqual(['b', 'c'])
    expect(delta.addedIds).toEqual(['c'])
    expect(delta.removedIds).toEqual(['a'])
  })

  it('returns empty diffs for identical selections', () => {
    const selection = new Set(['a'])
    expect(selectionDelta(selection, new Set(selection))).toEqual({
      selectedIds: ['a'],
      addedIds: [],
      removedIds: [],
    })
  })
})
