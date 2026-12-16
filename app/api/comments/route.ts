import { NextRequest } from 'next/server'
import { handleCommentsGet, handleCommentsPost } from '@/server/src/routes/comments'

export function GET(request: NextRequest) {
  return handleCommentsGet(request)
}

export function POST(request: NextRequest) {
  return handleCommentsPost(request)
}
