import { supabase } from "@/lib/supabase"

type ShownError = {
  message: string
  detail?: string
  path?: string
  status?: number
  action?: string
}

const recent = new Map<string, number>()
const DEDUPE_MS = 20_000

/** Records an error that was shown to someone. Failures here stay silent. */
export function reportShownError(input: ShownError) {
  if (typeof window === "undefined") return
  const message = input.message.trim()
  if (!message) return

  const path = (input.path || window.location.pathname || "").slice(0, 200)
  const key = `${message}|${path}|${input.status ?? ""}`
  const now = Date.now()
  const previous = recent.get(key)
  if (previous && now - previous < DEDUPE_MS) return
  recent.set(key, now)
  if (recent.size > 200) {
    for (const [entry, at] of recent) {
      if (now - at > DEDUPE_MS) recent.delete(entry)
    }
  }

  void sendShownError({ ...input, message, path })
}

async function sendShownError(input: ShownError & { path: string }) {
  try {
    const headers = new Headers({ "Content-Type": "application/json" })
    try {
      const { data } = await supabase.auth.getSession()
      const token = data.session?.access_token
      if (token) headers.set("Authorization", `Bearer ${token}`)
    } catch {
      // The report is still useful without a session.
    }

    await fetch("/api/errors", {
      method: "POST",
      headers,
      keepalive: true,
      body: JSON.stringify({
        message: input.message.slice(0, 300),
        detail: input.detail?.slice(0, 800),
        path: input.path,
        status: input.status,
        action: input.action?.slice(0, 200),
      }),
    })
  } catch {
    // Logging must not create another error for the person using the app.
  }
}
