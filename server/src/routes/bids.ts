import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'

type CreateBidPayload = {
  location_id: string
  amount: number
  message?: string
}

type UpdateBidPayload = {
  amount?: number
  message?: string
  status?: 'pending' | 'accepted' | 'rejected' | 'expired'
}

const BID_STATUSES = ['pending', 'accepted', 'rejected', 'expired']

const rateLimitMap = new Map<string, { count: number; resetTime: number }>()
const RATE_LIMIT_WINDOW = 60 * 1000
const MAX_REQUESTS = 5

function checkRateLimit(userId: string): boolean {
  const now = Date.now()
  const userLimit = rateLimitMap.get(userId)

  if (!userLimit || now > userLimit.resetTime) {
    rateLimitMap.set(userId, { count: 1, resetTime: now + RATE_LIMIT_WINDOW })
    return true
  }

  if (userLimit.count >= MAX_REQUESTS) return false

  userLimit.count++
  return true
}

export async function handleBidsPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to place a bid.' }, 401)
    const { user, supabase } = auth

    if (!checkRateLimit(user.id)) {
      return json({ error: 'Rate limit exceeded. Please try again later.' }, 429)
    }

    const body = await request.json() as CreateBidPayload

    if (!body.location_id || typeof body.amount !== 'number' || body.amount <= 0) {
      return json({ error: 'Invalid bid data. Amount must be a positive number.' }, 400)
    }

    if (body.message && body.message.length > 500) {
      return json({ error: 'Message cannot exceed 500 characters.' }, 400)
    }

    const { data: location, error: locationError } = await supabase
      .from('locations')
      .select('id, user_id, visibility, accepts_bids, expires_at')
      .eq('id', body.location_id)
      .single()

    if (locationError || !location) return json({ error: 'Location not found.' }, 404)
    if (location.user_id === user.id) return json({ error: 'You cannot bid on your own location.' }, 400)
    if (location.visibility !== 'public') return json({ error: 'Only public locations accept bids.' }, 400)
    if (!location.accepts_bids) return json({ error: 'This location does not accept bids.' }, 400)
    if (location.expires_at && new Date(location.expires_at) < new Date()) {
      return json({ error: 'This location has expired.' }, 400)
    }

    const { data: existingBid } = await supabase
      .from('bids')
      .select('id, status')
      .eq('location_id', body.location_id)
      .eq('bidder_id', user.id)
      .eq('status', 'pending')
      .single()

    if (existingBid) {
      return json({
        error: 'You already have a pending bid on this location. Please update your existing bid instead.',
      }, 400)
    }

    const { data: bid, error: bidError } = await supabase
      .from('bids')
      .insert([
        {
          location_id: body.location_id,
          bidder_id: user.id,
          amount: body.amount,
          message: body.message || null,
        },
      ])
      .select()
      .single()

    if (bidError) {
      console.error('Error creating bid:', bidError)
      return json({ error: 'Failed to create bid.' }, 500)
    }

    return json(bid, 201)
  } catch (error) {
    console.error('Error in POST /api/bids:', error)
    return json({ error: 'Internal server error' }, 500)
  }
}

export async function handleMyBidsGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const status = new URL(request.url).searchParams.get('status')

    let query = supabase
      .from('bids')
      .select(`
        *,
        location:locations (
          id,
          name,
          lat,
          lng,
          user_id,
          visibility,
          accepts_bids,
          users:user_id (
            id,
            name,
            avatar_url
          )
        )
      `)
      .eq('bidder_id', user.id)
      .order('created_at', { ascending: false })

    if (status && BID_STATUSES.includes(status)) {
      query = query.eq('status', status)
    }

    const { data: bids, error } = await query
    if (error) {
      console.error('Error fetching user bids:', error)
      return json({ error: 'Failed to fetch bids.' }, 500)
    }

    return json(bids || [])
  } catch (error) {
    console.error('Error in GET /api/bids/my-bids:', error)
    return json({ error: 'Internal server error' }, 500)
  }
}

