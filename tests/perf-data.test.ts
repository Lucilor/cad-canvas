import { describe, expect, it } from 'bun:test'
import {
  PERF_BATCH_SIZE,
  PERF_MAX_BATCH_SIZE,
  PERF_MIN_BATCH_SIZE,
  PERF_WORLD,
  createRandomPerfEntities,
  createSeededRandom,
  parsePerfBatchCount,
  removeRandomPerfEntities,
} from '../src/perf-data'

const ENTITY_KINDS = [
  'line',
  'polyline',
  'spline',
  'circle',
  'arc',
  'ellipse',
] as const
const ENTITY_TYPES = new Set(ENTITY_KINDS)

describe('performance-test random data', () => {
  it('generates a full-size batch of valid entities', () => {
    const entities = createRandomPerfEntities(
      PERF_BATCH_SIZE,
      20_000,
      createSeededRandom(2026),
    )

    expect(entities).toHaveLength(10_000)
    expect(new Set(entities.map((entity) => entity.id)).size).toBe(10_000)
    expect(entities[0]?.id).toBe('perf:20000')
    expect(entities.at(-1)?.id).toBe('perf:29999')
    expect(new Set(entities.map((entity) => entity.type))).toEqual(ENTITY_TYPES)

    for (const entity of entities) {
      // Interactivity is controlled at the canvas level, so batches added
      // before the user flips a switch can become interactive immediately.
      expect(entity.interaction).toBeUndefined()
      expect(entity.style?.stroke).toMatch(/^#[0-9a-f]{6}$/i)
      expect(entity.style?.strokeWidth).toBeGreaterThan(0)

      if ('center' in entity) {
        expect(Number.isFinite(entity.center[0])).toBe(true)
        expect(Number.isFinite(entity.center[1])).toBe(true)
      }
    }

    const polylines = entities.filter((entity) => entity.type === 'polyline')
    for (const polyline of polylines) {
      expect(polyline.points.length).toBeGreaterThanOrEqual(3)
      expect(polyline.points.length).toBeLessThanOrEqual(6)
    }

    const splines = entities.filter((entity) => entity.type === 'spline')
    expect(splines.length).toBeGreaterThan(0)
    for (const spline of splines) {
      expect(spline.points.length).toBeGreaterThanOrEqual(3)
      expect(spline.points.length).toBeLessThanOrEqual(6)
    }

    const circles = entities.filter((entity) => entity.type === 'circle')
    for (const circle of circles) {
      expect(circle.radius).toBeGreaterThan(0)
      expect(circle.radius).toBeLessThan(20)
    }

    const ellipses = entities.filter((entity) => entity.type === 'ellipse')
    for (const ellipse of ellipses) {
      expect(ellipse.radiusY).toBeGreaterThan(0)
      expect(ellipse.radiusY).toBeLessThan(ellipse.radiusX)
    }
  })

  it('keeps generated geometry near the shared world rectangle', () => {
    const entities = createRandomPerfEntities(2_000, 0, createSeededRandom(7))
    const margin = 30

    for (const entity of entities) {
      if (entity.type === 'line') {
        for (const point of [entity.start, entity.end]) {
          expect(point[0]).toBeGreaterThanOrEqual(PERF_WORLD.minX - margin)
          expect(point[0]).toBeLessThanOrEqual(PERF_WORLD.maxX + margin)
          expect(point[1]).toBeGreaterThanOrEqual(PERF_WORLD.minY - margin)
          expect(point[1]).toBeLessThanOrEqual(PERF_WORLD.maxY + margin)
        }
      } else if (entity.type === 'polyline' || entity.type === 'spline') {
        for (const point of entity.points) {
          expect(point[0]).toBeGreaterThanOrEqual(PERF_WORLD.minX - margin)
          expect(point[0]).toBeLessThanOrEqual(PERF_WORLD.maxX + margin)
          expect(point[1]).toBeGreaterThanOrEqual(PERF_WORLD.minY - margin)
          expect(point[1]).toBeLessThanOrEqual(PERF_WORLD.maxY + margin)
        }
      } else if (entity.type === 'mtext') {
        expect(entity.position[0]).toBeGreaterThanOrEqual(PERF_WORLD.minX)
        expect(entity.position[0]).toBeLessThanOrEqual(PERF_WORLD.maxX)
        expect(entity.position[1]).toBeGreaterThanOrEqual(PERF_WORLD.minY)
        expect(entity.position[1]).toBeLessThanOrEqual(PERF_WORLD.maxY)
      } else if (entity.type !== 'dimension') {
        expect(entity.center[0]).toBeGreaterThanOrEqual(PERF_WORLD.minX)
        expect(entity.center[0]).toBeLessThanOrEqual(PERF_WORLD.maxX)
        expect(entity.center[1]).toBeGreaterThanOrEqual(PERF_WORLD.minY)
        expect(entity.center[1]).toBeLessThanOrEqual(PERF_WORLD.maxY)
      }
    }
  })

  it('is deterministic for a fixed seed and changes with another seed', () => {
    const first = createRandomPerfEntities(24, 100, createSeededRandom(42))
    const second = createRandomPerfEntities(24, 100, createSeededRandom(42))
    const different = createRandomPerfEntities(24, 100, createSeededRandom(43))

    expect(first).toEqual(second)
    expect(first).not.toEqual(different)
  })

  it('validates generation arguments', () => {
    expect(() => createRandomPerfEntities(-1)).toThrow(RangeError)
    expect(() => createRandomPerfEntities(1.5)).toThrow(RangeError)
    expect(() => createRandomPerfEntities(1, -1)).toThrow(RangeError)
    expect(createRandomPerfEntities(0)).toEqual([])
  })
})

describe('performance-test batch-count parsing', () => {
  it('accepts positive integers within the supported range', () => {
    expect(parsePerfBatchCount('1')).toBe(PERF_MIN_BATCH_SIZE)
    expect(parsePerfBatchCount(' 1000 ')).toBe(1_000)
    expect(parsePerfBatchCount(String(PERF_BATCH_SIZE))).toBe(PERF_BATCH_SIZE)
    expect(parsePerfBatchCount(String(PERF_MAX_BATCH_SIZE))).toBe(
      PERF_MAX_BATCH_SIZE,
    )
    expect(parsePerfBatchCount('007')).toBe(7)
  })

  it('rejects empty, fractional, negative, non-numeric, and out-of-range values', () => {
    for (const value of [
      '',
      ' ',
      '0',
      '-1',
      '1.5',
      '1e3',
      '10,000',
      'abc',
      '50001',
    ]) {
      expect(parsePerfBatchCount(value)).toBeNull()
    }
  })
})

describe('performance-test random removal', () => {
  it('removes the requested number without mutating or duplicating input', () => {
    const input = Array.from({ length: 20 }, (_, index) => ({ id: index }))
    const result = removeRandomPerfEntities(input, 7, createSeededRandom(11))

    expect(input).toHaveLength(20)
    expect(result).toHaveLength(13)
    expect(new Set(result.map((item) => item.id)).size).toBe(13)
    expect(result.every((item) => input.includes(item))).toBe(true)
    expect(result).not.toBe(input)
    expect(input.map((item) => item.id)).toEqual(
      Array.from({ length: 20 }, (_, index) => index),
    )
  })

  it('is deterministic for a fixed seed and preserves input order', () => {
    const input = Array.from({ length: 30 }, (_, index) => index)
    const first = removeRandomPerfEntities(input, 10, createSeededRandom(123))
    const second = removeRandomPerfEntities(input, 10, createSeededRandom(123))

    expect(first).toEqual(second)
    expect(first).toEqual([...first].sort((left, right) => left - right))
  })

  it('clamps oversized requests and clones when nothing is removed', () => {
    const input = ['a', 'b', 'c']
    expect(removeRandomPerfEntities(input, 0)).toEqual(input)
    expect(removeRandomPerfEntities(input, 0)).not.toBe(input)
    expect(removeRandomPerfEntities(input, 10)).toEqual([])
  })

  it('validates the removal count', () => {
    expect(() => removeRandomPerfEntities([], -1)).toThrow(RangeError)
    expect(() => removeRandomPerfEntities([], 1.2)).toThrow(RangeError)
  })
})
