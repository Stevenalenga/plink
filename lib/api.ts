import { AppError, userFacingMessage } from "@/lib/error-manager"
import { reportShownError } from "@/lib/report-error"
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
    const raw = typeof payload.error === "string" ? payload.error : "Request failed"
    if (!retried && response.status === 401 && authFailure(raw)) {
      const { data: refreshed } = await supabase.auth.refreshSession()
      if (refreshed.session) return api(path, init, true)
    }
    const shown = userFacingMessage(raw, response.status)
    reportShownError({
      message: shown,
      detail: raw === shown ? undefined : raw,
      path: typeof window !== "undefined" ? window.location.pathname : undefined,
      status: response.status,
      action: path,
    })
    throw new AppError(shown, response.status, raw)
  }
  return payload
}