export async function handleLocationBidsGet(request: Request, locationId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data: location, error: locationError } = await supabase
      .from('locations')
      .select('id, user_id')
      .eq('id', locationId)
      .single()

    if (locationError || !location) return json({ error: 'Location not found.' }, 404)
    if (location.user_id !== user.id) {
      return json({ error: 'You do not have permission to view bids for this location.' }, 403)
    }

    const status = new URL(request.url).searchParams.get('status')

    let query = supabase
      .from('bids')
      .select(`
        *,
        bidder:users!bidder_id (
          id,
          name,
          avatar_url,
          email
        )
      `)
      .eq('location_id', locationId)
      .order('amount', { ascending: false })
      .order('created_at', { ascending: true })

    if (status && BID_STATUSES.includes(status)) {
      query = query.eq('status', status)
    }

    const { data: bids, error } = await query
    if (error) {
      console.error('Error fetching location bids:', error)
      return json({ error: 'Failed to fetch bids.' }, 500)
    }

    const now = new Date()
    const bidsWithPrivacy = bids?.map((bid) => {
      const expiresAt = new Date(bid.expires_at)
      const hasExpired = now > expiresAt

      if (!hasExpired && bid.bidder) {
        return {
          ...bid,
          bidder: {
            id: bid.bidder.id,
            name: 'Anonymous Bidder',
            avatar_url: null,
            email: undefined,
          },
        }
      }

      return bid
    })

    return json(bidsWithPrivacy || [])
  } catch (error) {
    console.error('Error in GET /api/bids/location/[locationId]:', error)
    return json({ error: 'Internal server error' }, 500)
  }
}

export async function handleBidPatch(request: Request, bidId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data: existingBid, error: bidError } = await supabase
      .from('bids')
      .select(`
        *,
        location:locations (
          user_id,
          expires_at
        )
      `)
      .eq('id', bidId)
      .single()

    if (bidError || !existingBid) return json({ error: 'Bid not found.' }, 404)

    const body = await request.json() as UpdateBidPayload
    const isBidder = existingBid.bidder_id === user.id
    const isLocationOwner = existingBid.location.user_id === user.id

    if (!isBidder && !isLocationOwner) {
      return json({ error: 'You do not have permission to update this bid.' }, 403)
    }

    if (isBidder) {
      if (existingBid.status !== 'pending') {
        return json({ error: 'You can only update pending bids.' }, 400)
      }
      if (new Date(existingBid.expires_at) < new Date()) {
        return json({ error: 'This bid has expired.' }, 400)
      }
      if (existingBid.location.expires_at && new Date(existingBid.location.expires_at) < new Date()) {
        return json({ error: 'The location for this bid has expired.' }, 400)
      }

      const updates: Record<string, unknown> = {}

      if (typeof body.amount === 'number') {
        if (body.amount <= 0) return json({ error: 'Amount must be a positive number.' }, 400)
        updates.amount = body.amount
      }

      if (body.message !== undefined) {
        if (body.message && body.message.length > 500) {
          return json({ error: 'Message cannot exceed 500 characters.' }, 400)
        }
        updates.message = body.message || null
      }

      if (Object.keys(updates).length === 0) {
        return json({ error: 'No valid fields to update.' }, 400)
      }

      const { data: updatedBid, error: updateError } = await supabase
        .from('bids')
        .update(updates)
        .eq('id', bidId)
        .select()
        .single()

      if (updateError) {
        console.error('Error updating bid:', updateError)
        return json({ error: 'Failed to update bid.' }, 500)
      }

      return json(updatedBid)
    }

    if (!body.status) return json({ error: 'Status is required.' }, 400)
    if (!['accepted', 'rejected'].includes(body.status)) {
      return json({ error: 'Invalid status. Must be "accepted" or "rejected".' }, 400)
    }
    if (existingBid.status === 'accepted' || existingBid.status === 'rejected') {
      return json({ error: 'This bid has already been processed.' }, 400)
    }

    const { data: updatedBid, error: updateError } = await supabase
      .from('bids')
      .update({ status: body.status })
      .eq('id', bidId)
      .select()
      .single()

    if (updateError) {
      console.error('Error updating bid status:', updateError)
      return json({ error: 'Failed to update bid status.' }, 500)
    }

    return json(updatedBid)
  } catch (error) {
    console.error('Error in PATCH /api/bids/[bidId]:', error)
    return json({ error: 'Internal server error' }, 500)
  }
}

export async function handleBidDelete(request: Request, bidId: string): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data: existingBid, error: bidError } = await supabase
      .from('bids')
      .select('id, bidder_id, status')
      .eq('id', bidId)
      .single()

    if (bidError || !existingBid) return json({ error: 'Bid not found.' }, 404)
    if (existingBid.bidder_id !== user.id) {
      return json({ error: 'You do not have permission to delete this bid.' }, 403)
    }
    if (existingBid.status !== 'pending') {
      return json({ error: 'You can only delete pending bids.' }, 400)
    }

    const { error: deleteError } = await supabase.from('bids').delete().eq('id', bidId)
    if (deleteError) {
      console.error('Error deleting bid:', deleteError)
      return json({ error: 'Failed to delete bid.' }, 500)
    }

    return json({ success: true })
  } catch (error) {
    console.error('Error in DELETE /api/bids/[bidId]:', error)
    return json({ error: 'Internal server error' }, 500)
  }
}
