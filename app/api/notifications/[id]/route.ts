import { NextRequest } from 'next/server'
import { handleNotificationPatch } from '@/server/src/routes/notifications'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleNotificationPatch(request, id)
}
