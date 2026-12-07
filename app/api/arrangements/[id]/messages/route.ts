import { NextRequest } from 'next/server'
import { handleArrangementMessagePost } from '@/server/src/routes/product-offers'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleArrangementMessagePost(request, id)
}
