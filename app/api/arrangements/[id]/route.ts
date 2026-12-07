import { NextRequest } from 'next/server'
import { handleArrangementGet, handleArrangementPatch } from '@/server/src/routes/product-offers'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleArrangementGet(request, id)
}

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleArrangementPatch(request, id)
}
