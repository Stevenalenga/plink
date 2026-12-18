import { createServiceRoleClient } from './supabase'

const TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[^\]]{8,200}\]$/
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'

type StoredToken = { token: string; platform: string }

export type PushPayload = {
  title: string
  body: string
  data?: Record<string, string>
}

function readTokens(metadata: unknown): StoredToken[] {
  if (!metadata || typeof metadata !== 'object') return []
  const raw = (metadata as { push_tokens?: unknown }).push_tokens
  if (!Array.isArray(raw)) return []
  const tokens: StoredToken[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const token = (entry as { token?: unknown }).token
    const platform = (entry as { platform?: unknown }).platform
    if (typeof token !== 'string' || !TOKEN.test(token)) continue
    tokens.push({ token, platform: typeof platform === 'string' ? platform : 'unknown' })
  }
  return tokens
}

async function loadUserTokens(userId: string) {
  const admin = createServiceRoleClient()
  if (!admin) return { admin: null, metadata: {}, tokens: [] as StoredToken[] }
  const { data, error } = await admin.auth.admin.getUserById(userId)
  if (error || !data.user) return { admin, metadata: {}, tokens: [] as StoredToken[] }
  const metadata = data.user.app_metadata && typeof data.user.app_metadata === 'object' ? data.user.app_metadata : {}
  return { admin, metadata, tokens: readTokens(metadata) }
}

export async function savePushToken(userId: string, token: string, platform: string) {
  if (!TOKEN.test(token)) return 'A device token is required'
  const loaded = await loadUserTokens(userId)
  if (!loaded.admin) return 'Push is not configured'
  const next = loaded.tokens.filter((item) => item.token !== token)
  next.push({ token, platform })
  const { error } = await loaded.admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...loaded.metadata, push_tokens: next.slice(-5) },
  })
  return error ? error.message : null
}

export async function removePushToken(userId: string, token: string) {
  const loaded = await loadUserTokens(userId)
  if (!loaded.admin) return
  const next = loaded.tokens.filter((item) => item.token !== token)
  if (next.length === loaded.tokens.length) return
  await loaded.admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...loaded.metadata, push_tokens: next },
  })
}

async function dropTokens(userId: string, stale: string[]) {
  if (stale.length === 0) return
  const loaded = await loadUserTokens(userId)
  if (!loaded.admin) return
  const next = loaded.tokens.filter((item) => !stale.includes(item.token))
  await loaded.admin.auth.admin.updateUserById(userId, {
    app_metadata: { ...loaded.metadata, push_tokens: next },
  })
}

export async function sendPush(userId: string, message: PushPayload) {
  try {
    const loaded = await loadUserTokens(userId)
    if (!loaded.admin || loaded.tokens.length === 0) return
    const tokens = loaded.tokens.map((item) => item.token)
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(
        tokens.map((to) => ({
          to,
          title: message.title,
          body: message.body,
          sound: 'default',
          channelId: 'default',
          priority: 'high',
          data: message.data ?? {},
        }))
      ),
    })
    if (!response.ok) return
    const payload = (await response.json()) as {
      data?: { status?: string; details?: { error?: string } }[]
    }
    const stale = (payload.data || [])
      .map((ticket, index) =>
        ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered' ? tokens[index] : null
      )
      .filter((token): token is string => Boolean(token))
    await dropTokens(userId, stale)
  } catch (error) {
    console.error('Push send failed:', error instanceof Error ? error.message : error)
  }
}
