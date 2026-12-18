import { NextRequest } from 'next/server'
import { handleConversationsGet, handleConversationsMarkRead, handleConversationsPost } from '@/server/src/routes/conversations'

export function GET(request: NextRequest) {
  return handleConversationsGet(request)
}

export function POST(request: NextRequest) {
  return handleConversationsPost(request)
}

export function PATCH(request: NextRequest) {
  return handleConversationsMarkRead(request)
}
