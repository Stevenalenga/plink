import { NextRequest } from 'next/server'
import { handleAvatarPost } from '@/server/src/routes/settings'

export function POST(request: NextRequest) {
  return handleAvatarPost(request)
}
