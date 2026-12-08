import { NextRequest } from 'next/server'
import { handleProductDelete, handleProductGet, handleProductPatch } from '@/server/src/routes/products'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleProductGet(request, id)
}

export async function PATCH(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleProductPatch(request, id)
}

export async function DELETE(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleProductDelete(request, id)
}
