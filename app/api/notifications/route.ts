import { NextRequest } from 'next/server'
import { handleNotificationsGet } from '@/server/src/routes/notifications'

export function GET(request: NextRequest) {
  return handleNotificationsGet(request)
}
