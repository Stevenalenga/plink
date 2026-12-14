import { NextRequest } from 'next/server'
import { handleConversationsGet, handleConversationsPost } from '@/server/src/routes/conversations'

export function GET(request: NextRequest) {
  return handleConversationsGet(request)
}

export function POST(request: NextRequest) {
  return handleConversationsPost(request)
}
