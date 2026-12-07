import { getAuth, getOptionalAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'

function sortPoints<T extends { route_points?: Array<{ order_index: number }> }>(route: T) {
  return {
    ...route,
    route_points: (route.route_points || []).sort((a, b) => a.order_index - b.order_index),
  }
}

export async function handleRoutesGet(request: Request): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    if (!user) {
      const { data, error } = await supabase
        .from('routes')
        .select(`
          *,
          users (
            id,
            name,
            avatar_url
          ),
          route_points (*)
        `)
        .eq('visibility', 'public')
        .order('created_at', { ascending: false })

      if (error) throw error
      return json(data)
    }

    const searchParams = new URL(request.url).searchParams
    const userId = searchParams.get('userId')
    const scope = searchParams.get('scope')

    let query = supabase
      .from('routes')
      .select(`
        *,
        users (
          id,
          name,
          avatar_url
        ),
        route_points (*)
      `)

    if (userId) {
      query = query.eq('user_id', userId)
    } else if (scope === 'public') {
      query = query.eq('visibility', 'public')
    } else if (scope === 'following') {
      const { data: following } = await supabase
        .from('followers')
        .select('following_id')
        .eq('follower_id', user.id)

      const followingIds = following?.map((entry) => entry.following_id) || []

      if (followingIds.length > 0) {
        query = query
          .in('user_id', followingIds)
          .in('visibility', ['public', 'followers'])
      } else {
        return json([])
      }
    } else {
      query = query.eq('user_id', user.id)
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

    query = query.order('created_at', { ascending: false })

    const { data, error } = await query
    if (error) throw error

    let filteredData = data || []

    if (userId && userId !== user.id) {
      const followersRoutes = filteredData.filter((route) => route.visibility === 'followers')

      if (followersRoutes.length > 0) {
        const routeIds = followersRoutes.map((route) => route.id)

        const { data: routeFollowers } = await supabase
          .from('route_followers')
          .select('route_id')
          .in('route_id', routeIds)

        const routesWithSelectiveSharing = new Set(
          routeFollowers?.map((entry) => entry.route_id) || []
        )

        const { data: userAccess } = await supabase
          .from('route_followers')
          .select('route_id')
          .in('route_id', routeIds)
          .eq('follower_id', user.id)

        const accessibleRouteIds = new Set(
          userAccess?.map((entry) => entry.route_id) || []
        )

        filteredData = filteredData.filter((route) => {
          if (route.visibility !== 'followers') return true
          if (!routesWithSelectiveSharing.has(route.id)) return true
          return accessibleRouteIds.has(route.id)
        })
      }
    }

    return json(filteredData.map(sortPoints))
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleRoutesPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const {
      name,
      description,
      visibility = 'private',
      url,
      expires_at,
      distance,
      estimated_duration,
      points,
      selectedFollowers,
    } = await request.json()

    if (!name || !points || !Array.isArray(points) || points.length < 2) {
      return json({ error: 'Invalid data: name and at least 2 points are required' }, 400)
    }

    if (!['public', 'followers', 'private'].includes(visibility)) {
      return json({ error: 'Invalid visibility' }, 400)
    }

    const routeData: Record<string, unknown> = {
      user_id: user.id,
      name,
      visibility,
    }

    if (description !== undefined) routeData.description = description
    if (url !== undefined) routeData.url = url
    if (expires_at !== undefined) routeData.expires_at = expires_at
    if (distance !== undefined) routeData.distance = distance
    if (estimated_duration !== undefined) routeData.estimated_duration = estimated_duration

    const { data: routeResult, error: routeError } = await supabase
      .from('routes')
      .insert(routeData)
      .select()

    if (routeError) throw routeError

    const newRoute = routeResult[0]

    const routePointsData = points.map((point: { lat: number; lng: number; name?: string | null }, index: number) => ({
      route_id: newRoute.id,
      lat: point.lat,
      lng: point.lng,
      order_index: index,
      name: point.name || null,
    }))

    const { data: pointsResult, error: pointsError } = await supabase
      .from('route_points')
      .insert(routePointsData)
      .select()

    if (pointsError) throw pointsError

    if (visibility === 'followers' && selectedFollowers && Array.isArray(selectedFollowers) && selectedFollowers.length > 0) {
      const routeFollowersData = selectedFollowers.map((followerId: string) => ({
        route_id: newRoute.id,
        follower_id: followerId,
      }))

      const { error: followersError } = await supabase
        .from('route_followers')
        .insert(routeFollowersData)

      if (followersError) {
        console.error('Error adding route followers:', followersError)
      }
    }

    return json({
      ...newRoute,
      route_points: (pointsResult || []).sort((a, b) => a.order_index - b.order_index),
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleRouteGet(request: Request, routeId: string): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    if (!user) {
      const { data, error } = await supabase
        .from('routes')
        .select(`
          *,
          users (
            id,
            name,
            avatar_url
          ),
          route_points (*)
        `)
        .eq('id', routeId)
        .eq('visibility', 'public')
        .single()

      if (error) return json({ error: 'Route not found' }, 404)
      return json(sortPoints(data))
    }

    const { data, error } = await supabase
      .from('routes')
      .select(`
        *,
        users (
          id,
          name,
          avatar_url
        ),
        route_points (*)
      `)
      .eq('id', routeId)
      .single()

    if (error) return json({ error: 'Route not found' }, 404)

    if (data.visibility === 'private' && data.user_id !== user.id) {
      return json({ error: 'Route not found' }, 404)
    }

    if (data.visibility === 'followers' && data.user_id !== user.id) {
      const { data: followData } = await supabase
        .from('followers')
        .select('id')
        .eq('follower_id', user.id)
        .eq('following_id', data.user_id)

      const isFollowing = followData && followData.length > 0
      if (!isFollowing) return json({ error: 'Route not found' }, 404)

      const { data: routeFollowers } = await supabase
        .from('route_followers')
        .select('route_id')
        .eq('route_id', routeId)

      if (routeFollowers && routeFollowers.length > 0) {
        const { data: userAccess } = await supabase
          .from('route_followers')
          .select('id')
          .eq('route_id', routeId)
          .eq('follower_id', user.id)

        if (!userAccess || userAccess.length === 0) {
          return json({ error: 'Route not found' }, 404)
        }
      }
    }

    return json(sortPoints(data))
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleRoutePatch(request: Request, routeId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const {
      name,
      description,
      url,
      visibility,
      expires_at,
      distance,
      estimated_duration,
      points,
      selectedFollowers,
    } = await request.json()

    const { data: route, error: ownerError } = await supabase
      .from('routes')
      .select('user_id')
      .eq('id', routeId)
      .single()

    if (ownerError || !route) return json({ error: 'Route not found' }, 404)
    if (route.user_id !== user.id) return json({ error: 'Unauthorized' }, 403)

    const updateData: Record<string, unknown> = {}
    if (name !== undefined) updateData.name = name
    if (description !== undefined) updateData.description = description
    if (url !== undefined) updateData.url = url
    if (visibility !== undefined) updateData.visibility = visibility
    if (expires_at !== undefined) updateData.expires_at = expires_at
    if (distance !== undefined) updateData.distance = distance
    if (estimated_duration !== undefined) updateData.estimated_duration = estimated_duration

    const { error: updateError } = await supabase
      .from('routes')
      .update(updateData)
      .eq('id', routeId)
      .select()
      .single()

    if (updateError) throw updateError

    if (points !== undefined && Array.isArray(points)) {
      await supabase.from('route_points').delete().eq('route_id', routeId)

      if (points.length > 0) {
        const routePointsData = points.map((point: { lat: number; lng: number; name?: string | null }, index: number) => ({
          route_id: routeId,
          lat: point.lat,
          lng: point.lng,
          order_index: index,
          name: point.name || null,
        }))

        await supabase.from('route_points').insert(routePointsData)
      }
    }

    if (visibility === 'followers' && selectedFollowers !== undefined) {
      await supabase.from('route_followers').delete().eq('route_id', routeId)

      if (Array.isArray(selectedFollowers) && selectedFollowers.length > 0) {
        const routeFollowersData = selectedFollowers.map((followerId: string) => ({
          route_id: routeId,
          follower_id: followerId,
        }))

        const { error: followersError } = await supabase
          .from('route_followers')
          .insert(routeFollowersData)

        if (followersError) {
          console.error('Error updating route followers:', followersError)
        }
      }
    } else if (visibility !== 'followers') {
      await supabase.from('route_followers').delete().eq('route_id', routeId)
    }

    const { data: finalRoute } = await supabase
      .from('routes')
      .select(`
        *,
        route_points (*)
      `)
      .eq('id', routeId)
      .single()

    return json(sortPoints(finalRoute || { route_points: [] }))
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleRouteDelete(request: Request, routeId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data: route, error: ownerError } = await supabase
      .from('routes')
      .select('user_id')
      .eq('id', routeId)
      .single()

    if (ownerError || !route) return json({ error: 'Route not found' }, 404)
    if (route.user_id !== user.id) return json({ error: 'Unauthorized' }, 403)

    const { error: deleteError } = await supabase
      .from('routes')
      .delete()
      .eq('id', routeId)

    if (deleteError) throw deleteError
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
