import { NextRequest } from 'next/server'
import { handleRoutesGet, handleRoutesPost } from '@/server/src/routes/saved-routes'

export function GET(request: NextRequest) {
  return handleRoutesGet(request)
}

export function POST(request: NextRequest) {
  return handleRoutesPost(request)
}
