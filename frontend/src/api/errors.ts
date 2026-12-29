export class ApiError extends Error {
  readonly code: string
  readonly field: string | null
  readonly status: number
  readonly retryAfter: number | null

  constructor(init: {
    code: string
    message: string
    status: number
    field?: string | null
    retryAfter?: number | null
  }) {
    super(init.message)
    this.name = 'ApiError'
    this.code = init.code
    this.status = init.status
    this.field = init.field ?? null
    this.retryAfter = init.retryAfter ?? null
  }

  /** The request may never have reached the server, so trying again is reasonable. */
  get isTransient(): boolean {
    return this.status === 0 || this.status === 502 || this.status === 503 || this.status === 504
  }
}

export async function errorFromResponse(response: Response): Promise<ApiError> {
  const header = Number(response.headers.get('Retry-After'))
  const retryAfter = Number.isFinite(header) && header > 0 ? header : null
  let body: { error?: { code?: string; message?: string; field?: string | null } } = {}
  try {
    body = await response.json()
  } catch {
    // Proxies and sleeping hosts answer with HTML.
  }
  return new ApiError({
    status: response.status,
    code: body.error?.code ?? 'UNKNOWN',
    message: body.error?.message ?? 'The server could not complete that. Try again.',
    field: body.error?.field,
    retryAfter,
  })
}

export function networkError(): ApiError {
  return new ApiError({
    status: 0,
    code: 'NETWORK',
    message: "We couldn't reach the server. Check your connection and try again.",
  })
}

export function errorMessage(error: unknown, now: Date = new Date()): string {
  if (!(error instanceof ApiError)) return 'Something went wrong. Try again.'
  if (error.status === 429 && error.retryAfter) {
    const at = new Date(now.getTime() + error.retryAfter * 1000)
    const time = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    return `${error.message} Try again at ${time}.`
  }
  return error.message
}
