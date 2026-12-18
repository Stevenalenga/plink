import type { SupabaseClient } from '@supabase/supabase-js'
import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { createServiceRoleClient, supabaseUrl } from '../lib/supabase'
import { eitherBlocked, loadSafety } from '../lib/safety'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const CONVERSATION_COLUMNS = 'id, user_low, user_high, status, requested_by, created_at, updated_at'

type ConversationStatus = 'pending' | 'accepted' | 'declined'

type ConversationRow = {
  id: string
  user_low: string
  user_high: string
  status: ConversationStatus
  requested_by: string | null
  created_at: string
  updated_at: string
}

type PersonRow = {
  id: string
  name: string | null
  avatar_url: string | null
}

function orderedPair(a: string, b: string): [string, string] {
  return a.toLowerCase() < b.toLowerCase() ? [a, b] : [b, a]
}

function sameId(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase()
}

function otherId(row: Pick<ConversationRow, 'user_low' | 'user_high'>, userId: string) {
  return sameId(row.user_low, userId) ? row.user_high : row.user_low
}

async function hasMatch(result: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>) {
  const { data, error } = await result
  if (error) throw error
  return (data || []).length > 0
}

async function ownedIds(supabase: SupabaseClient, table: 'locations' | 'products', userId: string) {
  const { data, error } = await supabase.from(table).select('id').eq('user_id', userId)
  if (error) throw error
  return ((data || []) as { id: string }[]).map((row) => row.id)
}

async function mutualFollow(supabase: SupabaseClient, me: string, other: string) {
  const { data, error } = await supabase
    .from('followers')
    .select('follower_id, following_id')
    .or(`and(follower_id.eq.${me},following_id.eq.${other}),and(follower_id.eq.${other},following_id.eq.${me})`)
  if (error) throw error
  const rows = (data || []) as { follower_id: string; following_id: string }[]
  const iFollow = rows.some((row) => sameId(row.follower_id, me) && sameId(row.following_id, other))
  const theyFollow = rows.some((row) => sameId(row.follower_id, other) && sameId(row.following_id, me))
  return iFollow && theyFollow
}

async function linkedByTrade(supabase: SupabaseClient, me: string, other: string) {
  const [myLocations, theirLocations, myProducts, theirProducts] = await Promise.all([
    ownedIds(supabase, 'locations', me),
    ownedIds(supabase, 'locations', other),
    ownedIds(supabase, 'products', me),
    ownedIds(supabase, 'products', other),
  ])

  const checks: Promise<boolean>[] = [
    hasMatch(
      supabase
        .from('arrangements')
        .select('id')
        .or(`and(seller_id.eq.${me},counterparty_id.eq.${other}),and(seller_id.eq.${other},counterparty_id.eq.${me})`)
        .limit(1)
    ),
  ]
  if (theirLocations.length > 0) {
    checks.push(hasMatch(supabase.from('bids').select('id').eq('bidder_id', me).in('location_id', theirLocations).limit(1)))
  }
  if (myLocations.length > 0) {
    checks.push(hasMatch(supabase.from('bids').select('id').eq('bidder_id', other).in('location_id', myLocations).limit(1)))
  }
  if (theirProducts.length > 0) {
    checks.push(hasMatch(supabase.from('product_bids').select('id').eq('bidder_id', me).in('product_id', theirProducts).limit(1)))
    checks.push(hasMatch(supabase.from('product_offers').select('id').eq('sender_id', me).in('product_id', theirProducts).limit(1)))
  }
  if (myProducts.length > 0) {
    checks.push(hasMatch(supabase.from('product_bids').select('id').eq('bidder_id', other).in('product_id', myProducts).limit(1)))
    checks.push(hasMatch(supabase.from('product_offers').select('id').eq('sender_id', other).in('product_id', myProducts).limit(1)))
  }

  const found = await Promise.all(checks)
  return found.some(Boolean)
}

async function canMessageFreely(supabase: SupabaseClient, me: string, other: string) {
  const [friends, trade] = await Promise.all([
    mutualFollow(supabase, me, other),
    linkedByTrade(supabase, me, other),
  ])
  return friends || trade
}

async function withCurrentAccess(supabase: SupabaseClient, conversation: ConversationRow, me: string) {
  if (conversation.status === 'accepted') return conversation
  if (!(await canMessageFreely(supabase, me, otherId(conversation, me)))) return conversation
  const { data, error } = await supabase
    .from('conversations')
    .update({ status: 'accepted' })
    .eq('id', conversation.id)
    .select(CONVERSATION_COLUMNS)
    .single()
  if (error) throw error
  return data as ConversationRow
}

