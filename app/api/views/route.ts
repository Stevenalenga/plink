import { NextRequest } from 'next/server'
import { handleViewPost } from '@/server/src/routes/owner'

export function POST(request: NextRequest) {
  return handleViewPost(request)
}
