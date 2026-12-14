import type { SupabaseClient } from '@supabase/supabase-js'
import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DEFAULT_COLLECTIONS = ['Favorites', 'Want to go']
const MAX_COLLECTIONS = 30

type CollectionRow = { id: string; name: string; created_at: string }

function cleanName(value: unknown) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : ''
}

async function listCollections(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase
    .from('bookmark_collections')
    .select('id, name, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) throw error
  let rows = (data || []) as CollectionRow[]
  if (rows.length === 0) {
    const { data: created, error: insertError } = await supabase
      .from('bookmark_collections')
      .insert(DEFAULT_COLLECTIONS.map((name) => ({ user_id: userId, name })))
      .select('id, name, created_at')
    if (insertError) throw insertError
    rows = (created || []) as CollectionRow[]
  }

  const { data: places, error: placesError } = await supabase
    .from('bookmark_places')
    .select('collection_id, location_id')
    .eq('user_id', userId)
  if (placesError) throw placesError

  const idsByCollection = new Map<string, string[]>()
  for (const place of places || []) {
    const list = idsByCollection.get(place.collection_id) || []
    list.push(place.location_id)
    idsByCollection.set(place.collection_id, list)
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    locationIds: idsByCollection.get(row.id) || [],
  }))
}

async function ownCollection(supabase: SupabaseClient, userId: string, collectionId: string) {
  const { data, error } = await supabase
    .from('bookmark_collections')
    .select('id, name')
    .eq('id', collectionId)
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  return data
}

async function viewerCanSave(supabase: SupabaseClient, userId: string, locationId: string) {
  const { data: location, error } = await supabase
    .from('locations')
    .select('id, user_id, visibility')
    .eq('id', locationId)
    .maybeSingle()
  if (error) throw error
  if (!location) return false
  if (location.user_id === userId || location.visibility === 'public') return true

  const { data: shared, error: sharedError } = await supabase
    .from('location_followers')
    .select('location_id')
    .eq('location_id', locationId)
    .eq('follower_id', userId)
    .maybeSingle()
  if (sharedError) throw sharedError
  if (shared) return true

  if (location.visibility !== 'followers') return false
  const { data: follow, error: followError } = await supabase
    .from('followers')
    .select('follower_id')
    .eq('follower_id', userId)
    .eq('following_id', location.user_id)
    .maybeSingle()
  if (followError) throw followError
  return Boolean(follow)
}

export async function handleBookmarksGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view bookmarks.' }, 401)
    const collections = await listCollections(auth.supabase, auth.user.id)
    return json({ collections })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleBookmarksPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to create a collection.' }, 401)
    const body = await request.json() as { name?: unknown }
    const name = cleanName(body.name)
    if (name.length < 1 || name.length > 40) return json({ error: 'A collection name can be 1 to 40 characters.' }, 400)

    const { count, error: countError } = await auth.supabase
      .from('bookmark_collections')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', auth.user.id)
    if (countError) throw countError
    if ((count || 0) >= MAX_COLLECTIONS) return json({ error: 'You can keep up to 30 collections.' }, 400)

    const { data, error } = await auth.supabase
      .from('bookmark_collections')
      .insert({ user_id: auth.user.id, name })
      .select('id, name')
      .single()
    if (error) {
      if (error.code === '23505') return json({ error: 'You already have a collection with that name.' }, 400)
      throw error
    }
    return json({ collection: { id: data.id, name: data.name, locationIds: [] } }, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleBookmarkDelete(request: Request, collectionId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to remove a collection.' }, 401)
    if (!UUID.test(collectionId)) return json({ error: 'Collection not found.' }, 404)
    const { error } = await auth.supabase
      .from('bookmark_collections')
      .delete()
      .eq('id', collectionId)
      .eq('user_id', auth.user.id)
    if (error) throw error
    return json({ ok: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleBookmarkPlacePost(request: Request, collectionId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to save a place.' }, 401)
    if (!UUID.test(collectionId)) return json({ error: 'Collection not found.' }, 404)
    const body = await request.json() as { locationId?: unknown }
    const locationId = typeof body.locationId === 'string' ? body.locationId.trim().toLowerCase() : ''
    if (!UUID.test(locationId)) return json({ error: 'Choose a place to save.' }, 400)

    const collection = await ownCollection(auth.supabase, auth.user.id, collectionId)
    if (!collection) return json({ error: 'Collection not found.' }, 404)
    const allowed = await viewerCanSave(auth.supabase, auth.user.id, locationId)
    if (!allowed) return json({ error: 'You can save a place only when you can see it.' }, 403)

    const { error } = await auth.supabase.from('bookmark_places').insert({
      collection_id: collectionId,
      location_id: locationId,
      user_id: auth.user.id,
    })
    if (error && error.code !== '23505') throw error
    return json({ ok: true, locationId })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleBookmarkPlaceDelete(request: Request, collectionId: string, locationId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to update a collection.' }, 401)
    if (!UUID.test(collectionId) || !UUID.test(locationId)) return json({ error: 'Place not found in this collection.' }, 404)
    const { error } = await auth.supabase
      .from('bookmark_places')
      .delete()
      .eq('collection_id', collectionId)
      .eq('location_id', locationId)
      .eq('user_id', auth.user.id)
    if (error) throw error
    return json({ ok: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
