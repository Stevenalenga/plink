import { NextRequest } from 'next/server'
import { handleAdminErrorsGet } from '@/server/src/routes/errors'

export function GET(request: NextRequest) {
  return handleAdminErrorsGet(request)
}