async function loadPeople(supabase: SupabaseClient, ids: string[]): Promise<Map<string, PersonRow>> {
  const people = new Map<string, PersonRow>()
  if (ids.length === 0) return people
  const { data, error } = await supabase.from('users').select('id, name, avatar_url').in('id', ids)
  if (error) throw error
  for (const person of (data || []) as PersonRow[]) people.set(person.id, person)
  return people
}

const MESSAGE_COLUMNS = 'id, conversation_id, sender_id, body, kind, attachment, created_at, delivered_at, read_at'

type MessageQuote = {
  id: string
  senderId: string
  body: string
  kind: string
}

function asQuote(value: unknown): MessageQuote | null {
  if (!value || typeof value !== 'object') return null
  const quote = value as Record<string, unknown>
  if (typeof quote.id !== 'string' || typeof quote.senderId !== 'string') return null
  return {
    id: quote.id,
    senderId: quote.senderId,
    body: typeof quote.body === 'string' ? quote.body : '',
    kind: typeof quote.kind === 'string' ? quote.kind : 'text',
  }
}

function presentMessage(row: Record<string, unknown>) {
  const attachment = row.attachment && typeof row.attachment === 'object' ? { ...(row.attachment as Record<string, unknown>) } : null
  const quote = asQuote(attachment?.quote)
  if (attachment) delete attachment.quote
  const hasAttachment = Boolean(attachment && (attachment.url || attachment.userId))
  return {
    ...row,
    attachment: hasAttachment ? attachment : null,
    reply: quote,
  }
}

type MessagePreview = {
  conversation_id: string
  sender_id: string
  body: string
  kind?: string | null
  created_at: string
  read_at: string | null
}

async function sharesReceipts(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase.from('users').select('share_message_receipts').eq('id', userId).maybeSingle()
  if (error) throw error
  return data?.share_message_receipts !== false
}

// A private read must not turn into a receipt when sharing is enabled later.
function privateReadThrough(user: { app_metadata: Record<string, unknown> }): string {
  const cutoff = user.app_metadata?.messages_read_through
  return typeof cutoff === 'string' ? cutoff : '1970-01-01T00:00:00.000Z'
}

