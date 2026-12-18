import type { SupabaseClient } from '@supabase/supabase-js'
import { sendEmail } from './email'
import { sendPush } from './push'

type ProductNotice = {
  id: string
  title: string
  currency: string
  user_id: string
}

async function contact(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from('users').select('name, email').eq('id', userId).maybeSingle()
  return {
    name: data?.name ? String(data.name) : 'Someone',
    email: data?.email ? String(data.email) : '',
  }
}

async function recordNotice(
  supabase: SupabaseClient,
  userId: string,
  productId: string,
  kind: string,
  email: string,
  subject: string,
  text: string
) {
  const { data, error } = await supabase
    .from('notifications')
    .insert({
      user_id: userId,
      product_id: productId,
      kind,
    })
    .select('id')
    .maybeSingle()
  if (error && error.code !== '23505') {
    console.error('Could not save notification:', error.message)
  }
  if (data?.id) {
    await sendPush(userId, {
      title: subject,
      body: text,
      data: {
        notificationId: String(data.id),
        kind,
        productId,
      },
    })
  }
  await sendEmail(email, subject, text)
}

export async function notifyBidReceived(
  supabase: SupabaseClient,
  product: ProductNotice,
  bid: { id: string; amount: number },
  bidderId: string
) {
  try {
    const seller = await contact(supabase, product.user_id)
    const bidder = await contact(supabase, bidderId)
    const amount = `${product.currency} ${bid.amount}`
    await recordNotice(
      supabase,
      product.user_id,
      product.id,
      `bid_received:${bid.id}`,
      seller.email,
      `New bid on ${product.title}`,
      `${bidder.name} placed a bid of ${amount} on "${product.title}". Open the ad to accept or decline it.`
    )
  } catch (error) {
    console.error('Bid received notice failed:', error)
  }
}

export async function notifyBidAccepted(
  supabase: SupabaseClient,
  product: ProductNotice,
  bid: { id: string; amount: number; bidder_id: string }
) {
  try {
    const bidder = await contact(supabase, bid.bidder_id)
    const amount = `${product.currency} ${bid.amount}`
    await recordNotice(
      supabase,
      bid.bidder_id,
      product.id,
      `bid_accepted:${bid.id}`,
      bidder.email,
      `Your bid was accepted: ${product.title}`,
      `Your bid of ${amount} on "${product.title}" was accepted. Open the ad to arrange the meetup.`
    )
  } catch (error) {
    console.error('Bid accepted notice failed:', error)
  }
}
