import { NextRequest } from 'next/server'
import { handleAdminReportsGet } from '@/server/src/routes/admin-manage'

export function GET(request: NextRequest) {
  return handleAdminReportsGet(request)
}
