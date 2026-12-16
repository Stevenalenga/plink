import { NextRequest } from 'next/server'
import { handleProfileGet, handleProfilePatch } from '@/server/src/routes/settings'

export function GET(request: NextRequest) {
  return handleProfileGet(request)
}

export function PATCH(request: NextRequest) {
  return handleProfilePatch(request)
}
