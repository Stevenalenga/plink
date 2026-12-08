import { supabase } from "@/lib/supabase"

function authFailure(message: string) {
  return message === "Unauthorized" || message === "Invalid token"
}

export async function api(path: string, init: RequestInit = {}, retried = false) {
  const { data } = await supabase.auth.getSession()
  const headers = new Headers(init.headers)
  const token = data.session?.access_token
  if (token) headers.set("Authorization", `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }

  const response = await fetch(path, { ...init, headers })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof payload.error === "string" ? payload.error : "Request failed"
    if (!retried && response.status === 401 && authFailure(message)) {
      const { data: refreshed } = await supabase.auth.refreshSession()
      if (refreshed.session) return api(path, init, true)
    }
    throw new Error(message)
  }
  return payload
}
