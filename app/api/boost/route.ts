import { NextRequest } from 'next/server'
import { handleBoostPost } from '@/server/src/routes/owner'

export function POST(request: NextRequest) {
  return handleBoostPost(request)
}
