import { describe, expect, it, spyOn } from 'bun:test'

import { CadEventEmitter } from '../src/cad/events'

describe('CadEventEmitter', () => {
  it('calls listeners in registration order and supports idempotent unsubscription', () => {
    const emitter = new CadEventEmitter()
    const calls: string[] = []
    const first = emitter.on<{ value: number }>('change', ({ value }) => {
      calls.push(`first:${value}`)
    })
    emitter.on<{ value: number }>('change', ({ value }) => {
      calls.push(`second:${value}`)
    })
    const other = emitter.on('other', () => {
      calls.push('other')
    })

    expect(emitter.listenerCount('change')).toBe(2)
    expect(emitter.listenerCount()).toBe(3)
    emitter.emit('change', { value: 1 })
    first()
    first()
    expect(emitter.listenerCount('change')).toBe(1)
    emitter.emit('change', { value: 2 })
    other()
    expect(emitter.listenerCount()).toBe(1)
    expect(calls).toEqual(['first:1', 'second:1', 'second:2'])
  })

  it('removes once listeners before invoking them and supports unsubscribing them early', () => {
    const emitter = new CadEventEmitter()
    const calls: number[] = []
    emitter.once<{ value: number }>('change', ({ value }) => {
      calls.push(value)
      expect(emitter.listenerCount('change')).toBe(0)
    })
    emitter.emit('change', { value: 1 })
    emitter.emit('change', { value: 2 })

    const cancel = emitter.once('change', ({ value }: { value: number }) => {
      calls.push(value)
    })
    cancel()
    cancel()
    emitter.emit('change', { value: 3 })
    expect(calls).toEqual([1])
  })

  it('removes every duplicate with off(type, listener) and accepts a missing listener list', () => {
    const emitter = new CadEventEmitter()
    const listener = (_event: { value: number }) => {}
    emitter.on('change', listener)
    emitter.on('change', listener)
    emitter.on('change', (_event: { value: number }) => {})
    emitter.off('change', listener)
    expect(emitter.listenerCount('change')).toBe(1)
    emitter.emit('change', { value: 1 })
    emitter.off('change')
    expect(emitter.listenerCount('change')).toBe(0)
    emitter.off('change', listener)
    expect(emitter.listenerCount()).toBe(0)
  })

  it('iterates a snapshot: additions wait, removals by an earlier listener take effect', () => {
    const emitter = new CadEventEmitter()
    const calls: string[] = []
    let removeSecond: () => void = () => {}
    emitter.on('change', () => {
      calls.push('first')
      emitter.on('change', () => {
        calls.push('late')
      })
      removeSecond()
    })
    removeSecond = emitter.on('change', () => {
      calls.push('second')
    })
    emitter.emit('change', {})
    expect(calls).toEqual(['first'])
    emitter.emit('change', {})
    expect(calls).toEqual(['first', 'first', 'late'])
  })

  it('isolates listener failures, rethrows the first error, and still clears once listeners', () => {
    const emitter = new CadEventEmitter()
    const calls: string[] = []
    const log = spyOn(console, 'error').mockImplementation(() => {})
    const first = new Error('first failure')
    const second = new Error('second failure')
    try {
      emitter.once('change', () => {
        calls.push('first')
        throw first
      })
      emitter.on('change', () => {
        calls.push('second')
        throw second
      })
      emitter.on('change', () => {
        calls.push('third')
      })
      expect(() => emitter.emit('change', {})).toThrow(first)
      expect(calls).toEqual(['first', 'second', 'third'])
      expect(emitter.listenerCount('change')).toBe(2)
      expect(log).toHaveBeenCalledTimes(1)
      expect(() => emitter.emit('change', {})).toThrow(second)
      expect(calls).toEqual(['first', 'second', 'third', 'second', 'third'])
    } finally {
      log.mockRestore()
    }
  })

  it('validates types and listeners and clears all listeners', () => {
    const emitter = new CadEventEmitter()
    expect(() => emitter.on('', () => {})).toThrow(TypeError)
    expect(() => emitter.once('   ', () => {})).toThrow(TypeError)
    expect(() => emitter.on('change', null as never)).toThrow(TypeError)
    expect(() => emitter.off('change', 'nope' as never)).toThrow(TypeError)
    expect(() => emitter.emit('', {})).toThrow(TypeError)
    emitter.on('a', () => {})
    emitter.on('b', () => {})
    emitter.clear()
    expect(emitter.listenerCount()).toBe(0)
    emitter.emit('a', {})
  })
})
