import { Request, Response, NextFunction } from 'express'
import { ErrorResponse, ErrorCodes } from '../types/index.js'

export class AppError extends Error {
  public code: string
  public statusCode: number
  public retryable: boolean
  public suggestedAction?: string
  public details?: Record<string, unknown>

  constructor(
    code: string,
    message: string,
    statusCode: number = 400,
    retryable: boolean = false,
    suggestedAction?: string,
    details?: Record<string, unknown>
  ) {
    super(message)
    this.code = code
    this.statusCode = statusCode
    this.retryable = retryable
    this.suggestedAction = suggestedAction
    this.details = details
    this.name = 'AppError'
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  console.error('Error:', err)

  if (err instanceof AppError) {
    const response: ErrorResponse = {
      code: err.code,
      message: err.message,
      retryable: err.retryable,
      suggestedAction: err.suggestedAction,
      details: err.details,
    }
    res.status(err.statusCode).json(response)
    return
  }

  // Unknown error
  const response: ErrorResponse = {
    code: ErrorCodes.NETWORK_ERROR,
    message: 'Internal server error',
    retryable: true,
  }
  res.status(500).json(response)
}
