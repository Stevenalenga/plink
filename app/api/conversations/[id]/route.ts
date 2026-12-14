import { NextRequest } from 'next/server'
import { handleConversationPatch } from '@/server/src/routes/conversations'

type Context = { params: Promise<{ id: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleConversationPatch(request, id)
}
