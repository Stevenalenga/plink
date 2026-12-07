import { NextRequest } from 'next/server'
import { handleLocationBidsGet } from '@/server/src/routes/bids'

type Context = { params: { locationId: string } | Promise<{ locationId: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { locationId } = await context.params
  return handleLocationBidsGet(request, locationId)
}
