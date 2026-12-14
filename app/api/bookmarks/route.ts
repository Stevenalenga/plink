import { NextRequest } from 'next/server'
import { handleBookmarksGet, handleBookmarksPost } from '@/server/src/routes/bookmarks'

export function GET(request: NextRequest) {
  return handleBookmarksGet(request)
}

export function POST(request: NextRequest) {
  return handleBookmarksPost(request)
}
