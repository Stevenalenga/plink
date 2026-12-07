import { NextRequest } from 'next/server'
import { handleLocationPatch } from '@/server/src/routes/locations'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleLocationPatch(request, id)
}
