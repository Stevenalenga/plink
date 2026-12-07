import { handleProductExtensions } from '@/server/src/routes/products'

export function GET() {
  return handleProductExtensions()
}
