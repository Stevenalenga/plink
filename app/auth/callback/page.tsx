"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import type { User } from "@supabase/supabase-js"
import { supabase } from "@/lib/supabase"
import { isSuperAdminEmail } from "@/lib/admin"
import { isPlaceholderName, personName } from "@/lib/person-name"

async function ensureProfile(user: User) {
  const meta = user.user_metadata || {}
  const name = personName(meta, user.email)
  const avatar = (meta.avatar_url || meta.picture || null) as string | null
  const { data: existing } = await supabase.from("users").select("id, name, avatar_url").eq("id", user.id).maybeSingle()
  if (!existing) {
    await supabase.from("users").insert({
      id: user.id,
      name,
      email: user.email,
      avatar_url: avatar,
    })
  } else if (isPlaceholderName(existing.name, user.email) || (!existing.avatar_url && avatar)) {
    await supabase.from("users").update({
      name: isPlaceholderName(existing.name, user.email) ? name : existing.name,
      avatar_url: existing.avatar_url || avatar,
      email: user.email,
    }).eq("id", user.id)
  }

  if (isPlaceholderName(typeof meta.name === "string" ? meta.name : "", user.email)) {
    await supabase.auth.updateUser({ data: { name } })
  }
}

export default function AuthCallbackPage() {
  const router = useRouter()
  const [message, setMessage] = useState("Finishing sign-in...")

  useEffect(() => {
    let active = true
    const finish = async () => {
      const params = new URLSearchParams(window.location.search)
      if (params.get("target") === "app") {
        const code = params.get("code")
        if (code) {
          window.location.replace(`mapsocial://auth/callback?${params.toString()}`)
          if (active) setMessage("Returning to the app...")
          return
        }
      }
      const described = params.get("error_description") || params.get("error")
      if (described) {
        if (active) setMessage(described)
        window.setTimeout(() => router.replace("/login"), 2500)
        return
      }

      const code = params.get("code")
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code)
        if (error) {
          const { data } = await supabase.auth.getSession()
          if (!data.session) {
            if (active) setMessage(error.message)
            window.setTimeout(() => router.replace("/login"), 2500)
            return
          }
        }
      }

      const { data } = await supabase.auth.getSession()
      const session = data.session
      if (!session?.user) {
        if (active) setMessage("Sign-in did not return a session. Try again.")
        window.setTimeout(() => router.replace("/login"), 2500)
        return
      }

      await ensureProfile(session.user)
      router.replace(isSuperAdminEmail(session.user.email) ? "/admin" : "/map")
    }

    finish()
    return () => {
      active = false
    }
  }, [router])

  return (
    <main className="flex min-h-full flex-1 items-center justify-center px-4">
      <p className="text-sm text-muted-foreground">{message}</p>
    </main>
  )
}
