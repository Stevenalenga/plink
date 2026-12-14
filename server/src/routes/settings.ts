import { getAuth } from '../lib/auth'
import { errorMessage, json } from '../lib/http'

export async function handleReceiptsGet(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to view settings.' }, 401)
    const { user, supabase } = auth
    const { data, error } = await supabase.from('users').select('share_message_receipts').eq('id', user.id).maybeSingle()
    if (error) throw error
    return json({ share: data?.share_message_receipts !== false })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}

export async function handleReceiptsPatch(request: Request): Promise<Response> {
  try {
    const auth = await getAuth(request)
    if (auth instanceof Response) return json({ error: 'Sign in to change settings.' }, 401)
    const { user, supabase } = auth
    const body = await request.json() as { share?: unknown }
    if (typeof body.share !== 'boolean') return json({ error: 'Choose whether messages show as delivered.' }, 400)
    const { error } = await supabase.from('users').update({ share_message_receipts: body.share }).eq('id', user.id)
    if (error) throw error
    return json({ share: body.share })
  } catch (error) {
    return json({ error: errorMessage(error) }, 500)
  }
}
