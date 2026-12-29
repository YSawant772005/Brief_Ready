import { describe, expect, it } from 'vitest'
import { api, setTransport } from './client'
import { ApiError, errorFromResponse, errorMessage } from './errors'

const body = (error: object) => JSON.stringify({ error: { request_id: 'r', ...error } })

describe('API errors', () => {
  it('carries code, message, field, status and Retry-After', async () => {
    const error = await errorFromResponse(
      new Response(body({ code: 'HOURLY_LIMIT', message: 'Limit reached.', field: 'request_text' }), {
        status: 429,
        headers: { 'Retry-After': '600' },
      }),
    )
    expect(error).toMatchObject({
      code: 'HOURLY_LIMIT',
      message: 'Limit reached.',
      field: 'request_text',
      status: 429,
      retryAfter: 600,
    })
    expect(errorMessage(error, new Date(2027, 0, 1, 15, 30))).toMatch(/Limit reached\. Try again at .*40/)
  })

  it('copes with a response that is not JSON', async () => {
    const error = await errorFromResponse(new Response('<html>', { status: 502 }))
    expect(error.code).toBe('UNKNOWN')
    expect(error.isTransient).toBe(true)
  })

  it('reports a failed connection as a network error', async () => {
    setTransport(() => Promise.reject(new TypeError('offline')))
    const error = await api.listProjects().catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ code: 'NETWORK', status: 0, isTransient: true })
  })
})
