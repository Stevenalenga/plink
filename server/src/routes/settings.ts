import { createClient } from '@supabase/supabase-js'
import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { supabaseAnonKey, supabaseUrl } from '../lib/supabase'

async function syncAuthProfile(request: Request, profile: { name?: string; avatar_url?: string }) {
  const header = request.headers.get('authorization') || ''
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  if (!token) return
  const client = createClient(supabaseUrl(), supabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  const data: Record<string, string> = {}
  if (profile.name) {
    data.name = profile.name
    data.full_name = profile.name
  }
  if (profile.avatar_url) data.avatar_url = profile.avatar_url
  if (Object.keys(data).length === 0) return
  await client.auth.updateUser({ data })
}

export async function handleReceiptsGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view settings.' }, 401)
    const { user, supabase } = auth
    const { data, error } = await supabase.from('users').select('share_message_receipts').eq('id', user.id).maybeSingle()
    if (error) throw error
    return json({ share: data?.share_message_receipts !== false })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleReceiptsPatch(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to change settings.' }, 401)
    const { user, supabase } = auth
    const body = await request.json() as { share?: unknown }
    if (typeof body.share !== 'boolean') return json({ error: 'Choose whether messages show as delivered.' }, 400)
    const { error } = await supabase.from('users').update({ share_message_receipts: body.share }).eq('id', user.id)
    if (error) throw error
    return json({ share: body.share })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProfileGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view your profile.' }, 401)
    const { user, supabase } = auth
    const { data, error } = await supabase.from('users').select('id, name, bio, avatar_url').eq('id', user.id).maybeSingle()
    if (error) throw error
    return json({ profile: data })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProfilePatch(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to edit your profile.' }, 401)
    const { user, supabase } = auth
    const body = await request.json() as { name?: unknown; bio?: unknown }
    const name = typeof body.name === 'string' ? body.name.trim() : ''
    const bio = typeof body.bio === 'string' ? body.bio.trim() : ''
    if (name.length < 1 || name.length > 80) return json({ error: 'A name can be at most 80 characters.' }, 400)
    if (bio.length > 160) return json({ error: 'A bio can be at most 160 characters.' }, 400)
    const { error } = await supabase.from('users').update({ name, bio }).eq('id', user.id)
    if (error) throw error
    await syncAuthProfile(request, { name })
    return json({ name, bio })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAvatarPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to change your photo.' }, 401)
    const { user, supabase } = auth
    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return json({ error: 'Choose a photo.' }, 400)
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      return json({ error: 'Use a JPEG, PNG, WEBP, or GIF photo.' }, 400)
    }
    if (file.size > 5 * 1024 * 1024) return json({ error: 'A photo can be at most 5 MB.' }, 400)
    const path = `${user.id}/avatar`
    const bytes = new Uint8Array(await file.arrayBuffer())
    const { error: uploadError } = await supabase.storage.from('avatars').upload(path, bytes, {
      contentType: file.type,
      upsert: true,
    })
    if (uploadError) throw uploadError
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    const avatarUrl = `${data.publicUrl}?v=${Date.now()}`
    const { error } = await supabase.from('users').update({ avatar_url: avatarUrl }).eq('id', user.id)
    if (error) throw error
    await syncAuthProfile(request, { avatar_url: avatarUrl })
    return json({ avatar_url: avatarUrl })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
