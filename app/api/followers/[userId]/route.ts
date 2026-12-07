import { NextRequest } from 'next/server'
import { handleFollowerUserDelete, handleFollowerUserGet } from '@/server/src/routes/followers'

type Context = { params: { userId: string } | Promise<{ userId: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { userId } = await context.params
  return handleFollowerUserGet(request, userId)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { userId } = await context.params
  return handleFollowerUserDelete(request, userId)
}
