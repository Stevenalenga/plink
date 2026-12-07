import { NextRequest } from 'next/server'
import { handleProductGet } from '@/server/src/routes/products'

type Context = { params: { id: string } | Promise<{ id: string }> }

export async function GET(request: NextRequest, context: Context) {
  const { id } = await context.params
  return handleProductGet(request, id)
}
