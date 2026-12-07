import { NextRequest } from 'next/server'
import { handleProductOfferPatch } from '@/server/src/routes/product-offers'

type Context = { params: { id: string; offerId: string } | Promise<{ id: string; offerId: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id, offerId } = await context.params
  return handleProductOfferPatch(request, id, offerId)
}
