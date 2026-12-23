interface ListenerEntry {
  original: (event: unknown) => void
  once: boolean
}

function readEventType(type: unknown): string {
  if (typeof type !== 'string' || type.trim() === '') {
    throw new TypeError('CadCanvas event type must be a non-empty string')
  }
  return type
}

function readListener(listener: unknown): (event: unknown) => void {
  if (typeof listener !== 'function') {
    throw new TypeError('CadCanvas event listener must be a function')
  }
  return listener as (event: unknown) => void
}

/**
 * Internal listener store. It isolates one listener's failure from the other
 * listeners of the same event and makes `once` and stale disposers race-safe.
 */
export class CadEventEmitter {
  private readonly listeners = new Map<string, Set<ListenerEntry>>()

  on<T = unknown>(type: string, listener: (event: T) => void): () => void {
    return this.add(type, listener, false)
  }

  once<T = unknown>(type: string, listener: (event: T) => void): () => void {
    return this.add(type, listener, true)
  }

  off<T = unknown>(type: string, listener?: (event: T) => void): void {
    if (typeof type !== 'string') return
    if (listener === undefined) {
      this.listeners.delete(type)
      return
    }
    if (typeof listener !== 'function') {
      throw new TypeError('CadCanvas event listener must be a function')
    }
    const entries = this.listeners.get(type)
    if (entries === undefined) return
    for (const entry of [...entries]) {
      if (entry.original === listener) entries.delete(entry)
    }
    if (entries.size === 0) this.listeners.delete(type)
  }

  emit<T = unknown>(type: string, event: T): void {
    readEventType(type)
    const entries = this.listeners.get(type)
    if (entries === undefined) return
    let failure: { error: unknown } | null = null
    for (const entry of [...entries]) {
      if (!entries.has(entry)) continue
      if (entry.once) entries.delete(entry)
      try {
        entry.original(event)
      } catch (error) {
        if (failure === null) failure = { error }
        else console.error('[CadCanvas] Event listener failed:', error)
      }
    }
    if (entries.size === 0) this.listeners.delete(type)
    if (failure !== null) throw failure.error
  }

  listenerCount(type?: string): number {
    if (type !== undefined) return this.listeners.get(type)?.size ?? 0
    let count = 0
    for (const entries of this.listeners.values()) count += entries.size
    return count
  }

  clear(): void {
    this.listeners.clear()
  }

  private add<T>(
    type: string,
    listener: (event: T) => void,
    once: boolean,
  ): () => void {
    const key = readEventType(type)
    const original = readListener(listener)
    let entries = this.listeners.get(key)
    if (entries === undefined) {
      entries = new Set()
      this.listeners.set(key, entries)
    }
    const entry: ListenerEntry = { original, once }
    entries.add(entry)
    return () => {
      const current = this.listeners.get(key)
      if (current === undefined || !current.delete(entry)) return
      if (current.size === 0) this.listeners.delete(key)
    }
  }
}
