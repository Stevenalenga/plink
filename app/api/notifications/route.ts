import { NextRequest } from 'next/server'
import { handleNotificationDelete, handleNotificationPatch, handleNotificationsGet } from '@/server/src/routes/notifications'

export function GET(request: NextRequest) {
  return handleNotificationsGet(request)
}

export function PATCH(request: NextRequest) {
  return handleNotificationPatch(request)
}

export function DELETE(request: NextRequest) {
  return handleNotificationDelete(request)
}
