import { NextRequest } from 'next/server'
import { handleNotificationDelete, handleNotificationPatch } from '@/server/src/routes/notifications'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleNotificationPatch(request, id)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleNotificationDelete(request, id)
}
