import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { notifySocial } from '../lib/notices'
import { eitherBlocked } from '../lib/safety'

const FOLLOWER_TYPES = ['followers', 'following'] as const

export async function handleFollowersGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const type = new URL(request.url).searchParams.get('type')
    if (!type || !FOLLOWER_TYPES.includes(type as (typeof FOLLOWER_TYPES)[number])) {
      return json({ error: 'Invalid type parameter' }, 400)
    }

    const query = type === 'followers'
      ? supabase
          .from('followers')
          .select(`
            id,
            follower_id,
            created_at,
            users!followers_follower_id_fkey (
              id,
              name,
              email,
              avatar_url
            )
          `)
          .eq('following_id', user.id)
      : supabase
          .from('followers')
          .select(`
            id,
            following_id,
            created_at,
            users!followers_following_id_fkey (
              id,
              name,
              email,
              avatar_url
            )
          `)
          .eq('follower_id', user.id)

    const { data, error } = await query
    if (error) throw error
    return json(data)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleFollowersPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { followingId } = await request.json()
    if (!followingId) return json({ error: 'followingId is required' }, 400)
    if (followingId === user.id) return json({ error: 'Cannot follow yourself' }, 400)
    if (await eitherBlocked(supabase, user.id, String(followingId))) {
      return json({ error: 'You cannot follow this person.' }, 403)
    }

    const { data, error } = await supabase
      .from('followers')
      .insert({
        follower_id: user.id,
        following_id: followingId,
      })
      .select()

    if (error) {
      if (error.code === '23505') {
        return json({ error: 'Already following this user' }, 409)
      }
      throw error
    }

    await notifySocial(supabase, {
      userId: String(followingId),
      actorId: user.id,
      kind: 'follow',
      sourceId: user.id,
    })
    return json(data[0])
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleFollowerUserGet(request: Request, userId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { supabase } = auth

    const type = new URL(request.url).searchParams.get('type')
    if (!type || !FOLLOWER_TYPES.includes(type as (typeof FOLLOWER_TYPES)[number])) {
      return json({ error: 'Invalid type parameter' }, 400)
    }

    const query = type === 'followers'
      ? supabase
          .from('followers')
          .select(`
            id,
            follower_id,
            created_at,
            users!followers_follower_id_fkey (
              id,
              name,
              email,
              avatar_url
            )
          `)
          .eq('following_id', userId)
      : supabase
          .from('followers')
          .select(`
            id,
            following_id,
            created_at,
            users!followers_following_id_fkey (
              id,
              name,
              email,
              avatar_url
            )
          `)
          .eq('follower_id', userId)

    const { data, error } = await query
    if (error) throw error
    return json(data)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleFollowerUserDelete(request: Request, userId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { error } = await supabase
      .from('followers')
      .delete()
      .eq('follower_id', user.id)
      .eq('following_id', userId)
      .select()

    if (error) throw error
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
