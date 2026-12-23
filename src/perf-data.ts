import type { CadEntityData, CadStyle } from './cad/types'

/** Default number of entities added or removed by one performance-test action. */
export const PERF_BATCH_SIZE = 10_000
export const PERF_MIN_BATCH_SIZE = 1
export const PERF_MAX_BATCH_SIZE = 50_000

/** World-space extents used for every generated batch, so the initial fit stays valid. */
export const PERF_WORLD = {
  minX: 0,
  minY: 0,
  maxX: 1200,
  maxY: 800,
} as const

export type PerfRandom = () => number

type PerfEntityType = CadEntityData['type']

const PERF_ENTITY_TYPES: readonly PerfEntityType[] = [
  'line',
  'polyline',
  'spline',
  'circle',
  'arc',
  'ellipse',
]

const PERF_PALETTE = [
  '#60d9ff',
  '#7ee7c7',
  '#fbbf24',
  '#fb7185',
  '#b69cff',
  '#cbd5e1',
  '#38bdf8',
] as const

const PERF_STYLES: readonly CadStyle[] = PERF_PALETTE.flatMap((stroke) => [
  { stroke, strokeWidth: 1.2, opacity: 0.92 },
  { stroke, strokeWidth: 1.7, opacity: 0.72 },
])

function assertCount(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer`)
  }
}

/**
 * Parses a user-entered batch size. Returns `null` for empty, fractional,
 * negative, non-numeric, or out-of-range input instead of guessing a value.
 */
export function parsePerfBatchCount(raw: string): number | null {
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const count = Number(trimmed)
  if (!Number.isSafeInteger(count)) return null
  if (count < PERF_MIN_BATCH_SIZE || count > PERF_MAX_BATCH_SIZE) return null
  return count
}

function between(random: PerfRandom, min: number, max: number): number {
  return min + random() * (max - min)
}

function randomPoint(random: PerfRandom): [number, number] {
  return [
    between(random, PERF_WORLD.minX, PERF_WORLD.maxX),
    between(random, PERF_WORLD.minY, PERF_WORLD.maxY),
  ]
}

function randomStyle(random: PerfRandom): CadStyle {
  return (
    PERF_STYLES[Math.floor(random() * PERF_STYLES.length)] ?? PERF_STYLES[0]!
  )
}

/**
 * Creates a small deterministic PRNG (mulberry32). Useful for repeatable benchmarks
 * and tests; the page itself uses `Math.random`.
 */
export function createSeededRandom(seed: number): PerfRandom {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

/**
 * Generates random CAD entity data. Every call returns `count` new entities with
 * unique ids derived from `startIndex`; input data is not shared or mutated.
 */
export function createRandomPerfEntities(
  count = PERF_BATCH_SIZE,
  startIndex = 0,
  random: PerfRandom = Math.random,
): CadEntityData[] {
  assertCount(count, 'Perf entity count')
  assertCount(startIndex, 'Perf start index')
  const entities: CadEntityData[] = []

  for (let offset = 0; offset < count; offset += 1) {
    const id = `perf:${startIndex + offset}`
    const style = randomStyle(random)
    const type =
      PERF_ENTITY_TYPES[Math.floor(random() * PERF_ENTITY_TYPES.length)] ??
      'line'

    if (type === 'line') {
      const start = randomPoint(random)
      const angle = between(random, 0, Math.PI * 2)
      const length = between(random, 6, 36)
      entities.push({
        id,
        type,
        start,
        end: [
          start[0] + Math.cos(angle) * length,
          start[1] + Math.sin(angle) * length,
        ],
        style,
      })
      continue
    }

    if (type === 'polyline') {
      const [x, y] = randomPoint(random)
      const points: [number, number][] = []
      const pointCount = 3 + Math.floor(random() * 4)
      for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
        points.push([
          x + between(random, -26, 26),
          y + between(random, -26, 26),
        ])
      }
      entities.push({
        id,
        type,
        points,
        closed: random() < 0.35,
        style,
      })
      continue
    }

    if (type === 'spline') {
      const [x, y] = randomPoint(random)
      const points: [number, number][] = []
      const pointCount = 3 + Math.floor(random() * 4)
      for (let pointIndex = 0; pointIndex < pointCount; pointIndex += 1) {
        points.push([
          x + between(random, -30, 30),
          y + between(random, -30, 30),
        ])
      }
      entities.push({
        id,
        type,
        points,
        closed: random() < 0.35,
        style,
      })
      continue
    }

    const center = randomPoint(random)

    if (type === 'circle') {
      entities.push({
        id,
        type,
        center,
        radius: between(random, 2, 16),
        style,
      })
      continue
    }

    if (type === 'arc') {
      const startAngle = between(random, 0, 360)
      entities.push({
        id,
        type,
        center,
        radius: between(random, 3, 24),
        startAngle,
        endAngle: startAngle + between(random, 35, 200),
        style,
      })
      continue
    }

    const radiusX = between(random, 4, 24)
    entities.push({
      id,
      type: 'ellipse',
      center,
      radiusX,
      radiusY: radiusX * between(random, 0.25, 0.7),
      rotation: between(random, 0, 180),
      style,
    })
  }

  return entities
}

/**
 * Returns a new array with `count` random items removed (sampled without replacement).
 * The input array is never mutated. When fewer items exist, every item is removed.
 */
export function removeRandomPerfEntities<T>(
  entities: readonly T[],
  count = PERF_BATCH_SIZE,
  random: PerfRandom = Math.random,
): T[] {
  assertCount(count, 'Perf remove count')
  const removeCount = Math.min(count, entities.length)
  if (removeCount === 0) return entities.slice()

  const order = Array.from({ length: entities.length }, (_, index) => index)
  for (let index = 0; index < removeCount; index += 1) {
    const swapWith = index + Math.floor(random() * (entities.length - index))
    const current = order[index]!
    order[index] = order[swapWith]!
    order[swapWith] = current
  }

  const removed = new Set(order.slice(0, removeCount))
  return entities.filter((_, index) => !removed.has(index))
}
