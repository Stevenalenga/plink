"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Bell, CheckCheck, Trash2, X } from "lucide-react"
import { api } from "@/lib/api"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"

type Notice = {
  id: string
  product_id: string | null
  location_id?: string | null
  actor_id?: string | null
  kind: string
  read_at: string | null
  created_at: string
  products?: { title?: string } | Array<{ title?: string }> | null
  users?: { name?: string | null } | Array<{ name?: string | null }> | null
}

function personName(item: Notice) {
  const person = Array.isArray(item.users) ? item.users[0] : item.users
  return person?.name || "Someone"
}

function noticeText(item: Notice) {
  if (item.kind === "follow") return `${personName(item)} followed you.`
  if (item.kind === "comment") return `${personName(item)} commented.`
  if (item.kind === "review") return `${personName(item)} left a review.`
  if (item.kind.startsWith("admin_notice:")) {
    const rest = item.kind.slice("admin_notice:".length)
    const split = rest.indexOf(":")
    return split < 0 ? rest : rest.slice(split + 1)
  }
  const title = Array.isArray(item.products) ? item.products[0]?.title : item.products?.title
  const name = title ? `"${title}"` : "an ad"
  if (item.kind.startsWith("bid_received")) return `You received a bid on ${name}.`
  if (item.kind.startsWith("bid_accepted")) return `Your bid on ${name} was accepted.`
  return "A product ad is expiring within 24 hours."
}

function noticeHref(item: Notice) {
  if (item.kind === "follow" && item.actor_id) return `/users/${item.actor_id}`
  if (item.location_id) return "/map"
  if (item.kind.startsWith("admin_notice:")) return "/map"
  if (item.product_id) return `/sellzone/${item.product_id}`
  return "/sellzone/mine"
}

export function NotificationBell() {
  const { isAuthenticated } = useUser()
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notice[]>([])
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const latest = useRef(0)
  const unread = items.filter((item) => !item.read_at).length

  const load = async () => {
    const request = ++latest.current
    try {
      const data = await api("/api/notifications")
      if (request !== latest.current) return
      setItems(data.notifications || [])
      setError("")
    } catch {
      if (request === latest.current) setError("Could not load notifications.")
    } finally {
      if (request === latest.current) setLoading(false)
    }
  }

  useEffect(() => {
    if (isAuthenticated) load()
    return () => { latest.current++ }
  }, [isAuthenticated])

  if (!isAuthenticated) return null

  const update = async (method: "PATCH" | "DELETE", id?: string) => {
    if (busy) return
    latest.current++
    setBusy(true)
    setError("")
    try {
      await api(id ? `/api/notifications/${id}` : "/api/notifications", { method })
      if (method === "DELETE") {
        setItems((current) => id ? current.filter((item) => item.id !== id) : [])
      } else {
        const now = new Date().toISOString()
        setItems((current) => current.map((item) =>
          !item.read_at && (!id || item.id === id) ? { ...item, read_at: now } : item
        ))
      }
      // Refill the list after dismissing an item from the latest 30.
      if (method === "DELETE" && id) await load()
    } catch {
      setError("Could not update notifications. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Popover open={open} onOpenChange={(next) => {
      setOpen(next)
      if (next && !busy) load()
    }}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Notifications">
          <Bell className="h-5 w-5" />
          {unread > 0 ? (
            <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground">
              {unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} aria-label="Notifications" className="w-[min(22rem,calc(100vw-1.5rem))] p-2">
        <h2 className="px-2 py-1 text-sm font-semibold">Notifications</h2>
        {items.length > 0 && (
          <div className="flex flex-wrap justify-between border-b pb-1">
            <Button variant="ghost" size="sm" disabled={busy || !unread} onClick={() => update("PATCH")}>
              <CheckCheck /> Mark all as read
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => update("DELETE")}>
              <Trash2 /> Clear all
            </Button>
          </div>
        )}
        {error && <p role="alert" className="p-2 text-sm text-destructive">{error}</p>}
        <div className="max-h-[50dvh] overflow-y-auto" aria-busy={loading || busy}>
          {loading && <p className="p-2 text-sm text-muted-foreground">Loading…</p>}
          {!loading && !error && items.length === 0 && (
            <p className="px-2 py-3 text-sm text-muted-foreground">No notifications</p>
          )}
          {items.map((item) => (
            <div key={item.id} className="flex items-center">
              <Link
                href={noticeHref(item)}
                className="min-w-0 flex-1 break-words rounded p-2 text-sm hover:bg-muted"
                onClick={() => { if (!item.read_at) update("PATCH", item.id); setOpen(false) }}
              >
                <span className={`block whitespace-normal ${item.read_at ? "text-muted-foreground" : "font-medium"}`}>
                  {noticeText(item)}
                </span>
              </Link>
              <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground"
                aria-label={`Clear notification: ${noticeText(item)}`} disabled={busy} onClick={() => update("DELETE", item.id)}>
                <X />
              </Button>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
