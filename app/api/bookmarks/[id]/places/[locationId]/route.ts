import { NextRequest } from 'next/server'
import { handleBookmarkPlaceDelete } from '@/server/src/routes/bookmarks'

type Context = { params: { id: string; locationId: string } | Promise<{ id: string; locationId: string }> }

export async function DELETE(request: NextRequest, context: Context) {
  const { id, locationId } = await context.params
  return handleBookmarkPlaceDelete(request, id, locationId)
}
