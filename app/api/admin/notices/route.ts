import { NextRequest } from 'next/server'
import { handleAdminNoticesGet, handleAdminNoticesPost } from '@/server/src/routes/admin-manage'

export function GET(request: NextRequest) {
  return handleAdminNoticesGet(request)
}

export function POST(request: NextRequest) {
  return handleAdminNoticesPost(request)
}
