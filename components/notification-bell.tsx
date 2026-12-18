"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Bell } from "lucide-react"
import { api } from "@/lib/api"
import { useUser } from "@/hooks/use-user"
import { Button } from "@/components/ui/button"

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
  const [unread, setUnread] = useState(0)

  const load = async () => {
    if (!isAuthenticated) return
    try {
      const data = await api("/api/notifications")
      setItems(data.notifications || [])
      setUnread(data.unread || 0)
    } catch {
      setItems([])
      setUnread(0)
    }
  }

  useEffect(() => {
    load()
  }, [isAuthenticated])

  if (!isAuthenticated) return null

  const markRead = async (id: string) => {
    await api(`/api/notifications/${id}`, { method: "PATCH" })
    setItems((current) => current.map((item) => item.id === id ? { ...item, read_at: new Date().toISOString() } : item))
    setUnread((count) => Math.max(0, count - 1))
  }

  return (
    <div className="relative">
      <Button variant="ghost" size="icon" aria-label="Notifications" onClick={() => { setOpen((value) => !value); load() }}>
        <Bell className="h-5 w-5" />
        {unread > 0 ? (
          <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground">
            {unread}
          </span>
        ) : null}
      </Button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-[min(18rem,calc(100vw-1.5rem))] rounded-md border bg-background p-2 shadow-md">
          {items.length === 0 ? (
            <p className="px-2 py-3 text-sm text-muted-foreground">No notifications</p>
          ) : (
            items.map((item) => (
              <Link
                key={item.id}
                href={noticeHref(item)}
                className="block rounded px-2 py-2 text-sm hover:bg-muted"
                onClick={() => { if (!item.read_at) markRead(item.id); setOpen(false) }}
              >
                <span className={`block whitespace-normal ${item.read_at ? "text-muted-foreground" : "font-medium"}`}>
                  {noticeText(item)}
                </span>
              </Link>
            ))
          )}
        </div>
      ) : null}
    </div>
  )
}
