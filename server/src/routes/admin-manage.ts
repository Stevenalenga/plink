import { isSuperAdminEmail } from '../../../lib/admin'
import { getAuth } from '../lib/auth'
import { sendEmail } from '../lib/email'
import { sendPush } from '../lib/push'
import { errorMessage, json } from '../lib/http'
import { createServiceRoleClient } from '../lib/supabase'
import type { SupabaseClient, User } from '@supabase/supabase-js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function requireSuperAdmin(request: Request): Promise<{ user: User; admin: SupabaseClient } | Response> {
  const auth = await getAuth(request)
  if (auth instanceof Response) return auth
  if (!isSuperAdminEmail(auth.user.email)) return json({ error: 'Forbidden' }, 403)
  const admin = createServiceRoleClient()
  if (!admin) return json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' }, 503)
  return { user: auth.user, admin }
}

export async function handleAdminLocationsGet(request: Request): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    const { data, error, count } = await gate.admin
      .from('locations')
      .select('id, name, visibility, lat, lng, created_at, expires_at, user_id, users (name, email)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) throw error
    return json({ locations: data || [], total: count || 0 })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminLocationPatch(request: Request, locationId: string): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    if (!UUID.test(locationId)) return json({ error: 'Location not found' }, 404)
    const body = await request.json() as { visibility?: unknown }
    const visibility = body.visibility
    if (visibility !== 'public' && visibility !== 'followers' && visibility !== 'private') {
      return json({ error: 'Visibility must be public, followers, or private' }, 400)
    }
    const { error } = await gate.admin.from('locations').update({ visibility }).eq('id', locationId)
    if (error) return json({ error: error.message }, 400)
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminLocationDelete(request: Request, locationId: string): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    if (!UUID.test(locationId)) return json({ error: 'Location not found' }, 404)
    const { error } = await gate.admin.from('locations').delete().eq('id', locationId)
    if (error) return json({ error: error.message }, 400)
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminProductsGet(request: Request): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    const { data, error, count } = await gate.admin
      .from('products')
      .select('id, title, status, visibility, price, currency, expires_at, created_at, user_id, users (name, email)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .limit(200)
    if (error) throw error
    return json({ products: data || [], total: count || 0 })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminProductDelete(request: Request, productId: string): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    if (!UUID.test(productId)) return json({ error: 'Ad not found' }, 404)

    const { data: images } = await gate.admin.from('product_images').select('storage_path').eq('product_id', productId)
    const paths = (images || []).map((image) => image.storage_path).filter(Boolean)
    if (paths.length > 0) {
      await gate.admin.storage.from('product-images').remove(paths)
    }
    const { error } = await gate.admin.from('products').delete().eq('id', productId)
    if (error) return json({ error: error.message }, 400)
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

function noticeParts(kind: string) {
  if (!kind.startsWith('admin_notice:')) return { id: kind, message: kind }
  const rest = kind.slice('admin_notice:'.length)
  const split = rest.indexOf(':')
  if (split < 0) return { id: rest, message: rest }
  return { id: rest.slice(0, split), message: rest.slice(split + 1) }
}

export async function handleAdminNoticesGet(request: Request): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate

    const groups = new Map<string, { id: string; created_at: string; message: string; recipientCount: number }>()
    const pageSize = 1000
    let from = 0
    while (from < 20000) {
      const { data, error } = await gate.admin
        .from('notifications')
        .select('kind, created_at')
        .like('kind', 'admin_notice:%')
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1)
      if (error) throw error
      const rows = data || []
      let sawOlderNotice = false
      for (const row of rows) {
        const current = groups.get(row.kind)
        if (current) {
          current.recipientCount += 1
          continue
        }
        if (groups.size >= 20) {
          sawOlderNotice = true
          continue
        }
        const parts = noticeParts(row.kind)
        groups.set(row.kind, {
          id: parts.id,
          created_at: row.created_at,
          message: parts.message,
          recipientCount: 1,
        })
      }
      if (rows.length < pageSize || sawOlderNotice) break
      from += rows.length
    }

    return json({ notices: [...groups.values()] })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminNoticesPost(request: Request): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    const body = await request.json() as { message?: unknown; userId?: unknown }
    const message = typeof body.message === 'string' ? body.message.trim() : ''
    if (message.length < 3 || message.length > 500) {
      return json({ error: 'Write a message between 3 and 500 characters' }, 400)
    }

    let recipients: { id: string; email: string | null }[] = []
    if (typeof body.userId === 'string' && body.userId) {
      if (!UUID.test(body.userId)) return json({ error: 'Choose a user' }, 400)
      const { data, error } = await gate.admin.from('users').select('id, email').eq('id', body.userId).maybeSingle()
      if (error) throw error
      if (!data) return json({ error: 'User not found' }, 404)
      recipients = [data]
    } else {
      const { data, error } = await gate.admin.from('users').select('id, email')
      if (error) throw error
      recipients = data || []
    }
    if (recipients.length === 0) return json({ error: 'There are no users to notify' }, 400)

    const kind = `admin_notice:${crypto.randomUUID()}:${message}`
    const rows = recipients.map((person) => ({ user_id: person.id, kind, product_id: null }))
    const noticeIds = new Map<string, string>()
    for (let index = 0; index < rows.length; index += 100) {
      const { data, error } = await gate.admin
        .from('notifications')
        .insert(rows.slice(index, index + 100))
        .select('id, user_id')
      if (error) return json({ error: error.message }, 400)
      for (const row of data || []) noticeIds.set(String(row.user_id), String(row.id))
    }

    let emailed = 0
    for (const person of recipients) {
      const notificationId = noticeIds.get(person.id)
      if (notificationId) {
        await sendPush(person.id, {
          title: 'MapSocial',
          body: message,
          data: { notificationId, kind },
        })
      }
      if (!person.email) continue
      const sent = await sendEmail(person.email, 'A message from MapSocial', message)
      if (sent) emailed += 1
    }

    return json({ sent: recipients.length, emailed })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

type ReportRow = {
  id: string
  reporter_id: string
  target_type: string
  target_id: string
  reason: string
  status: string
  created_at: string
}

export async function handleAdminReportsGet(request: Request): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    const { data, error } = await gate.admin
      .from('reports')
      .select('id, reporter_id, target_type, target_id, reason, status, created_at')
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(100)
    if (error) throw error
    const reports = (data || []) as ReportRow[]
    const idsFor = (type: string) => [...new Set(reports.filter((row) => row.target_type === type).map((row) => row.target_id))]
    const userIds = [...new Set([
      ...reports.map((row) => row.reporter_id),
      ...idsFor('user'),
    ])]
    const [peopleResult, placesResult, adsResult, messagesResult, commentsResult, reviewsResult] = await Promise.all([
      userIds.length ? gate.admin.from('users').select('id, name, email').in('id', userIds) : Promise.resolve({ data: [], error: null }),
      idsFor('location').length ? gate.admin.from('locations').select('id, name, user_id').in('id', idsFor('location')) : Promise.resolve({ data: [], error: null }),
      idsFor('product').length ? gate.admin.from('products').select('id, title, user_id').in('id', idsFor('product')) : Promise.resolve({ data: [], error: null }),
      idsFor('message').length ? gate.admin.from('direct_messages').select('id, body, sender_id').in('id', idsFor('message')) : Promise.resolve({ data: [], error: null }),
      idsFor('comment').length ? gate.admin.from('comments').select('id, body, author_id').in('id', idsFor('comment')) : Promise.resolve({ data: [], error: null }),
      idsFor('review').length ? gate.admin.from('place_reviews').select('id, body, rating, reviewer_id').in('id', idsFor('review')) : Promise.resolve({ data: [], error: null }),
    ])
    if (peopleResult.error) throw peopleResult.error
    if (placesResult.error) throw placesResult.error
    if (adsResult.error) throw adsResult.error
    if (messagesResult.error) throw messagesResult.error
    if (commentsResult.error) throw commentsResult.error
    if (reviewsResult.error) throw reviewsResult.error

    const people = new Map((peopleResult.data || []).map((person) => [person.id, person]))
    const places = new Map((placesResult.data || []).map((place) => [place.id, place]))
    const ads = new Map((adsResult.data || []).map((ad) => [ad.id, ad]))
    const messages = new Map((messagesResult.data || []).map((message) => [message.id, message]))
    const comments = new Map((commentsResult.data || []).map((comment) => [comment.id, comment]))
    const reviews = new Map((reviewsResult.data || []).map((review) => [review.id, review]))
    const senderIds = [...new Set((messagesResult.data || []).map((message) => message.sender_id).filter((id) => !people.has(id)))]
    if (senderIds.length) {
      const { data: senders, error: senderError } = await gate.admin.from('users').select('id, name, email').in('id', senderIds)
      if (senderError) throw senderError
      for (const person of senders || []) people.set(person.id, person)
    }

    return json({
      reports: reports.map((report) => {
        const reporter = people.get(report.reporter_id) || null
        let targetLabel = 'Removed'
        let subjectUserId: string | null = null
        if (report.target_type === 'user') {
          const person = people.get(report.target_id)
          targetLabel = person?.name || person?.email || 'Person'
          subjectUserId = report.target_id
        } else if (report.target_type === 'location') {
          const place = places.get(report.target_id)
          targetLabel = place?.name || 'Place'
          subjectUserId = place?.user_id || null
        } else if (report.target_type === 'product') {
          const ad = ads.get(report.target_id)
          targetLabel = ad?.title || 'Ad'
          subjectUserId = ad?.user_id || null
        } else if (report.target_type === 'message') {
          const message = messages.get(report.target_id)
          const excerpt = String(message?.body || '').trim().slice(0, 120)
          targetLabel = excerpt || 'Message'
          subjectUserId = message?.sender_id || null
        } else if (report.target_type === 'comment') {
          const comment = comments.get(report.target_id)
          const excerpt = String(comment?.body || '').trim().slice(0, 120)
          targetLabel = excerpt || 'Comment'
          subjectUserId = comment?.author_id || null
        } else if (report.target_type === 'review') {
          const review = reviews.get(report.target_id)
          const excerpt = String(review?.body || '').trim().slice(0, 120)
          targetLabel = excerpt || (review ? `${review.rating} star review` : 'Review')
          subjectUserId = review?.reviewer_id || null
        }
        return {
          id: report.id,
          created_at: report.created_at,
          reason: report.reason,
          targetType: report.target_type,
          targetId: report.target_id,
          targetLabel,
          subjectUserId,
          reporter: reporter ? { id: reporter.id, name: reporter.name, email: reporter.email } : null,
        }
      }),
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminCommentDelete(request: Request, commentId: string): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    if (!UUID.test(commentId)) return json({ error: 'Comment not found.' }, 404)
    const { error } = await gate.admin.from('comments').delete().eq('id', commentId)
    if (error) throw error
    return json({ ok: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminReviewDelete(request: Request, reviewId: string): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    if (!UUID.test(reviewId)) return json({ error: 'Review not found.' }, 404)
    const { error } = await gate.admin.from('place_reviews').delete().eq('id', reviewId)
    if (error) throw error
    return json({ ok: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminReportPatch(request: Request, reportId: string): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    if (!UUID.test(reportId)) return json({ error: 'Report not found.' }, 404)
    const body = await request.json() as { status?: unknown }
    const status = body.status === 'dismissed' || body.status === 'actioned' ? body.status : ''
    if (!status) return json({ error: 'Dismiss the report or mark it handled.' }, 400)
    const { error } = await gate.admin.from('reports').update({ status }).eq('id', reportId).eq('status', 'open')
    if (error) throw error
    return json({ ok: true, status })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
