import { getAuth, getOptionalAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'

export async function handleLocationsGet(request: Request): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth

    const { user, supabase } = auth

    if (!user) {
      const { data, error } = await supabase
        .from('locations')
        .select(`
          *,
          users (
            id,
            name,
            avatar_url
          )
        `)
        .eq('visibility', 'public')

      if (error) throw error
      return json(data)
    }

    const userId = new URL(request.url).searchParams.get('userId')

    let query = supabase
      .from('locations')
      .select(`
        *,
        users (
          id,
          name,
          avatar_url
        )
      `)

    if (userId) {
      query = query.eq('user_id', userId)
    }

    if (userId && userId !== user.id) {
      const { data: followData } = await supabase
        .from('followers')
        .select('id')
        .eq('follower_id', user.id)
        .eq('following_id', userId)

      const isFollowing = followData && followData.length > 0

      if (isFollowing) {
        query = query.in('visibility', ['public', 'followers'])
      } else {
        query = query.eq('visibility', 'public')
      }
    }

    const { data, error } = await query
    if (error) throw error

    let filteredData = data || []

    if (userId && userId !== user.id) {
      const followersLocations = filteredData.filter((loc) => loc.visibility === 'followers')

      if (followersLocations.length > 0) {
        const locationIds = followersLocations.map((loc) => loc.id)

        const { data: locationFollowers } = await supabase
          .from('location_followers')
          .select('location_id')
          .in('location_id', locationIds)

        const locationsWithSelectiveSharing = new Set(
          locationFollowers?.map((entry) => entry.location_id) || []
        )

        const { data: userAccess } = await supabase
          .from('location_followers')
          .select('location_id')
          .in('location_id', locationIds)
          .eq('follower_id', user.id)

        const accessibleLocationIds = new Set(
          userAccess?.map((entry) => entry.location_id) || []
        )

        filteredData = filteredData.filter((loc) => {
          if (loc.visibility !== 'followers') return true
          if (!locationsWithSelectiveSharing.has(loc.id)) return true
          return accessibleLocationIds.has(loc.id)
        })
      }
    }

    return json(filteredData)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleLocationsPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { name, lat, lng, visibility = 'private', url, expires_at, selectedFollowers, accepts_bids = false } = await request.json()

    if (!name || typeof lat !== 'number' || typeof lng !== 'number') {
      return json({ error: 'Invalid data' }, 400)
    }

    if (!['public', 'followers', 'private'].includes(visibility)) {
      return json({ error: 'Invalid visibility' }, 400)
    }

    const locationData: Record<string, unknown> = {
      user_id: user.id,
      name,
      lat,
      lng,
      visibility,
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

    if (visibility === 'followers' && selectedFollowers && Array.isArray(selectedFollowers) && selectedFollowers.length > 0) {
      const locationFollowersData = selectedFollowers.map((followerId: string) => ({
        location_id: newLocation.id,
        follower_id: followerId,
      }))

      const { error: followersError } = await supabase
        .from('location_followers')
        .insert(locationFollowersData)

      if (followersError) {
        console.error('Error adding location followers:', followersError)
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

    const { name, url, visibility, expires_at, selectedFollowers } = await request.json()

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
    if (visibility !== undefined) updateData.visibility = visibility
    if (expires_at !== undefined) updateData.expires_at = expires_at

    const { data: updatedLocation, error: updateError } = await supabase
      .from('locations')
      .update(updateData)
      .eq('id', locationId)
      .select()
      .single()

    if (updateError) throw updateError

    if (visibility === 'followers' && selectedFollowers !== undefined) {
      await supabase
        .from('location_followers')
        .delete()
        .eq('location_id', locationId)

      if (Array.isArray(selectedFollowers) && selectedFollowers.length > 0) {
        const locationFollowersData = selectedFollowers.map((followerId: string) => ({
          location_id: locationId,
          follower_id: followerId,
        }))

        const { error: followersError } = await supabase
          .from('location_followers')
          .insert(locationFollowersData)

        if (followersError) {
          console.error('Error updating location followers:', followersError)
        }
      }
    } else if (visibility !== 'followers') {
      await supabase
        .from('location_followers')
        .delete()
        .eq('location_id', locationId)
    }

    return json(updatedLocation)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
