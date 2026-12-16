import { NextRequest } from 'next/server'
import { handleStatsGet } from '@/server/src/routes/owner'

export function GET(request: NextRequest) {
  return handleStatsGet(request)
}
