import { NextRequest } from 'next/server'
import { handleReceiptsGet, handleReceiptsPatch } from '@/server/src/routes/settings'

export function GET(request: NextRequest) {
  return handleReceiptsGet(request)
}

export function PATCH(request: NextRequest) {
  return handleReceiptsPatch(request)
}
