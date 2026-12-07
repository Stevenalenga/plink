import { NextRequest } from 'next/server'
import { handleMyBidsGet } from '@/server/src/routes/bids'

export function GET(request: NextRequest) {
  return handleMyBidsGet(request)
}
