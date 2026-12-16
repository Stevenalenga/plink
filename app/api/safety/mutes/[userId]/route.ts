import { NextRequest } from 'next/server'
import { handleMuteDelete, handleMutePost } from '@/server/src/routes/safety'

type Context = { params: { userId: string } | Promise<{ userId: string }> }

export async function POST(request: NextRequest, context: Context) {
  const { userId } = await context.params
  return handleMutePost(request, userId)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { userId } = await context.params
  return handleMuteDelete(request, userId)
}
