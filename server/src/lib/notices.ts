import type { SupabaseClient } from '@supabase/supabase-js'
import { eitherBlocked, loadSafety } from './safety'

export async function notifySocial(
  supabase: SupabaseClient,
  notice: {
    userId: string
    actorId: string
    kind: 'follow' | 'comment' | 'review'
    sourceId: string
    productId?: string | null
    locationId?: string | null
  }
) {
  if (notice.userId.toLowerCase() === notice.actorId.toLowerCase()) return
  if (await eitherBlocked(supabase, notice.userId, notice.actorId)) return
  const safety = await loadSafety(supabase, notice.userId)
  if (safety.muted.has(notice.actorId.toLowerCase())) return
  const { error } = await supabase.from('notifications').insert({
    user_id: notice.userId,
    actor_id: notice.actorId,
    kind: notice.kind,
    source_id: notice.sourceId,
    product_id: notice.productId || null,
    location_id: notice.locationId || null,
  })
  if (error && error.code !== '23505') throw error
}
