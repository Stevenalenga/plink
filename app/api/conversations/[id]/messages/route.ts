import { NextRequest } from 'next/server'
import { handleConversationMessagesGet, handleConversationMessagesPost } from '@/server/src/routes/conversations'

type Context = { params: Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleConversationMessagesGet(request, id)
}

export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleConversationMessagesPost(request, id)
}
