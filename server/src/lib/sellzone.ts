import type { SupabaseClient, User } from '@supabase/supabase-js'
import { getAuth } from './auth'
import { json } from './http'
import { supabaseUrl } from './supabase'

export const MAX_PRODUCT_IMAGES = 5
export const PRODUCT_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000

export type ContactLink = { label: string; url: string }

export async function requireUser(request: Request): Promise<{ user: User; supabase: SupabaseClient } | Response> {
  const auth = await getAuth(request)
  if (auth instanceof Response) return auth
  return auth
}

export function publicImageUrl(storagePath: string) {
  return `${supabaseUrl()}/storage/v1/object/public/product-images/${storagePath}`
}

export function withImageUrls<T extends { product_images?: Array<{ storage_path: string }> }>(product: T) {
  return {
    ...product,
    product_images: (product.product_images || [])
      .slice()
      .sort((a, b) => ((a as { sort_order?: number }).sort_order || 0) - ((b as { sort_order?: number }).sort_order || 0))
      .map((image) => ({
        ...image,
        url: publicImageUrl(image.storage_path),
      })),
  }
}

export function parseContactLinks(value: unknown): ContactLink[] | Response {
  if (value === undefined) return []
  if (!Array.isArray(value)) return json({ error: 'Contact links must be a list' }, 400)
  if (value.length > 8) return json({ error: 'At most 8 contact links' }, 400)

  const links: ContactLink[] = []
  for (const entry of value) {
    if (!entry || typeof entry !== 'object') return json({ error: 'Invalid contact link' }, 400)
    const label = String((entry as { label?: unknown }).label || '').trim()
    const url = String((entry as { url?: unknown }).url || '').trim()
    if (!label || !url) return json({ error: 'Each contact link needs a label and a URL' }, 400)
    if (!/^(https?:\/\/|mailto:|tel:)/i.test(url)) {
      return json({ error: 'Contact links must start with http, mailto, or tel' }, 400)
    }
    links.push({ label, url })
  }
  return links
}

export function isActiveListing(product: { status: string; expires_at: string }) {
  return product.status === 'active' && new Date(product.expires_at).getTime() > Date.now()
}

export async function viewerCanSee(
  supabase: SupabaseClient,
  product: { user_id: string; visibility: string; status: string; expires_at: string; id: string },
  userId: string | null
): Promise<boolean> {
  if (userId && product.user_id === userId) return true
  if (userId) {
    const [{ data: bid }, { data: offer }] = await Promise.all([
      supabase.from('product_bids').select('id').eq('product_id', product.id).eq('bidder_id', userId).limit(1),
      supabase.from('product_offers').select('id').eq('product_id', product.id).eq('sender_id', userId).limit(1),
    ])
    if ((bid && bid.length > 0) || (offer && offer.length > 0)) return true
  }
  if (!isActiveListing(product)) return false
  if (product.visibility === 'public') return true
  if (!userId || product.visibility !== 'followers') return false
  const { data: follow } = await supabase
    .from('followers')
    .select('id')
    .eq('follower_id', userId)
    .eq('following_id', product.user_id)
    .limit(1)
  return Boolean(follow && follow.length > 0)
}
