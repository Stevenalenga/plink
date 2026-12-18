import { errorMessage, json } from '../lib/http'
import { requireUser } from '../lib/sellzone'

// Reserve PostgreSQL's lower timestamp bound for dismissed notifications.
// Keep the rows for admin send counts and the unique indexes that prevent repeat alerts.
const DISMISSED = '-infinity'

export async function handleNotificationsGet(request: Request): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const { data, error } = await supabase
      .from('notifications')
      .select('id, product_id, location_id, actor_id, kind, read_at, created_at, products (title), users!notifications_actor_id_fkey (name)')
      .eq('user_id', user.id)
      .or(`read_at.is.null,read_at.gt.${DISMISSED}`)
      .order('created_at', { ascending: false })
      .limit(30)
    if (error) throw error
    const unread = (data || []).filter((item) => !item.read_at).length
    return json({ notifications: data || [], unread })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleNotificationPatch(request: Request, notificationId?: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const update = supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .is('read_at', null)
    if (notificationId !== undefined) update.eq('id', notificationId)
    const { error } = await update
    if (error) throw error
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleNotificationDelete(request: Request, notificationId?: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const update = supabase
      .from('notifications')
      .update({ read_at: DISMISSED })
      .eq('user_id', user.id)
      .or(`read_at.is.null,read_at.gt.${DISMISSED}`)
    if (notificationId !== undefined) update.eq('id', notificationId)
    const { error } = await update
    if (error) throw error
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
