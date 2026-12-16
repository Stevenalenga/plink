import type { SupabaseClient } from '@supabase/supabase-js'
import { getAuth, getOptionalAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { notifySocial } from '../lib/notices'
import { eitherBlocked, hideFromViewer, loadSafety, type SafetySets } from '../lib/safety'
import { viewerCanSee } from '../lib/sellzone'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type Target = {
  type: 'location' | 'product'
  id: string
  ownerId: string
  title: string
}

function hiddenAuthor(authorId: string, safety: SafetySets | null) {
  if (!safety) return false
  const id = authorId.toLowerCase()
  return safety.blocked.has(id) || safety.blockedBy.has(id) || safety.muted.has(id)
}

async function mutedEitherWay(supabase: SupabaseClient, a: string, b: string) {
  const [left, right] = await Promise.all([loadSafety(supabase, a), loadSafety(supabase, b)])
  return left.muted.has(b.toLowerCase()) || right.muted.has(a.toLowerCase())
}

async function canSeeLocation(supabase: SupabaseClient, locationId: string, viewerId: string | null) {
  const { data: location, error } = await supabase
    .from('locations')
    .select('id, user_id, name, visibility')
    .eq('id', locationId)
    .maybeSingle()
  if (error) throw error
  if (!location) return null
  if (viewerId && location.user_id === viewerId) return location
  if (viewerId) {
    const safety = await loadSafety(supabase, viewerId)
    if (hideFromViewer(location.user_id, location.visibility, safety)) return null
    const { data: share, error: shareError } = await supabase
      .from('location_followers')
      .select('follower_id')
      .eq('location_id', location.id)
      .eq('follower_id', viewerId)
      .maybeSingle()
    if (shareError) throw shareError
    if (share) return location
  }
  if (location.visibility === 'public') return location
  if (!viewerId || location.visibility !== 'followers') return null
  const { data: shares, error: sharesError } = await supabase
    .from('location_followers')
    .select('follower_id')
    .eq('location_id', location.id)
  if (sharesError) throw sharesError
  if ((shares || []).length > 0) return null
  const { data: follow, error: followError } = await supabase
    .from('followers')
    .select('id')
    .eq('follower_id', viewerId)
    .eq('following_id', location.user_id)
    .limit(1)
  if (followError) throw followError
  return follow && follow.length > 0 ? location : null
}

async function visibleTarget(supabase: SupabaseClient, type: string, id: string, viewerId: string | null): Promise<Target | null> {
  if (type === 'location') {
    const location = await canSeeLocation(supabase, id, viewerId)
    if (!location) return null
    return { type: 'location', id: location.id, ownerId: location.user_id, title: location.name }
  }
  if (type !== 'product') return null
  const { data: product, error } = await supabase
    .from('products')
    .select('id, user_id, title, visibility, status, expires_at')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!product) return null
  if (viewerId && product.user_id !== viewerId) {
    const safety = await loadSafety(supabase, viewerId)
    if (hideFromViewer(product.user_id, product.visibility, safety)) return null
  }
  if (!(await viewerCanSee(supabase, product, viewerId))) return null
  return { type: 'product', id: product.id, ownerId: product.user_id, title: product.title }
}

async function presentAuthors(supabase: SupabaseClient, ids: string[]) {
  const unique = [...new Set(ids)]
  if (unique.length === 0) return new Map<string, { id: string; name: string | null }>()
  const { data, error } = await supabase.from('users').select('id, name').in('id', unique)
  if (error) throw error
  return new Map((data || []).map((person) => [person.id, { id: person.id, name: person.name }]))
}

