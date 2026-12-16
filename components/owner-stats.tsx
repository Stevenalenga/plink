"use client"

import { useEffect, useState } from "react"
import { api } from "@/lib/api"

type Stats = {
  views: number
  saves: number
  contacts: number
  bids: number
  offers: number
  boosted_until: string | null
  starts_at: string | null
}

export function OwnerStats({
  targetType,
  targetId,
}: {
  targetType: "location" | "product"
  targetId: string
}) {
  const [stats, setStats] = useState<Stats | null>(null)

  useEffect(() => {
    api(`/api/stats?targetType=${targetType}&targetId=${targetId}`)
      .then((data) => setStats(data))
      .catch(() => setStats(null))
  }, [targetType, targetId])

  if (!stats) return null
  const boosted = stats.boosted_until && new Date(stats.boosted_until).getTime() > Date.now()
  const scheduled = stats.starts_at && new Date(stats.starts_at).getTime() > Date.now()
  return (
    <p className="text-sm text-muted-foreground">
      {stats.views} views
      {targetType === "location" ? ` · ${stats.saves} saves` : ` · ${stats.bids} bids · ${stats.offers} offers`}
      {` · ${stats.contacts} messages`}
      {scheduled ? " · Scheduled" : ""}
      {boosted ? ` · Boosted until ${new Date(stats.boosted_until || "").toLocaleString()}` : ""}
    </p>
  )
}

export async function startBoost(targetType: "location" | "product", targetId: string, period: "week" | "month" | "year") {
  const result = await api("/api/boost", {
    method: "POST",
    body: JSON.stringify({ targetType, targetId, period }),
  })
  if (result.authorization_url) window.location.href = result.authorization_url
}
