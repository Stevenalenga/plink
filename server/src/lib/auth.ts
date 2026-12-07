import { createServerClient } from '@supabase/ssr'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { json } from './http'
import { createServerSupabaseClient, supabaseAnonKey, supabaseUrl } from './supabase'

export type AuthContext = {
  user: User
  supabase: SupabaseClient
}

function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined
  for (const part of header.split(';')) {
    const trimmed = part.trim()
    const separator = trimmed.indexOf('=')
    if (separator === -1) continue
    const key = trimmed.slice(0, separator)
    if (key !== name) continue
    return decodeURIComponent(trimmed.slice(separator + 1))
  }
  return undefined
}

function createCookieClient(request: Request): SupabaseClient {
  return createServerClient(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      get(name: string) {
        return readCookie(request.headers.get('cookie'), name)
      },
    },
  })
}

function bearerToken(request: Request): string | null {
  const header = request.headers.get('authorization')
  if (!header || !header.toLowerCase().startsWith('bearer ')) return null
  const token = header.slice(7).trim()
  return token || null
}

/**
 * Resolve the caller from an Authorization bearer token or from Supabase auth cookies.
 * Bearer is used by the standalone API. Cookies keep the existing Next.js frontend working.
 */
export async function getAuth(request: Request): Promise<AuthContext | Response> {
  const token = bearerToken(request)
  if (token) {
    const supabase = createServerSupabaseClient(token)
    const { data: { user }, error } = await supabase.auth.getUser(token)
    if (error || !user) {
      return json({ error: 'Invalid token' }, 401)
    }
    return { user, supabase }
  }

  const supabase = createCookieClient(request)
  const { data: { user }, error } = await supabase.auth.getUser()
  if (error || !user) {
    return json({ error: 'Unauthorized' }, 401)
  }
  return { user, supabase }
}

/**
 * Same as getAuth, but a missing session is anonymous instead of 401.
 * An invalid bearer token is still rejected.
 */
export async function getOptionalAuth(
  request: Request
): Promise<{ user: User | null; supabase: SupabaseClient } | Response> {
  const token = bearerToken(request)
  if (token) {
    const supabase = createServerSupabaseClient(token)
    const { data: { user }, error } = await supabase.auth.getUser(token)
    if (error || !user) {
      return json({ error: 'Invalid token' }, 401)
    }
    return { user, supabase }
  }

  if (request.headers.get('cookie')) {
    const supabase = createCookieClient(request)
    const { data: { user } } = await supabase.auth.getUser()
    if (user) return { user, supabase }
  }

  return { user: null, supabase: createServerSupabaseClient() }
}