export async function handleConversationsMarkRead(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const now = new Date().toISOString()
    if (!(await sharesReceipts(supabase, user.id))) {
      // Conversation participants can both see direct_messages.read_at.
      // Keep only the caller's private cutoff when receipts are disabled.
      const admin = createServiceRoleClient()
      if (!admin) return json({ error: 'Private read status is unavailable.' }, 503)
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        app_metadata: { messages_read_through: now },
      })
      if (error) throw error
      return json({ success: true })
    }

    const safety = await loadSafety(supabase, user.id)
    // The service client can bypass RLS. Scope every batch to the caller's
    // conversations, including those beyond the 50 most recent previews.
    const batchSize = 100
    let after: string | undefined
    while (true) {
      const query = supabase.from('conversations')
        .select('id, user_low, user_high')
        .or(`user_low.eq.${user.id},user_high.eq.${user.id}`)
        .order('id')
        .limit(batchSize)
      if (after) query.gt('id', after)
      const { data, error } = await query
      if (error) throw error
      if (!data?.length) break
      const ids = data.filter((row) => {
        const other = otherId(row, user.id).toLowerCase()
        return !safety.blocked.has(other) && !safety.blockedBy.has(other) && !safety.muted.has(other)
      }).map((row) => row.id)
      if (ids.length) {
        const { error: updateError } = await supabase.from('direct_messages')
          .update({ read_at: now })
          .in('conversation_id', ids)
          .neq('sender_id', user.id)
          .is('read_at', null)
          .gt('created_at', privateReadThrough(user))
          .lte('created_at', now)
        if (updateError) throw updateError
      }
      if (data.length < batchSize) break
      after = data[data.length - 1].id
    }
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleConversationsGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view messages.' }, 401)
    const { user, supabase } = auth

    const { data, error } = await supabase
      .from('conversations')
      .select(CONVERSATION_COLUMNS)
      .or(`user_low.eq.${user.id},user_high.eq.${user.id}`)
      .order('updated_at', { ascending: false })
      .limit(50)
    if (error) throw error

    const safety = await loadSafety(supabase, user.id)
    const rows = ((data || []) as ConversationRow[]).filter((row) => {
      const personId = otherId(row, user.id).toLowerCase()
      return !safety.blocked.has(personId) && !safety.blockedBy.has(personId)
    })
    if (rows.length === 0) return json({ conversations: [], unread: 0 })

    const ids = rows.map((row) => row.id)
    const readThrough = privateReadThrough(user)
    const audibleIds = ids.filter((id) => {
      const row = rows.find((item) => item.id === id)
      return row ? !safety.muted.has(otherId(row, user.id).toLowerCase()) : false
    })
    if (audibleIds.length > 0 && await sharesReceipts(supabase, user.id)) {
      await supabase
        .from('direct_messages')
        .update({ delivered_at: new Date().toISOString() })
        .in('conversation_id', audibleIds)
        .neq('sender_id', user.id)
        .gt('created_at', readThrough)
        .is('delivered_at', null)
    }
    const people = await loadPeople(supabase, rows.map((row) => otherId(row, user.id)))
    const { data: recent, error: recentError } = await supabase
      .from('direct_messages')
      .select('conversation_id, sender_id, body, kind, created_at, read_at')
      .in('conversation_id', ids)
      .order('created_at', { ascending: false })
      .limit(1000)
    if (recentError) throw recentError

    const lastByConversation = new Map<string, { body: string; sender_id: string; created_at: string; kind: string }>()
    const unreadByConversation = new Map<string, number>()
    const readThroughMs = Date.parse(readThrough)
    for (const message of (recent || []) as MessagePreview[]) {
      if (!lastByConversation.has(message.conversation_id)) {
        lastByConversation.set(message.conversation_id, {
          body: message.body,
          sender_id: message.sender_id,
          created_at: message.created_at,
          kind: message.kind || 'text',
        })
      }
      if (!message.read_at && message.sender_id !== user.id && Date.parse(message.created_at) > readThroughMs) {
        unreadByConversation.set(message.conversation_id, (unreadByConversation.get(message.conversation_id) || 0) + 1)
      }
    }

    let unread = 0
    const conversations = rows.map((row) => {
      const muted = safety.muted.has(otherId(row, user.id).toLowerCase())
      const count = muted ? 0 : unreadByConversation.get(row.id) || 0
      unread += count
      const personId = otherId(row, user.id)
      const person = people.get(personId) || { id: personId, name: null, avatar_url: null }
      return {
        id: row.id,
        updated_at: row.updated_at,
        status: row.status,
        requested_by: row.requested_by,
        unread: count,
        last_message: lastByConversation.get(row.id) || null,
        person,
      }
    })

    return json({ conversations, unread })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleConversationsPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to send a message.' }, 401)
    const { user, supabase } = auth

    const body = await request.json() as { userId?: unknown }
    const other = typeof body.userId === 'string' ? body.userId.trim().toLowerCase() : ''
    if (!UUID.test(other)) return json({ error: 'Choose a person to message.' }, 400)
    if (other === user.id) return json({ error: 'You cannot message yourself.' }, 400)

    const { data: person, error: personError } = await supabase
      .from('users')
      .select('id, name, avatar_url')
      .eq('id', other)
      .maybeSingle()
    if (personError) throw personError
    if (!person) return json({ error: 'That person could not be found.' }, 404)
    if (await eitherBlocked(supabase, user.id, other)) return json({ error: 'You cannot message this person.' }, 403)

    const [userLow, userHigh] = orderedPair(user.id, other)
    const open = await canMessageFreely(supabase, user.id, other)
    const { data: existing, error: existingError } = await supabase
      .from('conversations')
      .select(CONVERSATION_COLUMNS)
      .eq('user_low', userLow)
      .eq('user_high', userHigh)
      .maybeSingle()
    if (existingError) throw existingError
    if (existing) {
      const conversation = await withCurrentAccess(supabase, existing as ConversationRow, user.id)
      return json({ conversation, person })
    }

    const { data: created, error: createError } = await supabase
      .from('conversations')
      .insert({
        user_low: userLow,
        user_high: userHigh,
        status: open ? 'accepted' : 'pending',
        requested_by: open ? null : user.id,
      })
      .select(CONVERSATION_COLUMNS)
      .single()

    if (createError) {
      if (createError.code === '23505') {
        const { data: raced, error: racedError } = await supabase
          .from('conversations')
          .select(CONVERSATION_COLUMNS)
          .eq('user_low', userLow)
          .eq('user_high', userHigh)
          .single()
        if (racedError) throw racedError
        return json({ conversation: raced, person })
      }
      throw createError
    }

    return json({ conversation: created, person }, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

async function participantConversation(supabase: SupabaseClient, conversationId: string) {
  const { data, error } = await supabase
    .from('conversations')
    .select(CONVERSATION_COLUMNS)
    .eq('id', conversationId)
    .maybeSingle()
  if (error) throw error
  return data as ConversationRow | null
}

export async function handleConversationMessagesGet(request: Request, conversationId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view messages.' }, 401)
    const { user, supabase } = auth
    if (!UUID.test(conversationId)) return json({ error: 'Conversation not found.' }, 404)

    const found = await participantConversation(supabase, conversationId)
    if (!found) return json({ error: 'Conversation not found.' }, 404)
    const conversation = await withCurrentAccess(supabase, found, user.id)
    if (await eitherBlocked(supabase, user.id, otherId(conversation, user.id))) {
      return json({ error: 'This conversation is not available.' }, 403)
    }

    const { data, error } = await supabase
      .from('direct_messages')
      .select(MESSAGE_COLUMNS)
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(200)
    if (error) throw error

    const showReceipts = await sharesReceipts(supabase, user.id)
    if (showReceipts) {
      const now = new Date().toISOString()
      await supabase
        .from('direct_messages')
        .update({ delivered_at: now, read_at: now })
        .eq('conversation_id', conversationId)
        .neq('sender_id', user.id)
        .gt('created_at', privateReadThrough(user))
        .is('read_at', null)
    }

    const people = await loadPeople(supabase, [otherId(conversation, user.id)])
    const person = people.get(otherId(conversation, user.id)) || {
      id: otherId(conversation, user.id),
      name: null,
      avatar_url: null,
    }

    return json({
      messages: ((data || []) as Record<string, unknown>[]).map(presentMessage),
      person,
      conversation: {
        id: conversation.id,
        status: conversation.status,
        requested_by: conversation.requested_by,
      },
      showReceipts,
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
const FILE_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
])

type OutgoingMessage = {
  body: string
  kind: 'text' | 'image' | 'file' | 'gif' | 'contact'
  attachment: Record<string, unknown> | null
}

async function quoteFor(
  supabase: SupabaseClient,
  conversationId: string,
  raw: unknown
): Promise<MessageQuote | null | Response> {
  if (raw == null || raw === '') return null
  const id = typeof raw === 'string' ? raw.trim().toLowerCase() : ''
  if (!UUID.test(id)) return json({ error: 'Choose a message in this conversation to reply to.' }, 400)
  const { data, error } = await supabase
    .from('direct_messages')
    .select('id, sender_id, body, kind')
    .eq('id', id)
    .eq('conversation_id', conversationId)
    .maybeSingle()
  if (error) throw error
  if (!data) return json({ error: 'That message is not in this conversation.' }, 404)
  return {
    id: data.id,
    senderId: data.sender_id,
    body: String(data.body || '').slice(0, 200),
    kind: data.kind || 'text',
  }
}

function withQuote(attachment: Record<string, unknown> | null, quote: MessageQuote | null) {
  if (!quote) return attachment
  return { ...(attachment || {}), quote }
}

function safeFileName(name: string) {
  const cleaned = name.toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-|-$/g, '')
  return cleaned.slice(0, 80) || 'file'
}

async function prepareOutgoingMessage(
  request: Request,
  supabase: SupabaseClient,
  userId: string,
  conversationId: string
): Promise<OutgoingMessage | Response> {
  const contentType = request.headers.get('content-type') || ''
  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData()
    const file = form.get('file')
    const caption = typeof form.get('body') === 'string' ? String(form.get('body')).trim() : ''
    if (!(file instanceof File)) return json({ error: 'Choose a file to send.' }, 400)
    if (caption.length > 1000) return json({ error: 'A message can be at most 1000 characters.' }, 400)

    const isImage = IMAGE_TYPES.has(file.type)
    const isFile = FILE_TYPES.has(file.type)
    if (!isImage && !isFile) return json({ error: 'That file type cannot be sent.' }, 400)
    const limit = isImage ? 5 * 1024 * 1024 : 10 * 1024 * 1024
    if (file.size > limit) return json({ error: isImage ? 'Images must be 5MB or smaller.' : 'Files must be 10MB or smaller.' }, 400)

    const quote = await quoteFor(supabase, conversationId, form.get('replyTo'))
    if (quote instanceof Response) return quote

    const kind = file.type === 'image/gif' ? 'gif' : isImage ? 'image' : 'file'
    const storagePath = `${userId}/${Date.now()}-${safeFileName(file.name)}`
    const bytes = new Uint8Array(await file.arrayBuffer())
    const { error: uploadError } = await supabase.storage.from('message-files').upload(storagePath, bytes, {
      contentType: file.type,
      upsert: false,
    })
    if (uploadError) return json({ error: uploadError.message }, 400)

    return {
      body: caption,
      kind,
      attachment: withQuote({
        url: `${supabaseUrl()}/storage/v1/object/public/message-files/${storagePath}`,
        name: file.name,
        mime: file.type,
        size: file.size,
      }, quote),
    }
  }

  const payload = await request.json() as { body?: unknown; kind?: unknown; attachment?: unknown; replyTo?: unknown }
  const quote = await quoteFor(supabase, conversationId, payload.replyTo)
  if (quote instanceof Response) return quote
  const kind = payload.kind === 'contact' ? 'contact' : 'text'
  const text = typeof payload.body === 'string' ? payload.body.trim() : ''
  if (text.length > 1000) return json({ error: 'A message can be at most 1000 characters.' }, 400)

  if (kind === 'contact') {
    const attachment = payload.attachment as { userId?: unknown; name?: unknown } | null
    const contactId = typeof attachment?.userId === 'string' ? attachment.userId.trim().toLowerCase() : ''
    if (!UUID.test(contactId) || contactId === userId) return json({ error: 'Choose a person to share.' }, 400)
    const { data: person, error } = await supabase.from('users').select('id, name').eq('id', contactId).maybeSingle()
    if (error) throw error
    if (!person) return json({ error: 'That person could not be found.' }, 404)
    const name = person.name?.trim() || 'Member'
    return { body: name, kind: 'contact', attachment: withQuote({ userId: person.id, name }, quote) }
  }

  if (!text) return json({ error: 'Write a message before sending.' }, 400)
  return { body: text, kind: 'text', attachment: withQuote(null, quote) }
}

