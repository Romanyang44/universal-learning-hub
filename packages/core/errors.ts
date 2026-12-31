export type ErrorCode = 'NOT_FOUND' | 'VALIDATION' | 'CONFLICT' | 'AI_UPSTREAM' | 'INTERNAL'

const STATUS: Record<ErrorCode, number> = {
  NOT_FOUND: 404,
  VALIDATION: 400,
  CONFLICT: 409,
  AI_UPSTREAM: 502,
  INTERNAL: 500,
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number

  constructor(code: ErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'AppError'
    this.code = code
    this.status = STATUS[code]
  }
}

export function isAppError(e: unknown): e is AppError {
  return e instanceof AppError
}
