import { NextRequest } from 'next/server'
import { handleAdminLocationsGet } from '@/server/src/routes/admin-manage'

export function GET(request: NextRequest) {
  return handleAdminLocationsGet(request)
}
