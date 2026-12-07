import { NextRequest } from 'next/server'
import { handleAdminUsersGet } from '@/server/src/routes/admin-users'

export function GET(request: NextRequest) {
  return handleAdminUsersGet(request)
}