export async function handleConversationMessagesPost(request: Request, conversationId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to send a message.' }, 401)
    const { user, supabase } = auth
    if (!UUID.test(conversationId)) return json({ error: 'Conversation not found.' }, 404)

    const found = await participantConversation(supabase, conversationId)
    if (!found) return json({ error: 'Conversation not found.' }, 404)
    const conversation = await withCurrentAccess(supabase, found, user.id)
    if (await eitherBlocked(supabase, user.id, otherId(conversation, user.id))) {
      return json({ error: 'You cannot message this person.' }, 403)
    }
    if (conversation.status === 'declined') {
      return json({ error: 'This message request was declined.' }, 403)
    }
    if (conversation.status === 'pending' && !sameId(conversation.requested_by || '', user.id)) {
      return json({ error: 'Accept the message request before you reply.' }, 403)
    }
    if (conversation.status === 'pending') {
      const { count, error: countError } = await supabase
        .from('direct_messages')
        .select('id', { count: 'exact', head: true })
        .eq('conversation_id', conversationId)
      if (countError) throw countError
      if ((count || 0) >= 1) return json({ error: 'Wait until they accept your message.' }, 403)
    }

    const prepared = await prepareOutgoingMessage(request, supabase, user.id, conversationId)
    if (prepared instanceof Response) return prepared

    const { data, error } = await supabase
      .from('direct_messages')
      .insert({
        conversation_id: conversationId,
        sender_id: user.id,
        body: prepared.body,
        kind: prepared.kind,
        attachment: prepared.attachment,
      })
      .select(MESSAGE_COLUMNS)
      .single()
    if (error) throw error

    return json({ message: presentMessage(data as Record<string, unknown>) }, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleConversationPatch(request: Request, conversationId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to respond to this request.' }, 401)
    const { user, supabase } = auth
    if (!UUID.test(conversationId)) return json({ error: 'Conversation not found.' }, 404)

    const conversation = await participantConversation(supabase, conversationId)
    if (!conversation) return json({ error: 'Conversation not found.' }, 404)
    if (await eitherBlocked(supabase, user.id, otherId(conversation, user.id))) {
      return json({ error: 'This conversation is not available.' }, 403)
    }
    if (conversation.status !== 'pending') return json({ error: 'This request is already decided.' }, 400)
    if (!conversation.requested_by || sameId(conversation.requested_by, user.id)) {
      return json({ error: 'Only the other person can accept or decline this request.' }, 403)
    }

    const payload = await request.json() as { status?: unknown }
    const status = payload.status === 'accepted' || payload.status === 'declined' ? payload.status : null
    if (!status) return json({ error: 'Accept or decline the request.' }, 400)

    const { data, error } = await supabase
      .from('conversations')
      .update({ status })
      .eq('id', conversationId)
      .select(CONVERSATION_COLUMNS)
      .single()
    if (error) throw error

    return json({ conversation: data })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
