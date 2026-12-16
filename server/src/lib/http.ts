import { rawErrorMessage, responseErrorMessage, userFacingMessage } from '../../../lib/error-manager'
import { recordError } from './error-log'

function isErrorBody(data: unknown): data is { error: string } {
  return Boolean(data) && typeof data === 'object' && !Array.isArray(data) && typeof (data as { error?: unknown }).error === 'string'
}

function leakedMessage(raw: string) {
  return raw.length > 180 || /duplicate key|violates|PGRST|JWT|typeerror|referenceerror|failed to fetch|fetch failed|relation |syntax error|supabase|ECONN/i.test(raw)
}

function routeHint(): string | null {
  const match = (new Error().stack || '').match(/routes[\\/]([A-Za-z0-9_-]+)\.[tj]s/)
  return match ? `server/${match[1]}` : null
}

export function json(data: unknown, status = 200): Response {
  let body = data
  if (status >= 400 && isErrorBody(data)) {
    const shown = responseErrorMessage(data.error, status)
    if (shown !== data.error) {
      if (status >= 500 || leakedMessage(data.error)) {
        void recordError({
          source: 'server',
          message: shown,
          detail: data.error,
          status,
          path: routeHint(),
        })
      }
      body = { ...data, error: shown }
    }
  }

  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function errorMessage(error: unknown): string {
  const raw = rawErrorMessage(error) || 'Internal server error'
  const shown = userFacingMessage(raw, 500)
  const stack = error instanceof Error ? error.stack : ''
  void recordError({
    source: 'server',
    message: shown,
    detail: [raw, stack].filter(Boolean).join('\n'),
    status: 500,
    path: routeHint(),
  })
  return shown
}
