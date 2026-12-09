import { notifyBidAccepted, notifyBidReceived } from '../lib/bid-notices'
import { errorMessage, json } from '../lib/http'
import { isActiveListing, requireUser } from '../lib/sellzone'

async function loadOwnedProduct(
  supabase: { from: (table: string) => any },
  productId: string,
  userId: string
) {
  const { data, error } = await supabase.from('products').select('*').eq('id', productId).maybeSingle()
  if (error) throw error
  if (!data || data.user_id !== userId) return null
  return data
}

async function openArrangement(
  supabase: { from: (table: string) => any },
  product: { id: string; user_id: string },
  counterpartyId: string,
  source: 'bid' | 'buy' | 'exchange',
  sourceId: string
) {
  const { data, error } = await supabase
    .from('arrangements')
    .insert({
      product_id: product.id,
      seller_id: product.user_id,
      counterparty_id: counterpartyId,
      source,
      source_id: sourceId,
      meetup_mode: 'pinned',
    })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function handleProductBidPost(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return json({ error: 'Sign in to respond to this ad.' }, 401)
    const { user, supabase } = auth
    const body = await request.json()
    const amount = Number(body.amount)
    const message = body.message ? String(body.message).slice(0, 500) : null
    if (!Number.isFinite(amount) || amount <= 0) return json({ error: 'Amount must be a positive number' }, 400)

    const { data: product, error } = await supabase.from('products').select('*').eq('id', productId).maybeSingle()
    if (error) throw error
    if (!product) return json({ error: 'Product not found' }, 404)
    if (product.user_id === user.id) return json({ error: 'You cannot bid on your own product' }, 400)
    if (!product.accepts_bids) return json({ error: 'This product does not accept bids' }, 400)
    if (!isActiveListing(product)) return json({ error: 'This ad is no longer active' }, 400)

    const { data: existing } = await supabase
      .from('product_bids')
      .select('id')
      .eq('product_id', productId)
      .eq('bidder_id', user.id)
      .eq('status', 'pending')
      .limit(1)
    if (existing && existing.length > 0) return json({ error: 'You already have a pending bid' }, 400)

    const { data, error: insertError } = await supabase
      .from('product_bids')
      .insert({ product_id: productId, bidder_id: user.id, amount, message })
      .select()
      .single()
    if (insertError) throw insertError
    await notifyBidReceived(supabase, product, data, user.id)
    return json(data, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductBidPatch(request: Request, productId: string, bidId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return json({ error: 'Sign in to update this response.' }, 401)
    const { user, supabase } = auth
    const product = await loadOwnedProduct(supabase, productId, user.id)
    if (!product) return json({ error: 'Product not found' }, 404)

    const { status } = await request.json() as { status?: string }
    if (status !== 'accepted' && status !== 'rejected') return json({ error: 'Status must be accepted or rejected' }, 400)

    const { data: bid, error } = await supabase
      .from('product_bids')
      .select('*')
      .eq('id', bidId)
      .eq('product_id', productId)
      .maybeSingle()
    if (error) throw error
    if (!bid) return json({ error: 'Bid not found' }, 404)
    if (bid.status !== 'pending') return json({ error: 'This bid was already handled' }, 400)

    const { data: updated, error: updateError } = await supabase
      .from('product_bids')
      .update({ status })
      .eq('id', bidId)
      .select()
      .single()
    if (updateError) throw updateError

    let arrangement = null
    if (status === 'accepted') {
      arrangement = await openArrangement(supabase, product, bid.bidder_id, 'bid', bid.id)
      await notifyBidAccepted(supabase, product, updated)
    }
    return json({ bid: updated, arrangement })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductOfferPost(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return json({ error: 'Sign in to respond to this ad.' }, 401)
    const { user, supabase } = auth
    const body = await request.json()
    const type = body.type
    if (type !== 'buy' && type !== 'exchange') return json({ error: 'Type must be buy or exchange' }, 400)

    const { data: product, error } = await supabase.from('products').select('*').eq('id', productId).maybeSingle()
    if (error) throw error
    if (!product) return json({ error: 'Product not found' }, 404)
    if (product.user_id === user.id) return json({ error: 'You cannot respond to your own product' }, 400)
    if (type === 'buy' && !product.accepts_buy) return json({ error: 'This product is not open for buying' }, 400)
    if (type === 'exchange' && !product.accepts_exchange) return json({ error: 'This product is not open for exchange' }, 400)
    if (!isActiveListing(product)) return json({ error: 'This ad is no longer active' }, 400)

    const amount = body.amount === undefined || body.amount === null || body.amount === '' ? null : Number(body.amount)
    if (type === 'buy' && (amount === null || !Number.isFinite(amount) || amount <= 0)) {
      return json({ error: 'A buy request needs a positive amount' }, 400)
    }
    const offeredItem = type === 'exchange' ? String(body.offered_item || '').trim() : null
    if (type === 'exchange' && !offeredItem) return json({ error: 'Describe what you are offering' }, 400)

    const { data, error: insertError } = await supabase
      .from('product_offers')
      .insert({
        product_id: productId,
        sender_id: user.id,
        type,
        message: body.message ? String(body.message).slice(0, 500) : null,
        amount,
        offered_item: offeredItem,
      })
      .select()
      .single()
    if (insertError) throw insertError
    return json(data, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductOfferPatch(request: Request, productId: string, offerId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return json({ error: 'Sign in to update this response.' }, 401)
    const { user, supabase } = auth
    const product = await loadOwnedProduct(supabase, productId, user.id)
    if (!product) return json({ error: 'Product not found' }, 404)

    const { status } = await request.json() as { status?: string }
    if (status !== 'accepted' && status !== 'rejected') return json({ error: 'Status must be accepted or rejected' }, 400)

    const { data: offer, error } = await supabase
      .from('product_offers')
      .select('*')
      .eq('id', offerId)
      .eq('product_id', productId)
      .maybeSingle()
    if (error) throw error
    if (!offer) return json({ error: 'Offer not found' }, 404)
    if (offer.status !== 'pending') return json({ error: 'This offer was already handled' }, 400)

    const { data: updated, error: updateError } = await supabase
      .from('product_offers')
      .update({ status })
      .eq('id', offerId)
      .select()
      .single()
    if (updateError) throw updateError

    let arrangement = null
    if (status === 'accepted') {
      arrangement = await openArrangement(supabase, product, offer.sender_id, offer.type, offer.id)
    }
    return json({ offer: updated, arrangement })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleArrangementGet(request: Request, arrangementId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view this arrangement.' }, 401)
    const { user, supabase } = auth
    const { data, error } = await supabase.from('arrangements').select('*').eq('id', arrangementId).maybeSingle()
    if (error) throw error
    if (!data || (data.seller_id !== user.id && data.counterparty_id !== user.id)) {
      return json({ error: 'Arrangement not found' }, 404)
    }
    const { data: messages } = await supabase
      .from('arrangement_messages')
      .select('*')
      .eq('arrangement_id', arrangementId)
      .order('created_at', { ascending: true })
    return json({ ...data, messages: messages || [] })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleArrangementPatch(request: Request, arrangementId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return json({ error: 'Sign in to save the meeting place.' }, 401)
    const { user, supabase } = auth
    const { data: existing } = await supabase.from('arrangements').select('seller_id, counterparty_id').eq('id', arrangementId).maybeSingle()
    if (!existing || (existing.seller_id !== user.id && existing.counterparty_id !== user.id)) {
      return json({ error: 'Arrangement not found' }, 404)
    }
    const body = await request.json()
    const update: Record<string, unknown> = {}
    if (body.meetup_mode === 'pinned' || body.meetup_mode === 'other') update.meetup_mode = body.meetup_mode
    if (body.note !== undefined) update.note = body.note ? String(body.note).slice(0, 1000) : null
    if (typeof body.lat === 'number') update.lat = body.lat
    if (typeof body.lng === 'number') update.lng = body.lng
    if (Object.keys(update).length === 0) return json({ error: 'Nothing to update' }, 400)

    const { data, error } = await supabase.from('arrangements').update(update).eq('id', arrangementId).select().single()
    if (error) throw error
    return json(data)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleArrangementMessagePost(request: Request, arrangementId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return json({ error: 'Sign in to send a message.' }, 401)
    const { user, supabase } = auth
    const { data: arrangement } = await supabase.from('arrangements').select('seller_id, counterparty_id').eq('id', arrangementId).maybeSingle()
    if (!arrangement || (arrangement.seller_id !== user.id && arrangement.counterparty_id !== user.id)) {
      return json({ error: 'Arrangement not found' }, 404)
    }
    const { body } = await request.json() as { body?: string }
    const text = String(body || '').trim()
    if (!text) return json({ error: 'Message is required' }, 400)

    const { data, error } = await supabase
      .from('arrangement_messages')
      .insert({ arrangement_id: arrangementId, sender_id: user.id, body: text.slice(0, 1000) })
      .select()
      .single()
    if (error) throw error
    return json(data, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
