import type { SupabaseClient, User } from '@supabase/supabase-js'
import { isSuperAdminEmail } from '../../../lib/admin'
import { isPlaceholderName, personName } from '../../../lib/person-name'
import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'
import { createServiceRoleClient, supabaseUrl } from '../lib/supabase'

type ProfileRow = {
  id: string
  name: string | null
  email: string | null
  created_at: string
  role?: string | null
}

async function requireSuperAdmin(request: Request): Promise<{ user: User } | Response> {
  const auth = await getAuth(request)
  if (auth instanceof Response) return auth
  if (!isSuperAdminEmail(auth.user.email)) {
    return json({ error: 'Forbidden' }, 403)
  }
  return { user: auth.user }
}

function requireServiceRole(): SupabaseClient | Response {
  const admin = createServiceRoleClient()
  if (!admin) {
    return json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' }, 503)
  }
  return admin
}

async function listAuthUsers(admin: SupabaseClient): Promise<User[]> {
  const users: User[] = []
  for (let page = 1; page <= 5; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    users.push(...data.users)
    if (data.users.length < 200) break
  }
  return users
}

async function loadProfiles(admin: SupabaseClient, ids: string[]): Promise<ProfileRow[]> {
  if (ids.length === 0) return []

  const withRole = await admin
    .from('users')
    .select('id, name, email, created_at, role')
    .in('id', ids)

  if (!withRole.error) return withRole.data || []
  if (!withRole.error.message.toLowerCase().includes('role')) throw withRole.error

  const fallback = await admin
    .from('users')
    .select('id, name, email, created_at')
    .in('id', ids)

  if (fallback.error) throw fallback.error
  return fallback.data || []
}

export async function handleAdminUsersGet(request: Request): Promise<Response> {
  try {
    const caller = await requireSuperAdmin(request)
    if (caller instanceof Response) return caller

    const admin = requireServiceRole()
    if (admin instanceof Response) return admin

    const authUsers = await listAuthUsers(admin)
    const profiles = await loadProfiles(admin, authUsers.map((user) => user.id))
    const profilesById = new Map(profiles.map((profile) => [profile.id, profile]))

    const users = authUsers.map((user) => {
      const profile = profilesById.get(user.id)
      return {
        id: user.id,
        email: profile?.email || user.email || null,
        contact: user.phone || (typeof user.user_metadata?.phone === 'string' ? user.user_metadata.phone : null),
        name: !isPlaceholderName(profile?.name, user.email)
          ? profile?.name
          : personName(user.user_metadata, user.email),
        created_at: profile?.created_at || user.created_at,
        last_sign_in_at: user.last_sign_in_at ?? null,
        banned_until: (user as User & { banned_until?: string | null }).banned_until ?? null,
        role: profile?.role || (isSuperAdminEmail(user.email) ? 'super_admin' : 'user'),
      }
    })

    users.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    return json(users)
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminUserPatch(request: Request, userId: string): Promise<Response> {
  try {
    const caller = await requireSuperAdmin(request)
    if (caller instanceof Response) return caller

    const admin = requireServiceRole()
    if (admin instanceof Response) return admin

    const body = await request.json() as { name?: unknown; email?: unknown }
    const name = typeof body.name === 'string' ? body.name.trim() : undefined
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined

    if (name === undefined && email === undefined) {
      return json({ error: 'Name or email is required' }, 400)
    }
    if (name !== undefined && !name) {
      return json({ error: 'Name cannot be empty' }, 400)
    }
    if (email !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: 'Invalid email' }, 400)
    }

    const attributes: { email?: string; email_confirm?: boolean; user_metadata?: { name: string } } = {}
    if (email !== undefined) {
      attributes.email = email
      attributes.email_confirm = true
    }
    if (name !== undefined) attributes.user_metadata = { name }

    const { error: authError } = await admin.auth.admin.updateUserById(userId, attributes)
    if (authError) return json({ error: authError.message }, 400)

    const profileUpdate: { name?: string; email?: string } = {}
    if (name !== undefined) profileUpdate.name = name
    if (email !== undefined) profileUpdate.email = email

    const { error: profileError } = await admin.from('users').update(profileUpdate).eq('id', userId)
    if (profileError) return json({ error: profileError.message }, 400)

    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminUserDelete(request: Request, userId: string): Promise<Response> {
  try {
    const caller = await requireSuperAdmin(request)
    if (caller instanceof Response) return caller
    if (caller.user.id === userId) {
      return json({ error: 'You cannot delete your own account' }, 400)
    }

    const admin = requireServiceRole()
    if (admin instanceof Response) return admin

    const { error: profileError } = await admin.from('users').delete().eq('id', userId)
    if (profileError) return json({ error: profileError.message }, 400)

    const { error: authError } = await admin.auth.admin.deleteUser(userId)
    if (authError) return json({ error: authError.message }, 400)

    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminUserSuspend(request: Request, userId: string): Promise<Response> {
  try {
    const caller = await requireSuperAdmin(request)
    if (caller instanceof Response) return caller
    if (caller.user.id === userId) {
      return json({ error: 'You cannot suspend your own account' }, 400)
    }

    const admin = requireServiceRole()
    if (admin instanceof Response) return admin

    const body = await request.json().catch(() => ({})) as { suspended?: unknown }
    const suspended = body.suspended !== false
    const { error } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: suspended ? '876000h' : 'none',
    })
    if (error) return json({ error: error.message }, 400)
    return json({ success: true, suspended })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleAdminUserRevoke(request: Request, userId: string): Promise<Response> {
  try {
    const caller = await requireSuperAdmin(request)
    if (caller instanceof Response) return caller
    if (caller.user.id === userId) {
      return json({ error: 'You cannot revoke your own session' }, 400)
    }

    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
    if (!serviceRoleKey) {
      return json({ error: 'SUPABASE_SERVICE_ROLE_KEY is not configured' }, 503)
    }

    const response = await fetch(
      `${supabaseUrl()}/auth/v1/admin/users/${userId}/logout?scope=global`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${serviceRoleKey}`,
          apikey: serviceRoleKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ scope: 'global' }),
      }
    )

    if (!response.ok) {
      const body = await response.text()
      return json({ error: body || 'Failed to revoke sessions' }, response.status)
    }

    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
