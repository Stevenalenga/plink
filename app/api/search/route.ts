import { NextRequest } from 'next/server'
import { handleSearchGet } from '@/server/src/routes/search'

export function GET(request: NextRequest) {
  return handleSearchGet(request)
}
