import { NextRequest } from 'next/server'
import { handleAdminUserDelete, handleAdminUserPatch } from '@/server/src/routes/admin-users'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminUserPatch(request, id)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminUserDelete(request, id)
}
