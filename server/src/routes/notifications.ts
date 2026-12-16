import { errorMessage, json } from '../lib/http'
import { requireUser } from '../lib/sellzone'

export async function handleNotificationsGet(request: Request): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const { data, error } = await supabase
      .from('notifications')
      .select('id, product_id, location_id, actor_id, kind, read_at, created_at, products (title), users!notifications_actor_id_fkey (name)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(30)
    if (error) throw error
    const unread = (data || []).filter((item) => !item.read_at).length
    return json({ notifications: data || [], unread })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleNotificationPatch(request: Request, notificationId: string): Promise<Response> {
  try {
    const auth = await requireUser(request)
    if (auth instanceof Response) return auth
    const { user, supabase } = auth
    const { error } = await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('user_id', user.id)
    if (error) throw error
    return json({ success: true })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
