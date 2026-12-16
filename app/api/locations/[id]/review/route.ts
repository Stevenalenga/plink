import { NextRequest } from 'next/server'
import { handleLocationReviewGet, handleLocationReviewPut } from '@/server/src/routes/comments'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleLocationReviewGet(request, id)
}

export async function PUT(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleLocationReviewPut(request, id)
}
