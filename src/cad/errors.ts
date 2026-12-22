export class CadEntityError extends Error {
  readonly entityId: string

  constructor(entityId: string, reason: string) {
    super(`Invalid CAD entity "${entityId}": ${reason}`)
    this.name = 'CadEntityError'
    this.entityId = entityId
  }
}

export type CadDocumentErrorCode =
  | 'INVALID_JSON'
  | 'UNSUPPORTED_FORMAT'
  | 'UNSUPPORTED_VERSION'
  | 'INVALID_DOCUMENT'

/** A portable-document validation or parsing failure with a JSON-style path. */
export class CadDocumentError extends Error {
  readonly path: string
  readonly code: CadDocumentErrorCode

  constructor(
    message: string,
    path = '$',
    code: CadDocumentErrorCode = 'INVALID_DOCUMENT',
    cause?: unknown,
  ) {
    super(message, cause === undefined ? undefined : { cause })
    this.name = 'CadDocumentError'
    this.path = path
    this.code = code
  }
}
