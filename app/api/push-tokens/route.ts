import { NextRequest } from 'next/server'
import { handlePushTokenDelete, handlePushTokenPost } from '@/server/src/routes/push-tokens'

export function POST(request: NextRequest) {
  return handlePushTokenPost(request)
}

export function DELETE(request: NextRequest) {
  return handlePushTokenDelete(request)
}
