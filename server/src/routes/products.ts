import { getOptionalAuth } from '../lib/auth'
import { parseCategory } from '../../../lib/categories'
import { hideFromViewer, loadSafety } from '../lib/safety'
import { errorMessage, json } from '../lib/http'
import { createServiceRoleClient } from '../lib/supabase'
import {
  MAX_PRODUCT_IMAGES,
  PRODUCT_LIFETIME_MS,
  isActiveListing,
  parseContactLinks,
  publicImageUrl,
  requireUser,
  viewerCanSee,
  withImageUrls,
} from '../lib/sellzone'

const PRODUCT_SELECT = `
  *,
  users (id, name, avatar_url),
  product_images (id, storage_path, sort_order)
`

export async function handleProductsGet(request: Request): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const scope = new URL(request.url).searchParams.get('scope')
    let query = supabase.from('products').select(PRODUCT_SELECT).order('created_at', { ascending: false })

    if (scope === 'mine') {
      if (!user) return json({ error: 'Unauthorized' }, 401)
      query = query.eq('user_id', user.id)
    } else {
      query = query.eq('status', 'active').gt('expires_at', new Date().toISOString()).or(`starts_at.lte.${new Date().toISOString()},starts_at.is.null`)
    }

    const { data, error } = await query
    if (error) throw error

    const safety = user && scope !== 'mine' ? await loadSafety(supabase, user.id) : null
    const visible = []
    for (const product of data || []) {
      if (safety && product.user_id !== user?.id && hideFromViewer(product.user_id, product.visibility, safety)) continue
      if (scope === 'mine' || await viewerCanSee(supabase, product, user?.id || null)) {
        visible.push(withImageUrls(product))
      }
    }
    const now = Date.now()
    visible.sort((left, right) => {
      const leftBoost = left.boosted_until && new Date(left.boosted_until).getTime() > now ? 1 : 0
      const rightBoost = right.boosted_until && new Date(right.boosted_until).getTime() > now ? 1 : 0
      if (leftBoost !== rightBoost) return rightBoost - leftBoost
      return new Date(right.created_at || 0).getTime() - new Date(left.created_at || 0).getTime()
    })
    return json(visible)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductsPost(request: Request): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const body = await request.json()

    const title = String(body.title || '').trim()
    const description = String(body.description || '').trim()
    const lat = body.lat
    const lng = body.lng
    const visibility = body.visibility || 'public'
    if (!title || !description) return json({ error: 'Title and description are required' }, 400)
    if (typeof lat !== 'number' || typeof lng !== 'number') return json({ error: 'A map pin is required' }, 400)
    if (!['public', 'followers'].includes(visibility)) return json({ error: 'Invalid visibility' }, 400)

    const links = parseContactLinks(body.contact_links)
    if (links instanceof Response) return links
    if (links.length === 0) return json({ error: 'Add at least one contact link' }, 400)

    const price = body.price === undefined || body.price === null || body.price === '' ? null : Number(body.price)
    if (price !== null && (!Number.isFinite(price) || price < 0)) return json({ error: 'Invalid price' }, 400)
    if (body.starts_at && Number.isNaN(new Date(String(body.starts_at)).getTime())) {
      return json({ error: 'Choose a valid start time.' }, 400)
    }

    const { data, error } = await supabase
      .from('products')
      .insert({
        user_id: user.id,
        title,
        description,
        price,
        currency: String(body.currency || process.env.SELLZONE_CURRENCY || 'KES'),
        lat,
        lng,
        visibility,
        accepts_bids: Boolean(body.accepts_bids),
        accepts_buy: body.accepts_buy !== false,
        accepts_exchange: Boolean(body.accepts_exchange),
        contact_links: links,
        status: 'active',
        expires_at: new Date(Date.now() + PRODUCT_LIFETIME_MS).toISOString(),
        category: parseCategory(body.category),
        starts_at: body.starts_at ? new Date(String(body.starts_at)).toISOString() : new Date().toISOString(),
      })
      .select(PRODUCT_SELECT)
      .single()

    if (error) throw error
    return json(withImageUrls(data), 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductPatch(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const body = await request.json()

    if (
      body.expires_at !== undefined
      || body.status !== undefined
      || body.expiring_notice_sent_at !== undefined
      || body.user_id !== undefined
    ) {
      return json({ error: 'The weekly end date stays the same unless you pay to extend this ad' }, 400)
    }

    const { data: existing, error: loadError } = await supabase
      .from('products')
      .select('id, user_id, expires_at, status, currency')
      .eq('id', productId)
      .maybeSingle()
    if (loadError) throw loadError
    if (!existing || existing.user_id !== user.id) return json({ error: 'Product not found' }, 404)

    const title = String(body.title || '').trim()
    const description = String(body.description || '').trim()
    const lat = body.lat
    const lng = body.lng
    const visibility = body.visibility || 'public'
    if (!title || !description) return json({ error: 'Title and description are required' }, 400)
    if (typeof lat !== 'number' || typeof lng !== 'number') return json({ error: 'A map pin is required' }, 400)
    if (!['public', 'followers'].includes(visibility)) return json({ error: 'Invalid visibility' }, 400)

    const links = parseContactLinks(body.contact_links)
    if (links instanceof Response) return links
    if (links.length === 0) return json({ error: 'Add at least one contact link' }, 400)

    const price = body.price === undefined || body.price === null || body.price === '' ? null : Number(body.price)
    if (price !== null && (!Number.isFinite(price) || price < 0)) return json({ error: 'Invalid price' }, 400)
    if (body.starts_at && Number.isNaN(new Date(String(body.starts_at)).getTime())) {
      return json({ error: 'Choose a valid start time.' }, 400)
    }

    const { data, error } = await supabase
      .from('products')
      .update({
        title,
        description,
        price,
        currency: String(body.currency || existing.currency || process.env.SELLZONE_CURRENCY || 'KES'),
        lat,
        lng,
        visibility,
        accepts_bids: Boolean(body.accepts_bids),
        accepts_buy: body.accepts_buy !== false,
        accepts_exchange: Boolean(body.accepts_exchange),
        contact_links: links,
        category: parseCategory(body.category),
        ...(body.starts_at ? { starts_at: new Date(String(body.starts_at)).toISOString() } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', productId)
      .eq('user_id', user.id)
      .select(PRODUCT_SELECT)
      .single()

    if (error) throw error
    if (data.expires_at !== existing.expires_at || data.status !== existing.status) {
      await supabase
        .from('products')
        .update({ expires_at: existing.expires_at, status: existing.status })
        .eq('id', productId)
        .eq('user_id', user.id)
      return json({ error: 'The weekly end date stays the same unless you pay to extend this ad' }, 400)
    }
    return json(withImageUrls(data))
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductDelete(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data: product, error: loadError } = await supabase
      .from('products')
      .select('id, user_id')
      .eq('id', productId)
      .maybeSingle()
    if (loadError) throw loadError
    if (!product || product.user_id !== user.id) return json({ error: 'Product not found' }, 404)

    const { data: images } = await supabase
      .from('product_images')
      .select('storage_path')
      .eq('product_id', productId)
    const paths = (images || []).map((image) => image.storage_path).filter(Boolean)
    if (paths.length > 0) {
      await supabase.storage.from('product-images').remove(paths)
    }

    const { error } = await supabase.from('products').delete().eq('id', productId).eq('user_id', user.id)
    if (error) throw error
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductGet(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data, error } = await supabase.from('products').select(PRODUCT_SELECT).eq('id', productId).maybeSingle()
    if (error) throw error
    if (!data) return json({ error: 'Product not found' }, 404)
    if (!(await viewerCanSee(supabase, data, user?.id || null))) return json({ error: 'Product not found' }, 404)
    if (user && data.user_id !== user.id) {
      const safety = await loadSafety(supabase, user.id)
      if (hideFromViewer(data.user_id, data.visibility, safety)) return json({ error: 'Product not found' }, 404)
    }

    const [{ data: bids }, { data: offers }, { data: arrangements }] = await Promise.all([
      supabase.from('product_bids').select('*').eq('product_id', productId).order('created_at', { ascending: false }),
      supabase.from('product_offers').select('*').eq('product_id', productId).order('created_at', { ascending: false }),
      supabase.from('arrangements').select('*').eq('product_id', productId).order('created_at', { ascending: false }),
    ])

    const owner = user?.id === data.user_id
    const viewerId = user?.id
    return json({
      ...withImageUrls(data),
      bids: (bids || []).filter((bid) => owner || bid.bidder_id === viewerId),
      offers: (offers || []).filter((offer) => owner || offer.sender_id === viewerId),
      arrangements: (arrangements || []).filter((item) =>
        owner || item.seller_id === viewerId || item.counterparty_id === viewerId
      ),
      active: isActiveListing(data),
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductImagePost(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data: product, error: productError } = await supabase
      .from('products')
      .select('id, user_id')
      .eq('id', productId)
      .maybeSingle()
    if (productError) throw productError
    if (!product || product.user_id !== user.id) return json({ error: 'Product not found' }, 404)

    const { count } = await supabase
      .from('product_images')
      .select('*', { count: 'exact', head: true })
      .eq('product_id', productId)
    if ((count || 0) >= MAX_PRODUCT_IMAGES) return json({ error: 'A product can have at most 5 images' }, 400)

    const form = await request.formData()
    const file = form.get('file')
    if (!(file instanceof File)) return json({ error: 'Image file is required' }, 400)
    if (!file.type.startsWith('image/')) return json({ error: 'File must be an image' }, 400)
    if (file.size > 5 * 1024 * 1024) return json({ error: 'Images must be 5MB or smaller' }, 400)

    const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
    const storagePath = `${user.id}/${productId}/${Date.now()}.${extension}`
    const bytes = new Uint8Array(await file.arrayBuffer())
    const { error: uploadError } = await supabase.storage.from('product-images').upload(storagePath, bytes, {
      contentType: file.type,
      upsert: false,
    })
    if (uploadError) return json({ error: uploadError.message }, 400)

    const { data, error } = await supabase
      .from('product_images')
      .insert({ product_id: productId, storage_path: storagePath, sort_order: count || 0 })
      .select()
      .single()
    if (error) return json({ error: error.message }, 400)

    return json({ ...data, url: publicImageUrl(storagePath) }, 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductImageDelete(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const imageId = new URL(request.url).searchParams.get('imageId')
    if (!imageId) return json({ error: 'imageId is required' }, 400)

    const { data: product } = await supabase.from('products').select('user_id').eq('id', productId).maybeSingle()
    if (!product || product.user_id !== user.id) return json({ error: 'Product not found' }, 404)

    const { data: image } = await supabase.from('product_images').select('*').eq('id', imageId).eq('product_id', productId).maybeSingle()
    if (!image) return json({ error: 'Image not found' }, 404)

    await supabase.storage.from('product-images').remove([image.storage_path])
    const { error } = await supabase.from('product_images').delete().eq('id', imageId)
    if (error) throw error
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleProductRecreate(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const { data: product, error } = await supabase.from('products').select('*').eq('id', productId).maybeSingle()
    if (error) throw error
    if (!product || product.user_id !== user.id) return json({ error: 'Product not found' }, 404)

    const { data: created, error: insertError } = await supabase
      .from('products')
      .insert({
        user_id: user.id,
        title: product.title,
        description: product.description,
        price: product.price,
        currency: product.currency,
        lat: product.lat,
        lng: product.lng,
        visibility: product.visibility,
        accepts_bids: product.accepts_bids,
        accepts_buy: product.accepts_buy,
        accepts_exchange: product.accepts_exchange,
        contact_links: product.contact_links,
        status: 'active',
        expires_at: new Date(Date.now() + PRODUCT_LIFETIME_MS).toISOString(),
      })
      .select(PRODUCT_SELECT)
      .single()
    if (insertError) throw insertError

    const { data: images } = await supabase.from('product_images').select('*').eq('product_id', productId)
    if (images && images.length > 0) {
      await supabase.from('product_images').insert(
        images.map((image) => ({
          product_id: created.id,
          storage_path: image.storage_path,
          sort_order: image.sort_order,
        }))
      )
    }

    return json(withImageUrls(created), 201)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

const PERIODS = ['week', 'month', 'year'] as const

function configuredExtensionAmount(period: (typeof PERIODS)[number]): number | null {
  const raw = period === 'week'
    ? process.env.SELLZONE_PRICE_WEEK
    : period === 'month'
      ? process.env.SELLZONE_PRICE_MONTH
      : process.env.SELLZONE_PRICE_YEAR
  const amount = Number(raw)
  return Number.isInteger(amount) && amount > 0 ? amount : null
}

export function handleProductExtensions(): Response {
  const paymentsReady = Boolean(process.env.PAYSTACK_SECRET_KEY?.trim() && createServiceRoleClient())
  return json({
    week: paymentsReady && configuredExtensionAmount('week') !== null,
    month: paymentsReady && configuredExtensionAmount('month') !== null,
    year: paymentsReady && configuredExtensionAmount('year') !== null,
  })
}

export async function handleProductExtend(request: Request, productId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth

    const secret = process.env.PAYSTACK_SECRET_KEY?.trim()
    if (!secret || !createServiceRoleClient()) {
      return json({ error: 'Paystack and the service role key are not configured' }, 503)
    }

    const { period } = await request.json() as { period?: string }
    if (!period || !PERIODS.includes(period as (typeof PERIODS)[number])) {
      return json({ error: 'Period must be week, month, or year' }, 400)
    }

    const amount = configuredExtensionAmount(period as (typeof PERIODS)[number])
    if (amount === null) {
      return json({ error: `Price for ${period} is not configured` }, 503)
    }

    const { data: product } = await supabase.from('products').select('id, user_id, title').eq('id', productId).maybeSingle()
    if (!product || product.user_id !== user.id) return json({ error: 'Product not found' }, 404)
    if (!user.email) return json({ error: 'Your account has no email' }, 400)

    const reference = `sellzone_${productId.slice(0, 8)}_${Date.now()}`
    const { error: paymentError } = await supabase.from('product_payments').insert({
      reference,
      product_id: productId,
      user_id: user.id,
      period,
      amount,
      status: 'pending',
    })
    if (paymentError) throw paymentError

    const currency = process.env.SELLZONE_CURRENCY || 'KES'
    const origin = request.headers.get('origin') || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3000'
    const paystack = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: user.email,
        amount,
        currency,
        reference,
        callback_url: `${origin}/sellzone/${productId}`,
        metadata: { product_id: productId, period, user_id: user.id },
      }),
    })
    const payload = await paystack.json()
    if (!paystack.ok || !payload.status) {
      return json({ error: payload.message || 'Paystack could not start the payment' }, 502)
    }

    return json({
      authorization_url: payload.data.authorization_url,
      reference: payload.data.reference,
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
