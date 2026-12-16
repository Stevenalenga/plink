import type { SupabaseClient } from '@supabase/supabase-js'
import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { loadSafety } from '../lib/safety'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const TARGETS = new Set(['user', 'location', 'product', 'message', 'comment', 'review'])

function otherId(value: string) {
  const id = value.trim().toLowerCase()
  return UUID.test(id) ? id : ''
}

async function personExists(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase.from('users').select('id').eq('id', userId).maybeSingle()
  if (error) throw error
  return Boolean(data)
}

export async function handleSafetyGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view these controls.' }, 401)
    const safety = await loadSafety(auth.supabase, auth.user.id)
    return json({ blocked: [...safety.blocked], muted: [...safety.muted] })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleBlockPost(request: Request, userId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to block someone.' }, 401)
    const other = otherId(userId)
    if (!other || other === auth.user.id.toLowerCase()) return json({ error: 'Choose a person to block.' }, 400)
    if (!(await personExists(auth.supabase, other))) return json({ error: 'That person could not be found.' }, 404)

    const { error } = await auth.supabase.from('user_blocks').insert({ blocker_id: auth.user.id, blocked_id: other })
    if (error && error.code !== '23505') throw error
    await auth.supabase.from('user_mutes').delete().eq('muter_id', auth.user.id).eq('muted_id', other)
    await auth.supabase.from('followers').delete().or(`and(follower_id.eq.${auth.user.id},following_id.eq.${other}),and(follower_id.eq.${other},following_id.eq.${auth.user.id})`)
    return json({ blocked: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleBlockDelete(request: Request, userId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to update a block.' }, 401)
    const other = otherId(userId)
    if (!other) return json({ error: 'That person could not be found.' }, 404)
    const { error } = await auth.supabase.from('user_blocks').delete().eq('blocker_id', auth.user.id).eq('blocked_id', other)
    if (error) throw error
    return json({ blocked: false })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleMutePost(request: Request, userId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to mute someone.' }, 401)
    const other = otherId(userId)
    if (!other || other === auth.user.id.toLowerCase()) return json({ error: 'Choose a person to mute.' }, 400)
    if (!(await personExists(auth.supabase, other))) return json({ error: 'That person could not be found.' }, 404)
    const safety = await loadSafety(auth.supabase, auth.user.id)
    if (safety.blocked.has(other)) return json({ error: 'Unblock this person before muting them.' }, 400)

    const { error } = await auth.supabase.from('user_mutes').insert({ muter_id: auth.user.id, muted_id: other })
    if (error && error.code !== '23505') throw error
    return json({ muted: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleMuteDelete(request: Request, userId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to update a mute.' }, 401)
    const other = otherId(userId)
    if (!other) return json({ error: 'That person could not be found.' }, 404)
    const { error } = await auth.supabase.from('user_mutes').delete().eq('muter_id', auth.user.id).eq('muted_id', other)
    if (error) throw error
    return json({ muted: false })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

async function targetAllowed(supabase: SupabaseClient, reporterId: string, targetType: string, targetId: string) {
  if (targetType === 'user') {
    if (targetId === reporterId.toLowerCase()) return false
    return personExists(supabase, targetId)
  }
  if (targetType === 'location') {
    const { data, error } = await supabase.from('locations').select('id').eq('id', targetId).maybeSingle()
    if (error) throw error
    return Boolean(data)
  }
  if (targetType === 'product') {
    const { data, error } = await supabase.from('products').select('id').eq('id', targetId).maybeSingle()
    if (error) throw error
    return Boolean(data)
  }
  if (targetType === 'comment') {
    const { data, error } = await supabase.from('comments').select('id').eq('id', targetId).maybeSingle()
    if (error) throw error
    return Boolean(data)
  }
  if (targetType === 'review') {
    const { data, error } = await supabase.from('place_reviews').select('id').eq('id', targetId).maybeSingle()
    if (error) throw error
    return Boolean(data)
  }
  const { data, error } = await supabase.from('direct_messages').select('id, conversation_id').eq('id', targetId).maybeSingle()
  if (error) throw error
  if (!data) return false
  const { data: conversation, error: conversationError } = await supabase
    .from('conversations')
    .select('user_low, user_high')
    .eq('id', data.conversation_id)
    .maybeSingle()
  if (conversationError) throw conversationError
  if (!conversation) return false
  const me = reporterId.toLowerCase()
  return String(conversation.user_low).toLowerCase() === me || String(conversation.user_high).toLowerCase() === me
}

export async function handleReportPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to send a report.' }, 401)
    const body = await request.json() as { targetType?: unknown; targetId?: unknown; reason?: unknown }
    const targetType = typeof body.targetType === 'string' ? body.targetType : ''
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim().toLowerCase() : ''
    const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
    if (!TARGETS.has(targetType) || !UUID.test(targetId)) return json({ error: 'Choose what to report.' }, 400)
    if (reason.length < 1 || reason.length > 500) return json({ error: 'A report can be at most 500 characters.' }, 400)
    if (!(await targetAllowed(auth.supabase, auth.user.id, targetType, targetId))) {
      return json({ error: 'That report could not be filed.' }, 404)
    }

    const { error } = await auth.supabase.from('reports').insert({
      reporter_id: auth.user.id,
      target_type: targetType,
      target_id: targetId,
      reason,
    })
    if (error) throw error
    return json({ ok: true }, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
