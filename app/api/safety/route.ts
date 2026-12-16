import { NextRequest } from 'next/server'
import { handleReportPost, handleSafetyGet } from '@/server/src/routes/safety'

export function GET(request: NextRequest) {
  return handleSafetyGet(request)
}

export function POST(request: NextRequest) {
  return handleReportPost(request)
}
