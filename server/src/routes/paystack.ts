import { createHmac, timingSafeEqual } from 'crypto'
import { errorMessage, json } from '../lib/http'
import { createServiceRoleClient } from '../lib/supabase'

export async function handlePaystackWebhook(rawBody: string, signature: string | null): Promise<Response> {
  try {
    const secret = process.env.PAYSTACK_SECRET_KEY?.trim()
    const admin = createServiceRoleClient()
    if (!secret || !admin) {
      return json({ error: 'Paystack and the service role key are not configured' }, 503)
    }
    if (!signature) return json({ error: 'Missing signature' }, 401)

    const digest = createHmac('sha512', secret).update(rawBody).digest('hex')
    const left = Buffer.from(digest)
    const right = Buffer.from(signature)
    if (left.length !== right.length || !timingSafeEqual(left, right)) {
      return json({ error: 'Invalid signature' }, 401)
    }

    const event = JSON.parse(rawBody) as { event?: string; data?: { reference?: string } }
    if (event.event !== 'charge.success' || !event.data?.reference) {
      return json({ received: true })
    }

    const { error } = await admin.rpc('confirm_product_payment', { p_reference: event.data.reference })
    if (error) return json({ error: error.message }, 400)
    return json({ received: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
