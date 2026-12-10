import { NextRequest } from 'next/server'
import { handleAdminProductsGet } from '@/server/src/routes/admin-manage'

export function GET(request: NextRequest) {
  return handleAdminProductsGet(request)
}
