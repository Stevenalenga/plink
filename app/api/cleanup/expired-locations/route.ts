import { NextRequest } from 'next/server'
import { handleCleanupGet, handleCleanupPost } from '@/server/src/routes/cleanup'

export function GET(request: NextRequest) {
  return handleCleanupGet(request)
}

export function POST(request: NextRequest) {
  return handleCleanupPost(request)
}
