import { NextRequest } from 'next/server'
import { handleAdminUserSuspend } from '@/server/src/routes/admin-users'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleAdminUserSuspend(request, id)
}
