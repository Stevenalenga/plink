import { NextRequest } from 'next/server'
import { handleBlockDelete, handleBlockPost } from '@/server/src/routes/safety'

type Context = { params: { userId: string } | Promise<{ userId: string }> }

export async function POST(request: NextRequest, context: Context) {
  const { userId } = await context.params
  return handleBlockPost(request, userId)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { userId } = await context.params
  return handleBlockDelete(request, userId)
}
