import type { SupabaseClient } from '@supabase/supabase-js'
import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'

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

function otherId(row: ConversationRow, userId: string) {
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

type MessagePreview = {
  conversation_id: string
  sender_id: string
  body: string
  created_at: string
  read_at: string | null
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

    const rows = (data || []) as ConversationRow[]
    if (rows.length === 0) return json({ conversations: [], unread: 0 })

    const ids = rows.map((row) => row.id)
    const people = await loadPeople(supabase, rows.map((row) => otherId(row, user.id)))
    const { data: recent, error: recentError } = await supabase
      .from('direct_messages')
      .select('conversation_id, sender_id, body, created_at, read_at')
      .in('conversation_id', ids)
      .order('created_at', { ascending: false })
      .limit(1000)
    if (recentError) throw recentError

    const lastByConversation = new Map<string, { body: string; sender_id: string; created_at: string }>()
    const unreadByConversation = new Map<string, number>()
    for (const message of (recent || []) as MessagePreview[]) {
      if (!lastByConversation.has(message.conversation_id)) {
        lastByConversation.set(message.conversation_id, {
          body: message.body,
          sender_id: message.sender_id,
          created_at: message.created_at,
        })
      }
      if (!message.read_at && message.sender_id !== user.id) {
        unreadByConversation.set(message.conversation_id, (unreadByConversation.get(message.conversation_id) || 0) + 1)
      }
    }

    let unread = 0
    const conversations = rows.map((row) => {
      const count = unreadByConversation.get(row.id) || 0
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

    const { data, error } = await supabase
      .from('direct_messages')
      .select('id, conversation_id, sender_id, body, created_at, read_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true })
      .limit(200)
    if (error) throw error

    await supabase
      .from('direct_messages')
      .update({ read_at: new Date().toISOString() })
      .eq('conversation_id', conversationId)
      .neq('sender_id', user.id)
      .is('read_at', null)

    const people = await loadPeople(supabase, [otherId(conversation, user.id)])
    const person = people.get(otherId(conversation, user.id)) || {
      id: otherId(conversation, user.id),
      name: null,
      avatar_url: null,
    }

    return json({
      messages: data || [],
      person,
      conversation: {
        id: conversation.id,
        status: conversation.status,
        requested_by: conversation.requested_by,
      },
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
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

    const payload = await request.json() as { body?: unknown }
    const text = typeof payload.body === 'string' ? payload.body.trim() : ''
    if (!text) return json({ error: 'Write a message before sending.' }, 400)
    if (text.length > 1000) return json({ error: 'A message can be at most 1000 characters.' }, 400)

    const { data, error } = await supabase
      .from('direct_messages')
      .insert({ conversation_id: conversationId, sender_id: user.id, body: text })
      .select('id, conversation_id, sender_id, body, created_at, read_at')
      .single()
    if (error) throw error

    return json({ message: data }, 201)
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
