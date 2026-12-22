/** Deterministic, RFC 4122-shaped UUIDs for readable test failures. */
export function testUuid(seed: string | number): string {
  let hash = 2166136261
  for (const character of String(seed)) {
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619)
  }
  const tail = (
    (hash >>> 0).toString(16).padStart(8, '0') +
    String(seed)
      .split('')
      .reduce(
        (value, character) =>
          Math.imul(value ^ character.charCodeAt(0), 16777619) >>> 0,
        7,
      )
      .toString(16)
      .padStart(8, '0')
  ).slice(-12)
  return `00000000-0000-4000-8000-${tail}`
}
