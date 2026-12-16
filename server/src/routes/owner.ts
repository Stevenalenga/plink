import { getAuth, getOptionalAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { createServiceRoleClient } from '../lib/supabase'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const PERIODS = ['week', 'month', 'year'] as const

function amountFor(period: (typeof PERIODS)[number]) {
  const raw = period === 'week'
    ? process.env.SELLZONE_PRICE_WEEK
    : period === 'month'
      ? process.env.SELLZONE_PRICE_MONTH
      : process.env.SELLZONE_PRICE_YEAR
  const amount = Number(raw)
  return Number.isInteger(amount) && amount > 0 ? amount : null
}

async function ownerTarget(supabase: { from: (table: string) => any }, type: string, id: string) {
  const table = type === 'location' ? 'locations' : 'products'
  const { data, error } = await supabase.from(table).select('id, user_id, view_count, boosted_until, starts_at').eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

export async function handleViewPost(request: Request): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const body = await request.json() as { targetType?: unknown; targetId?: unknown }
    const targetType = body.targetType === 'location' || body.targetType === 'product' ? body.targetType : ''
    const targetId = typeof body.targetId === 'string' ? body.targetId : ''
    if (!targetType || !UUID.test(targetId)) return json({ error: 'Choose a place or an ad.' }, 400)
    const row = await ownerTarget(supabase, targetType, targetId)
    if (!row) return json({ error: 'Not found.' }, 404)
    if (user && row.user_id === user.id) return json({ ok: true, counted: false })
    const next = Number(row.view_count || 0) + 1
    const table = targetType === 'location' ? 'locations' : 'products'
    const { error } = await supabase.from(table).update({ view_count: next }).eq('id', targetId)
    if (error) throw error
    return json({ ok: true, counted: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleContactPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to message.' }, 401)
    const { user, supabase } = auth
    const body = await request.json() as { targetType?: unknown; targetId?: unknown }
    const targetType = body.targetType === 'location' || body.targetType === 'product' ? body.targetType : ''
    const targetId = typeof body.targetId === 'string' ? body.targetId : ''
    if (!targetType || !UUID.test(targetId)) return json({ error: 'Choose a place or an ad.' }, 400)
    const row = await ownerTarget(supabase, targetType, targetId)
    if (!row || row.user_id === user.id) return json({ ok: true })
    const { error } = await supabase.from('contact_events').insert({
      actor_id: user.id,
      target_type: targetType,
      target_id: targetId,
    })
    if (error && error.code !== '23505') throw error
    return json({ ok: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleStatsGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view these counts.' }, 401)
    const { user, supabase } = auth
    const url = new URL(request.url)
    const targetType = url.searchParams.get('targetType') || ''
    const targetId = url.searchParams.get('targetId') || ''
    if ((targetType !== 'location' && targetType !== 'product') || !UUID.test(targetId)) {
      return json({ error: 'Choose a place or an ad.' }, 400)
    }
    const row = await ownerTarget(supabase, targetType, targetId)
    if (!row || row.user_id !== user.id) return json({ error: 'Not found.' }, 404)
    const { count: contacts } = await supabase
      .from('contact_events')
      .select('id', { count: 'exact', head: true })
      .eq('target_type', targetType)
      .eq('target_id', targetId)
    let saves = 0
    let bids = 0
    let offers = 0
    if (targetType === 'location') {
      const { count } = await supabase.from('bookmark_places').select('location_id', { count: 'exact', head: true }).eq('location_id', targetId)
      saves = count || 0
    } else {
      const [{ count: bidCount }, { count: offerCount }] = await Promise.all([
        supabase.from('product_bids').select('id', { count: 'exact', head: true }).eq('product_id', targetId),
        supabase.from('product_offers').select('id', { count: 'exact', head: true }).eq('product_id', targetId),
      ])
      bids = bidCount || 0
      offers = offerCount || 0
    }
    return json({
      views: Number(row.view_count || 0),
      saves,
      contacts: contacts || 0,
      bids,
      offers,
      boosted_until: row.boosted_until,
      starts_at: row.starts_at,
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleBoostPost(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to boost.' }, 401)
    const { user, supabase } = auth
    const secret = process.env.PAYSTACK_SECRET_KEY?.trim()
    if (!secret || !createServiceRoleClient()) {
      return json({ error: 'Paystack and the service role key are not configured' }, 503)
    }
    const body = await request.json() as { targetType?: unknown; targetId?: unknown; period?: unknown }
    const targetType = body.targetType === 'location' || body.targetType === 'product' ? body.targetType : ''
    const targetId = typeof body.targetId === 'string' ? body.targetId : ''
    const period = PERIODS.includes(body.period as (typeof PERIODS)[number]) ? body.period as (typeof PERIODS)[number] : null
    if (!targetType || !UUID.test(targetId) || !period) return json({ error: 'Choose what to boost and for how long.' }, 400)
    const amount = amountFor(period)
    if (amount === null) return json({ error: `Price for ${period} is not configured` }, 503)
    const row = await ownerTarget(supabase, targetType, targetId)
    if (!row || row.user_id !== user.id) return json({ error: 'Not found.' }, 404)
    if (!user.email) return json({ error: 'Your account has no email' }, 400)

    const reference = `boost_${targetId.slice(0, 8)}_${Date.now()}`
    const { error: paymentError } = await supabase.from('product_payments').insert({
      reference,
      product_id: targetType === 'product' ? targetId : null,
      location_id: targetType === 'location' ? targetId : null,
      user_id: user.id,
      period,
      amount,
      status: 'pending',
      purpose: 'boost',
    })
    if (paymentError) throw paymentError

    const origin = request.headers.get('origin') || process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3000'
    const paystack = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: user.email,
        amount,
        currency: process.env.SELLZONE_CURRENCY || 'KES',
        reference,
        callback_url: targetType === 'product' ? `${origin}/sellzone/${targetId}` : `${origin}/map`,
        metadata: { purpose: 'boost', target_type: targetType, target_id: targetId, period },
      }),
    })
    const payload = await paystack.json()
    if (!paystack.ok || !payload.status) return json({ error: payload.message || 'Paystack could not start the payment' }, 502)
    return json({ authorization_url: payload.data.authorization_url, reference: payload.data.reference })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
