import { createClient, type SupabaseClient } from '@supabase/supabase-js'

function requiredEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing ${name}`)
  }
  return value
}

export function supabaseUrl(): string {
  return requiredEnv('NEXT_PUBLIC_SUPABASE_URL')
}

export function supabaseAnonKey(): string {
  return requiredEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY')
}

/** Service-role client for admin auth operations. Null when the key is not set. */
export function createServiceRoleClient(): SupabaseClient | null {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  if (!serviceRoleKey) return null

  return createClient(supabaseUrl(), serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

/**
 * Server Supabase client.
 * Uses the service role key when it is set, otherwise the anon key.
 * A user access token is attached so row-level security can see the caller
 * when the anon key is in use.
 */
export function createServerSupabaseClient(token?: string): SupabaseClient {
  const url = supabaseUrl()
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (serviceRoleKey) {
    return createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  }

  return createClient(url, supabaseAnonKey(), {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: {
      headers: token
        ? {
            Authorization: `Bearer ${token}`,
          }
        : {},
    },
  })
}
