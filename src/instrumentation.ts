/**
 * Global server-side observability. `onRequestError` fires for every unhandled
 * exception in route handlers and server components — across ALL API routes
 * with zero per-route changes — and records it in the monitoring API error
 * log (best-effort; logging never throws). Auth denials and 404s are not
 * errors from this hook's perspective and are intentionally not logged.
 */

export async function register(): Promise<void> {
  // No eager initialization required.
}

export async function onRequestError(
  err: unknown,
  request: { method?: string; url?: string }
): Promise<void> {
  try {
    const { logApiError } = await import('@/lib/api-log')
    let path = '/unknown'
    try {
      if (request.url) path = new URL(request.url).pathname
    } catch {
      if (typeof request.url === 'string') path = request.url
    }
    await logApiError({
      method: request.method ?? 'GET',
      path,
      status: 500,
      message: err instanceof Error ? `${err.name}: ${err.message}` : 'unknown server error',
    })
  } catch {
    // Last-resort guard: observability must never break request handling.
  }
}
