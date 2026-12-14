import { NextRequest } from 'next/server'
import { handleBookmarkDelete } from '@/server/src/routes/bookmarks'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleBookmarkDelete(request, id)
}
