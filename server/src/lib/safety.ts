import type { SupabaseClient } from '@supabase/supabase-js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type SafetySets = {
  blocked: Set<string>
  blockedBy: Set<string>
  muted: Set<string>
}

const emptySafety = (): SafetySets => ({
  blocked: new Set(),
  blockedBy: new Set(),
  muted: new Set(),
})

function ids(rows: { id: string }[] | null, key: string) {
  return new Set((rows || []).map((row) => String((row as Record<string, unknown>)[key] || '').toLowerCase()).filter(Boolean))
}

export async function loadSafety(supabase: SupabaseClient, userId: string): Promise<SafetySets> {
  if (!UUID.test(userId)) return emptySafety()
  const [outgoing, incoming, mutes] = await Promise.all([
    supabase.from('user_blocks').select('blocked_id').eq('blocker_id', userId),
    supabase.from('user_blocks').select('blocker_id').eq('blocked_id', userId),
    supabase.from('user_mutes').select('muted_id').eq('muter_id', userId),
  ])
  if (outgoing.error) throw outgoing.error
  if (incoming.error) throw incoming.error
  if (mutes.error) throw mutes.error
  return {
    blocked: ids(outgoing.data as { id: string }[] | null, 'blocked_id'),
    blockedBy: ids(incoming.data as { id: string }[] | null, 'blocker_id'),
    muted: ids(mutes.data as { id: string }[] | null, 'muted_id'),
  }
}

export async function eitherBlocked(supabase: SupabaseClient, a: string, b: string) {
  const safety = await loadSafety(supabase, a)
  const other = b.toLowerCase()
  return safety.blocked.has(other) || safety.blockedBy.has(other)
}

export function hideFromViewer(ownerId: string, visibility: string | null | undefined, safety: SafetySets) {
  const owner = ownerId.toLowerCase()
  if (safety.blocked.has(owner) || safety.muted.has(owner)) return true
  return visibility === 'followers' && safety.blockedBy.has(owner)
}
