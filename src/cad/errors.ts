export class CadEntityError extends Error {
  readonly entityId: string

  constructor(entityId: string, reason: string) {
    super(`Invalid CAD entity "${entityId}": ${reason}`)
    this.name = 'CadEntityError'
    this.entityId = entityId
  }
}
