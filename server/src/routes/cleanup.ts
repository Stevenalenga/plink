import { errorMessage, json } from '../lib/http'
import { createServerSupabaseClient } from '../lib/supabase'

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
    console.log(`Cleanup completed: Deleted ${deletedCount} expired locations`)

    return json({
      success: true,
      deleted: deletedCount,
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
