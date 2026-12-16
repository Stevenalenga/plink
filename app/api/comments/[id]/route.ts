import { NextRequest } from 'next/server'
import { handleCommentDelete } from '@/server/src/routes/comments'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleCommentDelete(request, id)
}
