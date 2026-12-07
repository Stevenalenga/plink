import { NextRequest } from 'next/server'
import { handleBidDelete, handleBidPatch } from '@/server/src/routes/bids'

type Context = { params: { bidId: string } | Promise<{ bidId: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { bidId } = await context.params
  return handleBidPatch(request, bidId)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { bidId } = await context.params
  return handleBidDelete(request, bidId)
}
