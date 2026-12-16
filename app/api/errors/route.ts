import { NextRequest } from 'next/server'
import { handleErrorReport } from '@/server/src/routes/errors'

export function POST(request: NextRequest) {
  return handleErrorReport(request)
}
