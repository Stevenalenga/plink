import type { SupabaseClient } from '@supabase/supabase-js'
import { sendPush } from './push'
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
  const { data: actor } = await supabase.from('users').select('name').eq('id', notice.actorId).maybeSingle()
  const actorName = actor?.name ? String(actor.name) : 'Someone'
  const body =
    notice.kind === 'follow'
      ? `${actorName} followed you.`
      : notice.kind === 'comment'
        ? `${actorName} commented.`
        : `${actorName} left a review.`
  const { data, error } = await supabase
    .from('notifications')
    .insert({
      user_id: notice.userId,
      actor_id: notice.actorId,
      kind: notice.kind,
      source_id: notice.sourceId,
      product_id: notice.productId || null,
      location_id: notice.locationId || null,
    })
    .select('id')
    .maybeSingle()
  if (error) {
    if (error.code === '23505') return
    throw error
  }
  if (!data?.id) return
  await sendPush(notice.userId, {
    title: 'MapSocial',
    body,
    data: {
      notificationId: String(data.id),
      kind: notice.kind,
      actorId: notice.actorId,
      locationId: notice.locationId || '',
      productId: notice.productId || '',
    },
  })
}
