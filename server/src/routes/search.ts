import { getOptionalAuth } from '../lib/auth'
import { parseCategory, type Category } from '../../../lib/categories'
import { errorMessage, json } from '../lib/http'
import { hideFromViewer, loadSafety } from '../lib/safety'
import { viewerCanSee, withImageUrls } from '../lib/sellzone'
import {
  applySelectiveSharing,
  followingIdsFor,
  sharedLocationIdsFor,
  viewerMaySee,
} from './locations'

const CATEGORY_SET = new Set(['food', 'shop', 'service', 'event', 'other'])

export async function handleSearchGet(request: Request): Promise<Response> {
  try {
    const auth = await getOptionalAuth(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') || '').trim()
    const category = url.searchParams.get('category') || ''
    if (q.length < 1) return json({ people: [], places: [], ads: [] })
    const safe = q.replace(/[%_,]/g, '')
    if (!safe) return json({ people: [], places: [], ads: [] })

    const safety = user ? await loadSafety(supabase, user.id) : null
    const now = new Date().toISOString()

    const peopleQuery = supabase.from('users').select('id, name, avatar_url, bio').ilike('name', `%${safe}%`).limit(8)
    let placesQuery = supabase
      .from('locations')
      .select('id, name, lat, lng, visibility, user_id, category, created_at, users (id, name, avatar_url)')
      .ilike('name', `%${safe}%`)
      .lte('starts_at', now)
      .limit(40)
    let adsQuery = supabase
      .from('products')
      .select('id, title, description, price, currency, lat, lng, visibility, status, expires_at, user_id, category, users (id, name, avatar_url), product_images (id, storage_path, sort_order)')
      .or(`title.ilike.%${safe}%,description.ilike.%${safe}%`)
      .eq('status', 'active')
      .gt('expires_at', now)
      .lte('starts_at', now)
      .limit(40)
    if (CATEGORY_SET.has(category)) {
      placesQuery = placesQuery.eq('category', category)
      adsQuery = adsQuery.eq('category', category)
    }

    const [peopleResult, placesResult, adsResult] = await Promise.all([peopleQuery, placesQuery, adsQuery])
    if (peopleResult.error) throw peopleResult.error
    if (placesResult.error) throw placesResult.error
    if (adsResult.error) throw adsResult.error

    const people = (peopleResult.data || []).filter((person) => !safety || !hideFromViewer(person.id, 'public', safety))

    let places = placesResult.data || []
    if (user) {
      const followingIds = await followingIdsFor(supabase, user.id)
      const sharedIds = await sharedLocationIdsFor(supabase, user.id)
      places = places.filter((place) => viewerMaySee(place, user.id, followingIds, sharedIds))
      places = await applySelectiveSharing(supabase, places, user.id)
      places = places.filter((place) => place.user_id === user.id || !hideFromViewer(place.user_id, place.visibility, safety!))
    } else {
      places = places.filter((place) => place.visibility === 'public')
    }

    const ads = []
    for (const product of adsResult.data || []) {
      if (safety && product.user_id !== user?.id && hideFromViewer(product.user_id, product.visibility, safety)) continue
      if (await viewerCanSee(supabase, product, user?.id || null)) ads.push(withImageUrls(product))
    }

    return json({
      people: people.slice(0, 8),
      places: places.slice(0, 12).map((place) => ({ ...place, category: parseCategory(place.category) as Category })),
      ads: ads.slice(0, 12),
    })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
