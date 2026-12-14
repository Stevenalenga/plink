"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { api } from "@/lib/api"
import { ShareButton } from "@/components/share-button"
import { MapPin, Search } from "lucide-react"

type Person = { name?: string | null; avatar_url?: string | null }
type Product = {
  id: string
  title: string
  description: string
  price: number | null
  currency: string
  lat: number
  lng: number
  visibility: string
  expires_at: string
  users?: Person | null
  product_images?: Array<{ url?: string }>
}
type Location = {
  id: string
  name: string
  lat: number
  lng: number
  visibility: string
  url?: string | null
  created_at?: string
  users?: Person | null
}

function hoursLeft(expiresAt: string) {
  return (new Date(expiresAt).getTime() - Date.now()) / (60 * 60 * 1000)
}

function matches(query: string, parts: Array<string | null | undefined>) {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return parts.some((part) => (part || "").toLowerCase().includes(needle))
}

export function ExploreLocations() {
  const [products, setProducts] = useState<Product[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [productError, setProductError] = useState("")
  const [locationError, setLocationError] = useState("")
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")

  useEffect(() => {
    let active = true
    Promise.all([
      api("/api/products").then(
        (data) => {
          if (active) setProducts(Array.isArray(data) ? data : [])
        },
        (error: Error) => {
          if (active) setProductError(error.message)
        }
      ),
      api("/api/locations").then(
        (data) => {
          if (active) {
            setLocations(Array.isArray(data) ? data : [])
          }
        },
        (error: Error) => {
          if (active) setLocationError(error.message)
        }
      ),
    ]).finally(() => {
      if (active) setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const visibleProducts = products.filter((product) =>
    matches(searchQuery, [product.title, product.description, product.users?.name, product.currency])
  )
  const visibleLocations = locations.filter((location) =>
    matches(searchQuery, [location.name, location.users?.name, location.url])
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Explore</h1>
        <p className="mt-2 text-muted-foreground">
          Browse live Sellzone ads and places you are allowed to see. Private places stay with their owner, followers-only places show to followers, and public places show to everyone.
        </p>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search ads and places..."
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          className="pl-10"
        />
      </div>

      <Tabs defaultValue="sellzone">
        <TabsList className="mb-6 h-auto p-1.5">
          <TabsTrigger value="sellzone" className="px-5 py-2.5">
            Sellzone ({visibleProducts.length})
          </TabsTrigger>
          <TabsTrigger value="locations" className="px-5 py-2.5">
            Locations ({visibleLocations.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="sellzone">
          {loading ? <p className="text-sm text-muted-foreground">Loading ads...</p> : null}
          {productError ? <p className="text-sm text-destructive">{productError}</p> : null}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleProducts.map((product) => {
              const endingSoon = hoursLeft(product.expires_at) <= 24
              const image = product.product_images?.[0]?.url
              return (
                <Card key={product.id} className="overflow-hidden">
                  {image ? <img src={image} alt="" className="h-40 w-full object-cover" /> : null}
                  <CardHeader>
                    <CardTitle className="text-xl">{product.title}</CardTitle>
                    <CardDescription>
                      {product.price != null ? `${product.currency} ${product.price}` : "Price on request"} · {product.users?.name || "Seller"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <p className="line-clamp-3 text-sm text-muted-foreground">{product.description}</p>
                    <p className={endingSoon ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
                      {endingSoon ? "Ending within 24 hours" : `Until ${new Date(product.expires_at).toLocaleString()}`}
                    </p>
                    <div className="flex gap-2">
                      <Button size="sm" asChild>
                        <Link href={`/sellzone/${product.id}`}>View ad</Link>
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <Link href={`/map?lat=${product.lat}&lng=${product.lng}`}>Open on map</Link>
                      </Button>
                      <ShareButton title={product.title} text={product.description} url={`/sellzone/${product.id}`} />
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
          {!loading && !productError && visibleProducts.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active Sellzone ads yet.</p>
          ) : null}
        </TabsContent>

        <TabsContent value="locations">
          {loading ? <p className="text-sm text-muted-foreground">Loading places...</p> : null}
          {locationError ? <p className="text-sm text-destructive">{locationError}</p> : null}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleLocations.map((location) => (
              <Card key={location.id}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    {location.name}
                  </CardTitle>
                  <CardDescription>
                    {location.users?.name || "Saved place"} · {location.visibility === "followers" ? "Followers only" : location.visibility === "private" ? "Private" : "Public"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {location.lat.toFixed(5)}, {location.lng.toFixed(5)}
                  </p>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" asChild>
                      <Link href={`/map?lat=${location.lat}&lng=${location.lng}`}>Open on map</Link>
                    </Button>
                    <ShareButton title={location.name} text={location.name} url={`/map?lat=${location.lat}&lng=${location.lng}`} />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          {!loading && !locationError && visibleLocations.length === 0 ? (
            <p className="text-sm text-muted-foreground">No places shared with you yet.</p>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  )
}
