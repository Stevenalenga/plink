import { NextRequest } from 'next/server'
import { handleContactPost } from '@/server/src/routes/owner'

export function POST(request: NextRequest) {
  return handleContactPost(request)
}
