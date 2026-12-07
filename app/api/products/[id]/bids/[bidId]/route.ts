import { NextRequest } from 'next/server'
import { handleProductBidPatch } from '@/server/src/routes/product-offers'

type Context = { params: { id: string; bidId: string } | Promise<{ id: string; bidId: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id, bidId } = await context.params
  return handleProductBidPatch(request, id, bidId)
}
