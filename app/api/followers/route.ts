import { NextRequest } from 'next/server'
import { handleFollowersGet, handleFollowersPost } from '@/server/src/routes/followers'

export function GET(request: NextRequest) {
  return handleFollowersGet(request)
}

export function POST(request: NextRequest) {
  return handleFollowersPost(request)
}
