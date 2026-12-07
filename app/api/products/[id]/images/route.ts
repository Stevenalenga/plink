import { NextRequest } from 'next/server'
import { handleProductImageDelete, handleProductImagePost } from '@/server/src/routes/products'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleProductImagePost(request, id)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleProductImageDelete(request, id)
}
