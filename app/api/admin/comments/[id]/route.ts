import { NextRequest } from 'next/server'
import { handleAdminCommentDelete } from '@/server/src/routes/admin-manage'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminCommentDelete(request, id)
}
