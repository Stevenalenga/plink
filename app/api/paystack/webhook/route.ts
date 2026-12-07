import { NextRequest } from 'next/server'
import { handlePaystackWebhook } from '@/server/src/routes/paystack'

export async function POST(request: NextRequest) {
  const raw = await request.text()
  return handlePaystackWebhook(raw, request.headers.get('x-paystack-signature'))
}