export async function handleCommentsGet(request: Request): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const url = new URL(request.url)
    const targetType = url.searchParams.get('targetType') || ''
    const targetId = (url.searchParams.get('targetId') || '').toLowerCase()
    if (!UUID.test(targetId)) return json({ error: 'Choose a place or an ad.' }, 400)
    const target = await visibleTarget(supabase, targetType, targetId, user?.id || null)
    if (!target) return json({ error: 'That place or ad could not be found.' }, 404)

    const { data, error } = await supabase
      .from('comments')
      .select('id, author_id, body, created_at')
      .eq('target_type', target.type)
      .eq('target_id', target.id)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) throw error
    const safety = user ? await loadSafety(supabase, user.id) : null
    const rows = (data || []).filter((row) => !hiddenAuthor(row.author_id, safety))
    const people = await presentAuthors(supabase, rows.map((row) => row.author_id))
    return json({
      comments: rows.map((row) => ({
        id: row.id,
        body: row.body,
        created_at: row.created_at,
        author: people.get(row.author_id) || { id: row.author_id, name: null },
      })),
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleCommentsPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to comment.' }, 401)
    const { user, supabase } = auth
    const body = await request.json() as { targetType?: unknown; targetId?: unknown; body?: unknown }
    const targetType = typeof body.targetType === 'string' ? body.targetType : ''
    const targetId = typeof body.targetId === 'string' ? body.targetId.trim().toLowerCase() : ''
    const text = typeof body.body === 'string' ? body.body.trim() : ''
    if (!UUID.test(targetId) || (targetType !== 'location' && targetType !== 'product')) {
      return json({ error: 'Choose a place or an ad.' }, 400)
    }
    if (text.length < 1 || text.length > 500) return json({ error: 'A comment can be at most 500 characters.' }, 400)
    const target = await visibleTarget(supabase, targetType, targetId, user.id)
    if (!target) return json({ error: 'That place or ad could not be found.' }, 404)
    if (target.ownerId !== user.id) {
      if (await eitherBlocked(supabase, user.id, target.ownerId) || await mutedEitherWay(supabase, user.id, target.ownerId)) {
        return json({ error: 'You cannot comment here.' }, 403)
      }
    }

    const { data, error } = await supabase
      .from('comments')
      .insert({ author_id: user.id, target_type: target.type, target_id: target.id, body: text })
      .select('id, body, created_at')
      .single()
    if (error) throw error
    await notifySocial(supabase, {
      userId: target.ownerId,
      actorId: user.id,
      kind: 'comment',
      sourceId: data.id,
      productId: target.type === 'product' ? target.id : null,
      locationId: target.type === 'location' ? target.id : null,
    })
    return json({ comment: { ...data, author: { id: user.id, name: null } } }, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleCommentDelete(request: Request, commentId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to remove a comment.' }, 401)
    const { user, supabase } = auth
    if (!UUID.test(commentId)) return json({ error: 'Comment not found.' }, 404)
    const { data: comment, error } = await supabase
      .from('comments')
      .select('id, author_id, target_type, target_id')
      .eq('id', commentId)
      .maybeSingle()
    if (error) throw error
    if (!comment) return json({ error: 'Comment not found.' }, 404)
    let ownerId = ''
    if (comment.target_type === 'location') {
      const { data } = await supabase.from('locations').select('user_id').eq('id', comment.target_id).maybeSingle()
      ownerId = data?.user_id || ''
    } else {
      const { data } = await supabase.from('products').select('user_id').eq('id', comment.target_id).maybeSingle()
      ownerId = data?.user_id || ''
    }
    if (comment.author_id !== user.id && ownerId !== user.id) return json({ error: 'You cannot remove this comment.' }, 403)
    const { error: deleteError } = await supabase.from('comments').delete().eq('id', commentId)
    if (deleteError) throw deleteError
    return json({ ok: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleLocationReviewGet(request: Request, locationId: string): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    if (!UUID.test(locationId)) return json({ error: 'Place not found.' }, 404)
    const location = await canSeeLocation(supabase, locationId, user?.id || null)
    if (!location) return json({ error: 'Place not found.' }, 404)
    const { data, error } = await supabase
      .from('place_reviews')
      .select('id, reviewer_id, rating, body, created_at')
      .eq('location_id', location.id)
      .order('created_at', { ascending: false })
    if (error) throw error
    const safety = user ? await loadSafety(supabase, user.id) : null
    const rows = (data || []).filter((row) => !hiddenAuthor(row.reviewer_id, safety))
    const people = await presentAuthors(supabase, rows.map((row) => row.reviewer_id))
    const count = rows.length
    const average = count ? rows.reduce((sum, row) => sum + Number(row.rating), 0) / count : 0
    const mine = user ? rows.find((row) => row.reviewer_id === user.id) || null : null
    return json({
      average,
      count,
      mine: mine ? { id: mine.id, rating: mine.rating, body: mine.body } : null,
      reviews: rows.map((row) => ({
        id: row.id,
        rating: row.rating,
        body: row.body,
        created_at: row.created_at,
        author: people.get(row.reviewer_id) || { id: row.reviewer_id, name: null },
      })),
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleLocationReviewPut(request: Request, locationId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to review this place.' }, 401)
    const { user, supabase } = auth
    if (!UUID.test(locationId)) return json({ error: 'Place not found.' }, 404)
    const location = await canSeeLocation(supabase, locationId, user.id)
    if (!location) return json({ error: 'Place not found.' }, 404)
    if (location.user_id !== user.id) {
      if (await eitherBlocked(supabase, user.id, location.user_id) || await mutedEitherWay(supabase, user.id, location.user_id)) {
        return json({ error: 'You cannot review this place.' }, 403)
      }
    }
    const payload = await request.json() as { rating?: unknown; body?: unknown }
    const rating = Number(payload.rating)
    const text = typeof payload.body === 'string' ? payload.body.trim() : ''
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: 'Choose a rating from 1 to 5.' }, 400)
    if (text.length > 500) return json({ error: 'A review can be at most 500 characters.' }, 400)

    const { data: existing, error: existingError } = await supabase
      .from('place_reviews')
      .select('id')
      .eq('location_id', location.id)
      .eq('reviewer_id', user.id)
      .maybeSingle()
    if (existingError) throw existingError

    const saved = existing
      ? await supabase.from('place_reviews').update({ rating, body: text }).eq('id', existing.id).select('id, rating, body').single()
      : await supabase.from('place_reviews').insert({
          reviewer_id: user.id,
          location_id: location.id,
          rating,
          body: text,
        }).select('id, rating, body').single()
    if (saved.error) throw saved.error
    await notifySocial(supabase, {
      userId: location.user_id,
      actorId: user.id,
      kind: 'review',
      sourceId: saved.data.id,
      locationId: location.id,
    })
    return json({ review: saved.data })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
