"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { api } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { ShareButton } from "@/components/share-button"
import { startBoost } from "@/components/owner-stats"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

type Product = {
  id: string
  title: string
  status: string
  expires_at: string
  price: number | null
  currency: string
}

export default function MySellzonePage() {
  const [products, setProducts] = useState<Product[]>([])
  const [extensions, setExtensions] = useState({ week: false, month: false, year: false })
  const [error, setError] = useState("")

  const load = () => {
    api("/api/products?scope=mine").then(setProducts).catch((err) => setError(err.message))
  }

  useEffect(() => {
    load()
    api("/api/products/extensions")
      .then(setExtensions)
      .catch(() => setExtensions({ week: false, month: false, year: false }))
  }, [])

  const removeAd = async (id: string) => {
    if (!window.confirm("Remove this ad? Bids and requests on it will be removed too. Its end date is not extended.")) return
    setError("")
    try {
      await api(`/api/products/${id}`, { method: "DELETE" })
      setProducts((current) => current.filter((product) => product.id !== id))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the ad")
    }
  }

  const recreate = async (id: string) => {
    setError("")
    try {
      const created = await api(`/api/products/${id}/recreate`, { method: "POST" })
      window.location.href = `/sellzone/${created.id}`
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not recreate the ad")
    }
  }

  const extend = async (id: string, period: "week" | "month" | "year") => {
    setError("")
    try {
      const result = await api(`/api/products/${id}/extend`, {
        method: "POST",
        body: JSON.stringify({ period }),
      })
      window.location.href = result.authorization_url
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment is not available")
    }
  }

  return (
    <div className="container space-y-6 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">My ads</h1>
        <Button asChild><Link href="/sellzone/new">New ad</Link></Button>
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {products.map((product) => (
        <Card key={product.id}>
          <CardHeader>
            <CardTitle>{product.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">
              {product.status} · until {new Date(product.expires_at).toLocaleString()}
              {product.price != null ? ` · ${product.currency} ${product.price}` : ""}
            </p>
            <p className="text-sm text-muted-foreground">Editing keeps this end date. It changes only when you pay to extend this ad.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild><Link href={`/sellzone/${product.id}`}>Open</Link></Button>
              <ShareButton title={product.title} url={`/sellzone/${product.id}`} />
              <Button variant="outline" size="sm" asChild><Link href={`/sellzone/${product.id}/edit`}>Edit</Link></Button>
              <Button variant="outline" size="sm" onClick={() => removeAd(product.id)}>Remove</Button>
              <Button variant="outline" size="sm" onClick={() => recreate(product.id)}>Recreate</Button>
              <Button size="sm" variant="outline" onClick={() => startBoost("product", product.id, "week").catch((err) => setError(err instanceof Error ? err.message : "Boost is not available"))}>Boost 1 week</Button>
              <Button size="sm" disabled={!extensions.week} onClick={() => extend(product.id, "week")}>Extend 1 week</Button>
              <Button size="sm" disabled={!extensions.month} onClick={() => extend(product.id, "month")}>1 month</Button>
              <Button size="sm" disabled={!extensions.year} onClick={() => extend(product.id, "year")}>1 year</Button>
            </div>
          </CardContent>
        </Card>
      ))}
      {products.length === 0 && !error ? <p className="text-sm text-muted-foreground">You have not published an ad yet.</p> : null}
    </div>
  )
}
