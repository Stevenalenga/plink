import { NextRequest } from 'next/server'
import { handleAdminLocationDelete, handleAdminLocationPatch } from '@/server/src/routes/admin-manage'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminLocationPatch(request, id)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminLocationDelete(request, id)
}
