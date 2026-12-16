import { NextRequest } from 'next/server'
import { handleAdminReviewDelete } from '@/server/src/routes/admin-manage'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminReviewDelete(request, id)
}