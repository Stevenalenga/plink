"use client"

import { FormEvent, useEffect, useState } from "react"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

export function ProfileEditor() {
  const [name, setName] = useState("")
  const [bio, setBio] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  useEffect(() => {
    api("/api/settings/profile")
      .then((data) => {
        setName(data.profile?.name || "")
        setBio(data.profile?.bio || "")
      })
      .catch(() => null)
  }, [])

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setError("")
    setMessage("")
    try {
      await api("/api/settings/profile", {
        method: "PATCH",
        body: JSON.stringify({ name: name.trim(), bio: bio.trim() }),
      })
      setMessage("Profile saved.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The profile could not be saved.")
    }
  }

  const upload = async (file: File) => {
    setError("")
    const form = new FormData()
    form.set("file", file)
    try {
      await api("/api/settings/avatar", { method: "POST", body: form })
      setMessage("Photo saved.")
    } catch (err) {
      setError(err instanceof Error ? err.message : "The photo could not be saved.")
    }
  }

  return (
    <form onSubmit={save} className="space-y-2 border-t pt-3">
      <Input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} aria-label="Display name" placeholder="Display name" />
      <Textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={160} aria-label="Bio" placeholder="Bio" className="min-h-20" />
      <Input type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Profile photo" onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ""
        if (file) void upload(file)
      }} />
      <Button type="submit" size="sm">Save profile</Button>
      {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </form>
  )
}
