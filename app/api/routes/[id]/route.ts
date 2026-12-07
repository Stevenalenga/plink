import { NextRequest } from 'next/server'
import { handleRouteDelete, handleRouteGet, handleRoutePatch } from '@/server/src/routes/saved-routes'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleRouteGet(request, id)
}

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleRoutePatch(request, id)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleRouteDelete(request, id)
}
