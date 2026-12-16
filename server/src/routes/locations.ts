import type { SupabaseClient } from '@supabase/supabase-js'
import { getAuth, getOptionalAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { parseCategory } from '../../../lib/categories'
import { hideFromViewer, loadSafety } from '../lib/safety'

const LOCATION_SELECT = `
  *,
  users (
    id,
    name,
    avatar_url
  )
`

type LocationRow = {
  id: string
  user_id: string
  visibility: string
  boosted_until?: string | null
  starts_at?: string | null
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

export function viewerMaySee(location: LocationRow, viewerId: string | null, followingIds: Set<string>, sharedLocationIds: Set<string>) {
  if (viewerId && location.user_id === viewerId) return true
  if (location.visibility === 'public') return true
  if (viewerId && sharedLocationIds.has(location.id)) return true
  if (location.visibility === 'followers' && viewerId && followingIds.has(location.user_id)) return true
  return false
}

export async function sharedLocationIdsFor(supabase: SupabaseClient, viewerId: string) {
  const { data, error } = await supabase
    .from('location_followers')
    .select('location_id')
    .eq('follower_id', viewerId)
  if (error) throw error
  return new Set((data || []).map((row) => row.location_id as string))
}

async function replaceLocationShares(supabase: SupabaseClient, locationId: string, ownerId: string, shareIds: string[]) {
  const unique = [...new Set(shareIds.filter((id) => isUuid(id) && id !== ownerId))]
  if (unique.length > 8) return json({ error: 'You can share a place with at most 8 people' }, 400)
  if (unique.length > 0) {
    const { data: people, error: peopleError } = await supabase.from('users').select('id').in('id', unique)
    if (peopleError) throw peopleError
    if ((people || []).length !== unique.length) return json({ error: 'Choose a person from search' }, 400)
  }

  const { error: deleteError } = await supabase.from('location_followers').delete().eq('location_id', locationId)
  if (deleteError) throw deleteError
  if (unique.length > 0) {
    const { error: insertError } = await supabase.from('location_followers').insert(
      unique.map((id) => ({ location_id: locationId, follower_id: id }))
    )
    if (insertError) throw insertError
  }
  return null
}

export async function followingIdsFor(supabase: SupabaseClient, viewerId: string, ownerIds?: string[]) {
  let query = supabase.from('followers').select('following_id').eq('follower_id', viewerId)
  if (ownerIds && ownerIds.length > 0) query = query.in('following_id', ownerIds)
  const { data, error } = await query
  if (error) throw error
  return new Set((data || []).map((row) => row.following_id as string))
}

export async function applySelectiveSharing<T extends LocationRow>(supabase: SupabaseClient, rows: T[], viewerId: string) {
  const sharedIds = rows
    .filter((location) => location.visibility === 'followers' && location.user_id !== viewerId)
    .map((location) => location.id)
  if (sharedIds.length === 0) return rows

  const { data, error } = await supabase
    .from('location_followers')
    .select('location_id, follower_id')
    .in('location_id', sharedIds)
  if (error) throw error

  const allowedByLocation = new Map<string, Set<string>>()
  for (const entry of data || []) {
    const allowed = allowedByLocation.get(entry.location_id) || new Set<string>()
    allowed.add(entry.follower_id)
    allowedByLocation.set(entry.location_id, allowed)
  }

  return rows.filter((location) => {
    if (location.visibility !== 'followers' || location.user_id === viewerId) return true
    const allowed = allowedByLocation.get(location.id)
    if (!allowed || allowed.size === 0) return true
    return allowed.has(viewerId)
  })
}

export async function handleLocationsGet(request: Request): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth

    const { user, supabase } = auth
    const ownerId = new URL(request.url).searchParams.get('userId')
    if (ownerId && !isUuid(ownerId)) return json({ error: 'Invalid user' }, 400)

    let query = supabase.from('locations').select(LOCATION_SELECT)
    let followingIds = new Set<string>()
    const sharedIds = user && isUuid(user.id) ? await sharedLocationIdsFor(supabase, user.id) : new Set<string>()
    const sharedList = [...sharedIds].filter(isUuid)

    if (!user) {
      query = query.eq('visibility', 'public')
    } else if (ownerId && ownerId === user.id) {
      query = supabase.from('locations').select(LOCATION_SELECT).eq('user_id', user.id)
    } else if (ownerId) {
      query = query.eq('user_id', ownerId)
      followingIds = await followingIdsFor(supabase, user.id, [ownerId])
      const parts = ['visibility.eq.public']
      if (followingIds.has(ownerId)) parts.push('visibility.eq.followers')
      if (sharedList.length > 0) parts.push(`id.in.(${sharedList.join(',')})`)
      query = query.or(parts.join(','))
    } else {
      if (!isUuid(user.id)) return json({ error: 'Invalid user' }, 400)
      followingIds = await followingIdsFor(supabase, user.id)
      const followed = [...followingIds].filter(isUuid)
      const parts = [`visibility.eq.public`, `user_id.eq.${user.id}`]
      if (followed.length > 0) {
        parts.push(`and(visibility.eq.followers,user_id.in.(${followed.join(',')}))`)
      }
      if (sharedList.length > 0) parts.push(`id.in.(${sharedList.join(',')})`)
      query = query.or(parts.join(','))
    }

    const { data, error } = await query
    if (error) throw error

    let visible = ((data || []) as LocationRow[]).filter((location) => viewerMaySee(location, user?.id || null, followingIds, sharedIds))
    if (user) {
      visible = await applySelectiveSharing(supabase, visible, user.id)
      const safety = await loadSafety(supabase, user.id)
      visible = visible.filter((location) => location.user_id === user.id || !hideFromViewer(location.user_id, location.visibility, safety))
    }

    const now = Date.now()
    visible = visible.filter((location) => {
      if (user && location.user_id === user.id) return true
      if (!location.starts_at) return true
      return new Date(location.starts_at).getTime() <= now
    })
    visible.sort((left, right) => {
      const leftBoost = left.boosted_until && new Date(left.boosted_until).getTime() > now ? 1 : 0
      const rightBoost = right.boosted_until && new Date(right.boosted_until).getTime() > now ? 1 : 0
      return rightBoost - leftBoost
    })

    return json(visible)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleLocationsPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { name, lat, lng, visibility = 'private', url, expires_at, selectedFollowers, accepts_bids = false, category, starts_at } = await request.json()

    if (!name || typeof lat !== 'number' || typeof lng !== 'number') {
      return json({ error: 'Invalid data' }, 400)
    }

    if (!['public', 'followers', 'private'].includes(visibility)) {
      return json({ error: 'Invalid visibility' }, 400)
    }

    const startsAt = starts_at ? new Date(String(starts_at)) : new Date()
    if (Number.isNaN(startsAt.getTime())) return json({ error: 'Choose a valid start time.' }, 400)

    const locationData: Record<string, unknown> = {
      user_id: user.id,
      name,
      lat,
      lng,
      visibility,
      category: parseCategory(category),
      starts_at: startsAt.toISOString(),
    }

    if (url !== undefined) locationData.url = url
    if (expires_at !== undefined) locationData.expires_at = expires_at
    if (visibility === 'public' && accepts_bids !== undefined) {
      locationData.accepts_bids = accepts_bids
    }

    const { data, error } = await supabase
      .from('locations')
      .insert(locationData)
      .select()

    if (error) throw error

    const newLocation = data[0]

    if (visibility !== 'public' && Array.isArray(selectedFollowers) && selectedFollowers.length > 0) {
      const shareError = await replaceLocationShares(supabase, newLocation.id, user.id, selectedFollowers)
      if (shareError) {
        await supabase.from('locations').delete().eq('id', newLocation.id)
        return shareError
      }
    }

    return json(newLocation)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleLocationPatch(request: Request, locationId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { name, url, visibility, expires_at, selectedFollowers, category, starts_at } = await request.json()

    const { data: location, error: ownerError } = await supabase
      .from('locations')
      .select('user_id')
      .eq('id', locationId)
      .single()

    if (ownerError || !location) {
      return json({ error: 'Location not found' }, 404)
    }

    if (location.user_id !== user.id) {
      return json({ error: 'Unauthorized' }, 403)
    }

    const updateData: Record<string, unknown> = {}
    if (name !== undefined) updateData.name = name
    if (url !== undefined) updateData.url = url
    if (visibility !== undefined) {
      if (!['public', 'followers', 'private'].includes(visibility)) {
        return json({ error: 'Invalid visibility' }, 400)
      }
      updateData.visibility = visibility
    }
    if (expires_at !== undefined) updateData.expires_at = expires_at
    if (category !== undefined) updateData.category = parseCategory(category)
    if (starts_at !== undefined) {
      const startsAt = new Date(String(starts_at))
      if (Number.isNaN(startsAt.getTime())) return json({ error: 'Choose a valid start time.' }, 400)
      updateData.starts_at = startsAt.toISOString()
    }

    const { data: updatedLocation, error: updateError } = await supabase
      .from('locations')
      .update(updateData)
      .eq('id', locationId)
      .select()
      .single()

    if (updateError) throw updateError

    if (visibility !== undefined || selectedFollowers !== undefined) {
      const shareIds = visibility === 'public' || !Array.isArray(selectedFollowers) ? [] : selectedFollowers
      const shareError = await replaceLocationShares(supabase, locationId, user.id, shareIds)
      if (shareError) return shareError
    }

    return json(updatedLocation)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
