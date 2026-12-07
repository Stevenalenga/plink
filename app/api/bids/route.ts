import { NextRequest } from 'next/server'
import { handleBidsPost } from '@/server/src/routes/bids'

export function POST(request: NextRequest) {
  return handleBidsPost(request)
}
