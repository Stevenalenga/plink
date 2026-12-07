import { NextRequest } from 'next/server'
import { handleProductsGet, handleProductsPost } from '@/server/src/routes/products'

export function GET(request: NextRequest) {
  return handleProductsGet(request)
}

export function POST(request: NextRequest) {
  return handleProductsPost(request)
}
