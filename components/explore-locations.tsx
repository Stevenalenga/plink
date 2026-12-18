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
  created_at?: string
  category?: string
  boosted_until?: string | null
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
  category?: string
  boosted_until?: string | null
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
  const [category, setCategory] = useState("all")
  const [sort, setSort] = useState<"newest" | "nearest">("newest")
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null)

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

  const distance = (lat: number, lng: number) => {
    if (!origin) return 0
    const toRad = (value: number) => (value * Math.PI) / 180
    const dLat = toRad(lat - origin.lat)
    const dLng = toRad(lng - origin.lng)
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(origin.lat)) * Math.cos(toRad(lat)) * Math.sin(dLng / 2) ** 2
    return 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  }
  const inCategory = (value?: string) => category === "all" || (value || "other") === category
  const boosted = (until?: string | null) => Boolean(until && new Date(until).getTime() > Date.now())
  const order = <T extends { lat: number; lng: number; created_at?: string; boosted_until?: string | null }>(rows: T[]) =>
    [...rows].sort((left, right) => {
      const boost = Number(boosted(right.boosted_until)) - Number(boosted(left.boosted_until))
      if (boost) return boost
      if (sort === "nearest" && origin) return distance(left.lat, left.lng) - distance(right.lat, right.lng)
      return new Date(right.created_at || 0).getTime() - new Date(left.created_at || 0).getTime()
    })
  const visibleProducts = order(products.filter((product) =>
    inCategory(product.category) && matches(searchQuery, [product.title, product.description, product.users?.name, product.currency])
  ))
  const visibleLocations = order(locations.filter((location) =>
    inCategory(location.category) && matches(searchQuery, [location.name, location.users?.name, location.url])
  ))
  const chooseNearest = () => {
    if (!navigator.geolocation) {
      setSort("newest")
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setOrigin({ lat: position.coords.latitude, lng: position.coords.longitude })
        setSort("nearest")
      },
      () => setSort("newest")
    )
  }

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
      <div className="flex flex-wrap gap-2">
        {["all", "food", "shop", "service", "event", "other"].map((item) => (
          <Button key={item} type="button" size="sm" variant={category === item ? "default" : "outline"} onClick={() => setCategory(item)}>
            {item === "all" ? "All" : item.charAt(0).toUpperCase() + item.slice(1)}
          </Button>
        ))}
        <Button type="button" size="sm" variant={sort === "newest" ? "default" : "outline"} onClick={() => setSort("newest")}>Newest</Button>
        <Button type="button" size="sm" variant={sort === "nearest" ? "default" : "outline"} onClick={chooseNearest}>Nearest</Button>
      </div>

      <Tabs defaultValue="sellzone">
        <TabsList className="mb-6 grid h-auto w-full grid-cols-2 p-1.5">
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
                    <div className="flex flex-wrap gap-2">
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
