/** @jest-environment node */
import { createClient, type User } from '@supabase/supabase-js'
import { getAuth } from '@/server/src/lib/auth'
import { createServiceRoleClient } from '@/server/src/lib/supabase'
import { loadSafety } from '@/server/src/lib/safety'
import { handleConversationsGet, handleConversationsMarkRead } from '@/server/src/routes/conversations'
import { handleNotificationDelete, handleNotificationPatch, handleNotificationsGet } from '@/server/src/routes/notifications'

jest.mock('@/server/src/lib/auth', () => ({ getAuth: jest.fn() }))
jest.mock('@/server/src/lib/supabase', () => ({ createServiceRoleClient: jest.fn() }))
jest.mock('@/server/src/lib/safety', () => ({ loadSafety: jest.fn() }))
jest.mock('@/server/src/lib/error-log', () => ({ recordError: jest.fn() }))

const request = new Request('https://example.test/api')
const user = { id: 'me', app_metadata: {} } as User
const peer = { id: 'chat', user_low: 'me', user_high: 'friend' }
const fetchMock = jest.fn()
const supabase = createClient('https://example.test', 'test', {
  global: { fetch: fetchMock },
  auth: { persistSession: false, autoRefreshToken: false },
})

function reply(data: unknown) {
  fetchMock.mockResolvedValueOnce(Response.json(data))
}

function query(index: number) {
  const [url, init] = fetchMock.mock.calls[index]
  return {
    params: Object.fromEntries(new URL(url).searchParams),
    method: init.method,
    body: init.body && JSON.parse(init.body),
  }
}

beforeEach(() => {
  jest.resetAllMocks()
  jest.mocked(getAuth).mockResolvedValue({ user, supabase })
  jest.mocked(loadSafety).mockResolvedValue({
    blocked: new Set(['blocked']), blockedBy: new Set(['blocked-by']), muted: new Set(['muted']),
  })
})

test('rejects unauthenticated updates before writing anything', async () => {
  jest.mocked(getAuth).mockResolvedValue(new Response(null, { status: 401 }))
  for (const handler of [handleNotificationDelete, handleNotificationPatch, handleConversationsMarkRead]) {
    expect((await handler(request)).status).toBe(401)
  }
  expect(fetchMock).not.toHaveBeenCalled()
})

test('clears one or all notifications without deleting admin history or mutating another account', async () => {
  reply(null)
  reply(null)
  reply([])
  expect((await handleNotificationDelete(request, 'one')).ok).toBe(true)
  expect((await handleNotificationDelete(request)).ok).toBe(true)
  expect((await handleNotificationsGet(request)).ok).toBe(true)
  expect(query(0)).toMatchObject({ method: 'PATCH', params: { user_id: 'eq.me', id: 'eq.one' } })
  expect(query(1)).toMatchObject({ method: 'PATCH', params: { user_id: 'eq.me' }, body: { read_at: '-infinity' } })
  expect(query(1).params).not.toHaveProperty('id')
  expect(query(1).params).not.toHaveProperty('limit')
  expect(query(2).params.or).toBe('(read_at.is.null,read_at.gt.-infinity)')
})

test('reading notifications updates only unread rows, never restoring dismissed ones', async () => {
  reply(null)
  reply(null)
  await handleNotificationPatch(request)
  await handleNotificationPatch(request, 'one')
  expect(query(0).params).toEqual({ user_id: 'eq.me', read_at: 'is.null' })
  expect(query(1).params).toEqual({ user_id: 'eq.me', read_at: 'is.null', id: 'eq.one' })
})

test('marks only incoming, unread messages in eligible conversations, beyond the preview page', async () => {
  reply({ share_message_receipts: true })
  reply([
    ...['blocked', 'blocked-by', 'muted'].map((id) => ({ ...peer, id, user_high: id })),
    ...Array.from({ length: 97 }, (_, i) => ({ ...peer, id: `chat-${i}` })),
  ])
  reply(null)
  reply([{ id: 'last', user_low: 'other', user_high: 'me' }])
  reply(null)
  expect((await handleConversationsMarkRead(request)).ok).toBe(true)
  expect(query(1).params.or).toBe('(user_low.eq.me,user_high.eq.me)')
  expect(query(2).params.conversation_id).not.toMatch(/blocked|muted/)
  expect(query(3).params.id).toBe('gt.chat-96')
  expect(query(4).params.conversation_id).toBe('in.(last)')
  for (const index of [2, 4]) {
    const { params, body } = query(index)
    expect(params).toMatchObject({ sender_id: 'neq.me', read_at: 'is.null', created_at: `lte.${body.read_at}` })
    expect(body.read_at).toBe(query(2).body.read_at)
  }
})

test('private mark-all sends no receipts and keeps later messages unread', async () => {
  const updateUserById = jest.fn().mockResolvedValue({ error: null })
  jest.mocked(createServiceRoleClient).mockReturnValue({ auth: { admin: { updateUserById } } } as unknown as typeof supabase)
  reply({ share_message_receipts: false })
  expect((await handleConversationsMarkRead(request)).ok).toBe(true)
  expect(fetchMock).toHaveBeenCalledTimes(1)
  const [id, { app_metadata }] = updateUserById.mock.calls[0]
  expect(id).toBe(user.id)
  const cutoff = app_metadata.messages_read_through
  jest.mocked(getAuth).mockResolvedValue({ user: { ...user, app_metadata }, supabase })
  reply([peer])
  reply({ share_message_receipts: false })
  reply([])
  reply([1, 0, -1].map((offset) => ({
    conversation_id: peer.id, sender_id: 'friend', read_at: null,
    created_at: new Date(Date.parse(cutoff) + offset).toISOString(),
  })))
  const result = await (await handleConversationsGet(request)).json()
  expect(result.unread).toBe(1)
  expect(result.conversations[0].unread).toBe(1)
})
