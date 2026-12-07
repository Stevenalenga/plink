import { NextRequest } from 'next/server'
import { handleLocationsGet, handleLocationsPost } from '@/server/src/routes/locations'

export function GET(request: NextRequest) {
  return handleLocationsGet(request)
}

export function POST(request: NextRequest) {
  return handleLocationsPost(request)
}
