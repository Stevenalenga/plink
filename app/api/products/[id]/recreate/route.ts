import { NextRequest } from 'next/server'
import { handleProductRecreate } from '@/server/src/routes/products'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function POST(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleProductRecreate(request, id)
}
