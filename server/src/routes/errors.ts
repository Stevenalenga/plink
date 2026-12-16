import { isSuperAdminEmail } from '../../../lib/admin'
import { userFacingMessage } from '../../../lib/error-manager'
import { getAuth, getOptionalAuth } from '../lib/auth'
import { recordError } from '../lib/error-log'
import { errorMessage, json } from '../lib/http'
import { createServiceRoleClient } from '../lib/supabase'

const hits = new Map<string, { count: number; reset: number }>()

function textField(body: Record<string, unknown>, key: string, max: number): string {
  const value = body[key]
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, max)
}

function statusField(body: Record<string, unknown>): number | null {
  const value = body.status
  if (typeof value !== 'number' || !Number.isInteger(value)) return null
  if (value < 0 || value > 599) return null
  return value
}

function allowReport(key: string) {
  const now = Date.now()
  const row = hits.get(key)
  if (!row || now > row.reset) {
    hits.set(key, { count: 1, reset: now + 60_000 })
    return true
  }
  row.count += 1
  return row.count <= 30
}

export async function handleErrorReport(request: Request): Promise<Response> {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Invalid report' }, 400)
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json({ error: 'Invalid report' }, 400)
  }

  const record = body as Record<string, unknown>
  const message = textField(record, 'message', 300)
  if (!message) return json({ error: 'Invalid report' }, 400)
  const shown = userFacingMessage(message)

  let userId: string | null = null
  const auth = await getOptionalAuth(request)
  if (!(auth instanceof Response)) userId = auth.user?.id ?? null

  const reportKey = `${userId || 'anon'}:${textField(record, 'path', 200) || 'app'}`
  if (!allowReport(reportKey)) return json({ ok: true })

  const detail = textField(record, 'detail', 800)
  await recordError({
    source: 'client',
    message: shown,
    detail: detail || (shown === message ? null : message),
    path: textField(record, 'path', 200) || null,
    status: statusField(record),
    userId,
    action: textField(record, 'action', 200) || null,
  })

  return json({ ok: true })
}

export async function handleAdminErrorsGet(request: Request): Promise<Response> {
  const auth = await getAuth(request)
  if (auth instanceof Response) return auth
  if (!isSuperAdminEmail(auth.user.email)) return json({ error: 'Forbidden' }, 403)

  const admin = createServiceRoleClient()
  if (!admin) return json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' }, 503)

  const { data, error } = await admin
    .from('app_errors')
    .select('id, created_at, source, message, detail, path, status, user_id, context')
    .order('created_at', { ascending: false })
    .limit(100)

  if (error) {
    const raw = error.message || ''
    if (/app_errors|schema cache|does not exist/i.test(raw)) {
      return json({ error: 'The error log is not ready yet. Apply the latest database migration.' }, 503)
    }
    return json({ error: errorMessage(error) }, 500)
  }
  return json({ errors: data || [] })
}
