export type DemoMessage = readonly [zh: string, en: string]

/** Snapshot both translations when the action happens; resolve at render time. */
export function formatDemoMessage(
  render: (translate: (...message: DemoMessage) => string) => string,
): DemoMessage {
  return [render((zh) => zh), render((_, en) => en)]
}

export function entityCountLabel(count: number) {
  return `${count} ${count === 1 ? 'entity' : 'entities'}`
}
