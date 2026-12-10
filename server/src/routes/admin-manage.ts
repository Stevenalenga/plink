import { isSuperAdminEmail } from '../../../lib/admin'
import { getAuth } from '../lib/auth'
import { sendEmail } from '../lib/email'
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

function noticeMessage(kind: string) {
  if (!kind.startsWith('admin_notice:')) return kind
  const rest = kind.slice('admin_notice:'.length)
  const split = rest.indexOf(':')
  return split < 0 ? rest : rest.slice(split + 1)
}

export async function handleAdminNoticesGet(request: Request): Promise<Response> {
  try {
    const gate = await requireSuperAdmin(request)
    if (gate instanceof Response) return gate
    const { data, error } = await gate.admin
      .from('notifications')
      .select('id, user_id, kind, created_at, users (name, email)')
      .like('kind', 'admin_notice:%')
      .order('created_at', { ascending: false })
      .limit(40)
    if (error) throw error
    const notices = (data || []).map((row) => ({
      id: row.id,
      created_at: row.created_at,
      message: noticeMessage(row.kind),
      users: row.users,
    }))
    return json({ notices })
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
    for (let index = 0; index < rows.length; index += 100) {
      const { error } = await gate.admin.from('notifications').insert(rows.slice(index, index + 100))
      if (error) return json({ error: error.message }, 400)
    }

    let emailed = 0
    for (const person of recipients) {
      if (!person.email) continue
      const sent = await sendEmail(person.email, 'A message from MapSocial', message)
      if (sent) emailed += 1
    }

    return json({ sent: recipients.length, emailed })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
