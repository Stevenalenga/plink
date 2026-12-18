import { json } from '../lib/http'
import { removePushToken, savePushToken } from '../lib/push'
import { requireUser } from '../lib/sellzone'

const TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[^\]]{8,200}\]$/

function readToken(body: unknown) {
  if (!body || typeof body !== 'object') return ''
  const token = (body as { token?: unknown }).token
  return typeof token === 'string' ? token.trim() : ''
}

export async function handlePushTokenPost(request: Request): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const body = await request.json().catch(() => null)
    const token = readToken(body)
    const platformRaw = body && typeof body === 'object' ? (body as { platform?: unknown }).platform : ''
    const platform = platformRaw === 'ios' || platformRaw === 'android' ? platformRaw : 'unknown'
    if (!TOKEN.test(token)) return json({ error: 'A device token is required' }, 400)
    const error = await savePushToken(auth.user.id, token, platform)
    if (error) return json({ error }, error === 'Push is not configured' ? 503 : 400)
    return json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save the device token'
    return json({ error: message }, 500)
  }
}

export async function handlePushTokenDelete(request: Request): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const body = await request.json().catch(() => null)
    const token = readToken(body)
    if (token) await removePushToken(auth.user.id, token)
    return json({ ok: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not remove the device token'
    return json({ error: message }, 500)
  }
}
