import type { SupabaseClient } from '@supabase/supabase-js'
import { errorMessage, json } from '../lib/http'
import { createServerSupabaseClient } from '../lib/supabase'

async function sendExpiryEmail(to: string, title: string, expiresAt: string) {
  const apiKey = process.env.EMAIL_API_KEY?.trim()
  const from = process.env.EMAIL_FROM?.trim()
  if (!apiKey || !from || !to) return false

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to,
      subject: `A Sellzone ad is expiring: ${title}`,
      text: `"${title}" leaves the map at ${expiresAt}. Open Sellzone to extend it or finish a bid, buy, or exchange.`,
    }),
  })
  return response.ok
}

async function processSellzoneExpiry(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc('process_sellzone_expiry')
  if (error) {
    console.error('Sellzone expiry error:', error.message)
    return { notified: 0, emailed: 0, error: error.message }
  }

  const rows = (data || []) as Array<{ user_email: string | null; product_title: string; product_expires_at: string }>
  let emailed = 0
  for (const row of rows) {
    if (!row.user_email) continue
    const sent = await sendExpiryEmail(row.user_email, row.product_title, row.product_expires_at)
    if (sent) emailed += 1
  }
  return { notified: rows.length, emailed }
}

function assertCron(request: Request): Response | null {
  const cronSecret = process.env.CRON_SECRET
  if (cronSecret && request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return json({ error: 'Unauthorized' }, 401)
  }
  return null
}

export async function handleCleanupPost(request: Request): Promise<Response> {
  try {
    const denied = assertCron(request)
    if (denied) return denied

    const now = new Date().toISOString()
    const supabase = createServerSupabaseClient()

    const { data, error } = await supabase
      .from('locations')
      .delete()
      .not('expires_at', 'is', null)
      .lt('expires_at', now)
      .select()

    if (error) {
      console.error('Error deleting expired locations:', error)
      throw error
    }

    const deletedCount = data?.length || 0
    const sellzone = await processSellzoneExpiry(supabase)
    console.log(`Cleanup completed: Deleted ${deletedCount} expired locations`)

    return json({
      success: true,
      deleted: deletedCount,
      sellzone,
      checkedAt: now,
      message: `Deleted ${deletedCount} expired location${deletedCount !== 1 ? 's' : ''}`,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Cleanup error:', error)
    return json({ error: errorMessage(error), success: false }, 500)
  }
}

export async function handleCleanupGet(request: Request): Promise<Response> {
  try {
    const denied = assertCron(request)
    if (denied) return denied

    const now = new Date().toISOString()
    const supabase = createServerSupabaseClient()

    const { count: expiredCount, error: expiredError } = await supabase
      .from('locations')
      .select('*', { count: 'exact', head: true })
      .not('expires_at', 'is', null)
      .lt('expires_at', now)

    if (expiredError) throw expiredError

    const { count: activeWithExpiration, error: activeError } = await supabase
      .from('locations')
      .select('*', { count: 'exact', head: true })
      .not('expires_at', 'is', null)
      .gte('expires_at', now)

    if (activeError) throw activeError

    const { count: publicCount, error: publicError } = await supabase
      .from('locations')
      .select('*', { count: 'exact', head: true })
      .eq('visibility', 'public')

    if (publicError) throw publicError

    return json({
      expiredLocations: expiredCount || 0,
      activeLocationsWithExpiration: activeWithExpiration || 0,
      totalPublicLocations: publicCount || 0,
      checkedAt: now,
      message: `${expiredCount || 0} location(s) eligible for deletion`,
      timestamp: new Date().toISOString(),
    })
  } catch (error) {
    console.error('Status check error:', error)
    return json({ error: errorMessage(error) }, 500)
  }
}
