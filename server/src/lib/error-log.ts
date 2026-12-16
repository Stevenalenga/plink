import { redactSecrets } from '../../../lib/error-manager'
import { createServiceRoleClient } from './supabase'

type ErrorSource = 'client' | 'server'

export type ErrorLogInput = {
  source: ErrorSource
  message: string
  detail?: string | null
  path?: string | null
  status?: number | null
  userId?: string | null
  action?: string | null
}

const recent = new Map<string, number>()
const DEDUPE_MS = 20_000

function clip(value: string, max: number) {
  const cleaned = redactSecrets(value).trim()
  return cleaned.length > max ? cleaned.slice(0, max) : cleaned
}

/**
 * Stores an error the server hit or a person was shown.
 * A logging failure is printed and then dropped so the original request can finish.
 */
export async function recordError(input: ErrorLogInput) {
  const message = clip(input.message, 300)
  if (!message) return

  const detail = input.detail ? clip(input.detail, 800) : null
  const path = input.path ? clip(input.path, 200) : null
  const action = input.action ? clip(input.action, 200) : null
  const key = `${input.source}|${input.status ?? ''}|${path ?? ''}|${message}|${detail ?? ''}`
  const now = Date.now()
  const previous = recent.get(key)
  if (previous && now - previous < DEDUPE_MS) return
  recent.set(key, now)

  const row = {
    source: input.source,
    message,
    detail,
    path,
    status: input.status ?? null,
    user_id: input.userId ?? null,
    context: action ? { action } : {},
  }

  if (input.source === 'server') {
    console.error('[plink] server error', { message, path, status: input.status ?? null, detail })
  }

  const admin = createServiceRoleClient()
  if (!admin) {
    if (input.source === 'client') {
      console.error('[plink] shown error was not stored', { message, path, status: input.status ?? null })
    }
    return
  }

  const { error } = await admin.from('app_errors').insert(row)
  if (error) {
    console.error('[plink] error log failed', error.message)
  }
}
